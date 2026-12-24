/**
 * Moves the rear half of a machine away from the front half, or closer to it. Which part goes with which half is a minimum cut
 * through its joints: giving up a joint costs something, a beam or shaft that exists in the right length may simply become longer,
 * a pin may move on to another hole of the same beam, and nothing may end up inside something else.
 */
import { clashThreshold, overlapVolume } from '../analysis/collide.ts';
import type { Item, State } from '../analysis/improve.ts';
import { findConnections, type Connection, type Placed } from '../connect/connect.ts';
import { aabb, type Mat, type V3 } from '../math.ts';
import type { PartsLibrary } from '../parts/library.ts';
import { assemble } from '../sim/assemble.ts';

const M = 20;
export interface Cut {
  items: Item[];
  /** parts exchanged for longer or shorter ones */ exchanged: number;
  /** joints given up, before pins are put in again */ lost: number;
  moved: number;
}
/** shafts that exist, in modules, and the joint that couples two of them end to end */
const AXLES: Record<number, string> = {
  2: '32062',
  3: '4519',
  4: '3705',
  5: '32073',
  6: '3706',
  7: '44294',
  8: '3707',
  9: '60485',
  10: '3737',
  11: '23948',
  12: '3708',
  16: '50451',
};
const JOINT = '59443';
export const STRETCH_PARTS = [...Object.values(AXLES), JOINT];

class Flow {
  to: number[] = [];
  cap: number[] = [];
  adj: number[][] = [];
  node() {
    this.adj.push([]);
    return this.adj.length - 1;
  }
  edge(a: number, b: number, c: number, back = 0) {
    this.adj[a].push(this.to.length);
    this.to.push(b);
    this.cap.push(c);
    this.adj[b].push(this.to.length);
    this.to.push(a);
    this.cap.push(back);
  }
  /** pushes the maximum flow and tells which nodes stay on the side of s */
  cut(s: number, t: number, limit = 1e6): { value: number; side: Uint8Array } {
    const n = this.adj.length;
    let value = 0;
    const level = new Int32Array(n),
      it = new Int32Array(n);
    const levels = () => {
      level.fill(-1);
      level[s] = 0;
      const q = [s];
      for (let i = 0; i < q.length; i++)
        for (const e of this.adj[q[i]])
          if (this.cap[e] > 1e-9 && level[this.to[e]] < 0) {
            level[this.to[e]] = level[q[i]] + 1;
            q.push(this.to[e]);
          }
      return level[t] >= 0;
    };
    const push = (v: number, f: number): number => {
      if (v === t) return f;
      for (; it[v] < this.adj[v].length; it[v]++) {
        const e = this.adj[v][it[v]],
          w = this.to[e];
        if (this.cap[e] <= 1e-9 || level[w] !== level[v] + 1) continue;
        const g = push(w, Math.min(f, this.cap[e]));
        if (g > 0) {
          this.cap[e] -= g;
          this.cap[e ^ 1] += g;
          return g;
        }
      }
      return 0;
    };
    while (value < limit && levels()) {
      it.fill(0);
      for (let g = push(s, 1e9); g > 0 && value < limit; g = push(s, 1e9)) value += g;
    }
    const side = new Uint8Array(n);
    side[s] = 1;
    const q = [s];
    for (let i = 0; i < q.length; i++)
      for (const e of this.adj[q[i]])
        if (this.cap[e] > 1e-9 && !side[this.to[e]]) {
          side[this.to[e]] = 1;
          q.push(this.to[e]);
        }
    return { value, side };
  }
}

const moved = (p: Placed, k: number, d: number): Placed => {
  const m = [...p.m] as Mat;
  m[k] += d;
  return { ...p, m };
};
const linked = (a: Placed, b: Placed) => findConnections([a, b]).length > 0;
const collides = (a: Placed, b: Placed) => {
  const lim = clashThreshold(a.def, b.def, linked(a, b));
  return overlapVolume(a, b, lim * 1.5) > lim;
};

/**
 * @param k world axis from the front to the rear, 0 or 2
 * @param d how far the rear half moves, LDU; negative brings it closer
 * @param from everything that ends before this stays; @param to everything that begins behind this moves
 */
