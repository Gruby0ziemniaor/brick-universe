/**
 * Structural solver. Every part is a rigid body with six degrees of freedom and every connection a
 * small elastic joint; loads are balanced with a preconditioned conjugate-gradient solve. The force
 * each joint carries is then compared with what that kind of connection can hold.
 *
 * Units: newtons, centimetres, grams for mass.
 */
import type { Connection, JointKind, Placed } from '../connect/connect.ts';
import { aabb, add, cross, dot, mulS, sub, xf, type V3 } from '../math.ts';

/**
 * Holding strength per connection. Pull is along the connector axis, shear across it (N).
 * These are engineering estimates for ABS clutch and pin fits, not manufacturer data.
 */
export const STRENGTH: Record<JointKind, { pull: number; shear: number }> = {
  stud: { pull: 3.2, shear: 45 },
  pin: { pull: 18, shear: 160 },
  axle: { pull: 14, shear: 220 },
  axleFree: { pull: 9, shear: 220 },
  motor: { pull: 14, shear: 200 },
  bar: { pull: 4, shear: 60 },
  clip: { pull: 7, shear: 7 },
  finger: { pull: 30, shear: 30 },
  ball: { pull: 9, shear: 9 },
  cv: { pull: 2, shear: 60 },
  other: { pull: 6, shear: 40 },
};
/** Turntable halves clip together all round a wide ring, far stronger than the single pivot they connect as. */
const RING = { pull: 70, shear: 400 };
/** A tyre grips its rim round the whole bead. */
const BEAD = { pull: 45, shear: 250 };
const strengthOf = (c: Connection, a: Placed, b: Placed) =>
  a.def.role.wheel === 'tyre' || b.def.role.wheel === 'tyre'
    ? BEAD
    : c.kind !== 'stud' && /turntable/i.test(a.def.name) && /turntable/i.test(b.def.name)
      ? RING
      : STRENGTH[c.kind];
/** Work needed to pull a connection apart (J): its grip fades over the length it is engaged. */
export const releaseWork = (c: Connection, a: Placed, b: Placed) =>
  strengthOf(c, a, b).pull * 0.6 * Math.max(0.0015, Math.min(0.016, c.kind === 'stud' ? 0.0017 : c.len * 0.0004));
const LDU = 0.04; // cm
const KA = 4000,
  KS = 6000,
  KT = 300; // N/cm, N/cm, N·cm/rad

export interface Load {
  part: number;
  f: V3;
  at?: V3;
}
export interface JointLoad {
  conn: Connection;
  index: number;
  pull: number;
  shear: number;
  use: number;
}
export interface StructureResult {
  joints: JointLoad[];
  worst?: JointLoad;
  displacement: Map<number, { d: V3; r: V3 }>;
  residual: number;
  iterations: number;
  supported: boolean;
}

