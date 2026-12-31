import { describe, expect, it } from 'vitest';
import {
  ageRisk, compileTactic, contractRisk, NO_FILTER, passesFilter, costPenalty, coverage, DEFAULT_CONFIG as C, idealProfile, mergePlayers, parseMoney,
  planSquad, poolAverage, positionPenalty, profileText, rankCandidates, roleFit, slotBaseline, slotFit, slotNeed, toShares, validateTactic,
  type StylePreset, type Tactic,
} from '../src';
import { percentile } from '../src/score/stats';
import { attr, exact, player, range, role, tacticSlot } from './helpers';

const ip = role('ip', 'IP', ['ST'], { a: 3, b: 1 });
const oop = role('oop', 'OOP', ['ST'], { c: 1 });
const tactic = (ipWeight = 0.5, styleId: string | null = null): Tactic =>
  ({ id: 't', name: 't', styleId, slots: [tacticSlot('ST', 'ST', 'ip', 'oop', ipWeight)] });
const st = (ipWeight = 0.5) => compileTactic(tactic(ipWeight), [ip, oop])[0]!;
const all = (n: number) => ({ a: exact(n), b: exact(n), c: exact(n) });

describe('roleFit', () => {
  const shares = toShares(ip.weights);
  it('maps 1 to 0 and 20 to 100', () => {
    expect(roleFit(player('x', [], all(1)), shares).mid).toBe(0);
    expect(roleFit(player('x', [], all(20)), shares).mid).toBe(100);
  });
  it('weights attributes', () => expect(roleFit(player('x', [], { a: exact(20), b: exact(1) }), shares).mid).toBe(75));
  it('gives low, mid and high for ranges', () => {
    const fit = roleFit(player('x', [], { a: range(1, 20), b: exact(20) }), shares);
    expect(fit).toEqual({ low: 25, mid: 62.5, high: 100 });
  });
  it('treats missing attributes as unknown', () => {
    const p = player('x', [], { a: exact(10) });
    expect(coverage(p, shares)).toBe(0.75);
    expect(roleFit(p, shares).high).toBeGreaterThan(roleFit(p, shares).low);
  });
  it('is 0 for a role without weights', () => expect(roleFit(player('x', [], all(20)), toShares({ a: 0 })).mid).toBe(0));
});

describe('positionPenalty', () => {
  const pen = (positions: Parameters<typeof player>[1], slot: Parameters<typeof positionPenalty>[1]) =>
    positionPenalty(player('x', positions), slot, C.position);
  it('grades natural, related, unrelated and goalkeeper', () => {
    expect(pen(['DC'], 'DC')).toBe(0);
    expect(pen(['DC'], 'DM')).toBe(C.position.related);
    expect(pen(['DC'], 'ST')).toBe(C.position.unrelated);
    expect(pen(['GK'], 'ST')).toBe(C.position.goalkeeper);
    expect(pen(['ST'], 'GK')).toBe(C.position.goalkeeper);
  });
  it('uses the best position and handles unknown ones', () => {
    expect(pen(['ST', 'MC'], 'DM')).toBe(C.position.related);
    expect(pen([], 'DC')).toBe(C.position.unrelated);
  });
});

describe('slotFit', () => {
  const p = player('x', ['ST'], { a: exact(20), b: exact(20), c: exact(1) });
  it('mixes phases by ipWeight', () => {
    expect(slotFit(p, st(0.5), C).mid).toBe(50);
    expect(slotFit(p, st(0.8), C).mid).toBeCloseTo(80);
  });
  it('subtracts the position penalty and stops at 0', () => {
    expect(slotFit({ ...p, positions: ['AMC'] }, st(), C).mid).toBe(50 - C.position.related);
    expect(slotFit({ ...p, positions: ['GK'] }, st(), C).mid).toBe(0);
  });
  it('splits the penalty when the formations differ', () => {
    const wide = compileTactic({ ...tactic(), slots: [{ ...tacticSlot('W', 'AML', 'ip', 'oop'), oopSlot: 'ML' }] }, [ip, oop])[0]!;
    expect(slotFit(player('x', ['AML'], all(20)), wide, C).penalty).toBe(C.position.related / 2);
  });
  it('applies a style to the phase mix and to weights already in use', () => {
    const style: StylePreset = { id: 's', name: 's', description: '', ipWeightShift: -0.7, attributeMultipliers: { a: 2, z: 5 } };
    const slot = compileTactic(tactic(0.5, 's'), [ip, oop], [style])[0]!;
    expect(slot.ipWeight).toBe(0);
    expect(Object.fromEntries(slot.ip)).toEqual({ a: 6 / 7, b: 1 / 7 });
  });
  it('fails clearly on unknown roles', () => expect(() => compileTactic(tactic(), [ip])).toThrow(/oop/));
});

