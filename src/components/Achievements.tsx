import { Lock, Trophy } from 'lucide-react';
import { ACHIEVEMENTS } from '../game/config';
import type { GameState } from '../game/types';
import { ACHIEVEMENT_ICON } from './theme';

export function Achievements({ state }: { state: GameState }) {
  const count = state.achievements.length;
  return (
    <section className="card" aria-labelledby="achievements-title">
      <header className="card-head">
        <h2 id="achievements-title">
          <Trophy size={15} aria-hidden /> Achievements
        </h2>
        <span className="card-meta">
          {count} / {ACHIEVEMENTS.length}
        </span>
      </header>
      <div className="mini-progress" aria-hidden>
        <span style={{ width: `${(count / ACHIEVEMENTS.length) * 100}%` }} />
      </div>
      <ul className="badges">
        {ACHIEVEMENTS.map((a) => {
          const unlocked = state.achievements.includes(a.id);
          const Icon = unlocked ? ACHIEVEMENT_ICON[a.id] : Lock;
          return (
            <li key={a.id} className="badge" data-unlocked={unlocked}>
              <span className="badge-icon" aria-hidden>
                <Icon size={16} />
              </span>
              <span className="badge-text">
                <span className="badge-name">{unlocked ? a.name : 'Gesperrt'}</span>
                <span className="badge-desc">{a.description}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
