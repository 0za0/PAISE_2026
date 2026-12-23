import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Editor } from './Editor';

const editorButton = () => screen.getByRole('button', { name: /^Code schreiben/ });

describe('US-01 · editor (click area)', () => {
  it('announces the value per click to screen readers', () => {
    render(<Editor clicks={0} power={8} onWrite={vi.fn()} />);
    expect(editorButton()).toHaveAccessibleName('Code schreiben (+8 Tokens)');
  });

  it('writes code with the mouse and shows flying "+n" feedback', async () => {
    const onWrite = vi.fn();
    render(<Editor clicks={0} power={2} onWrite={onWrite} />);
    await userEvent.click(editorButton());
    expect(onWrite).toHaveBeenCalledTimes(1);
    expect(document.querySelectorAll('.particle')).toHaveLength(1);
    expect(screen.getByText('+2', { selector: '.particle-text' })).toBeInTheDocument();
  });

  // Removal of the particle on `animationend` is tested in e2e/mvp.spec.ts: jsdom has
  // no AnimationEvent, so React never attaches the listener there (finding T-06).

  it('is usable with the keyboard (Enter / Space)', async () => {
    const onWrite = vi.fn();
    render(<Editor clicks={0} power={1} onWrite={onWrite} />);
    editorButton().focus();
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard(' ');
    expect(onWrite).toHaveBeenCalledTimes(2);
  });

  it('holding a key does not auto-click (negative case: no auto-repeat exploit)', () => {
    render(<Editor clicks={0} power={1} onWrite={vi.fn()} />);
    const repeated = fireEvent.keyDown(editorButton(), { key: 'Enter', repeat: true });
    const first = fireEvent.keyDown(editorButton(), { key: 'Enter', repeat: false });
    expect(repeated).toBe(false); // default action (click) prevented
    expect(first).toBe(true);
  });

  it('shows one code line per click with line numbers, keeping the last 16', () => {
    const { rerender } = render(<Editor clicks={0} power={1} onWrite={vi.fn()} />);
    expect(screen.getByText(/Klick in den Editor/)).toBeInTheDocument();
    rerender(<Editor clicks={20} power={1} onWrite={vi.fn()} />);
    const gutters = [...document.querySelectorAll('.code-line .gutter')].map((g) => g.textContent);
    expect(gutters).toHaveLength(17); // 16 written lines + the cursor line
    expect(gutters[0]).toBe('5');
    expect(gutters.at(-1)).toBe('21');
  });
});
