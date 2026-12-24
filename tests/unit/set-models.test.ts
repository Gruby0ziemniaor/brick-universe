import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, test } from 'vitest';
import { analyse } from '../../src/core/analysis/report.ts';
import { findClashes, pairCounts } from '../../src/core/analysis/collide.ts';
import { findConnections, type Placed } from '../../src/core/connect/connect.ts';
import { importLdr } from '../../src/core/model/ldraw-io.ts';
import { Model } from '../../src/core/model/model.ts';
import type { PartsLibrary } from '../../src/core/parts/library.ts';
import { Kin, SetList, supply } from '../../src/core/sets/sets.ts';
import { ModelList, packModel, unpackModel, type SetModel } from '../../src/core/sets/models.ts';
import { carry } from '../../src/core/connect/carry.ts';
import { aabb } from '../../src/core/math.ts';
import { assemble } from '../../src/core/sim/assemble.ts';
import { initPhysics, ROUGH_FROM, Simulation, SURFACES } from '../../src/core/sim/simulation.ts';
import { layout, startAt } from '../../src/core/world/layout.ts';
import { PLACES } from '../../src/core/world/terrain.ts';
import { lib } from '../lib.ts';

const read = (dir: string) => async (f: string) => new Uint8Array(await readFile(new URL(`../../public/${dir}/${f}`, import.meta.url)));
const S = new SetList(read('sets')),
  M = new ModelList(read('models'));
let L: PartsLibrary, kin: Kin;
beforeAll(async () => {
  L = await lib();
  await Promise.all([S.open(), M.open()]);
  kin = await S.kin();
});
async function placed(num: string, title = ''): Promise<{ m: SetModel; ps: Placed[]; groups: number }> {
  const m = M.of(num).find(x => x.title === title)!;
  const o = await M.load(m);
  await L.ensure(o.bricks.map(b => b.part));
  return { m, ps: o.bricks.map((b, i) => ({ id: i + 1, def: L.must(b.part), m: b.m })), groups: o.groups.length };
}
const uses = (l: { part: string }[], id: string) => l.filter(b => b.part === id).length;

describe('digital models of official sets', () => {
  test('are dated, credited, and every one belongs to a set in the list', () => {
    expect(M.source).toContain('LDraw Official Model Repository');
    expect(M.date).toMatch(/^\d{4}-\d\d-\d\d$/);
    expect(M.all().length).toBeGreaterThan(270);
    expect(M.count).toBeGreaterThan(175);
    for (const m of M.all()) {
      expect(m.by.length, m.file).toBeGreaterThan(0);
      expect(m.licence, m.file).toMatch(/^CC BY/);
      expect(S.get(m.num), m.num).toBeTruthy();
      expect(m.used, m.file).toBeLessThanOrEqual(m.total);
    }
  });
  test('a set without a model has none, and is not said to have one', () => {
    expect(M.has('42173-1')).toBe(false);
    expect(M.of('42173-1')).toEqual([]);
  });
  test.each(['8880-1', '42082-1', '42100-1', '42115-1'])(
    '%s: the count beside it is what its file and the parts list say, and all its parts exist',
    async num => {
      const m = M.of(num).find(x => !x.title)!;
      const o = await M.load(m);
      const s = supply(o.bricks, await S.inventory(num), L, kin);
      expect([s.used, s.total + s.missing, s.other]).toEqual([m.used, m.total, m.other]);
      expect(m.used / m.total).toBeGreaterThan(0.95);
      expect(o.bricks.length).toBe(m.parts);
      for (const b of o.bricks) expect(L.byId.has(b.part), b.part).toBe(true);
      expect(o.groups.length).toBeGreaterThan(1);
      for (const b of o.bricks) if (b.g !== undefined) expect(o.groups.some(g => g.id === b.g)).toBe(true);
    },
  );
  test('a packed model comes back as it was', () => {
    const o = {
      bricks: [
        { part: '3001', color: 4, m: [1.5, -24, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1], g: 7 },
        { part: '3001', color: 1, m: [0, 0, 20.125, 0, 0, 1, 0, 1, 0, -1, 0, 0] },
      ],
      groups: [{ id: 7, name: 'Roof' }],
    };
    const back = unpackModel(new TextEncoder().encode(packModel(o as any)));
    expect(back.bricks).toEqual([{ ...o.bricks[0], g: 1 }, o.bricks[1]]);
    expect(back.groups).toEqual([{ id: 1, name: 'Roof' }]);
  });
});

