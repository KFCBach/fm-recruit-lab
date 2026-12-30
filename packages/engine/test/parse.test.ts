import { describe, expect, it } from 'vitest';
import { parseAttribute, parseDate, parseExport, parseMoney, parsePositions, monthsBetween, weeklyWage } from '../src';
import { detectDelimiter, parseCsv } from '../src/parse/csv';
import { detectDateOrder } from '../src/parse/dates';
import { decodeEntities, parseHtmlTable } from '../src/parse/html';
import { attr, exact, range } from './helpers';

const unknown = { low: 1, high: 20, known: false };

describe('parseAttribute', () => {
  it.each([['14', exact(14)], ['9-11', range(9, 11)], ['9 – 11', range(9, 11)], ['11-9', range(9, 11)]])('%s', (raw, want) =>
    expect(parseAttribute(raw)).toEqual(want));
  it.each(['', '-', ' ', '?', 'N/A'])('hidden: "%s"', (raw) => expect(parseAttribute(raw)).toEqual(unknown));
  it.each(['0', '21', '11-Sep', 'D (C)', '3.5'])('rejects "%s"', (raw) => expect(parseAttribute(raw)).toBeNull());
});

describe('parseMoney', () => {
  it.each([
    ['€1.5M - €3.1M', 1_500_000, 3_100_000, '€', null],
    ['€300K p/w', 300_000, 300_000, '€', 'week'],
    ['£12,500 p/w', 12_500, 12_500, '£', 'week'],
    ['1,5M € - 3,1M €', 1_500_000, 3_100_000, '€', null],
    ['€1.250.000', 1_250_000, 1_250_000, '€', null],
    ['$1,234.50', 1235, 1235, '$', null],
    ['€1.5 - 3M', 1_500_000, 3_000_000, '€', null],
    ['€500 - €1.5K', 500, 1500, '€', null],
    ['R$2M', 2_000_000, 2_000_000, 'R$', null],
    ['25M kr', 25_000_000, 25_000_000, 'kr', null],
    ['CHF 1.2B', 1_200_000_000, 1_200_000_000, 'CHF', null],
    ['€2.6M p/a', 2_600_000, 2_600_000, '€', 'year'],
    ['€0', 0, 0, '€', null],
  ])('%s', (raw, min, max, currency, period) =>
    expect(parseMoney(raw)).toEqual({ raw, kind: 'amount', min, max, currency, period }));
  it('keeps text without a price', () => {
    expect(parseMoney('Not for Sale')).toMatchObject({ kind: 'notForSale', min: null, raw: 'Not for Sale' });
    expect(parseMoney('Unknown')).toMatchObject({ kind: 'unknown', max: null });
    expect(parseMoney('-').kind).toBe('unknown');
    expect(parseMoney('Free Transfer')).toMatchObject({ kind: 'amount', max: 0 });
  });
  it('converts wages to weekly', () => {
    expect(weeklyWage(parseMoney('€2.6M p/a'))).toBe(50_000);
    expect(weeklyWage(parseMoney('€5K'))).toBe(5_000);
    expect(weeklyWage(parseMoney(''))).toBeNull();
  });
});

describe('parsePositions', () => {
  it.each([
    ['D (RC), DM, AM (C)', ['DC', 'DR', 'DM', 'AMC']],
    ['D/WB (R)', ['DR', 'WBR']],
    ['D/WB/M (L)', ['DL', 'WBL', 'ML']],
    ['M/AM (RLC)', ['ML', 'MC', 'MR', 'AML', 'AMC', 'AMR']],
    ['GK / D (RC), DM', ['GK', 'DC', 'DR', 'DM']],
    ['ST (C)', ['ST']], ['ST', ['ST']], ['gk', ['GK']], ['AML, MC', ['MC', 'AML']], ['', []], ['-', []],
  ])('%s', (raw, want) => expect(parsePositions(raw)).toEqual(want));
});

describe('dates', () => {
  it('reads day-first, month-first and ISO', () => {
    expect(parseDate('30/6/2027')).toBe('2027-06-30');
    expect(parseDate('6/30/2027', 'mdy')).toBe('2027-06-30');
    expect(parseDate('30.06.2027')).toBe('2027-06-30');
    expect(parseDate('2027-01-10')).toBe('2027-01-10');
  });
  it('rejects impossible and missing dates', () => {
    expect(parseDate('31/2/2027')).toBeNull();
    expect(parseDate('N/A')).toBeNull();
  });
  it('detects the order from the whole column', () => {
    expect(detectDateOrder(['1/6/2027', '6/30/2028'])).toBe('mdy');
    expect(detectDateOrder(['1/6/2027'])).toBe('dmy');
  });
  it('counts months', () => {
    expect(monthsBetween('2027-01-30', '2028-01-30')).toBe(12);
    expect(monthsBetween('2027-06-01', '2027-05-01')).toBe(-1);
  });
});

describe('csv', () => {
  it('ignores delimiters inside quotes when detecting', () => expect(detectDelimiter('"a,b,c";d;e\n1,2,3')).toBe(';'));
  it('reads quotes, doubled quotes, line breaks and CRLF', () =>
    expect(parseCsv('a,b\r\n"x, ""y""","1\n2"\r\n\r\nlast,', ',')).toEqual([['a', 'b'], ['x, "y"', '1\n2'], ['last', '']]));
});

