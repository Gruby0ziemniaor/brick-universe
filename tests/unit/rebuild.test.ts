import { beforeAll, describe, expect, it } from 'vitest';
import { build } from '../../src/core/ai/build.ts';
import { planOffline } from '../../src/core/ai/plan.ts';
import { engineer, verdict } from '../../src/core/analysis/engineer.ts';
import { fingerprint, measure, type Item } from '../../src/core/analysis/improve.ts';
import type { PartsLibrary } from '../../src/core/parts/library.ts';
import { notTechnic } from '../../src/core/parts/technic.ts';
import { readChanges, type Change } from '../../src/core/rebuild/changes.ts';
import { contrast, difference, rebuild as change, wheelsOf, type Options } from '../../src/core/rebuild/rebuild.ts';
import * as physics from '../../src/core/sim/simulation.ts';
import { understand } from '../../src/core/manager/intent.ts';
import { load, tr } from '../../src/app/i18n/i18n.ts';
import { polish } from '../../src/app/i18n/pl.ts';
import { lib } from '../lib.ts';

let L: PartsLibrary;
beforeAll(async () => {
  L = await lib();
  await physics.initPhysics();
});
const made = new Map<string, Promise<{ items: Item[]; o: Options }>>();
const model = (text: string) => {
  if (!made.has(text))
    made.set(
      text,
      build(L, planOffline(text, 1)).then(r => ({
        items: r.items.map((b, i) => ({ ...b, id: i + 1 })) as Item[],
        o: {
          technic: /technic/i.test(text),
          physics,
          servos: new Map(r.controls.filter(c => c.mode === 'servo').map(c => [c.index + 1, c.speed])),
        },
      })),
    );
  return made.get(text)!;
};
/** everything the changes below said, for the check that all of it is there in Polish */
const said: { title: string; text: string }[] = [];
const rebuild: typeof change = async (...a) => {
  const r = await change(...a);
  said.push(...r.steps);
  return r;
};
const place = (l: Item[]) => l.map(b => ({ id: b.id, def: L.must(b.part), m: b.m }));

describe('what a sentence asks to change', () => {
  const cases: [string, Change[]][] = [
    ['wydłuż rozstaw osi o 3 moduły', [{ kind: 'wheelbase', by: 3 }]],
    ['skróć rozstaw osi o 16 mm', [{ kind: 'wheelbase', by: -2 }]],
    [
      'krótszy rozstaw osi i większe koła',
      [
        { kind: 'wheelbase', by: -2 },
        { kind: 'wheels', to: 'bigger' },
      ],
    ],
    ['zwiększ prześwit', [{ kind: 'clearance' }]],
    ['przerób samochód drogowy na terenowy', [{ kind: 'wheels', to: 'offroad' }]],
    ['załóż opony drogowe', [{ kind: 'wheels', to: 'road' }]],
    ['popraw zawieszenie', [{ kind: 'springs', to: 'harder' }]],
    ['miększe zawieszenie', [{ kind: 'springs', to: 'softer' }]],
    ['wymień silnik na XL', [{ kind: 'motor', to: 'XL' }]],
    ['wymień silnik na mocniejszy', [{ kind: 'motor', to: 'stronger' }]],
    ['wzmocnij ramę', [{ kind: 'reinforce' }]],
    ['dodaj napęd na cztery koła', [{ kind: 'design', what: 'drive' }]],
    ['zmień skrzynię biegów', [{ kind: 'design', what: 'gearbox' }]],
    ['zrób inne nadwozie', [{ kind: 'design', what: 'body' }]],
    ['make the wheelbase 2 studs longer', [{ kind: 'wheelbase', by: 2 }]],
    ['pomaluj na czerwono', []],
  ];
  it.each(cases)('%s', (t, want) => expect(readChanges(t)).toEqual(want));
  it('the manager sends such sentences to the copy, and leaves questions alone', () => {
    const c = { parts: 100, plan: false };
    expect(understand('wydłuż rozstaw osi o 2 moduły', c)[0].tool).toBe('changed_version');
    expect(understand('wzmocnij ramę', c)[0].tool).toBe('changed_version');
    expect(understand('ulepsz model', c)[0].tool).toBe('improve');
    expect(understand('jak wydłużyć rozstaw osi?', c)[0]?.tool).not.toBe('changed_version');
    expect(understand('raport inżynierski', c)[0].tool).toBe('engineering_report');
    // without the plan of the builder another drive cannot be designed, so it is not promised either
    expect(understand('dodaj napęd 4x4', { parts: 100, plan: true })[0].tool).toBe('changed_version');
  });
});

