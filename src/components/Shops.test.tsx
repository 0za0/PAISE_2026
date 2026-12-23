import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { stateWith } from '../../tests/helpers/fixtures';
import { GeneratorShop } from './GeneratorShop';
import { UpgradeShop } from './UpgradeShop';

const generatorButton = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}`) });

describe('US-02 · generator shop', () => {
  it('disables generators the player cannot afford (negative case)', async () => {
    const onBuy = vi.fn();
    render(<GeneratorShop state={stateWith({ tokens: 14 })} onBuy={onBuy} />);
    expect(generatorButton('Praktikant')).toBeDisabled();
    await userEvent.click(generatorButton('Praktikant'));
    expect(onBuy).not.toHaveBeenCalled();
  });

  it('buys an affordable generator by id and shows its price', async () => {
    const onBuy = vi.fn();
    render(<GeneratorShop state={stateWith({ tokens: 15 })} onBuy={onBuy} />);
    expect(generatorButton('Praktikant')).toHaveAccessibleName(/15/);
    await userEvent.click(generatorButton('Praktikant'));
    expect(onBuy).toHaveBeenCalledWith('intern');
  });

  it('shows the next (exponential) price after purchases', () => {
    render(<GeneratorShop state={stateWith({ tokens: 0 }, { intern: 5 })} onBuy={vi.fn()} />);
    expect(generatorButton('Praktikant')).toHaveAccessibleName(/31/); // ceil(15 × 1.15^5)
  });

  it('reveals generators step by step and counts the hidden ones', () => {
    render(<GeneratorShop state={stateWith()} onBuy={vi.fn()} />);
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([expect.stringMatching(/^Praktikant/)]);
    expect(screen.getByLabelText('Noch nicht freigeschaltet')).toHaveTextContent('(4 weitere)');
  });

  it('reveals the next generator once the previous one is owned', () => {
    render(<GeneratorShop state={stateWith({}, { intern: 1 })} onBuy={vi.fn()} />);
    expect(generatorButton('Junior Dev')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Senior Dev/ })).not.toBeInTheDocument();
  });

  it('shows each generator’s share of total TPS (US-02 acceptance criterion)', () => {
    // 10 interns = 1 TPS, 1 junior = 1 TPS → 50 % each.
    render(<GeneratorShop state={stateWith({}, { intern: 10, junior: 1 })} onBuy={vi.fn()} />);
    expect(within(generatorButton('Praktikant')).getByText('50 % der Produktion')).toBeInTheDocument();
    expect(within(generatorButton('Junior Dev')).getByText('50 % der Produktion')).toBeInTheDocument();
    expect(screen.getByText('11 Mitglieder')).toBeInTheDocument();
  });
});

describe('US-01 · upgrade shop', () => {
  const upgradeButton = (name: string) => screen.getByRole('button', { name: new RegExp(name) });

  it('marks owned upgrades as installed and disables them', () => {
    render(<UpgradeShop state={stateWith({ tokens: 1e6, upgrades: ['keyboard'] })} onBuy={vi.fn()} />);
    expect(upgradeButton('Mechanische Tastatur')).toBeDisabled();
    expect(upgradeButton('Mechanische Tastatur')).toHaveTextContent('Installiert');
    expect(screen.getByText('1 / 3 installiert')).toBeInTheDocument();
  });

  it('enables only affordable upgrades and renders their effect from config', async () => {
    const onBuy = vi.fn();
    render(<UpgradeShop state={stateWith({ tokens: 500 })} onBuy={onBuy} />);
    expect(upgradeButton('Vim-Kenntnisse')).toBeEnabled();
    expect(upgradeButton('Vim-Kenntnisse')).toHaveTextContent('×2 pro Klick');
    expect(upgradeButton('Dark Mode')).toBeDisabled();
    await userEvent.click(upgradeButton('Vim-Kenntnisse'));
    expect(onBuy).toHaveBeenCalledWith('vim');
  });
});