export async function stretch(
  lib: PartsLibrary,
  items: Item[],
  s: State,
  k: 0 | 2,
  d: number,
  from: number,
  to: number,
  longer: (b: Item, k: 0 | 2, by: number) => Promise<Item | null>,
): Promise<Cut | null> {
  await lib.ensure(STRETCH_PARTS);
  const by = new Map(s.ps.map(p => [p.id, p]));
  const box = new Map(s.ps.map(p => [p.id, aabb(p.m, p.def.bd)]));
  const INF = 1e5;
  const f = new Flow(),
    S = f.node(),
    T = f.node();
  // ---- nodes: one per part, or one per joint along a part that comes in another length ----
  const at = new Map<number, { t: number[]; n: number[]; other: Item | null; axle: number }>();
  const places = new Map<number, Set<number>>();
  for (const c of s.cs) for (const id of [c.a, c.b]) (places.get(id) ?? places.set(id, new Set()).get(id)!).add(Math.round(c.p[k]));
  for (const b of items) {
    const p = by.get(b.id);
    if (!p) continue;
    const q = box.get(b.id)!;
    const free = q[k + 3] > from && q[k] < to;
    const along = [0, 1, 2].findIndex(i => Math.abs(b.m[3 + k * 3 + i]) > 0.999);
    const lies = along >= 0 && p.def.bd[along + 3] - p.def.bd[along] > 38;
    const x = free && lies ? await longer(b, k, d) : null;
    // a plain shaft can also be made of two with a joint between them
    const axle = lies && p.def.role.axle && !x && d > 0 && Math.abs(q[k + 3] - q[k] - p.def.role.axle * M) < 1 ? p.def.role.axle : 0;
    const t = x || (axle && free) ? [...(places.get(b.id) ?? [])].sort((u, v) => u - v) : [];
    const n = t.length > 1 ? t.map(() => f.node()) : [f.node()];
    at.set(b.id, { t: t.length > 1 ? t : [(q[k] + q[k + 3]) / 2], n, other: x, axle: t.length > 1 && !x ? axle : 0 });
    for (let i = 1; i < n.length; i++) {
      const room = t[i] - t[i - 1];
      const ok = d > 0 ? !axle || x || room >= 2 * M + 8 : room + d >= M - 1;
      f.edge(n[i - 1], n[i], ok ? (x ? 0.3 : 2.5) : INF, INF);
    }
    if (q[k + 3] <= from) f.edge(S, n[n.length - 1], INF);
    else if (q[k] >= to) f.edge(n[0], T, INF);
    else {
      // whatever hangs on nothing goes with the half it is nearer to
      const u = ((q[k] + q[k + 3]) / 2 - from) / (to - from);
      if (u < 0.5) f.edge(S, n[0], 0.004);
      else f.edge(n[n.length - 1], T, 0.004);
    }
  }
  const node = (id: number, z: number) => {
    const a = at.get(id)!;
    let b = 0;
    for (let i = 1; i < a.t.length; i++) if (Math.abs(a.t[i] - z) < Math.abs(a.t[b] - z)) b = i;
    return a.n[b];
  };
  // ---- joints ----
  const pairs = new Map<string, Connection[]>();
  for (const c of s.cs) {
    const key = c.a < c.b ? `${c.a}:${c.b}` : `${c.b}:${c.a}`;
    (pairs.get(key) ?? pairs.set(key, []).get(key)!).push(c);
  }
  const WEIGHT: Partial<Record<Connection['kind'], number>> = { pin: 1, stud: 0.3, axle: 6, axleFree: 1.5, motor: 9 };
  const span = Math.abs(d);
  for (const l of pairs.values()) {
    const a = by.get(l[0].a)!,
      b = by.get(l[0].b)!;
    const wheels = a.def.role.wheel && b.def.role.wheel;
    // for each direction: does the joint live on when one of the two has moved
    const A = box.get(a.id)!,
      B = box.get(b.id)!;
    const near = Math.min(A[k + 3] - A[k], B[k + 3] - B[k]) + span < 400;
    const keep = (x: Placed, y: Placed) => near && linked(x, moved(y, k, d)) && !collides(x, moved(y, k, d));
    const ab = keep(a, b) ? 0.12 : 1,
      ba = keep(b, a) ? 0.12 : 1;
    const seen = new Set<string>();
    for (const c of l) {
      const w = wheels ? INF : (WEIGHT[c.kind] ?? 3);
      const x = node(a.id, c.p[k]),
        y = node(b.id, c.p[k]);
      if (c.kind !== 'stud' && c.kind !== 'pin' && seen.has(`${x}:${y}`)) continue;
      seen.add(`${x}:${y}`);
      f.edge(x, y, w * ab, w * ba);
    }
  }
  for (const g of assemble(s.ps, s.cs).meshes) {
    const a = by.get(g.a),
      b = by.get(g.b);
    if (a && b) f.edge(node(a.id, a.m[k]), node(b.id, b.m[k]), 9, 9);
  }
  // ---- nothing may run into anything ----
  const cell = 60,
    grid = new Map<string, number[]>();
  const cells = (q: number[]) => {
    const o: string[] = [];
    for (let x = Math.floor(q[0] / cell); x <= Math.floor(q[3] / cell); x++)
      for (let y = Math.floor(q[1] / cell); y <= Math.floor(q[4] / cell); y++)
        for (let z = Math.floor(q[2] / cell); z <= Math.floor(q[5] / cell); z++) o.push(`${x},${y},${z}`);
    return o;
  };
  for (const [id, q] of box) for (const c of cells(q)) (grid.get(c) ?? grid.set(c, []).get(c)!).push(id);
  for (const p of s.ps) {
    const q = moved(p, k, d),
      Q = aabb(q.m, q.def.bd);
    const seen = new Set<number>([p.id]);
    for (const c of cells(Q))
      for (const id of grid.get(c) ?? []) {
        if (seen.has(id)) continue;
        seen.add(id);
        const B = box.get(id)!;
        if ([0, 1, 2].some(i => Q[i] + 0.8 >= B[i + 3] || B[i] + 0.8 >= Q[i + 3])) continue;
        const o = by.get(id)!;
        if (!collides(o, q) || collides(o, p)) continue;
        const z = (Math.max(Q[k], B[k]) + Math.min(Q[k + 3], B[k + 3])) / 2;
        const x = node(id, z),
          y = node(p.id, z - d);
        if (x !== y) f.edge(x, y, INF);
      }
  }
  const r = f.cut(S, T, INF);
  if (r.value >= INF) return null;
  // ---- the new model ----
  let exchanged = 0,
    lost = 0,
    count = 0;
  const extra: Item[] = [];
  const out: Item[] = [];
  let next = Math.max(...items.map(b => b.id)) + 1;
  for (const b of items) {
    const a = at.get(b.id);
    if (!a) {
      out.push(b);
      continue;
    }
    const stay = a.n.map(n => r.side[n]);
    if (stay.every(Boolean)) out.push(b);
    else if (stay.every(x => !x)) {
      const m = [...b.m] as Mat;
      m[k] += d;
      out.push({ ...b, m });
      count++;
    } else if (a.other) {
      out.push(a.other);
      exchanged++;
    } else {
      const i = stay.findIndex(x => !x);
      const l = joined(lib, b, by.get(b.id)!, k, a.axle, a.t[i - 1], a.t[i] + d, d);
      if (!l) return null;
      out.push(l[0]);
      extra.push(...l.slice(1).map(x => ({ ...x, id: next++ })));
      exchanged++;
    }
  }
  const ps: Placed[] = [...out, ...extra].map(b => ({ id: b.id, def: lib.must(b.part), m: b.m }));
  const now = new Set(findConnections(ps).map(c => (c.a < c.b ? `${c.a}:${c.b}` : `${c.b}:${c.a}`)));
  for (const key of pairs.keys()) if (!now.has(key)) lost++;
  return { items: [...out, ...extra], exchanged, lost, moved: count };
}

