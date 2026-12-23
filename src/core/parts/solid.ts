/**
 * Solid voxelisation of a part mesh.
 *
 * LDraw meshes are not watertight (a stud simply sits on the face below it), so parity or
 * winding numbers mislabel cavities. Instead each cell looks along six directions and asks
 * whether the nearest surface is seen from behind; a majority of back faces means plastic.
 */
export interface Solid {
  /** cell counts, cell size and minimum corner in LDU */
  n: [number, number, number];
  h: [number, number, number];
  o: [number, number, number];
  bits: Uint8Array;
}
export interface MassProps {
  volume: number;
  com: [number, number, number];
  inertia: [number, number, number];
}

export function bounds(tri: ArrayLike<number>, skip?: ArrayLike<number>) {
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < tri.length; i++) {
    if (skip && skip[(i / 9) | 0]) continue;
    const a = i % 3;
    const v = tri[i];
    if (v < lo[a]) lo[a] = v;
    if (v > hi[a]) hi[a] = v;
  }
  return { lo, hi };
}

export function voxelize(
  tri: ArrayLike<number>,
  certified: boolean,
  cell: number,
  maxCells = 400000,
  skip?: ArrayLike<number>,
  pad = 0,
): Solid {
  const { lo, hi } = bounds(tri, skip);
  if (!isFinite(lo[0])) return { n: [0, 0, 0], h: [1, 1, 1], o: [0, 0, 0], bits: new Uint8Array(0) };
  const size = [0, 1, 2].map(a => Math.max(hi[a] - lo[a], 0.5) + pad * 2);
  let c = cell;
  while ((size[0] / c + 1) * (size[1] / c + 1) * (size[2] / c + 1) > maxCells) c *= 1.26;
  const n = size.map(s => Math.max(1, Math.round(s / c))) as [number, number, number];
  const h = size.map((s, a) => s / n[a]) as [number, number, number];
  const o = [lo[0] - pad, lo[1] - pad, lo[2] - pad] as [number, number, number];
  const votes = new Uint8Array(n[0] * n[1] * n[2]);
  const T = tri.length / 9;
  const jit = [0.0137, 0.0211, 0.0173];
  for (let ax = 0; ax < 3; ax++) {
    const u = (ax + 1) % 3,
      w = (ax + 2) % 3;
    const nu = n[u],
      nw = n[w],
      na = n[ax];
    const heads = new Int32Array(nu * nw).fill(-1);
    const next: number[] = [],
      depth: number[] = [],
      sign: number[] = [];
    for (let i = 0; i < T; i++) {
      if (skip && skip[i]) continue;
      const q = i * 9;
      const au = tri[q + u],
        aw = tri[q + w],
        bu = tri[q + 3 + u],
        bw = tri[q + 3 + w],
        cu = tri[q + 6 + u],
        cw = tri[q + 6 + w];
      const area = (bu - au) * (cw - aw) - (bw - aw) * (cu - au);
      if (Math.abs(area) < 1e-9) continue;
      const u0 = Math.max(0, Math.ceil((Math.min(au, bu, cu) - o[u]) / h[u] - 0.5 - jit[u]));
      const u1 = Math.min(nu - 1, Math.floor((Math.max(au, bu, cu) - o[u]) / h[u] - 0.5 - jit[u]));
      const w0 = Math.max(0, Math.ceil((Math.min(aw, bw, cw) - o[w]) / h[w] - 0.5 - jit[w]));
      const w1 = Math.min(nw - 1, Math.floor((Math.max(aw, bw, cw) - o[w]) / h[w] - 0.5 - jit[w]));
      const s = area > 0 ? 1 : -1;
      for (let iu = u0; iu <= u1; iu++)
        for (let iw = w0; iw <= w1; iw++) {
          const pu = o[u] + (iu + 0.5 + jit[u]) * h[u],
            pw = o[w] + (iw + 0.5 + jit[w]) * h[w];
          const l1 = ((bu - pu) * (cw - pw) - (bw - pw) * (cu - pu)) / area;
          const l2 = ((cu - pu) * (aw - pw) - (cw - pw) * (au - pu)) / area;
          const l3 = 1 - l1 - l2;
          if (l1 < 0 || l2 < 0 || l3 < 0) continue;
          const k = iu * nw + iw;
          next.push(heads[k]);
          heads[k] = next.length - 1;
          depth.push(l1 * tri[q + ax] + l2 * tri[q + 3 + ax] + l3 * tri[q + 6 + ax]);
          sign.push(s);
        }
    }
    const stride = [n[1] * n[2], n[2], 1];
    for (let iu = 0; iu < nu; iu++)
      for (let iw = 0; iw < nw; iw++) {
        const hits: number[] = [];
        for (let e = heads[iu * nw + iw]; e >= 0; e = next[e]) hits.push(e);
        if (!hits.length) continue;
        hits.sort((a, b) => depth[a] - depth[b]);
        // drop coincident opposite faces: they are internal joins between sub-shapes
        const H: number[] = [];
        for (const e of hits) {
          const l = H[H.length - 1];
          if (l !== undefined && Math.abs(depth[l] - depth[e]) < 0.02) {
            if (sign[l] !== sign[e]) H.pop();
            continue;
          }
          H.push(e);
        }
        let j = 0;
        const base = iu * stride[u] + iw * stride[w];
        for (let k = 0; k < na; k++) {
          const d = o[ax] + (k + 0.5) * h[ax];
          while (j < H.length && depth[H[j]] < d) j++;
          let v = 0;
          if (certified) {
            if (j < H.length && sign[H[j]] > 0) v++;
            if (j > 0 && sign[H[j - 1]] < 0) v++;
          } else if (j & 1 && j < H.length) v = 2;
          votes[base + k * stride[ax]] += v;
        }
      }
  }
  const bits = new Uint8Array(votes.length);
  for (let i = 0; i < votes.length; i++) bits[i] = votes[i] >= 4 ? 1 : 0;
  return { n, h, o, bits };
}

