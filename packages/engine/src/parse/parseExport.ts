import type { AttributeDef, AttributeValue, Money, Player, StatDef } from '../types';
import { isHiddenAttribute, parseAttribute, UNKNOWN_ATTRIBUTE } from './attributes';
import { detectDelimiter, parseCsv, type Delimiter } from './csv';
import { detectDateOrder, parseDate, type DateOrder } from './dates';
import { FIELD_ALIASES, FIELD_LABELS, mapColumns, normaliseHeader, type ColumnMap, type FieldId } from './headers';
import { looksLikeHtml, parseHtmlTable } from './html';
import { parseMoney, parseNumber } from './money';
import { parsePositions } from './positions';

export interface ParseOptions {
  attributes: readonly AttributeDef[];
  stats?: readonly StatDef[];
  /** Overrides date-order detection for contract dates. */
  dateOrder?: DateOrder;
}

export interface ParseReport {
  format: 'csv' | 'html';
  delimiter: Delimiter | null;
  rowCount: number;
  /** Display names, ready to show to the user. */
  missingAttributes: string[];
  missingFields: string[];
  /** Only Moneyball mode needs these. Missing on files imported before it existed. */
  missingStats?: string[];
  unusedHeaders: string[];
  warnings: string[];
}

export interface ParseResult {
  players: Player[];
  report: ParseReport;
}

interface Table { format: 'csv' | 'html'; delimiter: Delimiter | null; rows: string[][] }

function readTable(input: string): Table {
  const text = input.replace(/^\uFEFF/, '');
  if (looksLikeHtml(text)) return { format: 'html', delimiter: null, rows: parseHtmlTable(text) };
  const body = text.replace(/^"?sep=."?\r?\n/i, '');
  const delimiter = detectDelimiter(body);
  return { format: 'csv', delimiter, rows: parseCsv(body, delimiter) };
}

/** Tolerates a few damaged cells, but rejects a text column such as "Pos" holding "D (C)". */
function looksLikeAttributeColumn(rows: readonly string[][], column: number): boolean {
  const filled = rows.map((r) => r[column] ?? '').filter((v) => !isHiddenAttribute(v));
  const valid = filled.filter((v) => parseAttribute(v) !== null).length;
  return valid * 2 >= filled.length;
}

/** FM27 heads both the contract and the loan expiry "Expires". Only players on loan have the second, so most dates wins. */
function fullestDateColumn(headers: readonly string[], rows: readonly string[][], first: number): number {
  const dates = (column: number): number => {
    const cells = rows.map((r) => r[column] ?? '');
    const order = detectDateOrder(cells);
    return cells.filter((v) => parseDate(v, order) !== null).length;
  };
  const same = headers.flatMap((h, i) => (normaliseHeader(h) === normaliseHeader(headers[first]!) ? [i] : []));
  return same.reduce((best, c) => (dates(c) > dates(best) ? c : best), first);
}

const cellReader = (row: readonly string[], map: ColumnMap) => (field: FieldId): string => {
  const column = map.fields[field];
  return column === undefined ? '' : (row[column] ?? '').trim();
};

const NO_CLUB = /^(free agents?|free transfer|no club|without (a )?club|unattached|none|n\/?a)$/i;

/** A blank club counts only if no wage is shown: someone being paid has a club we failed to read. */
function isFreeAgent(club: string | null, hasClubColumn: boolean, wage: Money): boolean {
  if (club !== null) return NO_CLUB.test(club);
  return hasClubColumn && (wage.max ?? 0) === 0;
}

const textOrNull = (raw: string): string | null => (raw === '' || raw === '-' ? null : raw);

function numberOrNull(raw: string): number | null {
  return /^\d+([.,]\d+)?/.test(raw) ? parseNumber(/^\d+([.,]\d+)?/.exec(raw)?.[0] ?? '', true) : null;
}

function readAttributes(
  row: readonly string[], map: ColumnMap, defs: readonly AttributeDef[], onBad: (cell: string) => void,
): Record<string, AttributeValue> {
  const result: Record<string, AttributeValue> = {};
  for (const { id } of defs) {
    const column = map.attributes[id];
    const raw = column === undefined ? '' : (row[column] ?? '');
    const value = parseAttribute(raw);
    if (value === null) onBad(raw);
    result[id] = value ?? { ...UNKNOWN_ATTRIBUTE };
  }
  return result;
}

/** Reads "0.35", "0,35", "45%", "-0.12" and "1,234" minutes. Blank and "-" are left out. */
function readStats(row: readonly string[], map: ColumnMap): Record<string, number> {
  return Object.fromEntries(Object.entries(map.stats).flatMap(([id, column]) => {
    const match = /^([-−]?)(\d[\d.,]*)\s*%?$/.exec((row[column] ?? '').trim());
    if (!match) return [];
    // Only minutes reach the thousands, so a lone comma elsewhere is a decimal comma.
    const value = parseNumber(match[2]!, id !== 'minutes');
    return Number.isFinite(value) ? [[id, match[1] ? -value : value]] : [];
  }));
}

