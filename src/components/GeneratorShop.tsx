import { Bug, Gem, Lock, Users, Zap } from 'lucide-react';
import { GENERATORS } from '../game/config';
import { generatorPrice, generatorShare, rawTps } from '../game/engine';
import { formatNumber, formatPercent } from '../game/format';
import type { GameState, GeneratorId } from '../game/types';
import { GENERATOR_STYLE, accent } from './theme';

/** A generator is revealed once the previous one is owned or it is nearly affordable. */
function isRevealed(state: GameState, index: number): boolean {
  const def = GENERATORS[index];
  const prev = GENERATORS[index - 1];
  if (!def) return false;
  if (index === 0 || state.generators[def.id] > 0) return true;
  return (prev !== undefined && state.generators[prev.id] > 0) || state.totalEarned >= def.basePrice / 2;
}

function ProductionBreakdown({ state }: { state: GameState }) {
  if (rawTps(state) <= 0) return null;
  const parts = GENERATORS.map((g) => ({ g, share: generatorShare(state, g.id) })).filter((p) => p.share > 0);
  return (
    <div className="breakdown">
      <div className="breakdown-bar" role="img" aria-label="Anteil an der Produktion pro Generator">
        {parts.map(({ g, share }) => (
          <span
            key={g.id}
            style={{ ...accent(GENERATOR_STYLE[g.id].color), flexGrow: share }}
            title={`${g.name}: ${formatPercent(share)}`}
          />
        ))}
      </div>
      <div className="breakdown-legend">
        {parts.map(({ g, share }) => (
          <span key={g.id} style={accent(GENERATOR_STYLE[g.id].color)}>
            <i aria-hidden /> {g.name} {formatPercent(share)}
          </span>
        ))}
      </div>
    </div>
  );
}

export function GeneratorShop({ state, onBuy }: { state: GameState; onBuy: (id: GeneratorId) => void }) {
  const revealed = GENERATORS.filter((_, i) => isRevealed(state, i));
  const hiddenCount = GENERATORS.length - revealed.length;
  const teamSize = Object.values(state.generators).reduce((a, b) => a + b, 0);

  return (
    <section className="card" aria-labelledby="generators-title">
      <header className="card-head">
        <h2 id="generators-title">
          <Users size={15} aria-hidden /> Team &amp; Automatisierung
        </h2>
        <span className="card-meta">{teamSize === 1 ? '1 Mitglied' : `${teamSize} Mitglieder`}</span>
      </header>

      <ProductionBreakdown state={state} />

      <ul className="gen-list">
        {revealed.map((g) => {
          const { icon: Icon, color } = GENERATOR_STYLE[g.id];
          const owned = state.generators[g.id];
          const price = generatorPrice(g.id, owned);
          const affordable = state.tokens >= price;
          const share = generatorShare(state, g.id);
          return (
            <li key={g.id}>
              <button
                type="button"
                className="gen"
                style={accent(color)}
                data-affordable={affordable}
                disabled={!affordable}
                onClick={() => onBuy(g.id)}
              >
                <span className="gen-icon" aria-hidden>
                  <Icon size={22} />
                  {owned > 0 && <span className="gen-count">{owned}</span>}
                </span>
                <span className="gen-body">
                  <span className="gen-row">
                    <span className="gen-name">{g.name}</span>
                    <span className="gen-price">
                      <Gem size={14} aria-hidden /> {formatNumber(price)}
                    </span>
                  </span>
                  <span className="gen-desc">{g.description}</span>
                  <span className="gen-chips">
                    <span className="chip chip-tps">
                      <Zap size={12} aria-hidden /> +{formatNumber(g.tps)}/s
                    </span>
                    <span className="chip chip-debt">
                      <Bug size={12} aria-hidden /> +{formatNumber(g.debtPerSecond)} Debt/s
                    </span>
                    {owned > 0 && <span className="chip">{formatPercent(share)} der Produktion</span>}
                  </span>
                  <span className="gen-progress" aria-hidden>
                    <span style={{ width: `${Math.min(1, state.tokens / price) * 100}%` }} />
                  </span>
                </span>
              </button>
            </li>
          );
        })}
        {hiddenCount > 0 && (
          <li className="gen gen-locked" aria-label="Noch nicht freigeschaltet">
            <span className="gen-icon" aria-hidden>
              <Lock size={20} />
            </span>
            <span className="gen-body">
              <span className="gen-name">Unbekannt</span>
              <span className="gen-desc">
                Verdiene mehr Tokens, um das nächste Teammitglied freizuschalten.
                {hiddenCount > 1 && ` (${hiddenCount} weitere)`}
              </span>
            </span>
          </li>
        )}
      </ul>
    </section>
  );
}
