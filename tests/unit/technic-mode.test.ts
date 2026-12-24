import { zipSync, strToU8 } from 'fflate';
import { beforeAll, describe, expect, it } from 'vitest';
import { planOffline, wantsTechnic } from '../../src/core/ai/plan.ts';
import { questionsFor } from '../../src/core/ai/questions.ts';
import { exportLdr } from '../../src/core/model/ldraw-io.ts';
import { Model, type Brick } from '../../src/core/model/model.ts';
import { importModel, importStudio } from '../../src/core/model/studio-io.ts';
import type { PartsLibrary } from '../../src/core/parts/library.ts';
import { isTechnic, notTechnic, technicKind, TECHNIC_KINDS } from '../../src/core/parts/technic.ts';
import { lib } from '../lib.ts';

let L: PartsLibrary;
beforeAll(async () => void (L = await lib()));
const row = (id: string) => L.byId.get(L.resolve(id)!)!;
const at = (x = 0): Brick['m'] => [x, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1];
const technic = () => {
  const m = new Model(),
    refused: string[][] = [];
  m.isTechnic = p => isTechnic(row(p));
  m.onRefused = l => refused.push(l);
  m.setTechnic(true);
  return { m, refused };
};
const parts = (m: Model) => [...m.bricks.values()].map(b => b.part);

describe('what belongs to LEGO Technic', () => {
  it.each([
    ['32524', 'beam'],
    ['2780', 'pin'],
    ['6558', 'pin'],
    ['32062', 'axle'],
    ['3713', 'bush'],
    ['3648b', 'gear'],
    ['4716', 'worm'],
    ['3743', 'rack'],
    ['64179', 'frame'],
    ['3894', 'studded'],
    ['6536', 'connector'],
    ['58121', 'motor'],
    ['61904', 'actuator'],
    ['57518', 'chain'],
  ] as const)('%s is of the kind "%s"', (id, kind) => expect(technicKind(row(id))).toBe(kind));
  it.each(['3001', '3020', '3024', '3068b', '3040b', '3626bp01', '973', '3062b', '2412b', '4070'])('%s is not', id =>
    expect(isTechnic(row(id))).toBe(false),
  );
  it('no brick, plate, tile or slope of the whole database gets in, except the Technic ones with holes', () => {
    const wrong = L.rows.filter(r => /^[~=_|]*(Brick|Plate|Tile|Slope|Minifig|Baseplate|Door|Window|Plant)\b/.test(r.name) && isTechnic(r));
    expect(wrong.map(r => `${r.id} ${r.name}`)).toEqual([]);
  });
  it('every kind on the list has parts, and there are many of them', () => {
    const n = new Map<string, number>();
    for (const r of L.rows) {
      const k = technicKind(r);
      if (k) n.set(k, (n.get(k) ?? 0) + 1);
    }
    expect(Object.keys(TECHNIC_KINDS).filter(k => !n.get(k))).toEqual([]);
    expect([...n.values()].reduce((a, b) => a + b)).toBeGreaterThan(1100);
  });
  it('a shape added by hand is never taken for an official Technic part', () =>
    expect(isTechnic({ id: 'mine', name: 'Technic Beam 7', cat: 'Technic', custom: true })).toBe(false));
});

describe('a model that takes LEGO Technic only', () => {
  it('refuses a brick however it comes in', () => {
    const { m, refused } = technic();
    const [beam] = m.add([{ part: '32524', color: 0, m: at() }]);
    expect(m.add([{ part: '3001', color: 4, m: at(100) }])).toEqual([]);
    expect(
      m.add([
        { part: '3020', color: 4, m: at(100) },
        { part: '2780', color: 0, m: at(200) },
      ]).length,
    ).toBe(1);
    // exchanged for a brick, as with "replace"
    m.update(new Map([[beam, { part: '3001' }]]));
    expect(parts(m)).toEqual(['32524', '2780']);
    m.replaceAll(
      [
        { part: '3001', color: 1, m: at() },
        { part: '32316', color: 1, m: at() },
      ],
      [],
      [],
      'Build',
    );
    expect(parts(m)).toEqual(['32316']);
    expect(refused).toEqual([['3001'], ['3020'], ['3001'], ['3001']]);
  });
  it('switching it on takes the others out, as one step that can be undone', () => {
    const m = new Model();
    m.isTechnic = p => isTechnic(row(p));
    m.add([
      { part: '3001', color: 4, m: at() },
      { part: '32524', color: 0, m: at(100) },
    ]);
    expect(m.setTechnic(true)).toBe(1);
    expect([m.technic, parts(m)]).toEqual([true, ['32524']]);
    m.undo();
    expect([m.technic, parts(m).sort()]).toEqual([false, ['3001', '32524']]);
    m.redo();
    expect([m.technic, parts(m)]).toEqual([true, ['32524']]);
    // undoing further back must not bring a brick into the mode
    m.undo();
    m.undo();
    expect([m.technic, m.bricks.size]).toEqual([false, 0]);
  });
  it('stays on in a saved project', () => {
    const { m } = technic();
    m.add([{ part: '32524', color: 0, m: at() }]);
    expect(Model.from(JSON.parse(JSON.stringify(m.toJSON()))).technic).toBe(true);
  });
  it('names what does not belong, with how many there are', () =>
    expect([...notTechnic(['3001', '3001', '32524', '3020'], L)]).toEqual([
      ['3001', 2],
      ['3020', 1],
    ]));
});

