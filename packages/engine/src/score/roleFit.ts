import { ATTRIBUTE_MAX, ATTRIBUTE_MIN, UNKNOWN_ATTRIBUTE } from '../parse/attributes';
import type { AttributeId, AttributeValue, Player } from '../types';

/** Pessimistic, expected and optimistic score. */
export interface FitRange { low: number; mid: number; high: number }

/** [attribute, share of the total weight]. Shares add up to 1. */
export type WeightShares = readonly (readonly [AttributeId, number])[];

export function toShares(weights: Record<AttributeId, number>): WeightShares {
  const used = Object.entries(weights).filter(([, w]) => w > 0);
  const total = used.reduce((sum, [, w]) => sum + w, 0);
  return used.map(([id, w]) => [id, w / total] as const);
}

/** 1-20 -> 0-100. */
export const normalise = (value: number): number =>
  ((value - ATTRIBUTE_MIN) / (ATTRIBUTE_MAX - ATTRIBUTE_MIN)) * 100;

export const attributeOf = (player: Player, id: AttributeId): AttributeValue =>
  player.attributes[id] ?? UNKNOWN_ATTRIBUTE;

export const midpoint = (v: AttributeValue): number => (v.low + v.high) / 2;

/** In combined mode a player may have no match stats ("0:npxg90"). Their attributes then carry the full weight. */
const counts = (player: Player, id: AttributeId): boolean => id in player.attributes || !id.includes(':');

/** Weighted mean of normalised attributes. */
export function roleFit(player: Player, shares: WeightShares): FitRange {
  let low = 0;
  let high = 0;
  let used = 0;
  for (const [id, share] of shares) {
    if (!counts(player, id)) continue;
    const value = attributeOf(player, id);
    used += share;
    low += share * normalise(value.low);
    high += share * normalise(value.high);
  }
  if (shares.length === 0) return { low: 0, mid: 0, high: 0 };
  if (used === 0) return { low: 0, mid: 50, high: 100 };
  return { low: low / used, mid: (low + high) / 2 / used, high: high / used };
}

/** Share of the weight that has been scouted at all, 0-1. */
export function coverage(player: Player, shares: WeightShares): number {
  let known = 0;
  let used = 0;
  for (const [id, share] of shares) {
    if (!counts(player, id)) continue;
    used += share;
    if (attributeOf(player, id).known) known += share;
  }
  return used === 0 ? 0 : known / used;
}
