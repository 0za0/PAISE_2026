/**
 * Pure game rules. No DOM, no React, no Date.now(): every function that depends on
 * time receives `now` (ms) explicitly, so it can be tested with simulated time.
 */
import {
  ACHIEVEMENTS,
  BASE_CLICK_POWER,
  DEBT_THRESHOLDS,
  GENERATORS,
  GENERATOR_BY_ID,
  PRICE_GROWTH,
  REFACTOR,
  SAVE,
  UPGRADES,
  UPGRADE_BY_ID,
} from './config';
import type {
  ActionError,
  ActionResult,
  DebtThreshold,
  GameState,
  GeneratorId,
  UpgradeId,
} from './types';

export const SCHEMA_VERSION = 1 as const;

const ok = (state: GameState): ActionResult => ({ ok: true, state });
const fail = (error: ActionError): ActionResult => ({ ok: false, error });

// ---------------------------------------------------------------------------
// State creation
// ---------------------------------------------------------------------------

export function emptyGenerators(): Record<GeneratorId, number> {
  return Object.fromEntries(GENERATORS.map((g) => [g.id, 0])) as Record<GeneratorId, number>;
}

export function createInitialState(now: number): GameState {
  return {
    schemaVersion: SCHEMA_VERSION,
    tokens: 0,
    totalEarned: 0,
    debt: 0,
    generators: emptyGenerators(),
    upgrades: [],
    achievements: [],
    refactor: { endsAt: null, cooldownEndsAt: null },
    stats: { clicks: 0, refactors: 0 },
    lastSimulatedAt: now,
  };
}

// ---------------------------------------------------------------------------
// Derived values
// ---------------------------------------------------------------------------

export function generatorPrice(id: GeneratorId, owned: number): number {
  return Math.ceil(GENERATOR_BY_ID[id].basePrice * PRICE_GROWTH ** owned);
}

export function clickPower(state: GameState): number {
  let additive = BASE_CLICK_POWER;
  let multiplier = 1;
  for (const upgrade of UPGRADES) {
    if (!state.upgrades.includes(upgrade.id)) continue;
    if (upgrade.effect.kind === 'add') additive += upgrade.effect.amount;
    else multiplier *= upgrade.effect.factor;
  }
  return additive * multiplier;
}

/** Generator output before debt and refactoring penalties. */
export function rawTps(state: GameState): number {
  return GENERATORS.reduce((sum, g) => sum + g.tps * state.generators[g.id], 0);
}

export function debtPerSecond(state: GameState): number {
  return GENERATORS.reduce((sum, g) => sum + g.debtPerSecond * state.generators[g.id], 0);
}

export function currentDebtThreshold(debt: number): DebtThreshold | null {
  let current: DebtThreshold | null = null;
  for (const t of DEBT_THRESHOLDS) if (debt >= t.min) current = t;
  return current;
}

export function nextDebtThreshold(debt: number): DebtThreshold | null {
  return DEBT_THRESHOLDS.find((t) => t.min > debt) ?? null;
}

/** 0 = no penalty, 1 = first threshold, …, DEBT_THRESHOLDS.length = worst level. */
export function debtLevel(debt: number): number {
  const current = currentDebtThreshold(debt);
  return current ? DEBT_THRESHOLDS.indexOf(current) + 1 : 0;
}

export function debtMultiplier(debt: number): number {
  return currentDebtThreshold(debt)?.multiplier ?? 1;
}

export function isRefactoring(state: GameState, now: number): boolean {
  return state.refactor.endsAt !== null && now < state.refactor.endsAt;
}

export function refactorCooldownRemaining(state: GameState, now: number): number {
  return Math.max(0, (state.refactor.cooldownEndsAt ?? 0) - now);
}

export function productionMultiplier(state: GameState, now: number): number {
  const refactorPenalty = isRefactoring(state, now) ? REFACTOR.productionMultiplier : 1;
  return debtMultiplier(state.debt) * refactorPenalty;
}

export function effectiveTps(state: GameState, now: number): number {
  return rawTps(state) * productionMultiplier(state, now);
}

/** Share (0..1) of total production contributed by one generator type. */
export function generatorShare(state: GameState, id: GeneratorId): number {
  const total = rawTps(state);
  if (total <= 0) return 0;
  return (GENERATOR_BY_ID[id].tps * state.generators[id]) / total;
}

export function canRefactor(state: GameState, now: number): ActionError | null {
  if (isRefactoring(state, now)) return 'REFACTOR_ALREADY_ACTIVE';
  if (refactorCooldownRemaining(state, now) > 0) return 'REFACTOR_ON_COOLDOWN';
  if (state.debt < REFACTOR.minDebt) return 'NO_DEBT';
  return null;
}

// ---------------------------------------------------------------------------
// Simulation
// ---------------------------------------------------------------------------

/**
 * Called when the clock went backwards (system time changed). Production is not
 * rewound; refactor timers are clamped so they cannot become longer than designed.
 */
export function rebaseClock(state: GameState, now: number): GameState {
  const clamp = (t: number | null, max: number) => (t === null ? null : Math.min(t, now + max));
  return {
    ...state,
    lastSimulatedAt: now,
    refactor: {
      endsAt: clamp(state.refactor.endsAt, REFACTOR.durationMs),
      cooldownEndsAt: clamp(state.refactor.cooldownEndsAt, REFACTOR.cooldownMs),
    },
  };
}

export interface AdvanceOptions {
  /** Offline progress is credited without debt growth (docs/mvp.md). */
  accrueDebt?: boolean;
}

