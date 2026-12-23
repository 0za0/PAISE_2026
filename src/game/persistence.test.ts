import { describe, expect, it } from 'vitest';
import { REFACTOR, SAVE } from './config';
import { advance, canRefactor, createInitialState } from './engine';
import {
  MAX_GENERATOR_COUNT,
  backupCorruptSave,
  clearSave,
  getBrowserStorage,
  loadGame,
  parseSave,
  saveGame,
} from './persistence';
import { HOUR, MemoryStorage, T0 } from '../../tests/helpers/fixtures';
import type { GameState } from './types';

const sampleState = (): GameState => ({
  ...createInitialState(T0),
  tokens: 120.5,
  totalEarned: 240.5,
  debt: 18,
  generators: { intern: 3, junior: 2, senior: 0, copilot: 0, agent: 0 },
  upgrades: ['keyboard'],
  achievements: ['hello-world', 'works-on-my-machine'],
  refactor: { endsAt: T0 - 1000, cooldownEndsAt: T0 + 5000 },
  stats: { clicks: 42, refactors: 1 },
});

describe('US-10 · save / load', () => {
  it('round-trips the full game state', () => {
    const storage = new MemoryStorage();
    const state = sampleState();
    expect(saveGame(state, storage, T0)).toEqual({ ok: true });
    expect(loadGame(storage)).toEqual({ kind: 'loaded', state });
  });

  it('reports empty and unavailable storage', () => {
    expect(loadGame(new MemoryStorage())).toEqual({ kind: 'empty' });
    expect(loadGame(null)).toEqual({ kind: 'unavailable' });
    expect(saveGame(sampleState(), null, T0)).toEqual({ ok: false, error: 'STORAGE_UNAVAILABLE' });
  });

  it('reports write failures (e.g. quota exceeded) instead of throwing', () => {
    const storage = new MemoryStorage();
    storage.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    expect(saveGame(sampleState(), storage, T0)).toEqual({ ok: false, error: 'WRITE_FAILED' });
  });

  it('flags invalid JSON as corrupt and can back it up', () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE.storageKey, '{not json');
    const result = loadGame(storage);
    expect(result.kind).toBe('corrupt');
    if (result.kind === 'corrupt') backupCorruptSave(storage, result.raw, T0);
    expect(storage.getItem(`${SAVE.storageKey}.corrupt.${T0}`)).toBe('{not json');
  });
});

