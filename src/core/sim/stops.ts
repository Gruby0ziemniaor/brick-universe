/**
 * Movement stops. The bodies of one machine do not collide with each other in the solver: its joints are built from parts
 * that sit inside one another. So a moving arm is looked after here. A little ahead of the movement the parts of the moving
 * side are laid over the rest of the machine in their real shape, and the hinge gets an end stop just before the first touch.
 */
import type { Placed } from '../connect/connect.ts';
import { clashThreshold, overlapVolume, pairKey, solidOf } from '../analysis/collide.ts';
import { aabb, inv, mul, rotAbout, xd, xf, type Mat, type V3 } from '../math.ts';

export interface Piece {
  parts: Placed[];
}
export interface Link {
  a: number;
  b: number;
  /** hinge axis in the model frame; missing for ball joints and springs */
  p?: V3;
  axis?: V3;
}
const CELL = 60;
type Box = number[];
interface Grid {
  box: Box[];
  all: Box;
  cells: Map<number, number[]>;
}
const key = (x: number, y: number, z: number) => (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);
const meets = (a: Box, b: Box, s = 0.8) =>
  a[0] + s < b[3] && b[0] + s < a[3] && a[1] + s < b[4] && b[1] + s < a[4] && a[2] + s < b[5] && b[2] + s < a[5];
const union = (l: Box[]): Box => [0, 1, 2, 3, 4, 5].map(i => (i < 3 ? Math.min(...l.map(b => b[i])) : Math.max(...l.map(b => b[i]))));

/** a wheel, a gear or an axle that turns about its own centre line looks the same at every angle, and so does what is hidden inside a wheel */
export function round(l: Placed[], p: V3, axis: V3): boolean {
  const far = (q: Placed) => {
    const b = aabb(q.m, q.def.bb);
    let m = 0;
    for (const x of [b[0], b[3]])
      for (const y of [b[1], b[4]])
        for (const z of [b[2], b[5]]) {
          const d = [x - p[0], y - p[1], z - p[2]];
          const t = d[0] * axis[0] + d[1] * axis[1] + d[2] * axis[2];
          m = Math.max(m, Math.hypot(d[0] - t * axis[0], d[1] - t * axis[1], d[2] - t * axis[2]));
        }
    return m;
  };
  const tyres = l.filter(q => q.def.role.wheel === 'tyre' || q.def.role.wheel === 'complete');
  const room = tyres.length ? Math.max(...tyres.map(far)) / Math.SQRT2 : 0;
  return l.every(q => {
    if (!tyres.includes(q) && far(q) < room) return true;
    const r = q.def.role;
    if (!(r.wheel || r.gear || r.axle || r.pin || r.bush || /Turntable|Bush|Disc|Wheel|Hub|Pulley/.test(q.def.name))) return false;
    const b = q.def.bb;
    const c = xf(q.m, [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2]);
    const d = [c[0] - p[0], c[1] - p[1], c[2] - p[2]];
    const t = d[0] * axis[0] + d[1] * axis[1] + d[2] * axis[2];
    return Math.hypot(d[0] - t * axis[0], d[1] - t * axis[1], d[2] - t * axis[2]) < 3;
  });
}

export class Stops {
  /** bodies that turn with each hinge, or null when there is nothing to look after */
  readonly side: (Set<number> | null)[];
  /** hinges whose angle changes where parts are: all but wheels and gears that turn about their own centre line */
  readonly matters: boolean[];
  /** +1 when the moving side is the hinge's second body */
  readonly sign: number[];
  /** farthest point of the moving side from the hinge axis, LDU */
  readonly reach: number[];
  private grids: (Grid | undefined)[];
  private base = new Map<string, number>();
  /** counts the exact comparisons, for tests of the cost */
  exact = 0;

  private pieces: Piece[];
  private links: Link[];
  private held: Set<string>;

