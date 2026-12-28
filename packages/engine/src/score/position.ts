import type { EngineConfig } from '../config';
import type { Player, Slot } from '../types';

function pairPenalty(from: Slot, to: Slot, config: EngineConfig['position']): number {
  if (from === to) return config.natural;
  if (from === 'GK' || to === 'GK') return config.goalkeeper;
  return config.relatedSlots[to].includes(from) ? config.related : config.unrelated;
}

/** Fit points lost for playing `slot`: the best of the player's positions counts. */
export function positionPenalty(player: Player, slot: Slot, config: EngineConfig['position']): number {
  if (player.positions.length === 0) return slot === 'GK' ? config.goalkeeper : config.unrelated;
  return Math.min(...player.positions.map((p) => pairPenalty(p, slot, config)));
}
