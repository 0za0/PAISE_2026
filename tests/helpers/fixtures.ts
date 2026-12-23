/**
 * Shared, deterministic test fixtures. Tests never read the real clock: every
 * timestamp is derived from the fixed epoch T0.
 */
import { createInitialState } from '../../src/game/engine';
import type { StorageLike } from '../../src/game/persistence';
import type { ActionResult, GameState, GeneratorId } from '../../src/game/types';

/** 2027-01-15T08:00:00Z: fixed "now" for all tests. */
export const T0 = 1_800_000_000_000;
export const SECOND = 1_000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;

/** A fresh game at T0 with selected fields and generator counts overridden. */
export function stateWith(
  patch: Partial<GameState> = {},
  generators: Partial<Record<GeneratorId, number>> = {},
): GameState {
  const base = createInitialState(T0);
  return { ...base, ...patch, generators: { ...base.generators, ...generators } };
}

/** Asserts that an engine action succeeded and returns the new state. */
export function unwrap(result: ActionResult): GameState {
  if (!result.ok) throw new Error(`Expected success, got ${result.error}`);
  return result.state;
}

/** In-memory replacement for localStorage, with switchable failure modes. */
export class MemoryStorage implements StorageLike {
  readonly data = new Map<string, string>();
  failReads = false;
  failWrites = false;

  getItem(key: string): string | null {
    if (this.failReads) throw new Error('SecurityError: storage blocked');
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    if (this.failWrites) throw new Error('QuotaExceededError');
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    if (this.failWrites) throw new Error('SecurityError: storage blocked');
    this.data.delete(key);
  }
}

/** True if every numeric field of the state is a finite, non-negative number. */
export function isWellFormed(state: GameState): boolean {
  const numbers = [
    state.tokens,
    state.totalEarned,
    state.debt,
    state.lastSimulatedAt,
    state.stats.clicks,
    state.stats.refactors,
    ...Object.values(state.generators),
  ];
  return numbers.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0);
}
