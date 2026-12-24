import { beforeAll, describe, expect, it } from 'vitest';
import { findClashes, pairKey } from '../../src/core/analysis/collide.ts';
import { cornerOf } from '../../src/core/analysis/insight.ts';
import { balance } from '../../src/core/analysis/insight.ts';
import { findConnections, type Placed } from '../../src/core/connect/connect.ts';
import { SceneIndex } from '../../src/core/connect/snap.ts';
import { COMMON, joins, placesFor, pointKind, suggest, taken } from '../../src/core/connect/suggest.ts';
import { makeTemplate } from '../../src/core/library/constructions.ts';
import { IDENT, aabb, at } from '../../src/core/math.ts';
import { Model, modelBounds } from '../../src/core/model/model.ts';
import type { PartsLibrary } from '../../src/core/parts/library.ts';
import { initPhysics, LDU, Simulation, SURFACES } from '../../src/core/sim/simulation.ts';
import { alignMoves } from '../../src/core/model/align.ts';
import { family, swaps } from '../../src/core/connect/swap.ts';
import { lib } from '../lib.ts';

let L: PartsLibrary;
beforeAll(async () => {
  L = await lib();
  await initPhysics();
  expect(await L.ensure(COMMON.map(c => c[0]))).toEqual([]);
});
const one = async (part: string, m = IDENT.slice(), id = 1): Promise<Placed> => {
  await L.ensure([part]);
  return { id, def: L.must(part), m };
};
const scene = (ps: Placed[]) => {
  const ix = new SceneIndex();
  for (const p of ps) ix.add(p);
  return ix;
};

describe('what fits on a part', () => {
  it.each(['32316', '3001', '3705', '2780', '6628', '58121', '99499', '3713', '14720', '3023', '56908', '3648b'])(
    'every part offered for %s holds there and overlaps nothing',
    async part => {
      const p = await one(part);
      const { fits } = await suggest(scene([p]), L, 1, new Set());
      expect(fits.length).toBeGreaterThan(0);
      for (const f of fits) {
        const ps = [p, { id: 2, def: L.must(f.part), m: f.m }];
        const cs = findConnections(ps);
        expect(cs.length, f.part).toBe(f.points);
        expect(cs.length, f.part).toBeGreaterThan(0);
        expect(findClashes(ps, new Set(cs.map(c => pairKey(c.a, c.b)))), f.part).toEqual([]);
      }
    },
  );
  it('offers what a builder would reach for', async () => {
    const of = async (part: string) => (await suggest(scene([await one(part)]), L, 1, new Set())).fits;
    expect((await of('32316')).map(f => f.part)).toEqual(expect.arrayContaining(['2780', '6558', '3673', '3705']));
    expect((await of('3705')).map(f => f.part)).toEqual(expect.arrayContaining(['3713', '3647', '3649', '32270', '61903', '56908']));
    expect((await of('3001')).map(f => f.part)).toEqual(expect.arrayContaining(['3001', '3020', '3069b']));
    // a shaft belongs in the motor, not in one of the holes that hold the motor
    expect((await of('58121')).find(f => f.part === '3705')!.at).toBe('motor');
    // nothing is offered that is only there by its looks
    expect((await of('3001')).some(f => /Pin|Axle/.test(L.must(f.part).name))).toBe(false);
  });
  it('sees what is taken and what is in the way', async () => {
    const beam = await one('32316');
    const ix = scene([beam]);
    const pin = (await suggest(ix, L, 1, new Set())).fits.find(f => f.part === '2780')!;
    ix.add({ id: 2, def: L.must('2780'), m: pin.m });
    const r = await suggest(ix, L, 1, taken(ix.connections(beam)));
    expect(r.free.get('pinHole')).toBe(4);
    const next = r.fits.find(f => f.part === '2780')!;
    expect(next.m.slice(0, 3)).not.toEqual(pin.m.slice(0, 3));
    // a brick shut in between two others has nothing to offer
    const wall = scene([await one('3001', at(0, 0, 0), 1), await one('3001', at(0, -24, 0), 2), await one('3001', at(0, 24, 0), 3)]);
    expect((await suggest(wall, L, 1, taken(wall.connections(wall.parts.get(1)!)))).fits).toEqual([]);
  });
  it('names connection points', async () => {
    const kinds = async (part: string) => {
      const d = (await one(part)).def;
      return [...new Set(d.con.map(c => pointKind(c, d)))].sort();
    };
    expect(await kinds('3001')).toEqual(['stud', 'tube']);
    expect(await kinds('3705')).toEqual(['axle']);
    expect(await kinds('58121')).toEqual(expect.arrayContaining(['motor', 'pinHole']));
    expect(await kinds('3648b')).toEqual(expect.arrayContaining(['axleHole']));
    expect(await kinds('6628')).toEqual(expect.arrayContaining(['ball', 'pin']));
  });
});

