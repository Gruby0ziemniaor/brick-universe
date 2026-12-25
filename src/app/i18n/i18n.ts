/**
 * Texts are written in English in the program. When the language is Polish, every text is looked up on its way to the screen
 * (see jsx-runtime.ts), so screens and the engine need not know about languages. What is not found stays English.
 */
export type Lang = 'en' | 'pl';
export let lang: Lang = 'en';
interface Rule {
  rx: RegExp;
  /** which place each captured piece belongs to */ at: number[];
  to: string;
  size: number;
  /** its own words hold a colon */ colon: boolean;
  /** its own words end with a colon: it is a heading itself */ heading: boolean;
}
let exact = new Map<string, string>(),
  loose = new Map<string, string>(),
  rules: Rule[] = [],
  nouns = new Map<string, [string, string, string]>();
/** names that follow a pattern: parts and colours */
let names: ((s: string) => string | null)[] = [];
const cache = new Map<string, string>();

export function pluralPl(n: number): 0 | 1 | 2 {
  if (!Number.isInteger(n)) return 1; // 1,5 koła
  const a = Math.abs(n),
    t = a % 10,
    h = a % 100;
  return a === 1 ? 0 : t >= 2 && t <= 4 && (h < 12 || h > 14) ? 1 : 2;
}
/** the number a text ends with: “Check the connections: 1,449” */
const numberOf = (s: string) => parseFloat(/\d[\d.,]*(?=\D*$)/.exec(s)?.[0].replace(/,(?=\d{3})/g, '') ?? '');
/** 1,957.5 becomes 1 957,5 */
export const digits = (s: string) =>
  s.replace(/(?<![\d.])(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+\.\d+)(?!\.?\d)/g, m => m.replace(/,/g, '\u00a0').replace('.', ','));