export class Structure {
  private n: number;
  private ix = new Map<number, number>();
  private c: Float64Array;
  private cs: Connection[];
  private ja: Int32Array;
  private jb: Int32Array;
  private geo: Float64Array;
  private pre: Float64Array;
  private ground: Float64Array;
  private ps: Placed[];
  mass: Float64Array;
  strength: number;
  private rebound: number;
  constructor(
    ps: Placed[],
    conns: Connection[],
    opts: { ground?: Set<number>; strength?: number; /** share of a compressive blow that returns as tension */ rebound?: number } = {},
  ) {
    this.rebound = opts.rebound ?? 0;
    this.ps = ps;
    this.strength = opts.strength ?? 1;
    this.n = ps.length;
    ps.forEach((p, i) => this.ix.set(p.id, i));
    this.c = new Float64Array(this.n * 3);
    this.mass = new Float64Array(this.n);
    this.ground = new Float64Array(this.n);
    ps.forEach((p, i) => {
      const q = xf(p.m, p.def.com);
      for (let a = 0; a < 3; a++) this.c[i * 3 + a] = q[a] * LDU;
      this.mass[i] = p.def.mass;
      this.ground[i] = opts.ground?.has(p.id) ? 1 : 0;
    });
    this.cs = conns.filter(c => this.ix.has(c.a) && this.ix.has(c.b));
    const m = this.cs.length;
    this.ja = new Int32Array(m);
    this.jb = new Int32Array(m);
    this.geo = new Float64Array(m * 9);
    this.cs.forEach((c, i) => {
      const a = this.ix.get(c.a)!,
        b = this.ix.get(c.b)!;
      this.ja[i] = a;
      this.jb[i] = b;
      for (let k = 0; k < 3; k++) {
        this.geo[i * 9 + k] = c.p[k] * LDU - this.c[a * 3 + k];
        this.geo[i * 9 + 3 + k] = c.p[k] * LDU - this.c[b * 3 + k];
        this.geo[i * 9 + 6 + k] = c.axis[k];
      }
    });
    this.pre = this.preconditioner();
  }
  /** y = K x */
  private mulK(x: Float64Array, y: Float64Array) {
    y.fill(0);
    const g = this.geo;
    for (let i = 0; i < this.ja.length; i++) {
      const a = this.ja[i] * 6,
        b = this.jb[i] * 6,
        o = i * 9;
      const ax = g[o],
        ay = g[o + 1],
        az = g[o + 2],
        bx = g[o + 3],
        by = g[o + 4],
        bz = g[o + 5],
        ux = g[o + 6],
        uy = g[o + 7],
        uz = g[o + 8];
      const dx = x[b] + x[b + 4] * bz - x[b + 5] * by - (x[a] + x[a + 4] * az - x[a + 5] * ay);
      const dy = x[b + 1] + x[b + 5] * bx - x[b + 3] * bz - (x[a + 1] + x[a + 5] * ax - x[a + 3] * az);
      const dz = x[b + 2] + x[b + 3] * by - x[b + 4] * bx - (x[a + 2] + x[a + 3] * ay - x[a + 4] * ax);
      const t = (dx * ux + dy * uy + dz * uz) * (KA - KS);
      const fx = KS * dx + t * ux,
        fy = KS * dy + t * uy,
        fz = KS * dz + t * uz;
      const rx = KT * (x[b + 3] - x[a + 3]),
        ry = KT * (x[b + 4] - x[a + 4]),
        rz = KT * (x[b + 5] - x[a + 5]);
      y[b] += fx;
      y[b + 1] += fy;
      y[b + 2] += fz;
      y[b + 3] += by * fz - bz * fy + rx;
      y[b + 4] += bz * fx - bx * fz + ry;
      y[b + 5] += bx * fy - by * fx + rz;
      y[a] -= fx;
      y[a + 1] -= fy;
      y[a + 2] -= fz;
      y[a + 3] -= ay * fz - az * fy + rx;
      y[a + 4] -= az * fx - ax * fz + ry;
      y[a + 5] -= ax * fy - ay * fx + rz;
    }
    for (let i = 0; i < this.n; i++) if (this.ground[i]) for (let k = 0; k < 6; k++) y[i * 6 + k] += (k < 3 ? 20000 : 20000) * x[i * 6 + k];
  }
  private preconditioner(): Float64Array {
    // block Jacobi: inverted 6x6 diagonal block per part
    const D = new Float64Array(this.n * 36);
    const g = this.geo;
    const blk = (p: number, rx: number, ry: number, rz: number, u: number[]) => {
      const K = [0, 1, 2].map(i => [0, 1, 2].map(j => (i === j ? KS : 0) + (KA - KS) * u[i] * u[j]));
      const R = [
        [0, rz, -ry],
        [-rz, 0, rx],
        [ry, -rx, 0],
      ]; // d = t + R*theta
      const KR = [0, 1, 2].map(i => [0, 1, 2].map(j => K[i][0] * R[0][j] + K[i][1] * R[1][j] + K[i][2] * R[2][j]));
      const o = p * 36;
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 3; j++) {
          D[o + i * 6 + j] += K[i][j];
          D[o + i * 6 + 3 + j] += KR[i][j];
          D[o + (3 + j) * 6 + i] += KR[i][j];
          D[o + (3 + i) * 6 + 3 + j] += R[0][i] * KR[0][j] + R[1][i] * KR[1][j] + R[2][i] * KR[2][j] + (i === j ? KT : 0);
        }
    };
    for (let i = 0; i < this.ja.length; i++) {
      const o = i * 9;
      const u = [g[o + 6], g[o + 7], g[o + 8]];
      blk(this.ja[i], g[o], g[o + 1], g[o + 2], u);
      blk(this.jb[i], g[o + 3], g[o + 4], g[o + 5], u);
    }
    const out = new Float64Array(this.n * 36);
    for (let p = 0; p < this.n; p++) {
      const A: number[][] = [];
      for (let i = 0; i < 6; i++) {
        A.push([]);
        for (let j = 0; j < 6; j++) A[i].push(D[p * 36 + i * 6 + j] + (i === j ? (this.ground[p] ? 20000 : 1e-3) : 0));
        for (let j = 0; j < 6; j++) A[i].push(i === j ? 1 : 0);
      }
      for (let c = 0; c < 6; c++) {
        let b = c;
        for (let i = c + 1; i < 6; i++) if (Math.abs(A[i][c]) > Math.abs(A[b][c])) b = i;
        [A[c], A[b]] = [A[b], A[c]];
        const d = A[c][c];
        for (let j = 0; j < 12; j++) A[c][j] /= d;
        for (let i = 0; i < 6; i++)
          if (i !== c) {
            const f = A[i][c];
            if (f) for (let j = 0; j < 12; j++) A[i][j] -= f * A[c][j];
          }
      }
      for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) out[p * 36 + i * 6 + j] = A[i][6 + j];
    }
    return out;
  }
  /**
   * Second level of the preconditioner: groups of neighbouring parts move as rigid blocks. Solving that
   * small system directly carries loads across the whole model at once, so large models need few iterations.
   */
  private coarse(): { agg: Int32Array; N: number; L: Float64Array; r: Float64Array; first: Int32Array } | null {
    if (this.level2 !== undefined) return this.level2;
    if (this.n < 24) return (this.level2 = null);
    const target = Math.max(8, Math.ceil(this.n / 80));
    const adj: number[][] = Array.from({ length: this.n }, () => []);
    for (let i = 0; i < this.ja.length; i++) {
      adj[this.ja[i]].push(this.jb[i]);
      adj[this.jb[i]].push(this.ja[i]);
    }
    const agg = new Int32Array(this.n).fill(-1);
    let G = 0;
    for (let s = 0; s < this.n; s++) {
      if (agg[s] >= 0) continue;
      const q = [s];
      agg[s] = G;
      for (let i = 0; i < q.length && q.length < target; i++)
        for (const k of adj[q[i]])
          if (agg[k] < 0 && q.length < target) {
            agg[k] = G;
            q.push(k);
          }
      if (q.length < target / 2) {
        const near = q.flatMap(i => adj[i]).find(k => agg[k] !== G);
        if (near !== undefined) {
          for (const i of q) agg[i] = agg[near];
          continue;
        }
      }
      G++;
    }
    // number the groups outward from an end of each piece (Cuthill-McKee): the factor then stays close to the diagonal
    const link: Set<number>[] = Array.from({ length: G }, () => new Set());
    for (let i = 0; i < this.ja.length; i++) {
      const a = agg[this.ja[i]],
        b = agg[this.jb[i]];
      if (a !== b) {
        link[a].add(b);
        link[b].add(a);
      }
    }
    const num = new Int32Array(G).fill(-1);
    let next = 0;
    for (const s of [...link.keys()].sort((a, b) => link[a].size - link[b].size)) {
      if (num[s] >= 0) continue;
      const q = [s];
      num[s] = next++;
      for (let i = 0; i < q.length; i++)
        for (const k of [...link[q[i]]].sort((a, b) => link[a].size - link[b].size))
          if (num[k] < 0) {
            num[k] = next++;
            q.push(k);
          }
    }
    for (let i = 0; i < this.n; i++) agg[i] = num[agg[i]];
    const C = new Float64Array(G * 3),
      W = new Float64Array(G);
    for (let i = 0; i < this.n; i++) {
      const g = agg[i];
      W[g]++;
      for (let a = 0; a < 3; a++) C[g * 3 + a] += this.c[i * 3 + a];
    }
    for (let g = 0; g < G; g++) for (let a = 0; a < 3; a++) C[g * 3 + a] /= W[g];
    const r = new Float64Array(this.n * 3);
    for (let i = 0; i < this.n; i++) for (let a = 0; a < 3; a++) r[i * 3 + a] = this.c[i * 3 + a] - C[agg[i] * 3 + a];
    const N = G * 6;
    const A = new Float64Array(N * N);
    const g = this.geo;
    const B = new Float64Array(36);
    for (let i = 0; i < this.ja.length; i++) {
      const pa = this.ja[i],
        pb = this.jb[i],
        ga = agg[pa],
        gb = agg[pb];
      if (ga === gb) continue;
      const o = i * 9;
      const u = [g[o + 6], g[o + 7], g[o + 8]];
      const ra = [0, 1, 2].map(k => g[o + k] + r[pa * 3 + k]),
        rb = [0, 1, 2].map(k => g[o + 3 + k] + r[pb * 3 + k]);
      // relative motion d = B q with q = (Ua, Wa, Ub, Wb); W x r = [0 rz -ry; -rz 0 rx; ry -rx 0] W
      B.fill(0);
      for (let k = 0; k < 3; k++) {
        B[k * 12 + k] = -1;
        B[k * 12 + 6 + k] = 1;
      }
      const sk = (v: number[], f: number, c: number) => {
        B[c + 1] = f * v[2];
        B[c + 2] = -f * v[1];
        B[12 + c] = -f * v[2];
        B[12 + c + 2] = f * v[0];
        B[24 + c] = f * v[1];
        B[24 + c + 1] = -f * v[0];
      };
      sk(ra, -1, 3);
      sk(rb, 1, 9);
      const at = (k: number) => (k < 6 ? ga * 6 + k : gb * 6 + k - 6);
      for (let p = 0; p < 12; p++) {
        const bu = B[p] * u[0] + B[12 + p] * u[1] + B[24 + p] * u[2];
        const k0 = KS * B[p] + (KA - KS) * bu * u[0],
          k1 = KS * B[12 + p] + (KA - KS) * bu * u[1],
          k2 = KS * B[24 + p] + (KA - KS) * bu * u[2];
        const P = at(p) * N;
        for (let q = 0; q < 12; q++) A[P + at(q)] += k0 * B[q] + k1 * B[12 + q] + k2 * B[24 + q];
      }
      for (let k = 3; k < 6; k++) {
        const a = ga * 6 + k,
          b = gb * 6 + k;
        A[a * N + a] += KT;
        A[b * N + b] += KT;
        A[a * N + b] -= KT;
        A[b * N + a] -= KT;
      }
    }
    for (let i = 0; i < this.n; i++)
      if (this.ground[i]) {
        const o = agg[i] * 6,
          x = r[i * 3],
          y = r[i * 3 + 1],
          z = r[i * 3 + 2];
        const R = [
          [0, z, -y],
          [-z, 0, x],
          [y, -x, 0],
        ];
        for (let a = 0; a < 3; a++) {
          A[(o + a) * N + o + a] += 20000;
          A[(o + 3 + a) * N + o + 3 + a] += 20000;
          for (let b = 0; b < 3; b++) {
            A[(o + a) * N + o + 3 + b] += 20000 * R[a][b];
            A[(o + 3 + b) * N + o + a] += 20000 * R[a][b];
            A[(o + 3 + a) * N + o + 3 + b] += 20000 * (R[0][a] * R[0][b] + R[1][a] * R[1][b] + R[2][a] * R[2][b]);
          }
        }
      }
    // Cholesky factor in place; the small shift keeps free-floating pieces solvable
    for (let i = 0; i < N; i++) A[i * N + i] += 1 + A[i * N + i] * 1e-7;
    const first = new Int32Array(N);
    for (let i = 0; i < N; i++) {
      let k = 0;
      while (k < i && A[i * N + k] === 0) k++;
      first[i] = k;
    }
    for (let i = 0; i < N; i++) {
      const a = i * N;
      for (let j = first[i]; j < i; j++) {
        const b = j * N;
        let v = A[a + j];
        for (let k = Math.max(first[i], first[j]); k < j; k++) v -= A[a + k] * A[b + k];
        A[a + j] = v / A[b + j];
      }
      let d = A[a + i];
      for (let k = first[i]; k < i; k++) d -= A[a + k] ** 2;
      if (!(d > 0)) return (this.level2 = null);
      A[a + i] = Math.sqrt(d);
    }
    return (this.level2 = { agg, N, L: A, r, first });
  }
  private level2: { agg: Int32Array; N: number; L: Float64Array; r: Float64Array; first: Int32Array } | null | undefined;
  private addCoarse(v: Float64Array, out: Float64Array) {
    const c = this.coarse();
    if (!c) return;
    const { agg, N, L, r, first } = c;
    const y = new Float64Array(N);
    for (let i = 0; i < this.n; i++) {
      const o = agg[i] * 6,
        w = i * 6,
        x = r[i * 3],
        yy = r[i * 3 + 1],
        z = r[i * 3 + 2];
      const fx = v[w],
        fy = v[w + 1],
        fz = v[w + 2];
      y[o] += fx;
      y[o + 1] += fy;
      y[o + 2] += fz;
      y[o + 3] += v[w + 3] + yy * fz - z * fy;
      y[o + 4] += v[w + 4] + z * fx - x * fz;
      y[o + 5] += v[w + 5] + x * fy - yy * fx;
    }
    for (let i = 0; i < N; i++) {
      let s = y[i];
      const a = i * N;
      for (let k = first[i]; k < i; k++) s -= L[a + k] * y[k];
      y[i] = s / L[a + i];
    }
    for (let i = N - 1; i >= 0; i--) {
      const s = (y[i] /= L[i * N + i]);
      const a = i * N;
      for (let k = first[i]; k < i; k++) y[k] -= L[a + k] * s;
    }
    for (let i = 0; i < this.n; i++) {
      const o = agg[i] * 6,
        w = i * 6,
        x = r[i * 3],
        yy = r[i * 3 + 1],
        z = r[i * 3 + 2];
      const a = y[o + 3],
        b = y[o + 4],
        d = y[o + 5];
      out[w] += y[o] + b * z - d * yy;
      out[w + 1] += y[o + 1] + d * x - a * z;
      out[w + 2] += y[o + 2] + a * yy - b * x;
      out[w + 3] += a;
      out[w + 4] += b;
      out[w + 5] += d;
    }
  }
  private rhs(loads: Load[], gravity: V3 | null): Float64Array {
    const b = new Float64Array(this.n * 6);
    if (gravity) for (let i = 0; i < this.n; i++) for (let a = 0; a < 3; a++) b[i * 6 + a] += (this.mass[i] / 1000) * gravity[a];
    for (const l of loads) {
      const i = this.ix.get(l.part);
      if (i === undefined) continue;
      for (let a = 0; a < 3; a++) b[i * 6 + a] += l.f[a];
      if (l.at) {
        const r: V3 = [l.at[0] * LDU - this.c[i * 3], l.at[1] * LDU - this.c[i * 3 + 1], l.at[2] * LDU - this.c[i * 3 + 2]];
        const t = cross(r, l.f);
        for (let a = 0; a < 3; a++) b[i * 6 + 3 + a] += t[a];
      }
    }
    return b;
  }
  /** connected pieces, each a list of part indices */
  private pieces(): number[][] {
    const u = Array.from({ length: this.n }, (_, i) => i);
    const f = (i: number): number => {
      while (u[i] !== i) {
        u[i] = u[u[i]];
        i = u[i];
      }
      return i;
    };
    for (let i = 0; i < this.ja.length; i++) u[f(this.ja[i])] = f(this.jb[i]);
    const m = new Map<number, number[]>();
    for (let i = 0; i < this.n; i++) {
      const r = f(i);
      (m.get(r) ?? m.set(r, []).get(r)!).push(i);
    }
    return [...m.values()];
  }
  /** A piece with no support accelerates; subtract that rigid motion so only internal forces remain. */
  private inertiaRelief(b: Float64Array, l: number[]) {
    let M = 0;
    const F: V3 = [0, 0, 0];
    const C: V3 = [0, 0, 0];
    for (const i of l) {
      M += this.mass[i];
      for (let a = 0; a < 3; a++) {
        F[a] += b[i * 6 + a];
        C[a] += this.mass[i] * this.c[i * 3 + a];
      }
    }
    for (let a = 0; a < 3; a++) C[a] /= M;
    const T: V3 = [0, 0, 0];
    const I = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ];
    const pin = (i: number) => {
      const p = this.ps[i];
      return (this.mass[i] * LDU * LDU * (p.def.inertia[0] + p.def.inertia[1] + p.def.inertia[2])) / 3;
    };
    for (const i of l) {
      const r: V3 = [this.c[i * 3] - C[0], this.c[i * 3 + 1] - C[1], this.c[i * 3 + 2] - C[2]];
      const f: V3 = [b[i * 6], b[i * 6 + 1], b[i * 6 + 2]];
      const t = cross(r, f);
      const m = this.mass[i],
        rr = dot(r, r);
      for (let a = 0; a < 3; a++) {
        T[a] += t[a] + b[i * 6 + 3 + a];
        for (let q = 0; q < 3; q++) I[a][q] += m * ((a === q ? rr : 0) - r[a] * r[q]) + (a === q ? pin(i) : 0);
      }
    }
    const al = solve3(I, T);
    const ac = mulS(F, 1 / M);
    for (const i of l) {
      const r: V3 = [this.c[i * 3] - C[0], this.c[i * 3 + 1] - C[1], this.c[i * 3 + 2] - C[2]];
      const a = add(ac, cross(al, r));
      for (let k = 0; k < 3; k++) {
        b[i * 6 + k] -= this.mass[i] * a[k];
        b[i * 6 + 3 + k] -= pin(i) * al[k];
      }
    }
  }
  private cg(b: Float64Array, tol: number, maxIt: number) {
    const N = b.length;
    const x = new Float64Array(N),
      r = Float64Array.from(b),
      z = new Float64Array(N),
      p = new Float64Array(N),
      Ap = new Float64Array(N);
    const M = (v: Float64Array, o: Float64Array) => {
      for (let q = 0; q < this.n; q++)
        for (let i = 0; i < 6; i++) {
          let s = 0;
          const k = q * 36 + i * 6,
            w = q * 6;
          for (let j = 0; j < 6; j++) s += this.pre[k + j] * v[w + j];
          o[w + i] = s;
        }
      this.addCoarse(v, o);
    };
    let bn = 0;
    for (let i = 0; i < N; i++) bn += b[i] * b[i];
    bn = Math.sqrt(bn);
    if (bn < 1e-12) return { x, res: 0, it: 0 };
    M(r, z);
    p.set(z);
    let rz = 0;
    for (let i = 0; i < N; i++) rz += r[i] * z[i];
    let it = 0,
      rn = bn;
    for (; it < maxIt && rn > tol * bn; it++) {
      this.mulK(p, Ap);
      let pa = 0;
      for (let i = 0; i < N; i++) pa += p[i] * Ap[i];
      if (!(pa > 1e-14 * bn)) break;
      const al = rz / pa;
      rn = 0;
      for (let i = 0; i < N; i++) {
        x[i] += al * p[i];
        r[i] -= al * Ap[i];
        rn += r[i] * r[i];
      }
      rn = Math.sqrt(rn);
      M(r, z);
      let nz = 0;
      for (let i = 0; i < N; i++) nz += r[i] * z[i];
      const be = nz / rz;
      rz = nz;
      for (let i = 0; i < N; i++) p[i] = z[i] + be * p[i];
    }
    return { x, res: rn / bn, it };
  }
  solve(loads: Load[], gravity: V3 | null = null, opts: { tol?: number; maxIt?: number } = {}): StructureResult {
    const b = this.rhs(loads, gravity);
    const pieces = this.pieces();
    let supported = true;
    for (const l of pieces)
      if (!l.some(i => this.ground[i])) {
        supported = false;
        this.inertiaRelief(b, l);
      }
    const s = this.cg(b, opts.tol ?? 1e-5, opts.maxIt ?? 4000);
    const joints = this.forces(s.x);
    let worst: JointLoad | undefined;
    for (const j of joints) if (!worst || j.use > worst.use) worst = j;
    const displacement = new Map<number, { d: V3; r: V3 }>();
    this.ps.forEach((p, i) =>
      displacement.set(p.id, {
        d: [s.x[i * 6] / LDU, s.x[i * 6 + 1] / LDU, s.x[i * 6 + 2] / LDU],
        r: [s.x[i * 6 + 3], s.x[i * 6 + 4], s.x[i * 6 + 5]],
      }),
    );
    return { joints, worst, displacement, residual: s.res, iterations: s.it, supported };
  }
  private forces(x: Float64Array): JointLoad[] {
    const g = this.geo;
    return this.cs.map((conn, i) => {
      const a = this.ja[i] * 6,
        b = this.jb[i] * 6,
        o = i * 9;
      const ra: V3 = [g[o], g[o + 1], g[o + 2]],
        rb: V3 = [g[o + 3], g[o + 4], g[o + 5]],
        u: V3 = [g[o + 6], g[o + 7], g[o + 8]];
      const d = sub(
        add([x[b], x[b + 1], x[b + 2]], cross([x[b + 3], x[b + 4], x[b + 5]], rb)),
        add([x[a], x[a + 1], x[a + 2]], cross([x[a + 3], x[a + 4], x[a + 5]], ra)),
      );
      const n = dot(d, u);
      const sh = sub(d, mulS(u, n));
      const S = strengthOf(conn, this.ps[this.ja[i]], this.ps[this.jb[i]]);
      // studs only fail when pulled apart: b (the tube) moving along the stud axis, away from its base
      const pull = conn.kind === 'stud' ? Math.max(KA * n, -this.rebound * KA * n) : Math.abs(KA * n);
      const shear = KS * Math.hypot(...sh);
      return {
        conn,
        index: i,
        pull,
        shear,
        use: Math.max(pull / S.pull, shear / S.shear, Math.hypot(pull / S.pull, shear / S.shear)) / this.strength,
      };
    });
  }
  /** Largest multiple of `live` the structure carries on top of its own weight before the first joint fails. */
  capacity(live: Load[], gravity: V3): { factor: number; at?: Connection; dead: StructureResult; full: StructureResult } {
    const dead = this.solve([], gravity);
    const full = this.solve(live, null);
    let factor = Infinity;
    let at: Connection | undefined;
    for (let i = 0; i < full.joints.length; i++) {
      if (full.joints[i].use < 1e-9) continue;
      const f = Math.max(0, 1 - dead.joints[i].use) / full.joints[i].use;
      if (f < factor) {
        factor = f;
        at = full.joints[i].conn;
      }
    }
    return { factor, at, dead, full };
  }
}
export function solve3(A: number[][], b: V3): V3 {
  const d = (m: number[][]) =>
    m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
    m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
    m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const D = d(A);
  if (Math.abs(D) < 1e-12) return [0, 0, 0];
  return [0, 1, 2].map(k => d(A.map((r, i) => r.map((v, j) => (j === k ? b[i] : v)))) / D) as V3;
}

