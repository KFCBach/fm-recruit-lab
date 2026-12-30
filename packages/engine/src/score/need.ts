import type { EngineConfig } from '../config';
import type { SlotDepth } from '../optimise/bestXI';
import { monthsBetween } from '../parse/dates';
import type { Player } from '../types';

export interface SlotNeed {
  slotId: string;
  target: number;
  starterGap: number;
  backupGap: number;
  ageRisk: number;
  contractRisk: number;
  total: number;
}

export function ageRisk(player: Player, config: EngineConfig['need']): number {
  if (player.age === null || player.age < config.ageThreshold) return 0;
  return config.agePoints + (player.age - config.ageThreshold) * config.agePointsPerExtraYear;
}

/** False without the in-game date or an expiry date. */
export const contractEnding = (player: Player, gameDate: string | null, config: EngineConfig['need']): boolean =>
  gameDate !== null && player.contractExpiry !== null
    && monthsBetween(gameDate, player.contractExpiry) <= config.contractMonths;

export function contractRisk(player: Player, gameDate: string | null, config: EngineConfig['need']): number {
  return contractEnding(player, gameDate, config) ? config.contractPoints : 0;
}

/** need = starter gap + backupWeight * backup gap + age risk + contract risk. */
export function slotNeed(
  depth: SlotDepth, target: number, gameDate: string | null, config: EngineConfig['need'],
): SlotNeed {
  const gap = (fit: number | undefined): number => Math.max(0, target - (fit ?? 0));
  const starter = depth.starter?.player;
  const parts = {
    starterGap: gap(depth.starter?.fit.mid),
    backupGap: config.backupWeight * gap(depth.backups[0]?.fit.mid),
    ageRisk: starter ? ageRisk(starter, config) : 0,
    contractRisk: starter ? contractRisk(starter, gameDate, config) : 0,
  };
  return {
    slotId: depth.slotId, target, ...parts,
    total: parts.starterGap + parts.backupGap + parts.ageRisk + parts.contractRisk,
  };
}
