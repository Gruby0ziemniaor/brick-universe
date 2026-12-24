/** Plastic-in-plastic overlap test using each part's voxelised solid, not its bounding box. */
import { voxelize, type Solid } from '../parts/solid.ts';
import type { PartDef } from '../parts/library.ts';
import type { Placed } from '../connect/connect.ts';
import { aabb, cross, dot, norm, sub, xd, xf, xfi } from '../math.ts';

const cache = new WeakMap<PartDef, Solid>();
export function triangles(d: PartDef, mesh = d.mesh): Float32Array {
  const t = new Float32Array(mesh.idx.length * 3);
  const s = mesh.scale;
  for (let i = 0; i < mesh.idx.length; i++) {
    const v = mesh.idx[i] * 3;
    t[i * 3] = mesh.pos[v] * s;
    t[i * 3 + 1] = mesh.pos[v + 1] * s;
    t[i * 3 + 2] = mesh.pos[v + 2] * s;
  }
  return t;
}
export function solidOf(d: PartDef): Solid {
  let s = cache.get(d);
  if (!s) {
    s = voxelize(triangles(d), d.certified, 2, /^Baseplate/.test(d.name) ? 1.2e6 : 300000);
    cache.set(d, s);
  }
  return s;
}
export function filled(s: Solid, p: number[]): boolean {
  const i = Math.floor((p[0] - s.o[0]) / s.h[0]),
    j = Math.floor((p[1] - s.o[1]) / s.h[1]),
    k = Math.floor((p[2] - s.o[2]) / s.h[2]);
  return i >= 0 && j >= 0 && k >= 0 && i < s.n[0] && j < s.n[1] && k < s.n[2] && s.bits[(i * s.n[1] + j) * s.n[2] + k] === 1;
}
const solidity = (s: Solid) => s.n[0] * s.n[1] * s.n[2];

