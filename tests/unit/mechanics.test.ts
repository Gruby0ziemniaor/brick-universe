import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { lib } from '../lib.ts';
import type { PartsLibrary } from '../../src/core/parts/library.ts';
import { findConnections, type Placed } from '../../src/core/connect/connect.ts';
import { findClashes, pairKey } from '../../src/core/analysis/collide.ts';
import { assemble } from '../../src/core/sim/assemble.ts';
import { buildTrains, nullspace, ratioFrom } from '../../src/core/sim/drivetrain.ts';
import { initPhysics, Simulation, SURFACES, qaxis, qrot, G } from '../../src/core/sim/simulation.ts';
import { failing, Structure } from '../../src/core/analysis/structure.ts';
import { at, axisAngle, RZ } from '../../src/core/math.ts';
import { boom, boomBase, carChassis, Kit, skidChassis, slewPlatform, stick, X, Y, Z } from '../../src/core/ai/kit.ts';

let L: PartsLibrary;
beforeAll(async () => {
  L = await lib();
  await initPhysics();
});
const P = (id: number, part: string, x: number, y: number, z: number, r?: number[]): Placed => ({
  id,
  def: L.must(part),
  m: at(x, y, z, r),
});
async function parts(k: Kit) {
  expect(await L.ensure(k.items.map(i => i.part))).toEqual([]);
  return k.items.map((b, i): Placed => ({ id: i, def: L.must(b.part), m: b.m }));
}
const analyse = (ps: Placed[]) => {
  const cs = findConnections(ps);
  const m = assemble(ps, cs);
  return { cs, m, trains: buildTrains(m), clashes: findClashes(ps, new Set(cs.map(c => pairKey(c.a, c.b)))) };
};
const floor = (s: Simulation, surface = SURFACES.asphalt) => s.addStatic(RAPIER.ColliderDesc.cuboid(3000, 5, 3000), surface, [0, -5, 0]);

describe('rigid analysis', () => {
  it('one pin turns, two pins lock', () => {
    const beams = [P(1, '32524', 0, 0, 0), P(2, '32524', 0, 20, 0), P(3, '2780', 0, 10, 0, RZ(1))];
    expect(analyse(beams).m.islands.length).toBe(2);
    expect(analyse([...beams, P(4, '2780', 0, 10, 40, RZ(1))]).m.islands.length).toBe(1);
  });
  it('a triangle of beams is rigid, a parallelogram is not', () => {
    // 3-4-5 triangle: 80, 60 and 100 LDU between holes
    const k = new Kit();
    k.beam(5, [0, 0, 40], Z, Y);
    k.beam(5, [30, 20, 0], X, Y);
    const h: [number, number, number] = [60, 0, 80];
    const a = Math.atan2(-60, 80);
    void h;
    k.items.push({ part: '32524', color: 0, m: [30, 40, 40, ...axisAngle([0, 1, 0], a)] });
    const tri = k.items.map((b, i) => ({ id: i, def: L.must(b.part), m: b.m }));
    expect(tri.length).toBe(3);
    const pl = new Kit();
    for (const x of [0, 80]) pl.beam(5, [x, 0, 40], Z, Y);
    for (const z of [0, 80]) pl.beam(5, [40, 20, z], X, Y);
    for (const x of [0, 80]) for (const z of [0, 80]) pl.pin([x, 10, z], Y);
    const m = analyse(pl.items.map((b, i) => ({ id: i, def: L.must(b.part), m: b.m }))).m;
    expect(m.islands.length).toBe(4);
    expect(m.hinges.length).toBe(4);
  });
  it('finds independent motions of linked gears', () => {
    expect(
      nullspace(
        [
          [1, 2, 0],
          [0, 1, 3],
        ],
        3,
      )[0].length,
    ).toBe(1);
    expect(
      nullspace(
        [
          [1, 1, 0],
          [0, 1, 1],
          [1, 0, 1],
        ],
        3,
      )[0].length,
    ).toBe(0);
    expect(nullspace([[1, 1, -2]], 3)[0].length).toBe(2);
  });
  it('computes gear ratios from tooth counts', async () => {
    const k = new Kit();
    k.tbrick(8, [0, 0, 0], 'x');
    k.axle(4, [-20, 10, 0], Z);
    k.axle(4, [20, 10, 0], Z);
    k.gear(8, [-20, 10, 20], Z);
    k.gear(24, [20, 10, 20], Z);
    const a = analyse(await parts(k));
    expect(a.clashes.length).toBe(0);
    expect(a.m.meshes.length).toBe(1);
    const t = a.trains[0];
    const r = [...ratioFrom(t, t.hinges[0]).values()].map(Math.abs).sort();
    expect(r[0]).toBeCloseTo(1 / 3, 5);
  });
});

