import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, test } from 'vitest';
import { OfferService } from '../../electron/offers.ts';
import { isKind, SET_KINDS } from '../../src/core/sets/kinds.ts';
import { coverage, enough, layOut, ownLots, SetList, supply } from '../../src/core/sets/sets.ts';
import type { PartsLibrary } from '../../src/core/parts/library.ts';
import { findClashes } from '../../src/core/analysis/collide.ts';
import { lib } from '../lib.ts';

const S = new SetList(async f => new Uint8Array(await readFile(new URL('../../public/sets/' + f, import.meta.url))));
let L: PartsLibrary;
beforeAll(async () => {
  L = await lib();
  await S.open();
});
const nums = (q: string) => S.search(q).map(s => s.num);

describe('the list of sets', () => {
  test('is dated, credited and large', () => {
    expect(S.source).toBe('Rebrickable');
    expect(S.date).toMatch(/^\d{4}-\d\d-\d\d$/);
    expect(S.rows.length).toBeGreaterThan(29_000);
    expect(new Set(S.rows.map(r => r.num)).size).toBe(S.rows.length);
  });
  test.each([
    ['42115', '42115-1'],
    ['42115-1', '42115-1'],
    ['Lamborghini Sián', '42115-1'],
    ['lamborghini sian', '42115-1'],
    ['Porsche 911 GT3 RS', '42056-1'],
    ['Bugatti Chiron', '42083-1'],
    ['lego zestaw 42055', '42055-1'],
    ['żółta koparka 2021', '42121-1'],
    ['42173', '42173-1'],
    ['zestaw 42172', '42172-1'],
    ['Mobile Crane 2020', '42108-1'],
    ['K7896', 'K7896-1'],
    ['zestaw k7896-1', 'K7896-1'],
    ['700.1-1', '700.1-1'],
    ['4679b', '4679b-1'],
  ])('%s', (q, num) => expect(nums(q)[0]).toBe(num));
  test.each([
    ['koparka', /excavator/i],
    ['dźwig technic', /crane/i],
    ['śmigłowiec', /helicopter/i],
    ['zamek', /castle/i],
  ])('Polish: %s', (q, name) => {
    const l = S.search(q);
    expect(l.length).toBeGreaterThan(5);
    expect(l.slice(0, 5).filter(s => name.test(s.name + s.path)).length).toBeGreaterThanOrEqual(4);
  });
  test('says so when a set is not in it, and never makes one up', async () => {
    expect(nums('42998')).toEqual([]);
    expect(nums('abrakadabra 77')).toEqual([]);
    expect(nums('')).toEqual([]);
    expect(await S.inventory('42998')).toEqual([]);
    expect(await S.element(1)).toBeUndefined();
  });
});