export function parse(text: string): [string, string][] {
  return text.split('\n').flatMap(l => {
    const i = l.indexOf(' => ');
    return i < 0 ? [] : [[l.slice(0, i), l.slice(i + 4)] as [string, string]];
  });
}
export function load(
  l: Lang,
  texts: [string, string][] = [],
  words: Record<string, string> = {},
  n: Record<string, [string, string, string]> = {},
  named: ((s: string) => string | null)[] = [],
) {
  lang = l;
  cache.clear();
  exact = new Map();
  loose = new Map();
  rules = [];
  names = named;
  nouns = new Map(Object.entries(n));
  // the lines of a list are shown without their dash
  const lines = texts.flatMap(([a, b]) => (a.startsWith('- ') && b.startsWith('- ') ? [[a.slice(2), b.slice(2)] as [string, string]] : []));
  for (const [en, to] of [...Object.entries(words), ...texts, ...lines]) {
    if (/\{\d+\}/.test(en)) {
      const at: number[] = [];
      const src = en
        .split(/(\{\d+\})/)
        .map(x => {
          const m = /^\{(\d+)\}$/.exec(x);
          if (!m) return x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          at.push(+m[1]);
          return '([^]*?)';
        })
        .join('');
      rules.push({
        rx: new RegExp(`^${src}$`),
        at,
        to,
        size: en.replace(/\{\d+\}/g, '').length,
        colon: en.includes(':'),
        heading: en.endsWith(':'),
      });
    } else {
      exact.set(en, to);
      if (!loose.has(en.toLowerCase())) loose.set(en.toLowerCase(), to);
    }
  }
  // the one with the most fixed text says most about what is meant
  rules.sort((a, b) => b.size - a.size);
}
const low = (s: string) => (/^[A-ZŻŹĆĄŚĘŁÓŃ]([a-zżźćąśęłóń]| [a-z])/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

function word(s: string): string | null {
  const e = exact.get(s);
  if (e !== undefined) return e;
  const l = loose.get(s.toLowerCase());
  if (l !== undefined) return /^[a-z]/.test(s) ? low(l) : l;
  const m = /^([\d,.]+) ([a-z][a-z ]*)$/.exec(s);
  if (m) {
    const w =
      nouns.get(m[2]) ??
      nouns.get(m[2].replace(/ies$/, 'y')) ??
      nouns.get(m[2].replace(/teeth$/, 'tooth')) ??
      nouns.get(m[2].replace(/s$/, ''));
    if (w) return `${digits(m[1])} ${w[pluralPl(numberOf(m[1]))]}`;
  }
  return null;
}
const CUT = /((?<=[.!?:])\s+(?=[A-Z“(\d-]))/;
const SENTENCES = /[.!?]\s+[A-Z“(\d]/;
/** `strict`: what stands for {0} may not run over the end of a sentence */
function whole(s: string, depth: number, strict = false): string | null {
  const w = word(s);
  if (w !== null) return w;
  if (depth > 5) return null;
  const find = (t: string) => {
    for (const r of rules) {
      const m = r.rx.exec(t);
      // a rule of few fixed letters, such as “{0} of {1}”, must not take a heading together with the sentence behind it
      if (
        m &&
        !(
          strict &&
          m
            .slice(1)
            .some(
              x =>
                SENTENCES.test(x) || (r.size < 9 && (/: [A-Z]/.test(x) || (!r.colon && /: /.test(x)) || (!r.heading && / .*:$/.test(s)))),
            )
        )
      )
        return { r, m };
    }
  };
  // a title is also used as a sentence, with a full stop behind it, or as a heading in front of a text
  const bare = /[^.:][.:]$/.test(s) ? s.slice(0, -1) : '';
  const same = bare && word(bare);
  if (same) return same + s.at(-1);
  let hit = find(s),
    end = '';
  const other = bare ? find(bare) : undefined;
  if (other && other.r.size > (hit?.r.size ?? 0)) {
    hit = other;
    end = s.at(-1)!;
  }
  if (hit) {
    const { r, m } = hit;
    const v: string[] = [];
    r.at.forEach((k, i) => (v[k] = m[i + 1]));
    return (
      r.to.replace(/\{(\d+)(?:\|([^|}]*)\|([^|}]*)\|([^|}]*))?\}/g, (_, k, a, b, c) =>
        a === undefined ? piece(v[+k] ?? '', depth + 1) : [a, b, c][pluralPl(numberOf(v[+k] ?? '0'))],
      ) + end
    );
  }
  for (const f of names) {
    const x = f(s);
    if (x) return x;
  }
  // “undo build a car”: the same text with a small letter
  if (/^[a-z]+ /.test(s)) {
    const x = whole(s[0].toUpperCase() + s.slice(1), 5);
    if (x) return low(x);
  }
  return null;
}
/** a text, or several of them behind one another */
function piece(s: string, depth: number): string {
  const [, a, t, b] = /^(\s*)([^]*?)(\s*)$/.exec(s)!;
  if (!/[A-Za-z]/.test(t)) return digits(s);
  const all = whole(t, depth, true);
  if (all !== null) return a + all + b;
  if (depth < 5) {
    const lines = t.split(/(\n)/);
    if (lines.length > 1) return a + lines.map((x, i) => (i % 2 ? x : piece(x, depth + 1))).join('') + b;
    if (t.startsWith('- ')) return a + '- ' + piece(t.slice(2), depth + 1) + b;
    // sentence by sentence, where two that belong together are looked up together
    const parts = t.split(CUT);
    if (parts.length > 1) {
      const out: [string, string | null][] = [];
      for (let i = 0; i < parts.length;) {
        let j = parts.length,
          x: string | null = null;
        for (; j > i + 1; j -= 2) if (j - i < parts.length && (x = whole(parts.slice(i, j).join(''), depth + 1, true)) !== null) break;
        x ??= /[A-Za-z]/.test(parts[i]) ? whole(parts[i], depth + 1) : digits(parts[i]);
        out.push([parts[i], x]);
        if (parts[j]) out.push([parts[j], parts[j]]);
        i = j + 1;
      }
      const free = out.some(x => x[1] === null) ? whole(t, depth) : null;
      return a + (free ?? out.map(([en, x]) => x ?? piece(en, depth + 1)).join('')) + b;
    }
    // a list is translated as a whole or not at all: “Stripes, Left” is the name of a part
    const l = t.split(/(, |; | · | \/ )/).map((x, i) => (i % 2 || !/[A-Za-z]{2}/.test(x) ? digits(x) : whole(x, depth + 1)));
    if (l.length > 1 && l.every(x => x !== null)) return a + l.join('') + b;
  }
  return a + (/[A-Za-z]{4}/.test(t) ? t : digits(t)) + b;
}
/** the text in the chosen language */
export function tr(s: string): string {
  if (lang === 'en' || !s) return s;
  let r = cache.get(s);
  if (r === undefined) {
    r = piece(s, 0);
    if (cache.size > 6000) cache.clear();
    cache.set(s, r);
  }
  return r;
}
export const locale = () => (lang === 'pl' ? 'pl-PL' : 'en-GB');
/** the setting, or what the computer speaks */
export const choose = (setting: string | undefined, spoken = globalThis.navigator?.language ?? 'en'): Lang =>
  setting === 'pl' || setting === 'en' ? setting : spoken.toLowerCase().startsWith('pl') ? 'pl' : 'en';
export async function setLanguage(l: Lang) {
  if (l === 'en') load('en');
  else {
    const { polish } = await import('./pl.ts');
    polish();
  }
  if (globalThis.document) document.documentElement.lang = l;
}