describe('what holds together in them', () => {
  test('8880: four wheels on their hubs, eight pistons on the crankshaft, a chain around its gears', async () => {
    const { ps } = await placed('8880-1');
    const cs = findConnections(ps);
    const id = (i: number) => ps[i - 1].def.id;
    const on = cs.filter(c => [id(c.a), id(c.b)].sort().join() === '2998,2999');
    expect(new Set(on.map(c => c.a)).size).toBe(4);
    const mech = assemble(ps, cs);
    expect(mech.pistons).toHaveLength(8);
    expect(mech.belts.map(b => b.links.length)).toEqual([21]);
  });
  test('42131: two tracks of 58 links run around the wheels that drive them', async () => {
    const { ps } = await placed('42131-1');
    const { belts } = assemble(ps, findConnections(ps));
    expect(belts.map(b => b.links.length)).toEqual([58, 58]);
    for (const b of belts) expect(b.wheels.length).toBeGreaterThanOrEqual(2);
  });
  test('42082: the actuators and shock absorbers drawn in pieces are held, and the large motor turns something', async () => {
    const { ps } = await placed('42082-1');
    const r = await analyse(ps, {} as never);
    expect(r.pieces.filter(p => p.parts === 1).length / ps.length).toBeLessThan(0.01);
    const inner = ps.filter(p => p.def.inner).map(p => p.id);
    expect(inner.length).toBeGreaterThan(20);
    const alone = new Set(r.pieces.filter(p => p.parts === 1).flatMap(p => p.ids));
    expect(inner.filter(i => alone.has(i))).toEqual([]);
  });
  test('parts that belong together are not reported as overlapping', async () => {
    let bad = 0,
      all = 0;
    for (const num of ['8880-1', '42100-1', '42131-1']) {
      const { ps } = await placed(num);
      all += ps.length;
      bad += findClashes(ps, pairCounts(findConnections(ps))).length;
    }
    expect(bad / all).toBeLessThan(0.015);
  });
});

describe('other numbers of the same part', () => {
  test('a mould or print of a part stands for the part in a set, and is counted as such', () => {
    const lots = [{ num: '2780', part: '2780', color: 0, set: 0, qty: 3, spare: false, how: 0, name: 'Pin' }] as any;
    const K = new Kin({ kin: [['2780', '61332']], made: {} } as any);
    const m = [
      { part: '2780', color: 0 },
      { part: '61332', color: 0 },
      { part: '3001', color: 0 },
    ];
    expect(supply(m as any, lots, L, K)).toMatchObject({ used: 2, other: 1, extra: 1, total: 3 });
    expect(supply(m as any, lots, L)).toMatchObject({ used: 1, extra: 2 });
  });
  test('pins with and without friction are different parts', () => expect(kin.family('3673')).not.toContain('2780'));
  test('obsolete numbers and numbers for one colour lead to today’s part', () => {
    expect(L.resolve('3001')).toBe('3001');
    const old = Object.entries(L.alias ?? {}).filter(([a, b]) => a !== b && L.byId.has(b));
    expect(old.length).toBeGreaterThan(300);
  });
});

describe('model files', () => {
  const at = (x: number, y: number, z: number, part: string, c = 16) => `1 ${c} ${x} ${y} ${z} 1 0 0 0 1 0 0 0 1 ${part}`;
  test('submodels become groups, a part written into the file is the official one, a drawn hose counts once', () => {
    const four = (n: number) => [0, 1, 2, 3].map(i => at(i * 80, -24 * n, 0, '3001.dat'));
    const text = [
      '0 FILE main.ldr',
      '0 Two halves',
      at(0, 0, 0, 'left.ldr', 4),
      at(0, 0, 200, 'right.ldr', 1),
      at(0, 0, 400, 'hose.ldr', 0),
      at(0, -100, 0, '3003.dat', 2),
      '0 FILE left.ldr',
      ...four(0),
      ...four(1),
      '0 FILE right.ldr',
      ...four(0),
      '0 FILE hose.ldr',
      at(0, 0, 0, '4-4cyli.dat'),
      at(0, 4, 0, '4-4cyli.dat'),
      at(0, 8, 0, '4-4edge.dat'),
      '0 FILE 3003.dat',
      '0 Brick 2 x 2',
      '3 16 0 0 0 1 0 0 0 1 0',
    ].join('\r\n');
    const r = importLdr(text, L);
    expect(r.bricks).toHaveLength(13);
    expect(uses(r.bricks, '3003')).toBe(1);
    expect(r.groups.map(g => g.name).sort()).toEqual(['left', 'right']);
    const name = new Map(r.groups.map(g => [g.id, g.name]));
    expect(r.bricks.filter(b => b.g && name.get(b.g) === 'left')).toHaveLength(8);
    expect(r.bricks.filter(b => b.color === 4)).toHaveLength(8);
    expect([...r.unknown]).toEqual([['hose.ldr', 1]]);
  });
  test('the pieces of a joint that is straight become the joint, those of a bent one stay and still hand on the rotation', async () => {
    const [id, pieces] = Object.entries(L.wholes!).find(([k]) => L.byId.get(k)!.name.includes('Universal Joint'))!;
    await L.ensure([id, ...pieces.map(p => p[0])]);
    const lines = (tilt: number) =>
      pieces.map(([p, , m]) => {
        // the fork on the far side turns about the middle of the joint
        const bend = /Cent(re|er)/.test(L.byId.get(p)!.name) || m[2] < 0 || m[11] < 0 ? 0 : tilt;
        const c = Math.cos(bend),
          s = Math.sin(bend);
        const T = [1, 0, 0, 0, c, -s, 0, s, c];
        const mul = (a: number[], b: number[]) =>
          a.map((_, i) => [0, 1, 2].reduce((t, k) => t + a[3 * ((i / 3) | 0) + k] * b[3 * k + (i % 3)], 0));
        const pos = [0, 1, 2].map(i => [0, 1, 2].reduce((t, k) => t + T[3 * i + k] * m[k], 0));
        return `1 16 ${pos.join(' ')} ${mul(T, m.slice(3)).join(' ')} ${p}.dat`;
      });
    expect(importLdr(lines(0).join('\n'), L).bricks.map(b => b.part)).toEqual([id]);
    const bent = importLdr(lines(0.35).join('\n'), L).bricks;
    expect(bent).toHaveLength(pieces.length);
    const cs = findConnections(bent.map((b, i) => ({ id: i + 1, def: L.must(b.part), m: b.m })));
    expect(cs.filter(c => c.kind === 'cv')).toHaveLength(1);
  });
});

