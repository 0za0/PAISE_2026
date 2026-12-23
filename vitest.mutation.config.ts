/**
 * Vitest config used only by StrykerJS (npm run test:mutation). It runs the fast
 * node-environment tests: the mutated modules (engine, persistence, format) are pure
 * TypeScript, and jsdom UI tests made mutant runs slow and prone to timeouts
 * (see docs/testing.md, section "Mutation testing").
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/integration/**/*.test.ts'],
    env: { TZ: 'UTC' },
  },
});
