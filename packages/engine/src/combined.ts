import { analyse, type Analysis, type AnalysisInput } from './analyse';
import { buildPool, minutesOf, rank, statOf, steady, doubt, type Pool, type StatPosition } from './moneyball';
import { ATTRIBUTE_MAX, ATTRIBUTE_MIN } from './parse/attributes';
import { coverage, normalise, roleFit, toShares, type WeightShares } from './score/roleFit';
import { compileTactic } from './score/slotFit';
import { quantile } from './score/stats';
import type { AttributeValue, Phase, Player, Role, Slot } from './types';

interface SlotStats { pools: Map<string, Pool>; /** Attribute fits of the players the stats are compared with, sorted. */ fits: number[] }

/**
 * Rates players on attributes and match stats together. A player under `minMinutes` is rated on attributes alone.
 *
 * Stats spread far wider than attribute fits, so mixing raw percentiles would let the stats decide nearly everything.
 * Instead, a stat better than 80% of the pool is worth the attribute fit that is better than 80% of the pool.
 */
export function analyseCombined(input: AnalysisInput, positions: readonly StatPosition[]): Analysis {
  const { moneyball: s, baseline } = input.config;
  const rated = (p: Player): boolean => minutesOf(p) >= s.minMinutes;
  // The same player may have minutes in one file only.
  const borrowStats = (list: readonly Player[], other: readonly Player[]): Player[] => {
    const copies = new Map(other.filter(rated).map((p) => [p.uid, p]));
    return list.map((p) => (rated(p) ? p : { ...p, stats: copies.get(p.uid)?.stats ?? p.stats }));
  };
  const league = borrowStats(input.league, input.shortlist);
  const shortlist = borrowStats(input.shortlist, input.league);
  const everyone = [...input.squad, ...league, ...shortlist];
  const positionOf = (slot: Slot): StatPosition => positions.find((p) => p.slots.includes(slot))!;
  const compiled = compileTactic(input.tactic, input.roles, input.styles);

  const slotStats = compiled.map((slot): SlotStats => {
    const groups = [positionOf(slot.ipSlot), positionOf(slot.oopSlot)];
    const playsHere = everyone.filter((p) => p.positions.some((at) => groups.some((g) => g.slots.includes(at))));
    const inLeague = new Set(league);
    const prefer = (test: (p: Player) => boolean): Player[] => {
      const all = playsHere.filter(test);
      const own = all.filter((p) => inLeague.has(p) && !p.freeAgent);
      return own.length >= baseline.minPool ? own : all;
    };
    const known = (p: Player): boolean => coverage(p, slot.combined) >= baseline.minCoverage;
    const fits = prefer((p) => known(p) && rated(p)).map((p) => roleFit(p, slot.combined).mid).sort((a, b) => a - b);
    const reference = prefer(rated);
    const ids = fits.length === 0 ? [] : [...new Set(groups.flatMap((g) => Object.keys(g.weights)))]
      .filter((id) => input.squad.some((p) => rated(p) && statOf(p, id) !== undefined));
    return { fits, pools: new Map(ids.flatMap((id) => { const pool = buildPool(reference, id, s); return pool ? [[id, pool] as const] : []; })) };
  });

  const blend = (role: Role, attributes: WeightShares, phase: Phase, i: number, at: Slot): Role => {
    const used = toShares(Object.fromEntries(Object.entries(positionOf(at).weights).filter(([id]) => slotStats[i]!.pools.has(id))));
    const share = used.length === 0 ? 0 : s.statWeight;
    return {
      ...role, id: `${phase}-${i}`,
      weights: Object.fromEntries([
        ...attributes.map(([id, w]) => [id, w * (1 - share)] as const), ...used.map(([id, w]) => [`${i}:${id}`, w * share] as const),
      ]),
    };
  };
  const toAttribute = (p: Player, value: number, pool: Pool, fits: readonly number[]): AttributeValue => {
    const share = rank(pool.sorted, steady(p, value, pool.median, s));
    const spread = (s.maxDoubt / 100) * doubt(p, s);
    const scaled = (n: number): number => ATTRIBUTE_MIN + (ATTRIBUTE_MAX - ATTRIBUTE_MIN) * quantile(fits, n * 100) / 100;
    return { low: scaled(share - spread), high: scaled(share + spread), known: true };
  };
  const convert = (p: Player): Player => (!rated(p) ? p : {
    ...p,
    attributes: {
      ...p.attributes,
      ...Object.fromEntries(slotStats.flatMap(({ pools, fits }, i) => [...pools].flatMap(([id, pool]) => {
        const value = statOf(p, id);
        return value === undefined ? [] : [[`${i}:${id}`, toAttribute(p, value, pool, fits)] as const];
      }))),
    },
  });

  const result = analyse({
    ...input, squad: input.squad.map(convert), league: league.map(convert), shortlist: shortlist.map(convert),
    roles: compiled.flatMap((c, i) => [blend(c.ipRole, c.ip, 'IP', i, c.ipSlot), blend(c.oopRole, c.oop, 'OOP', i, c.oopSlot)]),
    // The style's attribute weights are already in the blended roles.
    styles: input.styles.map((style) => ({ ...style, attributeMultipliers: {} })),
    tactic: { ...input.tactic, slots: input.tactic.slots.map((t, i) => ({ ...t, ipRole: `IP-${i}`, oopRole: `OOP-${i}` })) },
  });
  const without = input.squad.filter((p) => !rated(p)).length;
  return {
    ...result,
    slots: result.slots.map((r, i) => ({
      ...r,
      profile: {
        ...r.profile,
        lines: r.profile.lines.map((l) => {
          const stat = l.attribute.split(':')[1];
          if (!stat) return l;
          const { pools, fits } = slotStats[i]!;
          return { ...l, attribute: stat, min: Number(quantile(pools.get(stat)!.sorted, rank(fits, normalise(l.min)) * 100).toFixed(2)) };
        }),
      },
    })),
    warnings: [
      ...(without === input.squad.length ? ['Your squad file has no match stats, so everyone is rated on attributes alone. Add Minutes and the stat columns to your FM27 view.']
        : without > 0 ? [`${without} squad player(s) under ${s.minMinutes} minutes are rated on attributes alone.`] : []),
      ...result.warnings,
    ],
  };
}
