import type { AttributeDef, StatDef } from '../types';

export type FieldId =
  | 'uid' | 'name' | 'age' | 'club' | 'division' | 'nationality' | 'positions'
  | 'transferValue' | 'wage' | 'contractExpiry' | 'averageRating' | 'interest';

/** Earlier aliases win when a file has several matching columns. */
export const FIELD_ALIASES: Record<FieldId, readonly string[]> = {
  uid: ['Unique ID', 'UID', 'Player ID'],
  name: ['Player', 'Name', 'Player Name'],
  age: ['Age'],
  club: ['Club', 'Team'],
  division: ['Division', 'League'],
  nationality: ['Nation', 'Nationality', 'Nat'],
  positions: ['Position', 'Positions', 'Pos'],
  transferValue: ['Transfer Value', 'Value', 'Estimated Value'],
  wage: ['Wage', 'Salary', 'Wages'],
  contractExpiry: ['Expires', 'Contract Expiry Date', 'Contract Expiry', 'Contract Expires', 'Contract End'],
  averageRating: ['Rating', 'Average Rating', 'Av Rat', 'Avg Rating', 'Average Rating Club'],
  interest: ["Player's Interest"],
};

export const FIELD_LABELS: Record<FieldId, string> = {
  uid: 'Unique ID', name: 'Player', age: 'Age', club: 'Club', division: 'Division',
  nationality: 'Nation', positions: 'Position', transferValue: 'Transfer Value', wage: 'Wage',
  contractExpiry: 'Expires', averageRating: 'Rating', interest: "Player's Interest",
};

/** Case, spaces and dashes are ignored. "%" and "/" are kept: "Pas %" is not "Pas". */
export const normaliseHeader = (header: string): string =>
  header.toLowerCase().replace(/[^a-z0-9%/]/g, '');

export interface ColumnMap {
  fields: Partial<Record<FieldId, number>>;
  attributes: Record<string, number>;
  stats: Record<string, number>;
  unusedHeaders: string[];
}

export type ColumnCheck = (column: number) => boolean;

function findColumn(
  headers: readonly string[],
  aliases: readonly string[],
  accept: ColumnCheck,
): number | undefined {
  for (const alias of aliases) {
    const wanted = normaliseHeader(alias);
    const column = headers.findIndex((h, i) => h === wanted && accept(i));
    if (column >= 0) return column;
  }
  return undefined;
}

/**
 * Maps headers to fields and attributes by name. Short forms are ambiguous ("Pos" is Positioning
 * or Position, "Nat" is Natural Fitness or Nation), so attribute columns must also look numeric.
 */
export function mapColumns(
  rawHeaders: readonly string[],
  attributes: readonly AttributeDef[],
  looksLikeAttribute: ColumnCheck,
  stats: readonly StatDef[] = [],
): ColumnMap {
  const headers = rawHeaders.map(normaliseHeader);
  const taken = new Set<number>();
  const map: ColumnMap = { fields: {}, attributes: {}, stats: {}, unusedHeaders: [] };

  for (const def of attributes) {
    const column = findColumn(headers, [def.name, ...def.aliases, def.short], looksLikeAttribute);
    if (column === undefined) continue;
    map.attributes[def.id] = column;
    taken.add(column);
  }
  for (const field of Object.keys(FIELD_ALIASES) as FieldId[]) {
    const column = findColumn(headers, FIELD_ALIASES[field], (i) => !taken.has(i));
    if (column === undefined) continue;
    map.fields[field] = column;
    taken.add(column);
  }
  for (const def of stats) {
    const column = findColumn(headers, def.headers, (i) => !taken.has(i));
    if (column === undefined) continue;
    map.stats[def.id] = column;
    taken.add(column);
  }
  map.unusedHeaders = rawHeaders.filter((h, i) => h.trim() !== '' && !taken.has(i));
  return map;
}