describe('html', () => {
  it('decodes entities once', () => expect(decodeEntities('&euro;1 &amp;lt; &#39;&#x27; &nope;')).toBe("€1 &lt; '' &nope;"));
  it('takes the largest table and survives missing end tags', () =>
    expect(parseHtmlTable('<table><tr><td>x</table><TABLE border=1><thead><tr><th>A<th>B</tr></thead><tr><td><b>1</b></td><td></td></tr></TABLE>'))
      .toEqual([['A', 'B'], ['1', '']]));
});

describe('parseExport', () => {
  const attributes = [
    attr('acceleration', 'Acceleration', 'Acc'), attr('positioning', 'Positioning', 'Pos'),
    attr('passing', 'Passing', 'Pas'), attr('naturalFitness', 'Natural Fitness', 'Nat'), attr('teamwork', 'Teamwork', 'Tea'),
  ];
  const parse = (text: string) => parseExport(text, { attributes });

  it('strips the BOM and maps headers in any order and case', () => {
    const { players, report } = parse('\uFEFFTEAM WORK;acceleration;Player;Unique ID;Position\n12;9-11;Ann;7;D (C)');
    expect(players[0]).toMatchObject({ uid: '7', name: 'Ann', positions: ['DC'] });
    expect(players[0]?.attributes).toMatchObject({ teamwork: exact(12), acceleration: range(9, 11), passing: unknown });
    expect(report.delimiter).toBe(';');
    expect(report.missingAttributes).toEqual(['Positioning', 'Passing', 'Natural Fitness']);
    expect(report.missingFields).toContain('Wage');
  });
  it('tells Pos and Nat apart by their content', () => {
    const p = parse('Name,UID,Pos,Nat\nA,1,D (C),GER\nB,2,ST,ESP').players[0];
    expect(p).toMatchObject({ positions: ['DC'], nationality: 'GER' });
    expect(p?.attributes.positioning).toEqual(unknown);
    const q = parse('Name,UID,Position,Pos,Nat\nA,1,DM,14,8').players[0];
    expect(q).toMatchObject({ positions: ['DM'], attributes: { positioning: exact(14), naturalFitness: exact(8) } });
  });
  it('does not read "Pas %" as Passing', () =>
    expect(parse('Name,UID,Pas %\nA,1,12').report.missingAttributes).toContain('Passing'));
  it("reads Player's Interest and does not report it missing", () => {
    expect(parse("Name,UID,Player's Interest\nA,1,Very Interested\nB,2,").players.map((p) => p.interest)).toEqual(['Very Interested', null]);
    expect(parse('Name,UID\nA,1').report.missingFields).not.toContain("Player's Interest");
  });
  it('reads contract dates when the loan Expires column comes first, and warns when none are readable', () => {
    const { players, report } = parse('Player,Unique ID,Expires,Expires\nA,1,N/A,30/6/2027\nB,2,31/5/2027,30/6/2028');
    expect(players.map((p) => p.contractExpiry)).toEqual(['2027-06-30', '2028-06-30']);
    expect(report.warnings.join()).not.toContain('no readable dates');
    expect(parse('Player,Unique ID,Expires\nA,1,\nB,2,N/A').report.warnings.join()).toContain('no readable dates (for example "N/A")');
  });
  it('uses the first of the two Expires and Nation columns', () =>
    expect(parse('Player,Unique ID,Nation,Expires,Nation,Expires\nA,1,GER,30/6/2027,Germany,30/6/2026').players[0])
      .toMatchObject({ contractExpiry: '2027-06-30', nationality: 'GER' }));
  it('reports unreadable cells, duplicates and missing ids', () => {
    const warnings = parse('Name,UID,Passing\nA,1,11-Sep\nB,2,12\nB,2,12').report.warnings.join(' ');
    expect(warnings).toContain('"11-Sep"');
    expect(warnings).toContain('1 duplicate row');
    const noId = parse('Name,Age,Club\nA,20,X');
    expect(noId.players[0]?.uid).toBe('A|20|X');
    expect(noId.report.warnings.join(' ')).toContain('Unique ID');
  });
  it('recognises free agents', () => {
    const free = (club: string, wage: string) => parse(`Name,UID,Club,Wage\nA,1,${club},${wage}`).players[0];
    for (const club of ['', '-', 'Free Agent', 'No Club', 'Unattached']) expect(free(club, '-')).toMatchObject({ freeAgent: true, club: null });
    expect(free('Free Agent', '€2K p/w')?.freeAgent).toBe(true);
    expect(free('', '€2K p/w')?.freeAgent).toBe(false);
    expect(free('Freeport Town', '-')).toMatchObject({ freeAgent: false, club: 'Freeport Town' });
    expect(parse('Name,UID\nA,1').players[0]?.freeAgent).toBe(false);
  });
  it('explains empty and unrelated files', () => {
    expect(parse('').report.warnings.length).toBeGreaterThan(0);
    expect(parse('foo,bar\n1,2').players).toEqual([]);
  });
});
