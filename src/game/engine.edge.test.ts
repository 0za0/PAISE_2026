/**
 * Boundary values, invalid input and error situations for the game engine.
 * Expected values are computed by hand from docs/mvp.md (see comments), not by
 * calling the function under test.
 */
import { describe, expect, it } from 'vitest';
import { REFACTOR, SAVE } from './config';
import {
  advance,
  applyOfflineProgress,
  buyGenerator,
  buyUpgrade,
  canRefactor,
  click,
  clickPower,
  createInitialState,
  debtMultiplier,
  effectiveTps,
  generatorPrice,
  generatorShare,
  isRefactoring,
  nextDebtThreshold,
  startRefactor,
} from './engine';
import { HOUR, MINUTE, SECOND, T0, stateWith, unwrap } from '../../tests/helpers/fixtures';
import type { GeneratorId, UpgradeId } from './types';

/** Keys that exist on every plain object via its prototype. */
const PROTOTYPE_KEYS = ['toString', 'constructor', '__proto__', 'hasOwnProperty', 'valueOf'];

describe('US-01 · clicking: boundaries and invalid actions', () => {
  it('click power is not reduced by tech debt or a running refactor (only generators are)', () => {
    const s = unwrap(startRefactor(stateWith({ debt: 5_000, upgrades: ['keyboard'] }), T0));
    expect(isRefactoring(s, T0)).toBe(true);
    expect(click(s, T0).tokens - s.tokens).toBe(2);
  });

  it('buys an upgrade with exactly the price, leaving 0 tokens', () => {
    const s = unwrap(buyUpgrade(stateWith({ tokens: 50 }), 'keyboard', T0));
    expect(s.tokens).toBe(0);
  });

  it('counts tokens produced up to `now` before checking the price', () => {
    // 10 juniors = 10 TPS; after 50 s exactly 500 tokens (debt 25, no penalty) → Vim affordable.
    const s = unwrap(buyUpgrade(stateWith({}, { junior: 10 }), 'vim', T0 + 50 * SECOND));
    expect(s.upgrades).toEqual(['vim']);
    expect(s.tokens).toBeCloseTo(0, 9);
  });

  it.each(PROTOTYPE_KEYS)('rejects prototype key "%s" as upgrade id without corrupting state', (key) => {
    const before = stateWith({ tokens: 1_000 });
    const result = buyUpgrade(before, key as UpgradeId, T0);
    expect(result).toEqual({ ok: false, error: 'UNKNOWN_UPGRADE' });
    expect(before.tokens).toBe(1_000);
  });

  it('a failed purchase never mutates the input state', () => {
    const before = stateWith({ tokens: 10 });
    const snapshot = structuredClone(before);
    buyUpgrade(before, 'darkmode', T0 + MINUTE);
    buyGenerator(before, 'agent', T0 + MINUTE);
    expect(before).toEqual(snapshot);
  });

  it('clicks earned while the clock went backwards are still counted', () => {
    const s = click(stateWith({ tokens: 3 }), T0 - HOUR);
    expect(s.tokens).toBe(4);
    expect(s.lastSimulatedAt).toBe(T0 - HOUR);
  });
});

describe('US-02 · generators: boundaries and invalid ids', () => {
  it('follows ceil(15 × 1.15^n) for the intern (hand-computed)', () => {
    // 15, 17.25, 19.84, 22.81, 26.24, 30.17
    expect([0, 1, 2, 3, 4, 5].map((n) => generatorPrice('intern', n))).toEqual([15, 18, 20, 23, 27, 31]);
  });

  it('buys with exactly the price, leaving 0 tokens', () => {
    const s = unwrap(buyGenerator(stateWith({ tokens: 15 }), 'intern', T0));
    expect(s.tokens).toBe(0);
    expect(s.generators.intern).toBe(1);
  });

  it('rejects a purchase one token short', () => {
    expect(buyGenerator(stateWith({ tokens: 99.999 }), 'junior', T0)).toEqual({
      ok: false,
      error: 'INSUFFICIENT_TOKENS',
    });
  });

  it.each(PROTOTYPE_KEYS)('rejects prototype key "%s" as generator id without corrupting state', (key) => {
    const before = stateWith({ tokens: 1e9 });
    expect(buyGenerator(before, key as GeneratorId, T0)).toEqual({ ok: false, error: 'UNKNOWN_GENERATOR' });
  });

  it('price overflow (Infinity) makes a generator unaffordable instead of producing NaN', () => {
    expect(generatorPrice('intern', 10_000)).toBe(Infinity);
    expect(buyGenerator(stateWith({ tokens: Number.MAX_VALUE }, { intern: 10_000 }), 'intern', T0)).toEqual({
      ok: false,
      error: 'INSUFFICIENT_TOKENS',
    });
  });

  it('shares of all generators sum to 1, and are 0 without production', () => {
    const ids: GeneratorId[] = ['intern', 'junior', 'senior', 'copilot', 'agent'];
    const s = stateWith({}, { intern: 3, junior: 2, senior: 1, copilot: 1, agent: 1 });
    expect(ids.reduce((sum, id) => sum + generatorShare(s, id), 0)).toBeCloseTo(1, 12);
    expect(ids.map((id) => generatorShare(createInitialState(T0), id))).toEqual([0, 0, 0, 0, 0]);
  });
});

