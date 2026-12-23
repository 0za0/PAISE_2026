const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

const integer = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });
const upToTwoDecimals = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });
const twoDecimals = new Intl.NumberFormat('de-DE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Truncates (never rounds up, so "999,9" never displays as "1.000"); tolerant of float error. */
function floorTo(value: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.floor(value * f + 1e-9) / f;
}

/**
 * Human-readable game numbers: "0,05", "7,5", "12.345", "1,23 M", "4,56 B".
 * Values below one million are shown in full; larger values use short suffixes.
 */
export function formatNumber(value: number): string {
  // NaN means a calculation went wrong; show it as unknown rather than as "∞" (bug B-05).
  if (Number.isNaN(value)) return '–';
  const sign = value < 0 ? '−' : '';
  if (!Number.isFinite(value)) return `${sign}∞`;
  const abs = Math.abs(value);
  if (abs < 1) return sign + upToTwoDecimals.format(floorTo(abs, 2));
  if (abs < 100) return sign + oneDecimal.format(floorTo(abs, 1));
  if (abs < 1e6) return sign + integer.format(Math.floor(abs));
  const tier = Math.min(Math.floor(Math.log10(abs) / 3), SUFFIXES.length - 1);
  const scaled = floorTo(abs / 10 ** (tier * 3), 2);
  return `${sign}${twoDecimals.format(scaled)} ${SUFFIXES[tier]}`;
}

export function formatPercent(fraction: number): string {
  return `${oneDecimal.format(fraction * 100)} %`;
}

/** "45 s", "3 min 20 s", "2 h 5 min". */
export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms)) return '–';
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  if (h > 0) return m > 0 ? `${h} h ${m} min` : `${h} h`;
  if (m > 0) return s > 0 ? `${m} min ${s} s` : `${m} min`;
  return `${s} s`;
}
