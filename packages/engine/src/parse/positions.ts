import { SLOTS, type Slot } from '../types';

const LINES: Record<string, Partial<Record<'L' | 'C' | 'R', Slot>>> = {
  D: { L: 'DL', C: 'DC', R: 'DR' },
  WB: { L: 'WBL', R: 'WBR' },
  M: { L: 'ML', C: 'MC', R: 'MR' },
  AM: { L: 'AML', C: 'AMC', R: 'AMR' },
};
const SINGLE: Record<string, Slot> = { GK: 'GK', SW: 'DC', DM: 'DM', ST: 'ST', S: 'ST', F: 'ST' };
const GROUP = /([A-Z]+(?:\s*\/\s*[A-Z]+)*)\s*(?:\(([^)]*)\))?/g;

function expand(line: string, sides: string): Slot[] {
  const direct = SLOTS.find((s) => s === line);
  if (direct) return [direct];
  const single = SINGLE[line];
  if (single) return [single];
  const options = LINES[line];
  if (!options) return [];
  const wanted = (['L', 'C', 'R'] as const).filter((side) => sides.includes(side));
  const chosen = wanted.length > 0 ? wanted : (['C', 'L', 'R'] as const).filter((s) => options.C ? s === 'C' : true);
  return chosen.flatMap((side) => options[side] ?? []);
}

/** "D (RC), DM, AM (C)" or "D/WB (R)" -> slots, in pitch order without duplicates. */
export function parsePositions(raw: string): Slot[] {
  const found = new Set<Slot>();
  for (const [, lines = '', sides = ''] of raw.toUpperCase().matchAll(GROUP)) {
    for (const line of lines.split('/')) expand(line.trim(), sides).forEach((s) => found.add(s));
  }
  return SLOTS.filter((s) => found.has(s));
}
