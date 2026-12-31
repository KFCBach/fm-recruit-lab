import { analyse, type Analysis, type AnalysisInput } from './analyse';
import type { EngineConfig } from './config';
import { ATTRIBUTE_MAX, ATTRIBUTE_MIN, UNKNOWN_ATTRIBUTE } from './parse/attributes';
import { normalise } from './score/roleFit';
import { percentile } from './score/stats';
import type { AttributeValue, Phase, Player, Role, Slot, StatDef } from './types';

/** Which stats matter at a group of positions. */
export interface StatPosition {
  id: string;
  name: string;
  slots: Slot[];
  weights: Record<string, number>;
}

type Settings = EngineConfig['moneyball'];
export interface Pool { median: number; sorted: number[] }

export const statOf = (p: Player, id: string): number | undefined => p.stats?.[id];
export const minutesOf = (p: Player): number => statOf(p, 'minutes') ?? 0;
export const doubt = (p: Player, s: Settings): number => s.priorMinutes / (minutesOf(p) + s.priorMinutes);

/** Few minutes pull a stat towards the position's median. */
export const steady = (p: Player, value: number, median: number, s: Settings): number =>
  value + (median - value) * doubt(p, s);

/** Share of the pool below the value, counting ties as half. */
export function rank(sorted: readonly number[], value: number): number {
  const first = (test: (n: number) => boolean): number => {
    let [low, high] = [0, sorted.length];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (test(sorted[middle]!)) high = middle;
      else low = middle + 1;
    }
    return low;
  };
  return (first((n) => n >= value) + first((n) => n > value)) / 2 / sorted.length;
}

export function buildPool(players: readonly Player[], id: string, s: Settings): Pool | null {
  const having = players.filter((p) => statOf(p, id) !== undefined);
  if (having.length === 0) return null;
  const median = percentile(having.map((p) => statOf(p, id)!), 50);
  return { median, sorted: having.map((p) => steady(p, statOf(p, id)!, median, s)).sort((a, b) => a - b) };
}

/** Percentile on the 1-20 scale. The range narrows as the player gets more minutes. */
function toAttribute(p: Player, id: string, pool: Pool, s: Settings): AttributeValue {
  const value = statOf(p, id);
  if (value === undefined) return UNKNOWN_ATTRIBUTE;
  const share = rank(pool.sorted, steady(p, value, pool.median, s));
  const spread = (s.maxDoubt / 100) * doubt(p, s);
  const scaled = (n: number): number => ATTRIBUTE_MIN + (ATTRIBUTE_MAX - ATTRIBUTE_MIN) * Math.min(1, Math.max(0, n));
  return { low: scaled(share - spread), high: scaled(share + spread), known: true };
}

const key = (position: StatPosition, stat: string): string => `${position.id}:${stat}`;
const roleId = (phase: Phase, position: StatPosition): string => `${phase}-stats-${position.id}`;

/**
 * Rates players on match stats alone. Each stat becomes a 1-20 percentile within its position and replaces the
 * attributes, so the rest of the engine runs unchanged.
 */
export function analyseMoneyball(input: AnalysisInput, stats: readonly StatDef[], positions: readonly StatPosition[]): Analysis {
  const s = input.config.moneyball;
  const rated = (p: Player): boolean => minutesOf(p) >= s.minMinutes;
  const squad = input.squad.filter(rated);
  if (squad.length === 0) {
    throw new Error('Moneyball needs match stats. Add Minutes and the stat columns to your FM27 view, export again, then import the new file.');
  }
  const unratedOwn = new Set(input.squad.filter((p) => !rated(p)).map((p) => p.uid));
  // FM27 shows interest only on shortlists, and a shortlist copy without minutes is replaced by the league copy.
  const interest = new Map(input.shortlist.map((p) => [p.uid, p.interest]));
  const league = input.league.filter((p) => rated(p) && !unratedOwn.has(p.uid))
    .map((p) => ({ ...p, interest: p.interest ?? interest.get(p.uid) }));
  const leagueCopy = new Map(league.map((p) => [p.uid, p]));
  const shortlist = input.shortlist.map((p) => (rated(p) ? p : leagueCopy.get(p.uid) ?? p))
    .filter((p) => rated(p) && !unratedOwn.has(p.uid));

  const positionOf = (slot: Slot): StatPosition => positions.find((p) => p.slots.includes(slot))!;
  const used = new Set(input.tactic.slots.flatMap((t) => [positionOf(t.ipSlot), positionOf(t.oopSlot)]));
  const pools = new Map<string, Pool>();
  const roles: Role[] = [];
  for (const position of used) {
    const playsHere = (p: Player): boolean => p.positions.some((slot) => position.slots.includes(slot));
    const fromLeague = league.filter((p) => !p.freeAgent && playsHere(p));
    const reference = fromLeague.length >= input.config.baseline.minPool ? fromLeague : [...squad, ...league, ...shortlist].filter(playsHere);
    const weights: Record<string, number> = {};
    for (const [id, weight] of Object.entries(position.weights)) {
      const pool = squad.some((p) => statOf(p, id) !== undefined) ? buildPool(reference, id, s) : null;
      if (!pool) continue;
      pools.set(key(position, id), pool);
      weights[key(position, id)] = weight;
    }
    if (Object.keys(weights).length === 0) {
      const names = stats.filter((d) => position.weights[d.id]).map((d) => d.headers[0]);
      throw new Error(`Moneyball has no stats for the position "${position.name}". Add some of these columns to your squad export: ${names.join(', ')}.`);
    }
    for (const phase of ['IP', 'OOP'] as const) {
      roles.push({ id: roleId(phase, position), name: `${position.name} stats`, phase, slots: position.slots, weights });
    }
  }

  const convert = (p: Player): Player => ({
    ...p, attributes: Object.fromEntries([...pools].map(([id, pool]) => [id, toAttribute(p, id.split(':')[1]!, pool, s)])),
  });
  const result = analyse({
    ...input, squad: squad.map(convert), league: league.map(convert), shortlist: shortlist.map(convert), roles,
    tactic: {
      ...input.tactic,
      slots: input.tactic.slots.map((t) => ({
        ...t, ipRole: roleId('IP', positionOf(t.ipSlot)), oopRole: roleId('OOP', positionOf(t.oopSlot)),
      })),
    },
  });
  const left = (all: readonly Player[], kept: readonly Player[], who: string): string[] => (all.length === kept.length ? []
    : [`${all.length - kept.length} ${who} left out: under ${s.minMinutes} minutes, so there is not enough data to rate them.`]);
  return {
    ...result,
    // Targets go back from percentiles to real stat values, ready for Player Search.
    slots: result.slots.map((r) => ({
      ...r,
      profile: {
        ...r.profile,
        lines: r.profile.lines.map((l) => ({
          ...l, attribute: l.attribute.split(':')[1]!,
          min: Number(percentile(pools.get(l.attribute)!.sorted, normalise(l.min)).toFixed(2)),
        })),
      },
    })),
    warnings: [
      ...left(input.squad, squad, 'squad player(s)'),
      ...left([...input.league, ...input.shortlist], [...league, ...shortlist], 'league or shortlist player(s)'),
      ...result.warnings,
    ],
  };
}
