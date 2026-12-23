/** Reads part facts from Rebrickable and current offers from BrickLink with the user's own keys. */
import { createHmac, randomBytes } from 'node:crypto';
import type { Fact, Price } from '../src/core/pricing/bom.ts';
export interface Ask {
  key: string;
  part: string;
  color: number;
  blColor?: number;
}
export interface Offer {
  key: string;
  price?: Price;
  fact?: Fact;
}
export type Result = { ok: true; note?: string; offers: Offer[] } | { ok: false; error: string };
export type Fetch = (
  url: string,
  init: { headers: Record<string, string>; signal?: AbortSignal },
) => Promise<{ status: number; json(): Promise<any> }>;
export interface OAuth {
  consumerKey: string;
  consumerSecret: string;
  token: string;
  tokenSecret: string;
}

const enc = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
/** OAuth 1.0a header, RFC 5849 */
export function oauthHeader(
  method: string,
  url: string,
  o: OAuth,
  params: Record<string, string> = {},
  nonce = randomBytes(16).toString('hex'),
  time = Math.floor(Date.now() / 1000),
): string {
  const u = new URL(url);
  const auth: Record<string, string> = {
    oauth_consumer_key: o.consumerKey,
    oauth_nonce: nonce,
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: String(time),
    oauth_token: o.token,
    oauth_version: '1.0',
  };
  const all = [...u.searchParams, ...Object.entries(params), ...Object.entries(auth)]
    .map(([k, v]) => [enc(k), enc(v)] as const)
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : 1))
    .map(p => p.join('='))
    .join('&');
  const text = [method.toUpperCase(), enc(u.origin + u.pathname), enc(all)].join('&');
  const sig = createHmac('sha1', `${enc(o.consumerSecret)}&${enc(o.tokenSecret)}`)
    .update(text)
    .digest('base64');
  return (
    'OAuth ' +
    Object.entries({ ...auth, oauth_signature: sig })
      .map(([k, v]) => `${enc(k)}="${enc(v)}"`)
      .join(', ')
  );
}
export function parseBricklinkKeys(s: string | null): OAuth | null {
  const p = (s ?? '').trim().split(/[\s,;]+/);
  return p.length === 4 && p.every(Boolean) ? { consumerKey: p[0], consumerSecret: p[1], token: p[2], tokenSecret: p[3] } : null;
}
class Refused extends Error {}
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export class OfferService {
  private f: Fetch;
  private gap: number;
  private colours: Map<number, number> | null = null;
  private ids = new Map<string, string | null>();
  private lastRb = 0;
  constructor(f: Fetch, gap = 1050) {
    this.f = f;
    this.gap = gap;
  }
  private async get(url: string, headers: Record<string, string>): Promise<{ status: number; body: any }> {
    for (let i = 0; ; i++) {
      const r = await this.f(url, { headers: { Accept: 'application/json', ...headers }, signal: AbortSignal.timeout(20000) });
      if ((r.status === 429 || r.status >= 500) && i < 2) {
        await wait(this.gap * (i + 1) * 2);
        continue;
      }
      let body: any = null;
      try {
        body = await r.json();
      } catch {
        /* an empty answer is judged by its status */
      }
      return { status: r.status, body };
    }
  }
  private async rb(path: string, key: string) {
    const d = this.lastRb + this.gap - Date.now();
    if (d > 0) await wait(d);
    this.lastRb = Date.now();
    const r = await this.get('https://rebrickable.com/api/v3/lego/' + path, { Authorization: `key ${key}` });
    if (r.status === 401 || r.status === 403) throw new Refused('Rebrickable did not accept the key.');
    if (r.status === 429) throw new Refused('Rebrickable asks for a pause. Try again in a minute.');
    return r;
  }
  /** what Rebrickable knows about a part in a colour */
  async fact(a: Ask, key: string): Promise<Fact | undefined> {
    if (!this.colours) {
      const r = await this.rb('colors/?page_size=1000', key);
      if (r.status !== 200 || !Array.isArray(r.body?.results)) throw new Refused('Rebrickable sent no colour list.');
      this.colours = new Map();
      for (const c of r.body.results)
        for (const l of c.external_ids?.LDraw?.ext_ids ?? []) if (typeof l === 'number' && !this.colours.has(l)) this.colours.set(l, c.id);
    }
    const c = this.colours.get(a.color);
    if (c === undefined) return undefined;
    let id = this.ids.get(a.part);
    if (id === undefined) {
      let r = await this.rb(`parts/${encodeURIComponent(a.part)}/`, key);
      id = r.status === 200 ? String(r.body.part_num) : null;
      if (!id) {
        r = await this.rb(`parts/?ldraw_id=${encodeURIComponent(a.part)}`, key);
        id = r.status === 200 && r.body?.results?.[0]?.part_num ? String(r.body.results[0].part_num) : null;
      }
      this.ids.set(a.part, id);
    }
    if (!id) return undefined;
    const r = await this.rb(`parts/${encodeURIComponent(id)}/colors/${c}/`, key);
    const at = Date.now();
    if (r.status === 404) return { exists: false, at };
    if (r.status !== 200) return undefined;
    const b = r.body;
    return {
      exists: true,
      elements: (b.elements ?? []).map(String),
      years: b.year_from && b.year_to ? [num(b.year_from), num(b.year_to)] : undefined,
      sets: num(b.num_sets),
      at,
    };
  }
  /** new pieces on offer now, as BrickLink's price guide reports them */
  async offer(a: Ask, o: OAuth, currency: string): Promise<Price | undefined> {
    if (a.blColor === undefined) return undefined;
    const url = `https://api.bricklink.com/api/store/v1/items/PART/${encodeURIComponent(a.part)}/price?color_id=${a.blColor}&guide_type=stock&new_or_used=N&currency_code=${encodeURIComponent(currency)}`;
    const r = await this.get(url, { Authorization: oauthHeader('GET', url, o) });
    const m = r.body?.meta;
    const code = num(m?.code) || r.status;
    if (code === 401 || code === 403)
      throw new Refused(`BrickLink did not accept the keys${m?.description ? `: ${String(m.description).slice(0, 120)}` : '.'}`);
    if (code === 429) throw new Refused('BrickLink’s daily limit is used up.');
    if (code !== 200 || !r.body?.data) return undefined;
    const d = r.body.data;
    const unit = num(d.qty_avg_price) || num(d.avg_price);
    const available = num(d.total_quantity);
    if (!unit || !available || d.currency_code !== currency) return undefined;
    return {
      unit,
      currency: currency as Price['currency'],
      source: 'bricklink',
      at: Date.now(),
      available,
      shops: num(d.unit_quantity),
      lowest: num(d.min_price) || undefined,
    };
  }
  async read(items: Ask[], currency: string, keys: { rebrickable: string | null; bricklink: string | null }): Promise<Result> {
    const bl = parseBricklinkKeys(keys.bricklink);
    if (keys.bricklink && !bl)
      return { ok: false, error: 'The BrickLink entry must hold four values: consumer key, consumer secret, token and token secret.' };
    if (!bl && !keys.rebrickable) return { ok: false, error: 'No key is stored for BrickLink or Rebrickable.' };
    const offers: Offer[] = [];
    let failed = 0;
    try {
      for (const a of items) {
        const x: Offer = { key: a.key };
        try {
          if (bl) x.price = await this.offer(a, bl, currency);
          if (keys.rebrickable) x.fact = await this.fact(a, keys.rebrickable);
        } catch (e) {
          if (e instanceof Refused) throw e;
          failed++;
        }
        offers.push(x);
      }
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
    if (failed === items.length && failed)
      return { ok: false, error: 'The price service could not be reached. Check the internet connection.' };
    return { ok: true, offers, note: failed ? `${failed} lots could not be read.` : undefined };
  }
}