describe('mechanical modules', () => {
  const heavy = async () => {
    const k = new Kit();
    const c = skidChassis(k, { heavy: true });
    const s = slewPlatform(k, c.deck, 0);
    k.within(at(0, 0, s.z), () => {
      const b = boomBase(k, s.top, -180);
      k.within(at(0, b.yp, b.zp, axisAngle(X, -0.6)), () => {
        boom(k, { color: 14, stick: true });
        k.within(at(0, 40, -280, axisAngle(X, 1.6)), () => stick(k, { color: 14, bucket: 0 }));
      });
    });
    return { k, c };
  };
  it.each([
    [
      'skid chassis',
      async () => {
        const k = new Kit();
        skidChassis(k);
        return { k, motors: 2 };
      },
    ],
    [
      'car chassis',
      async () => {
        const k = new Kit();
        carChassis(k);
        return { k, motors: 3 };
      },
    ],
    ['excavator', async () => ({ k: (await heavy()).k, motors: 5 })],
  ] as const)('%s is one connected, clash-free, unjammed mechanism', async (_n, make) => {
    const { k, motors } = await make();
    const a = analyse(await parts(k));
    expect(a.clashes).toEqual([]);
    expect(a.m.components.length).toBe(1);
    expect(a.m.unresolved).toEqual([]);
    expect(a.trains.filter(t => t.motors.length).length).toBe(motors);
    expect(a.trains.every(t => !t.locked)).toBe(true);
  });
  it('worm joints are 40:1', async () => {
    const { k } = await heavy();
    const a = analyse(await parts(k));
    const w = a.trains.filter(t => t.worm);
    expect(w.length).toBe(2);
    for (const t of w) expect(Math.min(...[...ratioFrom(t, t.motors[0]).values()].map(Math.abs))).toBeCloseTo(1 / 40, 4);
  });
});

describe('physics', () => {
  it('free fall matches g t²/2', () => {
    const s = new Simulation();
    const c = s.addConstruct([P(1, '3001', 0, 0, 0)], [], [0, 500, 0]);
    const y0 = s.main(c).rb.translation().y;
    for (let i = 0; i < 120; i++) s.step();
    expect(y0 - s.main(c).rb.translation().y).toBeCloseTo(0.5 * G * 0.25, -1);
    s.free();
  });
  it('uses the true weight of the parts', () => {
    const s = new Simulation();
    const ps = [P(1, '3001', 0, 0, 0), P(2, '3003', 20, -24, 0)];
    const c = s.addConstruct(ps, findConnections(ps));
    s.step();
    expect(s.main(c).rb.mass()).toBeCloseTo(ps[0].def.mass + ps[1].def.mass, 2);
    s.free();
  });
  it('friction decides whether a brick slides down a slope', () => {
    const slide = (surf: (typeof SURFACES)[string]) => {
      const s = new Simulation();
      const a = 0.3;
      const q = qaxis([0, 0, 1], a);
      s.addStatic(RAPIER.ColliderDesc.cuboid(200, 2, 200), surf, [0, -2 / Math.cos(a), 0], q);
      const c = s.addConstruct([P(1, '3001', 0, 0, 0)], [], [0, 2, 0]);
      const b = s.main(c).rb;
      b.setRotation(q, true);
      for (let i = 0; i < 120; i++) s.step();
      const x = b.translation().x;
      for (let i = 0; i < 240; i++) s.step();
      const d = Math.abs(b.translation().x - x);
      s.free();
      return d;
    };
    expect(slide(SURFACES.ice)).toBeGreaterThan(50);
    expect(slide(SURFACES.rubber)).toBeLessThan(1);
  });
  it('motors do nothing without a battery', async () => {
    const k = new Kit();
    const g = skidChassis(k).ground;
    const ps = await parts(k);
    const s = new Simulation();
    floor(s);
    const c = s.addConstruct(ps, findConnections(ps), [0, g * 0.04 + 0.1, 0]);
    for (const q of k.controls) s.setInput(c, q.index, 1);
    for (let i = 0; i < 240; i++) s.step();
    expect(c.powered).toBe(false);
    expect(Math.abs(s.main(c).rb.translation().z)).toBeLessThan(1);
    s.free();
  });
  it('a car drives at the speed its motors and wheels allow, and steers', async () => {
    const k = new Kit();
    const g = carChassis(k).ground;
    const ps = await parts(k);
    const s = new Simulation();
    floor(s);
    const c = s.addConstruct(ps, findConnections(ps), [0, g * 0.04 + 0.2, 0], { assumePower: true });
    for (let i = 0; i < 240; i++) s.step();
    const drive = (v: number, st: number, n: number) => {
      for (const q of k.controls) s.setInput(c, q.index, q.mode === 'servo' ? st : v * (q.invert ? -1 : 1), q.mode, q.speed);
      for (let i = 0; i < n; i++) s.step();
    };
    drive(1, 0, 480);
    const v = s.main(c).rb.linvel();
    const ideal = (380 / 60) * 2 * Math.PI * (40 / 24) * 2.8;
    expect(v.z).toBeGreaterThan(ideal * 0.85);
    expect(v.z).toBeLessThan(ideal * 1.02);
    expect(Math.abs(v.x)).toBeLessThan(ideal * 0.12);
    const yaw = () => {
      const f = qrot(s.main(c).rb.rotation(), [0, 0, 1]);
      return Math.atan2(f[0], f[2]);
    };
    const y0 = yaw();
    drive(0.5, 1, 240);
    const right = Math.atan2(Math.sin(yaw() - y0), Math.cos(yaw() - y0));
    expect(right).toBeLessThan(-0.3);
    expect(c.breaks.length).toBe(0);
    drive(0, 0, 360);
    expect(Math.hypot(s.main(c).rb.linvel().x, s.main(c).rb.linvel().z)).toBeLessThan(2);
    s.free();
  });
  it('a tracked chassis drives forward and turns right when the left side is faster', async () => {
    const k = new Kit();
    const g = skidChassis(k).ground;
    const ps = await parts(k);
    const s = new Simulation();
    floor(s);
    const c = s.addConstruct(ps, findConnections(ps), [0, g * 0.04 + 0.2, 0], { assumePower: true });
    for (let i = 0; i < 120; i++) s.step();
    const drive = (l: number, r: number, n: number) => {
      for (const q of k.controls) s.setInput(c, q.index, (q.name.startsWith('Left') ? l : r) * (q.invert ? -1 : 1), q.mode, q.speed);
      for (let i = 0; i < n; i++) s.step();
    };
    drive(1, 1, 240);
    expect(s.main(c).rb.linvel().z).toBeGreaterThan(60);
    const f0 = qrot(s.main(c).rb.rotation(), [0, 0, 1]);
    drive(1, -1, 90);
    const f1 = qrot(s.main(c).rb.rotation(), [0, 0, 1]);
    expect(f0[2] * f1[0] - f0[0] * f1[2]).toBeLessThan(-0.1);
    expect(c.breaks.length).toBe(0);
    s.free();
  });
  it('light bricks float and motors sink', () => {
    const s = new Simulation();
    s.water = () => ({ h: 0 });
    const a = s.addConstruct([P(1, '3001', 0, 0, 0)], [], [0, -3, 0]);
    const b = s.addConstruct([P(2, '99499', 0, 0, 0)], [], [40, 0, 0]);
    for (let i = 0; i < 720; i++) s.step();
    expect(s.main(a).rb.translation().y).toBeGreaterThan(-1.2);
    expect(s.main(b).rb.translation().y).toBeLessThan(-3);
    s.free();
  });
});

