/**
 * Robustness of save loading against arbitrary input ("Ein beschädigter oder alter
 * Spielstand führt nicht zum Absturz"). fast-check generates random JSON documents,
 * random strings and mutated real saves.
 */
import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, GENERATORS, REFACTOR, UPGRADES } from './config';
import { advance } from './engine';
import { parseSave, serializeState } from './persistence';
import { HOUR, T0, isWellFormed, stateWith } from '../../tests/helpers/fixtures';
import { fc } from '../../tests/helpers/fc';

const validSave = serializeState(stateWith({ tokens: 10, totalEarned: 20, debt: 5 }, { junior: 2 }), T0);
const known = <T extends { id: string }>(list: readonly T[]) => new Set(list.map((x) => x.id));

function expectSafe(raw: string) {
  const result = parseSave(raw); // must never throw
  if (!result.ok) {
    expect(result.reason).toEqual(expect.any(String));
    return;
  }
  const s = result.state;
  expect(isWellFormed(s)).toBe(true);
  expect(s.upgrades.every((id) => known(UPGRADES).has(id))).toBe(true);
  expect(s.achievements.every((id) => known(ACHIEVEMENTS).has(id))).toBe(true);
  expect(Object.keys(s.generators).sort()).toEqual([...known(GENERATORS)].sort());
  expect(s.totalEarned).toBeGreaterThanOrEqual(s.tokens);
  // Sprint timers are bounded by the save's own clock.
  if (s.refactor.endsAt !== null) expect(s.refactor.endsAt).toBeLessThanOrEqual(s.lastSimulatedAt + REFACTOR.durationMs);
  if (s.refactor.cooldownEndsAt !== null) {
    expect(s.refactor.cooldownEndsAt).toBeLessThanOrEqual(s.lastSimulatedAt + REFACTOR.cooldownMs);
  }
  // And one hour of simulation afterwards still yields a well-formed state.
  expect(isWellFormed(advance(s, s.lastSimulatedAt + HOUR))).toBe(true);
}

describe('US-10 · parseSave never crashes and never returns an invalid state', () => {
  it('for arbitrary strings', () => {
    fc.assert(fc.property(fc.string(), expectSafe));
  });

  it('for arbitrary JSON documents', () => {
    fc.assert(fc.property(fc.jsonValue(), (v) => expectSafe(JSON.stringify(v))));
  });

  it('for a real save with one field replaced by arbitrary JSON', () => {
    const fields = Object.keys(JSON.parse(validSave) as object);
    fc.assert(
      fc.property(fc.constantFrom(...fields), fc.jsonValue(), (field, value) => {
        const data = JSON.parse(validSave) as Record<string, unknown>;
        data[field] = value;
        expectSafe(JSON.stringify(data));
      }),
    );
  });

  it('for a real save with hostile nested values', () => {
    const hostileNumber = fc.oneof(
      fc.double(),
      fc.constantFrom(1e306, -1, 0.5, Number.MAX_SAFE_INTEGER, 9e15),
    );
    fc.assert(
      fc.property(
        fc.dictionary(fc.constantFrom(...GENERATORS.map((g) => g.id), 'hacker', '__proto__'), hostileNumber),
        fc.record({ endsAt: hostileNumber, cooldownEndsAt: hostileNumber }),
        (generators, refactor) => {
          const data = JSON.parse(validSave) as Record<string, unknown>;
          expectSafe(JSON.stringify({ ...data, generators, refactor }));
        },
      ),
    );
  });
});
