import type { EngineConfig } from '../config';
import type { SquadPlan } from '../optimise/bestXI';
import { moneyMid, weeklyWage } from '../parse/money';
import type { Player } from '../types';
import { contractEnding } from './need';
import { positionPenalty } from './position';
import { slotFit, type CompiledSlot, type SlotFit } from './slotFit';

export interface Budget {
  /** null = no limit set, so cost is not penalised. */
  transfer: number | null;
  weeklyWage: number | null;
}

/** Applied before the top N is taken. null = no limit. Unknown ages and prices are kept. */
export interface CandidateFilter {
  maxAge: number | null;
  maxFee: number | null;
  maxWeeklyWage: number | null;
  /** Largest allowed gap between optimistic and pessimistic fit. */
  maxFitRange: number | null;
  /** With both of these on, a player needs to match only one. */
  freeAgentsOnly: boolean;
  contractEndingOnly: boolean;
  /** Unknown interest does not count as interested. */
  interestedOnly: boolean;
  /** With `interestedOnly`, a player needs to match only one. */
  doubtfulOnly: boolean;
}

export const NO_FILTER: CandidateFilter = {
  maxAge: null, maxFee: null, maxWeeklyWage: null, maxFitRange: null, freeAgentsOnly: false, contractEndingOnly: false,
  interestedOnly: false, doubtfulOnly: false,
};

export type CandidateFlag = 'scoutFurther' | 'freeAgent' | 'contractEnding' | 'overBudget' | 'notForSale' | 'unknownCost';

export interface Candidate {
  player: Player;
  slotId: string;
  fit: SlotFit;
  /** Change in XI strength with this player starting here and the rest re-optimised. */
  deltaXI: number;
  /** Fit gained over the current first backup. */
  depthGain: number;
  uncertaintyPenalty: number;
  costPenalty: number;
  score: number;
  flags: CandidateFlag[];
}

export interface SlotCandidates {
  slotId: string;
  /** Would improve the XI. */
  starters: Candidate[];
  /** Would not start, but beats the current backup. */
  depth: Candidate[];
}

export interface Cost { penalty: number; flags: CandidateFlag[] }

function budgetPenalty(amount: number, budget: number, weight: number, over: number): number {
  if (budget <= 0) return amount > 0 ? Infinity : 0;
  const ratio = amount / budget;
  return weight * Math.min(1, ratio) + over * Math.max(0, ratio - 1);
}

/**
 * Midpoint transfer value and weekly wage against the budget.
 * Free agents cost no fee, and a missing wage is normal for them, so it is not penalised.
 */
export function costPenalty(player: Player, budget: Budget, config: EngineConfig['candidates']): Cost {
  const value = player.freeAgent ? 0 : moneyMid(player.transferValue);
  const wage = weeklyWage(player.wage);
  const flags: CandidateFlag[] = [];
  let penalty = 0;
  const charge = (amount: number | null, limit: number | null, weight: number): void => {
    if (limit === null || amount === null) return;
    penalty += budgetPenalty(amount, limit, weight, config.overBudgetWeight);
    if (amount > limit && !flags.includes('overBudget')) flags.push('overBudget');
  };
  charge(value, budget.transfer, config.valueWeight);
  charge(wage, budget.weeklyWage, config.wageWeight);
  if (player.freeAgent) {
    flags.push('freeAgent');
  } else if (player.transferValue.kind === 'notForSale') {
    penalty += config.notForSalePenalty;
    flags.push('notForSale');
  } else if ((budget.transfer !== null && value === null) || (budget.weeklyWage !== null && wage === null)) {
    penalty += config.unknownCostPenalty;
    flags.push('unknownCost');
  }
  return { penalty: Math.min(config.maxCostPenalty, penalty), flags };
}

export function rateCandidate(
  player: Player, slot: CompiledSlot, index: number, plan: SquadPlan, cost: Cost, config: EngineConfig,
): Candidate {
  const c = config.candidates;
  const fit = slotFit(player, slot, config);
  const deltaXI = fit.mid + plan.strengthWithout[index]! - plan.strength;
  const depthGain = fit.mid - (plan.slots[index]?.backups[0]?.fit.mid ?? 0);
  const width = fit.high - fit.low;
  const uncertaintyPenalty = c.uncertaintyWeight * width;
  const gain = deltaXI > 0 ? deltaXI : c.depthWeight * depthGain;
  const uncertain = width > c.scoutWidth || fit.coverage < c.scoutCoverage;
  return {
    player, slotId: slot.id, fit, deltaXI, depthGain, uncertaintyPenalty, costPenalty: cost.penalty,
    score: gain - uncertaintyPenalty - cost.penalty,
    flags: uncertain ? ['scoutFurther', ...cost.flags] : cost.flags,
  };
}

const playable = (player: Player, slot: CompiledSlot, config: EngineConfig['position']): boolean =>
  Math.max(positionPenalty(player, slot.ipSlot, config), positionPenalty(player, slot.oopSlot, config))
    <= Math.max(config.natural, config.related);

const within = (value: number | null, limit: number | null): boolean =>
  value === null || limit === null || value <= limit;

/** "Interested", "Slightly Interested" and "Very Interested", but not "Extremely Uninterested". */
const isInterested = (player: Player): boolean => /\binterested$/i.test(player.interest ?? '');

/** "Doubtful", "Extremely Doubtful" and "Dubious". */
const isDoubtful = (player: Player): boolean => /\b(doubtful|dubious)$/i.test(player.interest ?? '');

export function passesFilter(player: Player, filter: CandidateFilter, ending: boolean): boolean {
  const { freeAgentsOnly, contractEndingOnly, interestedOnly, doubtfulOnly } = filter;
  return ((!freeAgentsOnly && !contractEndingOnly) || (freeAgentsOnly && player.freeAgent) || (contractEndingOnly && ending))
    && ((!interestedOnly && !doubtfulOnly) || (interestedOnly && isInterested(player)) || (doubtfulOnly && isDoubtful(player)))
    && within(player.age, filter.maxAge)
    && within(player.freeAgent ? 0 : moneyMid(player.transferValue), filter.maxFee)
    && within(weeklyWage(player.wage), filter.maxWeeklyWage);
}

const top = (list: Candidate[], n: number): Candidate[] => list.sort((a, b) => b.score - a.score).slice(0, n);

/** Top N per slot among candidates who can play there. Squad members are ignored. */
export function rankCandidates(
  candidates: readonly Player[], slots: readonly CompiledSlot[], plan: SquadPlan,
  squad: readonly Player[], budget: Budget, config: EngineConfig, filter: CandidateFilter = NO_FILTER,
  gameDate: string | null = null,
): SlotCandidates[] {
  const own = new Set(squad.map((p) => p.uid));
  const pool = candidates.filter((p) => !own.has(p.uid) && passesFilter(p, filter, contractEnding(p, gameDate, config.need)))
    .map((player) => {
      const cost = costPenalty(player, budget, config.candidates);
      if (contractEnding(player, gameDate, config.need)) cost.flags.push('contractEnding');
      return { player, cost };
    });
  return slots.map((slot, index) => {
    const rated = pool.filter(({ player }) => playable(player, slot, config.position))
      .map(({ player, cost }) => rateCandidate(player, slot, index, plan, cost, config))
      .filter((r) => within(r.fit.high - r.fit.low, filter.maxFitRange));
    return {
      slotId: slot.id,
      starters: top(rated.filter((r) => r.deltaXI > 0), config.candidates.topN),
      depth: top(rated.filter((r) => r.deltaXI <= 0 && r.depthGain > 0), config.candidates.topN),
    };
  });
}