function readPlayer(
  row: readonly string[], map: ColumnMap, defs: readonly AttributeDef[],
  dateOrder: DateOrder, onBad: (cell: string) => void,
): Player | null {
  const cell = cellReader(row, map);
  const name = cell('name');
  if (name === '') return null;
  const age = numberOrNull(cell('age'));
  const club = textOrNull(cell('club'));
  const wage = parseMoney(cell('wage'));
  const freeAgent = isFreeAgent(club, map.fields.club !== undefined, wage);
  return {
    uid: cell('uid') || `${name}|${age ?? ''}|${cell('club')}`,
    name,
    age,
    club: freeAgent ? null : club,
    freeAgent,
    division: textOrNull(cell('division')),
    nationality: textOrNull(cell('nationality')),
    positions: parsePositions(cell('positions')),
    positionsRaw: cell('positions'),
    transferValue: parseMoney(cell('transferValue')),
    wage,
    contractExpiry: parseDate(cell('contractExpiry'), dateOrder),
    interest: textOrNull(cell('interest')),
    averageRating: numberOrNull(cell('averageRating')),
    attributes: readAttributes(row, map, defs, onBad),
    stats: readStats(row, map),
  };
}

function uniqueByUid(players: readonly Player[]): Player[] {
  return [...new Map(players.map((p) => [p.uid, p])).values()];
}

function describeProblems(
  map: ColumnMap, parsed: readonly Player[], unique: number, dataRows: number, bad: readonly string[],
  expiryCells: readonly string[],
): string[] {
  const out: string[] = [];
  if (dataRows === 0) out.push('No player rows were found in this file.');
  if (map.fields.name === undefined) out.push('No "Player" or "Name" column was found, so no players could be read.');
  if (parsed.length > 0 && map.fields.uid === undefined) {
    out.push('No "Unique ID" column: players are matched by name, age and club, which is less reliable.');
  }
  if (parsed.length > unique) out.push(`${parsed.length - unique} duplicate row(s) were merged.`);
  if (bad.length > 0) {
    out.push(`${bad.length} attribute cell(s) could not be read and count as unscouted (for example "${bad[0]}"). `
      + 'Opening the file in Excel can turn ranges into dates.');
  }
  if (map.fields.contractExpiry !== undefined && parsed.length > 0 && parsed.every((p) => p.contractExpiry === null)) {
    const example = expiryCells.find((v) => v.trim() !== '');
    out.push(`The "Expires" column has no readable dates${example ? ` (for example "${example.trim()}")` : ''}. `
      + 'In FM27, add Contract > General > Contract Expiry Date.');
  }
  const noPosition = parsed.filter((p) => p.positions.length === 0).length;
  if (noPosition > 0) out.push(`${noPosition} player(s) have no readable position.`);
  return out;
}

/** Turns an export file into players plus a report of what was missing or unreadable. */
export function parseExport(input: string, options: ParseOptions): ParseResult {
  const { format, delimiter, rows } = readTable(input);
  const [headers = [], ...body] = rows;
  const map = mapColumns(headers, options.attributes, (c) => looksLikeAttributeColumn(body, c), options.stats);
  let expiry = map.fields.contractExpiry;
  if (expiry !== undefined) map.fields.contractExpiry = expiry = fullestDateColumn(headers, body, expiry);
  const expiryCells = expiry === undefined ? [] : body.map((r) => r[expiry] ?? '');
  const dateOrder = options.dateOrder ?? detectDateOrder(expiryCells);
  const bad: string[] = [];
  const parsed = body.flatMap((r) =>
    readPlayer(r, map, options.attributes, dateOrder, (c) => bad.push(c)) ?? []);
  const players = uniqueByUid(parsed);
  return {
    players,
    report: {
      format, delimiter, rowCount: body.length,
      missingAttributes: options.attributes.filter((a) => map.attributes[a.id] === undefined).map((a) => a.name),
      missingFields: (Object.keys(FIELD_ALIASES) as FieldId[])
        // FM27 offers interest only on shortlists, so its absence is normal.
        .filter((f) => f !== 'interest' && map.fields[f] === undefined).map((f) => FIELD_LABELS[f]),
      missingStats: (options.stats ?? []).filter((d) => map.stats[d.id] === undefined).map((d) => d.headers[0]!),
      unusedHeaders: map.unusedHeaders,
      warnings: describeProblems(map, parsed, players.length, body.length, bad, expiryCells),
    },
  };
}