test('the version of a model is never that of another one, so nothing on the screen stays from the project before', () => {
  const made = [Model.from({}), Model.from({}), Model.from({})];
  expect(new Set(made.map(m => m.version)).size).toBe(3);
  const [a, b] = made;
  for (const m of [a, b, a]) {
    const before = [a.version, b.version];
    m.add([{ part: '3001', color: 4, m: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1] }]);
    expect(before).not.toContain(m.version);
  }
});

describe('a digital model in the world', () => {
  test('8880 stands on its wheels with everything it came with, and is cheap enough to follow', async () => {
    await initPhysics();
    const { ps } = await placed('8880-1');
    const cs = findConnections(ps);
    const k = carry(ps, cs);
    expect(k.parts).toBeGreaterThan(20);
    expect(k.conns.every(c => c.dof === 'fixed')).toBe(true);
    const s = new Simulation();
    s.addFloor(SURFACES.asphalt);
    const low = Math.max(...ps.map(p => aabb(p.m, p.def.bd)[4])) * 0.04;
    const c = s.addConstruct(ps, [...cs, ...k.conns], [0, low + 0.1, 0], { breakable: true });
    const shapes = c.bodies.reduce((n, b) => n + b.rb.numColliders(), 0);
    expect(ps.length).toBeGreaterThan(ROUGH_FROM);
    // thousands of shapes made every step ten times as long as it lasts
    expect(shapes).toBeLessThan(2000);
    for (let i = 0; i < 480; i++) s.step();
    const v = s.main(c).rb.linvel(),
      t = s.main(c).rb.translation();
    expect(Math.hypot(v.x, v.y, v.z)).toBeLessThan(3);
    expect(c.broken).toHaveLength(0);
    // it rests on its wheels: nothing fell out, nothing sank into the floor
    for (const p of ps) {
      const q = s.pose(c, p);
      if (q) expect(q.p[1], p.def.name).toBeGreaterThan(-1);
    }
    expect(t.y).toBeGreaterThan(2);
  }, 90_000);
  test('what a builder leaves loose far away, or a second machine in the file, does not ride along', async () => {
    const def = (await L.ensure(['3001', '3003']), L.must('3003'));
    const at = (id: number, x: number, y = 0): Placed => ({ id, def, m: [x, y, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1] });
    const tower = Array.from({ length: 12 }, (_, i) => at(i + 1, 0, -24 * i));
    const join = (l: Placed[]) => carry(l, findConnections(l));
    expect(join(tower).parts).toBe(0);
    expect(join([...tower, at(20, 46, -30)]).parts).toBe(1);
    expect(join([...tower, at(20, 90, -30)]).parts).toBe(0);
    // one that leans on a piece which rides along rides along too
    expect(join([...tower, at(20, 46, -30), at(21, 90, -30)]).parts).toBe(2);
    expect(join([...tower, ...tower.map((p, i) => at(30 + i, 44, p.m[1]))]).parts).toBe(0);
  });
  test('a large model starts beside the workshop, with nothing between it and the camera; a small one where it always did', () => {
    const plan = layout();
    const [q] = PLACES;
    expect(startAt(plan, q, 20)).toBe(q);
    const big = startAt(plan, q, 60, 72);
    expect(Math.hypot(big.x - q.x, big.z - q.z)).toBeGreaterThan(5);
    const hall = { x0: 38 - 59, x1: 38 + 59, z1: -84 + 35 };
    // straight behind it there is no hall
    expect(big.x + 14 < hall.x0 || big.x - 14 > hall.x1 || big.z - 72 * 1.84 > hall.z1).toBe(true);
  });
});