describe('where a held part fits', () => {
  it('points at the free holes only', async () => {
    const beam = await one('32316');
    const pin = [{ def: L.must('2780'), m: IDENT.slice() }];
    expect(placesFor(pin, [beam], new Set())).toHaveLength(10); // five holes, two ends
    const ix = scene([beam, { id: 2, def: L.must('2780'), m: (await suggest(scene([beam]), L, 1, new Set())).fits[0].m }]);
    expect(placesFor(pin, [beam], taken(ix.connections(beam)))).toHaveLength(8);
    // a brick goes on studs, a pin does not
    const brick = await one('3001');
    expect(placesFor([{ def: L.must('3003'), m: IDENT.slice() }], [brick], new Set()).length).toBeGreaterThanOrEqual(16);
    expect(placesFor(pin, [brick], new Set())).toEqual([]);
  });
  it('knows which points belong together', async () => {
    const g = (await one('3648b')).def,
      a = (await one('3705')).def,
      b = (await one('32316')).def;
    const hole = g.con.find(c => pointKind(c, g) === 'axleHole')!;
    expect(joins(a.con[0], a, hole, g)).toBe(true);
    expect(joins(hole, g, a.con[0], a)).toBe(true);
    expect(joins(a.con[0], a, a.con[0], a)).toBe(false);
    expect(joins(b.con[0], b, hole, g)).toBe(false);
  });
});

describe('left, right and the springs', () => {
  it('a car carries more on the side a weight lies on', async () => {
    const t = (await makeTemplate('trail-4x4', L))!;
    await L.ensure([...t.bricks.map(b => b.part), '84599']);
    const ps = t.bricks.map((b, i) => ({ id: i + 1, def: L.must(b.part), m: b.m }));
    const even = balance(ps, -1)!;
    // the front points to -z and up to -y, so the left hand points to +x: turning right drives towards -x (see VEH tests)
    const heavy = balance([...ps, { id: 999, def: L.must('84599'), m: at(200, -200, 0) }], -1)!;
    expect(heavy.left).toBeGreaterThan(even.left + 0.05);
    const b = modelBounds(ps);
    expect(cornerOf([150, 0, -200], b, -1)).toEqual({ front: true, side: 'left' });
    expect(cornerOf([-150, 0, 200], b, -1)).toEqual({ front: false, side: 'right' });
    expect(cornerOf([150, 0, -200], b, 1)).toEqual({ front: false, side: 'right' });
  });
  it('the gauges show the load: a heavier car presses its springs in further, at all four wheels', async () => {
    const t = (await makeTemplate('trail-4x4', L))!;
    await L.ensure(t.bricks.map(b => b.part));
    const ps = t.bricks.map((b, i) => ({ id: i + 1, def: L.must(b.part), m: b.m }));
    const low = Math.max(...ps.map(p => aabb(p.m, p.def.bd)[4]));
    const run = (extra: number) => {
      const s = new Simulation();
      try {
        s.addFloor(SURFACES.asphalt);
        const c = s.addConstruct(ps, findConnections(ps), [0, low * LDU + 0.02, 0], { breakable: false });
        const body = s.main(c);
        s.beforeStep = () => {
          body.rb.resetForces(true);
          body.rb.addForce({ x: 0, y: -extra * 1e5, z: 0 }, true);
        };
        for (let i = 0; i < 480; i++) s.step();
        return s.springStates(c);
      } finally {
        s.free();
      }
    };
    // the springs are fitted under tension, so the bare chassis alone does not move them yet
    const a = run(0),
      b = run(15);
    expect(a.length).toBeGreaterThanOrEqual(4);
    const corners = (l: typeof a) => {
      const m = new Map<string, number>();
      for (const x of l) {
        const c = cornerOf(x.at, modelBounds(ps), -1);
        m.set(`${c.front} ${c.side}`, x.mm);
        expect(x.use).toBeGreaterThan(-0.05);
        expect(x.use).toBeLessThan(1.05);
        expect(x.mm / x.stroke).toBeCloseTo(x.use, 5);
      }
      return m;
    };
    const A = corners(a),
      B = corners(b);
    expect([...A.keys()].sort()).toEqual(['false left', 'false right', 'true left', 'true right']);
    for (const k of A.keys()) expect(B.get(k)!, k).toBeGreaterThan(A.get(k)! + 0.8);
  }, 60_000);
});

