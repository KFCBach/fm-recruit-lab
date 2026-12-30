// Builds the sample exports in fixtures/. Seeded, so the output never changes between runs.
// Every player and club is invented. Headers and value formats follow the FM27 plugin docs.
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const { attributes } = JSON.parse(readFileSync(new URL('packages/data/json/attributes.json', root), 'utf8'));

const makeRand = (state) => () => {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const rand = makeRand(20270110);
const int = (a, b) => a + Math.floor(rand() * (b - a + 1));
const pick = (list) => list[int(0, list.length - 1)];
const noise = () => rand() + rand() + rand() - 1.5;
const clamp = (n) => Math.min(20, Math.max(1, Math.round(n)));

const FIRST = 'Aldo,Bram,Cael,Dario,Emil,Farid,Goran,Hugo,Ivo,Jonas,Kofi,Luca,Milan,Nico,Oskar,Pavel,Quim,Rafa,Sami,Tomas,Ugo,Viktor,Wes,Yann,Zeki,Álvaro,Jürgen,Søren'.split(',');
const LAST = "Abara,Bellmont,Castor,Dravik,Eskelund,Farrow,Grellan,Hovland,Ibsen,Jarrett,Kessler,Lindqvist,Marchetti,Novak,O'Dell,Petrossi,Quill,Rosvall,Santoro,Tveit,Ulmer,Varga,Wendt,Yilmaz,Zoric,Núñez,Bakker,Correia".split(',');
const NATIONS = 'ENG,GER,ESP,ITA,NED,SWE,POR,GHA,TUR,CRO'.split(',');
const CLUBS = 'Harbour City,Northgate United,Redvale,Ashford Vale,Kingsmere,Port Ellery,Stonebridge,Westhaven,Millbrook Town,Oakfield Rovers,Riverside Athletic,Eastmoor,Castle Hill,Fenwick,Granton,Larkfield,Holt County,Brackley Park,Silverton,Thornbury'.split(',');
const MY_CLUB = 'Riverside Athletic';

const C = 'concentration,decisions,anticipation';
const KINDS = {
  GK: ['handling,reflexes,aerialReach,commandOfArea,communication,oneOnOnes,kicking,throwing,rushingOut,agility,positioning,' + C, ['GK'], 3],
  CB: ['heading,marking,tackling,strength,jumpingReach,bravery,positioning,' + C, ['D (C)', 'D (C), DM', 'D (RC)'], 4],
  LB: ['stamina,pace,acceleration,crossing,tackling,marking,workRate,positioning,teamwork', ['D (L)', 'D/WB (L)', 'D/WB (L), M (L)'], 2],
  RB: ['stamina,pace,acceleration,crossing,tackling,marking,workRate,positioning,teamwork', ['D (R)', 'D/WB (R)', 'WB (R)'], 2],
  DM: ['tackling,passing,stamina,teamwork,workRate,positioning,' + C, ['DM', 'DM, M (C)', 'D (C), DM'], 3],
  MC: ['passing,firstTouch,technique,vision,teamwork,workRate,stamina,composure,decisions', ['M (C)', 'M/AM (C)', 'DM, M (C)'], 3],
  LW: ['pace,acceleration,dribbling,crossing,agility,flair,technique,offTheBall,firstTouch', ['AM (L)', 'M/AM (L)', 'AM (RL)'], 2],
  RW: ['pace,acceleration,dribbling,crossing,agility,flair,technique,offTheBall,firstTouch', ['AM (R)', 'M/AM (R)', 'AM (RL), ST'], 2],
  AM: ['vision,passing,technique,flair,firstTouch,offTheBall,composure,dribbling,decisions', ['AM (C)', 'M/AM (C)', 'AM (RLC)'], 2],
  ST: ['finishing,offTheBall,composure,anticipation,firstTouch,acceleration,heading,strength', ['ST (C)', 'AM (C), ST (C)', 'ST'], 3],
};

let nextId = 41000000;
function makePlayer(kind, club, level) {
  const [strong, positions] = KINDS[kind];
  const strengths = new Set(strong.split(','));
  const age = int(17, 35);
  const quality = level + noise() * 2.2 - (age < 20 ? 1.5 : 0);
  const attrs = Object.fromEntries(attributes.map((a) => {
    const goalkeeping = a.group === 'Goalkeeping';
    const base = goalkeeping !== (kind === 'GK') && (goalkeeping || a.group === 'Technical') ? 3
      : strengths.has(a.id) ? quality + 1.2 : quality - 2.5;
    return [a.id, clamp(base + noise() * 2.5)];
  }));
  const value = Math.round(Math.exp(quality * 0.62 + 6.6) * (age > 29 ? 0.4 : 1) / 1e4) * 1e4;
  nextId += int(3, 900);
  return {
    uid: nextId, name: `${pick(FIRST)} ${pick(LAST)}`, age, club, nation: pick(NATIONS),
    position: pick(positions), attrs, value: Math.max(2e4, value), wage: Math.max(500, Math.round(value / 400 / 100) * 100),
    expires: `30/6/${pick([2027, 2028, 2029, 2030, 2031])}`, rating: (6.7 + noise() * 0.5).toFixed(2),
  };
}

// Its own random stream per player, so stats do not disturb the rest of the data.
const PER_90 = {
  'NP-xG/90': [0.3, 'finishing,offTheBall,composure', 2.2], 'Goals per 90 minutes': [0.3, 'finishing,composure', 2.2], 'ShT/90': [0.9, 'finishing,offTheBall', 1.8], 'Conv %': [14, 'finishing,composure', 1],
  'xA/90': [0.15, 'vision,passing,crossing', 1.8], 'Ch C/90': [1.2, 'vision,passing,technique', 1.6], 'OP-KP/90': [1.1, 'vision,passing,crossing', 1.5], 'Pr passes/90': [4, 'passing,vision,technique', 1.2], 'Pas %': [80, 'passing,composure,technique', 0.15],
  'Drb/90': [1.5, 'dribbling,pace,agility', 2], 'OP-Crs C/90': [0.7, 'crossing,pace', 1.8], 'Poss Won/90': [6, 'tackling,anticipation,workRate', 0.9], 'Int/90': [2, 'anticipation,positioning,marking', 1.2], 'Tck R': [70, 'tackling,decisions', 0.3],
  'Pres C/90': [3, 'workRate,stamina,aggression', 1], 'Hdr %': [52, 'heading,jumpingReach,strength', 0.8], 'Hdrs W/90': [2.5, 'heading,jumpingReach,strength', 1.6], 'Clr/90': [1.5, 'marking,heading,positioning', 1.5], 'Blk/90': [0.7, 'bravery,positioning,marking', 1.2],
};
const KEEPER = { 'xGP/90': [0, 'reflexes,handling,positioning', 0], 'Sv %': [68, 'reflexes,handling', 0.25], 'Cln/90': [0.28, 'reflexes,commandOfArea', 0.8] };
function makeStats({ uid, club, position, attrs }) {
  const next = makeRand(uid);
  const minutes = club === '' || next() < 0.08 ? 0 : Math.round(60 + next() * 2900);
  const stat = (header, [base, from, power]) => {
    if (minutes === 0 || (header in KEEPER && position !== 'GK')) return '-';
    const skill = from.split(',').reduce((sum, id) => sum + attrs[id], 0) / from.split(',').length;
    const luck = (next() + next() - 1) * 0.35 * Math.sqrt(900 / (minutes + 200));
    if (header === 'xGP/90') return ((skill - 11) * 0.04 + luck * 0.5).toFixed(2);
    const value = base * (skill / 11) ** power * (1 + luck * Math.min(1, power));
    return header.endsWith('%') || header === 'Tck R' ? `${Math.min(99, Math.round(value))}%` : value.toFixed(2);
  };
  return Object.fromEntries([['Minutes', minutes ? minutes.toLocaleString('en-US') : '-'], ...Object.entries({ ...PER_90, ...KEEPER }).map(([h, rule]) => [h, stat(h, rule)])]);
}
const statColumns = Object.fromEntries(['Minutes', ...Object.keys(PER_90), ...Object.keys(KEEPER)].map((h) => [h, (p) => (p.stats ??= makeStats(p))[h]]));

const makeSquad = (club, level) =>
  Object.entries(KINDS).flatMap(([kind, [, , count]]) => Array.from({ length: count }, () => makePlayer(kind, club, level)));

const short = (n) => n >= 1e6 ? `€${+(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `€${Math.round(n / 1e3)}K` : `€${n}`;
const valueText = (p, exact) => {
  if (p.club === '') return '-';
  if (!exact && rand() < 0.06) return 'Not for Sale';
  return exact ? short(p.value) : `${short(p.value * 0.75)} - ${short(p.value * 1.5)}`;
};
/** fog: chance per attribute of a range and of being hidden. */
function attributeText(value, fog) {
  const r = rand();
  if (r < fog.hidden) return pick(['', '-']);
  if (r >= fog.hidden + fog.range) return String(value);
  const low = clamp(value - int(0, 2));
  const high = clamp(value + int(0, 2));
  return low === high ? String(value) : `${low}-${high}`;
}

const INGAME = { teamwork: 'Team Work', offTheBall: 'Off The Ball', commandOfArea: 'Command Of Area', oneOnOnes: 'One On Ones', rushingOut: 'Rushing Out (Tendency)' };
const BASE_COLUMNS = {
  'Unique ID': (p) => p.uid, Player: (p) => p.name, Position: (p) => p.position, Age: (p) => p.age, Nation: (p) => p.nation,
  Club: (p) => p.club, Division: () => 'Meridian First Division', 'Transfer Value': (p, f) => valueText(p, f.exact),
  Wage: (p) => (p.club === '' ? '-' : `${short(p.wage)} p/w`), Expires: (p) => (p.club === '' ? '-' : p.expires), Rating: (p) => p.rating,
};
const fullColumns = {
  ...BASE_COLUMNS,
  ...Object.fromEntries(attributes.map((a) => [INGAME[a.id] ?? a.name, (p, f) => attributeText(p.attrs[a.id], f)])),
  ...statColumns,
};
// A user-made view: short names, other order, a few missing attributes, stat columns that must be ignored.
const SKIPPED = new Set(['eccentricity', 'punching', 'longThrows', 'corners']);
const shortColumns = {
  Name: BASE_COLUMNS.Player, Pos: null, ...Object.fromEntries(attributes.filter((a) => !SKIPPED.has(a.id))
    .map((a) => [a.id === 'positioning' ? 'Positioning' : a.short, (p, f) => attributeText(p.attrs[a.id], f)])),
  ...statColumns, Morale: () => 'Good', Age: BASE_COLUMNS.Age, Club: BASE_COLUMNS.Club, UID: BASE_COLUMNS['Unique ID'],
  'Transfer Value': BASE_COLUMNS['Transfer Value'], Wage: BASE_COLUMNS.Wage,
  "Player's Interest": (p) => ['', 'Very Interested', 'Doubtful', 'Interested', 'Extremely Uninterested'][Number(p.uid) % 5],
};
shortColumns.Pos = BASE_COLUMNS.Position;

const toRows = (players, columns, fog) => [Object.keys(columns), ...players.map((p) => Object.values(columns).map((f) => String(f(p, fog))))];
const csv = (rows, d) => `\uFEFF${rows.map((r) => r.map((c) => (/["\n;,]/.test(c) ? `"${c.replaceAll('"', '""')}"` : c)).join(d)).join('\r\n')}\r\n`;
const escape = (c) => c.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
const html = (rows) => `<html>\n<head><meta charset="utf-8"></head>\n<body>\n<table border="1">\n${rows.map((r, i) => `<tr${i ? '' : ' bgcolor="#EEEEEE"'}>\n${r.map((c) => (i ? `<td>${escape(c)}</td>` : `<th>${escape(c)}</th>`)).join('\n')}\n</tr>`).join('\n')}\n</table>\n</body>\n</html>\n`;
const save = (name, text) => writeFileSync(new URL(`fixtures/${name}`, root), text);

const clubs = CLUBS.map((club, i) => [club, makeSquad(club, club === MY_CLUB ? 10.6 : 9.4 + (CLUBS.length - i) * 0.14)]);
const mine = clubs.find(([c]) => c === MY_CLUB)[1];
const targets = Object.keys(KINDS).flatMap((kind) => Array.from({ length: 4 }, () => makePlayer(kind, pick(['FC Solberg', 'Real Marenta', 'SV Altdorf', '']), 11.6)));

const squadRows = toRows(mine, fullColumns, { range: 0, hidden: 0, exact: true });
save('squad.csv', csv(squadRows, ','));
save('squad.html', html(squadRows));
save('league.csv', csv(toRows(clubs.flatMap(([, s]) => s), fullColumns, { range: 0.4, hidden: 0.05, exact: false }), ','));
save('shortlist.csv', csv(toRows(targets, shortColumns, { range: 0.45, hidden: 0.12, exact: false }), ';'));