  constructor(pieces: Piece[], links: Link[], held: Set<string>) {
    this.pieces = pieces;
    this.links = links;
    this.held = held;
    this.grids = pieces.map(() => undefined);
    const size = (s: Set<number>) => [...s].reduce((n, i) => n + pieces[i].parts.length, 0);
    this.sign = links.map(() => 1);
    this.reach = links.map(() => 0);
    this.matters = links.map(l => !!l.p);
    this.side = links.map((l, i) => {
      if (!l.p || !l.axis || l.a === l.b) return null;
      const flood = (from: number) => {
        const seen = new Set([from]);
        const todo = [from];
        while (todo.length) {
          const x = todo.pop()!;
          for (const k of links) {
            if ((k.a === l.a && k.b === l.b) || (k.a === l.b && k.b === l.a)) continue;
            const y = k.a === x ? k.b : k.b === x ? k.a : -1;
            if (y >= 0 && !seen.has(y)) {
              seen.add(y);
              todo.push(y);
            }
          }
        }
        return seen;
      };
      const B = flood(l.b);
      if (B.has(l.a)) return null; // a closed chain of links: its hinges do not move one by one
      const A = flood(l.a);
      const small = size(B) <= size(A) ? B : A;
      this.sign[i] = small === B ? 1 : -1;
      if (small.size === 1 && round(pieces[[...small][0]].parts, l.p, l.axis)) {
        this.matters[i] = false;
        return null;
      }
      let r = 0;
      for (const k of small)
        for (const q of pieces[k].parts) {
          const c = aabb(q.m, q.def.bb);
          const m = [(c[0] + c[3]) / 2 - l.p[0], (c[1] + c[4]) / 2 - l.p[1], (c[2] + c[5]) / 2 - l.p[2]];
          const t = m[0] * l.axis[0] + m[1] * l.axis[1] + m[2] * l.axis[2];
          r = Math.max(r, Math.hypot(...m.map((v, j) => v - t * l.axis![j])) + Math.hypot(c[3] - c[0], c[4] - c[1], c[5] - c[2]) / 2);
        }
      this.reach[i] = r;
      return small;
    });
    // solid shapes are made now, while the model is being loaded, and not in the middle of the first movement
    if (!this.idle) for (const d of new Set(pieces.flatMap(q => q.parts.map(p => p.def)))) if (!/^Baseplate/.test(d.name)) solidOf(d);
  }
  /** is there anything in this machine that can run into it? */
  get idle() {
    return this.side.every(s => !s);
  }
  private grid(k: number): Grid {
    let g = this.grids[k];
    if (!g) {
      const box = this.pieces[k].parts.map(p => aabb(p.m, p.def.bb));
      g = { box, all: union(box), cells: new Map() };
      for (const [i, b] of box.entries())
        for (let x = Math.floor(b[0] / CELL); x <= Math.floor(b[3] / CELL); x++)
          for (let y = Math.floor(b[1] / CELL); y <= Math.floor(b[4] / CELL); y++)
            for (let z = Math.floor(b[2] / CELL); z <= Math.floor(b[5] / CELL); z++) {
              const c = key(x, y, z);
              (g.cells.get(c) ?? g.cells.set(c, []).get(c)!).push(i);
            }
      this.grids[k] = g;
    }
    return g;
  }
  /** overlap that the two parts had when the model was built, LDU³ */
  private built(a: Placed, b: Placed) {
    const k = pairKey(a.id, b.id);
    let v = this.base.get(k);
    if (v === undefined) this.base.set(k, (v = meets(aabb(a.m, a.def.bb), aabb(b.m, b.def.bb)) ? overlapVolume(a, b) : 0));
    return v;
  }
  private deeper(a: Placed, ma: Mat, b: Placed, now: () => Mat): boolean {
    if (this.held.has(pairKey(a.id, b.id)) || (a.def.role.gear && b.def.role.gear)) return false;
    const lim = clashThreshold(a.def, b.def, false) + this.built(a, b);
    this.exact++;
    const v = overlapVolume({ ...a, m: ma }, b, lim * 4);
    if (v <= lim) return false;
    // parts that a hard knock has already pushed into each other may move apart again, but not farther in
    const at = { ...a, m: now() };
    if (overlapVolume(at, b, lim) <= lim) return true;
    return overlapVolume({ ...a, m: ma }, b) > overlapVolume(at, b);
  }
  /** Would the parts be inside each other if hinge `i` turned on by `by` radians? `pose` gives where each body is now. */
  hits(i: number, by: number, pose: (k: number) => Mat): [Placed, Placed] | null {
    const side = this.side[i];
    if (!side) return null;
    const l = this.links[i];
    const wa = pose(l.a);
    const o = xf(wa, l.p!),
      u = xd(wa, l.axis!);
    for (let s = 0; s < this.pieces.length; s++) {
      if (side.has(s)) continue;
      const back = inv(pose(s));
      const S = this.grid(s);
      for (const k of side) {
        const was = pose(k);
        const K = this.grid(k);
        const M = mul(back, rotAbout(was, o, u, by * this.sign[i]));
        if (!meets(aabb(M, K.all), S.all)) continue;
        let N: Mat | undefined;
        const parts = this.pieces[k].parts,
          rest = this.pieces[s].parts;
        for (const p of parts) {
          const m = mul(M, p.m);
          const b = aabb(m, p.def.bb);
          if (!meets(b, S.all)) continue;
          const seen = new Set<number>();
          for (let x = Math.floor(b[0] / CELL); x <= Math.floor(b[3] / CELL); x++)
            for (let y = Math.floor(b[1] / CELL); y <= Math.floor(b[4] / CELL); y++)
              for (let z = Math.floor(b[2] / CELL); z <= Math.floor(b[5] / CELL); z++)
                for (const j of S.cells.get(key(x, y, z)) ?? []) {
                  if (seen.has(j) || !meets(b, S.box[j])) continue;
                  seen.add(j);
                  if (this.deeper(p, m, rest[j], () => mul((N ??= mul(back, was)), p.m))) return [p, rest[j]];
                }
        }
      }
    }
    return null;
  }
  /** How far hinge `i` can turn in direction `dir` before something touches, looked at up to `far` radians; Infinity when free. */
  room(i: number, dir: number, far: number, pose: (k: number) => Mat): { free: number; touch?: [Placed, Placed] } {
    // steps no longer than a plate is thick, so that nothing is jumped over
    const n = Math.min(6, Math.max(1, Math.ceil((far * this.reach[i]) / 8)));
    let free = 0;
    for (let k = 1; k <= n; k++) {
      const t = (far * k) / n;
      let touch = this.hits(i, dir * t, pose);
      if (!touch) {
        free = t;
        continue;
      }
      let hit = t;
      for (let q = 0; q < 4; q++) {
        const mid = (free + hit) / 2;
        const h = this.hits(i, dir * mid, pose);
        if (h) {
          hit = mid;
          touch = h;
        } else free = mid;
      }
      return { free, touch };
    }
    return { free: Infinity };
  }
}
