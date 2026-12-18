import {
  computeExchangeRate,
  convertExactSplitsToGroupCurrency,
  convertMinorUnits,
  formatRateText,
  getDefaultRatesPerEur,
  parseExchangeRateInput,
} from '../currency';
import { formatCents, formatCentsForInput, parseAmountToCents } from '../format';

describe('multi-currency conversion and formatting', () => {
  it('computes cross rates using EUR as pivot', () => {
    const rates = { ...getDefaultRatesPerEur(), EUR: 1, USD: 1.1, GBP: 0.85, JPY: 165 };
    expect(computeExchangeRate('EUR', 'EUR', rates)).toBe(1);
    expect(computeExchangeRate('EUR', 'USD', rates)).toBe(1.1);
    expect(computeExchangeRate('GBP', 'EUR', rates)).toBeCloseTo(1 / 0.85, 4);
    expect(computeExchangeRate('GBP', 'USD', rates)).toBeCloseTo(1.1 / 0.85, 4);
  });

  it('converts minor units accurately across 2-decimal and 0-decimal currencies', () => {
    // 50.00 GBP at 1.18 EUR/GBP -> 59.00 EUR (5900 cents)
    expect(convertMinorUnits(5000, 'GBP', 'EUR', 1.18)).toBe(5900);

    // 1000 JPY (0 decimals) at 0.0062 EUR/JPY -> 6.20 EUR (620 cents)
    expect(convertMinorUnits(1000, 'JPY', 'EUR', 0.0062)).toBe(620);

    // 10.00 EUR (1000 cents) at 162.5 JPY/EUR -> 1625 JPY
    expect(convertMinorUnits(1000, 'EUR', 'JPY', 162.5)).toBe(1625);
  });

  it('converts exact foreign-currency splits while preserving exact group total invariant', () => {
    const totalForeign = 10000; // 100.00 GBP
    const totalGroup = 11701; // 117.01 EUR (prime/odd total)
    const converted = convertExactSplitsToGroupCurrency(
      totalGroup,
      [
        { memberId: 'a', originalMinor: 3334 },
        { memberId: 'b', originalMinor: 3333 },
        { memberId: 'c', originalMinor: 3333 },
      ],
      totalForeign,
    );

    const sum = converted.reduce((acc, s) => acc + s.amountOwedCents, 0);
    expect(sum).toBe(totalGroup);
    expect(converted.every((s) => Number.isInteger(s.amountOwedCents) && s.amountOwedCents > 0)).toBe(true);
  });

  it('formats and parses 0-decimal currencies like JPY and KRW cleanly', () => {
    expect(formatCents(1500, 'JPY')).toBe('1\u00A0500 ¥');
    expect(formatCents(-800, 'JPY', { signed: true })).toBe('-800 ¥');
    expect(formatCentsForInput(1500, 'JPY')).toBe('1500');
    expect(parseAmountToCents('1500', 'JPY')).toBe(1500);
    expect(parseAmountToCents('1500,50', 'JPY')).toBeNull();
  });

  it('formats and parses exchange rates', () => {
    expect(formatRateText('GBP', 'EUR', 1.1696)).toBe('1 GBP = 1,1696 EUR');
    expect(parseExchangeRateInput('1,1696')).toBe(1.1696);
    expect(parseExchangeRateInput('0')).toBeNull();
    expect(parseExchangeRateInput('abc')).toBeNull();
  });
});
