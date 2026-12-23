import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import type { PartsLibrary } from '../../../src/core/parts/library.ts';
import { findConnections } from '../../../src/core/connect/connect.ts';
import { G, Simulation, SURFACES } from '../../../src/core/sim/simulation.ts';
import { floor, library, lowest, MODELS, one, pos, put, run, saved, speed, standing } from './help.ts';

let L: PartsLibrary;
beforeAll(async () => {
  L = await library();
});

describe('single bricks', () => {
  it('[PHY-01] falls with real gravity: position and speed match the formula', () => {
    const s = new Simulation();
    const c = s.addConstruct([one(L, '3001')], [], [0, 1000, 0]);
    const y0 = pos(s, c)[1];
    run(s, 0.75);
    expect(y0 - pos(s, c)[1]).toBeCloseTo((G * 0.75 ** 2) / 2, -1);
    expect(speed(s, c) / (G * 0.75)).toBeCloseTo(1, 1);
    s.free();
  });
  it('[PHY-02] comes to rest on the floor: no sinking, no hovering, no trembling', () => {
    for (const part of ['3001', '3024', '3005', '3068b', '32524']) {
      const s = new Simulation();
      floor(s);
      const c = s.addConstruct([one(L, part)], [], [0, 6, 0]);
      run(s, 3);
      const a = pos(s, c);
      expect(Math.abs(lowest(s, c)), part + ': gap to the floor in cm').toBeLessThan(0.06);
      run(s, 4);
      const b = pos(s, c);
      expect(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), part + ': drift in 4 s').toBeLessThan(0.02);
      expect(speed(s, c), part).toBeLessThan(0.2);
      s.free();
    }
  });
  it('[PHY-03] loose bricks piled on each other do not sink into each other', () => {
    for (const n of [2, 4, 8]) {
      const s = new Simulation();
      floor(s);
      const cs = Array.from({ length: n }, (_, i) => s.addConstruct([one(L, '3001', 0, 0, 0, i)], [], [0, 0.96 + i, 0]));
      run(s, 3);
      const low = cs.map(c => lowest(s, c));
      const into = low.map((y, i) => (i ? low[i - 1] + 0.96 - y : -y));
      s.free();
      expect(Math.max(...into), `pile of ${n}: deepest overlap in cm (a brick is 0.96 high)`).toBeLessThan(0.08);
    }
  });
  it('[PHY-04] a fast brick does not shoot through a thin wall', () => {
    for (const v of [200, 800, 2000]) {
      const s = new Simulation(0);
      s.addStatic(RAPIER.ColliderDesc.cuboid(0.4, 50, 50), SURFACES.concrete, [60, 0, 0]);
      const c = s.addConstruct([one(L, '3005')], [], [0, 0, 0]);
      s.launch(c, [v, 0, 0]);
      run(s, 1.5);
      expect(pos(s, c)[0], `${v / 100} m/s`).toBeLessThan(60);
      s.free();
    }
  });
  it('[PHY-05] a collision keeps the momentum and creates no energy', () => {
    const s = new Simulation(0);
    const a = s.addConstruct([one(L, '3001', 0, 0, 0, 1)], [], [0, 0, 0]);
    const b = s.addConstruct([one(L, '3003', 0, 0, 0, 2)], [], [20, 0, 0]);
    const ma = s.main(a).mass,
      mb = s.main(b).mass;
    s.launch(a, [100, 0, 0]);
    const p0 = ma * 100,
      e0 = (ma * 100 ** 2) / 2;
    run(s, 1);
    const va = s.main(a).rb.linvel(),
      vb = s.main(b).rb.linvel();
    expect(vb.x, 'the second brick was hit').toBeGreaterThan(5);
    expect((ma * va.x + mb * vb.x) / p0).toBeCloseTo(1, 1);
    expect((ma * (va.x ** 2 + va.y ** 2 + va.z ** 2) + mb * (vb.x ** 2 + vb.y ** 2 + vb.z ** 2)) / 2).toBeLessThan(e0 * 1.01);
    s.free();
  });
  it('[PHY-06] an unconnected part is not held in the air', () => {
    const s = new Simulation();
    floor(s);
    // the upper brick floats 4 bricks above the lower one and touches nothing
    const ps = [one(L, '3001', 0, 0, 0, 1), one(L, '3001', 0, -120, 0, 2)];
    const c = s.addConstruct(ps, findConnections(ps), [0, 1, 0]);
    const y0 = s.pose(c, ps[1])!.p[1];
    run(s, 2);
    expect(y0 - s.pose(c, ps[1])!.p[1], 'cm fallen').toBeGreaterThan(3);
    s.free();
  });
  it('[PHY-07] the same start gives the same result', () => {
    const go = () => {
      const s = new Simulation();
      floor(s);
      const c = s.addConstruct([one(L, '3001')], [], [0, 30, 0]);
      s.launch(c, [80, 0, 35]);
      run(s, 2);
      const p = pos(s, c);
      s.free();
      return p;
    };
    expect(go()).toEqual(go());
  });
});

describe('whole models', () => {
  it.each(MODELS)('[PHY-08] %s stands still for ten seconds: no jitter, no break, no sinking', async n => {
    const m = saved(n);
    const ps = await put(L, m.items);
    const s = new Simulation();
    floor(s);
    const c = s.addConstruct(ps, findConnections(ps), [0, standing(ps) + 0.05, 0], { breakable: true });
    run(s, 2);
    const a = pos(s, c);
    let low = Infinity,
      high = -Infinity;
    run(s, 8, () => {
      const y = pos(s, c)[1];
      low = Math.min(low, y);
      high = Math.max(high, y);
    });
    const b = pos(s, c);
    expect([...a, ...b].every(Number.isFinite)).toBe(true);
    expect(c.broken.length, 'joints broken by standing').toBe(0);
    // half a millimetre is about one pixel when a 30 cm model fills the screen
    expect(high - low, 'cm of bouncing up and down').toBeLessThan(0.05);
    expect(Math.hypot(b[0] - a[0], b[2] - a[2]), 'cm wandered in 8 s').toBeLessThan(0.5);
    expect(lowest(s, c), 'cm under the floor').toBeGreaterThan(-0.15);
    s.free();
  });
});