describe('a parts list', () => {
  test('of 42115: the pieces add up, and what differs is counted', async () => {
    const lots = await S.inventory('42115');
    const c = coverage(lots);
    expect(c.total).toBe(S.get('42115')!.parts);
    expect(c.same + c.plain + c.mould + c.missing).toBe(c.total);
    expect(c.missing / c.total).toBeLessThan(0.01);
    for (const l of lots) {
      if (l.how === 3) expect(l.part).toBe('');
      else expect(L.byId.has(l.part), l.part).toBe(true);
    }
  });
  test('of 42173, newer than the part library: what is missing is counted and named, spare pieces are not counted', async () => {
    const lots = await S.inventory('42173');
    const c = coverage(lots);
    expect(S.get('42173')).toMatchObject({ year: 2024, parts: 801 });
    expect(c.total).toBe(801);
    expect(lots.filter(l => l.spare).length).toBeGreaterThan(5);
    expect(c.missing).toBeGreaterThan(20);
    expect(c.missing / c.total).toBeLessThan(0.15);
    for (const l of lots.filter(l => l.how === 3)) {
      expect(l.part, l.num).toBe('');
      expect(l.name.length, l.num).toBeGreaterThan(3);
    }
  });
  test('every part named in any list exists in the parts database', async () => {
    const seen = new Set<string>();
    for (let i = 0; i < 96; i += 9) {
      const one = S.rows.find(r => r.listed && (r as unknown as { shard: number }).shard === i)!;
      for (const l of await S.inventory(one.num)) if (l.part) seen.add(l.part);
    }
    expect(seen.size).toBeGreaterThan(50);
    for (const p of seen) expect(L.byId.has(p), p).toBe(true);
  });
  test('an element number gives the part and its colour', async () => {
    const e = await S.element(300126);
    expect(e).toMatchObject({ num: '3001', part: '3001', color: 0, how: 0, exact: true });
  });
  test('is laid out without two parts in one place, all on the ground', async () => {
    const lots = await S.inventory('42037');
    await L.ensure(lots.filter(l => l.part).map(l => l.part));
    const o = layOut(lots, L);
    const want = lots.filter(l => l.part && !l.spare).reduce((n, l) => n + l.qty, 0);
    expect(o.items).toHaveLength(want);
    const ps = o.items.map((b, id) => ({ id, def: L.must(b.part), m: b.m }));
    expect(findClashes(ps, new Set())).toHaveLength(0);
    for (const p of ps) expect(p.m[1] + p.def.bb[4]).toBeCloseTo(0, 3);
    expect(new Set(o.items.map(i => i.g)).size).toBe(o.groups.length);
  });
  test('comparing with a model counts every piece once', () => {
    const lot = { num: '3001', name: '', part: '3001', how: 0 as const, color: 4, exact: true, colorName: 'Red', qty: 2, spare: false };
    const red = { part: '3001', color: 4 },
      blue = { part: '3001', color: 1 };
    expect(enough([red, red, blue], [lot], L)).toEqual({ total: 3, exact: 2, shape: 2, lack: [['3001', 1]] });
    expect(enough([blue], [lot], L)).toMatchObject({ exact: 0, shape: 1, lack: [] });
  });
});

describe('newer sets from Rebrickable', () => {
  const answers: Record<string, unknown> = {
    'sets/42173-1/': { set_num: '42173-1', name: 'Test set', year: 2024, theme_id: 1, num_parts: 3 },
    'themes/?page_size=1000': { results: [{ id: 1, name: 'Technic' }] },
  };
  const page = {
    next: null,
    results: [
      {
        part: { part_num: '3001', name: 'Brick 2 x 4', external_ids: { LDraw: ['3001'] } },
        color: { id: 4, name: 'Red', external_ids: { LDraw: { ext_ids: [4] } } },
        quantity: 2,
        is_spare: false,
      },
      {
        part: { part_num: '3001pr9999', name: 'Brick 2 x 4 with print', external_ids: {}, print_of: '3001' },
        color: { id: 0, name: 'Black' },
        quantity: 1,
        is_spare: false,
      },
      { part: { part_num: 'zz999', name: 'Unknown thing', external_ids: {} }, color: { id: 1, name: 'Blue' }, quantity: 1, is_spare: true },
    ],
  };
  const asked: string[] = [];
  const service = new OfferService(async (url, init) => {
    asked.push(url);
    expect(init.headers.Authorization).toBe('key K');
    const path = url.replace('https://rebrickable.com/api/v3/lego/', '');
    const body = path.startsWith('sets/42173-1/parts/') ? page : answers[path];
    return { status: body ? 200 : 404, json: async () => body ?? {} };
  }, 0);
  test('are found by number and matched with the same rules', async () => {
    const r = await service.sets('42173', 'K');
    expect(r).toEqual({ ok: true, sets: [{ num: '42173-1', name: 'Test set', year: 2024, theme: 'Technic', parts: 3 }] });
    const p = await service.parts('42173-1', 'K');
    if (!p.ok) throw new Error(p.error);
    const lots = ownLots(p.lots, L, S);
    expect(lots.map(l => [l.part, l.how, l.color, l.qty, l.spare])).toEqual([
      ['3001', 0, 4, 2, false],
      ['3001', 1, 0, 1, false],
      ['', 3, 1, 1, true],
    ]);
  });
  test('need a key, and refuse a strange number', async () => {
    const before = asked.length;
    expect(await service.sets('42173', null)).toMatchObject({ ok: false });
    expect(await service.parts('../../users', 'K')).toMatchObject({ ok: false });
    expect(asked).toHaveLength(before);
  });
});

