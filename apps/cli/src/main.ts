import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { parseArgs } from 'node:util';
import { ATTRIBUTES, FORMATIONS, importTactic, mergeRoles, ROLES, STAT_POSITIONS, STATS, STYLES } from '@fmrl/data';
import {
  AMBITIONS, analyse, analyseCombined, analyseMoneyball, DEFAULT_CONFIG, NO_FILTER, parseDate, parseExport, parseMoney,
  type AnalysisInput, type DataSource, type Player, type Role, type Tactic,
} from '@fmrl/engine';
import { importSummary, renderAnalysis } from './report';

const HELP = `Usage: pnpm cli --squad <file> [options]

  --squad <file>       Your squad export (CSV or HTML). Required.
  --league <file>      League-wide export, used to set the target level.
  --shortlist <file>   Players to recommend from.
  --include-league     Recommend players from the league file too.
  --tactic <name|file> ${FORMATIONS.map((f) => f.id).join(', ')} or an exported tactic JSON. Default 4-2-3-1.
  --style <id>         ${STYLES.map((s) => s.id).join(', ')}. Default: the tactic's own.
  --ambition <level>   ${AMBITIONS.join(', ')}. Default midTable.
  --budget <amount>    Transfer budget, for example 5M.
  --wages <amount>     Weekly wage budget for one signing, for example 20K.
  --date <yyyy-mm-dd>  In-game date, used for contract risk.
  --slots <n>          How many of the neediest slots to detail. Default 3.
  --top <n>            Candidates per slot. Default 5.
  --combined           Rate players on attributes and match stats together.
  --moneyball          Rate players on match stats alone. Needs Minutes and stat columns.
  --json               Print the full analysis as JSON.`;

const fileSource = (path: string): DataSource => ({
  load: async () => ({ fileName: basename(path), text: await readFile(path, 'utf8') }),
});

async function loadPlayers(kind: string, path: string | undefined, log: (s: string) => void): Promise<Player[]> {
  if (path === undefined) return [];
  const { fileName, text } = await fileSource(path).load();
  const { players, report } = parseExport(text, { attributes: ATTRIBUTES, stats: STATS });
  log(importSummary(kind, fileName, players.length, report));
  return players;
}

async function loadTactic(ref: string): Promise<{ tactic: Tactic; roles: Role[] }> {
  const preset = FORMATIONS.find((f) => f.id === ref);
  if (preset) return { tactic: preset, roles: ROLES };
  const result = importTactic(await readFile(ref, 'utf8'), ROLES);
  if (!result.ok) throw new Error(`Cannot use ${ref}:\n${result.problems.join('\n')}`);
  return { tactic: result.tactic, roles: mergeRoles(ROLES, result.customRoles) };
}

function amount(flag: string, raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const value = parseMoney(raw).max;
  if (value === null) throw new Error(`--${flag}: cannot read "${raw}" as an amount`);
  return value;
}

function count(flag: string, raw: string): number {
  if (!/^[1-9]\d*$/.test(raw)) throw new Error(`--${flag} must be a whole number above 0`);
  return Number(raw);
}

function gameDate(raw: string | undefined): string | null {
  if (raw === undefined) return null;
  const date = parseDate(raw);
  if (date === null) throw new Error(`--date: "${raw}" is not a date. Use yyyy-mm-dd.`);
  return date;
}

function oneOf<T extends string>(flag: string, raw: string, options: readonly T[]): T {
  const found = options.find((o) => o === raw);
  if (!found) throw new Error(`--${flag} must be one of: ${options.join(', ')}`);
  return found;
}

const text = { type: 'string' } as const;

async function main(argv: string[]): Promise<void> {
  const { values: v } = parseArgs({
    args: argv.filter((a) => a !== '--'),
    options: {
      squad: text, league: text, shortlist: text, style: text, budget: text, wages: text, date: text,
      tactic: { ...text, default: '4-2-3-1' }, ambition: { ...text, default: 'midTable' },
      slots: { ...text, default: '3' }, top: { ...text, default: '5' },
      combined: { type: 'boolean', default: false }, moneyball: { type: 'boolean', default: false }, 'include-league': { type: 'boolean', default: false },
      json: { type: 'boolean', default: false }, help: { type: 'boolean', default: false },
    },
  });
  if (v.help || v.squad === undefined) {
    console.log(HELP);
    if (!v.help) process.exitCode = 1;
    return;
  }
  const top = count('top', v.top);
  const log = (s: string): void => { if (!v.json) console.log(s); };
  const { tactic, roles } = await loadTactic(v.tactic);
  const styleId = v.style === undefined ? tactic.styleId : oneOf('style', v.style, STYLES.map((s) => s.id));
  const input: AnalysisInput = {
    squad: await loadPlayers('Squad', v.squad, log),
    league: await loadPlayers('League', v.league, log),
    shortlist: await loadPlayers('Shortlist', v.shortlist, log),
    tactic: { ...tactic, styleId }, roles, styles: STYLES,
    ambition: oneOf('ambition', v.ambition, AMBITIONS),
    budget: { transfer: amount('budget', v.budget), weeklyWage: amount('wages', v.wages) },
    gameDate: gameDate(v.date),
    filter: { ...NO_FILTER, includeLeague: v['include-league'] },
    config: { ...DEFAULT_CONFIG, candidates: { ...DEFAULT_CONFIG.candidates, topN: Math.max(top, DEFAULT_CONFIG.candidates.topN) } },
  };
  const result = v.moneyball ? analyseMoneyball(input, STATS, STAT_POSITIONS)
    : v.combined ? analyseCombined(input, STAT_POSITIONS) : analyse(input);
  console.log(v.json ? JSON.stringify(result, null, 2)
    : renderAnalysis(result, [...ATTRIBUTES, ...STATS], count('slots', v.slots), top));
}

main(process.argv.slice(2)).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
