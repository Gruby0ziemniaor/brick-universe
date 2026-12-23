import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { lib } from '../lib.ts';
import type { PartsLibrary } from '../../src/core/parts/library.ts';
import { Kit } from '../../src/core/ai/kit.ts';
import { trailChassis, type TrailSpec } from '../../src/core/ai/technic.ts';
import { findClashes, pairKey } from '../../src/core/analysis/collide.ts';
import { findConnections, type Placed } from '../../src/core/connect/connect.ts';
import { assemble } from '../../src/core/sim/assemble.ts';
import { buildTrains } from '../../src/core/sim/drivetrain.ts';
import { initPhysics, SURFACES } from '../../src/core/sim/simulation.ts';
import { planOffline } from '../../src/core/ai/plan.ts';
import { build, type BuildResult } from '../../src/core/ai/build.ts';
import { drive } from '../drive.ts';

let L: PartsLibrary;
beforeAll(async () => {
  L = await lib();
  await initPhysics();
});

async function chassis(o: TrailSpec = {}) {
  const k = new Kit();
  const g = trailChassis(k, o);
  expect(await L.ensure(k.items.map(i => i.part))).toEqual([]);
  const ps: Placed[] = k.items.map((b, i) => ({ id: i, def: L.must(b.part), m: b.m }));
  return { k, g, ps, cs: findConnections(ps) };
}

describe('wishbone chassis', () => {
  it('is one piece of real parts that do not run into each other', async () => {
    const { ps, cs } = await chassis();
    expect(findClashes(ps, new Set(cs.map(c => pairKey(c.a, c.b))))).toEqual([]);
    const m = assemble(ps, cs);
    expect(m.components.length).toBe(1);
    expect(m.springs.length).toBe(8);
    expect(buildTrains(m).filter(t => t.locked)).toEqual([]);
  });

  it('turns four, two front or two rear wheels, depending on the drive', async () => {
    for (const [drive, n] of [
      ['all', 4],
      ['front', 2],
      ['rear', 2],
    ] as const) {
      const { ps, cs } = await chassis({ drive });
      const m = assemble(ps, cs);
      const t = buildTrains(m).find(t => t.motors.some(h => ps[m.hinges[h].motor!.brick].def.id === '99499'))!;
      // one differential lets two wheels turn at different speeds, two let four wheels do so
      expect(t.dof, drive).toBe(drive === 'all' ? 3 : 2);
      const gears = ps.filter(p => p.def.id === '62821').length;
      expect(gears, drive).toBe(n / 2);
    }
  });
});

describe('off-road car from a Polish sentence', () => {
  let r: BuildResult;
  const plan = planOffline(
    'Zbuduj mi samochód terenowy 4x4 z niezależnym zawieszeniem, silnikiem, skrętnymi przednimi kołami i napędem na cztery koła.',
  );
  beforeAll(async () => {
    r = await build(L, plan);
  }, 60000);

  it('climbs with one wheel over a block while the others stay on the ground', () => {
    const { s, c, go, set } = drive(L, r);
    const hubs = () => c.bodies.filter(b => b.parts.some(p => p.def.id === '32496')).map(b => b.rb.translation());
    go(1);
    const y0 = hubs();
    expect(y0.length).toBe(4);
    const w = y0.reduce((a, b) => (b.z - b.x > a.z - a.x ? b : a));
    // a block as high as two plates in the way of one front wheel only
    s.addStatic(RAPIER.ColliderDesc.cuboid(2.5, 0.32, 5), SURFACES.asphalt, [w.x, 0.32, w.z + 12]);
    const rest = s.springs(c);
    set({ drive: 0.5 });
    const up = [0, 0, 0, 0];
    let press = 0;
    for (let i = 0; i < 300; i++) {
      s.step();
      hubs().forEach((b, j) => (up[j] = Math.max(up[j], b.y - y0[j].y)));
      press = Math.max(press, ...s.springs(c).map((v, j) => v - rest[j]));
    }
    up.sort((a, b) => b - a);
    expect(up[0]).toBeGreaterThan(0.55);
    expect(up[1]).toBeLessThan(0.2);
    expect(press).toBeGreaterThan(0.08);
    expect(c.broken.length).toBe(0);
  }, 90000);

  it('gets the running gear that was asked for, and drives', () => {
    expect([plan.kind, plan.style]).toEqual(['car', 'suv']);
    expect(plan.features).toContain('independent');
    expect(r.checks.pieces).toBe(1);
    expect(r.checks.clashes).toBe(0);
    expect(r.checks.gearsLocked).toBe(0);
    const { s, c, go, at, yaw, set } = drive(L, r);
    const wheels = () => {
      const turn = (b: (typeof c.bodies)[0]) => {
        const q = b.rb.rotation();
        return (Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)) * 180) / Math.PI;
      };
      const all = c.bodies.filter(b => b.parts.some(p => p.def.id === '32495')).map(b => turn(b) - yaw());
      return all.map(v => ((v + 540) % 360) - 180);
    };
    go(1);
    // it rests on its shock absorbers with a little of their travel used up
    for (const v of s.springs(c)) {
      expect(v).toBeGreaterThan(0.03);
      expect(v).toBeLessThan(0.4);
    }
    const p0 = at();
    set({ drive: 1 });
    go(1.5);
    expect(at()[2] - p0[2]).toBeGreaterThan(30);
    expect(Math.abs(yaw())).toBeLessThan(5);
    let y0 = yaw();
    set({ drive: 1, turn: 1 });
    go(1.2);
    expect(yaw() - y0).toBeLessThan(-20);
    expect(Math.max(...wheels().map(Math.abs))).toBeLessThan(35);
    y0 = yaw();
    set({ drive: 1, turn: -1 });
    go(1.6);
    expect(yaw() - y0).toBeGreaterThan(20);
    set({ drive: 1 });
    go(0.8);
    expect(Math.max(...wheels().map(Math.abs))).toBeLessThan(5);
    expect(c.broken.length).toBe(0);
    expect(c.unsolved).toBe(0);
  }, 180000);
});
