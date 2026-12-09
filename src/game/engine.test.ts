import { describe, expect, it } from 'vitest';
import { REFACTOR, SAVE } from './config';
import {
  advance,
  applyOfflineProgress,
  buyGenerator,
  buyUpgrade,
  click,
  clickPower,
  createInitialState,
  debtMultiplier,
  effectiveTps,
  generatorPrice,
  generatorShare,
  rawTps,
  startRefactor,
} from './engine';
import type { ActionResult, GameState, GeneratorId } from './types';

const T0 = 1_800_000_000_000;
const SECOND = 1000;
const HOUR = 3600 * SECOND;

function stateWith(patch: Partial<GameState> = {}, generators: Partial<Record<GeneratorId, number>> = {}) {
  const base = createInitialState(T0);
  return { ...base, ...patch, generators: { ...base.generators, ...generators } };
}

function unwrap(result: ActionResult): GameState {
  if (!result.ok) throw new Error(`Expected success, got ${result.error}`);
  return result.state;
}

describe('clicking & upgrades', () => {
  it('earns 1 token per click initially and counts clicks', () => {
    const s = click(createInitialState(T0), T0);
    expect(s.tokens).toBe(1);
    expect(s.totalEarned).toBe(1);
    expect(s.stats.clicks).toBe(1);
    expect(s.achievements).toContain('hello-world');
  });

  it('applies additive upgrades before multiplicative ones', () => {
    expect(clickPower(stateWith({ upgrades: ['keyboard'] }))).toBe(2);
    expect(clickPower(stateWith({ upgrades: ['keyboard', 'vim'] }))).toBe(4);
    expect(clickPower(stateWith({ upgrades: ['keyboard', 'vim', 'darkmode'] }))).toBe(8);
    expect(clickPower(stateWith({ upgrades: ['darkmode'] }))).toBe(2);
  });

  it('buys an upgrade once and rejects duplicates or insufficient funds', () => {
    const s = unwrap(buyUpgrade(stateWith({ tokens: 60 }), 'keyboard', T0));
    expect(s.tokens).toBe(10);
    expect(s.upgrades).toEqual(['keyboard']);
    expect(buyUpgrade({ ...s, tokens: 1000 }, 'keyboard', T0)).toEqual({ ok: false, error: 'ALREADY_OWNED' });
    expect(buyUpgrade(stateWith({ tokens: 499 }), 'vim', T0)).toEqual({ ok: false, error: 'INSUFFICIENT_TOKENS' });
  });
});

describe('generators', () => {
  it('prices grow by ×1.15 per purchase, rounded up', () => {
    expect(generatorPrice('intern', 0)).toBe(15);
    expect(generatorPrice('intern', 1)).toBe(18); // 17.25
    expect(generatorPrice('junior', 0)).toBe(100);
    expect(generatorPrice('junior', 10)).toBe(Math.ceil(100 * 1.15 ** 10));
  });

  it('deducts the price and increments ownership', () => {
    const s = unwrap(buyGenerator(stateWith({ tokens: 20 }), 'intern', T0));
    expect(s.tokens).toBe(5);
    expect(s.generators.intern).toBe(1);
    expect(s.achievements).toContain('works-on-my-machine');
  });

  it('rejects purchases without enough tokens or with unknown ids', () => {
    expect(buyGenerator(stateWith({ tokens: 14 }), 'intern', T0)).toEqual({
      ok: false,
      error: 'INSUFFICIENT_TOKENS',
    });
    expect(buyGenerator(stateWith({ tokens: 1e9 }), 'nope' as GeneratorId, T0)).toEqual({
      ok: false,
      error: 'UNKNOWN_GENERATOR',
    });
  });

  it('computes total TPS and each generator share', () => {
    const s = stateWith({}, { intern: 10, junior: 1 });
    expect(rawTps(s)).toBeCloseTo(2);
    expect(generatorShare(s, 'intern')).toBeCloseTo(0.5);
    expect(generatorShare(s, 'junior')).toBeCloseTo(0.5);
    expect(generatorShare(s, 'senior')).toBe(0);
  });

  it('unlocks 10x Engineer at 10 generators', () => {
    const s = unwrap(buyGenerator(stateWith({ tokens: 1000 }, { intern: 9 }), 'intern', T0));
    expect(s.achievements).toContain('10x-engineer');
  });
});

