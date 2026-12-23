/** Puts a model on a level floor and lets it come to rest, to see how far its weight presses the shock absorbers in. */
import type { Connection, Placed } from '../connect/connect.ts';
import { aabb } from '../math.ts';
import { LDU, Simulation, SURFACES } from './simulation.ts';

export function settle(ps: Placed[], cs: Connection[], seconds = 1.2): number[] {
  const s = new Simulation();
  try {
    s.addFloor(SURFACES.asphalt);
    const low = Math.max(...ps.map(p => aabb(p.m, p.def.bd)[4]));
    const c = s.addConstruct(ps, cs, [0, low * LDU + 0.02, 0], { breakable: false });
    for (let i = 0; i < seconds * 240; i++) s.step();
    return s.springs(c);
  } finally {
    s.free();
  }
}
