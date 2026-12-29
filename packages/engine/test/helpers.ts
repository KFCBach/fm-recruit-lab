import type { AttributeDef, AttributeValue, Player, Role, Slot, TacticSlot } from '../src';
import { unknownMoney } from '../src';

export const exact = (n: number): AttributeValue => ({ low: n, high: n, known: true });
export const range = (low: number, high: number): AttributeValue => ({ low, high, known: true });

export const player = (uid: string, positions: Slot[], attributes: Record<string, AttributeValue> = {}, rest: Partial<Player> = {}): Player => ({
  uid, name: uid, age: 25, club: null, freeAgent: false, division: null, nationality: null, positions, positionsRaw: '',
  transferValue: unknownMoney(), wage: unknownMoney(), contractExpiry: null, averageRating: null, attributes, ...rest,
});

export const role = (id: string, phase: 'IP' | 'OOP', slots: Slot[], weights: Record<string, number>): Role =>
  ({ id, name: id, phase, slots, weights });

export const tacticSlot = (id: string, slot: Slot, ipRole: string, oopRole: string, ipWeight = 0.5): TacticSlot =>
  ({ id, ipSlot: slot, oopSlot: slot, ipRole, oopRole, ipWeight });

export const attr = (id: string, name: string, short: string, aliases: string[] = []): AttributeDef =>
  ({ id, name, short, aliases, group: 'Test' });

export function random(seed: number): () => number {
  let s = seed;
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}