it('a group gets a new name in one step', async () => {
  const m = new Model();
  const ids = m.add([
    { part: '3001', color: 4, m: at(0, 0, 0) },
    { part: '3001', color: 4, m: at(0, -24, 0) },
  ]);
  const g = m.group(ids, 'Group 1');
  m.renameGroup(g, '  Nadwozie ');
  expect(m.groups[0].name).toBe('Nadwozie');
  m.renameGroup(g, '   ');
  expect(m.undoStack).toHaveLength(3);
  m.undo();
  expect(m.groups[0].name).toBe('Group 1');
});

describe('a similar part in the same place', () => {
  it('finds the family, the closest size first', () => {
    const f = (id: string) => family(L, id).map(r => r.id);
    expect(f('3705').slice(0, 8)).toEqual(expect.arrayContaining(['32073', '4519']));
    expect(f('3001').slice(0, 6)).toEqual(expect.arrayContaining(['3002', '3010']));
    expect(f('2780')).toEqual(expect.arrayContaining(['3673', '6558']));
    // never the part itself, never one that is hidden
    for (const id of ['3705', '3001', '2780']) {
      expect(f(id)).not.toContain(id);
      expect(f(id).some(x => L.byId.get(x)!.hidden)).toBe(false);
    }
    expect(f('no-such-part')).toEqual([]);
  });
  it('keeps every neighbour and stays clear of the others', async () => {
    const t = (await makeTemplate('trail-4x4', L))!;
    await L.ensure(t.bricks.map(b => b.part));
    const ix = new SceneIndex();
    t.bricks.forEach((b, i) => ix.add({ id: i + 1, def: L.must(b.part), m: b.m }));
    let n = 0;
    for (const p of [...ix.parts.values()].filter((_, i) => i % 9 === 0)) {
      const from = family(L, p.def.id, 12).map(r => r.id);
      await L.ensure(from);
      const old = new Set(ix.connections(p).map(c => (c.a === p.id ? c.b : c.a)));
      for (const s of await swaps(ix, L, p.id, from, { limit: 3 })) {
        const q = { id: p.id, def: L.must(s.part), m: s.m };
        const cs = ix.connections(q);
        const now = new Set(cs.map(c => (c.a === p.id ? c.b : c.a)));
        for (const k of old) expect(now.has(k), `${p.def.id} -> ${s.part}`).toBe(true);
        expect(ix.clashes(q, cs), `${p.def.id} -> ${s.part}`).toEqual([]);
        n++;
      }
    }
    expect(n).toBeGreaterThan(15);
  }, 60_000);
  it('refuses a part that is too short for the holes in use, and warns about other teeth', async () => {
    const beam = await one('32316');
    const X = (x: number): number[] => beam.def.con.filter(c => pointKind(c, beam.def) === 'pinHole').map(c => c.p[0] + x);
    expect(X(0)).toHaveLength(5);
    const ix = scene([beam]);
    let used = new Set<string>();
    // a pin at each end
    for (let i = 0; i < 2; i++) {
      const f = (await suggest(ix, L, 1, used)).fits.find(f => f.part === '2780')!;
      ix.add({ id: 2 + i, def: L.must('2780'), m: f.m });
      used = taken(ix.connections(beam));
    }
    await L.ensure(['32523', '32524', '43857']);
    const got = (await swaps(ix, L, 1, ['32523', '32524', '43857'])).map(s => s.part);
    const apart = Math.max(...[0, 1, 2].map(k => Math.abs(ix.parts.get(2)!.m[k] - ix.parts.get(3)!.m[k])));
    expect(apart).toBeGreaterThan(40);
    expect(got).toEqual(['32524']);
    const gear = await one('3648b');
    await L.ensure(['3649', '3650c']);
    const g = await swaps(scene([gear]), L, 1, ['3649', '3650c']);
    expect(g.find(s => s.part === '3649')!.teeth).toBe(true);
    expect(g.find(s => s.part === '3650c')!.teeth).toBeUndefined();
  });
  it('lines parts up by edge or middle and keeps groups together', async () => {
    const d = (await one('3001')).def,
      s = (await one('3005')).def;
    const l = [
      { id: 1, def: d, m: at(0, 0, 0) },
      { id: 2, def: s, m: at(130, 0, 40), g: 1 },
      { id: 3, def: s, m: at(150, 0, 40), g: 1 },
    ];
    const low = alignMoves(l, 0, 'low');
    expect(low.has(1)).toBe(false);
    expect(low.get(2)).toEqual([-160, 0, 0]);
    expect(low.get(3)).toEqual([-160, 0, 0]);
    expect(alignMoves(l, 0, 'high').get(1)![0]).toBeCloseTo(120, 5);
    const mid = alignMoves(l, 2, 'mid');
    for (const v of mid.values()) expect(Math.abs(v[2] % 10)).toBe(0);
    expect(alignMoves(l, 1, 'low').size).toBe(0);
  });
});
