/**
 * Property-based tests: invariants that must hold for ALL inputs, derived from the
 * requirements rather than from the implementation. fast-check generates hundreds
 * of states/action sequences per property (fixed seed, see tests/helpers/fc.ts).
 */
import { describe, expect, it } from 'vitest';
import { GENERATORS, REFACTOR, SAVE } from './config';
import {
  advance,
  applyOfflineProgress,
  buyGenerator,
  buyUpgrade,
  click,
  createInitialState,
  generatorPrice,
  rawTps,
  startRefactor,
} from './engine';
import { parseSave, serializeState } from './persistence';
import type { GameState } from './types';
import { T0, isWellFormed } from '../../tests/helpers/fixtures';
import { type Step, fc, forward, gameState, generatorId, step } from '../../tests/helpers/fc';

const relClose = (a: number, b: number, rel = 1e-9) => Math.abs(a - b) <= rel * Math.max(1, Math.abs(a), Math.abs(b));

function play(steps: Step[]): GameState {
  let now = T0;
  let s = createInitialState(T0);
  for (const st of steps) {
    switch (st.kind) {
      case 'wait':
        now += st.ms;
        s = advance(s, now);
        break;
      case 'click':
        s = click(s, now);
        break;
      case 'buyGenerator': {
        const r = buyGenerator(s, st.id, now);
        if (r.ok) s = r.state;
        break;
      }
      case 'buyUpgrade': {
        const r = buyUpgrade(s, st.id, now);
        if (r.ok) s = r.state;
        break;
      }
      case 'refactor': {
        const r = startRefactor(s, now);
        if (r.ok) s = r.state;
        break;
      }
    }
  }
  return s;
}

describe('US-02/US-03 · simulation invariants', () => {
  it('splitting a time span into two advance() calls gives the same result as one call', () => {
    fc.assert(
      fc.property(gameState, forward, forward, (s, a, b) => {
        const once = advance(s, T0 + a + b);
        const twice = advance(advance(s, T0 + a), T0 + a + b);
        expect(relClose(once.tokens, twice.tokens, 1e-7)).toBe(true);
        expect(relClose(once.debt, twice.debt, 1e-7)).toBe(true);
      }),
    );
  });

  it('time moving forward never decreases tokens, totalEarned or debt', () => {
    fc.assert(
      fc.property(gameState, forward, (s, dt) => {
        const next = advance(s, T0 + dt);
        expect(next.tokens).toBeGreaterThanOrEqual(s.tokens);
        expect(next.totalEarned).toBeGreaterThanOrEqual(s.totalEarned);
        expect(next.debt).toBeGreaterThanOrEqual(s.debt);
      }),
    );
  });

  it('production never exceeds raw TPS × time and is at least the worst-case penalty', () => {
    // Worst case per spec: −50 % debt and −50 % sprint → ×0.25.
    fc.assert(
      fc.property(gameState, forward, (s, dt) => {
        const earned = advance(s, T0 + dt).tokens - s.tokens;
        const max = rawTps(s) * (dt / 1000);
        expect(earned).toBeLessThanOrEqual(max * (1 + 1e-9) + 1e-9);
        expect(earned).toBeGreaterThanOrEqual(max * 0.25 * (1 - 1e-9) - 1e-9);
      }),
    );
  });

  it('generator prices strictly increase with every purchase and never drop below the base price', () => {
    fc.assert(
      fc.property(generatorId, fc.integer({ min: 0, max: 300 }), (id, n) => {
        const base = GENERATORS.find((g) => g.id === id)!.basePrice;
        expect(generatorPrice(id, n)).toBeGreaterThanOrEqual(base);
        expect(generatorPrice(id, n + 1)).toBeGreaterThan(generatorPrice(id, n));
      }),
    );
  });
});

describe('MVP · random play sessions', () => {
  const session = fc.array(step, { maxLength: 60 });

  it('any sequence of player actions keeps the state well-formed (no NaN, nothing negative)', () => {
    fc.assert(
      fc.property(session, (steps) => {
        const s = play(steps);
        expect(isWellFormed(s)).toBe(true);
        expect(s.totalEarned).toBeGreaterThanOrEqual(s.tokens - 1e-6);
        expect(new Set(s.achievements).size).toBe(s.achievements.length);
        expect(new Set(s.upgrades).size).toBe(s.upgrades.length);
      }),
    );
  });

  it('refactor sprints never overlap and respect the cooldown', () => {
    fc.assert(
      fc.property(session, (steps) => {
        let now = T0;
        let s = createInitialState(T0);
        let lastSprint = -Infinity;
        for (const st of steps) {
          if (st.kind === 'wait') now += st.ms;
          if (st.kind === 'click') s = click(s, now);
          if (st.kind === 'buyGenerator') s = { ...s, tokens: s.tokens + 1e6 };
          if (st.kind === 'buyGenerator') s = (buyGenerator(s, st.id, now) as { state?: GameState }).state ?? s;
          if (st.kind === 'refactor') {
            s = { ...s, debt: s.debt + 10 };
            const r = startRefactor(s, now);
            if (r.ok) {
              expect(now - lastSprint).toBeGreaterThanOrEqual(REFACTOR.cooldownMs);
              lastSprint = now;
              s = r.state;
            }
          }
        }
      }),
    );
  });

  it('any reachable state survives a save → load round trip unchanged', () => {
    fc.assert(
      fc.property(session, fc.integer({ min: 0, max: 1e9 }), (steps, savedAfter) => {
        const s = play(steps);
        const parsed = parseSave(serializeState(s, s.lastSimulatedAt + savedAfter));
        expect(parsed).toEqual({ ok: true, state: s });
      }),
    );
  });
});

describe('US-10 · offline progress invariants', () => {
  it('never credits more than the 8 h cap and never changes debt', () => {
    fc.assert(
      fc.property(gameState, fc.integer({ min: 0, max: 30 * 24 * 3_600_000 }), (s, dt) => {
        const { state, report } = applyOfflineProgress(s, T0 + dt);
        expect(report.creditedMs).toBeLessThanOrEqual(SAVE.offlineCapMs);
        expect(report.creditedMs).toBe(Math.min(dt, SAVE.offlineCapMs));
        expect(report.earned).toBeLessThanOrEqual(rawTps(s) * (SAVE.offlineCapMs / 1000) * (1 + 1e-9) + 1e-9);
        expect(state.debt).toBe(s.debt);
        expect(state.lastSimulatedAt).toBe(T0 + dt);
      }),
    );
  });
});
