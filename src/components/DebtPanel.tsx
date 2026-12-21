import { Bug, Hammer, Hourglass, Info, Wrench } from 'lucide-react';
import { DEBT_THRESHOLDS, REFACTOR } from '../game/config';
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
import { DEBT_LEVEL_COLORS, accent } from './theme';

interface Zone {
  label: string;
  min: number;
  max: number;
  penalty: number;
  color: string;
}

/** Zones between thresholds; the last one is drawn up to twice its start value. */
const ZONES: Zone[] = [
  { label: 'Sauber', min: 0, multiplier: 1 },
  ...DEBT_THRESHOLDS.map((t) => ({ label: t.label, min: t.min, multiplier: t.multiplier })),
].map((z, i, all) => ({
  label: z.label,
  min: z.min,
  max: all[i + 1]?.min ?? z.min * 2,
  penalty: 1 - z.multiplier,
  color: DEBT_LEVEL_COLORS[Math.min(i, DEBT_LEVEL_COLORS.length - 1)] ?? '#f87171',
}));

function RefactorButton({ state, onRefactor }: { state: GameState; onRefactor: () => void }) {
  const now = state.lastSimulatedAt;
  const blocked = canRefactor(state, now);
  const running = isRefactoring(state, now);
  const cooldown = refactorCooldownRemaining(state, now);

  let mode: 'ready' | 'running' | 'cooldown' | 'idle' = 'ready';
  let Icon = Wrench;
  let title = 'Refactoring Sprint starten';
  let detail = `−${formatPercent(REFACTOR.debtReduction)} Debt · ${REFACTOR.durationMs / 1000} s halbe Produktion`;
  let progress = 0;

  if (running) {
    mode = 'running';
    Icon = Hammer;
    const remaining = (state.refactor.endsAt ?? now) - now;
    title = 'Refactoring läuft …';
    detail = `Produktion halbiert · noch ${formatDuration(remaining)}`;
    progress = 1 - remaining / REFACTOR.durationMs;
  } else if (blocked === 'REFACTOR_ON_COOLDOWN') {
    mode = 'cooldown';
    Icon = Hourglass;
    title = 'Team erholt sich';
    detail = `Nächster Sprint in ${formatDuration(cooldown)}`;
    progress = 1 - cooldown / (REFACTOR.cooldownMs - REFACTOR.durationMs);
  } else if (blocked === 'NO_DEBT') {
    mode = 'idle';
    title = 'Nichts zu refactoren';
    detail = 'Deine Codebase ist (noch) sauber';
  }

  return (
    <button
      type="button"
      className="refactor-btn"
      data-mode={mode}
      disabled={blocked !== null}
      onClick={onRefactor}
    >
      <span className="refactor-fill" style={{ width: `${Math.max(0, Math.min(1, progress)) * 100}%` }} />
      <span className="refactor-icon" aria-hidden>
        <Icon size={18} />
      </span>
      <span className="refactor-text">
        <span className="refactor-title">{title}</span>
        <span className="refactor-detail">{detail}</span>
      </span>
    </button>
  );
}

export function DebtPanel({ state, onRefactor }: { state: GameState; onRefactor: () => void }) {
  const current = currentDebtThreshold(state.debt);
  const next = nextDebtThreshold(state.debt);
  const levelIndex = current ? DEBT_THRESHOLDS.indexOf(current) + 1 : 0;
  const rate = debtPerSecond(state);
  const color = DEBT_LEVEL_COLORS[levelIndex] ?? DEBT_LEVEL_COLORS[0];
  const secondsToNext = next && rate > 0 ? (next.min - state.debt) / rate : null;

  return (
    <section className="card debt-card" style={accent(color)} aria-labelledby="debt-title">
      <header className="card-head">
        <h2 id="debt-title">
          <Bug size={15} aria-hidden /> Tech Debt
        </h2>
        <span className="level-badge">
          {current ? `${current.label} · −${formatPercent(1 - current.multiplier)} TPS` : 'Sauber'}
        </span>
      </header>

      <div className="debt-hero">
        <span className="debt-value">{formatNumber(state.debt)}</span>
        <span className="debt-rate">{rate > 0 ? `+${formatNumber(rate)} / s` : 'stabil'}</span>
      </div>

      <div
        className="zones"
        role="meter"
        aria-label="Tech-Debt-Stufe"
        aria-valuemin={0}
        aria-valuemax={ZONES.length}
        aria-valuenow={levelIndex}
        aria-valuetext={current?.label ?? 'Sauber'}
      >
        {ZONES.map((z, i) => {
          const fill = Math.max(0, Math.min(1, (state.debt - z.min) / (z.max - z.min)));
          return (
            <div key={z.label} className={`zone ${i === levelIndex ? 'is-active' : ''}`} style={accent(z.color)}>
              <div className="zone-track">
                <div className="zone-fill" style={{ width: `${fill * 100}%` }} />
              </div>
              <span className="zone-label">{z.label}</span>
              <span className="zone-penalty">{z.penalty > 0 ? `−${formatPercent(z.penalty)}` : '±0 %'}</span>
            </div>
          );
        })}
      </div>

      <p className="debt-forecast">
        {next
          ? secondsToNext !== null
            ? `${next.label} in ca. ${formatDuration(secondsToNext * 1000)} (bei ${formatNumber(next.min)})`
            : `Nächste Schwelle: ${next.label} bei ${formatNumber(next.min)}`
          : 'Maximale Stufe erreicht. Höchste Zeit aufzuräumen.'}
      </p>

      <RefactorButton state={state} onRefactor={onRefactor} />

      <details className="explain">
        <summary>
          <Info size={14} aria-hidden /> Wie funktioniert Tech Debt?
        </summary>
        <p>
          Jedes Teammitglied erzeugt laufend Tech Debt, KI am meisten. Ab {formatNumber(DEBT_THRESHOLDS[0]?.min ?? 0)}{' '}
          sinkt deine Produktion stufenweise. Ein Refactoring Sprint halbiert die Debt sofort, dafür arbeitet dein
          Team {REFACTOR.durationMs / 1000} s lang nur mit halber Kraft. Danach braucht es{' '}
          {formatDuration(REFACTOR.cooldownMs)} Pause bis zum nächsten Sprint.
        </p>
      </details>
    </section>
  );
}