/**
 * Clutch joints slip before they let go, so studs and pins between the same two parts share a load.
 * A joint fails when its interface is overloaded on average, or when it is far beyond its own limit.
 */
export function failing(joints: JointLoad[]): JointLoad[] {
  const by = new Map<string, JointLoad[]>();
  for (const j of joints) {
    const { a, b } = j.conn;
    const k = a < b ? a + ':' + b : b + ':' + a;
    (by.get(k) ?? by.set(k, []).get(k)!).push(j);
  }
  const out: JointLoad[] = [];
  for (const l of by.values()) {
    const mean = l.reduce((s, j) => s + j.use, 0) / l.length;
    if (mean > 1) out.push(...l);
    else for (const j of l) if (j.use > 2.5) out.push(j);
  }
  return out;
}
/** utilisation of the weakest interface, using the same load sharing as {@link failing} */
export function interfaceUse(joints: JointLoad[]): { use: number; joint?: JointLoad } {
  const by = new Map<string, JointLoad[]>();
  for (const j of joints) {
    const { a, b } = j.conn;
    const k = a < b ? a + ':' + b : b + ':' + a;
    (by.get(k) ?? by.set(k, []).get(k)!).push(j);
  }
  let use = 0,
    joint: JointLoad | undefined;
  for (const l of by.values()) {
    const mean = l.reduce((s, j) => s + j.use, 0) / l.length;
    const top = l.reduce((a, b) => (b.use > a.use ? b : a));
    const u = Math.max(mean, top.use / 2.5);
    if (u > use) {
      use = u;
      joint = top;
    }
  }
  return { use, joint };
}