describe('validateTactic', () => {
  it('reports count, goalkeeper, slot and phase problems', () => {
    const bad: Tactic = { ...tactic(), slots: [tacticSlot('GK', 'GK', 'oop', 'oop'), tacticSlot('GK', 'DC', 'nope', 'oop')] };
    const text = validateTactic(bad, [ip, oop]).join('\n');
    for (const part of ['11 slots', 'unique', 'not an IP role', 'not available at GK', 'does not exist']) expect(text).toContain(part);
  });
});

describe('baseline', () => {
  it('interpolates percentiles', () => {
    expect(percentile([10, 20, 30, 40], 50)).toBe(25);
    expect(percentile([3], 80)).toBe(3);
    expect(percentile([], 50)).toBeNaN();
  });
  const league = Array.from({ length: 40 }, (_, i) => player(`l${i}`, ['ST'], all(1 + (i % 20)), { club: `club${i % 10}` }));
  const config = { ...C, baseline: { ...C.baseline, minPool: 5 } };
  it('compares with each club\'s best players and rises with ambition', () => {
    const at = (ambition: 'survive' | 'title') => slotBaseline(st(), league, [], ambition, config);
    expect(at('survive')).toMatchObject({ source: 'league' });
    expect(at('survive').pool).toHaveLength(20);
    expect(at('title').target).toBeGreaterThan(at('survive').target);
  });
  it('leaves free agents out of the target', () => {
    const free = Array.from({ length: 30 }, (_, i) => player(`f${i}`, ['ST'], all(20), { freeAgent: true }));
    expect(slotBaseline(st(), [...league, ...free], [], 'title', config)).toEqual(slotBaseline(st(), league, [], 'title', config));
    const everyone = { ...config, baseline: { ...config.baseline, poolPerClub: null } };
    expect(slotBaseline(st(), [...league, ...free], [], 'title', everyone).pool).toHaveLength(40);
  });
  it('can use everyone', () => {
    const everyone = { ...config, baseline: { ...config.baseline, poolPerClub: null } };
    expect(slotBaseline(st(), league, [], 'survive', everyone).pool).toHaveLength(40);
  });
  it('skips barely scouted players', () =>
    expect(slotBaseline(st(), league.map((p) => ({ ...p, attributes: {} })), [], 'survive', config).source).toBe('squad'));
  it('falls back to squad average plus margin', () => {
    const squad = [player('a', ['ST'], all(20)), player('b', ['ST'], all(1)), player('c', ['DC'], all(20))];
    expect(slotBaseline(st(), [], squad, 'title', C)).toMatchObject({ source: 'squad', target: 50 + C.baseline.fallbackMargin.title });
    expect(slotBaseline(st(), [], [], 'title', C).target).toBe(0);
  });
});

describe('need', () => {
  const n = C.need;
  it('starts age risk at 31', () => {
    const at = (age: number | null) => ageRisk(player('x', ['ST'], {}, { age }), n);
    expect([at(30), at(31), at(33), at(null)]).toEqual([0, n.agePoints, n.agePoints + 2 * n.agePointsPerExtraYear, 0]);
  });
  it('counts contracts ending within 12 months of the game date', () => {
    const at = (contractExpiry: string | null, date: string | null = '2027-01-10') => contractRisk(player('x', ['ST'], {}, { contractExpiry }), date, n);
    expect([at('2027-06-30'), at('2028-01-10'), at('2028-06-30'), at(null), at('2027-06-30', null)]).toEqual([n.contractPoints, n.contractPoints, 0, 0, 0]);
  });
  it('adds the parts', () => {
    const depth = planSquad([st()], [player('a', ['ST'], all(10.5), { age: 31 }), player('b', ['ST'], all(1))], C).slots[0]!;
    expect(slotNeed(depth, 60, null, n)).toMatchObject({ starterGap: 10, backupGap: 18, ageRisk: 3, contractRisk: 0, total: 31 });
  });
  it('counts an empty slot in full', () =>
    expect(slotNeed({ slotId: 'x', starter: null, backups: [], options: [], fringe: [] }, 50, null, n).total).toBe(65));
});

