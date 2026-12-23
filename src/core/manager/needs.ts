/**
 * What a project has to meet, as its owner said it: at most so many parts, so heavy, so expensive, so long, or anything in words.
 * The numbers are checked against the model; what is only words is kept and shown, never claimed to be fulfilled.
 */
import { fold } from '../text.ts';

export type NeedKind = 'parts' | 'mass' | 'price' | 'length' | 'width' | 'height' | 'speed' | 'colour' | 'note';
export interface Need {
  id: number;
  kind: NeedKind;
  max?: number;
  min?: number;
  /** ISO code for a price */ currency?: string;
  /** LDraw code */ colour?: number;
  /** as it was said */ text: string;
}
/** what the numbers are compared with; units g, cm, m/s */
export interface Facts {
  parts: number;
  mass: number;
  size: { length: number; width: number; height: number };
  price?: { value: number; currency: string };
  speed?: number;
  colour?: number;
}
const N = '(\\d+(?:[ .,]\\d{3}(?!\\d))*(?:[.,]\\d+)?)';
const num = (s: string) => parseFloat(s.replace(/[ .,](?=\d{3}(\D|$))/g, '').replace(',', '.'));
const UP =
    '(?:at most|no more than|not more than|max(?:imum|imal\\w*|\\.)?|maks\\w*\\.?|up to|under|below|less than|nie wiecej niz|najwyzej|do|ponizej|mniej niz|limit)',
  DOWN = '(?:at least|no less than|min(?:imum|imal\\w*|\\.)?|more than|over|co najmniej|przynajmniej|ponad|wiecej niz|powyzej)';
const UNITS: [NeedKind, string, (v: number, u: string) => number][] = [
  ['parts', '(parts?|bricks?|pieces|klock\\w*|czesc\\w*|elemen\\w*)', v => v],
  ['mass', '(kg|kilo\\w*|g|gram\\w*|dag|deko)', (v, u) => (/^k/.test(u) ? v * 1000 : /^d/.test(u) ? v * 10 : v)],
  ['price', '(zl\\w*|pln|eur\\w*|€|\\$|usd|dolar\\w*|dollars?|gbp|£)', v => v],
  ['speed', '(km/h|m/s)', (v, u) => (u === 'km/h' ? v / 3.6 : v)],
  [
    'length',
    '(cm|mm|m|studs?|wypust\\w*|centymetr\\w*)',
    (v, u) => (u === 'mm' ? v / 10 : u === 'm' ? v * 100 : /^(stud|wyp)/.test(u) ? v * 0.8 : v),
  ],
];
const currencyOf = (u: string) => (/^(zl|pln)/.test(u) ? 'PLN' : /^(eur|€)/.test(u) ? 'EUR' : /^(gbp|£)/.test(u) ? 'GBP' : 'USD');

/** limits named in a sentence; a plain number of parts ("500 klocków") is a limit too when `loose` */
export function readNeeds(text: string): Omit<Need, 'id'>[] {
  const t = fold(text);
  const out: Omit<Need, 'id'>[] = [];
  const used: [number, number][] = [];
  for (const [kind, unit, to] of UNITS) {
    const rx = new RegExp(`(?:(${UP})|(${DOWN})) (?:about |okolo |ok\\.? )?${N} ?${unit}(?![\\p{L}/])`, 'gu');
    for (const m of t.matchAll(rx)) {
      if (used.some(([a, b]) => m.index < b && m.index + m[0].length > a)) continue;
      used.push([m.index, m.index + m[0].length]);
      const v = to(num(m[3]), m[4]);
      let k = kind;
      if (kind === 'length') {
        const around = t.slice(Math.max(0, m.index - 22), m.index) + '|' + t.slice(m.index + m[0].length, m.index + m[0].length + 14);
        if (/szer|wide|width/.test(around)) k = 'width';
        else if (/wys|high|tall|height/.test(around)) k = 'height';
      }
      out.push({
        kind: k,
        ...(m[1] ? { max: v } : { min: v }),
        ...(k === 'price' ? { currency: currencyOf(m[4]) } : {}),
        text: text.trim(),
      });
    }
  }
  return out;
}
export interface NeedState {
  state: 'ok' | 'bad' | 'unknown';
  /** the need in words, with its number */ title: string;
  text: string;
}
const kg = (g: number) => (g < 1000 ? `${Math.round(g)} g` : `${(g / 1000).toFixed(2)} kg`);
const SHOW: Record<Exclude<NeedKind, 'note' | 'colour'>, [string, (v: number, c?: string) => string]> = {
  parts: ['parts', v => v.toLocaleString('en')],
  mass: ['weight', kg],
  price: ['price', (v, c) => `${v.toFixed(0)} ${c}`],
  length: ['length', v => `${v.toFixed(1)} cm`],
  width: ['width', v => `${v.toFixed(1)} cm`],
  height: ['height', v => `${v.toFixed(1)} cm`],
  speed: ['speed', v => `${v.toFixed(2)} m/s`],
};
export function checkNeed(n: Need, f: Facts, colourName: (c: number) => string = String): NeedState {
  if (n.kind === 'note') return { state: 'unknown', title: n.text, text: 'Noted. This cannot be checked by measuring.' };
  if (n.kind === 'colour')
    return {
      state: f.colour === undefined ? 'unknown' : f.colour === n.colour ? 'ok' : 'bad',
      title: `Main colour: ${colourName(n.colour!)}`,
      text: f.colour === undefined ? 'Nothing to measure yet.' : `Now: ${colourName(f.colour)}`,
    };
  const [word, show] = SHOW[n.kind];
  const limit = n.max ?? n.min!;
  const title = `${word[0].toUpperCase() + word.slice(1)}: ${n.max !== undefined ? 'at most' : 'at least'} ${show(limit, n.currency)}`;
  const now =
    n.kind === 'parts'
      ? f.parts
      : n.kind === 'mass'
        ? f.mass
        : n.kind === 'speed'
          ? f.speed
          : n.kind === 'price'
            ? f.price?.currency === n.currency
              ? f.price?.value
              : undefined
            : f.size[n.kind];
  if (now === undefined || !f.parts) return { state: 'unknown', title, text: 'Nothing to measure yet.' };
  const good = n.max !== undefined ? now <= n.max : now >= n.min!;
  return { state: good ? 'ok' : 'bad', title, text: `Now: ${show(now, n.currency)}` };
}
/** the same kind of limit replaces the older one; a note is added unless it is there already */
export function addNeeds(old: Need[], more: Omit<Need, 'id'>[]): Need[] {
  let id = Math.max(0, ...old.map(n => n.id));
  const out = [...old];
  for (const m of more) {
    const i = out.findIndex(o =>
      m.kind === 'note'
        ? o.kind === 'note' && fold(o.text) === fold(m.text)
        : o.kind === m.kind && (o.max === undefined) === (m.max === undefined),
    );
    const n = { ...m, id: ++id };
    if (i < 0) out.push(n);
    else out[i] = { ...n, id: out[i].id };
  }
  return out;
}
