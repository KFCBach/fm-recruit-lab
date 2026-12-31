import type { EngineConfig } from '../config';
import type { AttributeId, Player, Role, Slot, StylePreset, Tactic, TacticSlot } from '../types';
import { positionPenalty } from './position';
import { coverage, roleFit, toShares, type FitRange, type WeightShares } from './roleFit';

/** A tactic slot with roles looked up and weights normalised once, ready to score many players. */
export interface CompiledSlot {
  id: string;
  ipSlot: Slot;
  oopSlot: Slot;
  ipRole: Role;
  oopRole: Role;
  ipWeight: number;
  ip: WeightShares;
  oop: WeightShares;
  /** ipWeight * ip + (1 - ipWeight) * oop, heaviest first. */
  combined: WeightShares;
}

export interface SlotFit extends FitRange {
  ip: number;
  oop: number;
  penalty: number;
  coverage: number;
}

const clamp = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n));

function tilt(role: Role, style: StylePreset | null): WeightShares {
  if (!style) return toShares(role.weights);
  return toShares(Object.fromEntries(
    Object.entries(role.weights).map(([id, w]) => [id, w * (style.attributeMultipliers[id] ?? 1)]),
  ));
}

function combine(ip: WeightShares, oop: WeightShares, ipWeight: number): WeightShares {
  const total = new Map<AttributeId, number>();
  for (const [id, s] of ip) total.set(id, s * ipWeight);
  for (const [id, s] of oop) total.set(id, (total.get(id) ?? 0) + s * (1 - ipWeight));
  return [...total].filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]);
}

function compileSlot(slot: TacticSlot, roles: Map<string, Role>, style: StylePreset | null): CompiledSlot {
  const ipRole = roles.get(slot.ipRole);
  const oopRole = roles.get(slot.oopRole);
  if (!ipRole || !oopRole) throw new Error(`Slot ${slot.id}: unknown role "${ipRole ? slot.oopRole : slot.ipRole}"`);
  const ipWeight = clamp(slot.ipWeight + (style?.ipWeightShift ?? 0), 0, 1);
  const ip = tilt(ipRole, style);
  const oop = tilt(oopRole, style);
  return {
    id: slot.id, ipSlot: slot.ipSlot, oopSlot: slot.oopSlot, ipRole, oopRole, ipWeight,
    ip, oop, combined: combine(ip, oop, ipWeight),
  };
}

export function compileTactic(
  tactic: Tactic, roles: readonly Role[], styles: readonly StylePreset[] = [],
): CompiledSlot[] {
  const byId = new Map(roles.map((r) => [r.id, r]));
  const style = styles.find((s) => s.id === tactic.styleId) ?? null;
  return tactic.slots.map((slot) => compileSlot(slot, byId, style));
}

/** slotFit = ipWeight * IP + (1 - ipWeight) * OOP - position penalty, floored at 0. */
export function slotFit(player: Player, slot: CompiledSlot, config: EngineConfig): SlotFit {
  const w = slot.ipWeight;
  const ip = roleFit(player, slot.ip);
  const oop = roleFit(player, slot.oop);
  const penalty = w * positionPenalty(player, slot.ipSlot, config.position)
    + (1 - w) * positionPenalty(player, slot.oopSlot, config.position);
  const mix = (key: keyof FitRange): number => Math.max(0, w * ip[key] + (1 - w) * oop[key] - penalty);
  return {
    low: mix('low'), mid: mix('mid'), high: mix('high'),
    ip: ip.mid, oop: oop.mid, penalty, coverage: coverage(player, slot.combined),
  };
}

/** Plays here or in a related position, weighing both phases. The margin absorbs rounding: 0.35 * 6 + 0.65 * 6 can exceed 6. */
export const isSuited = (fit: SlotFit, { natural, related }: EngineConfig['position']): boolean =>
  fit.penalty <= Math.max(natural, related) + 1e-9;

export const isNatural = (player: Player, slot: CompiledSlot): boolean =>
  player.positions.includes(slot.ipSlot) || player.positions.includes(slot.oopSlot);
