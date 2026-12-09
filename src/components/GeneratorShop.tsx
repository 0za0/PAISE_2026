import { GENERATORS } from '../game/config';
import { generatorPrice, generatorShare } from '../game/engine';
import { formatNumber, formatPercent } from '../game/format';
import type { GameState, GeneratorId } from '../game/types';

/** A generator is revealed once the previous one is owned or it is nearly affordable. */
function isRevealed(state: GameState, index: number): boolean {
  const def = GENERATORS[index];
  const prev = GENERATORS[index - 1];
  if (!def) return false;
  if (index === 0 || state.generators[def.id] > 0) return true;
  return (prev !== undefined && state.generators[prev.id] > 0) || state.totalEarned >= def.basePrice / 2;
}

export function GeneratorShop({ state, onBuy }: { state: GameState; onBuy: (id: GeneratorId) => void }) {
  const revealed = GENERATORS.filter((_, i) => isRevealed(state, i));
  const hiddenCount = GENERATORS.length - revealed.length;

  return (
    <section className="panel" aria-labelledby="generators-title">
      <h2 id="generators-title" className="panel-title">Team &amp; Automatisierung</h2>
      <ul className="shop-list">
        {revealed.map((g) => {
          const owned = state.generators[g.id];
          const price = generatorPrice(g.id, owned);
          const affordable = state.tokens >= price;
          const share = generatorShare(state, g.id);
          return (
            <li key={g.id}>
              <button
                type="button"
                className="shop-item"
                disabled={!affordable}
                onClick={() => onBuy(g.id)}
              >
                <span className="shop-main">
                  <span className="shop-name">
                    {g.name}
                    {owned > 0 && <span className="owned">×{owned}</span>}
                  </span>
                  <span className="shop-desc">{g.description}</span>
                  <span className="shop-meta">
                    <span>+{formatNumber(g.tps)} TPS</span>
                    <span className="meta-debt">+{formatNumber(g.debtPerSecond)} Debt/s</span>
                    {owned > 0 && <span>{formatPercent(share)} der Produktion</span>}
                  </span>
                  {owned > 0 && (
                    <span className="share-bar" aria-hidden>
                      <span style={{ width: `${share * 100}%` }} />
                    </span>
                  )}
                </span>
                <span className={`price ${affordable ? 'price-ok' : ''}`}>{formatNumber(price)}</span>
              </button>
            </li>
          );
        })}
        {hiddenCount > 0 && (
          <li className="shop-item shop-locked" aria-label="Noch nicht freigeschaltet">
            <span className="shop-main">
              <span className="shop-name">???</span>
              <span className="shop-desc">Verdiene mehr Tokens, um das nächste Teammitglied freizuschalten.</span>
            </span>
          </li>
        )}
      </ul>
    </section>
  );
}