describe('structure', () => {
  const stack = (n: number) => Array.from({ length: n }, (_, i) => P(i, '3001', 0, -24 * i, 0));
  it('balances forces: the pull through a joint equals the load', () => {
    const ps = stack(2);
    const s = new Structure(ps, findConnections(ps), { ground: new Set([0]) });
    const r = s.solve([{ part: 1, f: [0, -2, 0], at: [0, -24, 0] }]);
    expect(r.residual).toBeLessThan(1e-4);
    expect(r.joints.reduce((q, j) => q + j.pull, 0)).toBeCloseTo(2, 1);
  });
  it('more studs carry more', () => {
    const cap = (dx: number) => {
      const ps = [P(0, '3001', 0, 0, 0), P(1, '3001', dx, -24, 0)];
      return new Structure(ps, findConnections(ps), { ground: new Set([0]) }).capacity([{ part: 1, f: [0, -1, 0] }], [0, 9.81, 0]).factor;
    };
    expect(cap(0)).toBeGreaterThan(cap(60) * 2);
  });
  it('a longer cantilever is weaker', () => {
    const cap = (n: number) => {
      const ps = Array.from({ length: n }, (_, i) => P(i, '3001', i * 40, (i % 2) * 24, 0));
      return new Structure(ps, findConnections(ps), { ground: new Set([0]) }).capacity([{ part: n - 1, f: [0, 1, 0] }], [0, 9.81, 0])
        .factor;
    };
    expect(cap(3)).toBeGreaterThan(cap(6) * 1.4);
  });
  it('shares load across an interface before calling it broken', () => {
    const ps = stack(2);
    const s = new Structure(ps, findConnections(ps), { ground: new Set([0]) });
    expect(failing(s.solve([{ part: 1, f: [0, -10, 0], at: [0, -24, 0] }]).joints).length).toBe(0);
    expect(failing(s.solve([{ part: 1, f: [0, -40, 0], at: [0, -24, 0] }]).joints).length).toBe(8);
  });
  it('a tower survives a small drop and breaks in a big one', () => {
    const drop = (h: number) => {
      const s = new Simulation();
      floor(s, SURFACES.concrete);
      const ps = [...Array.from({ length: 12 }, (_, i) => P(i, '3001', (i % 2) * 40, -24 * i, 0))];
      const c = s.addConstruct(ps, findConnections(ps), [0, h + 0.96, 0]);
      for (let i = 0; i < 480; i++) s.step();
      const n = c.broken.length;
      s.free();
      return n;
    };
    expect(drop(1)).toBe(0);
    expect(drop(200)).toBeGreaterThan(0);
  });
});
