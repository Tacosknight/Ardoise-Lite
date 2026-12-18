import { CurrencyCode, getCurrencyDecimals, getCurrencySymbol, Member } from './types';

const MONTHS_SHORT_FR = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
] as const;

export interface FormatCentsOptions {
  signed?: boolean;
  includeSymbol?: boolean;
}

/**
 * Formats an integer amount in minor units into French locale format
 * (e.g. "+42,50 €", "-18,00 €", "0,00 €", or "1 500 ¥" for 0-decimal currencies).
 */
export function formatCents(
  cents: number,
  currency: CurrencyCode,
  options: FormatCentsOptions = {},
): string {
  const { signed = false, includeSymbol = true } = options;
  const decimals = getCurrencyDecimals(currency);
  const normalized = Math.round(cents);
  const abs = Math.abs(normalized);

  let prefix = '';
  if (normalized < 0) {
    prefix = '-';
  } else if (signed && normalized > 0) {
    prefix = '+';
  }

  let numberText: string;
  if (decimals === 0) {
    const integerPart = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
    numberText = `${prefix}${integerPart}`;
  } else {
    const major = Math.floor(abs / 100);
    const remainder = abs % 100;
    const integerPart = major.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
    const decimalPart = remainder.toString().padStart(2, '0');
    numberText = `${prefix}${integerPart},${decimalPart}`;
  }

  if (!includeSymbol) {
    return numberText;
  }
  return `${numberText} ${getCurrencySymbol(currency)}`;
}

/**
 * Formats integer minor units as an editable French decimal string without currency symbol
 * (e.g. "68,00", or "1500" for 0-decimal currencies).
 */
export function formatCentsForInput(cents: number, currency: CurrencyCode = 'EUR'): string {
  const decimals = getCurrencyDecimals(currency);
  const abs = Math.abs(Math.round(cents));
  if (decimals === 0) {
    return abs.toString();
  }
  const major = Math.floor(abs / 100);
  const remainder = abs % 100;
  return `${major},${remainder.toString().padStart(2, '0')}`;
}

/**
 * Parses a user-entered monetary string (accepting both "," and ".") into non-negative integer minor units.
 * Returns null if the input cannot be parsed as a valid non-negative number for the currency's decimals.
 */
export function parseAmountToCents(raw: string, currency: CurrencyCode = 'EUR'): number | null {
  const decimals = getCurrencyDecimals(currency);
  const cleaned = raw.replace(/[\s\u00A0€$£¥฿₺₩]/g, '').replace(/,/g, '.');
  if (cleaned === '' || !/\d/.test(cleaned)) {
    return null;
  }

  if (decimals === 0) {
    if (!/^\d+$/.test(cleaned)) {
      return null;
    }
    const units = parseInt(cleaned, 10);
    if (!Number.isSafeInteger(units) || units < 0) {
      return null;
    }
    return units;
  }

  if (!/^\d*(\.\d{0,2})?$/.test(cleaned)) {
    return null;
  }
  const [rawInt = '', decPart = ''] = cleaned.split('.');
  const intPart = rawInt === '' ? '0' : rawInt;
  const cents = parseInt(intPart, 10) * 100 + parseInt(decPart.padEnd(2, '0'), 10);
  if (!Number.isSafeInteger(cents) || cents < 0) {
    return null;
  }
  return cents;
}

/**
 * Formats an exchange rate into French notation with up to 4 significant/decimal digits.
 */
export function formatExchangeRate(rate: number): string {
  if (!Number.isFinite(rate) || rate <= 0) {
    return '1';
  }
  const formatted =
    rate >= 100
      ? rate.toFixed(2)
      : rate >= 1
        ? rate.toFixed(4)
        : rate.toFixed(5);
  return formatted.replace(/\.?0+$/, '').replace('.', ',');
}

/**
 * Parses a user-entered percentage string (accepting both "," and ".") into a non-negative number.
 */
export function parsePercent(raw: string): number | null {
  const cleaned = raw.replace(/[\s\u00A0%]/g, '').replace(/,/g, '.');
  if (cleaned === '' || !/\d/.test(cleaned)) {
    return null;
  }
  if (!/^\d*(\.\d{0,2})?$/.test(cleaned)) {
    return null;
  }
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    return null;
  }
  return value;
}

export function formatPercent(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  if (Number.isInteger(rounded)) {
    return `${rounded} %`;
  }
  return `${rounded.toString().replace('.', ',')} %`;
}

export function formatMemberDisplayName(member: Pick<Member, 'name' | 'isMe'>): string {
  return member.isMe ? 'Vous' : member.name;
}

export function getBalanceCaption(balanceCents: number, isMe: boolean): string {
  if (balanceCents === 0) {
    return 'équilibré';
  }
  if (isMe) {
    return balanceCents > 0 ? 'on vous doit' : 'vous devez';
  }
  return balanceCents > 0 ? 'on lui doit' : 'doit';
}

function startOfLocalDay(timestampMs: number): number {
  const d = new Date(timestampMs);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function formatShortDateFr(timestampMs: number, nowMs: number = Date.now()): string {
  const date = new Date(timestampMs);
  const now = new Date(nowMs);
  const month = MONTHS_SHORT_FR[date.getMonth()] ?? '';
  const day = date.getDate();
  if (date.getFullYear() !== now.getFullYear()) {
    return `${day} ${month} ${date.getFullYear()}`;
  }
  return `${day} ${month}`;
}

export function formatRelativeDateFr(timestampMs: number, nowMs: number = Date.now()): string {
  const dayDiff = Math.round((startOfLocalDay(nowMs) - startOfLocalDay(timestampMs)) / 86_400_000);
  if (dayDiff === 0) {
    return "Aujourd'hui";
  }
  if (dayDiff === 1) {
    return 'Hier';
  }
  return formatShortDateFr(timestampMs, nowMs);
}

export function formatDateRowFr(timestampMs: number, nowMs: number = Date.now()): string {
  const dayDiff = Math.round((startOfLocalDay(nowMs) - startOfLocalDay(timestampMs)) / 86_400_000);
  const short = formatShortDateFr(timestampMs, nowMs);
  if (dayDiff === 0) {
    return `Aujourd'hui · ${short}`;
  }
  if (dayDiff === 1) {
    return `Hier · ${short}`;
  }
  return short;
}
