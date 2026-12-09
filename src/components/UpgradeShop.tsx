import { UPGRADES } from '../game/config';
import { formatNumber } from '../game/format';
import type { GameState, UpgradeId } from '../game/types';

export function UpgradeShop({ state, onBuy }: { state: GameState; onBuy: (id: UpgradeId) => void }) {
  const available = UPGRADES.filter((u) => !state.upgrades.includes(u.id));
  if (available.length === 0) return null;

  return (
    <section className="panel" aria-labelledby="upgrades-title">
      <h2 id="upgrades-title" className="panel-title">Upgrades</h2>
      <ul className="shop-list">
        {available.map((u) => {
          const affordable = state.tokens >= u.price;
          return (
            <li key={u.id}>
              <button
                type="button"
                className="shop-item"
                disabled={!affordable}
                onClick={() => onBuy(u.id)}
              >
                <span className="shop-main">
                  <span className="shop-name">{u.name}</span>
                  <span className="shop-desc">{u.description}</span>
                </span>
                <span className={`price ${affordable ? 'price-ok' : ''}`}>{formatNumber(u.price)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