describe('idealProfile', () => {
  const pool = [player('a', ['ST'], { a: exact(12), b: exact(8), c: exact(10) })];
  it('keeps the shape of the pool and reaches the target exactly once rounded', () => {
    const slot = st();
    for (const target of [30, 50, 65, 80]) {
      const { lines, reachable } = idealProfile(slot.combined, pool, target, 3);
      const meets = player('m', ['ST'], Object.fromEntries(lines.map((l) => [l.attribute, exact(l.min)])));
      expect(reachable).toBe(true);
      expect(slotFit(meets, slot, C).mid).toBeGreaterThanOrEqual(target - 1e-6);
      expect(slotFit(meets, slot, C).mid).toBeLessThan(target + 3);
    }
  });
  it('limits the size, orders by weight and flags unreachable targets', () => {
    const p = idealProfile(st().combined, pool, 99, 1);
    expect(p.lines).toHaveLength(1);
    expect(p.lines[0]).toMatchObject({ attribute: 'c', min: 20 });
    expect(p.reachable).toBe(false);
  });
  it('prints copy-ready text', () =>
    expect(profileText({ lines: [{ attribute: 'a', min: 13, share: 1 }], reachable: true }, 'ST', [attr('a', 'Pace', 'Pac')]))
      .toBe('Position: ST\nPace: at least 13'));
});

