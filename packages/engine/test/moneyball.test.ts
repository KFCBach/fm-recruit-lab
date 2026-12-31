import { describe, expect, it } from 'vitest';
import { analyseCombined, analyseMoneyball, DEFAULT_CONFIG, NO_FILTER, parseExport, type Player, type Slot, type StatPosition } from '../src';
import { exact, player, role } from './helpers';

const stats = [{ id: 'minutes', name: 'Minutes', headers: ['Minutes'] }, { id: 'xg', name: 'xG', headers: ['xG/90'] }];
const positions: StatPosition[] = [
  { id: 'GK', name: 'Keeper', slots: ['GK'], weights: { xg: 3 } }, { id: 'ST', name: 'Striker', slots: ['ST'], weights: { xg: 3 } },
];
const p = (uid: string, xg: number, minutes = 2700, slot: Slot = 'ST', rest: Partial<Player> = {}) =>
  player(uid, [slot], {}, { stats: { xg, minutes }, ...rest });
const slots = [{ id: 'GK', slot: 'GK' as Slot }, ...Array.from({ length: 10 }, (_, i) => ({ id: `S${i}`, slot: 'ST' as Slot }))]
  .map(({ id, slot }) => ({ id, ipSlot: slot, oopSlot: slot, ipRole: 'x', oopRole: 'x', ipWeight: 0.5 }));
const run = (squad: Player[], shortlist: Player[] = [], league: Player[] = [], filter = NO_FILTER) => analyseMoneyball({
  filter,
  squad, shortlist, league, tactic: { id: 't', name: 't', styleId: null, slots }, roles: [], styles: [], ambition: 'midTable',
  budget: { transfer: null, weeklyWage: null }, gameDate: '2027-01-01',
  config: { ...DEFAULT_CONFIG, candidates: { ...DEFAULT_CONFIG.candidates, topN: 100 } },
}, stats, positions);
const league = [...Array.from({ length: 40 }, (_, i) => p(`l${i}`, i / 40)), ...Array.from({ length: 20 }, (_, i) => p(`g${i}`, i, 2700, 'GK'))];
const squad = [p('keeper', 10, 2700, 'GK'), ...Array.from({ length: 10 }, (_, i) => p(`s${i}`, 0.1))];
const find = (a: ReturnType<typeof run>, uid: string) => a.slots[1]!.candidates.starters.find((c) => c.player.uid === uid);

describe('analyseMoneyball', () => {
  it('ranks better stats higher and gives a percentile fit', () => {
    const a = run(squad, [p('good', 0.8), p('ok', 0.4)], league);
    expect(find(a, 'good')!.score).toBeGreaterThan(find(a, 'ok')!.score);
    expect(find(a, 'good')!.fit.mid).toBeGreaterThan(70);
    expect(find(a, 'good')!.fit.mid).toBeLessThan(85);
  });
  it('trusts a hot streak less than a full season', () => {
    const a = run(squad, [p('season', 0.9, 2700), p('streak', 0.9, 100)], league);
    expect(find(a, 'season')!.fit.mid).toBeGreaterThan(find(a, 'streak')!.fit.mid);
    expect(find(a, 'season')!.flags).toEqual([]);
    expect(find(a, 'streak')!.flags).toEqual(['scoutFurther']);
  });
  it('leaves out players without enough minutes and never offers them back from the league file', () => {
    const a = run([...squad, p('injured', 0.9, 10)], [p('injured', 0.9)], league);
    expect(find(a, 'injured')).toBeUndefined();
    expect(a.warnings.join(' ')).toMatch(/1 squad player.*left out/);
  });
  it('keeps the interest from a shortlist copy without minutes', () => {
    const a = run(squad, [player('l39', ['ST'], {}, { interest: 'Interested' })], league);
    expect(find(a, 'l39')!.player.interest).toBe('Interested');
  });
  it('uses the league for averages, and as signings only on request', () => {
    const a = run(squad, [], league);
    expect(a.slots[1]!.candidates.starters).toEqual([]);
    expect(a.slots[1]!.average.values['ST:xg']).toBeCloseTo(39 / 80);
    expect(run(squad, [], league, { ...NO_FILTER, includeLeague: true }).slots[1]!.candidates.starters.length).toBeGreaterThan(0);
  });
  it('gives search targets as real stat values', () => {
    const line = run(squad, [], league).slots[1]!.profile.lines[0]!;
    expect(line.attribute).toBe('xg');
    expect(line.min).toBeGreaterThan(0.3);
    expect(line.min).toBeLessThan(1);
  });
  it('says what to export when stats are missing', () => {
    expect(() => run([player('a', ['ST'])])).toThrow(/Minutes/);
    expect(() => run([player('a', ['ST'], {}, { stats: { minutes: 900 } })])).toThrow(/xG\/90/);
  });
});

it('combined mode puts stats on the attribute scale, so 40% means 40%', () => {
  const both = (uid: string, a: number, xg: number | null) => player(uid, ['ST'], { a: exact(a) }, { stats: xg === null ? {} : { xg, minutes: 1e9 } });
  const pool = Array.from({ length: 19 }, (_, i) => both(`l${i}`, i + 2, i));
  const roles = [role('ip', 'IP', ['ST', 'GK'], { a: 1 }), role('oop', 'OOP', ['ST', 'GK'], { a: 1 })];
  const tactic = { id: 't', name: 't', styleId: null, slots: slots.map((s) => ({ ...s, ipRole: 'ip', oopRole: 'oop' })) };
  const own = Array.from({ length: 11 }, (_, i) => both(`s${i}`, 2, 0));
  const result = analyseCombined({
    squad: own, league: pool, shortlist: [both('stats', 11, 18), both('level', 11, 9), both('free', 11, null)], tactic, roles, styles: [], ambition: 'midTable',
    budget: { transfer: null, weeklyWage: null }, gameDate: null, config: { ...DEFAULT_CONFIG, candidates: { ...DEFAULT_CONFIG.candidates, topN: 100 } },
  }, positions);
  const fit = (uid: string) => find(result, uid)!.fit.mid;
  const attributes = (10 / 19) * 100;
  expect(fit('free')).toBeCloseTo(attributes, 5);
  expect(fit('level')).toBeCloseTo(attributes, 0);
  expect(fit('stats')).toBeGreaterThan(0.6 * attributes + 0.4 * 95);
  expect(fit('stats')).toBeLessThanOrEqual(0.6 * attributes + 0.4 * 100);
});

it('parses stat cells', () => {
  const read = (cell: string, minutes = '900') =>
    parseExport(`Name;UID;Minutes;xG/90\nA;1;${minutes};${cell}`, { attributes: [], stats }).players[0]?.stats;
  expect(read('0.35', '1,234')).toEqual({ minutes: 1234, xg: 0.35 });
  expect(read('0,355')).toEqual({ minutes: 900, xg: 0.355 });
  expect(read('-0.12')?.xg).toBe(-0.12);
  expect(read('45%')?.xg).toBe(45);
  for (const blank of ['', '-', 'N/A']) expect(read(blank)).toEqual({ minutes: 900 });
});
