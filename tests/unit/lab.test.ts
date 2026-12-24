import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { lib } from '../lib.ts';
import type { PartsLibrary } from '../../src/core/parts/library.ts';
import { initPhysics, Simulation, SURFACES } from '../../src/core/sim/simulation.ts';
import { findConnections, type Placed } from '../../src/core/connect/connect.ts';
import { LabRun, TESTS, quakeG, type TestId } from '../../src/core/lab/lab.ts';
import { findFracture } from '../../src/core/analysis/fracture.ts';
import { releaseWork } from '../../src/core/analysis/structure.ts';
import type { ControlBinding } from '../../src/core/model/model.ts';
import { build } from '../../src/core/ai/build.ts';
import { planOffline } from '../../src/core/ai/plan.ts';

let L: PartsLibrary;
beforeAll(async () => {
  await initPhysics();
  L = await lib();
});
const at = (part: string, x: number, y: number, z: number): [string, number[]] => [part, [x, y, z, 1, 0, 0, 0, 1, 0, 0, 0, 1]];
async function model(l: [string, number[]][]): Promise<Placed[]> {
  await L.ensure(l.map(e => e[0]));
  return l.map(([p, m], i) => ({ id: i + 1, def: L.must(p), m }));
}
/** a hollow brick tower: four 2x4 bricks per course, laid in bond */
const tower = (courses: number) => {
  const l: [string, number[]][] = [];
  for (let c = 0; c < courses; c++) {
    const y = -c * 24;
    const turn = [0, 0, 1, 0, 1, 0, -1, 0, 0];
    if (c % 2) l.push(at('3001', -20, y, -40), at('3001', 60, y, -40), at('3001', -20, y, 40), at('3001', 60, y, 40));
    else l.push(['3001', [-40, y, 0, ...turn]], ['3001', [0, y, 0, ...turn]], ['3001', [40, y, 0, ...turn]], ['3001', [80, y, 0, ...turn]]);
  }
  return l;
};
async function run(ps: Placed[], id: TestId, params: Record<string, number> = {}, controls: ControlBinding[] = []) {
  const s = new Simulation();
  const r = new LabRun(s, ps, findConnections(ps), controls, id, params);
  for (let n = 0; n < 60000 && !r.done; n++) {
    s.step();
    if (n % 20 === 0) await new Promise(q => setImmediate(q));
  }
  const rep = r.report;
  r.stop();
  s.free();
  expect(rep, `${id} finished`).toBeTruthy();
  return rep!;
}
const row = (r: { rows: [string, string][] }, name: string) => r.rows.find(x => x[0] === name)?.[1];

