/**
 * Central balancing configuration. All values are starting points from docs/mvp.md
 * and can be tuned here without touching game logic.
 */
import type {
  AchievementDefinition,
  DebtThreshold,
  GeneratorDefinition,
  GeneratorId,
  UpgradeDefinition,
  UpgradeId,
} from './types';

export const BASE_CLICK_POWER = 1;

/** Price after n purchases: ceil(basePrice × PRICE_GROWTH^n). */
export const PRICE_GROWTH = 1.15;

export const GENERATORS: readonly GeneratorDefinition[] = [
  {
    id: 'intern',
    name: 'Praktikant',
    description: 'Kopiert Code von Stack Overflow. Meistens den aus der Frage.',
    basePrice: 15,
    tps: 0.1,
    debtPerSecond: 0.01,
  },
  {
    id: 'junior',
    name: 'Junior Dev',
    description: 'Motiviert, schnell und hat noch nie von Edge Cases gehört.',
    basePrice: 100,
    tps: 1,
    debtPerSecond: 0.05,
  },
  {
    id: 'senior',
    name: 'Senior Dev',
    description: 'Schreibt wenig Code, löscht viel. Sagt oft „it depends“.',
    basePrice: 1_100,
    tps: 8,
    debtPerSecond: 0.02,
  },
  {
    id: 'copilot',
    name: 'Copilot',
    description: 'Vervollständigt alles. Auch Dinge, die nie hätten existieren sollen.',
    basePrice: 12_000,
    tps: 47,
    debtPerSecond: 0.5,
  },
  {
    id: 'agent',
    name: 'KI-Agent',
    description: 'Arbeitet autonom. Hat gestern drei neue Frameworks erfunden.',
    basePrice: 130_000,
    tps: 260,
    debtPerSecond: 3,
  },
];

/**
 * Builds an id → definition table WITHOUT a prototype, so lookups for keys such as
 * "constructor" or "__proto__" return undefined instead of Object.prototype members
 * (bug B-01, docs/testing.md).
 */
function lookupTable<K extends string, V extends { id: K }>(items: readonly V[]): Readonly<Record<K, V>> {
  return Object.freeze(Object.assign(Object.create(null) as Record<K, V>, Object.fromEntries(items.map((i) => [i.id, i]))));
}

export const GENERATOR_BY_ID = lookupTable<GeneratorId, GeneratorDefinition>(GENERATORS);

export const UPGRADES: readonly UpgradeDefinition[] = [
  {
    id: 'keyboard',
    name: 'Mechanische Tastatur',
    description: 'Das Großraumbüro hasst dich.',
    price: 50,
    effect: { kind: 'add', amount: 1 },
  },
  {
    id: 'vim',
    name: 'Vim-Kenntnisse',
    description: 'Du weißt jetzt sogar, wie man es beendet.',
    price: 500,
    effect: { kind: 'multiply', factor: 2 },
  },
  {
    id: 'darkmode',
    name: 'Dark Mode',
    description: 'Bugs mögen kein Licht.',
    price: 5_000,
    effect: { kind: 'multiply', factor: 2 },
  },
];

export const UPGRADE_BY_ID = lookupTable<UpgradeId, UpgradeDefinition>(UPGRADES);

/** Must be sorted ascending by `min`. */
export const DEBT_THRESHOLDS: readonly DebtThreshold[] = [
  { min: 100, multiplier: 0.9, label: 'Code Smells' },
  { min: 500, multiplier: 0.75, label: 'Spaghetti Code' },
  { min: 2_000, multiplier: 0.5, label: 'Big Ball of Mud' },
];

export const REFACTOR = {
  /** Fraction of current debt removed when a sprint starts. */
  debtReduction: 0.5,
  /** Generator production multiplier while the sprint runs. */
  productionMultiplier: 0.5,
  durationMs: 30_000,
  /** Measured from the start of the sprint. */
  cooldownMs: 120_000,
  /** A sprint needs at least this much debt, so it can't be wasted on rounding dust. */
  minDebt: 1,
} as const;

export const SAVE = {
  storageKey: 'software-engineer-simulator.save',
  autosaveIntervalMs: 10_000,
  offlineCapMs: 8 * 60 * 60 * 1000,
  /** Offline reports shorter than this are not shown to the player. */
  offlineReportMinMs: 30_000,
} as const;

export const TICK_INTERVAL_MS = 100;

export const ACHIEVEMENTS: readonly AchievementDefinition[] = [
  {
    id: 'hello-world',
    name: 'Hello World',
    description: 'Schreibe deine erste Zeile Code.',
    isUnlocked: (s) => s.stats.clicks >= 1,
  },
  {
    id: 'works-on-my-machine',
    name: 'It works on my machine',
    description: 'Kaufe deinen ersten Generator.',
    isUnlocked: (s) => totalGenerators(s.generators) >= 1,
  },
  {
    id: '10x-engineer',
    name: '10x Engineer',
    description: 'Besitze 10 Generatoren.',
    isUnlocked: (s) => totalGenerators(s.generators) >= 10,
  },
  {
    id: 'spaghetti-code',
    name: 'Spaghetti Code',
    description: 'Erreiche die erste Tech-Debt-Schwelle.',
    isUnlocked: (s) => s.debt >= (DEBT_THRESHOLDS[0]?.min ?? Infinity),
  },
  {
    id: 'clean-coder',
    name: 'Clean Coder',
    description: 'Starte deinen ersten Refactoring Sprint.',
    isUnlocked: (s) => s.stats.refactors >= 1,
  },
];

function totalGenerators(generators: Record<GeneratorId, number>): number {
  return Object.values(generators).reduce((sum, n) => sum + n, 0);
}
