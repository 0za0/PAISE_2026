/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    // Fail instead of silently passing when a test file accidentally has no tests.
    passWithNoTests: false,
    // Tests must never depend on the machine's timezone or locale (reproducibility).
    env: { TZ: 'UTC' },
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          environment: 'node',
          include: ['src/**/*.test.ts', 'tests/integration/**/*.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'dom',
          environment: 'jsdom',
          include: ['src/**/*.test.tsx', 'tests/integration/**/*.test.tsx'],
          setupFiles: ['./tests/setup/dom.ts'],
        },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/main.tsx', 'src/game/types.ts'],
      reporter: ['text', 'html', 'json-summary', 'lcov'],
      reportsDirectory: './coverage',
      // Regression guard, deliberately below the measured values (see docs/testing.md).
      thresholds: {
        'src/game/**': { lines: 95, branches: 90, functions: 95, statements: 95 },
        lines: 85,
        branches: 80,
        functions: 80,
        statements: 85,
      },
    },
  },
});
