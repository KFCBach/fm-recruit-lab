const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  euro: '€', pound: '£', yen: '¥', ndash: '–', mdash: '—',
};

function codePoint(code: number): string {
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
}

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, body: string) => {
    if (/^#x/i.test(body)) return codePoint(parseInt(body.slice(2), 16));
    if (body.startsWith('#')) return codePoint(Number(body.slice(1)));
    return NAMED[body.toLowerCase()] ?? whole;
  });
}

const cellText = (html: string): string =>
  decodeEntities(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

/** Splits on opening tags, so optional closing tags may be missing. */
const splitOn = (html: string, tag: string): string[] =>
  html.split(new RegExp(`<(?:${tag})(?=[\\s>])[^>]*>`, 'i')).slice(1);

const readRow = (html: string): string[] =>
  splitOn(html.replace(/<\/tr\s*>[\s\S]*$/i, ''), 'td|th')
    .map((c) => cellText(c.replace(/<\/t[dh]\s*>[\s\S]*$/i, '')));

function readTable(html: string): string[][] {
  return splitOn(html.replace(/<\/table\s*>[\s\S]*$/i, ''), 'tr')
    .map(readRow)
    .filter((cells) => cells.some((c) => c !== ''));
}

export const looksLikeHtml = (text: string): boolean => /<table[\s>]/i.test(text);

/** Reads the table with the most rows. No DOM, so it also runs in a worker or on a server. */
export function parseHtmlTable(html: string): string[][] {
  const clean = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, '');
  return splitOn(clean, 'table').map(readTable)
    .reduce<string[][]>((best, t) => (t.length > best.length ? t : best), []);
}
