/**
 * Game controller: owns GameState, turns UI intents into engine calls, runs the
 * simulation tick and autosave. Contains no game rules itself.
 */
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { SAVE, TICK_INTERVAL_MS } from './config';
import {
  advance,
  applyOfflineProgress,
  buyGenerator,
  buyUpgrade,
  click,
  createInitialState,
  startRefactor,
  type OfflineReport,
} from './engine';
import {
  backupCorruptSave,
  clearSave,
  getBrowserStorage,
  loadGame,
  saveGame,
  type StorageLike,
} from './persistence';
import type { ActionResult, GameState, GeneratorId, UpgradeId } from './types';

type Action =
  | { type: 'TICK'; now: number }
  | { type: 'CLICK'; now: number }
  | { type: 'BUY_GENERATOR'; id: GeneratorId; now: number }
  | { type: 'BUY_UPGRADE'; id: UpgradeId; now: number }
  | { type: 'START_REFACTOR'; now: number }
  | { type: 'RESET'; now: number };

const orUnchanged = (state: GameState, result: ActionResult) => (result.ok ? result.state : state);

function reducer(state: GameState, action: Action): GameState {
  switch (action.type) {
    case 'TICK':
      return advance(state, action.now);
    case 'CLICK':
      return click(state, action.now);
    case 'BUY_GENERATOR':
      return orUnchanged(state, buyGenerator(state, action.id, action.now));
    case 'BUY_UPGRADE':
      return orUnchanged(state, buyUpgrade(state, action.id, action.now));
    case 'START_REFACTOR':
      return orUnchanged(state, startRefactor(state, action.now));
    case 'RESET':
      return createInitialState(action.now);
  }
}

export type Notice =
  | { kind: 'offline'; report: OfflineReport }
  | { kind: 'corrupt'; reason: string }
  | { kind: 'storage-unavailable' };

interface Boot {
  storage: StorageLike | null;
  state: GameState;
  notice: Notice | null;
  corruptRaw: string | null;
}

function boot(now: number): Boot {
  const storage = getBrowserStorage();
  const loaded = loadGame(storage);
  switch (loaded.kind) {
    case 'loaded': {
      const { state, report } = applyOfflineProgress(loaded.state, now);
      const showReport = report.elapsedMs >= SAVE.offlineReportMinMs && report.earned > 0;
      return { storage, state, notice: showReport ? { kind: 'offline', report } : null, corruptRaw: null };
    }
    case 'corrupt':
      return {
        storage,
        state: createInitialState(now),
        notice: { kind: 'corrupt', reason: loaded.reason },
        corruptRaw: loaded.raw,
      };
    case 'unavailable':
      return { storage, state: createInitialState(now), notice: { kind: 'storage-unavailable' }, corruptRaw: null };
    case 'empty':
      return { storage, state: createInitialState(now), notice: null, corruptRaw: null };
  }
}

export type SaveStatus = { at: number; ok: boolean } | null;

export function useGame() {
  const [initial] = useState(() => boot(Date.now()));
  const [state, dispatch] = useReducer(reducer, initial.state);
  const [notice, setNotice] = useState<Notice | null>(initial.notice);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>(null);

  const stateRef = useRef(state);
  stateRef.current = state;
  const { storage } = initial;

  // Keep an unreadable save instead of overwriting it with a fresh game.
  useEffect(() => {
    if (initial.corruptRaw !== null) backupCorruptSave(storage, initial.corruptRaw, Date.now());
  }, [initial, storage]);

  // Simulation tick. Production is derived from timestamps, so throttled timers in
  // background tabs only delay the update; they never lose or duplicate tokens.
  useEffect(() => {
    const id = window.setInterval(() => dispatch({ type: 'TICK', now: Date.now() }), TICK_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, []);

  const persist = useCallback(() => {
    const now = Date.now();
    const result = saveGame(advance(stateRef.current, now), storage, now);
    setSaveStatus({ at: now, ok: result.ok });
  }, [storage]);

  // Autosave every 10 s, and when the tab is hidden or closed.
  useEffect(() => {
    if (!storage) return;
    const id = window.setInterval(persist, SAVE.autosaveIntervalMs);
    const onHide = () => {
      if (document.visibilityState === 'hidden') persist();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', persist);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', persist);
    };
  }, [persist, storage]);

  const actions = useMemo(
    () => ({
      click: () => dispatch({ type: 'CLICK', now: Date.now() }),
      buyGenerator: (id: GeneratorId) => dispatch({ type: 'BUY_GENERATOR', id, now: Date.now() }),
      buyUpgrade: (id: UpgradeId) => dispatch({ type: 'BUY_UPGRADE', id, now: Date.now() }),
      startRefactor: () => dispatch({ type: 'START_REFACTOR', now: Date.now() }),
      reset: () => {
        clearSave(storage);
        dispatch({ type: 'RESET', now: Date.now() });
        setNotice(null);
      },
      save: persist,
      dismissNotice: () => setNotice(null),
    }),
    [persist, storage],
  );

  return { state, notice, saveStatus, storageAvailable: storage !== null, ...actions };
}
