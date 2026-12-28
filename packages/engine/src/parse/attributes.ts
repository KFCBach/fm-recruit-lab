import type { AttributeValue } from '../types';

export const ATTRIBUTE_MIN = 1;
export const ATTRIBUTE_MAX = 20;

export const UNKNOWN_ATTRIBUTE: Readonly<AttributeValue> = {
  low: ATTRIBUTE_MIN, high: ATTRIBUTE_MAX, known: false,
};

const HIDDEN = /^(|-+|–|—|\?+|n\/?a|hidden|unknown)$/i;
const VALUE = /^(\d{1,2})(?:\s*[-–—]\s*(\d{1,2}))?$/;

const inRange = (n: number): boolean => n >= ATTRIBUTE_MIN && n <= ATTRIBUTE_MAX;

export const isHiddenAttribute = (raw: string): boolean => HIDDEN.test(raw.trim());

/** Returns null when the text is neither an attribute nor a blank/hidden marker. */
export function parseAttribute(raw: string): AttributeValue | null {
  const text = raw.trim();
  if (isHiddenAttribute(text)) return { ...UNKNOWN_ATTRIBUTE };
  const match = VALUE.exec(text);
  if (!match) return null;
  const a = Number(match[1]);
  const b = match[2] === undefined ? a : Number(match[2]);
  if (!inRange(a) || !inRange(b)) return null;
  return { low: Math.min(a, b), high: Math.max(a, b), known: true };
}
