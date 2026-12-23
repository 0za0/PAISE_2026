/**
 * fast-check configured for reproducible runs: a fixed seed by default, so CI and
 * every developer machine generate the same inputs. Override with FC_SEED=<n> to
 * explore new inputs locally; a failure prints the seed and path needed to replay it.
 */
import * as fc from 'fast-check';
import { GENERATORS, UPGRADES } from '../../src/game/config';
import type { GameState, GeneratorId, UpgradeId } from '../../src/game/types';
import { HOUR, T0, stateWith } from './fixtures';

const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
const envSeed = Number(env?.FC_SEED);
fc.configureGlobal({ seed: Number.isFinite(envSeed) ? envSeed : 20_261_221, numRuns: 300 });

export { fc };

export const generatorId = fc.constantFrom(...GENERATORS.map((g) => g.id)) as fc.Arbitrary<GeneratorId>;
export const upgradeId = fc.constantFrom(...UPGRADES.map((u) => u.id)) as fc.Arbitrary<UpgradeId>;

const count = fc.integer({ min: 0, max: 200 });

/** Any reachable-looking game state at T0, including a sprint in progress. */
export const gameState: fc.Arbitrary<GameState> = fc
  .record({
    tokens: fc.double({ min: 0, max: 1e9, noNaN: true }),
    debt: fc.double({ min: 0, max: 5_000, noNaN: true }),
    generators: fc.record({ intern: count, junior: count, senior: count, copilot: count, agent: count }),
    upgrades: fc.subarray(UPGRADES.map((u) => u.id)),
    sprintStartedAgo: fc.option(fc.integer({ min: 0, max: 200_000 }), { nil: null }),
  })
  .map(({ tokens, debt, generators, upgrades, sprintStartedAgo }) =>
    stateWith(
      {
        tokens,
        totalEarned: tokens,
        debt,
        upgrades,
        refactor:
          sprintStartedAgo === null
            ? { endsAt: null, cooldownEndsAt: null }
            : { endsAt: T0 - sprintStartedAgo + 30_000, cooldownEndsAt: T0 - sprintStartedAgo + 120_000 },
      },
      generators,
    ),
  );

/** Forward time offsets in ms, from 1 ms up to 10 hours. */
export const forward = fc.integer({ min: 1, max: 10 * HOUR });

/** One player action or a pause, relative to the previous step. */
export type Step =
  | { kind: 'wait'; ms: number }
  | { kind: 'click' }
  | { kind: 'buyGenerator'; id: GeneratorId }
  | { kind: 'buyUpgrade'; id: UpgradeId }
  | { kind: 'refactor' };

export const step: fc.Arbitrary<Step> = fc.oneof(
  fc.record({ kind: fc.constant('wait' as const), ms: fc.integer({ min: 0, max: 5 * 60_000 }) }),
  fc.constant({ kind: 'click' as const }),
  fc.record({ kind: fc.constant('buyGenerator' as const), id: generatorId }),
  fc.record({ kind: fc.constant('buyUpgrade' as const), id: upgradeId }),
  fc.constant({ kind: 'refactor' as const }),
);