describe('advance (passive production & debt)', () => {
  it('produces TPS × elapsed seconds and accrues debt', () => {
    const s = advance(stateWith({}, { junior: 2 }), T0 + 10 * SECOND);
    expect(s.tokens).toBeCloseTo(20);
    expect(s.debt).toBeCloseTo(1); // 2 × 0.05 × 10
    expect(s.lastSimulatedAt).toBe(T0 + 10 * SECOND);
  });

  it('is independent of tick granularity', () => {
    const start = stateWith({}, { junior: 50, copilot: 3 });
    const end = T0 + HOUR;
    const once = advance(start, end);
    let stepped = start;
    for (let t = T0 + 100; t <= end; t += 100) stepped = advance(stepped, t);
    expect(stepped.tokens).toBeCloseTo(once.tokens, 3);
    expect(stepped.debt).toBeCloseTo(once.debt, 6);
  });

  it('applies debt penalties from the exact moment a threshold is crossed', () => {
    // 1 agent: 260 TPS, 3 debt/s. Starting at 70 debt, threshold 100 is hit after 10 s.
    const s = advance(stateWith({ debt: 70 }, { agent: 1 }), T0 + 20 * SECOND);
    expect(s.debt).toBeCloseTo(130);
    expect(s.tokens).toBeCloseTo(260 * 10 + 260 * 0.9 * 10);
    expect(s.achievements).toContain('spaghetti-code');
  });

  it('uses the configured debt thresholds', () => {
    expect(debtMultiplier(0)).toBe(1);
    expect(debtMultiplier(99.99)).toBe(1);
    expect(debtMultiplier(100)).toBe(0.9);
    expect(debtMultiplier(500)).toBe(0.75);
    expect(debtMultiplier(2000)).toBe(0.5);
    expect(debtMultiplier(1e9)).toBe(0.5);
  });

  it('does not rewind production when the clock goes backwards', () => {
    const s = advance(stateWith({ tokens: 50 }, { junior: 1 }), T0 - HOUR);
    expect(s.tokens).toBe(50);
    expect(s.lastSimulatedAt).toBe(T0 - HOUR);
  });
});

describe('refactoring sprint', () => {
  it('halves debt immediately and halves production for 30 s', () => {
    const s = unwrap(startRefactor(stateWith({ debt: 600 }, { junior: 10 }), T0));
    expect(s.debt).toBe(300);
    expect(s.stats.refactors).toBe(1);
    expect(s.achievements).toContain('clean-coder');
    // Debt 300 is past the first threshold (×0.9), plus the sprint penalty (×0.5).
    expect(effectiveTps(s, T0)).toBeCloseTo(10 * 0.9 * 0.5);
    expect(effectiveTps(s, T0 + REFACTOR.durationMs)).toBeCloseTo(10 * 0.9);
  });

  it('splits production exactly at the end of the sprint', () => {
    // 10 juniors = 10 TPS, debt 0.5/s. Debt starts at 0 after the sprint (0 × 0.5), stays < 100.
    const started = unwrap(startRefactor(stateWith({ debt: 1 }, { junior: 10 }), T0));
    const s = advance(started, T0 + 60 * SECOND);
    expect(s.tokens).toBeCloseTo(10 * 0.5 * 30 + 10 * 30);
  });

  it('enforces the cooldown and requires debt', () => {
    const started = unwrap(startRefactor(stateWith({ debt: 50 }), T0));
    expect(startRefactor(started, T0 + 10 * SECOND)).toEqual({
      ok: false,
      error: 'REFACTOR_ALREADY_ACTIVE',
    });
    expect(startRefactor(started, T0 + 60 * SECOND)).toEqual({
      ok: false,
      error: 'REFACTOR_ON_COOLDOWN',
    });
    expect(startRefactor(started, T0 + REFACTOR.cooldownMs).ok).toBe(true);
    expect(startRefactor(stateWith({ debt: 0 }), T0)).toEqual({ ok: false, error: 'NO_DEBT' });
    expect(startRefactor(stateWith({ debt: 0.5 }), T0)).toEqual({ ok: false, error: 'NO_DEBT' });
  });
});

describe('offline progress', () => {
  it('credits TPS × offline time without adding debt', () => {
    const { state, report } = applyOfflineProgress(stateWith({ debt: 10 }, { junior: 3 }), T0 + HOUR);
    expect(report.earned).toBeCloseTo(3 * 3600);
    expect(report.creditedMs).toBe(HOUR);
    expect(state.debt).toBe(10);
    expect(state.lastSimulatedAt).toBe(T0 + HOUR);
  });

  it('respects the current debt penalty', () => {
    const { report } = applyOfflineProgress(stateWith({ debt: 2500 }, { junior: 1 }), T0 + 100 * SECOND);
    expect(report.earned).toBeCloseTo(50);
  });

  it('is capped at 8 hours', () => {
    const { report } = applyOfflineProgress(stateWith({}, { junior: 1 }), T0 + 48 * HOUR);
    expect(report.elapsedMs).toBe(48 * HOUR);
    expect(report.creditedMs).toBe(SAVE.offlineCapMs);
    expect(report.earned).toBeCloseTo(8 * 3600);
  });

  it('credits nothing if the clock was moved backwards', () => {
    const { state, report } = applyOfflineProgress(stateWith({ tokens: 5 }, { junior: 1 }), T0 - HOUR);
    expect(report.earned).toBe(0);
    expect(state.tokens).toBe(5);
  });

  it('applies the refactor penalty only until the sprint would have ended', () => {
    const started = unwrap(startRefactor(stateWith({ debt: 10 }, { junior: 10 }), T0));
    const { report } = applyOfflineProgress(started, T0 + 60 * SECOND);
    expect(report.earned).toBeCloseTo(10 * 0.5 * 30 + 10 * 30);
  });
});
