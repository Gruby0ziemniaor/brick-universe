import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { lib } from '../lib.ts';
import type { PartsLibrary } from '../../src/core/parts/library.ts';
import { Kit } from '../../src/core/ai/kit.ts';
import { trailChassis, type TrailSpec } from '../../src/core/ai/technic.ts';
import { findClashes, pairKey } from '../../src/core/analysis/collide.ts';
import { findConnections, type Placed } from '../../src/core/connect/connect.ts';
import { assemble } from '../../src/core/sim/assemble.ts';
import { buildTrains, evenRates, ratioFrom } from '../../src/core/sim/drivetrain.ts';
import { initPhysics, Simulation, SURFACES } from '../../src/core/sim/simulation.ts';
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

describe('truck chassis with a swinging solid axle', () => {
  it('is one piece without clashes, whichever wheels are driven', async () => {
    for (const drive of ['all', 'rear', 'front'] as const) {
      const { ps, cs } = await chassis({ solid: true, drive });
      expect(findClashes(ps, new Set(cs.map(c => pairKey(c.a, c.b)))), drive).toEqual([]);
      const m = assemble(ps, cs);
      expect(m.components.length, drive).toBe(1);
      expect(m.springs.length, drive).toBe(4);
      expect(buildTrains(m).filter(t => t.locked)).toEqual([]);
      expect(ps.filter(p => p.def.id === '62821').length, drive).toBe(drive === 'all' ? 2 : 1);
    }
  });

  /** the chassis alone on a flat floor, with a block of the given height under one wheel */
  async function stand(block?: { front: boolean; h: number }) {
    const { k, g, ps, cs } = await chassis({ solid: true });
    const s = new Simulation();
    s.addFloor(SURFACES.asphalt);
    const h = block?.h ?? 0;
    // the front points to +z here
    if (block) s.addStatic(RAPIER.ColliderDesc.cuboid(4, h / 2, 5), SURFACES.asphalt, [-8.4, h / 2, block.front ? 10.4 : -10.4]);
    const c = s.addConstruct(ps, cs, [0, g.ground * 0.04 + h + 0.3, 0], { assumePower: true });
    const go = (t: number) => {
      for (let i = 0; i < t * 240; i++) s.step();
    };
    const roll = (part: string) => {
      const r = c.bodies.find(b => b.parts.some(p => p.def.id === part))!.rb.rotation();
      return (Math.asin(2 * (r.x * r.y + r.w * r.z)) * 180) / Math.PI;
    };
    /** heights of the wheels, the two in front first */
    const wheels = () =>
      c.bodies
        .filter(b => b.parts.some(p => p.def.id === '56908'))
        .map(b => b.rb.translation())
        .sort((a, b) => b.z - a.z)
        .map(p => p.y);
    const m = c.mech;
    const pivot = m.hinges.find(q => q.conns.some(x => [x.a, x.b].some(i => ps[i].def.id === '3673' && ps[i].m[2] > 300)))!;
    return { k, s, c, ps, go, roll, wheels, pivot };
  }

  it('comes down on its four wheels and does not hang in the air', async () => {
    const { go, wheels } = await stand();
    const y0 = wheels();
    go(1);
    const y = wheels();
    expect(y.length).toBe(4);
    for (const [i, v] of y.entries()) expect(y0[i] - v).toBeGreaterThan(0.2);
    expect(Math.max(...y) - Math.min(...y)).toBeLessThan(0.15);
  }, 60000);

  it('keeps all wheels on uneven ground by swinging', async () => {
    const flat = await stand();
    flat.go(1);
    const y = flat.wheels();
    for (const front of [true, false]) {
      const { go, wheels, c, pivot } = await stand({ front, h: 2 });
      go(2);
      const up = wheels().map((v, i) => v - y[i]);
      // one wheel stands on the block, 2 cm up; the other three are where they were
      const [a, b] = front ? [up.slice(0, 2), up.slice(2)] : [up.slice(2), up.slice(0, 2)];
      expect(Math.max(...a), `front ${front}`).toBeGreaterThan(1.8);
      expect(Math.min(...a), `front ${front}`).toBeLessThan(0.35);
      for (const v of b) expect(Math.abs(v), `front ${front}`).toBeLessThan(0.2);
      expect(Math.abs(c.hingeAngle[pivot.id] * 57.3)).toBeGreaterThan(5);
      expect(c.broken.length).toBe(0);
    }
  }, 120000);

  it('the motor turns the wheels, not the axle itself', async () => {
    const { ps, cs } = await chassis({ solid: true });
    const m = assemble(ps, cs);
    const t = buildTrains(m).find(t => t.motors.some(h => ps[m.hinges[h].motor!.brick].def.id === '99499'))!;
    const pivot = m.hinges.find(q => q.conns.some(x => [x.a, x.b].some(i => ps[i].def.id === '3673' && ps[i].m[2] > 300)))!;
    expect(t.hinges).toContain(pivot.id);
    for (const r of [ratioFrom(t, t.motors[0]), evenRates(t, t.motors[0])]) expect(Math.abs(r.get(pivot.id)!)).toBeLessThan(1e-9);
    // 3 to 1 in front of the shaft and 28 to 20 in the axle, for all four wheels
    const wheel = (i: number) => m.islands[i].parts.some(p => p.def.id === '56908' || p.def.id === '62821');
    const v = m.hinges
      .filter(h => t.hinges.includes(h.id) && m.islands[h.b].parts.some(p => p.def.id === '56908') !== wheel(h.a))
      .map(h => Math.abs(evenRates(t, t.motors[0]).get(h.id)!))
      .filter(v => v > 0.01);
    for (const x of v) expect(x).toBeCloseTo(1 / 4.2, 2);
    expect(v.length).toBeGreaterThan(1);
  });

  it('carries a whole truck, which drives as fast as one with springs all round', async () => {
    const p = planOffline('czerwona ciężarówka 4x4');
    expect(p.features).toEqual(['independent', 'solid']);
    const r = await build(L, p);
    expect([r.checks.pieces, r.checks.clashes, r.checks.gearsLocked]).toEqual([1, 0, 0]);
    const { c, go, at, set } = drive(L, r);
    go(1);
    const a = at();
    set({ drive: 1 });
    go(1.5);
    expect(at()[2] - a[2]).toBeGreaterThan(35);
    expect(c.broken.length).toBe(0);
  }, 120000);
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
