export type GeneratorId = 'intern' | 'junior' | 'senior' | 'copilot' | 'agent';
export type UpgradeId = 'keyboard' | 'vim' | 'darkmode';
export type AchievementId =
  | 'hello-world'
  | 'works-on-my-machine'
  | '10x-engineer'
  | 'spaghetti-code'
  | 'clean-coder';

export interface GeneratorDefinition {
  id: GeneratorId;
  name: string;
  description: string;
  basePrice: number;
  /** Tokens per second produced by one unit, before multipliers. */
  tps: number;
  /** Tech debt added per second by one unit. */
  debtPerSecond: number;
}

export type UpgradeEffect =
  | { kind: 'add'; amount: number }
  | { kind: 'multiply'; factor: number };

export interface UpgradeDefinition {
  id: UpgradeId;
  name: string;
  /** Flavour text; the mechanical effect is rendered from `effect`. */
  description: string;
  price: number;
  effect: UpgradeEffect;
}

export interface DebtThreshold {
  /** Debt level at which this penalty starts to apply (inclusive). */
  min: number;
  /** Multiplier applied to generator production (0.9 = −10 %). */
  multiplier: number;
  label: string;
}

export interface AchievementDefinition {
  id: AchievementId;
  name: string;
  description: string;
  isUnlocked: (state: GameState) => boolean;
}

export interface RefactorState {
  /** Timestamp (ms) at which the production penalty ends; null if never started. */
  endsAt: number | null;
  /** Timestamp (ms) at which the next sprint may start; null if never started. */
  cooldownEndsAt: number | null;
}

export interface GameState {
  schemaVersion: 1;
  tokens: number;
  totalEarned: number;
  debt: number;
  generators: Record<GeneratorId, number>;
  upgrades: UpgradeId[];
  /** Unlocked achievements in unlock order. */
  achievements: AchievementId[];
  refactor: RefactorState;
  stats: { clicks: number; refactors: number };
  /** Timestamp (ms) up to which production and debt have been simulated. */
  lastSimulatedAt: number;
}

export type ActionError =
  | 'INSUFFICIENT_TOKENS'
  | 'UNKNOWN_GENERATOR'
  | 'UNKNOWN_UPGRADE'
  | 'ALREADY_OWNED'
  | 'REFACTOR_ALREADY_ACTIVE'
  | 'REFACTOR_ON_COOLDOWN'
  | 'NO_DEBT';

export type ActionResult =
  | { ok: true; state: GameState }
  | { ok: false; error: ActionError };