/** one shaft, `d` longer, as two shafts and the joint between them; the joint lies between `a` and `b` */
function joined(lib: PartsLibrary, b: Item, p: Placed, k: 0 | 2, len: number, a: number, z: number, d: number): Item[] | null {
  const q = aabb(p.m, p.def.bd);
  const total = len + d / M,
    start = q[k];
  // the shaft itself is a hair shorter than its nominal length
  const slack = (len * M - (q[k + 3] - q[k])) / 2;
  let best: { n: number; o: number } | null = null;
  for (const n of Object.keys(AXLES).map(Number)) {
    if (!AXLES[total - n]) continue;
    const at = start - slack + n * M;
    if (at - M < a + 8 || at + M > z - 8) continue;
    const o = Math.abs(at - (a + z) / 2);
    if (!best || o < best.o) best = { n, o };
  }
  if (!best) return null;
  const put = (part: string, from: number, color: number): Item => {
    const def = lib.must(part);
    const m = [...b.m] as Mat;
    // the joint has its shaft along its own long side, just like a shaft
    const long = (x: number[]) => [0, 1, 2].reduce((i, j) => (x[j + 3] - x[j] > x[i + 3] - x[i] ? j : i), 0);
    const u = long(p.def.bd),
      v = long(def.bd);
    if (u !== v) {
      const c = [0, 1, 2].map(i => [m[3 + i], m[6 + i], m[9 + i]] as V3);
      const n = [c[0], c[1], c[2]];
      // a turn of the frame that brings side v to where u was
      n[v] = c[u];
      n[(v + 1) % 3] = c[(u + 1) % 3];
      n[(v + 2) % 3] = c[(u + 2) % 3];
      for (const i of [0, 1, 2]) for (const r of [0, 1, 2]) m[3 + r * 3 + i] = n[i][r];
    }
    const B = aabb(m, def.bd);
    m[k] += from - B[k];
    return { ...b, part, color, m };
  };
  const mid = start - slack + best.n * M;
  const one = lib.must(AXLES[best.n]),
    two = lib.must(AXLES[total - best.n]);
  const L = (x: { bd: number[] }) => Math.max(x.bd[3] - x.bd[0], x.bd[4] - x.bd[1], x.bd[5] - x.bd[2]);
  return [
    put(AXLES[best.n], mid - best.n * M + (best.n * M - L(one)) / 2, b.color),
    put(AXLES[total - best.n], mid + ((total - best.n) * M - L(two)) / 2, b.color),
    put(JOINT, mid - L(lib.must(JOINT)) / 2, 71),
  ];
}
