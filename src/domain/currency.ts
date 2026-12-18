import { SplitAllocation } from './balance';
import { formatExchangeRate } from './format';
import { CURRENCIES, CurrencyCode, getCurrencyDecimals, getCurrencyMeta } from './types';

export type RatesPerEurMap = Partial<Record<CurrencyCode, number>>;

/**
 * Returns the bundled offline reference rates (1 EUR = rate units of each currency).
 */
export function getDefaultRatesPerEur(): Record<CurrencyCode, number> {
  const out = {} as Record<CurrencyCode, number>;
  for (const c of CURRENCIES) {
    out[c.code] = c.fallbackRatePerEur;
  }
  return out;
}

/**
 * Computes the conversion rate from `from` to `to` (1 `from` = rate `to`)
 * using EUR as the pivot currency.
 */
export function computeExchangeRate(
  from: CurrencyCode,
  to: CurrencyCode,
  ratesPerEur: RatesPerEurMap = {},
): number {
  if (from === to) {
    return 1;
  }

  const fromRate =
    from === 'EUR'
      ? 1
      : (ratesPerEur[from] ?? getCurrencyMeta(from).fallbackRatePerEur);
  const toRate =
    to === 'EUR'
      ? 1
      : (ratesPerEur[to] ?? getCurrencyMeta(to).fallbackRatePerEur);

  if (!Number.isFinite(fromRate) || fromRate <= 0 || !Number.isFinite(toRate) || toRate <= 0) {
    return 1;
  }

  return Number((toRate / fromRate).toPrecision(6));
}

/**
 * Converts an integer amount in `from` minor units into `to` minor units using `rate`
 * (where 1 major unit of `from` = `rate` major units of `to`).
 */
export function convertMinorUnits(
  amountMinor: number,
  from: CurrencyCode,
  to: CurrencyCode,
  rate: number,
): number {
  if (!Number.isFinite(amountMinor) || amountMinor <= 0) {
    return 0;
  }
  if (from === to) {
    return Math.round(amountMinor);
  }
  if (!Number.isFinite(rate) || rate <= 0) {
    return 0;
  }

  const fromScale = 10 ** getCurrencyDecimals(from);
  const toScale = 10 ** getCurrencyDecimals(to);
  const majorFrom = amountMinor / fromScale;
  const convertedMinor = Math.round(majorFrom * rate * toScale);
  return Math.max(0, convertedMinor);
}

/**
 * Converts exact member shares entered in a foreign currency into exact integer
 * minor units in the group currency, preserving sum(splits) === totalGroupMinor
 * via largest-remainder distribution.
 */
export function convertExactSplitsToGroupCurrency(
  totalGroupMinor: number,
  entries: readonly { memberId: string; originalMinor: number }[],
  totalOriginalMinor: number,
): SplitAllocation[] {
  if (entries.length === 0) {
    return [];
  }
  if (totalGroupMinor <= 0 || totalOriginalMinor <= 0) {
    return entries.map((e) => ({ memberId: e.memberId, amountOwedCents: 0 }));
  }

  const exactShares = entries.map((entry, index) => {
    const raw = (entry.originalMinor / totalOriginalMinor) * totalGroupMinor;
    const floored = Math.floor(raw);
    return {
      memberId: entry.memberId,
      index,
      floored,
      fraction: raw - floored,
    };
  });

  const flooredSum = exactShares.reduce((acc, item) => acc + item.floored, 0);
  const remainder = totalGroupMinor - flooredSum;

  const ranked = [...exactShares].sort((a, b) => {
    if (b.fraction !== a.fraction) {
      return b.fraction - a.fraction;
    }
    return a.index - b.index;
  });

  const bonusSet = new Set(ranked.slice(0, Math.max(0, remainder)).map((r) => r.index));

  return exactShares.map((item) => ({
    memberId: item.memberId,
    amountOwedCents: item.floored + (bonusSet.has(item.index) ? 1 : 0),
  }));
}

/**
 * Formats a human-readable conversion rate string (e.g. "1 GBP = 1,1696 EUR").
 */
export function formatRateText(from: CurrencyCode, to: CurrencyCode, rate: number): string {
  return `1 ${from} = ${formatExchangeRate(rate)} ${to}`;
}

/**
 * Parses a user-entered positive exchange rate (accepts "," and ".").
 */
export function parseExchangeRateInput(raw: string): number | null {
  const cleaned = raw.trim().replace(/,/g, '.');
  if (!/^\d*(\.\d{0,6})?$/.test(cleaned) || cleaned === '' || cleaned === '.') {
    return null;
  }
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value <= 0) {
    return null;
  }
  return value;
}
