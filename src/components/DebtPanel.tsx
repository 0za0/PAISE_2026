import { REFACTOR } from '../game/config';
import {
  canRefactor,
  currentDebtThreshold,
  debtPerSecond,
  isRefactoring,
  nextDebtThreshold,
  refactorCooldownRemaining,
} from '../game/engine';
import { formatDuration, formatNumber, formatPercent } from '../game/format';
import type { GameState } from '../game/types';

const WARNING_RATIO = 0.8;

export function DebtPanel({ state, onRefactor }: { state: GameState; onRefactor: () => void }) {
  const now = state.lastSimulatedAt;
  const current = currentDebtThreshold(state.debt);
  const next = nextDebtThreshold(state.debt);
  const floor = current?.min ?? 0;
  const progress = next ? (state.debt - floor) / (next.min - floor) : 1;
  const warning = next !== null && state.debt / next.min >= WARNING_RATIO;
  const refactoring = isRefactoring(state, now);
  const blocked = canRefactor(state, now);
  const rate = debtPerSecond(state);

  let buttonLabel = 'Refactoring Sprint starten';
  if (refactoring) buttonLabel = `Sprint läuft … ${formatDuration((state.refactor.endsAt ?? now) - now)}`;
  else if (blocked === 'REFACTOR_ON_COOLDOWN')
    buttonLabel = `Cooldown ${formatDuration(refactorCooldownRemaining(state, now))}`;
  else if (blocked === 'NO_DEBT') buttonLabel = 'Keine Debt zum Abbauen';

  return (
    <section className="panel debt-panel" aria-labelledby="debt-title">
      <h2 id="debt-title" className="panel-title">
        Tech Debt
        <span className={`debt-badge ${current ? 'debt-badge-bad' : ''}`}>
          {current ? `${current.label}: −${formatPercent(1 - current.multiplier)} TPS` : 'Sauber'}
        </span>
      </h2>

      <div className="debt-numbers">
        <strong>{formatNumber(state.debt)}</strong>
        <span className="muted">+{formatNumber(rate)} / s</span>
      </div>

      <div
        className={`meter ${warning ? 'meter-warning' : ''} ${current ? 'meter-bad' : ''}`}
        role="progressbar"
        aria-label="Fortschritt bis zur nächsten Debt-Schwelle"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
      >
        <div className="meter-fill" style={{ width: `${Math.min(100, progress * 100)}%` }} />
      </div>
      <p className="muted small">
        {next
          ? `Nächste Schwelle bei ${formatNumber(next.min)}: ${next.label} (−${formatPercent(1 - next.multiplier)} TPS)`
          : 'Maximale Debt-Stufe erreicht. Zeit aufzuräumen.'}
      </p>

      <p className="explain small">
        Generatoren erzeugen Tech Debt. Ab bestimmten Schwellen sinkt deine Produktion. Ein
        Refactoring Sprint halbiert die Debt, aber dein Team produziert{' '}
        {REFACTOR.durationMs / 1000} s lang nur die Hälfte.
      </p>

      <button
        type="button"
        className={`btn btn-refactor ${refactoring ? 'btn-active' : ''}`}
        disabled={blocked !== null}
        onClick={onRefactor}
      >
        {buttonLabel}
      </button>
    </section>
  );
}
