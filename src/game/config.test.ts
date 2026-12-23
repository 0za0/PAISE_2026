/**
 * Requirements oracle: the expected values below are transcribed by hand from the
 * tables in docs/mvp.md, NOT copied from config.ts. If someone changes a balancing
 * value without updating the spec (or vice versa), this file fails, so the
 * implementation cannot "test itself".
 */
import { describe, expect, it } from 'vitest';
import {
  ACHIEVEMENTS,
  BASE_CLICK_POWER,
  DEBT_THRESHOLDS,
  GENERATORS,
  PRICE_GROWTH,
  REFACTOR,
  SAVE,
  UPGRADES,
} from './config';

describe('US-01 · click upgrades match docs/mvp.md', () => {
  it('starts at 1 token per click', () => {
    expect(BASE_CLICK_POWER).toBe(1);
  });

  it.each([
    ['keyboard', 'Mechanische Tastatur', 50, { kind: 'add', amount: 1 }],
    ['vim', 'Vim-Kenntnisse', 500, { kind: 'multiply', factor: 2 }],
    ['darkmode', 'Dark Mode', 5_000, { kind: 'multiply', factor: 2 }],
  ])('%s: "%s" costs %d', (id, name, price, effect) => {
    expect(UPGRADES.find((u) => u.id === id)).toMatchObject({ name, price, effect });
  });

  it('has exactly the 3 MVP upgrades', () => {
    expect(UPGRADES).toHaveLength(3);
  });
});

describe('US-02 · generators match docs/mvp.md', () => {
  it.each([
    ['intern', 'Praktikant', 15, 0.1, 0.01],
    ['junior', 'Junior Dev', 100, 1, 0.05],
    ['senior', 'Senior Dev', 1_100, 8, 0.02],
    ['copilot', 'Copilot', 12_000, 47, 0.5],
    ['agent', 'KI-Agent', 130_000, 260, 3],
  ])('%s: "%s" base %d, %d TPS, %d debt/s', (id, name, basePrice, tps, debtPerSecond) => {
    expect(GENERATORS.find((g) => g.id === id)).toMatchObject({ name, basePrice, tps, debtPerSecond });
  });

  it('has exactly 5 generators, ordered by price (progression)', () => {
    expect(GENERATORS).toHaveLength(5);
    const prices = GENERATORS.map((g) => g.basePrice);
    expect([...prices].sort((a, b) => a - b)).toEqual(prices);
  });

  it('uses ×1.15 price growth', () => {
    expect(PRICE_GROWTH).toBe(1.15);
  });

  it('US-03: each AI generator creates more debt per unit than any human developer', () => {
    // "KI-Generatoren erzeugen mehr Debt als menschliche Devs." Interpreted per owned
    // unit. NOTE: per produced token the opposite holds (intern 0.1 debt/token vs.
    // copilot 0.011): see docs/testing.md, finding T-02 (balancing question for the PO).
    const debt = (id: string) => GENERATORS.find((g) => g.id === id)!.debtPerSecond;
    const maxHuman = Math.max(debt('intern'), debt('junior'), debt('senior'));
    expect(debt('copilot')).toBeGreaterThan(maxHuman);
    expect(debt('agent')).toBeGreaterThan(maxHuman);
  });
});

describe('US-03 · tech debt match docs/mvp.md', () => {
  it('has thresholds 100 / 500 / 2000 with −10 % / −25 % / −50 %', () => {
    expect(DEBT_THRESHOLDS.map((t) => [t.min, t.multiplier])).toEqual([
      [100, 0.9],
      [500, 0.75],
      [2_000, 0.5],
    ]);
  });

  it('refactoring sprint: −50 % debt, 30 s at half production, 2 min cooldown', () => {
    expect(REFACTOR.debtReduction).toBe(0.5);
    expect(REFACTOR.productionMultiplier).toBe(0.5);
    expect(REFACTOR.durationMs).toBe(30_000);
    expect(REFACTOR.cooldownMs).toBe(120_000);
  });
});

describe('US-10 · saving & achievements match docs/mvp.md', () => {
  it('autosaves every 10 s and caps offline progress at 8 h', () => {
    expect(SAVE.autosaveIntervalMs).toBe(10_000);
    expect(SAVE.offlineCapMs).toBe(8 * 60 * 60 * 1000);
  });

  it('defines the 5 MVP achievements', () => {
    expect(ACHIEVEMENTS.map((a) => a.name)).toEqual([
      'Hello World',
      'It works on my machine',
      '10x Engineer',
      'Spaghetti Code',
      'Clean Coder',
    ]);
  });

  it('has unique ids everywhere (ids are used as save keys)', () => {
    for (const list of [GENERATORS, UPGRADES, ACHIEVEMENTS]) {
      const ids = list.map((x) => x.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});
