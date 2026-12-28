import type { Money, MoneyKind, PayPeriod } from '../types';

const MULTIPLIER: Record<string, number> = { k: 1e3, m: 1e6, b: 1e9, bn: 1e9 };
const NOT_FOR_SALE = /not\s+for\s+sale|unavailable|not\s+available/i;
const FREE = /^(free|free transfer|none)$/i;
const AMOUNT = /(\d[\d.,]*)\s*(bn|[kmb])?(?![a-z0-9])/gi;
const PERIODS: readonly [RegExp, PayPeriod][] = [
  [/p\/?w\b|per week|weekly/i, 'week'],
  [/p\/?m\b|per month|monthly/i, 'month'],
  [/p\/?[ay]\b|per (annum|year)|yearly|annually/i, 'year'],
];
const CURRENCY = /[A-Z]{0,3}[€£$¥₩₺₹₽₴₪฿]|\b(?!P\/)[A-Z]{3}\b|\b(?:kr|zł|Kč|Ft|lei)\b/;

/** A lone separator is a decimal point if a suffix follows ("1,125M") or it isn't a 3-digit group. */
export function parseNumber(text: string, hasSuffix = false): number {
  const clean = text.replace(/[.,]+$/, '');
  const lastDot = clean.lastIndexOf('.');
  const lastComma = clean.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) {
    const decimal = lastDot > lastComma ? '.' : ',';
    const group = decimal === '.' ? ',' : '.';
    return Number(clean.split(group).join('').replace(decimal, '.'));
  }
  const parts = clean.split(/[.,]/);
  if (parts.length === 1) return Number(clean);
  const grouped = parts.length > 2 || (parts[1]?.length === 3 && !hasSuffix);
  return Number(parts.join(grouped ? '' : '.'));
}

const make = (raw: string, kind: MoneyKind, rest: Partial<Money> = {}): Money => ({
  raw, kind, min: null, max: null, currency: null, period: null, ...rest,
});

export const unknownMoney = (raw = ''): Money => make(raw, 'unknown');

interface Amount { value: number; suffix: string | undefined }

function readAmounts(text: string): Amount[] {
  return [...text.matchAll(AMOUNT)].map((m) => {
    const suffix = m[2]?.toLowerCase();
    return { value: parseNumber(m[1] ?? '', suffix !== undefined), suffix };
  });
}

const scale = (a: Amount, fallback?: string): number =>
  Math.round(a.value * (MULTIPLIER[a.suffix ?? fallback ?? ''] ?? 1));

/** Handles "€1.5M - €3.1M", "€300K p/w", "1.5 - 3M kr", "Not for Sale", "Free" and blanks. */
export function parseMoney(input: string): Money {
  const raw = input.trim();
  if (NOT_FOR_SALE.test(raw)) return make(raw, 'notForSale');
  if (FREE.test(raw)) return make(raw, 'amount', { min: 0, max: 0 });
  const [first, second] = readAmounts(raw);
  if (!first) return unknownMoney(raw);
  const period = PERIODS.find(([pattern]) => pattern.test(raw))?.[1] ?? null;
  const currency = CURRENCY.exec(raw)?.[0] ?? null;
  // "€1.5 - 3M": the first number borrows the suffix, unless it has its own currency sign after the dash.
  const shared = second && !/[-–—]\s*[^\d\s]/.test(raw) ? second.suffix : undefined;
  const a = scale(first, shared);
  const b = second ? scale(second) : a;
  return make(raw, 'amount', { min: Math.min(a, b), max: Math.max(a, b), currency, period });
}

/** Midpoint, or null when there is no number. */
export const moneyMid = (m: Money): number | null =>
  m.min === null || m.max === null ? null : (m.min + m.max) / 2;

const WEEKS: Record<PayPeriod, number> = { week: 1, month: 52 / 12, year: 52 };

/** Wages without a period are read as weekly, FM's default. */
export function weeklyWage(m: Money): number | null {
  const mid = moneyMid(m);
  return mid === null ? null : mid / WEEKS[m.period ?? 'week'];
}
