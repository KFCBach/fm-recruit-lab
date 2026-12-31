import type { EngineConfig } from '../config';
import { isSuited, slotFit, type CompiledSlot, type SlotFit } from '../score/slotFit';
import type { Player } from '../types';
import { maxValueAssignment } from './hungarian';

export interface RatedPlayer { player: Player; fit: SlotFit }

export interface SlotDepth {
  slotId: string;
  starter: RatedPlayer | null;
  /** Best non-starters, best first. One player may cover several slots. */
  backups: RatedPlayer[];
  /** Best others who play here or in a related position, including starters from other slots. */
  options: RatedPlayer[];
  /** The next best after `options`: weaker, or out of position. */
  fringe: RatedPlayer[];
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
  slots: readonly CompiledSlot[], squad: readonly Player[], config: EngineConfig, depth = 3, fringe = 5,
): SquadPlan {
  const fits = fitMatrix(slots, squad, config);
  const values = fits.map((row) => row.map((f) => f.mid));
  const best = maxValueAssignment(values);
  // A fit of 0 means nobody can play there, such as an outfielder in goal.
  const chosen = best.columns.map((p, s) => (p !== null && values[s]![p]! > 0 ? p : null));
  const starters = new Set(chosen);
  const rated = (slot: number, player: number): RatedPlayer =>
    ({ player: squad[player]!, fit: fits[slot]![player]! });
  return {
    strength: best.total,
    strengthWithout: values.map((_, skip) => maxValueAssignment(values.filter((__, i) => i !== skip)).total),
    slots: slots.map((slot, s) => {
      const starter = chosen[s] ?? null;
      const others = squad.map((_, p) => p).filter((p) => p !== starter && fits[s]![p]!.mid > 0)
        .sort((a, b) => fits[s]![b]!.mid - fits[s]![a]!.mid);
      const suited = others.filter((p) => isSuited(fits[s]![p]!, config.position));
      const options = suited.slice(0, depth);
      return {
        slotId: slot.id,
        starter: starter === null ? null : rated(s, starter),
        backups: others.filter((p) => !starters.has(p)).slice(0, depth).map((p) => rated(s, p)),
        options: options.map((p) => rated(s, p)),
        fringe: others.filter((p) => !options.includes(p)).slice(0, fringe).map((p) => rated(s, p)),
      };
    }),
  };
}
