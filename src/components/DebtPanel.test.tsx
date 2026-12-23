import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { startRefactor } from '../game/engine';
import type { GameState } from '../game/types';
import { SECOND, T0, stateWith, unwrap } from '../../tests/helpers/fixtures';
import { DebtPanel } from './DebtPanel';

const renderPanel = (state: GameState, onRefactor = vi.fn()) => {
  render(<DebtPanel state={state} onRefactor={onRefactor} />);
  return { onRefactor, button: screen.getByRole('button', { name: /refactor|sprint|team erholt/i }) };
};

/** State `ms` after a sprint started at T0 with 150 debt. */
const duringSprint = (ms: number) => ({
  ...unwrap(startRefactor(stateWith({ debt: 150 }), T0)),
  lastSimulatedAt: T0 + ms,
});

describe('US-03 · refactor button states', () => {
  it('ready: enabled with debt, and starts the sprint on click', async () => {
    const { button, onRefactor } = renderPanel(stateWith({ debt: 150 }));
    expect(button).toBeEnabled();
    expect(button).toHaveAccessibleName(/Refactoring Sprint starten/);
    await userEvent.click(button);
    expect(onRefactor).toHaveBeenCalledTimes(1);
  });

  it('idle: disabled when there is no debt (negative case)', async () => {
    const { button, onRefactor } = renderPanel(stateWith({ debt: 0 }));
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleName(/Nichts zu refactoren/);
    await userEvent.click(button);
    expect(onRefactor).not.toHaveBeenCalled();
  });

  it('running: disabled and shows the remaining sprint time', () => {
    const { button } = renderPanel(duringSprint(10 * SECOND));
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleName(/Refactoring läuft .*noch 20 s/);
  });

  it('cooldown: disabled and shows when the next sprint is possible', () => {
    const { button } = renderPanel(duringSprint(30 * SECOND));
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleName(/Team erholt sich.*Nächster Sprint in 1 min 30 s/);
  });
});

describe('US-03 · debt display', () => {
  it.each([
    [0, 0, 'Sauber'],
    [100, 1, 'Code Smells'],
    [500, 2, 'Spaghetti Code'],
    [2_000, 3, 'Big Ball of Mud'],
  ])('debt %d → level %d "%s"', (debt, level, label) => {
    renderPanel(stateWith({ debt }));
    const meter = screen.getByRole('meter', { name: 'Tech-Debt-Stufe' });
    expect(meter).toHaveAttribute('aria-valuenow', String(level));
    expect(meter).toHaveAttribute('aria-valuetext', label);
    // Review R-19: the highest level must be the meter's maximum.
    expect(meter).toHaveAttribute('aria-valuemax', '3');
  });

  it('shows the penalty of the current level', () => {
    renderPanel(stateWith({ debt: 600 }));
    expect(screen.getByText('Spaghetti Code · −25 % TPS')).toBeInTheDocument();
  });

  it('forecasts when the next threshold is reached', () => {
    renderPanel(stateWith({ debt: 0 }, { agent: 1 })); // 3 debt/s → 100 in 33.3 s
    expect(screen.getByText('Code Smells in ca. 34 s (bei 100)')).toBeInTheDocument();
    expect(screen.getByText('+3 / s')).toBeInTheDocument();
  });

  it('without debt growth it only names the next threshold', () => {
    renderPanel(stateWith({ debt: 10 }));
    expect(screen.getByText('Nächste Schwelle: Code Smells bei 100')).toBeInTheDocument();
    expect(screen.getByText('stabil')).toBeInTheDocument();
  });

  it('at the last level it asks the player to clean up', () => {
    renderPanel(stateWith({ debt: 5_000 }));
    expect(screen.getByText(/Maximale Stufe erreicht/)).toBeInTheDocument();
  });

  it('explains the mechanic with the configured values (US-03 self-explaining)', () => {
    renderPanel(stateWith());
    const text = screen.getByText(/Ein Refactoring Sprint/).textContent ?? '';
    expect(text).toContain('Ab 100');
    expect(text).toContain('30 s');
    expect(text).toContain('2 min');
  });
});
