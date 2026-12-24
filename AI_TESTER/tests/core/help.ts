/** Shared helpers of the independent core tests. They use only the public functions of src/core. */
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { PartsLibrary } from '../../../src/core/parts/library.ts';
import { findConnections, type Connection, type Placed } from '../../../src/core/connect/connect.ts';
import { findClashes, overlappingPairs, overlapVolume, pairCounts, pairKey } from '../../../src/core/analysis/collide.ts';
import { initPhysics, qrot, Simulation, SURFACES, type Construct } from '../../../src/core/sim/simulation.ts';
import { piecesOf } from '../../../src/core/sim/ties.ts';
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
export const clashes = (ps: Placed[], cs: Connection[] = findConnections(ps)) => findClashes(ps, pairCounts(cs));
/** how far the model's origin must be above the floor for the model to stand on it, cm */
export const standing = (ps: Placed[]) => Math.max(...ps.map(p => aabb(p.m, p.def.bd)[4])) * 0.04;
export const floor = (s: Simulation, surface = SURFACES.asphalt) => s.addFloor(surface);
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
/**
 * Parts of different moving pieces of one machine that are inside each other right now, measured in their real shape.
 * `least` in LDU³: a 1 x 1 plate has about 1,900. Parts that hold each other, such as a pin in its hole, do not count.
 * Shock absorbers and actuators are taken apart into tube and rod, each where it is now: drawn out they are longer than pressed in.
 */
export function inside(s: Simulation, c: Construct, least = 600): string[] {
  const link = new Map(c.links.flatMap(l => l.t.parts.map(q => [q.id, l] as const)));
  const shape = new Map(c.links.flatMap(l => s.linkShape(l).map(q => [q.id, q.m] as const)));
  /** the part that a piece belongs to */
  const whole = new Map<number, number>();
  const all = c.parts.flatMap(p => {
    const l = link.get(p.id);
    if (!l || !p.def.pieces) return [{ p, w: s.pose(c, p) }];
    // the frame of the body at the first end of the link, in which its pieces are given
    const near = c.parts.find(q => c.partBody.get(q.id)?.body === l.a && !c.partBody.get(q.id)?.shaft);
    if (!near) return [{ p, w: s.pose(c, p) }];
    return piecesOf(p).map(q => {
      whole.set(q.id, p.id);
      const m = shape.get(q.id) ?? q.m;
      return { p: { ...p, id: q.id, def: q.def, m }, w: s.pose(c, { ...near, m }) };
    });
  });
  const now = all.flatMap(({ p, w }) => {
    if (!w) return [];
    const f = [1, -1, -1];
    const e = [0, 1, 2].map(j =>
      qrot(
        w.q,
        [0, 1, 2].map(k => (k === j ? 1 : 0)),
      ),
    ); // columns of the rotation, Y up
    return [{ ...p, m: [...w.p.map((v, i) => (v * f[i]) / 0.04), ...[0, 1, 2].flatMap(i => [0, 1, 2].map(j => e[j][i] * f[i] * f[j]))] }];
  });
  const held = new Set(c.conns.map(k => pairKey(k.a, k.b)));
  const own = (id: number) => whole.get(id) ?? id;
  const body = (id: number) => (link.has(id) ? link.get(id) : c.partBody.get(id)?.body);
  const out: string[] = [];
  for (const [a, b] of overlappingPairs(now)) {
    if (body(a.id) === body(b.id) || held.has(pairKey(own(a.id), own(b.id))) || (a.def.role.gear && b.def.role.gear)) continue;
    const v = overlapVolume(a, b, least * 4);
    if (v > least) out.push(`${a.def.name} in ${b.def.name}: ${Math.round(v)}`);
  }
  return out;
}
