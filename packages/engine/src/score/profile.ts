import { ATTRIBUTE_MAX, ATTRIBUTE_MIN } from '../parse/attributes';
import type { AttributeId, Player, Slot } from '../types';
import { attributeOf, midpoint, normalise, type WeightShares } from './roleFit';
import { percentile } from './stats';

export interface ProfileLine { attribute: AttributeId; min: number; share: number }

export interface IdealProfile {
  lines: ProfileLine[];
  /** False when even 20s in these attributes would miss the target. */
  reachable: boolean;
}

const NEUTRAL = (ATTRIBUTE_MIN + ATTRIBUTE_MAX) / 2;
const clampAttribute = (n: number): number => Math.min(ATTRIBUTE_MAX, Math.max(ATTRIBUTE_MIN, n));

function typicalValue(pool: readonly Player[], id: AttributeId): number {
  const known = pool.map((p) => attributeOf(p, id)).filter((v) => v.known).map(midpoint);
  return known.length === 0 ? NEUTRAL : percentile(known, 50);
}

interface Term { id: AttributeId; share: number; typical: number }

const fitOf = (terms: readonly Term[], value: (t: Term) => number): number =>
  terms.reduce((sum, t) => sum + t.share * normalise(value(t)), 0);

/** The equal shift from typical values at which the profile reaches the target. */
function solveShift(top: readonly Term[], needed: number): number {
  let low = -(ATTRIBUTE_MAX - ATTRIBUTE_MIN);
  let high = ATTRIBUTE_MAX - ATTRIBUTE_MIN;
  for (let i = 0; i < 40; i += 1) {
    const middle = (low + high) / 2;
    if (fitOf(top, (t) => clampAttribute(t.typical + middle)) < needed) low = middle;
    else high = middle;
  }
  return high;
}

/** Rounds down, then raises the values with the largest remainders until the target is met again. */
function roundToTarget(top: readonly Term[], exact: Map<AttributeId, number>, needed: number): Map<AttributeId, number> {
  const rounded = new Map(top.map((t) => [t.id, Math.floor(exact.get(t.id)! + 1e-6)]));
  const byRemainder = [...top].sort((a, b) =>
    (exact.get(b.id)! - rounded.get(b.id)!) - (exact.get(a.id)! - rounded.get(a.id)!));
  for (const t of byRemainder) {
    if (fitOf(top, (x) => rounded.get(x.id)!) >= needed - 1e-6) break;
    rounded.set(t.id, Math.min(ATTRIBUTE_MAX, rounded.get(t.id)! + 1));
  }
  return rounded;
}

/**
 * Minimum values for the most important attributes that reach `target`, with every other
 * attribute at the pool's median and the player in a natural position.
 */
export function idealProfile(
  shares: WeightShares, pool: readonly Player[], target: number, size: number,
): IdealProfile {
  const terms = shares.map(([id, share]) => ({ id, share, typical: typicalValue(pool, id) }));
  const top = [...terms].sort((a, b) => b.share - a.share).slice(0, size);
  const rest = terms.filter((t) => !top.includes(t));
  const needed = target - fitOf(rest, (t) => t.typical);
  const shift = solveShift(top, needed);
  const exact = new Map(top.map((t) => [t.id, clampAttribute(t.typical + shift)]));
  const minimums = roundToTarget(top, exact, needed);
  return {
    lines: top.map((t) => ({ attribute: t.id, min: minimums.get(t.id)!, share: t.share })),
    reachable: fitOf(top, () => ATTRIBUTE_MAX) >= needed - 1e-6,
  };
}

/** Text to copy next to FM's Player Search filters. */
export function profileText(profile: IdealProfile, slot: Slot, attributes: readonly { id: string; name: string }[]): string {
  const name = (id: AttributeId): string => attributes.find((a) => a.id === id)?.name ?? id;
  return [`Position: ${slot}`, ...profile.lines.map((l) => `${name(l.attribute)}: at least ${l.min}`)].join('\n');
}
