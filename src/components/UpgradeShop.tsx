import { Check, Gem, Rocket } from 'lucide-react';
import { UPGRADES } from '../game/config';
import { formatNumber } from '../game/format';
import type { GameState, UpgradeId } from '../game/types';
import { UPGRADE_ICON } from './theme';

export function UpgradeShop({ state, onBuy }: { state: GameState; onBuy: (id: UpgradeId) => void }) {
  return (
    <section className="card" aria-labelledby="upgrades-title">
      <header className="card-head">
        <h2 id="upgrades-title">
          <Rocket size={15} aria-hidden /> Setup-Upgrades
        </h2>
        <span className="card-meta">
          {state.upgrades.length} / {UPGRADES.length} installiert
        </span>
      </header>
      <ul className="upgrade-grid">
        {UPGRADES.map((u) => {
          const Icon = UPGRADE_ICON[u.id];
          const owned = state.upgrades.includes(u.id);
          const affordable = state.tokens >= u.price;
          const effect = u.effect.kind === 'add' ? `+${u.effect.amount} pro Klick` : `×${u.effect.factor} pro Klick`;
          return (
            <li key={u.id}>
              <button
                type="button"
                className="upgrade"
                data-state={owned ? 'owned' : affordable ? 'affordable' : 'locked'}
                disabled={owned || !affordable}
                onClick={() => onBuy(u.id)}
              >
                <span className="upgrade-top">
                  <span className="upgrade-icon" aria-hidden>
                    <Icon size={18} />
                  </span>
                  <span className="upgrade-effect">{effect}</span>
                </span>
                <span className="upgrade-name">{u.name}</span>
                <span className="upgrade-desc">{u.description}</span>
                <span className="upgrade-price">
                  {owned ? (
                    <>
                      <Check size={14} aria-hidden /> Installiert
                    </>
                  ) : (
                    <>
                      <Gem size={14} aria-hidden /> {formatNumber(u.price)}
                    </>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