describe('changing a finished model', () => {
  it('a longer wheelbase keeps every wheel driven, nothing loose and nothing overlapping, with real parts only', async () => {
    const { items, o } = await model('samochód terenowy LEGO Technic');
    const copy = JSON.stringify(items);
    const r = await rebuild(L, items, [{ kind: 'wheelbase', by: 2 }], o);
    expect(r.steps).toHaveLength(1);
    expect(r.steps[0].done, r.steps[0].text).toBe(true);
    // the original is not touched
    expect(JSON.stringify(items)).toBe(copy);
    const a = measure(place(items)),
      b = measure(place(r.items));
    const length = (s: typeof a) => {
      const z = wheelsOf(s.ps, s.cs).map(w => w.c[2]);
      return Math.max(...z) - Math.min(...z);
    };
    expect(length(b) - length(a)).toBeCloseTo(40, 1);
    expect(b.r.pieces).toHaveLength(1);
    expect(b.r.clashes).toHaveLength(0);
    const driven = (s: typeof a) => {
      const by = new Map(s.ps.map(p => [p.id, p]));
      return new Set(s.r.motors.flatMap(m => m.outputs.flatMap(x => x.parts.filter(i => by.get(i)?.def.role.wheel === 'tyre')))).size;
    };
    expect(driven(a)).toBe(4);
    expect(driven(b)).toBe(4);
    expect(b.r.motors.some(m => m.locked)).toBe(false);
    expect([
      ...notTechnic(
        r.items.map(x => x.part),
        L,
      ).keys(),
    ]).toEqual([]);
    expect(verdict(engineer(r.items, L, o))).not.toBe('bad');
  }, 60_000);

  it('off-road wheels raise a road car, and the comparison says by how much', async () => {
    const { items, o } = await model('supersamochód LEGO Technic');
    const r = await rebuild(L, items, [{ kind: 'wheels', to: 'offroad' }], o);
    expect(r.steps[0].done, r.steps[0].text).toBe(true);
    const c = await contrast(L, items, r.items, o);
    expect(c.clearance[1]!).toBeGreaterThan(c.clearance[0]! + 0.4);
    expect(c.added.reduce((s, x) => s + x.qty, 0)).toBe(8);
    expect(c.removed.reduce((s, x) => s + x.qty, 0)).toBe(8);
    expect(c.changed).toHaveLength(8);
    expect(c.checks.filter(x => x.to === 'bad')).toEqual([]);
  }, 60_000);

  it('says openly what it cannot do, and then changes nothing', async () => {
    const { items, o } = await model('samochód terenowy LEGO Technic');
    const r = await rebuild(
      L,
      items,
      [
        { kind: 'wheels', to: 'bigger' },
        { kind: 'design', what: 'gearbox' },
        { kind: 'springs', to: 'softer' },
      ],
      o,
    );
    expect(r.steps.map(s => s.done)).toEqual([false, false, false]);
    for (const s of r.steps) expect(s.text.length).toBeGreaterThan(30);
    expect(r.items).toEqual(items);
  }, 60_000);

  it('harder springs are pressed in less', async () => {
    const { items, o } = await model('samochód terenowy LEGO Technic z miękkim zawieszeniem');
    const press = (l: Item[]) => +/by (\d+)% under/.exec(engineer(l, L, o).checks.find(c => c.id === 'travel')!.text)![1];
    const r = await rebuild(L, items, [{ kind: 'springs', to: 'harder' }], o);
    expect(r.steps[0].done, r.steps[0].text).toBe(true);
    expect(press(r.items)).toBeLessThan(press(items) * 0.8);
  }, 60_000);

  it('counts what came and went, and notices changes made by hand', () => {
    const m = [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1] as Item['m'];
    const d = difference(
      [
        { part: 'a', color: 1 },
        { part: 'a', color: 1 },
        { part: 'b', color: 4 },
      ],
      [
        { part: 'a', color: 1 },
        { part: 'c', color: 4 },
      ],
    );
    expect(d.added).toEqual([{ part: 'c', color: 4, qty: 1 }]);
    expect(d.removed).toHaveLength(2);
    const l = [
      { part: '3001', color: 4, m },
      { part: '3003', color: 1, m },
    ];
    expect(fingerprint(l)).toBe(fingerprint([...l].reverse()));
    expect(fingerprint(l)).not.toBe(fingerprint([l[0], { ...l[1], m: [20, ...m.slice(1)] as Item['m'] }]));
  });
});

describe('what the changes say', () => {
  it('refuses a longer wheelbase for a machine on tracks', async () => {
    const { items, o } = await model('koparka LEGO Technic');
    const r = await rebuild(L, items, [{ kind: 'wheelbase', by: 2 }], o);
    expect(r.steps).toMatchObject([{ done: false, text: expect.stringMatching(/no front and rear axle/) }]);
    expect(r.items).toEqual(items);
  });
  it('is Polish from the first word to the last', async () => {
    const { items, o } = await model('czerwony samochód sportowy');
    for (const w of [
      'koła terenowe',
      'twardsze zawieszenie',
      'mocniejszy silnik',
      'inne zawieszenie',
      'skróć rozstaw osi o 1 moduł',
      'zrób inne nadwozie',
    ])
      await rebuild(L, items, readChanges(w), o);
    polish();
    expect(said.length).toBeGreaterThan(8);
    const words = (s: string) => s.split(/\s+/);
    const english = [...new Set(said.flatMap(s => [s.title, s.text]))].filter(en => {
      const a = words(en),
        pl = ` ${words(tr(en)).join(' ')} `;
      return a.some((x, i) => a[i + 1] && [x, a[i + 1]].every(y => /^[A-Za-z’'-]{2,}[,.:]?$/.test(y)) && pl.includes(` ${x} ${a[i + 1]} `));
    });
    load('en');
    expect(english).toEqual([]);
  });
});
