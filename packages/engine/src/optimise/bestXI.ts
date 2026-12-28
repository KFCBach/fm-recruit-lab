import type { EngineConfig } from '../config';
import { slotFit, type CompiledSlot, type SlotFit } from '../score/slotFit';
import type { Player } from '../types';
import { maxValueAssignment } from './hungarian';

export interface RatedPlayer { player: Player; fit: SlotFit }

export interface SlotDepth {
  slotId: string;
  starter: RatedPlayer | null;
  /** Best non-starters, best first. One player may cover several slots. */
  backups: RatedPlayer[];
}

export interface SquadPlan {
  slots: SlotDepth[];
  /** Sum of the eleven starters' fits. */
  strength: number;
  /** Per slot, the best total from the other ten slots with this one left empty. */
  strengthWithout: number[];
}

/** fits[slot][player] */
export const fitMatrix = (
  slots: readonly CompiledSlot[], players: readonly Player[], config: EngineConfig,
): SlotFit[][] => slots.map((slot) => players.map((p) => slotFit(p, slot, config)));

export function planSquad(
  slots: readonly CompiledSlot[], squad: readonly Player[], config: EngineConfig, depth = 3,
): SquadPlan {
  const fits = fitMatrix(slots, squad, config);
  const values = fits.map((row) => row.map((f) => f.mid));
  const best = maxValueAssignment(values);
  const starters = new Set(best.columns);
  const rated = (slot: number, player: number): RatedPlayer =>
    ({ player: squad[player]!, fit: fits[slot]![player]! });
  return {
    strength: best.total,
    strengthWithout: values.map((_, skip) => maxValueAssignment(values.filter((__, i) => i !== skip)).total),
    slots: slots.map((slot, s) => {
      const starter = best.columns[s] ?? null;
      return {
        slotId: slot.id,
        starter: starter === null ? null : rated(s, starter),
        backups: squad.map((_, p) => p)
          .filter((p) => !starters.has(p) && fits[s]![p]!.mid > 0)
          .sort((a, b) => fits[s]![b]!.mid - fits[s]![a]!.mid)
          .slice(0, depth)
          .map((p) => rated(s, p)),
      };
    }),
  };
}
