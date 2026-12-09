import { useEffect, useRef, useState } from 'react';
import { ACHIEVEMENTS } from '../game/config';
import type { AchievementId } from '../game/types';

const TOAST_MS = 4000;

/** Announces achievements unlocked during this session. */
export function AchievementToasts({ unlocked }: { unlocked: AchievementId[] }) {
  const seen = useRef(new Set(unlocked));
  const timers = useRef<number[]>([]);
  const [toasts, setToasts] = useState<AchievementId[]>([]);

  useEffect(() => {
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
        return (
          <div key={id} className="toast">
            <span className="toast-label">Achievement freigeschaltet</span>
            <strong>{a?.name}</strong>
          </div>
        );
      })}
    </div>
  );
}