describe('sets of LEGO Technic', () => {
  const tech = (kind?: (typeof SET_KINDS)[number][0], q = '', more = {}) => S.search(q, 60, { line: 'Technic', kind, ...more });
  test('every kind lists sets, all of the product line Technic, the newest first', () => {
    for (const [k] of SET_KINDS) {
      const l = tech(k);
      expect(l.length, k).toBeGreaterThan(1);
      expect(l.filter(s => !/^Technic( \/|$)/.test(s.path) || !isKind(s, k)).map(s => s.name)).toEqual([]);
      expect(l.map(s => s.year)).toEqual(l.map(s => s.year).sort((a, b) => b - a));
    }
  });
  test.each([
    ['42115-1', 'car'],
    ['42173-1', 'car'],
    ['42100-1', 'excavator'],
    ['42082-1', 'crane'],
    ['8880-1', 'car'],
    ['42055-1', 'excavator'],
    ['42131-1', 'dozer'],
  ] as const)('%s is found under "%s"', (num, kind) => {
    const s = S.rows.find(r => r.num === num)!;
    expect(isKind(s, kind), s.name).toBe(true);
  });
  test('years and words narrow it down further', () => {
    const l = tech(undefined, '', { from: 1994, to: 1994 });
    expect(l.length).toBeGreaterThan(3);
    expect(new Set(l.map(s => s.year))).toEqual(new Set([1994]));
    expect(l.map(s => s.num)).toContain('8880-1');
    expect(tech('excavator', 'liebherr').map(s => s.num)).toContain('42100-1');
    expect(tech('crane', 'zamek')).toEqual([]);
  });
});

describe('one part in many sets', () => {
  test('the sets that contain it are counted, and one of them is checked against its list', async () => {
    const l = await S.setsWith({ part: L.resolve('4716')! });
    expect(l.length).toBeGreaterThan(50);
    expect(l.map(x => x.set.year)).toEqual(l.map(x => x.set.year).sort((a, b) => b - a));
    const { set, qty } = l.find(x => x.set.path.startsWith('Technic'))!;
    const lots = (await S.inventory(set.num)).filter(x => x.part === L.resolve('4716') && !x.spare);
    expect(lots.reduce((a, b) => a + b.qty, 0)).toBe(qty);
  });
  test('a part nobody made is in no set', async () => expect(await S.setsWith({ part: 'nope' })).toEqual([]));
  test('its colours come with element numbers that lead back to it', async () => {
    const m = await S.made(L.resolve('32524')!);
    expect(m.length).toBeGreaterThan(5);
    for (const x of m.slice(0, 5)) expect(await S.element(x.element)).toMatchObject({ part: L.resolve('32524'), colorName: x.colorName });
  });
});

describe('how much of a set is in a model', () => {
  test('nothing, everything, another colour, something else, never more than the list has', async () => {
    const lots = await S.inventory('42082-1');
    const all = lots.filter(l => !l.spare && l.part).flatMap(l => Array.from({ length: l.qty }, () => ({ part: l.part, color: l.color })));
    const none = supply([], lots, L);
    expect([none.used, none.extra]).toEqual([0, 0]);
    expect(none.total + none.missing).toBe(S.rows.find(r => r.num === '42082-1')!.parts);
    const full = supply(all, lots, L);
    expect([full.used, full.extra]).toEqual([full.total, 0]);
    expect(supply([...all, ...all], lots, L)).toMatchObject({ used: full.total, extra: full.total });
    expect(supply([{ part: all[0].part, color: 9999 }], lots, L)).toMatchObject({ used: 1, extra: 0 });
    expect(supply([{ part: '3626bp01', color: 14 }], lots, L)).toMatchObject({ used: 0, extra: 1 });
  });
});
