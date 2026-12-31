import { readFileSync } from 'node:fs';
import { analyse, analyseCombined, analyseMoneyball, compileTactic, DEFAULT_CONFIG, parseExport, SLOTS, validateTactic } from '@fmrl/engine';
import { describe, expect, it } from 'vitest';
import { ATTRIBUTES, configSchema, exportTactic, FORMATIONS, importTactic, ROLE_SOURCE, ROLES, STAT_POSITIONS, STATS, STYLES } from '../src';

const ids = new Set(ATTRIBUTES.map((a) => a.id));
const load = (name: string) =>
  parseExport(readFileSync(new URL(`../../../fixtures/${name}`, import.meta.url), 'utf8'), { attributes: ATTRIBUTES, stats: STATS });

describe('seed data', () => {
  it('has 47 attributes and 40 + 39 unverified roles', () => {
    expect(ids.size).toBe(47);
    expect(ROLES.filter((r) => r.phase === 'IP')).toHaveLength(40);
    expect(ROLES.filter((r) => r.phase === 'OOP')).toHaveLength(39);
    expect(ROLE_SOURCE.status).toBe('unverified');
  });
  it('only uses known attributes', () => {
    for (const key of [...ROLES.flatMap((r) => Object.keys(r.weights)), ...STYLES.flatMap((s) => Object.keys(s.attributeMultipliers))]) {
      expect(ids).toContain(key);
    }
  });
  it.each(FORMATIONS.map((f) => [f.id, f] as const))('%s is valid', (_, f) => {
    expect(validateTactic(f, ROLES)).toEqual([]);
    expect(STYLES.map((s) => s.id)).toContain(f.styleId);
    expect(compileTactic(f, ROLES, STYLES)).toHaveLength(11);
  });
  it('accepts the default config', () => expect(configSchema.parse(DEFAULT_CONFIG)).toEqual(DEFAULT_CONFIG));
});

describe('tactic files', () => {
  const base = FORMATIONS[0]!;
  const custom = { ...ROLES[0]!, id: 'my-keeper', name: 'My Keeper' };
  const mine = { ...base, slots: base.slots.map((s, i) => (i === 0 ? { ...s, ipRole: 'my-keeper' } : s)) };
  it('round-trips with only the custom roles in use', () => {
    const file = exportTactic(mine, [custom, { ...custom, id: 'unused' }]);
    expect(importTactic(file, ROLES)).toEqual({ ok: true, tactic: mine, customRoles: [custom] });
  });
  it('rejects bad JSON, bad shapes and unknown roles', () => {
    expect(importTactic('{', ROLES).ok).toBe(false);
    expect(importTactic('{"format":"x"}', ROLES).ok).toBe(false);
    expect(importTactic(exportTactic(mine, []), ROLES)).toMatchObject({ ok: false, problems: [expect.stringContaining('my-keeper')] });
  });
});