export interface Interface {
  a: number;
  b: number;
  use: number;
  joints: JointLoad[];
}
/** Joints grouped by the pair of parts they hold, with the share of their strength in use, heaviest first. */
export function interfaces(joints: JointLoad[]): Interface[] {
  const by = new Map<string, JointLoad[]>();
  for (const j of joints) {
    const { a, b } = j.conn;
    const k = a < b ? a + ':' + b : b + ':' + a;
    (by.get(k) ?? by.set(k, []).get(k)!).push(j);
  }
  return [...by.values()]
    .map(l => ({
      a: l[0].conn.a,
      b: l[0].conn.b,
      joints: l,
      use: Math.max(l.reduce((s, j) => s + j.use, 0) / l.length, Math.max(...l.map(j => j.use)) / 2.5),
    }))
    .sort((x, y) => y.use - x.use);
}
/** the lowest points of a part: the corners of its outline, or the tread of an upright wheel */
function feet(p: Placed): V3[] {
  const b = aabb(p.m, p.def.bd);
  const w = [b[3] - b[0], b[4] - b[1], b[5] - b[2]];
  const flat = Math.min(w[0], w[2]);
  if ((p.def.role.wheel === 'tyre' || p.def.role.wheel === 'complete') && w[1] > 0.8 * Math.max(w[0], w[2]) && flat < w[1]) {
    const r = w[1] / 2,
      c = [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2];
    const across = w[0] < w[2];
    return [-9, -6, -4, -2, 0, 2, 4, 6, 9].flatMap(d => {
      const y = c[1] + r * Math.cos((d * Math.PI) / 180),
        s = r * Math.sin((d * Math.PI) / 180);
      return [-1, 1].map((e): V3 => (across ? [c[0] + (e * w[0]) / 2, y, c[2] + s] : [c[0] + s, y, c[2] + (e * w[2]) / 2]));
    });
  }
  const o = p.def.bd;
  const l: V3[] = [];
  for (const x of [o[0], o[3]]) for (const y of [o[1], o[4]]) for (const z of [o[2], o[5]]) l.push(xf(p.m, [x, y, z]));
  return l;
}
/** more than this is not leaning any more but falling over, degrees */
const LEAN = 8;
/**
 * How a model comes to rest on level ground: on its tyres, or on whatever reaches lowest. When its feet are not all at the same
 * height it leans until its weight lies between three of them. The plane it then stands on is y = a x + b z + d in the model frame.
 */
