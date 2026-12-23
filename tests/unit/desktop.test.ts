import { afterAll, describe, expect, it } from 'vitest';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { OfferService, oauthHeader, parseBricklinkKeys, type Fetch } from '../../electron/offers.ts';
import { FileKV } from '../../electron/files.ts';
import { askClaude, requestBody } from '../../electron/claude.ts';
import { ProjectStore, createProject } from '../../src/core/project/project.ts';

const sig = (h: string) => decodeURIComponent(/oauth_signature="([^"]+)"/.exec(h)![1]);
describe('price services', () => {
  it('signs requests as in the published OAuth 1.0a example', () => {
    const k = {
      consumerKey: 'xvz1evFS4wEEPTGEFPHBog',
      consumerSecret: 'kAcSOqF21Fu85e7zjz7ZN2U4ZRhfV3WpwPAoE3Z7kBw',
      token: '370773112-GmHxMAgYyLbNEtIKZeRNFsMKPR9EyMZeS9weJAEb',
      tokenSecret: 'LswwdoUaIvS8ltyTt5jkRh4J50vUPVVHtR2YPi5kE',
    };
    const p = { status: 'Hello Ladies + Gentlemen, a signed OAuth request!' };
    expect(
      sig(
        oauthHeader(
          'POST',
          'https://api.twitter.com/1/statuses/update.json?include_entities=true',
          k,
          p,
          'kYjzVBB8Y0ZFabxSWbWovY3uYSQ2pTgmZeNu2VS4cg',
          1318622958,
        ),
      ),
    ).toBe('tnnArxj06cWHq44gCs1OSKk/jLY=');
  });
  const seen: { url: string; auth: string }[] = [];
  const web =
    (h: (u: URL) => [number, any]): Fetch =>
    async (url, i) => {
      seen.push({ url, auth: i.headers.Authorization });
      const [status, body] = h(new URL(url));
      return { status, json: async () => body };
    };
  const keys = { bricklink: 'ck cs tk ts', rebrickable: 'rb' };
  const good = web(u => {
    if (u.host === 'api.bricklink.com')
      return [
        200,
        {
          meta: { code: 200 },
          data: {
            currency_code: 'EUR',
            min_price: '0.0100',
            avg_price: '0.0500',
            qty_avg_price: '0.0420',
            unit_quantity: 12,
            total_quantity: 3400,
          },
        },
      ];
    if (u.pathname.endsWith('/lego/colors/'))
      return [
        200,
        {
          results: [
            { id: 4, external_ids: { LDraw: { ext_ids: [4] } } },
            { id: 71, external_ids: { LDraw: { ext_ids: [71] } } },
          ],
        },
      ];
    if (/parts\/3001\/$/.test(u.pathname)) return [200, { part_num: '3001' }];
    if (/parts\/3001\/colors\/4\/$/.test(u.pathname)) return [200, { elements: ['300121'], year_from: 1958, year_to: 2024, num_sets: 900 }];
    return [404, { detail: 'Not found.' }];
  });
  it('reads an offer and the facts of a part', async () => {
    seen.length = 0;
    const r = await new OfferService(good, 0).read(
      [
        { key: '3001|4', part: '3001', color: 4, blColor: 5 },
        { key: '3001|71', part: '3001', color: 71, blColor: 86 },
      ],
      'EUR',
      keys,
    );
    if (!r.ok) throw new Error(r.error);
    expect(r.offers[0].price).toMatchObject({
      unit: 0.042,
      currency: 'EUR',
      source: 'bricklink',
      available: 3400,
      shops: 12,
      lowest: 0.01,
    });
    expect(r.offers[0].fact).toMatchObject({ exists: true, elements: ['300121'], years: [1958, 2024] });
    expect(r.offers[1].fact).toMatchObject({ exists: false });
    expect(seen[0].auth).toMatch(/^OAuth /);
    expect(seen.find(s => s.url.includes('rebrickable'))!.auth).toBe('key rb');
    expect(seen.every(s => s.url.startsWith('https://'))).toBe(true);
  });
  it('says clearly when a key is wrong, missing or the service is away', async () => {
    const ask = [{ key: 'a', part: '3001', color: 4, blColor: 5 }];
    expect(
      await new OfferService(
        web(() => [200, { meta: { code: 401, description: 'BAD_OAUTH_REQUEST' } }]),
        0,
      ).read(ask, 'EUR', keys),
    ).toMatchObject({ ok: false, error: expect.stringMatching(/did not accept/) });
    expect(await new OfferService(good, 0).read(ask, 'EUR', { bricklink: null, rebrickable: null })).toMatchObject({ ok: false });
    expect(await new OfferService(good, 0).read(ask, 'EUR', { bricklink: 'only two', rebrickable: null })).toMatchObject({
      ok: false,
      error: expect.stringMatching(/four values/),
    });
    expect(
      await new OfferService(async () => {
        throw new Error('offline');
      }, 0).read(ask, 'EUR', keys),
    ).toMatchObject({ ok: false, error: expect.stringMatching(/could not be reached/) });
  });
  it('does not take a price in another currency for the one asked', async () => {
    const r = await new OfferService(good, 0).read([{ key: 'a', part: '3001', color: 4, blColor: 5 }], 'PLN', keys);
    expect(r.ok && r.offers[0].price).toBeUndefined();
    expect(parseBricklinkKeys('a, b\nc d')).toEqual({ consumerKey: 'a', consumerSecret: 'b', token: 'c', tokenSecret: 'd' });
  });
});
describe('files on disk', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bu-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  it('stores, lists and deletes entries with any name', async () => {
    const kv = new FileKV(join(dir, 'a'));
    const names = ['p/abc/project', 'settings', 'ąę/ü*', 'a..', '../../evil'];
    for (const n of names) await kv.set(n, n + '!');
    for (const n of names) expect(await kv.get(n)).toBe(n + '!');
    expect((await kv.list('')).sort()).toEqual([...names].sort());
    expect(await kv.list('p/')).toEqual(['p/abc/project']);
    await kv.del('settings');
    expect(await kv.get('settings')).toBeNull();
    expect(readdirSync(dir)).toEqual(['a']);
  });
  it('keeps the newest of many quick writes and leaves no half files', async () => {
    const kv = new FileKV(join(dir, 'b'));
    await Promise.all(Array.from({ length: 60 }, (_, i) => kv.set('x', String(i).repeat(5000))));
    expect(await kv.get('x')).toBe('59'.repeat(5000));
    expect(readdirSync(join(dir, 'b'))).toEqual(['x.json']);
    writeFileSync(join(dir, 'b', 'y.json.1.2.tmp'), 'half');
    await kv.tidy();
    expect(readdirSync(join(dir, 'b'))).toEqual(['x.json']);
  });
  it('recovers a project whose file was cut off', async () => {
    const kv = new FileKV(join(dir, 'c'));
    const s = new ProjectStore(kv);
    s.every = 0;
    const p = createProject('Bridge');
    await s.save(p);
    p.notes = 'second';
    await s.save(p);
    writeFileSync(join(dir, 'c', encodeURIComponent(`p/${p.id}/project`) + '.json'), '{"format":"brick-uni');
    const r = await new ProjectStore(new FileKV(join(dir, 'c'))).load(p.id);
    expect(r.recovered).toBe(true);
    expect(r.project.name).toBe('Bridge');
  });
});
describe('Claude requests', () => {
  const body = { model: 'claude-opus-5-6', messages: [{ role: 'user', content: 'hi' }], extra: 1 };
  it('sends only known fields', () => {
    const b = requestBody(body);
    expect(b.extra).toBeUndefined();
    expect(b).toMatchObject({
      model: 'claude-opus-5-6',
      thinking: { type: 'adaptive' },
      output_config: { effort: 'medium' },
      fallbacks: 'default',
    });
    expect(() => requestBody({ ...body, model: 'https://x' })).toThrow(/not valid/);
    expect(() => requestBody({ ...body, messages: [] })).toThrow();
  });
  it('passes text on, returns the message and explains failures', async () => {
    const got: string[] = [];
    const fake = (m: any) =>
      (() => ({
        beta: {
          messages: {
            stream: () => {
              let f: (t: string) => void = () => {};
              return {
                on: (_: string, g: any) => {
                  f = g;
                },
                finalMessage: async () => {
                  if (m instanceof Error) throw m;
                  f('Hel');
                  f('lo');
                  return m;
                },
              };
            },
          },
        },
      })) as any;
    expect(
      await askClaude('1', 'k', body, t => got.push(t), fake({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'Hello' }] })),
    ).toMatchObject({ ok: true, message: { stop_reason: 'end_turn' } });
    expect(got.join('')).toBe('Hello');
    expect(await askClaude('2', null, body, () => {})).toMatchObject({ ok: false, error: expect.stringMatching(/No Claude API key/) });
    expect(await askClaude('3', 'k', body, () => {}, fake(new Error('boom')))).toEqual({ ok: false, error: 'boom' });
  });
});
