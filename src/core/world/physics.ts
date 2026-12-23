/** The solid side of the world, without any rendering, so tests can drive through it headless. */
import RAPIER from '@dimforge/rapier3d-compat';
import { qaxis, type Simulation } from '../sim/simulation.ts';
import type { V3 } from '../math.ts';
import type { Layout, Loose } from './layout.ts';
import { HALF, noise, sampleGrid, surfaceAt, waterAt, WORLD_SURFACES, type TerrainData } from './terrain.ts';

export function addGround(sim: Simulation, data: Pick<TerrainData, 'n' | 'heights'>) {
  const n = data.n;
  const col = new Float32Array((n + 1) * (n + 1));
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) col[i * (n + 1) + j] = data.heights[j * (n + 1) + i]; // the engine wants columns along Z
  sim.addStatic(
    RAPIER.ColliderDesc.heightfield(n, n, col, { x: 2 * HALF, y: 1, z: 2 * HALF }, RAPIER.HeightFieldFlags?.FIX_INTERNAL_EDGES),
    { name: 'ground', friction: 1, drag: 0 },
  );
  for (const [x, z, w, d] of [
    [HALF, 0, 5, HALF],
    [-HALF, 0, 5, HALF],
    [0, HALF, HALF, 5],
    [0, -HALF, HALF, 5],
  ])
    sim.addStatic(RAPIER.ColliderDesc.cuboid(w, 400, d), WORLD_SURFACES.rock, [x, 200, z]);
  sim.ground = (x, y, z) => (y - sampleGrid(data.heights, n, x, z) > 1.2 ? null : WORLD_SURFACES[surfaceAt(x, z)]);
  sim.water = (x, z) => {
    const h = waterAt(x, z);
    return h === null ? null : { h: h + Math.sin(sim.time * 1.7 + x * 0.05) * 0.35 };
  };
}
/** corner of the unit rock shape */
export function rockPoint(x: number, y: number, z: number): V3 {
  const k = 0.82 + 0.3 * (noise(x * 2.1 + 5, y * 2.1 + z * 3.7) * 0.5 + 0.5);
  return [x * k, y * k * 0.72, z * k];
}
const ROCK = (() => {
  const p: number[] = [];
  const f = (1 + Math.sqrt(5)) / 2;
  const c: V3[] = [];
  for (const a of [-1, 1]) for (const b of [-f, f]) c.push([0, a, b], [a, b, 0], [b, 0, a]);
  const n = Math.hypot(1, f);
  const u = c.map(v => v.map(x => x / n) as V3);
  for (const v of u) p.push(...rockPoint(...v));
  for (let i = 0; i < 12; i++)
    for (let j = i + 1; j < 12; j++) {
      const m = [0, 1, 2].map(k => u[i][k] + u[j][k]);
      const l = Math.hypot(...m);
      if (l > 1.6) p.push(...rockPoint(m[0] / l, m[1] / l, m[2] / l));
    }
  return new Float32Array(p);
})();
export function addSolids(sim: Simulation, plan: Layout, height: (x: number, z: number) => number) {
  const S = WORLD_SURFACES.concrete;
  for (const s of plan.solids) {
    if (s.ghost) continue;
    const [w, h, d] = s.s;
    const yaw = qaxis([0, 1, 0], s.yaw ?? 0);
    if (s.shape === 'box') sim.addStatic(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2), S, [s.p[0], s.p[1] + h / 2, s.p[2]], yaw);
    else if (s.shape === 'cyl') sim.addStatic(RAPIER.ColliderDesc.cylinder(h / 2, w / 2), S, [s.p[0], s.p[1] + h / 2, s.p[2]]);
    else if (s.shape === 'pipe') {
      const y = s.yaw ?? 0,
        k = Math.SQRT1_2;
      sim.addStatic(RAPIER.ColliderDesc.cylinder(d / 2, w / 2), S, [s.p[0], s.p[1] + w / 2, s.p[2]], {
        x: k * Math.cos(y / 2),
        y: k * Math.sin(y / 2),
        z: -k * Math.sin(y / 2),
        w: k * Math.cos(y / 2),
      });
    } else {
      const c = RAPIER.ColliderDesc.convexHull(
        new Float32Array([-w / 2, 0, -d / 2, w / 2, 0, -d / 2, -w / 2, 0, d / 2, w / 2, 0, d / 2, -w / 2, h, -d / 2, w / 2, h, -d / 2]),
      );
      if (c) sim.addStatic(c, S, s.p, yaw);
    }
  }
  for (const t of plan.trees)
    sim.addStatic(RAPIER.ColliderDesc.cylinder(7 * t.s, 1.4 * t.s), WORLD_SURFACES.dirt, [
      t.p[0],
      (t.p[1] || height(t.p[0], t.p[2])) + 6 * t.s,
      t.p[2],
    ]);
  for (const r of plan.rocks) {
    const c = RAPIER.ColliderDesc.convexHull(ROCK.map(v => v * r.r));
    if (c) sim.addStatic(c, WORLD_SURFACES.rock, [r.p[0], r.p[1] + r.r * 0.12, r.p[2]], qaxis([0, 1, 0], r.seed));
  }
}
/** one 2×2 round brick of the quarry heap */
export function grain(sim: Simulation, k: Loose, mass: number) {
  const rb = sim.addDynamic(
    RAPIER.ColliderDesc.cylinder(0.48, 0.78),
    k.p,
    mass / (Math.PI * 0.78 ** 2 * 0.96),
    0.55,
    qaxis([1, 0, 0], k.p[0] * 3),
  );
  rb.setLinearDamping(0.05);
  rb.setAngularDamping(0.8);
  return rb;
}