describe('US-03 · tech debt: thresholds and the refactoring sprint', () => {
  it.each([
    [99.999, 1],
    [100, 0.9],
    [499.999, 0.9],
    [500, 0.75],
    [1_999.999, 0.75],
    [2_000, 0.5],
  ])('debt %d → production ×%d', (debt, multiplier) => {
    expect(debtMultiplier(debt)).toBe(multiplier);
  });

  it('reports no next threshold once the last one is reached', () => {
    expect(nextDebtThreshold(0)?.min).toBe(100);
    expect(nextDebtThreshold(100)?.min).toBe(500);
    expect(nextDebtThreshold(2_000)).toBeNull();
  });

  it('crosses all three thresholds inside a single advance() call exactly', () => {
    // 10 agents: 2600 TPS, 30 debt/s, from 0 debt for 100 s.
    // 0→100 in 10/3 s at ×1, 100→500 in 40/3 s at ×0.9, 500→2000 in 50 s at ×0.75,
    // remaining 100/3 s at ×0.5 → 8666.67 + 31200 + 97500 + 43333.33 = 180700.
    // Tolerance 1e-3: epoch-ms timestamps (~1.8e12) have a resolution of ~0.24 µs,
    // so segment boundaries carry ~1e-9 relative error (finding T-03 in docs/testing.md).
    const s = advance(stateWith({}, { agent: 10 }), T0 + 100 * SECOND);
    expect(s.tokens).toBeCloseTo(180_700, 3);
    expect(s.debt).toBeCloseTo(3_000, 4);
  });

  it('a sprint can drop the player below a threshold immediately', () => {
    const s = unwrap(startRefactor(stateWith({ debt: 600 }, { junior: 10 }), T0));
    expect(debtMultiplier(600)).toBe(0.75);
    expect(debtMultiplier(s.debt)).toBe(0.9);
  });

  it('half production ends exactly at endsAt (exclusive)', () => {
    const s = unwrap(startRefactor(stateWith({ debt: 10 }, { junior: 10 }), T0));
    expect(effectiveTps(s, T0 + REFACTOR.durationMs - 1)).toBe(5);
    expect(effectiveTps(s, T0 + REFACTOR.durationMs)).toBe(10);
  });

  it('cooldown boundary: blocked 1 ms before it ends, allowed exactly at the end', () => {
    const s = unwrap(startRefactor(stateWith({ debt: 50 }), T0));
    expect(canRefactor(s, T0 + REFACTOR.cooldownMs - 1)).toBe('REFACTOR_ON_COOLDOWN');
    expect(canRefactor(s, T0 + REFACTOR.cooldownMs)).toBeNull();
  });

  it('needs at least 1 debt (no wasted sprint on rounding dust)', () => {
    expect(startRefactor(stateWith({ debt: 1 }), T0).ok).toBe(true);
    expect(startRefactor(stateWith({ debt: 0.999 }), T0)).toEqual({ ok: false, error: 'NO_DEBT' });
  });

  it('debt keeps accruing during the sprint (only production is halved)', () => {
    const s = unwrap(startRefactor(stateWith({ debt: 100 }, { junior: 10 }), T0)); // debt 50
    expect(advance(s, T0 + 10 * SECOND).debt).toBeCloseTo(55); // + 0.5/s × 10 s
  });

  it('when the clock goes backwards, sprint timers are clamped to their designed length', () => {
    const s = unwrap(startRefactor(stateWith({ debt: 50 }), T0));
    const back = T0 - 10 * HOUR;
    const rebased = advance(s, back);
    expect(rebased.refactor.endsAt).toBe(back + REFACTOR.durationMs);
    expect(rebased.refactor.cooldownEndsAt).toBe(back + REFACTOR.cooldownMs);
  });
});

