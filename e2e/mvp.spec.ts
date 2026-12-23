/**
 * E2E-1: the complete MVP use case in a real browser against the production build.
 * Covers what jsdom cannot: real localStorage, real <dialog>, real layout/CSS
 * (buttons must be visible and clickable), real bundling.
 */
import { expect, test, type Page } from '@playwright/test';

const T0 = new Date('2027-01-15T08:00:00Z').getTime();
const HOUR = 3_600_000;

/** Numeric value of a stat in the top bar, parsed from German formatting. */
async function stat(page: Page, label: string): Promise<number> {
  const text = await page.locator('.topbar .stat', { has: page.locator('dt', { hasText: new RegExp(`^${label}$`) }) })
    .locator('.stat-value')
    .innerText();
  return Number(text.replace(/\./g, '').replace(',', '.'));
}

test.beforeEach(async ({ page }) => {
  // Paused clock: time only moves when the test says so (deterministic, no real waiting).
  await page.clock.install({ time: T0 });
  await page.clock.pauseAt(T0);
});

test('MVP: click → buy → debt → refactor → save → reopen with offline progress', async ({ page, context }) => {
  await page.goto('/');
  const editor = page.getByRole('button', { name: /^Code schreiben/ });
  const intern = page.getByRole('button', { name: /^Praktikant/ });

  // US-01: a new player understands what to do: only the editor and one generator are offered.
  await expect(page.getByText('Klicken, um Code zu schreiben')).toBeVisible();
  await expect(intern).toBeDisabled();
  for (let i = 0; i < 15; i++) await editor.click();
  await expect.poll(() => stat(page, 'Tokens')).toBe(15);

  // US-02: buy the first generator.
  await intern.click();
  await expect(page.getByText('1 Mitglied')).toBeVisible();
  await expect(page.locator('.toast-name', { hasText: 'It works on my machine' })).toBeVisible();

  // US-03: the tab stays open for 3 h → debt crosses the first threshold.
  await page.clock.fastForward(3 * HOUR);
  await expect.poll(() => stat(page, 'Tech Debt')).toBe(108);
  await expect(page.getByText('Code Smells · −10 % TPS')).toBeVisible();

  await page.getByRole('button', { name: /Refactoring Sprint starten/ }).click();
  await expect.poll(() => stat(page, 'Tech Debt')).toBe(54);
  await expect(page.getByRole('button', { name: /Refactoring läuft/ })).toBeDisabled();

  // US-10: save explicitly, close the tab, come back 2 h later.
  await page.getByRole('button', { name: 'Jetzt speichern' }).click();
  await expect(page.getByText(/^Gespeichert/)).toBeVisible();
  const tokensBefore = await stat(page, 'Tokens');
  await page.close();

  await context.clock.setSystemTime(T0 + 5 * HOUR + 60_000);
  const reopened = await context.newPage();
  await reopened.goto('/');

  const dialog = reopened.getByRole('dialog', { name: 'Willkommen zurück!' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Du warst 2 h 1 min weg');
  expect(await stat(reopened, 'Tokens')).toBeGreaterThan(tokensBefore + 700); // 0.1 TPS × ~2 h
  expect(await stat(reopened, 'Tech Debt')).toBe(54); // no debt while offline
  await expect(reopened.getByText('1 Mitglied')).toBeVisible();
  await expect(reopened.getByText('4 / 5')).toBeVisible();

  await dialog.getByRole('button', { name: 'Weiter coden' }).click();
  await expect(dialog).toBeHidden();
});

test('autosave writes the game to localStorage every 10 s', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Code schreiben/ }).click();
  await page.clock.runFor(10_000);
  const saved = await page.evaluate(() => localStorage.getItem('software-engineer-simulator.save'));
  expect(JSON.parse(saved!)).toMatchObject({ schemaVersion: 1, tokens: 1, stats: { clicks: 1 } });
});

test('a corrupt save is backed up and the player is warned', async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('software-engineer-simulator.save', '{"broken": tru');
      sessionStorage.setItem('seeded', '1');
    }
  });
  await page.goto('/');
  await expect(page.getByRole('dialog', { name: 'Spielstand konnte nicht geladen werden' })).toBeVisible();
  const backups = await page.evaluate(() =>
    Object.keys(localStorage).filter((k) => k.startsWith('software-engineer-simulator.save.corrupt.')),
  );
  expect(backups).toHaveLength(1);
});

test('click feedback particles appear and are removed after their CSS animation', async ({ page }) => {
  // Needs a real browser: jsdom has no AnimationEvent (docs/testing.md, T-06).
  await page.goto('/');
  await page.getByRole('button', { name: /^Code schreiben/ }).click();
  await page.getByRole('button', { name: /^Code schreiben/ }).click();
  await expect(page.locator('.particle')).toHaveCount(2);
  await expect(page.locator('.particle-text').first()).toHaveText('+1');
  await expect(page.locator('.particle')).toHaveCount(0, { timeout: 3_000 }); // 0.95 s animation
});