describe('fixtures', () => {
  const squad = load('squad.csv');
  const league = load('league.csv');
  const shortlist = load('shortlist.csv');
  it('parses all of them', () => {
    expect([squad, league, shortlist].map((f) => f.players.length)).toEqual([26, 520, 40]);
    expect(squad.report).toMatchObject({ missingAttributes: [], missingFields: [], warnings: [] });
    expect(shortlist.report.missingAttributes).toEqual(['Eccentricity', 'Punching', 'Corners', 'Long Throws']);
    expect(shortlist.report.unusedHeaders).toContain('Morale');
  });
  it('reads the same squad from CSV and HTML', () => {
    const html = load('squad.html');
    expect(html.report.format).toBe('html');
    expect(html.players).toEqual(squad.players);
  });
  const moneyball = (config = DEFAULT_CONFIG, players = squad.players) => analyseMoneyball({
    squad: players, league: league.players, shortlist: shortlist.players, tactic: FORMATIONS[0]!, roles: ROLES, styles: STYLES,
    ambition: 'midTable', budget: { transfer: null, weeklyWage: null }, gameDate: '2027-01-10', config,
  }, STATS, STAT_POSITIONS);
  it('Moneyball never uses attributes, and leaves out players without minutes', () => {
    const blind = squad.players.map((p) => ({ ...p, attributes: {} }));
    const result = moneyball(DEFAULT_CONFIG, blind);
    expect(result.needRanking).toEqual(moneyball().needRanking);
    expect(result.warnings.join(' ')).toContain('under 90 minutes');
    for (const s of result.slots) {
      expect(s.profile.lines.every((l) => STATS.some((d) => d.id === l.attribute))).toBe(true);
      for (const c of [...s.candidates.starters, ...s.candidates.depth]) expect(c.player.stats?.minutes).toBeGreaterThanOrEqual(90);
    }
  });
  const combined = (statWeight: number) => analyseCombined({
    squad: squad.players, league: league.players, shortlist: shortlist.players, tactic: FORMATIONS[0]!, roles: ROLES, styles: STYLES,
    ambition: 'midTable', budget: { transfer: null, weeklyWage: null }, gameDate: '2027-01-10',
    config: { ...DEFAULT_CONFIG, moneyball: { ...DEFAULT_CONFIG.moneyball, statWeight } },
  }, STAT_POSITIONS);
  const scouted = analyse({
    squad: squad.players, league: league.players, shortlist: shortlist.players, tactic: FORMATIONS[0]!, roles: ROLES, styles: STYLES,
    ambition: 'midTable', budget: { transfer: null, weeklyWage: null }, gameDate: '2027-01-10', config: DEFAULT_CONFIG,
  });
  const fits = (a: typeof scouted) => new Map(a.slots.flatMap((s) => [...s.candidates.starters, ...s.candidates.depth].map((c) => [`${s.slot.id}/${c.player.uid}`, c] as const)));
  it('combined mode with no stat weight equals attributes alone', () => {
    const [mine, plain] = [combined(0), scouted];
    mine.slots.forEach((s, i) => {
      expect(s.need.total).toBeCloseTo(plain.slots[i]!.need.total, 8);
      expect(s.depth.starter!.fit.mid).toBeCloseTo(plain.slots[i]!.depth.starter!.fit.mid, 8);
    });
  });
  it('combined mode rates players without minutes on attributes alone, exactly as before', () => {
    const [mine, plain] = [fits(combined(0.4)), fits(scouted)];
    const both = [...mine].flatMap(([key, c]) => (plain.has(key) ? [[c, plain.get(key)!] as const] : []));
    const without = both.filter(([c]) => (c.player.stats?.minutes ?? 0) < 90);
    expect(without.length).toBeGreaterThan(0);
    for (const [a, b] of without) expect(a.fit.mid).toBeCloseTo(b.fit.mid, 8);
    expect(both.some(([a, b]) => Math.abs(a.fit.mid - b.fit.mid) > 1)).toBe(true);
  });
  it('combined mode gives stats 40% of the weight and shows real stat values', () => {
    for (const s of combined(0.4).slots) {
      expect(s.slot.combined.filter(([id]) => id.includes(':')).reduce((sum, [, w]) => sum + w, 0)).toBeCloseTo(0.4, 8);
      for (const l of s.profile.lines) expect([...ATTRIBUTES, ...STATS].map((d) => d.id)).toContain(l.attribute);
    }
  });
  it('stat positions cover every slot exactly once and use known stats', () => {
    expect(STAT_POSITIONS.flatMap((p) => p.slots).sort()).toEqual([...SLOTS].sort());
    for (const p of STAT_POSITIONS) for (const id of Object.keys(p.weights)) expect(STATS.map((s) => s.id)).toContain(id);
  });
  it.each(FORMATIONS.map((f) => [f.id, f] as const))('analyses %s end to end', (_, tactic) => {
    const result = analyse({
      squad: squad.players, league: league.players, shortlist: shortlist.players, tactic, roles: ROLES, styles: STYLES,
      ambition: 'midTable', budget: { transfer: 5e6, weeklyWage: 2e4 }, gameDate: '2027-01-10', config: DEFAULT_CONFIG,
    });
    expect(result.warnings).toEqual([]);
    expect(result.needRanking).toHaveLength(11);
    const own = new Set(squad.players.map((p) => p.uid));
    for (const s of result.slots) {
      expect(s.baselineSource).toBe('league');
      expect(s.depth.starter).not.toBeNull();
      for (const c of [...s.candidates.starters, ...s.candidates.depth]) {
        expect(own).not.toContain(c.player.uid);
        expect(Number.isFinite(c.score)).toBe(true);
      }
    }
  });
});
