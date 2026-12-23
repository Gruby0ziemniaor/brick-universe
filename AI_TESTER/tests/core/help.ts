/** Shared helpers of the independent core tests. They use only the public functions of src/core. */
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import RAPIER from '@dimforge/rapier3d-compat';
import { PartsLibrary } from '../../../src/core/parts/library.ts';
import { findConnections, type Connection, type Placed } from '../../../src/core/connect/connect.ts';
import { findClashes, pairKey } from '../../../src/core/analysis/collide.ts';
import { initPhysics, Simulation, SURFACES, type Construct } from '../../../src/core/sim/simulation.ts';
import { aabb } from '../../../src/core/math.ts';

const ROOT = new URL('../../../', import.meta.url);
let once: Promise<PartsLibrary> | undefined;
export const library = () =>
  (once ??= (async () => {
    await initPhysics();
    const l = new PartsLibrary(f => readFile(new URL('public/parts/' + f, ROOT)).then(b => new Uint8Array(b)));
    await l.init();
    return l;
  })());

export const MODELS = ['red_supercar', 'excavator', 'crane', 'tank', 'robot', 'house', 'warship'] as const;
export interface Control {
  name: string;
  mode: 'speed' | 'servo';
  speed: number;
  pos?: string;
  invert?: boolean;
  index: number;
}
export interface Saved {
  items: { part: string; color: number; m: number[] }[];
  controls: Control[];
}
/** finished models made with the program's own AI builder */
export const saved = (n: string): Saved => JSON.parse(readFileSync(new URL(`tests/models/${n}.json`, ROOT), 'utf8'));
export async function put(L: PartsLibrary, l: { part: string; m: number[] }[]): Promise<Placed[]> {
  const missing = await L.ensure(l.map(i => i.part));
  if (missing.length) throw new Error('Not in the parts database: ' + missing.join(', '));
  return l.map((b, id) => ({ id, def: L.must(b.part), m: b.m }));
}
export const ROT = [1, 0, 0, 0, 1, 0, 0, 0, 1];
export const one = (L: PartsLibrary, part: string, x = 0, y = 0, z = 0, id = 0, r = ROT): Placed => ({
  id,
  def: L.must(part),
  m: [x, y, z, ...r],
});
export const clashes = (ps: Placed[], cs: Connection[] = findConnections(ps)) => findClashes(ps, new Set(cs.map(c => pairKey(c.a, c.b))));
/** how far the model's origin must be above the floor for the model to stand on it, cm */
export const standing = (ps: Placed[]) => Math.max(...ps.map(p => aabb(p.m, p.def.bd)[4])) * 0.04;
export const floor = (s: Simulation, surface = SURFACES.asphalt) =>
  s.addStatic(RAPIER.ColliderDesc.cuboid(5000, 5, 5000), surface, [0, -5, 0]);
export const run = (s: Simulation, seconds: number, each?: (t: number) => void) => {
  const n = Math.round(seconds * 240);
  for (let i = 0; i < n; i++) {
    s.step();
    each?.(i / 240);
  }
};
export const pos = (s: Simulation, c: Construct) => {
  const p = s.main(c).rb.translation();
  return [p.x, p.y, p.z];
};
export const speed = (s: Simulation, c: Construct) => {
  const v = s.main(c).rb.linvel();
  return Math.hypot(v.x, v.y, v.z);
};
/** lowest point of a construction, from its real part boxes in their current position, cm */
export function lowest(s: Simulation, c: Construct): number {
  let low = Infinity;
  for (const p of c.parts) {
    const w = s.pose(c, p);
    if (!w) continue;
    const b = p.def.bd;
    for (const x of [b[0], b[3]])
      for (const y of [b[1], b[4]])
        for (const z of [b[2], b[5]]) {
          const v = { x: x * 0.04, y: -y * 0.04, z: -z * 0.04 };
          const { x: a, y: bb, z: cc, w: d } = w.q;
          const ty = 2 * (cc * v.x - a * v.z),
            tx = 2 * (bb * v.z - cc * v.y),
            tz = 2 * (a * v.y - bb * v.x);
          low = Math.min(low, w.p[1] + v.y + d * ty + (cc * tx - a * tz));
        }
  }
  return low;
}
/** repeatable random numbers */
export const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