const LDR = () =>
  exportLdr(
    [
      { id: 1, part: '32524', color: 4, m: at() },
      { id: 2, part: '2780', color: 0, m: at(40) },
    ],
    'Two parts',
  );
const locked = (d: Uint8Array) => {
  const c = d.slice();
  c[6] |= 1;
  return c;
};
describe('digital models', () => {
  it('a file of BrickLink Studio opens like the LDraw file inside it', () => {
    const io = zipSync({ 'model.ldr': strToU8(LDR()), 'thumbnail.png': new Uint8Array(9), '.info': strToU8('{}') });
    const a = importModel('42115 model.io', io, L),
      b = importModel('x.ldr', strToU8(LDR()), L);
    expect(a.bricks.map(x => [x.part, x.color, x.m])).toEqual(b.bricks.map(x => [x.part, x.color, x.m]));
    expect(a.bricks.length).toBe(2);
    // recognised by its content as well, when the name says something else
    expect(importModel('x.ldr', io, L).bricks.length).toBe(2);
  });
  it('of two models in the archive the one that is understood better counts', () => {
    const io = zipSync({ 'model.ldr': strToU8('0 nothing'), 'model2.ldr': strToU8(LDR()) });
    expect(importStudio(io, L).bricks.length).toBe(2);
  });
  it('a locked, empty, damaged or foreign file is refused with a reason', () => {
    const io = zipSync({ 'model.ldr': strToU8(LDR()) });
    expect(() => importStudio(locked(io), L)).toThrow(/locked with a password/);
    expect(() => importStudio(zipSync({ 'a.txt': strToU8('hello') }), L)).toThrow(/no model/);
    expect(() => importStudio(io.slice(0, 60), L)).toThrow(/damaged/);
    expect(() => importStudio(strToU8('0 Untitled'), L)).toThrow(/not a file saved by BrickLink Studio/);
  });
});

describe('requests for LEGO Technic', () => {
  it.each([
    ['koparka LEGO Technic', true],
    ['zrób coś z Technica', true],
    ['a car built with liftarms only', true],
    ['a technical drawing of a house', false],
    ['techniczny samochód', false],
    ['czerwone auto', false],
  ])('"%s": %s', (t, want) => expect(wantsTechnic(t)).toBe(want));
  it.each([
    [
      'Zbuduj mi ogromną koparkę LEGO Technic z napędem gąsienicowym, działającym ramieniem hydraulicznym, obrotową kabiną i realistycznym podwoziem.',
      'excavator',
    ],
    ['supersamochód LEGO Technic z napędem na tył', 'car'],
    ['terenówka z LEGO Technic 4x4', 'car'],
    ['wyścigówka Technic', 'car'],
    ['wywrotka LEGO Technic', 'truck'],
    ['dźwig LEGO Technic', 'crane'],
    ['spychacz', 'bulldozer'],
    ['ciągnik rolniczy LEGO Technic', 'tractor'],
    ['motocykl', 'motorcycle'],
    ['robot LEGO Technic', 'robot'],
    ['ramię robota LEGO Technic z chwytakiem', 'arm'],
    ['skrzynia biegów LEGO Technic', 'gearbox'],
    ['silnik czterocylindrowy', 'engine'],
    ['maszyna przemysłowa LEGO Technic', 'machine'],
  ])('%s', (t, kind) => {
    const p = planOffline(t);
    expect([p.kind, p.technic, p.refused]).toEqual([kind, true, undefined]);
    expect(p.understood).toContain('Only LEGO Technic parts');
  });
  it('what has no Technic design is refused, not built from bricks', () => {
    for (const t of ['dom LEGO Technic', 'samolot LEGO Technic', 'statek z klocków Technic']) {
      expect(planOffline(t).refused, t).toMatch(/no tested design/);
      expect(questionsFor(t, true)).toEqual([]);
    }
    // the mode counts as well as the word
    expect(planOffline('dom', 1, true).refused).toMatch(/no tested design/);
    expect(planOffline('dom').refused).toBeUndefined();
  });
  it('asks when the kind of car or the subject is open, and not when everything is said', () => {
    expect(questionsFor('samochód LEGO Technic').map(q => q.id)).toContain('style');
    expect(questionsFor('coś fajnego LEGO Technic').map(q => q.id)).toEqual(['subject']);
    expect(questionsFor('czerwony supersamochód LEGO Technic z napędem na tylne koła')).toEqual([]);
  });
});
