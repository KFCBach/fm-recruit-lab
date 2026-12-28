export type DateOrder = 'dmy' | 'mdy';

const ISO = /^(\d{4})-(\d{1,2})-(\d{1,2})/;
const NUMERIC = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/;

const daysInMonth = (y: number, m: number): number => new Date(Date.UTC(y, m, 0)).getUTCDate();

function toIso(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** A second number above 12 anywhere in the column proves month-first. Otherwise day-first, as in FM. */
export function detectDateOrder(values: readonly string[]): DateOrder {
  return values.some((v) => Number(NUMERIC.exec(v.trim())?.[2] ?? 0) > 12) ? 'mdy' : 'dmy';
}

export function parseDate(raw: string, order: DateOrder = 'dmy'): string | null {
  const text = raw.trim();
  const iso = ISO.exec(text);
  if (iso) return toIso(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const m = NUMERIC.exec(text);
  if (!m) return null;
  const [a, b, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return order === 'dmy' ? toIso(y, b, a) : toIso(y, a, b);
}

/** Whole and part months from one ISO date to another. Negative if `to` is earlier. */
export function monthsBetween(from: string, to: string): number {
  const [fy = 0, fm = 0, fd = 0] = from.split('-').map(Number);
  const [ty = 0, tm = 0, td = 0] = to.split('-').map(Number);
  return (ty - fy) * 12 + (tm - fm) + (td - fd) / 31;
}