describe('test laboratory', () => {
  it('runs every test to the end with a complete report', async () => {
    const ps = await model(tower(6));
    expect(findConnections(ps).length).toBe(80);
    for (const t of TESTS) {
      const r = await run(ps, t.id, { time: 5, hail: 10 });
      expect(r.headline.length, t.id).toBeGreaterThan(4);
      // a tower has no motor, so the endurance test has nothing to say about it
      expect(t.id === 'endurance' ? ['unsure'] : ['held', 'damaged', 'failed'], t.id).toContain(r.verdict);
      expect(Number.isFinite(r.peakForce) && Number.isFinite(r.peakUse), t.id).toBe(true);
      if (t.id !== 'endurance') expect(r.simTime, t.id).toBeGreaterThan(0.3);
      expect(
        r.curve.pts.every(p => p.every(Number.isFinite)),
        t.id,
      ).toBe(true);
      expect(r.off, t.id).toBeLessThanOrEqual(ps.length);
      expect(r.unsolved, t.id).toBe(0);
    }
  }, 110000);
  it('breaks more the higher the drop', async () => {
    const ps = await model(tower(12));
    const r = [];
    for (const height of [5, 60, 300]) r.push((await run(ps, 'drop', { height, pose: 2 })).broken);
    expect(r[0]).toBeLessThan(r[1]);
    expect(r[1]).toBeLessThan(r[2]);
  }, 60000);
  it('never opens more joints than the energy of the blow pays for', async () => {
    const ps = await model(tower(12));
    const conns = findConnections(ps);
    const by = new Map(ps.map(p => [p.id, p]));
    const loads = [{ part: ps.at(-1)!.id, f: [900, 200, 0] as [number, number, number] }];
    const cost = (l: number[]) => l.reduce((s, i) => s + releaseWork(conns[i], by.get(conns[i].a)!, by.get(conns[i].b)!), 0);
    const free = findFracture(ps, conns, loads, { strength: 1, gentle: false });
    expect(free.open.length).toBeGreaterThan(0);
    let last = -1;
    for (const energy of [0.001, 0.05, 0.2, 1]) {
      const f = findFracture(ps, conns, loads, { strength: 1, gentle: false, energy });
      expect(cost(f.open)).toBeLessThanOrEqual(energy * 0.4 + 1e-9);
      expect(f.open.length).toBeGreaterThanOrEqual(last);
      last = f.open.length;
    }
  });
  it('counts no energy that a hinged plank never had', async () => {
    const L = await lib();
    await initPhysics();
    const { default: RAPIER } = await import('@dimforge/rapier3d-compat');
    const { drive } = await import('../drive.ts');
    const { readFileSync } = await import('node:fs');
    const r = JSON.parse(readFileSync('tests/models/red_supercar.json', 'utf8'));
    await L.ensure(r.items.map((i: { part: string }) => i.part));
    const run = (hinged: boolean) => {
      const d = drive(L, r);
      d.go(0.2);
      const at: [number, number, number] = [0, 4, 45];
      const box = () => RAPIER.ColliderDesc.cuboid(20, 0.6, 12);
      const surface = { friction: 0.6, drag: 0 } as any;
      if (hinged) {
        const b = d.s.addDynamic(box(), at, 260 / (40 * 1.2 * 24));
        const base = d.s.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...at));
        d.s.world.createImpulseJoint(
          RAPIER.JointData.revolute({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }),
          base,
          b,
          true,
        );
      } else d.s.addStatic(box(), surface, at);
      d.s.launch(d.c, [0, 0, 130]);
      let e = 0;
      const f = d.s.fracture.bind(d.s);
      d.s.fracture = (...a: Parameters<typeof f>) => {
        e += a[5] ?? 0;
        return f(...a);
      };
      d.go(0.4);
      const mass = d.c.bodies.reduce((s, b) => s + b.mass, 0) / 1000;
      d.s.free();
      return { e, kinetic: 0.5 * mass * 1.3 ** 2 };
    };
    for (const h of [false, true]) {
      const q = run(h);
      expect(q.e).toBeLessThan(q.kinetic * 1.1);
    }
  }, 60000);
  it.each([
    ['', false],
    [', also when a wreck is followed with less work', true],
  ])(
    'does not let a knock add energy to the motion%s',
    async (_, spare) => {
      const r = await build(L, planOffline('small red car', 2), {});
      await L.ensure(r.items.map(i => i.part));
      const ps = r.items.map((b, i) => ({ id: i, def: L.must(b.part), m: b.m }));
      const s = new Simulation();
      const c = s.addConstruct(ps, findConnections(ps), [0, 60, 0], { breakable: true });
      s.addStatic(RAPIER.ColliderDesc.cuboid(300, 5, 300), SURFACES.concrete, [0, -5, 0]);
      const m = ps.reduce((q, p) => q + p.def.mass, 0);
      let peak = 0,
        start = 0,
        sunk = 0;
      for (let i = 0; i < 480; i++) {
        if (spare) s.spare();
        s.step();
        let e = 0;
        for (const b of c.bodies) {
          const v = b.rb.linvel(),
            p = b.rb.worldCom();
          if (i === 479 && p.y < 0) sunk++;
          if (i === 479) expect(p.y).toBeGreaterThan(-0.2);
          e += b.rb.mass() * (0.5 * (v.x ** 2 + v.y ** 2 + v.z ** 2) + 981 * p.y);
        }
        if (i === 1) start = e;
        if (i > 1) peak = Math.max(peak, e);
      }
      expect(start).toBeGreaterThan(m * 981 * 50);
      expect(peak).toBeLessThan(start * 1.03);
      expect(c.bodies.length).toBeGreaterThan(120);
      // nothing sinks into the floor, but for a single brick that the heaviest piece may press into it by some millimetres
      expect(sunk).toBeLessThan(2);
      expect(s.world.numSolverIterations).toBe(spare ? 5 : 12);
      // a whole model gets the full work again
      s.removeConstruct(c);
      s.spare();
      expect(s.world.numSolverIterations).toBe(12);
      s.free();
    },
    120000,
  );
  it('finds the tipping angle that the centre of mass predicts', async () => {
    const ps = await model(Array.from({ length: 9 }, (_, i) => at('3003', 0, -i * 24, 0)));
    const r = await run(ps, 'tilt', { max: 60, side: 1 });
    expect(r.headline).toMatch(/Tipped over/);
    expect(Math.abs(parseFloat(row(r, 'Tips over at')!) - parseFloat(row(r, 'Calculated tipping angle')!))).toBeLessThan(9);
  }, 30000);
  it('blows a light model over sooner than a heavy squat one', async () => {
    const thin = await run(await model(Array.from({ length: 14 }, (_, i) => at('3003', 0, -i * 24, 0))), 'wind', { speed: 200 });
    const flat = await run(await model([at('3001', 0, 0, 0), at('3001', 0, -24, 0)]), 'wind', { speed: 200 });
    expect(thin.headline).toMatch(/Blown over/);
    expect(flat.headline).not.toMatch(/Blown over/);
  }, 30000);
  it('carries more on a full footing than as a bridge', async () => {
    const beam: [string, number[]][] = [];
    for (let c = 0; c < 2; c++)
      for (let i = c ? -1 : 0; i < 5; i++) beam.push(['3001', [i * 80 + (c ? 40 : 0), -c * 24, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]]);
    const ps = await model(beam);
    const a = await run(ps, 'load', { max: 200 }),
      b = await run(ps, 'bridge', { max: 200 });
    expect(a.maxLoad!).toBeGreaterThan(b.maxLoad! * 2);
    expect(b.verdict).not.toBe('held');
  }, 60000);
  it('keeps the earthquake scale rising', () => {
    for (let i = 2; i <= 10; i++) expect(quakeG(i)).toBeGreaterThan(quakeG(i - 1));
  });
});
