import { describe, expect, it } from 'vitest';
import { formatDuration, formatNumber } from './format';

describe('formatNumber', () => {
  it.each([
    [0, '0'],
    [0.1, '0,1'],
    [0.05, '0,05'],
    [0.019, '0,01'],
    [7.56, '7,5'],
    [99.99, '99,9'],
    [150.9, '150'],
    [12_345, '12.345'],
    [999_999, '999.999'],
    [1_234_567, '1,23 M'],
    [4_560_000_000, '4,56 B'],
    [7e12, '7,00 T'],
  ])('%d → %s', (value, expected) => {
    expect(formatNumber(value)).toBe(expected);
  });
});

describe('formatDuration', () => {
  it.each([
    [0, '0 s'],
    [45_000, '45 s'],
    [200_000, '3 min 20 s'],
    [120_000, '2 min'],
    [7_500_000, '2 h 5 min'],
    [8 * 3_600_000, '8 h'],
  ])('%d ms → %s', (ms, expected) => {
    expect(formatDuration(ms)).toBe(expected);
  });
});