describe('candidates', () => {
  const c = C.candidates;
  const priced = (value: string, wage: string) => player('x', ['ST'], {}, { transferValue: parseMoney(value), wage: parseMoney(wage) });
  it('charges cost against the budget', () => {
    const budget = { transfer: 1e6, weeklyWage: 1e4 };
    expect(costPenalty(priced('€1M', '€10K p/w'), budget, c)).toEqual({ penalty: c.valueWeight + c.wageWeight, flags: [] });
    expect(costPenalty(priced('€1.5M', '€0'), budget, c)).toEqual({ penalty: c.valueWeight + c.overBudgetWeight / 2, flags: ['overBudget'] });
    expect(costPenalty(priced('€90M', '€0'), budget, c).penalty).toBe(c.maxCostPenalty);
    expect(costPenalty(priced('€1M', '€0'), { transfer: 0, weeklyWage: null }, c)).toEqual({ penalty: c.maxCostPenalty, flags: ['overBudget'] });
    expect(costPenalty(priced('Not for Sale', '€0'), budget, c)).toEqual({ penalty: c.notForSalePenalty, flags: ['notForSale'] });
    expect(costPenalty(priced('', ''), budget, c)).toEqual({ penalty: c.unknownCostPenalty, flags: ['unknownCost'] });
    expect(costPenalty(priced('', ''), { transfer: null, weeklyWage: null }, c)).toEqual({ penalty: 0, flags: [] });
  });
  it('charges free agents no fee and only a known wage', () => {
    const budget = { transfer: 1e6, weeklyWage: 1e4 };
    const free = (value: string, wage: string) => costPenalty({ ...priced(value, wage), freeAgent: true }, budget, c);
    expect(free('', '')).toEqual({ penalty: 0, flags: ['freeAgent'] });
    expect(free('€90M', '-')).toEqual({ penalty: 0, flags: ['freeAgent'] });
    expect(free('-', '€10K p/w')).toEqual({ penalty: c.wageWeight, flags: ['freeAgent'] });
    expect(free('-', '€20K p/w').flags).toEqual(['overBudget', 'freeAgent']);
  });
  const squad = [player('mine', ['ST'], all(12)), player('sub', ['ST'], all(5))];
  const slot = st();
  const plan = planSquad([slot], squad, C);
  const rank = (...list: ReturnType<typeof player>[]) =>
    rankCandidates(list, [slot], plan, squad, { transfer: null, weeklyWage: null }, C)[0]!;
  it('separates starters from depth and drops the rest', () => {
    const r = rank(player('star', ['ST'], all(15)), player('cover', ['ST'], all(8)), player('poor', ['ST'], all(2)), player('mine', ['ST'], all(20)), player('cb', ['DC'], all(20)));
    expect(r.starters.map((x) => x.player.uid)).toEqual(['star']);
    expect(r.depth.map((x) => x.player.uid)).toEqual(['cover']);
  });
  it('weighs both phases when deciding who can play there, and is not thrown by rounding', () => {
    const offered = (oopSlot: 'ST' | 'DM', ipWeight: number, position: 'ST' | 'AMC') => {
      const hybrid = { ...st(ipWeight), oopSlot };
      return rankCandidates([player('x', [position], all(20))], [hybrid], planSquad([hybrid], squad, C), squad, { transfer: null, weeklyWage: null }, C)[0]!.starters.length;
    };
    expect([offered('DM', 0.9, 'ST'), offered('DM', 0.5, 'ST')]).toEqual([1, 0]);
    for (let w = 0; w <= 1; w += 0.05) expect(offered('ST', w, 'AMC')).toBe(1);
  });
  it('filters before taking the top N', () => {
    const list = [player('old', ['ST'], all(18), { age: 34 }), player('young', ['ST'], all(15), { age: 20 }),
      player('vague', ['ST'], { a: range(10, 20), b: range(10, 20), c: range(10, 20) }, { age: 20 })];
    const one = { ...C, candidates: { ...c, topN: 1 } };
    const filter = { ...NO_FILTER, maxAge: 23, maxFitRange: 10 };
    const r = rankCandidates(list, [slot], plan, squad, { transfer: null, weeklyWage: null }, one, filter)[0]!;
    expect(r.starters.map((x) => x.player.uid)).toEqual(['young']);
  });
  it('filters on price and free agents, keeping unknown prices', () => {
    const limits = { ...NO_FILTER, maxFee: 1e6, maxWeeklyWage: 5e3 };
    expect(passesFilter(priced('€2M', '€1K p/w'), limits, false)).toBe(false);
    expect(passesFilter(priced('€1M', '€6K p/w'), limits, false)).toBe(false);
    expect(passesFilter(priced('€1M', '€5K p/w'), limits, false)).toBe(true);
    expect(passesFilter(priced('', ''), limits, false)).toBe(true);
    expect(passesFilter({ ...priced('€9M', ''), freeAgent: true }, limits, false)).toBe(true);
    expect(passesFilter(priced('', ''), { ...NO_FILTER, freeAgentsOnly: true }, false)).toBe(false);
  });
  it('keeps only players who say they are interested', () => {
    const passes = (interest: string | null) => passesFilter({ ...priced('', ''), interest }, { ...NO_FILTER, interestedOnly: true }, false);
    expect(['Interested', 'Slightly Interested', 'Very Interested'].map(passes)).toEqual([true, true, true]);
    expect(['Extremely Uninterested', 'Doubtful', 'Dubious', 'None', null].some(passes)).toBe(false);
  });
  it('can add doubtful players, but never those who say no or nothing', () => {
    const kept = (only: Partial<typeof NO_FILTER>) => ['Interested', 'Doubtful', 'Extremely Doubtful', 'Dubious', 'None', 'Extremely Uninterested', null]
      .filter((interest) => passesFilter({ ...priced('', ''), interest }, { ...NO_FILTER, ...only }, false));
    expect(kept({ interestedOnly: true, doubtfulOnly: true })).toEqual(['Interested', 'Doubtful', 'Extremely Doubtful', 'Dubious']);
    expect(kept({ doubtfulOnly: true })).toEqual(['Doubtful', 'Extremely Doubtful', 'Dubious']);
  });
  it('keeps the shortlist interest when the league copy is better scouted', () => {
    const [merged] = mergePlayers([player('x', ['ST'], {}, { interest: 'Interested' })], [player('x', ['ST'], all(15))]);
    expect(merged).toMatchObject({ interest: 'Interested', attributes: all(15) });
  });
  it('labels and filters contracts that are ending, without changing the score', () => {
    const list = [player('ending', ['ST'], all(15), { contractExpiry: '2027-06-30' }), player('long', ['ST'], all(15), { contractExpiry: '2030-06-30' }),
      player('free', ['ST'], all(15), { freeAgent: true })];
    const rankWith = (only: Partial<typeof NO_FILTER>, date: string | null = '2027-01-10') =>
      rankCandidates(list, [slot], plan, squad, { transfer: null, weeklyWage: null }, C, { ...NO_FILTER, ...only }, date)[0]!.starters;
    const [ending, long] = rankWith({});
    expect([ending!.flags, long!.flags]).toEqual([['contractEnding'], []]);
    expect(ending!.score).toBe(long!.score);
    const ids = (list: ReturnType<typeof rankWith>) => list.map((x) => x.player.uid);
    expect(ids(rankWith({ contractEndingOnly: true }))).toEqual(['ending']);
    expect(ids(rankWith({ contractEndingOnly: true, freeAgentsOnly: true }))).toEqual(['ending', 'free']);
    expect(rankWith({ contractEndingOnly: true }, null)).toEqual([]);
  });
  it('prefers the certain player and flags the vague one', () => {
    const vague = { a: range(11, 19), b: range(11, 19), c: range(11, 19) };
    const r = rank(player('vague', ['ST'], vague), player('sure', ['ST'], all(15)));
    expect(r.starters.map((x) => x.player.uid)).toEqual(['sure', 'vague']);
    expect(r.starters.map((x) => x.flags)).toEqual([[], ['scoutFurther']]);
  });
});

it('averages known attributes only', () => {
  const pool = [player('1', ['ST'], { a: exact(10), b: range(4, 8) }), player('2', ['ST'], { a: exact(15) })];
  expect(poolAverage(st(), pool, C).values).toEqual({ a: 12.5, b: 6, c: null });
});

it('mergePlayers keeps the better-scouted copy', () => {
  const vague = player('1', ['ST'], { a: range(5, 15) });
  const clear = player('1', ['ST'], { a: exact(9) });
  expect(mergePlayers([vague], [clear])).toEqual([clear]);
  expect(mergePlayers([clear], [vague])).toEqual([clear]);
});
