/** The parts list: one lot per part and colour, with its price and where that price comes from. */
import type { PartDef } from '../parts/library.ts';
import colors from '../parts/colors.json' with { type: 'json' };
import { estimate, RATE, rarity, type Currency, type Rarity } from './estimate.ts';
import { BL_COLOR } from './bricklink.ts';

/** One price for one part in one colour. `estimate` is worked out offline, `yours` was typed in, the others were read from that service at the given time. */
export interface Price {
  unit: number;
  currency: Currency;
  source: 'estimate' | 'yours' | 'bricklink';
  at?: number;
  /** pieces and shops on offer */ available?: number;
  shops?: number;
  lowest?: number;
}
export interface Fact {
  exists?: boolean;
  elements?: string[];
  years?: [number, number];
  sets?: number;
  at: number;
}
export interface Lot {
  key: string;
  part: string;
  name: string;
  cat: string;
  color: number;
  colorName: string;
  qty: number;
  mass: number;
  price: Price;
  rarity: Rarity;
  certified: boolean;
  custom?: boolean;
  legoColor?: number;
  blColor?: number;
  ids: number[];
  fact?: Fact;
}
export interface Costs {
  total: number;
  currency: Currency;
  bySource: Record<Price['source'], { lots: number; pieces: number; total: number }>;
  short: Lot[];
}
const COLOR = new Map((colors as { code: number; name: string; lego?: number }[]).map(c => [c.code, c]));
export const lotKey = (part: string, color: number) => `${part}|${color}`;
export function partsList(
  bricks: Iterable<{ id: number; part: string; color: number }>,
  get: (id: string) => PartDef | undefined,
  o: { currency?: Currency; known?: Record<string, Price>; facts?: Record<string, Fact> } = {},
): Lot[] {
  const cur = o.currency ?? 'EUR';
  const m = new Map<string, Lot>();
  for (const b of bricks) {
    const def = get(b.part);
    if (!def) continue;
    const k = lotKey(def.id, b.color);
    let l = m.get(k);
    if (!l) {
      const c = COLOR.get(b.color);
      const own = o.known?.[k];
      m.set(
        k,
        (l = {
          key: k,
          part: def.id,
          name: def.name,
          cat: def.cat,
          color: b.color,
          colorName: c?.name ?? `Colour ${b.color}`,
          qty: 0,
          mass: def.mass,
          rarity: rarity(b.color),
          certified: def.certified,
          custom: def.custom,
          legoColor: c?.lego,
          blColor: BL_COLOR[b.color],
          ids: [],
          fact: o.facts?.[k],
          price: own
            ? convert(own, cur)
            : { unit: Math.round(estimate(def, b.color) * RATE[cur] * 1000) / 1000, currency: cur, source: 'estimate' },
        }),
      );
    }
    l.qty++;
    l.ids.push(b.id);
  }
  return [...m.values()].sort(
    (a, b) => a.cat.localeCompare(b.cat) || a.name.localeCompare(b.name, 'en', { numeric: true }) || a.color - b.color,
  );
}
/** prices keep their own currency when it matches; otherwise they are converted at the fixed rate */
export const convert = (p: Price, c: Currency): Price =>
  p.currency === c
    ? p
    : {
        ...p,
        unit: Math.round((p.unit / RATE[p.currency]) * RATE[c] * 1000) / 1000,
        lowest: p.lowest === undefined ? undefined : (p.lowest / RATE[p.currency]) * RATE[c],
        currency: c,
      };
export function costs(lots: Lot[], currency: Currency): Costs {
  const by: Costs['bySource'] = {
    estimate: { lots: 0, pieces: 0, total: 0 },
    yours: { lots: 0, pieces: 0, total: 0 },
    bricklink: { lots: 0, pieces: 0, total: 0 },
  };
  let total = 0;
  const short: Lot[] = [];
  for (const l of lots) {
    const t = l.price.unit * l.qty;
    const s = by[l.price.source];
    s.lots++;
    s.pieces += l.qty;
    s.total += t;
    total += t;
    if (l.price.available !== undefined && l.price.available < l.qty) short.push(l);
  }
  return { total, currency, bySource: by, short };
}
export const SOURCE: Record<Price['source'], string> = { estimate: 'Estimate', yours: 'Your price', bricklink: 'BrickLink' };
/** table for a spreadsheet: header first */
export function table(lots: Lot[]): (string | number)[][] {
  return [
    [
      'Part',
      'Name',
      'Category',
      'Colour',
      'LDraw colour',
      'LEGO colour',
      'BrickLink colour',
      'Quantity',
      'Weight each (g)',
      'Price each',
      'Total',
      'Currency',
      'Price source',
      'Colour rarity (estimate)',
      'Element IDs',
    ],
    ...lots.map(l => [
      l.part,
      l.name,
      l.cat,
      l.colorName,
      l.color,
      l.legoColor ?? '',
      l.blColor ?? '',
      l.qty,
      Math.round(l.mass * 1000) / 1000,
      l.price.unit,
      Math.round(l.price.unit * l.qty * 100) / 100,
      l.price.currency,
      SOURCE[l.price.source] + (l.price.at ? ` ${new Date(l.price.at).toISOString().slice(0, 10)}` : ''),
      l.rarity,
      l.fact?.elements?.join(' ') ?? '',
    ]),
  ];
}
/** spreadsheet programs run cells that begin with these signs as formulas */
const safe = (s: string) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);
export const csv = (rows: (string | number)[][]) =>
  '\ufeff' +
  rows
    .map(r =>
      r
        .map(v => {
          const s = typeof v === 'number' ? String(v) : safe(v);
          return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(','),
    )
    .join('\r\n') +
  '\r\n';
