import { ATTRIBUTES, STATS } from '@fmrl/data';
import type { AttributeValue, CandidateFlag, Money, Player, Settings } from '@fmrl/engine';

const NAMES = new Map([...ATTRIBUTES, ...STATS].map((a) => [a.id, a.name]));
export const attributeName = (id: string): string => NAMES.get(id) ?? id;

export const MODE_TEXT: Record<Settings['mode'], string> = {
  scouted: 'Attributes', combined: 'Attributes and stats', moneyball: 'Match stats',
};

/** Stat ids look like "ST:npxg90". Returns the stat id, or null for an attribute. */
export const statId = (id: string): string | null => id.split(':')[1] ?? null;

export const fit = (n: number): string => n.toFixed(1);
export const signed = (n: number): string => (n > 0 ? '+' : '') + n.toFixed(1);

export const attributeText = (v: AttributeValue | undefined): string =>
  !v?.known ? '?' : v.low === v.high ? String(v.low) : `${v.low}-${v.high}`;

export const withCurrency = (label: string, currency: string): string => (currency ? `${label} (${currency})` : label);
export const moneyText = (m: Money): string => m.raw || 'Unknown';
export const feeText = (p: Player): string => (p.freeAgent ? 'No fee' : moneyText(p.transferValue));
export const wageText = (p: Player): string => (p.freeAgent && !p.wage.max ? 'To negotiate' : moneyText(p.wage));
export const clubText = (p: Player): string => (p.freeAgent ? 'Free agent' : p.club ?? 'Club unknown');

export const dateText = (iso: string): string =>
  new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium', timeZone: 'UTC' });

/** Free agent and contract ending have their own text. */
export const FLAG_TEXT: Record<Exclude<CandidateFlag, 'freeAgent' | 'contractEnding'>, string> = {
  scoutFurther: 'Scout further', overBudget: 'Over budget', notForSale: 'Not for sale', unknownCost: 'Price unknown',
};

export type Level = 'good' | 'warn' | 'bad';
export const gapLevel = (value: number, target: number): Level =>
  (value >= target ? 'good' : value >= target - 5 ? 'warn' : 'bad');
export const LEVEL_FILL: Record<Level, string> = { good: 'bg-good', warn: 'bg-warn', bad: 'bg-bad' };
export const LEVEL_TEXT: Record<Level, string> = { good: 'text-good', warn: 'text-warn', bad: 'text-bad' };

/** In combined mode, true for a player without enough minutes for their stats to count. */
export const attributesOnly = (p: Player, mode: Settings['mode']): boolean =>
  mode === 'combined' && !Object.keys(p.attributes).some((id) => statId(id));
