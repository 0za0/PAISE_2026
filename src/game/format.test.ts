import { describe, expect, it } from 'vitest';
import { formatDuration, formatNumber, formatPercent } from './format';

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

describe('formatNumber · edge cases', () => {
  it.each([
    [-1_234_567, '−1,23 M'],
    [-0.5, '−0,5'],
    [999_999.99, '999.999'], // never rounds up into the next unit
    [1_000_000, '1,00 M'],
    [999_999_999, '999,99 M'],
    [1e33, '1,00 Dc'],
    [1e36, '1.000,00 Dc'], // beyond the last suffix the scaled value just grows
    [Number.MAX_VALUE, expect.stringMatching(/ Dc$/)],
  ])('%d → %s', (value, expected) => {
    expect(formatNumber(value)).toEqual(expected);
  });

  // Bug B-05: NaN was shown as "∞", hiding a corrupted value behind a plausible one.
  it.each([
    [Infinity, '∞'],
    [-Infinity, '−∞'],
    [NaN, '–'],
  ])('non-finite %d → %s', (value, expected) => {
    expect(formatNumber(value)).toBe(expected);
  });
});

describe('formatPercent', () => {
  it.each([
    [0, '0 %'],
    [0.1, '10 %'],
    [1 - 0.9, '10 %'], // floating point: 0.09999999999999998
    [0.25, '25 %'],
    [1 / 3, '33,3 %'],
    [1, '100 %'],
  ])('%d → %s', (fraction, expected) => {
    expect(formatPercent(fraction)).toBe(expected);
  });
});

describe('formatDuration · edge cases', () => {
  it.each([
    [1, '1 s'], // rounds up: a cooldown with 1 ms left must not show "0 s"
    [-5_000, '0 s'],
    [3_600_000, '1 h'],
    [3_659_000, '1 h'], // seconds are dropped once hours are shown
    [NaN, '–'],
    [Infinity, '–'],
  ])('%d ms → %s', (ms, expected) => {
    expect(formatDuration(ms)).toBe(expected);
  });
});

// Added after mutation testing (M-03): every suffix tier is visible to players.
describe('formatNumber · every suffix tier', () => {
  it.each([
    [1e6, 'M'], [1e9, 'B'], [1e12, 'T'], [1e15, 'Qa'], [1e18, 'Qi'],
    [1e21, 'Sx'], [1e24, 'Sp'], [1e27, 'Oc'], [1e30, 'No'], [1e33, 'Dc'],
  ])('%d → 1,00 %s', (value, suffix) => {
    expect(formatNumber(value * 1.0000001)).toBe(`1,00 ${suffix}`);
  });
});
