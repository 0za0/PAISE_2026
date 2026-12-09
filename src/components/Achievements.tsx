import { ACHIEVEMENTS } from '../game/config';
import type { GameState } from '../game/types';

export function Achievements({ state }: { state: GameState }) {
  return (
    <section className="panel" aria-labelledby="achievements-title">
      <h2 id="achievements-title" className="panel-title">
        Achievements
        <span className="muted small">
          {state.achievements.length} / {ACHIEVEMENTS.length}
        </span>
      </h2>
      <ul className="achievement-list">
        {ACHIEVEMENTS.map((a) => {
          const unlocked = state.achievements.includes(a.id);
          return (
            <li key={a.id} className={`achievement ${unlocked ? 'achievement-unlocked' : ''}`}>
              <span className="achievement-icon" aria-hidden>{unlocked ? '✓' : '·'}</span>
              <span>
                <span className="achievement-name">{unlocked ? a.name : '???'}</span>
                <span className="achievement-desc">{a.description}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
