import { describe, expect, it } from 'vitest';
import { compileTactic, DEFAULT_CONFIG, maxValueAssignment, minCostAssignment, planSquad, rateCandidate, type Slot } from '../src';
import { exact, player, random, role, tacticSlot } from './helpers';

function bruteForce(cost: number[][], row = 0, used = new Set<number>()): number {
  if (row === cost.length) return 0;
  let best = Infinity;
  cost[row]!.forEach((c, j) => {
    if (used.has(j)) return;
    best = Math.min(best, c + bruteForce(cost, row + 1, new Set(used).add(j)));
  });
  return best;
}

describe('hungarian', () => {
  it('solves a known case', () =>
    expect(minCostAssignment([[4, 1, 3], [2, 0, 5], [3, 2, 2]])).toEqual([1, 0, 2]));
  it('matches brute force on 200 random matrices', () => {
    const next = random(7);
    for (let n = 0; n < 200; n += 1) {
      const rows = 1 + Math.floor(next() * 5);
      const cols = rows + Math.floor(next() * 3);
      const cost = Array.from({ length: rows }, () => Array.from({ length: cols }, () => Math.floor(next() * 40) - 20));
      const picked = minCostAssignment(cost);
      expect(new Set(picked).size).toBe(rows);
      expect(picked.reduce((s, c, r) => s + cost[r]![c]!, 0)).toBe(bruteForce(cost));
    }
  });
  it('handles empty input and too few columns', () => {
    expect(minCostAssignment([])).toEqual([]);
    expect(() => minCostAssignment([[1], [2]])).toThrow();
    expect(maxValueAssignment([[5], [9]])).toEqual({ columns: [null, 0], total: 9 });
    expect(maxValueAssignment([[], []])).toEqual({ columns: [null, null], total: 0 });
  });
});

const roles = [role('ip', 'IP', ['DC', 'DM', 'ST'], { a: 3, b: 1 }), role('oop', 'OOP', ['DC', 'DM', 'ST'], { b: 3, c: 1 })];
const slots = compileTactic({
  id: 't', name: 't', styleId: null,
  slots: [tacticSlot('DC1', 'DC', 'ip', 'oop'), tacticSlot('DC2', 'DC', 'ip', 'oop', 0.2), tacticSlot('DM', 'DM', 'ip', 'oop'), tacticSlot('ST', 'ST', 'ip', 'oop', 0.9)],
}, roles);
const next = random(99);
const attribute = () => exact(1 + Math.floor(next() * 20));
const positions: Slot[][] = [['DC'], ['DC', 'DM'], ['DM'], ['ST'], ['ST', 'AMC']];
const someone = (id: string) =>
  player(id, positions[Math.floor(next() * positions.length)]!, { a: attribute(), b: attribute(), c: attribute() });

describe('planSquad', () => {
  const squad = Array.from({ length: 9 }, (_, i) => someone(`p${i}`));
  const plan = planSquad(slots, squad, DEFAULT_CONFIG);
  it('uses each starter once and never lists a starter as backup', () => {
    const starters = plan.slots.map((s) => s.starter?.player.uid);
    expect(new Set(starters).size).toBe(4);
    for (const b of plan.slots.flatMap((s) => s.backups)) expect(starters).not.toContain(b.player.uid);
  });
  it('offers versatile starters from other slots, and keeps misfits in the fringe list', () => {
    const all = (n: number) => ({ a: exact(n), b: exact(n), c: exact(n) });
    const squad = [player('dc1', ['DC'], all(15)), player('dc2', ['DC'], all(14)), player('both', ['DM', 'DC'], all(18)),
      player('st', ['ST'], all(16)), player('dc3', ['DC'], all(10)), player('dc4', ['DC'], all(9)), player('gk', ['GK'], all(20))];
    const ids = (list: { player: { uid: string } }[]) => list.map((r) => r.player.uid);
    const plan = planSquad(slots, squad, DEFAULT_CONFIG);
    expect(plan.slots[2]!.starter!.player.uid).toBe('both');
    const [first, second] = [plan.slots[0]!, plan.slots[1]!];
    expect(ids(first.options)).toEqual(['both', second.starter!.player.uid, 'dc3']);
    expect(ids(first.fringe)).toEqual(['st', 'dc4']);
    expect(ids(first.backups)).toEqual(['dc3', 'dc4']);
  });
  it('names nobody rather than an outfielder in goal, who stays available as cover', () => {
    const goal = compileTactic({ id: 't', name: 't', styleId: null, slots: [tacticSlot('GK', 'GK', 'ip', 'oop'), tacticSlot('DC', 'DC', 'ip', 'oop')] }, roles);
    const [keeper, back] = planSquad(goal, [player('a', ['DC'], { a: exact(15) }), player('b', ['DC'], { a: exact(9) })], DEFAULT_CONFIG).slots;
    expect(keeper!.starter).toBeNull();
    expect([back!.starter, back!.backups[0]].map((r) => r?.player.uid)).toEqual(['a', 'b']);
  });
  it('sorts backups best first', () => {
    for (const s of plan.slots) {
      const fits = s.backups.map((b) => b.fit.mid);
      expect(fits).toEqual([...fits].sort((x, y) => y - x));
    }
  });
  it('leaves slots empty when the squad is too small', () => {
    const tiny = planSquad(slots, squad.slice(0, 2), DEFAULT_CONFIG);
    expect(tiny.slots.filter((s) => s.starter === null)).toHaveLength(2);
  });
  it('ΔXI shortcut equals re-running the best XI with the candidate added', () => {
    for (let n = 0; n < 60; n += 1) {
      const c = someone(`c${n}`);
      const deltas = slots.map((s, i) => rateCandidate(c, s, i, plan, { penalty: 0, flags: [] }, DEFAULT_CONFIG).deltaXI);
      const rerun = planSquad(slots, [...squad, c], DEFAULT_CONFIG).strength - plan.strength;
      expect(Math.max(0, ...deltas)).toBeCloseTo(rerun, 8);
    }
  });
});
