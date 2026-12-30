import { profileText, type Analysis, type Candidate, type Money, type ParseReport, type SlotReport } from '@fmrl/engine';

const num = (n: number): string => n.toFixed(1);
const money = (m: Money): string => m.raw || 'unknown';

export function table(rows: readonly (readonly string[])[]): string {
  const widths = (rows[0] ?? []).map((_, c) => Math.max(...rows.map((r) => (r[c] ?? '').length)));
  return rows.map((r) => r.map((cell, c) => cell.padEnd(widths[c] ?? 0)).join('  ').trimEnd()).join('\n');
}

export function importSummary(kind: string, file: string, players: number, report: ParseReport): string {
  const lines = [`${kind}: ${players} players from ${file} (${report.format}${report.delimiter ? `, "${report.delimiter}"` : ''})`];
  if (report.missingAttributes.length > 0) lines.push(`  Missing attributes: ${report.missingAttributes.join(', ')}`);
  if (report.missingFields.length > 0) lines.push(`  Missing columns: ${report.missingFields.join(', ')}`);
  return [...lines, ...report.warnings.map((w) => `  Warning: ${w}`)].join('\n');
}

const xiRow = ({ slot, depth, need }: SlotReport): string[] => [
  slot.id, slot.ipRole.name, slot.oopRole.name,
  depth.starter ? `${depth.starter.player.name} (${depth.starter.player.age ?? '?'})` : 'nobody',
  num(depth.starter?.fit.mid ?? 0), num(need.target),
  depth.backups[0] ? `${depth.backups[0].player.name} ${num(depth.backups[0].fit.mid)}` : 'nobody',
];

const needRow = ({ slot, need }: SlotReport, rank: number): string[] =>
  [`${rank + 1}`, slot.id, ...[need.total, need.starterGap, need.backupGap, need.ageRisk, need.contractRisk].map(num)];

const candidateRow = (c: Candidate): string[] => [
  c.player.name, `${c.player.age ?? '?'}`, c.player.freeAgent ? 'Free agent' : c.player.club ?? '-', num(c.fit.mid), `${num(c.fit.low)}-${num(c.fit.high)}`,
  (c.deltaXI > 0 ? '+' : '') + num(c.deltaXI), num(c.score), c.player.freeAgent ? 'no fee' : money(c.player.transferValue),
  c.player.freeAgent && !c.player.wage.max ? 'to negotiate' : money(c.player.wage), c.flags.join(', '),
];

const CANDIDATE_HEAD = ['Player', 'Age', 'Club', 'Fit', 'Range', 'XI change', 'Score', 'Value', 'Wage', 'Flags'];

function slotSection(slot: SlotReport, attributes: readonly { id: string; name: string }[], top: number): string {
  const { starters, depth } = slot.candidates;
  const list = (title: string, items: readonly Candidate[]): string =>
    items.length === 0 ? `${title}: none` : `${title}:\n${table([CANDIDATE_HEAD, ...items.slice(0, top).map(candidateRow)])}`;
  return [
    `--- ${slot.slot.id} (need ${num(slot.need.total)}) ---`,
    profileText(slot.profile, slot.slot.ipSlot, attributes) + (slot.profile.reachable ? '' : '\n(even the best values here would not reach the target)'),
    '', list('Would start', starters), ...(starters.length < top ? [list('Better backups', depth)] : []),
  ].join('\n');
}

export function renderAnalysis(a: Analysis, attributes: readonly { id: string; name: string }[], slotCount: number, top: number): string {
  const ranked = a.needRanking.flatMap((id) => a.slots.find((s) => s.slot.id === id) ?? []);
  return [
    ...a.warnings.map((w) => `Note: ${w}`),
    `\nBEST XI (average fit ${num(a.xiAverage)})`,
    table([['Slot', 'In possession', 'Out of possession', 'Starter', 'Fit', 'Target', 'Backup'], ...a.slots.map(xiRow)]),
    '\nNEEDS',
    table([['#', 'Slot', 'Need', 'Starter gap', 'Backup gap', 'Age', 'Contract'], ...ranked.map(needRow)]),
    '\nRECRUITMENT',
    ...ranked.slice(0, slotCount).map((s) => `${slotSection(s, attributes, top)}\n`),
  ].join('\n');
}
