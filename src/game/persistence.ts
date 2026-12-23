/**
 * Versioned localStorage persistence (ADR 002). Everything read from storage is
 * treated as untrusted: it is parsed, migrated and validated before use.
 */
import { ACHIEVEMENTS, GENERATORS, SAVE, UPGRADES } from './config';
import { SCHEMA_VERSION, createInitialState, rebaseClock } from './engine';
import type { AchievementId, GameState, GeneratorId, UpgradeId } from './types';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Returns localStorage if usable (it can throw in private modes / when blocked). */
export function getBrowserStorage(): StorageLike | null {
  try {
    const storage = window.localStorage;
    const probe = '__ses_probe__';
    storage.setItem(probe, probe);
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
}

export type SaveResult = { ok: true } | { ok: false; error: 'STORAGE_UNAVAILABLE' | 'WRITE_FAILED' };

export function serializeState(state: GameState, savedAt: number): string {
  return JSON.stringify({ ...state, lastSavedAt: savedAt });
}

export function saveGame(state: GameState, storage: StorageLike | null, now: number): SaveResult {
  if (!storage) return { ok: false, error: 'STORAGE_UNAVAILABLE' };
  try {
    storage.setItem(SAVE.storageKey, serializeState(state, now));
    return { ok: true };
  } catch {
    return { ok: false, error: 'WRITE_FAILED' };
  }
}

export type LoadResult =
  | { kind: 'empty' }
  | { kind: 'unavailable' }
  | { kind: 'loaded'; state: GameState }
  | { kind: 'corrupt'; raw: string; reason: string };

export function loadGame(storage: StorageLike | null): LoadResult {
  if (!storage) return { kind: 'unavailable' };
  let raw: string | null;
  try {
    raw = storage.getItem(SAVE.storageKey);
  } catch {
    return { kind: 'unavailable' };
  }
  if (raw === null) return { kind: 'empty' };
  const parsed = parseSave(raw);
  return parsed.ok ? { kind: 'loaded', state: parsed.state } : { kind: 'corrupt', raw, reason: parsed.reason };
}

/** Keeps a copy of an unreadable save so progress is not silently destroyed. */
export function backupCorruptSave(storage: StorageLike | null, raw: string, now: number): void {
  try {
    storage?.setItem(`${SAVE.storageKey}.corrupt.${now}`, raw);
  } catch {
    // Best effort only.
  }
}

export function clearSave(storage: StorageLike | null): void {
  try {
    storage?.removeItem(SAVE.storageKey);
  } catch {
    // Ignore: nothing else we can do.
  }
}

// ---------------------------------------------------------------------------
// Parsing & validation
// ---------------------------------------------------------------------------

type ParseResult = { ok: true; state: GameState } | { ok: false; reason: string };

type UnknownRecord = Record<string, unknown>;

const isRecord = (v: unknown): v is UnknownRecord =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isNonNegativeNumber = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0;

const nonNegativeInt = (v: unknown): number => (isNonNegativeNumber(v) ? Math.floor(v) : 0);

/**
 * Upper bound for owned generators in a loaded save. Past ~5 070 units even the
 * cheapest generator costs Infinity, so larger counts can only come from edited
 * saves; uncapped, they overflow TPS to Infinity and turn tokens into NaN (bug B-04).
 */
export const MAX_GENERATOR_COUNT = 10_000;

const timestampOrNull = (v: unknown): number | null => (isNonNegativeNumber(v) ? v : null);

function knownIds<T extends string>(v: unknown, known: readonly T[]): T[] {
  if (!Array.isArray(v)) return [];
  const result: T[] = [];
  for (const item of v) {
    if (known.includes(item as T) && !result.includes(item as T)) result.push(item as T);
  }
  return result;
}

const GENERATOR_IDS: readonly GeneratorId[] = GENERATORS.map((g) => g.id);
const UPGRADE_IDS: readonly UpgradeId[] = UPGRADES.map((u) => u.id);
const ACHIEVEMENT_IDS: readonly AchievementId[] = ACHIEVEMENTS.map((a) => a.id);

/**
 * Upgrades older save formats to the current schema. Add a case here whenever
 * SCHEMA_VERSION is increased, so existing players keep their progress.
 */
function migrate(data: UnknownRecord): UnknownRecord | string {
  const version = data.schemaVersion;
  if (version === SCHEMA_VERSION) return data;
  if (typeof version === 'number' && version > SCHEMA_VERSION) {
    return `Spielstand stammt aus einer neueren Version (v${version}).`;
  }
  return `Unbekannte Spielstand-Version: ${String(version)}.`;
}

export function parseSave(raw: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, reason: 'Spielstand ist kein gültiges JSON.' };
  }
  if (!isRecord(data)) return { ok: false, reason: 'Spielstand hat ein unerwartetes Format.' };

  const migrated = migrate(data);
  if (typeof migrated === 'string') return { ok: false, reason: migrated };

  const { tokens, totalEarned, debt, lastSimulatedAt } = migrated;
  for (const [name, value] of Object.entries({ tokens, totalEarned, debt, lastSimulatedAt })) {
    if (!isNonNegativeNumber(value)) return { ok: false, reason: `Ungültiger Wert für „${name}“.` };
  }

  const base = createInitialState(lastSimulatedAt as number);
  const generators = { ...base.generators };
  if (isRecord(migrated.generators)) {
    for (const id of GENERATOR_IDS) {
      generators[id] = Math.min(nonNegativeInt(migrated.generators[id]), MAX_GENERATOR_COUNT);
    }
  }
  const refactor = isRecord(migrated.refactor) ? migrated.refactor : {};
  const stats = isRecord(migrated.stats) ? migrated.stats : {};

  // rebaseClock clamps sprint timers to their designed length relative to the save's
  // own clock, so a tampered or skewed timestamp cannot lock the sprint (bug B-03).
  const state = rebaseClock(
    {
      ...base,
      tokens: tokens as number,
      totalEarned: Math.max(totalEarned as number, tokens as number),
      debt: debt as number,
      generators,
      upgrades: knownIds(migrated.upgrades, UPGRADE_IDS),
      achievements: knownIds(migrated.achievements, ACHIEVEMENT_IDS),
      refactor: {
        endsAt: timestampOrNull(refactor.endsAt),
        cooldownEndsAt: timestampOrNull(refactor.cooldownEndsAt),
      },
      stats: { clicks: nonNegativeInt(stats.clicks), refactors: nonNegativeInt(stats.refactors) },
    },
    lastSimulatedAt as number,
  );
  return { ok: true, state };
}