/** Overlapping plastic volume in LDU³ (a 1x1 plate body is about 1,900). Stops early past `limit`. */
export function overlapVolume(A: Placed, B: Placed, limit = Infinity): number {
  let a = A,
    b = B;
  if (solidity(solidOf(A.def)) > solidity(solidOf(B.def))) {
    a = B;
    b = A;
  }
  const s = solidOf(a.def),
    t = solidOf(b.def);
  const bb = aabb(b.m, b.def.bb);
  // range of a's cells that can reach b's bounds
  const c = [0, 1, 2, 3, 4, 5, 6, 7].map(q => xfi(a.m, [bb[q & 1 ? 3 : 0], bb[q & 2 ? 4 : 1], bb[q & 4 ? 5 : 2]]));
  const lo = [0, 1, 2].map(x => Math.max(0, Math.floor((Math.min(...c.map(v => v[x])) - s.o[x]) / s.h[x]))),
    hi = [0, 1, 2].map(x => Math.min(s.n[x] - 1, Math.ceil((Math.max(...c.map(v => v[x])) - s.o[x]) / s.h[x])));
  const cv = s.h[0] * s.h[1] * s.h[2];
  // cell centres of a in b's own frame: p = O + i·X + j·Y + k·Z
  const at = (i: number, j: number, k: number) =>
    xfi(b.m, xf(a.m, [s.o[0] + (i + 0.5) * s.h[0], s.o[1] + (j + 0.5) * s.h[1], s.o[2] + (k + 0.5) * s.h[2]]));
  const O = at(0, 0, 0);
  const [X, Y, Z] = [at(1, 0, 0), at(0, 1, 0), at(0, 0, 1)].map(q => [q[0] - O[0], q[1] - O[1], q[2] - O[2]]);
  const e = 0.45;
  const m = b.def.bb;
  const x0 = m[0] + e,
    y0 = m[1] + e,
    z0 = m[2] + e,
    x1 = m[3] - e,
    y1 = m[4] - e,
    z1 = m[5] - e;
  const [n0, n1, n2] = t.n;
  let v = 0;
  for (let i = lo[0]; i <= hi[0]; i++)
    for (let j = lo[1]; j <= hi[1]; j++) {
      const row = (i * s.n[1] + j) * s.n[2];
      const px = O[0] + i * X[0] + j * Y[0],
        py = O[1] + i * X[1] + j * Y[1],
        pz = O[2] + i * X[2] + j * Y[2];
      for (let k = lo[2]; k <= hi[2]; k++) {
        if (!s.bits[row + k]) continue;
        const x = px + k * Z[0],
          y = py + k * Z[1],
          z = pz + k * Z[2];
        if (x < x0 || y < y0 || z < z0 || x > x1 || y > y1 || z > z1) continue;
        const f = Math.floor((x - t.o[0]) / t.h[0]),
          g = Math.floor((y - t.o[1]) / t.h[1]),
          h = Math.floor((z - t.o[2]) / t.h[2]);
        if (f < 0 || g < 0 || h < 0 || f >= n0 || g >= n1 || h >= n2 || t.bits[(f * n1 + g) * n2 + h] !== 1) continue;
        v += cv;
        if (v > limit) return v;
      }
    }
  return v;
}
/** a pair of parts that studs alone hold together */
export const STUDS = 0.5;
/** Volume of overlap that counts as a clash for this pair: fits and gear teeth interfere slightly by design. */
export function clashThreshold(a: PartDef, b: PartDef, connected: boolean | number): number {
  if (a.role.gear && b.role.gear) return 1400;
  // the teeth of a sprocket reach into the links that run over it
  if ((a.role.tread && (b.role.sprocket || b.role.gear)) || (b.role.tread && (a.role.sprocket || a.role.gear))) return 1400;
  if (connected && (a.role.gear || b.role.gear) && (a.role.axle || b.role.axle)) return 2600;
  const flex = (d: PartDef) => d.role.wheel === 'tyre' || /^(Hose|Tyre|Sticker|String|Minifig)/.test(d.name.replace(/^~/, ''));
  // a tyre is drawn as it is off its rim, which stretches it
  if (connected && a.role.wheel && b.role.wheel && a.role.wheel !== b.role.wheel) return 30000;
  if (flex(a) || flex(b)) return 6000;
  // motors and battery boxes have many shallow underside ribs that touch the studs
  if (!connected) return 260;
  // Measured on the 161,000 parts of 278 rebuilt sets: one pin or axle in its hole takes up to 1104, two take up to 1520.
  const joints = Math.min(4, Number(connected));
  return Math.max(
    /^Electric/.test(a.name) || /^Electric/.test(b.name) ? 1600 : a.role.ring || b.role.ring ? 1400 : 0,
    joints < 1 ? 700 : 1150 + 450 * (joints - 1),
  );
}
export function* overlappingPairs(ps: Placed[], slack = -0.8): Generator<[Placed, Placed]> {
  const cell = 80;
  const grid = new Map<string, number[]>();
  const bbs = ps.map(p => aabb(p.m, p.def.bb));
  const seen = new Set<number>();
  for (let i = 0; i < ps.length; i++) {
    const b = bbs[i];
    const r = [0, 1, 2].map(a => [Math.floor(b[a] / cell), Math.floor(b[a + 3] / cell)]);
    seen.clear();
    for (let x = r[0][0]; x <= r[0][1]; x++)
      for (let y = r[1][0]; y <= r[1][1]; y++)
        for (let z = r[2][0]; z <= r[2][1]; z++) {
          const k = x + ',' + y + ',' + z;
          let l = grid.get(k);
          if (!l) grid.set(k, (l = []));
          for (const j of l)
            if (!seen.has(j)) {
              seen.add(j);
              const c = bbs[j];
              if (
                b[0] - slack < c[3] &&
                c[0] - slack < b[3] &&
                b[1] - slack < c[4] &&
                c[1] - slack < b[4] &&
                b[2] - slack < c[5] &&
                c[2] - slack < b[5]
              )
                yield [ps[j], ps[i]];
            }
          l.push(i);
        }
  }
}
export interface Clash {
  a: number;
  b: number;
  volume: number;
}
/** how many pins, axles and the like join each pair of parts; studs, which fit without cutting into anything, make it one at most */
export function pairCounts(conns: { a: number; b: number; kind: string }[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const c of conns) {
    const k = pairKey(c.a, c.b);
    out.set(k, (out.get(k) ?? 0) + (c.kind === 'stud' ? 0 : 1));
  }
  // a pair held by studs alone is in the list too, with a number of its own
  for (const [k, n] of out) if (!n) out.set(k, STUDS);
  return out;
}
export function findClashes(ps: Placed[], connected: Set<string> | Map<string, number>, max = 500): Clash[] {
  const joints = (k: string) => (connected instanceof Map ? (connected.get(k) ?? 0) : connected.has(k));
  const out: Clash[] = [];
  for (const [a, b] of overlappingPairs(ps)) {
    if (within(a, b)) continue;
    const lim = clashThreshold(a.def, b.def, joints(pairKey(a.id, b.id)));
    const v = overlapVolume(a, b, lim * 4);
    if (v > lim) {
      out.push({ a: a.id, b: b.id, volume: v });
      if (out.length >= max) break;
    }
  }
  return out;
}
/** the spring of a shock absorber and the piston rod or tube it is wound about; a file draws the spring as long as it is without a load */
const within = (a: Placed, b: Placed) => {
  const x = a.def.inner,
    y = b.def.inner;
  if (!x?.coil === !y?.coil || !x || !y) return false;
  const u = xd(a.m, x.axis),
    w = sub(xf(b.m, y.at), xf(a.m, x.at));
  return Math.abs(dot(u, xd(b.m, y.axis))) > 0.999 && norm(cross(w, u)) < 2 && norm(w) < 80;
};
export const pairKey = (a: number, b: number) => (a < b ? a + ':' + b : b + ':' + a);
