import { useEffect, useRef, useState } from 'react';
import { ACHIEVEMENTS } from '../game/config';
import type { AchievementId } from '../game/types';
import { ACHIEVEMENT_ICON } from './theme';

const TOAST_MS = 4000;

/** Announces achievements unlocked during this session. */
export function AchievementToasts({ unlocked }: { unlocked: AchievementId[] }) {
  const seen = useRef(new Set(unlocked));
  const timers = useRef<number[]>([]);
  const [toasts, setToasts] = useState<AchievementId[]>([]);

  useEffect(() => {
    // Forget achievements that are no longer unlocked (game reset), so they are
    // announced again when re-earned (bug B-02).
    for (const id of seen.current) if (!unlocked.includes(id)) seen.current.delete(id);
    const fresh = unlocked.filter((id) => !seen.current.has(id));
    if (fresh.length === 0) return;
    fresh.forEach((id) => seen.current.add(id));
    setToasts((current) => [...current, ...fresh]);
    // Each batch owns its timer; a later unlock must not cancel an earlier dismissal.
    timers.current.push(
      window.setTimeout(() => setToasts((current) => current.filter((id) => !fresh.includes(id))), TOAST_MS),
    );
  }, [unlocked]);

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((id) => {
        const a = ACHIEVEMENTS.find((x) => x.id === id);
        const Icon = ACHIEVEMENT_ICON[id];
        return (
          <div key={id} className="toast">
            <span className="toast-icon" aria-hidden>
              <Icon size={18} />
            </span>
            <span className="toast-text">
              <span className="toast-label">Achievement freigeschaltet</span>
              <strong className="toast-name">{a?.name}</strong>
              <span className="toast-desc">{a?.description}</span>
            </span>
            <span className="toast-timer" aria-hidden />
          </div>
        );
      })}
    </div>
  );
}
