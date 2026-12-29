import type { Ambition, EngineConfig } from '../config';
import type { Player } from '../types';
import { isNatural, slotFit, type CompiledSlot } from './slotFit';
import { mean, percentile } from './stats';

export interface SlotBaseline {
  target: number;
  source: 'league' | 'squad';
  /** Players behind the number; also used for typical attribute values. */
  pool: Player[];
}

interface Scored { player: Player; fit: number }

/** Keeps each club's best N. Everyone is kept when the file does not name clubs. */
function likelyStarters(scored: readonly Scored[], perClub: number | null): Scored[] {
  if (perClub === null) return [...scored];
  const used = new Map<string, number>();
  return [...scored].sort((a, b) => b.fit - a.fit).filter(({ player }) => {
    if (player.club === null) return true;
    const count = used.get(player.club) ?? 0;
    used.set(player.club, count + 1);
    return count < perClub;
  });
}

function leaguePool(slot: CompiledSlot, league: readonly Player[], config: EngineConfig): Scored[] {
  const scored = league.filter((p) => !p.freeAgent && isNatural(p, slot)).flatMap((player) => {
    const fit = slotFit(player, slot, config);
    return fit.coverage >= config.baseline.minCoverage ? [{ player, fit: fit.mid }] : [];
  });
  return likelyStarters(scored, config.baseline.poolPerClub);
}

function squadBaseline(
  slot: CompiledSlot, squad: readonly Player[], ambition: Ambition, config: EngineConfig,
): SlotBaseline {
  const natural = squad.filter((p) => isNatural(p, slot));
  const pool = natural.length > 0 ? natural : [...squad];
  const average = mean(pool.map((p) => slotFit(p, slot, config).mid));
  const target = Number.isNaN(average) ? 0 : Math.min(100, average + config.baseline.fallbackMargin[ambition]);
  return { target, source: 'squad', pool };
}

/** The fit a starter needs at this slot for the chosen ambition. */
export function slotBaseline(
  slot: CompiledSlot, league: readonly Player[], squad: readonly Player[],
  ambition: Ambition, config: EngineConfig,
): SlotBaseline {
  const pool = leaguePool(slot, league, config);
  if (pool.length < Math.max(1, config.baseline.minPool)) return squadBaseline(slot, squad, ambition, config);
  return {
    target: percentile(pool.map((s) => s.fit), config.baseline.percentiles[ambition]),
    source: 'league',
    pool: pool.map((s) => s.player),
  };
}
