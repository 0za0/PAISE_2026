import { describe, expect, it } from 'vitest';
import { SAVE } from './config';
import { createInitialState } from './engine';
import { backupCorruptSave, loadGame, parseSave, saveGame, type StorageLike } from './persistence';
import type { GameState } from './types';

const T0 = 1_800_000_000_000;

class MemoryStorage implements StorageLike {
  data = new Map<string, string>();
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
}

const sampleState = (): GameState => ({
  ...createInitialState(T0),
  tokens: 120.5,
  totalEarned: 240.5,
  debt: 18,
  generators: { intern: 3, junior: 2, senior: 0, copilot: 0, agent: 0 },
  upgrades: ['keyboard'],
  achievements: ['hello-world', 'works-on-my-machine'],
  refactor: { endsAt: T0 - 1000, cooldownEndsAt: T0 + 5000 },
  stats: { clicks: 42, refactors: 1 },
});

describe('save / load', () => {
  it('round-trips the full game state', () => {
    const storage = new MemoryStorage();
    const state = sampleState();
    expect(saveGame(state, storage, T0)).toEqual({ ok: true });
    expect(loadGame(storage)).toEqual({ kind: 'loaded', state });
  });

  it('reports empty and unavailable storage', () => {
    expect(loadGame(new MemoryStorage())).toEqual({ kind: 'empty' });
    expect(loadGame(null)).toEqual({ kind: 'unavailable' });
    expect(saveGame(sampleState(), null, T0)).toEqual({ ok: false, error: 'STORAGE_UNAVAILABLE' });
  });

  it('reports write failures (e.g. quota exceeded) instead of throwing', () => {
    const storage = new MemoryStorage();
    storage.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    expect(saveGame(sampleState(), storage, T0)).toEqual({ ok: false, error: 'WRITE_FAILED' });
  });

  it('flags invalid JSON as corrupt and can back it up', () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE.storageKey, '{not json');
    const result = loadGame(storage);
    expect(result.kind).toBe('corrupt');
    if (result.kind === 'corrupt') backupCorruptSave(storage, result.raw, T0);
    expect(storage.getItem(`${SAVE.storageKey}.corrupt.${T0}`)).toBe('{not json');
  });
});

describe('parseSave validation', () => {
  const serialize = (patch: Record<string, unknown>) => JSON.stringify({ ...sampleState(), ...patch });

  it.each([
    ['negative tokens', { tokens: -5 }],
    ['string tokens', { tokens: '999999' }],
    ['missing timestamp', { lastSimulatedAt: undefined }],
    ['NaN-like debt', { debt: null }],
  ])('rejects %s', (_, patch) => {
    expect(parseSave(serialize(patch)).ok).toBe(false);
  });

  it('rejects saves from a newer version and unknown versions', () => {
    expect(parseSave(serialize({ schemaVersion: 99 }))).toMatchObject({ ok: false });
    expect(parseSave(serialize({ schemaVersion: 'x' }))).toMatchObject({ ok: false });
    expect(parseSave('[]')).toMatchObject({ ok: false });
  });

  it('drops unknown ids and sanitises counts', () => {
    const result = parseSave(
      serialize({
        generators: { intern: 2.7, junior: -3, hacker: 99 },
        upgrades: ['keyboard', 'keyboard', 'rm-rf'],
        achievements: ['hello-world', '<script>'],
        refactor: { endsAt: 'soon' },
        stats: undefined,
      }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.generators).toEqual({ intern: 2, junior: 0, senior: 0, copilot: 0, agent: 0 });
    expect(result.state.upgrades).toEqual(['keyboard']);
    expect(result.state.achievements).toEqual(['hello-world']);
    expect(result.state.refactor).toEqual({ endsAt: null, cooldownEndsAt: null });
    expect(result.state.stats).toEqual({ clicks: 0, refactors: 0 });
  });
});
