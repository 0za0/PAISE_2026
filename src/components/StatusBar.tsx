import { CircleCheck, GitBranch, Hammer, RotateCcw, Save, TriangleAlert } from 'lucide-react';
import { DEBT_THRESHOLDS, SAVE } from '../game/config';
import { currentDebtThreshold, debtLevel, isRefactoring } from '../game/engine';
import { formatDuration } from '../game/format';
import type { GameState } from '../game/types';
import type { SaveStatus } from '../game/useGame';

/** IDE-style status bar: branch, "problems" (= debt level), save state and actions. */
export function StatusBar({
  state,
  saveStatus,
  storageAvailable,
  onSave,
  onReset,
}: {
  state: GameState;
  saveStatus: SaveStatus;
  storageAvailable: boolean;
  onSave: () => void;
  onReset: () => void;
}) {
  const level = currentDebtThreshold(state.debt);
  const levelIndex = debtLevel(state.debt);
  const refactoring = isRefactoring(state, state.lastSimulatedAt);
  const tone = refactoring ? 'refactor' : levelIndex >= DEBT_THRESHOLDS.length ? 'critical' : levelIndex >= 2 ? 'warning' : 'default';

  let saveText = `Autosave alle ${formatDuration(SAVE.autosaveIntervalMs)}`;
  if (!storageAvailable) saveText = 'Speichern nicht verfügbar';
  else if (saveStatus) {
    saveText = saveStatus.ok
      ? `Gespeichert ${new Date(saveStatus.at).toLocaleTimeString('de-DE')}`
      : 'Speichern fehlgeschlagen';
  }

  return (
    <footer className="statusbar" data-tone={tone}>
      <span className="statusbar-group">
        <span className="sb-item">
          <GitBranch size={13} aria-hidden /> main
        </span>
        <span className="sb-item">
          {refactoring ? (
            <>
              <Hammer size={13} aria-hidden /> Refactoring läuft
            </>
          ) : levelIndex > 0 ? (
            <>
              <TriangleAlert size={13} aria-hidden /> {level?.label}
            </>
          ) : (
            <>
              <CircleCheck size={13} aria-hidden /> Keine Probleme
            </>
          )}
        </span>
        <span className="sb-item sb-hide-mobile">
          Ln {state.stats.clicks + 1}, Col 1
        </span>
      </span>
      <span className="statusbar-group">
        <span className="sb-item sb-hide-mobile">{saveText}</span>
        <button
          type="button"
          className="sb-item sb-btn"
          onClick={onSave}
          disabled={!storageAvailable}
          aria-label="Jetzt speichern"
          title="Jetzt speichern"
        >
          <Save size={13} aria-hidden /> <span className="sb-label">Jetzt speichern</span>
        </button>
        <button
          type="button"
          className="sb-item sb-btn"
          onClick={onReset}
          aria-label="Spielstand zurücksetzen"
          title="Spielstand zurücksetzen"
        >
          <RotateCcw size={13} aria-hidden /> <span className="sb-label">Zurücksetzen</span>
        </button>
      </span>
    </footer>
  );
}
