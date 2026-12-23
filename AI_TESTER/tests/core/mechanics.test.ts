import { beforeAll, describe, expect, it } from 'vitest';
import type { PartsLibrary } from '../../../src/core/parts/library.ts';
import { findConnections } from '../../../src/core/connect/connect.ts';
import { assemble } from '../../../src/core/sim/assemble.ts';
import { buildTrains } from '../../../src/core/sim/drivetrain.ts';
import { qrot, Simulation } from '../../../src/core/sim/simulation.ts';
import { Kit, Z } from '../../../src/core/ai/kit.ts';
import type { V3 } from '../../../src/core/math.ts';
import { clashes, library, MODELS, put, ROT, run, saved } from './help.ts';

let L: PartsLibrary;
beforeAll(async () => {
  L = await library();
});
describe('gears', () => {
  it('[MEC-01] a small gear turns a big one backwards and slower, by the ratio of their teeth', async () => {
    // two gears touch when their shafts are (teeth + teeth) x 1.25 LDU apart; the holes of the brick are 20 LDU apart
    for (const [a, b, x1, x2] of [
      [8, 24, -20, 20],
      [16, 16, -20, 20],
      [8, 40, -20, 40],
      [24, 40, -40, 40],
    ]) {
      const k = new Kit();
      k.tbrick(8, [0, 0, 0], 'x');
      k.axle(4, [x1, 10, 0], Z);
      k.axle(4, [x2, 10, 0], Z);
      k.gear(a, [x1, 10, 20], Z);
      k.gear(b, [x2, 10, 20], Z);
      const ps = await put(L, k.items);
      const m = assemble(ps, findConnections(ps));
      expect(m.meshes.length, `${a}:${b} mesh`).toBe(1);
      const [[h1, c1], [h2, c2]] = m.meshes[0].terms;
      const sameAxis = m.hinges[h1].axis.reduce((t, v, i) => t + v * m.hinges[h2].axis[i], 0);
      // c1*w1 + c2*w2 = 0, seen along one common direction
      const ratio = (-c1 / c2) * Math.sign(sameAxis);
      const teethFirst = m.hinges[h1].p[0] < 0 ? a / b : b / a;
      expect(Math.abs(ratio), `${a}:${b} speed`).toBeCloseTo(teethFirst, 4);
      expect(ratio, `${a}:${b} turns the other way`).toBeLessThan(0);
    }
  });
  it('[MEC-02] gears that cannot turn are reported as locked, not ignored', async () => {
    // three equal gears that all touch each other can never turn
    const k = new Kit();
    k.tbrick(8, [0, 0, 0], 'x');
    k.axle(4, [-20, 10, 0], Z);
    k.axle(4, [20, 10, 0], Z);
    k.gear(8, [-20, 10, 20], Z);
    k.gear(24, [20, 10, 20], Z);
    k.gear(16, [-20, 10, -20], Z);
    k.gear(16, [20, 10, -20], Z);
    const ps = await put(L, k.items);
    const t = buildTrains(assemble(ps, findConnections(ps)));
    expect(
      t.some(q => q.locked),
      'two different ratios between the same axles',
    ).toBe(true);
  });
});

describe('finished models', () => {
  it.each(MODELS)('[MEC-03] %s: one piece, nothing overlaps, no gear is jammed', async n => {
    const ps = await put(L, saved(n).items);
    const cs = findConnections(ps);
    const m = assemble(ps, cs);
    expect(clashes(ps, cs)).toEqual([]);
    expect(m.components.length, 'separate pieces').toBe(1);
    expect(m.unresolved).toEqual([]);
    expect(buildTrains(m).filter(t => t.motors.length && t.locked)).toEqual([]);
  });
});