describe('US-10 · achievements and offline progress: boundaries', () => {
  it('unlocks each achievement once and keeps unlock order', () => {
    let s = click(createInitialState(T0), T0);
    s = click(s, T0 + 1);
    s = unwrap(buyGenerator({ ...s, tokens: 100 }, 'intern', T0 + 2));
    s = unwrap(startRefactor({ ...s, debt: 150 }, T0 + 3));
    expect(s.achievements).toEqual(['hello-world', 'works-on-my-machine', 'spaghetti-code', 'clean-coder']);
  });

  it('"Spaghetti Code" unlocks from passive debt exactly at the first threshold', () => {
    // 1 agent: 3 debt/s. From 97 debt, 100 is reached after 1 s.
    expect(advance(stateWith({ debt: 97 }, { agent: 1 }), T0 + 999).achievements).not.toContain('spaghetti-code');
    expect(advance(stateWith({ debt: 97 }, { agent: 1 }), T0 + SECOND).achievements).toContain('spaghetti-code');
  });

  it('advance() with no elapsed time returns the identical state object', () => {
    const s = stateWith({}, { junior: 1 });
    expect(advance(s, T0)).toBe(s);
  });

  it('offline: exactly the cap is credited fully; one ms more is capped', () => {
    const s = stateWith({}, { junior: 1 });
    expect(applyOfflineProgress(s, T0 + SAVE.offlineCapMs).report.creditedMs).toBe(SAVE.offlineCapMs);
    const over = applyOfflineProgress(s, T0 + SAVE.offlineCapMs + 1).report;
    expect(over.creditedMs).toBe(SAVE.offlineCapMs);
    expect(over.elapsedMs).toBe(SAVE.offlineCapMs + 1);
  });

  it('offline: zero elapsed time yields an empty report and unchanged state', () => {
    const s = stateWith({ tokens: 7 }, { junior: 1 });
    expect(applyOfflineProgress(s, T0)).toEqual({ state: s, report: { elapsedMs: 0, creditedMs: 0, earned: 0 } });
  });

  it('offline: no debt growth means no debt achievement while away', () => {
    const { state } = applyOfflineProgress(stateWith({ debt: 99 }, { agent: 5 }), T0 + HOUR);
    expect(state.debt).toBe(99);
    expect(state.achievements).not.toContain('spaghetti-code');
  });

  it('offline: a game without generators earns nothing', () => {
    expect(applyOfflineProgress(stateWith({ tokens: 5 }), T0 + HOUR).report.earned).toBe(0);
  });

  it('offline: totalEarned and tokens grow by the same amount', () => {
    const before = stateWith({ tokens: 10, totalEarned: 50 }, { senior: 2 });
    const { state, report } = applyOfflineProgress(before, T0 + MINUTE);
    expect(state.tokens - before.tokens).toBeCloseTo(report.earned);
    expect(state.totalEarned - before.totalEarned).toBeCloseTo(report.earned);
    expect(report.earned).toBeCloseTo(16 * 60); // 2 × 8 TPS × 60 s
  });
});

describe('click power composition', () => {
  it('ignores unknown upgrade ids in the state', () => {
    expect(clickPower(stateWith({ upgrades: ['rm-rf' as UpgradeId] }))).toBe(1);
  });
});

// Added after mutation testing (docs/testing.md, M-01): the existing clock test only
// checked tokens, so deleting the whole "elapsed <= 0" branch went unnoticed.
describe('US-10 · offline progress when the clock went backwards (mutation-driven)', () => {
  it('reports zero time (not negative) and rebases the clock', () => {
    const s = stateWith({ tokens: 5 }, { junior: 1 });
    const { state, report } = applyOfflineProgress(s, T0 - HOUR);
    expect(report).toEqual({ elapsedMs: 0, creditedMs: 0, earned: 0 });
    expect(state.lastSimulatedAt).toBe(T0 - HOUR);
  });
});
