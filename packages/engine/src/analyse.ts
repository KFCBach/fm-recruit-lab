import type { Ambition, EngineConfig } from './config';
import { planSquad, type SlotDepth } from './optimise/bestXI';
import { poolAverage, slotBaseline, type PoolAverage } from './score/baseline';
import { rankCandidates, type Budget, type CandidateFilter, type SlotCandidates } from './score/candidates';
import { slotNeed, type SlotNeed } from './score/need';
import { idealProfile, type IdealProfile } from './score/profile';
import { compileTactic, type CompiledSlot } from './score/slotFit';
import { validateTactic } from './score/validateTactic';
import type { Player, Role, StylePreset, Tactic } from './types';

export interface AnalysisInput {
  squad: Player[];
  league: Player[];
  shortlist: Player[];
  tactic: Tactic;
  roles: Role[];
  styles: StylePreset[];
  ambition: Ambition;
  budget: Budget;
  /** In-game date (yyyy-mm-dd). Not in FM exports, so the user supplies it. */
  gameDate: string | null;
  config: EngineConfig;
  filter?: CandidateFilter;
}

export interface SlotReport {
  slot: CompiledSlot;
  depth: SlotDepth;
  need: SlotNeed;
  baselineSource: 'league' | 'squad';
  average: PoolAverage;
  profile: IdealProfile;
  candidates: SlotCandidates;
}

export interface Analysis {
  /** In tactic order. */
  slots: SlotReport[];
  /** Slot ids, greatest need first. */
  needRanking: string[];
  /** Average fit of the XI, 0-100. */
  xiAverage: number;
  warnings: string[];
}

const knownCount = (p: Player): number => Object.values(p.attributes).filter((a) => a.known).length;
const spread = (p: Player): number => Object.values(p.attributes).reduce((s, a) => s + a.high - a.low, 0);

const betterScouted = (a: Player, b: Player): Player =>
  knownCount(b) > knownCount(a) || (knownCount(b) === knownCount(a) && spread(b) < spread(a)) ? b : a;

/** Merges lists by Unique ID and keeps the better-scouted copy. */
export function mergePlayers(...lists: readonly (readonly Player[])[]): Player[] {
  const byId = new Map<string, Player>();
  for (const player of lists.flat()) {
    const existing = byId.get(player.uid);
    byId.set(player.uid, existing
      ? { ...betterScouted(existing, player), interest: existing.interest ?? player.interest } : player);
  }
  return [...byId.values()];
}

function collectWarnings(input: AnalysisInput, slots: readonly SlotReport[]): string[] {
  const out: string[] = [];
  if (input.squad.length < 11) out.push(`The squad has only ${input.squad.length} players, so some slots are empty.`);
  const fallback = slots.filter((s) => s.baselineSource === 'squad').map((s) => s.slot.id);
  if (fallback.length > 0) out.push(`Too few league players for ${fallback.join(', ')}: targets there use your own squad average.`);
  if (input.gameDate === null) out.push('No in-game date set, so contract risk is not counted.');
  const currencies = new Set([...input.squad, ...input.league, ...input.shortlist]
    .flatMap((p) => [p.transferValue.currency, p.wage.currency]).filter((c) => c !== null));
  if (currencies.size > 1) out.push(`Files mix currencies (${[...currencies].join(', ')}). Amounts are not converted.`);
  return out;
}

/** The whole pipeline: best XI, targets, needs, profiles and ranked candidates. */
export function analyse(input: AnalysisInput): Analysis {
  const problems = validateTactic(input.tactic, input.roles);
  if (problems.length > 0) throw new Error(`Invalid tactic:\n${problems.join('\n')}`);
  const { squad, league, config } = input;
  const compiled = compileTactic(input.tactic, input.roles, input.styles);
  const plan = planSquad(compiled, squad, config);
  const listed = new Set(input.shortlist.map((p) => p.uid));
  // A shortlisted player may be better scouted in the league file, so that copy is always merged in.
  const pool = mergePlayers(input.shortlist, input.filter?.includeLeague ? league : league.filter((p) => listed.has(p.uid)));
  const candidates = rankCandidates(pool, compiled, plan, squad, input.budget, config, input.filter, input.gameDate);
  const slots = compiled.map((slot, i): SlotReport => {
    const baseline = slotBaseline(slot, league, squad, input.ambition, config);
    const depth = plan.slots[i]!;
    return {
      slot, depth,
      need: slotNeed(depth, baseline.target, input.gameDate, config.need),
      baselineSource: baseline.source,
      average: poolAverage(slot, baseline.pool, config),
      profile: idealProfile(slot.combined, baseline.pool, baseline.target, config.profile.size),
      candidates: candidates[i]!,
    };
  });
  return {
    slots,
    needRanking: [...slots].sort((a, b) => b.need.total - a.need.total).map((s) => s.slot.id),
    xiAverage: compiled.length === 0 ? 0 : plan.strength / compiled.length,
    warnings: collectWarnings(input, slots),
  };
}
