import { Bug, CodeXml, Gem, MousePointerClick, Zap, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { DEBT_THRESHOLDS } from '../game/config';
import { clickPower, currentDebtThreshold, effectiveTps, productionMultiplier } from '../game/engine';
import { formatNumber, formatPercent } from '../game/format';
import type { GameState } from '../game/types';
import { DEBT_LEVEL_COLORS, accent } from './theme';

function Stat({
  icon: Icon,
  label,
  value,
  sub,
  color,
  primary = false,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  sub?: ReactNode;
  color: string;
  primary?: boolean;
}) {
  return (
    <div className={`stat ${primary ? 'stat-primary' : ''}`} style={accent(color)}>
      <span className="stat-icon" aria-hidden>
        <Icon size={primary ? 20 : 16} strokeWidth={2.2} />
      </span>
      <div className="stat-text">
        <dt>{label}</dt>
        <dd>
          <span className="stat-value">{value}</span>
          {sub && <span className="stat-sub">{sub}</span>}
        </dd>
      </div>
    </div>
  );
}

export function ResourceBar({ state }: { state: GameState }) {
  const now = state.lastSimulatedAt;
  const tps = effectiveTps(state, now);
  const multiplier = productionMultiplier(state, now);
  const level = currentDebtThreshold(state.debt);
  const levelIndex = level ? DEBT_THRESHOLDS.indexOf(level) + 1 : 0;

  return (
    <header className="topbar">
      <div className="brand">
        <span className="logo" aria-hidden>
          <CodeXml size={20} strokeWidth={2.4} />
        </span>
        <span className="brand-text">
          <span className="brand-title">Software Engineer Simulator</span>
          <span className="brand-sub">ship fast · break things · refactor later</span>
        </span>
      </div>
      <dl className="stats">
        <Stat
          primary
          icon={Gem}
          label="Tokens"
          value={formatNumber(state.tokens)}
          color="#4ade80"
        />
        <Stat
          icon={Zap}
          label="Tokens / s"
          value={formatNumber(tps)}
          color="#60a5fa"
          sub={
            multiplier < 1 ? (
              <span className="stat-penalty" title="Abzug durch Tech Debt und Refactoring">
                −{formatPercent(1 - multiplier)}
              </span>
            ) : undefined
          }
        />
        <Stat
          icon={MousePointerClick}
          label="Pro Klick"
          value={formatNumber(clickPower(state))}
          color="#a78bfa"
        />
        <Stat
          icon={Bug}
          label="Tech Debt"
          value={formatNumber(state.debt)}
          color={DEBT_LEVEL_COLORS[levelIndex] ?? DEBT_LEVEL_COLORS[0]}
        />
      </dl>
    </header>
  );
}