describe('US-10 · parseSave validation', () => {
  const serialize = (patch: Record<string, unknown>) => JSON.stringify({ ...sampleState(), ...patch });

  it.each([
    ['negative tokens', { tokens: -5 }],
    ['string tokens', { tokens: '999999' }],
    ['missing timestamp', { lastSimulatedAt: undefined }],
    ['NaN-like debt', { debt: null }],
  ])('rejects %s', (_, patch) => {
    expect(parseSave(serialize(patch)).ok).toBe(false);
  });

  it('rejects saves from a newer version and unknown versions', () => {
    expect(parseSave(serialize({ schemaVersion: 99 }))).toMatchObject({ ok: false });
    expect(parseSave(serialize({ schemaVersion: 'x' }))).toMatchObject({ ok: false });
    expect(parseSave('[]')).toMatchObject({ ok: false });
  });

  it('drops unknown ids and sanitises counts', () => {
    const result = parseSave(
      serialize({
        generators: { intern: 2.7, junior: -3, hacker: 99 },
        upgrades: ['keyboard', 'keyboard', 'rm-rf'],
        achievements: ['hello-world', '<script>'],
        refactor: { endsAt: 'soon' },
        stats: undefined,
      }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.generators).toEqual({ intern: 2, junior: 0, senior: 0, copilot: 0, agent: 0 });
    expect(result.state.upgrades).toEqual(['keyboard']);
    expect(result.state.achievements).toEqual(['hello-world']);
    expect(result.state.refactor).toEqual({ endsAt: null, cooldownEndsAt: null });
    expect(result.state.stats).toEqual({ clicks: 0, refactors: 0 });
  });
});

describe('US-10 · persistence: error handling and hostile input', () => {
  const serialize = (patch: Record<string, unknown>) => JSON.stringify({ ...sampleState(), ...patch });

  it('reports "unavailable" when reading throws (e.g. storage blocked by the browser)', () => {
    const storage = new MemoryStorage();
    storage.failReads = true;
    expect(loadGame(storage)).toEqual({ kind: 'unavailable' });
  });

  it('clearSave and backupCorruptSave never throw, even if storage does', () => {
    const storage = new MemoryStorage();
    storage.failWrites = true;
    expect(() => clearSave(storage)).not.toThrow();
    expect(() => backupCorruptSave(storage, 'x', T0)).not.toThrow();
    expect(() => clearSave(null)).not.toThrow();
  });

  it('clearSave removes only the save, not the corrupt backups', () => {
    const storage = new MemoryStorage();
    saveGame(sampleState(), storage, T0);
    backupCorruptSave(storage, 'old', T0);
    clearSave(storage);
    expect(loadGame(storage)).toEqual({ kind: 'empty' });
    expect(storage.getItem(`${SAVE.storageKey}.corrupt.${T0}`)).toBe('old');
  });

  it('getBrowserStorage returns null outside a browser instead of throwing', () => {
    expect(getBrowserStorage()).toBeNull();
  });

  it.each([
    ['empty string', ''],
    ['JSON null', 'null'],
    ['JSON number', '42'],
    ['JSON string', '"save"'],
    ['missing schemaVersion', JSON.stringify({ tokens: 1, totalEarned: 1, debt: 0, lastSimulatedAt: T0 })],
    ['Infinity via 1e999', serialize({}).replace('"tokens":120.5', '"tokens":1e999')],
  ])('rejects %s', (_, raw) => {
    expect(parseSave(raw).ok).toBe(false);
  });

  it('repairs totalEarned that is lower than the current tokens', () => {
    const result = parseSave(serialize({ tokens: 500, totalEarned: 10 }));
    expect(result.ok && result.state.totalEarned).toBe(500);
  });

  it('falls back to defaults when nested objects have the wrong shape', () => {
    const result = parseSave(serialize({ generators: [1, 2, 3], refactor: 'x', stats: [] }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(Object.values(result.state.generators)).toEqual([0, 0, 0, 0, 0]);
    expect(result.state.refactor).toEqual({ endsAt: null, cooldownEndsAt: null });
  });

  it('does not let "__proto__" keys pollute Object.prototype', () => {
    const raw = serialize({}).replace('{', '{"__proto__":{"polluted":true},');
    parseSave(raw);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('does not persist lastSavedAt into the game state', () => {
    const storage = new MemoryStorage();
    saveGame(sampleState(), storage, T0 + 999);
    const loaded = loadGame(storage);
    expect(loaded.kind === 'loaded' && 'lastSavedAt' in loaded.state).toBe(false);
  });

  // Bug B-03 (review R-07): timers far in the future locked the refactor button forever.
  it('clamps refactor timers to their designed length relative to lastSimulatedAt', () => {
    const result = parseSave(serialize({ refactor: { endsAt: 9e15, cooldownEndsAt: 9e15 } }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.refactor).toEqual({
      endsAt: T0 + REFACTOR.durationMs,
      cooldownEndsAt: T0 + REFACTOR.cooldownMs,
    });
    expect(canRefactor({ ...result.state, debt: 50 }, T0 + REFACTOR.cooldownMs)).toBeNull();
  });

  // Bug B-04 (review R-06): impossible generator counts overflowed TPS to Infinity → NaN tokens.
  it('caps generator counts so production stays finite (no NaN after loading)', () => {
    const result = parseSave(serialize({ generators: { agent: 1e306 } }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.generators.agent).toBe(MAX_GENERATOR_COUNT);
    const later = advance(result.state, T0 + HOUR);
    expect(Number.isFinite(later.tokens)).toBe(true);
    expect(Number.isFinite(later.debt)).toBe(true);
  });
});

// Added after mutation testing (M-02): the reason is shown to the player in the
// "corrupt save" dialog, so its exact text is part of the behaviour.
describe('US-10 · parseSave error messages (mutation-driven)', () => {
  const serialize = (patch: Record<string, unknown>) => JSON.stringify({ ...sampleState(), ...patch });
  it.each([
    ['{oops', 'Spielstand ist kein gültiges JSON.'],
    ['[1,2]', 'Spielstand hat ein unerwartetes Format.'],
    [serialize({ schemaVersion: 2 }), 'Spielstand stammt aus einer neueren Version (v2).'],
    [serialize({ schemaVersion: 0 }), 'Unbekannte Spielstand-Version: 0.'],
    [serialize({ schemaVersion: 'x' }), 'Unbekannte Spielstand-Version: x.'],
    [serialize({ schemaVersion: undefined }), 'Unbekannte Spielstand-Version: undefined.'],
    [serialize({ debt: -1 }), 'Ungültiger Wert für „debt“.'],
  ])('%s → "%s"', (raw, reason) => {
    expect(parseSave(raw)).toEqual({ ok: false, reason });
  });
});
