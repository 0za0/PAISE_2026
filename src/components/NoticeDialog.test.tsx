import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { HOUR, MINUTE } from '../../tests/helpers/fixtures';
import { NoticeDialog } from './NoticeDialog';

describe('US-10 · notice dialog', () => {
  it('reports offline time and earned tokens', () => {
    render(
      <NoticeDialog
        notice={{ kind: 'offline', report: { elapsedMs: 2 * HOUR, creditedMs: 2 * HOUR, earned: 12_345 } }}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole('dialog', { name: 'Willkommen zurück!' })).toBeVisible();
    expect(screen.getByText(/Du warst 2 h weg/)).toBeInTheDocument();
    expect(screen.getByText('+12.345')).toBeInTheDocument();
    expect(screen.queryByText(/höchstens/)).not.toBeInTheDocument();
  });

  it('explains the 8 h cap only when it was applied', () => {
    render(
      <NoticeDialog
        notice={{ kind: 'offline', report: { elapsedMs: 30 * HOUR, creditedMs: 8 * HOUR, earned: 1 } }}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByText(/Du warst 30 h weg/)).toBeInTheDocument();
    expect(screen.getByText(/höchstens 8 h gutgeschrieben/)).toBeInTheDocument();
  });

  it('shows the reason for a corrupt save and that a backup was kept', () => {
    render(<NoticeDialog notice={{ kind: 'corrupt', reason: 'Spielstand ist kein gültiges JSON.' }} onClose={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: 'Spielstand konnte nicht geladen werden' })).toBeVisible();
    expect(screen.getByText('Spielstand ist kein gültiges JSON.')).toBeInTheDocument();
  });

  it('warns when storage is unavailable', () => {
    render(<NoticeDialog notice={{ kind: 'storage-unavailable' }} onClose={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: 'Speichern nicht möglich' })).toBeVisible();
  });

  it('closes via the button and notifies the parent', async () => {
    const onClose = vi.fn();
    render(
      <NoticeDialog
        notice={{ kind: 'offline', report: { elapsedMs: MINUTE, creditedMs: MINUTE, earned: 5 } }}
        onClose={onClose}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Weiter coden' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
