import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AchievementToasts } from './Toasts';

const toastNames = () => screen.queryAllByText('Achievement freigeschaltet').map((el) => el.nextSibling?.textContent);

describe('US-10 · achievement toasts', () => {
  it('does not announce achievements that were already unlocked when the game loaded', () => {
    render(<AchievementToasts unlocked={['hello-world', 'works-on-my-machine']} />);
    expect(toastNames()).toEqual([]);
  });

  it('announces newly unlocked achievements and hides them after 4 s', () => {
    vi.useFakeTimers();
    const { rerender } = render(<AchievementToasts unlocked={[]} />);
    rerender(<AchievementToasts unlocked={['hello-world']} />);
    expect(toastNames()).toEqual(['Hello World']);
    expect(screen.getByRole('status')).toHaveTextContent('Schreibe deine erste Zeile Code.');

    act(() => vi.advanceTimersByTime(3_999));
    expect(toastNames()).toEqual(['Hello World']);
    act(() => vi.advanceTimersByTime(1));
    expect(toastNames()).toEqual([]);
  });

  it('a later unlock does not cancel the dismissal of an earlier one', () => {
    vi.useFakeTimers();
    const { rerender } = render(<AchievementToasts unlocked={[]} />);
    rerender(<AchievementToasts unlocked={['hello-world']} />);
    act(() => vi.advanceTimersByTime(2_000));
    rerender(<AchievementToasts unlocked={['hello-world', 'works-on-my-machine']} />);
    expect(toastNames()).toEqual(['Hello World', 'It works on my machine']);
    act(() => vi.advanceTimersByTime(2_000));
    expect(toastNames()).toEqual(['It works on my machine']);
  });

  // Bug B-02 (review R-09): after "Zurücksetzen", re-earned achievements were never announced.
  it('announces achievements again after the game was reset', () => {
    const { rerender } = render(<AchievementToasts unlocked={['hello-world']} />);
    rerender(<AchievementToasts unlocked={[]} />); // reset
    rerender(<AchievementToasts unlocked={['hello-world']} />); // first click of the new run
    expect(toastNames()).toEqual(['Hello World']);
  });
});
