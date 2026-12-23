/**
 * Integration test IT-1: game engine + persistence + storage working together over
 * a whole "play → close browser → reopen" cycle. Unlike the unit tests, nothing is
 * stubbed except the browser's localStorage (an in-memory implementation).
 */
import { describe, expect, it } from 'vitest';
import { SAVE } from '../../src/game/config';
import {
  advance,
  applyOfflineProgress,
  buyGenerator,
  buyUpgrade,
  click,
  createInitialState,
  effectiveTps,
  startRefactor,
} from '../../src/game/engine';
import { backupCorruptSave, loadGame, saveGame } from '../../src/game/persistence';
import type { GameState } from '../../src/game/types';
import { HOUR, MINUTE, MemoryStorage, SECOND, T0, unwrap } from '../helpers/fixtures';

/** Reopening the game: load, then credit offline progress, like useGame's boot(). */
function reopen(storage: MemoryStorage, now: number) {
  const loaded = loadGame(storage);
  if (loaded.kind !== 'loaded') throw new Error(`expected a save, got ${loaded.kind}`);
  return applyOfflineProgress(loaded.state, now);
}

describe('IT-1 · save → close → reopen cycle (engine + persistence)', () => {
  it('a played session survives closing the browser, and offline progress is credited once', () => {
    const storage = new MemoryStorage();
    let now = T0;
    let s: GameState = createInitialState(now);

    // Session 1: 90 clicks (90 tokens − 15 − 18 for interns − 50 keyboard), buy two interns and the keyboard.
    for (let i = 0; i < 90; i++) s = click(s, (now += 100));
    s = unwrap(buyGenerator(s, 'intern', now));
    s = unwrap(buyGenerator(s, 'intern', now));
    s = unwrap(buyUpgrade(s, 'keyboard', (now += SECOND)));
    expect(saveGame(s, storage, now)).toEqual({ ok: true });

    // Closed for 3 hours.
    const closedFor = 3 * HOUR;
    const { state: reopened, report } = reopen(storage, now + closedFor);
    expect(report.elapsedMs).toBe(closedFor);
    // 2 interns × 0.1 TPS × 10 800 s = 2 160 (debt stays at its saved value < 100: no penalty).
    expect(report.earned).toBeCloseTo(2_160, 6);
    expect(reopened.tokens).toBeCloseTo(s.tokens + 2_160, 6);
    expect(reopened.debt).toBe(s.debt);
    expect(reopened.upgrades).toEqual(['keyboard']);
    expect(reopened.stats.clicks).toBe(90);
    expect(reopened.achievements).toEqual(['hello-world', 'works-on-my-machine']);

    // Saving right after reopening and reopening again must not credit the same time twice.
    saveGame(reopened, storage, now + closedFor);
    expect(reopen(storage, now + closedFor).report.earned).toBe(0);
  });

  it('a refactor sprint running at save time ends correctly while the game is closed', () => {
    const storage = new MemoryStorage();
    let s = createInitialState(T0);
    s = { ...s, tokens: 1_000 };
    for (let i = 0; i < 5; i++) s = unwrap(buyGenerator(s, 'junior', T0));
    s = unwrap(startRefactor({ ...s, debt: 300 }, T0)); // debt → 150 (×0.9), sprint ×0.5 for 30 s
    saveGame(s, storage, T0 + 10 * SECOND);

    const { state, report } = reopen(storage, T0 + 10 * MINUTE);
    // 5 TPS × 0.9 × (0.5 × 30 s + 570 s) = 2 632.5
    expect(report.earned).toBeCloseTo(2_632.5, 6);
    expect(effectiveTps(state, T0 + 10 * MINUTE)).toBeCloseTo(5 * 0.9);
    // Cooldown (2 min from start) is over after reopening: a new sprint is possible.
    expect(startRefactor(state, T0 + 10 * MINUTE).ok).toBe(true);
  });

  it('offline progress is capped at 8 h even after a week away', () => {
    const storage = new MemoryStorage();
    saveGame({ ...createInitialState(T0), generators: { ...createInitialState(T0).generators, senior: 1 } }, storage, T0);
    const { report } = reopen(storage, T0 + 7 * 24 * HOUR);
    expect(report.creditedMs).toBe(SAVE.offlineCapMs);
    expect(report.earned).toBeCloseTo(8 * 8 * 3_600); // 8 TPS × 8 h
  });

  it('a corrupt save is kept as backup and never overwrites progress silently', () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE.storageKey, '{"tokens": 9000, "truncated');
    const loaded = loadGame(storage);
    expect(loaded.kind).toBe('corrupt');
    if (loaded.kind !== 'corrupt') return;

    backupCorruptSave(storage, loaded.raw, T0);
    saveGame(createInitialState(T0), storage, T0); // new game autosaves over the main key
    expect(storage.getItem(`${SAVE.storageKey}.corrupt.${T0}`)).toBe('{"tokens": 9000, "truncated');
    expect(loadGame(storage).kind).toBe('loaded');
  });

  it('a failing storage (quota exceeded) never loses the in-memory game', () => {
    const storage = new MemoryStorage();
    let s = click(createInitialState(T0), T0);
    storage.failWrites = true;
    expect(saveGame(s, storage, T0)).toEqual({ ok: false, error: 'WRITE_FAILED' });
    s = advance(click(s, T0 + SECOND), T0 + 2 * SECOND);
    expect(s.stats.clicks).toBe(2);
    storage.failWrites = false;
    expect(saveGame(s, storage, T0 + 2 * SECOND)).toEqual({ ok: true });
    expect(loadGame(storage)).toMatchObject({ kind: 'loaded', state: { stats: { clicks: 2 } } });
  });
});
