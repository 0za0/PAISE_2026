/**
 * Integration test IT-3: the complete MVP use case (docs/mvp.md) through the real UI.
 *
 *   Klicken → Generatoren kaufen → Tech Debt entsteht → Refactoring → Spielstand bleibt erhalten
 *
 * Renders <App/> with every real module (components, useGame, engine, persistence,
 * jsdom localStorage). Only time is faked. The page is "reloaded" by firing
 * `pagehide`, unmounting and rendering a fresh <App/>, as a browser restart would.
 */
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../src/App';
import { TICK_INTERVAL_MS } from '../../src/game/config';
import { HOUR, T0 } from '../helpers/fixtures';

/** Parses German-formatted numbers as shown in the UI ("1.072", "0,55"). */
const parseDe = (text: string) => Number(text.replace(/\./g, '').replace(',', '.').replace('−', '-'));

/** Value of a stat in the top bar, e.g. stat('Tokens'). */
function stat(label: string): number {
  const dt = screen.getByText(label, { selector: '.topbar dt' });
  return parseDe(dt.nextElementSibling!.querySelector('.stat-value')!.textContent!);
}

const editor = () => screen.getByRole('button', { name: /^Code schreiben/ });
const generator = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}`) });
const refactorButton = () => screen.getByRole('button', { name: /Refactoring|Nichts zu refactoren|Team erholt/ });
const toasts = () => within(screen.getByRole('status')).queryAllByText(/./, { selector: '.toast-name' }).map((e) => e.textContent);

/** Time passes with the tab open (timestamps jump, then one tick runs). */
function elapse(ms: number) {
  act(() => {
    vi.setSystemTime(Date.now() + ms - TICK_INTERVAL_MS);
    vi.advanceTimersByTime(TICK_INTERVAL_MS);
  });
}

beforeEach(() => {
  vi.useFakeTimers({ now: T0 });
});

describe('IT-3 · MVP use case through the UI', () => {
  it('click → buy → debt → refactor → close → reopen with offline progress', async () => {
    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    const first = render(<App />);

    // --- Step 1 (US-01): a new player sees an empty game and can only click. -------
    expect(stat('Tokens')).toBe(0);
    expect(stat('Tokens / s')).toBe(0);
    expect(generator('Praktikant')).toBeDisabled();
    expect(screen.getByText('0 / 5')).toBeInTheDocument();

    for (let i = 0; i < 15; i++) await user.click(editor());
    expect(stat('Tokens')).toBe(15);
    expect(toasts()).toContain('Hello World');

    // --- Step 2 (US-02): buy the first generator with the clicked tokens. ----------
    expect(generator('Praktikant')).toBeEnabled();
    await user.click(generator('Praktikant'));
    expect(stat('Tokens')).toBe(0);
    expect(stat('Tokens / s')).toBeCloseTo(0.1);
    expect(screen.getByText('1 Mitglied')).toBeInTheDocument();
    expect(toasts()).toContain('It works on my machine');
    expect(generator('Praktikant')).toHaveAccessibleName(/18/); // ceil(15 × 1.15)

    // --- Step 3 (US-03): the idle tab produces tokens and debt for 3 hours. --------
    // 1 intern: 0.01 debt/s reaches 100 after 10 000 s, then −10 %:
    // 0.1 × 10 000 + 0.1 × 0.9 × 800 = 1 072 tokens, 108 debt.
    elapse(3 * HOUR);
    expect(stat('Tokens')).toBeCloseTo(1_072, -1);
    expect(stat('Tech Debt')).toBe(108);
    expect(screen.getByText('Code Smells · −10 % TPS')).toBeInTheDocument();
    expect(within(screen.getByRole('contentinfo')).getByText('Code Smells')).toBeInTheDocument();
    expect(toasts()).toContain('Spaghetti Code');

    // Spend: Junior Dev (100) and the keyboard upgrade (50).
    await user.click(generator('Junior Dev'));
    await user.click(screen.getByRole('button', { name: /Mechanische Tastatur/ }));
    expect(stat('Pro Klick')).toBe(2);
    expect(stat('Tokens')).toBeCloseTo(922, -1);

    // --- Step 4 (US-03): refactoring sprint halves debt and production. ------------
    await user.click(refactorButton());
    expect(stat('Tech Debt')).toBe(54);
    expect(screen.getByText('Sauber', { selector: '.level-badge' })).toBeInTheDocument();
    expect(stat('Tokens / s')).toBeCloseTo(0.55); // (0.1 + 1) × 0.5
    expect(refactorButton()).toBeDisabled();
    expect(within(screen.getByRole('contentinfo')).getByText('Refactoring läuft')).toBeInTheDocument();
    expect(toasts()).toContain('Clean Coder');
    expect(screen.getByText('4 / 5')).toBeInTheDocument();
    const tokensBeforeClose = stat('Tokens');

    // --- Step 5 (US-10): close the tab (pagehide autosave) and come back 2 h later. -
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    first.unmount();
    vi.setSystemTime(Date.now() + 2 * HOUR);
    render(<App />);

    // Offline: sprint still had 30 s at half speed, then full speed, no new debt:
    // 1.1 × 0.5 × 30 + 1.1 × 7 170 = 7 903.5
    const dialog = screen.getByRole('dialog', { name: 'Willkommen zurück!' });
    expect(within(dialog).getByText('Du warst 2 h weg. Dein Team hat weitergearbeitet:')).toBeInTheDocument();
    expect(parseDe(within(dialog).getByText(/^\+/).textContent!.slice(1))).toBeCloseTo(7_903, -1);
    expect(stat('Tokens')).toBeCloseTo(tokensBeforeClose + 7_903.5, -1);

    // Everything else survived the restart.
    expect(stat('Tech Debt')).toBe(54);
    expect(stat('Pro Klick')).toBe(2);
    expect(screen.getByText('2 Mitglieder')).toBeInTheDocument();
    expect(screen.getByText('1 / 3 installiert')).toBeInTheDocument();
    expect(screen.getByText('4 / 5')).toBeInTheDocument();
    expect(refactorButton()).toBeEnabled(); // the 2-min cooldown passed while away

    await user.click(within(dialog).getByRole('button', { name: 'Weiter coden' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('negative path: buying without enough tokens changes nothing', async () => {
    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    render(<App />);
    for (let i = 0; i < 14; i++) await user.click(editor());
    await user.click(generator('Praktikant')); // disabled: 14 < 15
    expect(stat('Tokens')).toBe(14);
    expect(screen.getByText('0 Mitglieder')).toBeInTheDocument();
  });

  it('reset asks for confirmation and only then deletes progress', async () => {
    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    render(<App />);
    await user.click(editor());
    const reset = screen.getByRole('button', { name: 'Spielstand zurücksetzen' });

    vi.spyOn(window, 'confirm').mockReturnValueOnce(false);
    await user.click(reset);
    expect(stat('Tokens')).toBe(1);

    vi.spyOn(window, 'confirm').mockReturnValueOnce(true);
    await user.click(reset);
    expect(stat('Tokens')).toBe(0);
    expect(screen.getByText('0 / 5')).toBeInTheDocument();

    // B-02 regression at app level: the first click of the new run is announced again.
    act(() => vi.advanceTimersByTime(5_000)); // let old toasts expire
    await user.click(editor());
    expect(toasts()).toEqual(['Hello World']);
  });

  it('a corrupt save shows a warning and the game is still playable', async () => {
    window.localStorage.setItem('software-engineer-simulator.save', '{"schemaVersion": 99}');
    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    render(<App />);
    const dialog = screen.getByRole('dialog', { name: 'Spielstand konnte nicht geladen werden' });
    expect(within(dialog).getByText('Spielstand stammt aus einer neueren Version (v99).')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Weiter coden' }));
    await user.click(editor());
    expect(stat('Tokens')).toBe(1);
  });
});