export function massProps(s: Solid): MassProps {
  let c = 0,
    x = 0,
    y = 0,
    z = 0,
    xx = 0,
    yy = 0,
    zz = 0;
  const cv = s.h[0] * s.h[1] * s.h[2];
  for (let i = 0, p = 0; i < s.n[0]; i++)
    for (let j = 0; j < s.n[1]; j++)
      for (let k = 0; k < s.n[2]; k++, p++)
        if (s.bits[p]) {
          const X = s.o[0] + (i + 0.5) * s.h[0],
            Y = s.o[1] + (j + 0.5) * s.h[1],
            Z = s.o[2] + (k + 0.5) * s.h[2];
          c++;
          x += X;
          y += Y;
          z += Z;
          xx += X * X;
          yy += Y * Y;
          zz += Z * Z;
        }
  if (!c) return { volume: 0, com: [0, 0, 0], inertia: [0, 0, 0] };
  const m = [x / c, y / c, z / c] as [number, number, number];
  const vx = xx / c - m[0] ** 2,
    vy = yy / c - m[1] ** 2,
    vz = zz / c - m[2] ** 2;
  return { volume: c * cv, com: m, inertia: [vy + vz, vx + vz, vx + vy] };
}

/** Outer shape as a few boxes: cavities enclosed on two axes are filled, then cells merge greedily. */
export function collisionBoxes(s: Solid, maxBoxes = 14): number[][] {
  const [nx, ny, nz] = s.n;
  const N = s.bits.length;
  if (!N) return [];
  const idx = (i: number, j: number, k: number) => (i * ny + j) * nz + k;
  const enc = new Uint8Array(N);
  const line = (start: number, step: number, n: number) => {
    let a = -1,
      b = -1;
    for (let q = 0; q < n; q++)
      if (s.bits[start + q * step]) {
        if (a < 0) a = q;
        b = q;
      }
    if (a >= 0) for (let q = a; q <= b; q++) enc[start + q * step]++;
  };
  for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) line(idx(0, j, k), ny * nz, nx);
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) line(idx(i, 0, k), nz, ny);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) line(idx(i, j, 0), 1, nz);
  const f = new Uint8Array(N);
  let total = 0;
  for (let q = 0; q < N; q++)
    if (s.bits[q] || enc[q] >= 2) {
      f[q] = 1;
      total++;
    }
  // coarse grid aligned to the part bounds
  const c = [nx, ny, nz].map((n, a) => Math.min(n, 28, Math.max(1, Math.round((n * s.h[a]) / 4))));
  const cs = [nx, ny, nz].map((n, a) => (n * s.h[a]) / c[a]);
  const cnt = new Float32Array(c[0] * c[1] * c[2]),
    tot = new Float32Array(cnt.length);
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++)
      for (let k = 0; k < nz; k++) {
        const q =
          (Math.min(c[0] - 1, Math.floor(((i + 0.5) * c[0]) / nx)) * c[1] + Math.min(c[1] - 1, Math.floor(((j + 0.5) * c[1]) / ny))) *
            c[2] +
          Math.min(c[2] - 1, Math.floor(((k + 0.5) * c[2]) / nz));
        tot[q]++;
        cnt[q] += f[idx(i, j, k)];
      }
  const g = new Uint8Array(cnt.length);
  let left = 0;
  for (let q = 0; q < g.length; q++)
    if (cnt[q] >= tot[q] * 0.45) {
      g[q] = 1;
      left++;
    }
  const goal = left * 0.03;
  const boxes: number[][] = [];
  const G = (i: number, j: number, k: number) => (i * c[1] + j) * c[2] + k;
  while (left > goal && boxes.length < maxBoxes) {
    let best: number[] | null = null,
      bv = 0;
    for (let i = 0; i < c[0]; i++)
      for (let j = 0; j < c[1]; j++)
        for (let k = 0; k < c[2]; k++) {
          if (!g[G(i, j, k)]) continue;
          if (i && g[G(i - 1, j, k)] && j && g[G(i, j - 1, k)] && k && g[G(i, j, k - 1)]) continue;
          for (const order of [
            [0, 1, 2],
            [2, 1, 0],
            [0, 2, 1],
            [1, 0, 2],
          ]) {
            const e = [i + 1, j + 1, k + 1];
            const full = () => {
              for (let a = i; a < e[0]; a++) for (let b = j; b < e[1]; b++) for (let d = k; d < e[2]; d++) if (!g[G(a, b, d)]) return false;
              return true;
            };
            for (const ax of order)
              while (e[ax] < c[ax]) {
                e[ax]++;
                if (!full()) {
                  e[ax]--;
                  break;
                }
              }
            const v = (e[0] - i) * (e[1] - j) * (e[2] - k);
            if (v > bv) {
              bv = v;
              best = [i, j, k, ...e];
            }
          }
        }
    if (!best) break;
    for (let a = best[0]; a < best[3]; a++)
      for (let b = best[1]; b < best[4]; b++) for (let d = best[2]; d < best[5]; d++) g[G(a, b, d)] = 0;
    left -= bv;
    const lo = [0, 1, 2].map(a => s.o[a] + best![a] * cs[a]),
      hi = [0, 1, 2].map(a => s.o[a] + best![a + 3] * cs[a]);
    boxes.push([...lo.map((l, a) => (l + hi[a]) / 2), ...lo.map((l, a) => (hi[a] - l) / 2)].map(v => Math.round(v * 10) / 10));
  }
  return boxes;
}
