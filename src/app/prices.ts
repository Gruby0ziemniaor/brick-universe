/** Prices you typed in and offers read from a price service, kept between sessions. */
import { kv } from './storage.ts';
import { Store } from './store.ts';
import type { Fact, Lot, Price } from '../core/pricing/bom.ts';
import type { Currency } from '../core/pricing/estimate.ts';
export interface PriceState {
  known: Record<string, Price>;
  facts: Record<string, Fact>;
  busy: number;
  done: number;
  error: string;
}
export const prices = new Store<PriceState>({ known: {}, facts: {}, busy: 0, done: 0, error: '' });
let ready: Promise<void> | null = null;
export const loadPrices = () =>
  (ready ??= kv
    .get('prices')
    .then(t => {
      if (t) {
        const d = JSON.parse(t);
        prices.set({ known: d.known ?? {}, facts: d.facts ?? {} });
      }
    })
    .catch(() => {}));
const keep = () => void kv.set('prices', JSON.stringify({ known: prices.state.known, facts: prices.state.facts })).catch(() => {});
export function setOwn(key: string, unit: number | null, currency: Currency) {
  const known = { ...prices.state.known };
  if (unit === null || !(unit >= 0)) delete known[key];
  else known[key] = { unit, currency, source: 'yours', at: Date.now() };
  prices.set({ known });
  keep();
}
let run = 0;
export const stopOffers = () => {
  run++;
  prices.set({ busy: 0 });
};
/** reads current offers for each lot in small batches; what has arrived is kept even when a later one fails */
export async function fetchOffers(lots: Lot[], currency: Currency) {
  const d = window.desktop;
  if (!d) return;
  const me = ++run;
  const l = lots.filter(x => !x.custom);
  prices.set({ busy: l.length, done: 0, error: '' });
  for (let i = 0; i < l.length && me === run; i += 10) {
    const r = await d
      .prices(
        l.slice(i, i + 10).map(x => ({ key: x.key, part: x.part, color: x.color, blColor: x.blColor })),
        currency,
      )
      .catch(e => ({ ok: false as const, error: String(e.message ?? e) }));
    if (me !== run) return;
    if (!r.ok) {
      prices.set({ busy: 0, error: r.error });
      keep();
      return;
    }
    const known = { ...prices.state.known },
      facts = { ...prices.state.facts };
    for (const o of r.offers) {
      if (o.price && known[o.key]?.source !== 'yours') known[o.key] = o.price;
      if (o.fact) facts[o.key] = o.fact;
    }
    prices.set({ known, facts, done: Math.min(l.length, i + 10), error: r.note ?? prices.state.error });
  }
  if (me === run) prices.set({ busy: 0 });
  keep();
}
