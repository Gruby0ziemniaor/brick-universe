/** "1 part", "2 parts", "1,250 parts" */
export const count = (k: number, one: string, many = one + 's') => `${k.toLocaleString('en')} ${k === 1 ? one : many}`;
/** lower case without accents, so that "żółty" and "zolty" read the same */
export const fold = (s: string) =>
  s
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC');

/** a word without its ending, so that Polish cases and English plurals meet: zawieszenia, zawieszenie -> zawieszen */
export const stem = (w: string) => (w.length > 7 ? w.slice(0, -2) : w.length > 4 ? w.slice(0, -1) : w);
/** Those that have every word of the question. The first text of each weighs most. What a text says is missing does not count. */
export function rankTexts<T>(l: T[], q: string, texts: (x: T) => string[]): T[] {
  const words = fold(q)
    .split(/[^a-z0-9]+/)
    .filter(w => w.length > 1 || /\d/.test(w))
    .map(stem);
  if (!words.length) return l;
  const clean = (t: string) =>
    ' ' +
    fold(t)
      .replace(/\b(bez|without|no|nie ma|brak)\s+(an? |the )?[a-z]+/g, ' ')
      .replace(/[^a-z0-9]+/g, ' ');
  return l
    .map((x, i) => {
      const l = texts(x).map(clean);
      const hits = words.map(w => l.length - (l.findIndex(t => t.includes(' ' + w)) + 1 || l.length + 1) + 1);
      return { x, i, s: hits.some(h => !h) ? 0 : hits.reduce((n, h) => n + h, 0) };
    })
    .filter(r => r.s)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map(r => r.x);
}