export function standing(ps: Placed[]): { on: Set<number>; lean: number; a: number; b: number } {
  const all = ps.map(feet);
  const floor = all.reduce((m, l) => l.reduce((k, q) => Math.max(k, q[1]), m), -Infinity);
  const touch = (a: number, b: number, d: number) => {
    const on = new Set<number>();
    ps.forEach((p, i) => {
      if (all[i].some(q => q[1] > a * q[0] + b * q[2] + d - 2)) on.add(p.id);
    });
    return on;
  };
  const flat = { on: touch(0, 0, floor), lean: 0, a: 0, b: 0 };
  let M = 0,
    cx = 0,
    cz = 0;
  for (const p of ps) {
    const q = xf(p.m, p.def.com);
    M += p.def.mass;
    cx += q[0] * p.def.mass;
    cz += q[2] * p.def.mass;
  }
  if (!M) return flat;
  cx /= M;
  cz /= M;
  // three feet that carry the weight between them, starting from three that are far away and far too high
  const F = 1e5;
  let t: V3[] = [
    [cx - F, -F, cz - F],
    [cx + F, -F, cz - F],
    [cx, -F, cz + F],
  ];
  const near = all.flat().filter(q => q[1] > floor - 400);
  const inside = (l: V3[]) => {
    const s = l.map((p, i) => {
      const q = l[(i + 1) % 3];
      return (q[0] - p[0]) * (cz - p[2]) - (q[2] - p[2]) * (cx - p[0]);
    });
    return s.every(v => v >= -1e-6) || s.every(v => v <= 1e-6);
  };
  for (let turn = 0; turn < 60; turn++) {
    const [p, q, r] = t;
    const u = [q[0] - p[0], q[2] - p[2], q[1] - p[1]],
      v = [r[0] - p[0], r[2] - p[2], r[1] - p[1]];
    const det = u[0] * v[1] - u[1] * v[0];
    if (Math.abs(det) < 1e-9) break;
    const a = (u[2] * v[1] - u[1] * v[2]) / det,
      b = (u[0] * v[2] - u[2] * v[0]) / det,
      d = p[1] - a * p[0] - b * p[2];
    let far = 0.05,
      hit: V3 | null = null;
    for (const w of near) {
      const h = w[1] - (a * w[0] + b * w[2] + d);
      if (h > far) {
        far = h;
        hit = w;
      }
    }
    if (!hit) {
      const lean = (Math.atan(Math.hypot(a, b)) * 180) / Math.PI;
      return lean < 0.05 || lean > LEAN ? flat : { on: touch(a, b, d), lean, a, b };
    }
    const next = [0, 1, 2].map(i => t.map((w, k) => (k === i ? hit! : w))).filter(inside);
    if (!next.length) break;
    t = next.length === 1 ? next[0] : next.sort((x, y) => area(y) - area(x))[0];
  }
  return flat;
}
const area = (l: V3[]) => Math.abs((l[1][0] - l[0][0]) * (l[2][2] - l[0][2]) - (l[1][2] - l[0][2]) * (l[2][0] - l[0][0]));
/** What a model stands on: its tyres, or everything that reaches the ground. */
export const supports = (ps: Placed[]): Set<number> => standing(ps).on;
/** Joint loads of a model standing still under its own weight. */
export function selfWeight(ps: Placed[], conns: Connection[]): { result: StructureResult; interfaces: Interface[] } {
  const s = new Structure(ps, conns, { ground: supports(ps) });
  const result = s.solve([], [0, 9.81, 0], { tol: 1e-3, maxIt: 2500 });
  return { result, interfaces: interfaces(result.joints) };
}
