/**
 * Setup for the `dom` Vitest project (jsdom). Runs before every DOM test file.
 */
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';

// jsdom does not implement <dialog>. Minimal, spec-like polyfill: showModal()
// sets `open`, close() clears it and dispatches the `close` event React listens to.
if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    if (!this.hasAttribute('open')) return;
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
}

// Testing Library only advances fake timers inside its async wrapper (used by
// user-event) when it detects *Jest* fake timers; with Vitest's timers it would wait
// for a setTimeout(0) that never fires. Exposing this shim lets it drive Vitest's clock.
(globalThis as { jest?: unknown }).jest = {
  advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms),
};

beforeEach(() => {
  // Every test starts with an empty browser profile.
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});
