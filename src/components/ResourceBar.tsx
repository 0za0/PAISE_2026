import { clickPower, effectiveTps, productionMultiplier } from '../game/engine';
import { formatNumber, formatPercent } from '../game/format';
import type { GameState } from '../game/types';

export function ResourceBar({ state }: { state: GameState }) {
  const now = state.lastSimulatedAt;
  const multiplier = productionMultiplier(state, now);
  return (
    <header className="resource-bar">
      <div className="brand">
        <span className="brand-mark" aria-hidden>&lt;/&gt;</span>
        <span>Software Engineer Simulator</span>
      </div>
      <dl className="stats">
        <div className="stat stat-tokens">
          <dt>Tokens</dt>
          <dd aria-live="off">{formatNumber(state.tokens)}</dd>
        </div>
        <div className="stat">
          <dt>Tokens / s</dt>
          <dd>
            {formatNumber(effectiveTps(state, now))}
            {multiplier < 1 && (
              <span className="stat-penalty" title="Abzug durch Tech Debt und Refactoring">
                −{formatPercent(1 - multiplier)}
              </span>
            )}
          </dd>
        </div>
        <div className="stat">
          <dt>Pro Klick</dt>
          <dd>{formatNumber(clickPower(state))}</dd>
        </div>
        <div className="stat stat-debt">
          <dt>Tech Debt</dt>
          <dd>{formatNumber(state.debt)}</dd>
        </div>
      </dl>
    </header>
  );
}
