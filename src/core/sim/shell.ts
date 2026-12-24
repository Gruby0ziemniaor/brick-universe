/**
 * Collision shell for bodies made of many bricks. Hundreds of touching boxes are replaced by a few larger ones
 * that follow the outer surface to within half a cell; hollows nothing could get into are filled.
 */
import { xf, type Mat, type V3 } from '../math.ts';
export interface PartBox {
  part: number;
  /** centre and half size, along the axes of the body */ c: V3;
  h: V3;
}
export interface ShellBox {
  c: V3;
  h: V3;
  /** boxes of the parts in it */ of: number[];
}
/** a box that is not in line with the axes of the body, as small upright ones that fill the same room */
export function dice(part: number, m: Mat, b: ArrayLike<number>, size = 14): PartBox[] {
  const n = [3, 4, 5].map(k => Math.max(1, Math.round((b[k] * 2) / size)));
  const h = [0, 1, 2].map(k => b[3 + k] / n[k]);
  const half = [0, 1, 2].map(k => Math.abs(m[3 + k * 3]) * h[0] + Math.abs(m[4 + k * 3]) * h[1] + Math.abs(m[5 + k * 3]) * h[2]) as V3;
  const out: PartBox[] = [];
  for (let i = 0; i < n[0]; i++)
    for (let j = 0; j < n[1]; j++)
      for (let k = 0; k < n[2]; k++) {
        const at = [i, j, k].map((v, q) => b[q] - b[3 + q] + h[q] * (2 * v + 1)) as V3;
        out.push({ part, c: xf(m, at), h: half.slice() as V3 });
      }
  return out;
}
export function shell(boxes: PartBox[], cell: V3 = [10, 4, 10]): ShellBox[] {
  if (!boxes.length) return [];
  const lo: V3 = [Infinity, Infinity, Infinity],
    hi: V3 = [-Infinity, -Infinity, -Infinity];
  for (const b of boxes)
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], b.c[k] - b.h[k]);
      hi[k] = Math.max(hi[k], b.c[k] + b.h[k]);
    }
  const R = [1, 2, 1],
    P = R.map(r => r + 1);
  let S = cell.slice() as V3;
  const dims = () => [0, 1, 2].map(k => Math.max(1, Math.ceil((hi[k] - lo[k]) / S[k] - 0.01)) + 2 * P[k]);
  let N = dims();
  while (N[0] * N[1] * N[2] > 3.2e6) {
    S = S.map(v => v * 1.5) as V3;
    N = dims();
  }
  const [nx, ny, nz] = N,
    sx = 1,
    sy = nx,
    sz = nx * ny,
    total = nx * ny * nz;
  const occ = new Uint8Array(total);
  const range = (b: PartBox, k: number): [number, number] => {
    const a = (b.c[k] - b.h[k] - lo[k]) / S[k],
      z = (b.c[k] + b.h[k] - lo[k]) / S[k];
    let i = Math.ceil(a - 0.5 - 1e-6),
      j = Math.ceil(z - 0.5 - 1e-6) - 1;
    if (j < i) i = j = Math.floor((a + z) / 2);
    return [Math.max(0, i) + P[k], Math.min(N[k] - 2 * P[k] - 1, j) + P[k]];
  };
  for (const b of boxes) {
    const [x0, x1] = range(b, 0),
      [y0, y1] = range(b, 1),
      [z0, z1] = range(b, 2);
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) occ.fill(1, z * sz + y * sy + x0, z * sz + y * sy + x1 + 1);
  }
  const dilate = (src: Uint8Array): Uint8Array => {
    let a = src;
    for (const [r, s, n] of [
      [R[0], sx, nx],
      [R[1], sy, ny],
      [R[2], sz, nz],
    ]) {
      const b = a.slice();
      for (let i = 0; i < total; i++)
        if (a[i]) {
          const p = Math.floor(i / s) % n;
          for (let d = 1; d <= r; d++) {
            if (p - d >= 0) b[i - d * s] = 1;
            if (p + d < n) b[i + d * s] = 1;
          }
        }
      a = b;
    }
    return a;
  };
  // whatever a small probe can reach from outside stays open
  const wall = dilate(occ);
  const out = new Uint8Array(total);
  const st = new Int32Array(total);
  let n = 0;
  const push = (i: number) => {
    if (!wall[i] && !out[i]) {
      out[i] = 1;
      st[n++] = i;
    }
  };
  push(0);
  while (n) {
    const i = st[--n];
    const x = i % nx,
      y = Math.floor(i / sy) % ny,
      z = Math.floor(i / sz);
    if (x > 0) push(i - 1);
    if (x + 1 < nx) push(i + 1);
    if (y > 0) push(i - sy);
    if (y + 1 < ny) push(i + sy);
    if (z > 0) push(i - sz);
    if (z + 1 < nz) push(i + sz);
  }
  const open = dilate(out);
  const solid = new Uint8Array(total);
  for (let i = 0; i < total; i++) solid[i] = occ[i] || !open[i] ? 1 : 0;
  const done = new Uint8Array(total);
  const res: ShellBox[] = [];
  const full = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
    for (let z = z0; z <= z1; z++)
      for (let y = y0; y <= y1; y++) {
        const r = z * sz + y * sy;
        for (let x = x0; x <= x1; x++) if (!solid[r + x]) return false;
      }
    return true;
  };
  for (let i = 0; i < total; i++) {
    if (!solid[i] || done[i]) continue;
    if (solid[i - 1] && solid[i + 1] && solid[i - sy] && solid[i + sy] && solid[i - sz] && solid[i + sz]) continue;
    const a = [i % nx, Math.floor(i / sy) % ny, Math.floor(i / sz)],
      b = a.slice();
    let go = [true, true, true, true, true, true];
    while (go.some(Boolean))
      for (let d = 0; d < 6; d++) {
        if (!go[d]) continue;
        const k = d >> 1;
        const q = [a[0], b[0], a[1], b[1], a[2], b[2]];
        if (d & 1) {
          q[k * 2] = q[k * 2 + 1] = b[k] + 1;
        } else {
          q[k * 2] = q[k * 2 + 1] = a[k] - 1;
        }
        if (full(q[0], q[1], q[2], q[3], q[4], q[5])) {
          if (d & 1) b[k]++;
          else a[k]--;
        } else go[d] = false;
      }
    for (let z = a[2]; z <= b[2]; z++) for (let y = a[1]; y <= b[1]; y++) done.fill(1, z * sz + y * sy + a[0], z * sz + y * sy + b[0] + 1);
    const l = [0, 1, 2].map(k => lo[k] + (a[k] - P[k]) * S[k]),
      u = [0, 1, 2].map(k => lo[k] + (b[k] + 1 - P[k]) * S[k]);
    const box: ShellBox = { c: l.map((v, k) => (v + u[k]) / 2) as V3, h: l.map((v, k) => (u[k] - v) / 2) as V3, of: [] };
    boxes.forEach((p, j) => {
      for (let k = 0; k < 3; k++) if (Math.abs(p.c[k] - box.c[k]) > p.h[k] + box.h[k] - 0.5) return;
      box.of.push(j);
    });
    if (box.of.length) res.push(box);
  }
  return res;
}