/** a lever on a base, held up by a shock absorber that lies between the lever and a post */
const shock = async () => {
  const k = new Kit();
  k.beam(7, [-80, -50, 20], [0, 1, 0], Z);
  for (const p of [
    [-80, 10, 10],
    [-80, -30, 10],
    [100, -30, 10],
  ] as V3[])
    k.pin(p, Z);
  for (const i of k.items) if (i.part === '2780') i.part = '3673'; // pins without friction
  const ps = await put(L, [
    ...k.items,
    { part: '3703', m: [0, 0, 0, ...ROT] },
    { part: '3020', m: [100, -8, 10, ...ROT] },
    { part: '3020', m: [100, -16, 10, ...ROT] },
    { part: '3701', m: [100, -40, 20, ...ROT] },
    { part: '76320-f1', m: [-80, -30, 0, 0, 1, 0, -1, 0, 0, 0, 0, 1] },
  ]);
  const cs = findConnections(ps);
  expect(clashes(ps, cs)).toEqual([]);
  const s = new Simulation(0);
  const c = s.addConstruct(ps, cs, [0, 5, 0]);
  expect(c.mech.springs.length, 'the shock absorber is recognised').toBe(1);
  const base = s.main(c).rb;
  base.lockTranslations(true, true);
  base.lockRotations(true, true);
  const lever = c.partBody.get(0)!.body.rb;
  const up = () => qrot(lever.rotation(), [0, 1, 0]);
  const lean = () => (Math.atan2(up()[0], up()[1]) * 180) / Math.PI;
  /** pushes the tip of the lever sideways with a constant force in newtons */
  const push = (newton: number) => {
    const w = s.pose(c, ps[0])!.p,
      u = up();
    lever.applyImpulseAtPoint({ x: newton * 1e5 * s.dt, y: 0, z: 0 }, { x: w[0] + u[0] * 2.4, y: w[1] + u[1] * 2.4, z: w[2] }, true);
  };
  return { s, c, lean, push };
};
describe('suspension', () => {
  it('[SUS-01] an unloaded shock absorber is calm', async () => {
    const { s, lean } = await shock();
    let most = 0;
    run(s, 2, () => (most = Math.max(most, Math.abs(lean()))));
    const a = lean();
    let swing = 0;
    run(s, 1, () => (swing = Math.max(swing, Math.abs(lean() - a))));
    s.free();
    expect(most, 'degrees moved although nobody pushes').toBeLessThan(10);
    expect(swing, 'degrees of trembling after two seconds').toBeLessThan(0.5);
  });
  it('[SUS-02] under load it gives way as far as its spring rate says, and comes back', async () => {
    const { s, c, lean, push } = await shock();
    run(s, 1);
    const start = lean();
    const { k, rest } = c.mech.springs[0];
    const F = 0.5;
    run(s, 2, () => push(F));
    // the tip is three times as far from the pivot as the shock absorber: it feels three times the force
    const short = (F * 3) / k / 0.04; // LDU shorter than its rest length
    const want = (Math.asin((180 - (rest - short)) / 40) * 180) / Math.PI;
    expect(lean(), `degrees; the spring rate ${k} N/cm predicts ${want.toFixed(1)}`).toBeGreaterThan(want - 3);
    expect(lean()).toBeLessThan(want + 3);
    run(s, 2);
    expect(Math.abs(lean() - start), 'degrees away from the start after release').toBeLessThan(1);
    s.free();
  });
});

describe('loose joints', () => {
  it('[MEC-05] an arm on a free pin falls, hangs down and never rises above its start', async () => {
    const k = new Kit();
    k.tbrick(8, [0, 0, 0], 'x');
    k.beam(7, [120, 10, 20], [1, 0, 0], Z); // its first hole lies on the last hole of the brick
    k.pin([60, 10, 10], Z);
    for (const i of k.items) if (i.part === '2780') i.part = '3673';
    const ps = await put(L, k.items);
    const cs = findConnections(ps);
    expect(clashes(ps, cs)).toEqual([]);
    const s = new Simulation();
    const c = s.addConstruct(ps, cs, [0, 60, 0]);
    const base = s.main(c).rb,
      arm = c.bodies.find(b => b.rb !== base)!.rb;
    base.lockTranslations(true, true);
    base.lockRotations(true, true);
    const y0 = arm.translation().y;
    let top = -Infinity;
    run(s, 6, () => (top = Math.max(top, arm.translation().y)));
    const drop = (y0 - arm.translation().y) / 2.4; // 1 = hangs straight down
    s.free();
    expect(top - y0, 'cm above the start').toBeLessThan(0.05);
    expect(drop, 'share of the way down').toBeGreaterThan(0.9);
  });
});
