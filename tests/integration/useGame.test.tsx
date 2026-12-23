/**
 * Integration test IT-2: the React controller (useGame) wired to the real engine,
 * the real persistence module and jsdom's real localStorage. Only time is faked
 * (vi.useFakeTimers), so the 100 ms tick and the 10 s autosave run deterministically.
 */
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SAVE, TICK_INTERVAL_MS } from '../../src/game/config';
import { createInitialState } from '../../src/game/engine';
import { serializeState } from '../../src/game/persistence';
import type { GameState } from '../../src/game/types';
import { useGame } from '../../src/game/useGame';
import { HOUR, SECOND, T0 } from '../helpers/fixtures';

const KEY = SAVE.storageKey;

function storedState(): GameState & { lastSavedAt: number } {
  const raw = window.localStorage.getItem(KEY);
  if (raw === null) throw new Error('nothing saved');
  return JSON.parse(raw) as GameState & { lastSavedAt: number };
}

function seedSave(patch: Partial<GameState>, savedAt: number) {
  const state = { ...createInitialState(savedAt), ...patch };
  window.localStorage.setItem(KEY, serializeState(state, savedAt));
}

/** Jump the clock forward like a backgrounded tab would, then let one tick run. */
function elapse(ms: number) {
  act(() => {
    vi.setSystemTime(Date.now() + ms - TICK_INTERVAL_MS);
    vi.advanceTimersByTime(TICK_INTERVAL_MS);
  });
}

beforeEach(() => {
  vi.useFakeTimers({ now: T0 });
});

describe('IT-2 · useGame boot paths', () => {
  it('starts a new game with an empty browser profile', () => {
    const { result } = renderHook(() => useGame());
    expect(result.current.state).toEqual(createInitialState(T0));
    expect(result.current.notice).toBeNull();
    expect(result.current.storageAvailable).toBe(true);
  });

  it('restores a save and credits + reports offline progress after ≥ 30 s', () => {
    seedSave({ tokens: 10, totalEarned: 10, generators: { ...createInitialState(0).generators, junior: 2 } }, T0 - 2 * HOUR);
    const { result } = renderHook(() => useGame());
    expect(result.current.state.tokens).toBeCloseTo(10 + 2 * 7_200);
    expect(result.current.notice).toEqual({
      kind: 'offline',
      report: { elapsedMs: 2 * HOUR, creditedMs: 2 * HOUR, earned: expect.closeTo(14_400, 6) },
    });
  });

  it('credits but does not report short absences (< 30 s)', () => {
    seedSave({ generators: { ...createInitialState(0).generators, junior: 1 } }, T0 - 10 * SECOND);
    const { result } = renderHook(() => useGame());
    expect(result.current.state.tokens).toBeCloseTo(10);
    expect(result.current.notice).toBeNull();
  });

  it('keeps a backup of a corrupt save and tells the player', () => {
    window.localStorage.setItem(KEY, '{broken');
    const { result } = renderHook(() => useGame());
    expect(result.current.notice).toEqual({ kind: 'corrupt', reason: 'Spielstand ist kein gültiges JSON.' });
    expect(result.current.state).toEqual(createInitialState(T0));
    const backups = Object.keys(window.localStorage).filter((k) => k.startsWith(`${KEY}.corrupt.`));
    expect(backups).toHaveLength(1);
    expect(window.localStorage.getItem(backups[0]!)).toBe('{broken');
  });

  it('keeps playing without saving when localStorage is blocked', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    const { result } = renderHook(() => useGame());
    expect(result.current.storageAvailable).toBe(false);
    expect(result.current.notice).toEqual({ kind: 'storage-unavailable' });
    act(() => result.current.click());
    expect(result.current.state.tokens).toBe(1);
  });
});

describe('IT-2 · useGame simulation and autosave', () => {
  it('produces tokens on the 100 ms tick from elapsed time', () => {
    seedSave({ generators: { ...createInitialState(0).generators, senior: 1 } }, T0);
    const { result } = renderHook(() => useGame());
    act(() => vi.advanceTimersByTime(5 * SECOND));
    expect(result.current.state.tokens).toBeCloseTo(40); // 8 TPS × 5 s
  });

  it('a throttled background tab loses no production (one late tick catches up)', () => {
    seedSave({ generators: { ...createInitialState(0).generators, senior: 1 } }, T0);
    const { result } = renderHook(() => useGame());
    elapse(10 * 60 * SECOND);
    expect(result.current.state.tokens).toBeCloseTo(8 * 600);
  });

  it('autosaves every 10 s with the current state', () => {
    const { result } = renderHook(() => useGame());
    act(() => result.current.click());
    expect(window.localStorage.getItem(KEY)).toBeNull();
    act(() => vi.advanceTimersByTime(SAVE.autosaveIntervalMs));
    expect(storedState()).toMatchObject({ tokens: 1, stats: { clicks: 1 }, lastSavedAt: T0 + 10 * SECOND });
    expect(result.current.saveStatus).toEqual({ at: T0 + 10 * SECOND, ok: true });
  });

  it('saves immediately when the tab is hidden or closed', () => {
    const { result } = renderHook(() => useGame());
    act(() => result.current.click());
    act(() => {
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(storedState().stats.clicks).toBe(1);

    act(() => result.current.click());
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(storedState().stats.clicks).toBe(2);
  });

  it('reports a failed save (quota exceeded) without losing the game', () => {
    const { result } = renderHook(() => useGame());
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    act(() => result.current.click());
    act(() => result.current.save());
    expect(result.current.saveStatus).toEqual({ at: T0, ok: false });
    expect(result.current.state.tokens).toBe(1);
  });
});

describe('IT-2 · useGame actions', () => {
  it('ignores invalid actions without changing state (negative cases)', () => {
    const { result } = renderHook(() => useGame());
    const before = result.current.state;
    act(() => result.current.buyGenerator('intern')); // 0 tokens
    act(() => result.current.buyUpgrade('keyboard'));
    act(() => result.current.startRefactor()); // no debt
    expect(result.current.state).toBe(before);
  });

  it('reset deletes the save and starts over', () => {
    seedSave({ tokens: 999, totalEarned: 999, stats: { clicks: 5, refactors: 0 } }, T0);
    const { result } = renderHook(() => useGame());
    act(() => vi.advanceTimersByTime(SECOND));
    act(() => result.current.reset());
    expect(window.localStorage.getItem(KEY)).toBeNull();
    expect(result.current.state).toEqual(createInitialState(T0 + SECOND));
    expect(result.current.notice).toBeNull();
  });

  it('stops ticking and autosaving after unmount (no leaked intervals)', () => {
    // Note: vi.getTimerCount() is NOT 0 here; React's scheduler owns 2 short-lived
    // timers. Asserting on our own intervals is the meaningful check (see T-05).
    const setSpy = vi.spyOn(window, 'setInterval');
    const clearSpy = vi.spyOn(window, 'clearInterval');
    const { result, unmount } = renderHook(() => useGame());
    act(() => result.current.click());
    unmount();
    const created = setSpy.mock.results.map((r) => r.value as number);
    expect(created).toHaveLength(2); // tick + autosave
    expect(clearSpy.mock.calls.map(([id]) => id).sort()).toEqual([...created].sort());
    act(() => vi.advanceTimersByTime(60 * SECOND));
    expect(window.localStorage.getItem(KEY)).toBeNull();
  });
});