/**
 * Simulates production and debt from `state.lastSimulatedAt` up to `now`.
 *
 * Elapsed time is split into segments at every point where the production
 * multiplier changes (end of a refactor sprint, debt crossing a threshold), so the
 * result is exact and independent of how often this is called. A single call over
 * one hour gives the same result as 36 000 calls of 100 ms.
 */
export function advance(state: GameState, now: number, options: AdvanceOptions = {}): GameState {
  if (now < state.lastSimulatedAt) return rebaseClock(state, now);
  if (now === state.lastSimulatedAt) return state;

  const tps = rawTps(state);
  const rate = (options.accrueDebt ?? true) ? debtPerSecond(state) : 0;
  const refactorEndsAt = state.refactor.endsAt;

  let { tokens, totalEarned, debt } = state;
  let t = state.lastSimulatedAt;

  // At most: 1 refactor boundary + one per threshold + final segment.
  for (let guard = 0; t < now && guard < DEBT_THRESHOLDS.length + 4; guard++) {
    let segmentEnd = now;
    let debtAtEnd: number | null = null;

    if (refactorEndsAt !== null && t < refactorEndsAt && refactorEndsAt < segmentEnd) {
      segmentEnd = refactorEndsAt;
    }
    if (rate > 0) {
      const next = nextDebtThreshold(debt);
      if (next) {
        const crossesAt = t + ((next.min - debt) / rate) * 1000;
        if (crossesAt < segmentEnd) {
          segmentEnd = crossesAt;
          debtAtEnd = next.min; // snap to avoid floating-point drift below the threshold
        }
      }
    }

    const seconds = (segmentEnd - t) / 1000;
    const refactorPenalty =
      refactorEndsAt !== null && t < refactorEndsAt ? REFACTOR.productionMultiplier : 1;
    const earned = tps * debtMultiplier(debt) * refactorPenalty * seconds;

    tokens += earned;
    totalEarned += earned;
    debt = debtAtEnd ?? debt + rate * seconds;
    t = segmentEnd;
  }

  return unlockAchievements({ ...state, tokens, totalEarned, debt, lastSimulatedAt: now });
}

export interface OfflineReport {
  /** Real time the game was closed. */
  elapsedMs: number;
  /** Time actually credited, after applying the cap. */
  creditedMs: number;
  earned: number;
}

/** Credits production for time the game was closed (capped, without debt growth). */
export function applyOfflineProgress(
  state: GameState,
  now: number,
): { state: GameState; report: OfflineReport } {
  const elapsedMs = now - state.lastSimulatedAt;
  if (elapsedMs <= 0) {
    return {
      state: elapsedMs < 0 ? rebaseClock(state, now) : state,
      report: { elapsedMs: 0, creditedMs: 0, earned: 0 },
    };
  }
  const creditedMs = Math.min(elapsedMs, SAVE.offlineCapMs);
  const advanced = advance({ ...state, lastSimulatedAt: now - creditedMs }, now, {
    accrueDebt: false,
  });
  return {
    state: advanced,
    report: { elapsedMs, creditedMs, earned: advanced.totalEarned - state.totalEarned },
  };
}

// ---------------------------------------------------------------------------
// Player actions (each first simulates up to `now`, then applies the action)
// ---------------------------------------------------------------------------

export function click(state: GameState, now: number): GameState {
  const s = advance(state, now);
  const power = clickPower(s);
  return unlockAchievements({
    ...s,
    tokens: s.tokens + power,
    totalEarned: s.totalEarned + power,
    stats: { ...s.stats, clicks: s.stats.clicks + 1 },
  });
}

export function buyGenerator(state: GameState, id: GeneratorId, now: number): ActionResult {
  if (!Object.hasOwn(GENERATOR_BY_ID, id)) return fail('UNKNOWN_GENERATOR');
  const s = advance(state, now);
  const price = generatorPrice(id, s.generators[id]);
  if (s.tokens < price) return fail('INSUFFICIENT_TOKENS');
  return ok(
    unlockAchievements({
      ...s,
      tokens: s.tokens - price,
      generators: { ...s.generators, [id]: s.generators[id] + 1 },
    }),
  );
}

export function buyUpgrade(state: GameState, id: UpgradeId, now: number): ActionResult {
  if (!Object.hasOwn(UPGRADE_BY_ID, id)) return fail('UNKNOWN_UPGRADE');
  const upgrade = UPGRADE_BY_ID[id];
  if (state.upgrades.includes(id)) return fail('ALREADY_OWNED');
  const s = advance(state, now);
  if (s.tokens < upgrade.price) return fail('INSUFFICIENT_TOKENS');
  return ok({ ...s, tokens: s.tokens - upgrade.price, upgrades: [...s.upgrades, id] });
}

export function startRefactor(state: GameState, now: number): ActionResult {
  const s = advance(state, now);
  const blocked = canRefactor(s, now);
  if (blocked) return fail(blocked);
  return ok(
    unlockAchievements({
      ...s,
      debt: s.debt * (1 - REFACTOR.debtReduction),
      refactor: { endsAt: now + REFACTOR.durationMs, cooldownEndsAt: now + REFACTOR.cooldownMs },
      stats: { ...s.stats, refactors: s.stats.refactors + 1 },
    }),
  );
}

// ---------------------------------------------------------------------------
// Achievements
// ---------------------------------------------------------------------------

export function unlockAchievements(state: GameState): GameState {
  const unlocked = ACHIEVEMENTS.filter(
    (a) => !state.achievements.includes(a.id) && a.isUnlocked(state),
  ).map((a) => a.id);
  if (unlocked.length === 0) return state;
  return { ...state, achievements: [...state.achievements, ...unlocked] };
}
