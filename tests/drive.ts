/** Puts a generated model on a flat road and gives the test simple controls. */
import RAPIER from '@dimforge/rapier3d-compat';
import type { PartsLibrary } from '../src/core/parts/library.ts';
import type { BuildResult } from '../src/core/ai/build.ts';
import { findConnections, type Placed } from '../src/core/connect/connect.ts';
import { Simulation, SURFACES, qrot } from '../src/core/sim/simulation.ts';
import { aabb } from '../src/core/math.ts';

const place = (L: PartsLibrary, r: BuildResult): Placed[] => r.items.map((b, i) => ({ id: i, def: L.must(b.part), m: b.m }));

export function drive(L: PartsLibrary, r: BuildResult) {
  const ps = place(L, r),
    cs = findConnections(ps);
  const s = new Simulation();
  s.addStatic(RAPIER.ColliderDesc.cuboid(5000, 5, 5000), SURFACES.asphalt, [0, -5, 0]);
  const c = s.addConstruct(ps, cs, [0, Math.max(...ps.map(p => aabb(p.m, p.def.bd)[4])) * 0.04 + 0.1, 0], { breakable: true });
  const go = (t: number) => {
    for (let i = 0; i < t * 240; i++) s.step();
  };
  const at = () => {
    const p = s.main(c).rb.translation();
    return [p.x, p.y, p.z];
  };
  const yaw = () => {
    const f = qrot(s.main(c).rb.rotation(), [0, 0, 1]);
    return (Math.atan2(f[0], f[2]) * 180) / Math.PI;
  };
  const set = (o: Record<string, number>) => {
    for (const q of r.controls) s.setInput(c, q.index, (o[q.pos!] ?? 0) * (q.invert ? -1 : 1), q.mode, q.speed);
  };
  return { s, c, go, at, yaw, set };
}
