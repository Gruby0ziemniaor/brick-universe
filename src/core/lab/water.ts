/**
 * Water that flows over the floor of the laboratory. It solves the shallow-water equations with finite volumes (HLL fluxes): on
 * a grid around the test object, and along the length of the hall beyond it, from the wall where the water comes in to the
 * opposite one. Fronts, waves and the surge before an obstacle come out of the equations. Parts that stand in the water close a
 * share of the faces between the cells, so the water piles up before them and flows round them. Gullies in the floor help to bring the level to the one that is asked for.
 * It is an approximation: one speed over the whole depth, no spray, and a wave that breaks is a step in the level.
 */
export interface Flow {
  /** depth above the floor, cm */ h: number;
  vx: number;
  vz: number;
}
export interface Surface {
  t: number;
  h: Uint16Array;
  far: Uint16Array;
}
const G = 981;
/** drag of a smooth concrete floor */
const DRAG = 0.004;
const DRY = 0.02;
/** the gullies in the floor bring the level up or down to the one that is asked for, 1/s */
const GULLY = 0.4;
/** cells at the edge in which the water outside takes over */
const RIM = 8;
const pack = (d: Float32Array) => Uint16Array.from(d, v => Math.min(65535, Math.round(v * 100)));

// flow of water and of momentum through a face between two states, left there by hll()
let fh = 0,
  fq = 0;
function hll(hl: number, ul: number, hr: number, ur: number) {
  if (hl <= DRY && hr <= DRY) {
    fh = fq = 0;
    return;
  }
  const cl = Math.sqrt(G * hl),
    cr = Math.sqrt(G * hr);
  const sl = hl <= DRY ? ur - 2 * cr : Math.min(ul - cl, ur - cr),
    sr = hr <= DRY ? ul + 2 * cl : Math.max(ul + cl, ur + cr);
  const ql = hl * ul,
    qr = hr * ur,
    pl = ql * ul + 0.5 * G * hl * hl,
    pr = qr * ur + 0.5 * G * hr * hr;
  if (sl >= 0) {
    fh = ql;
    fq = pl;
  } else if (sr <= 0) {
    fh = qr;
    fq = pr;
  } else {
    const d = 1 / (sr - sl);
    fh = (sr * ql - sl * qr + sl * sr * (hr - hl)) * d;
    fq = (sr * pl - sl * pr + sl * sr * (qr - ql)) * d;
  }
}
/** momentum that a cell gives to a closed face; u is the speed towards the face */
const wall = (h: number, u: number) => (h <= DRY ? 0 : h * u * u + 0.5 * G * h * h + (Math.abs(u) + Math.sqrt(G * h)) * h * u);

export class Flood {
  readonly n: number;
  readonly cell: number;
  readonly half: number;
  depth: Float32Array;
  /** depth × speed */ private qx: Float32Array;
  private qz: Float32Array;
  /** share of the water column that is taken up by parts, 0–1 */ block: Float32Array;
  private dh: Float32Array;
  private dx: Float32Array;
  private dz: Float32Array;
  private sea: Channel;
  t = 0;
  /** @param half half the side of the square grid, cm */
  constructor(sea: Channel, half: number, n = 72) {
    this.sea = sea;
    this.half = half;
    this.n = n;
    this.cell = (half * 2) / n;
    const N = n * n;
    this.depth = new Float32Array(N);
    this.qx = new Float32Array(N);
    this.qz = new Float32Array(N);
    this.block = new Float32Array(N);
    this.dh = new Float32Array(N);
    this.dx = new Float32Array(N);
    this.dz = new Float32Array(N);
  }
  private x(i: number) {
    return (i + 0.5) * this.cell - this.half;
  }
  step(dt: number) {
    this.sea.step(dt);
    let left = dt;
    for (let k = 0; k < 24 && left > 1e-7; k++) {
      let fast = 40;
      const { depth: h, qx, qz } = this;
      for (let c = 0; c < h.length; c++)
        if (h[c] > DRY) {
          const v = Math.max(Math.abs(qx[c]), Math.abs(qz[c])) / h[c] + Math.sqrt(G * h[c]);
          if (v > fast) fast = v;
        }
      const s = Math.min(left, (0.42 * this.cell) / fast);
      this.sub(s);
      left -= s;
    }
    this.t += dt;
  }
  private sub(dt: number) {
    const { n, cell: l, depth: h, qx, qz, block, dh, dx, dz } = this;
    dh.fill(0);
    dx.fill(0);
    dz.fill(0);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const c = i * n + j;
        const a = h[c],
          ua = a > DRY ? qx[c] / a : 0,
          va = a > DRY ? qz[c] / a : 0;
        if (i < n - 1) {
          const e = c + n,
            b = h[e];
          if (a > DRY || b > DRY) {
            const ub = b > DRY ? qx[e] / b : 0;
            const open = 1 - Math.max(block[c], block[e]);
            hll(a, ua, b, ub);
            const m = fh * open,
              side = m > 0 ? m * va : b > DRY ? (m * qz[e]) / b : 0;
            dh[c] -= m;
            dh[e] += m;
            dz[c] -= side;
            dz[e] += side;
            if (open < 1) {
              dx[c] -= fq * open + (1 - open) * wall(a, ua);
              dx[e] += fq * open + (1 - open) * wall(b, -ub);
            } else {
              dx[c] -= fq;
              dx[e] += fq;
            }
          }
        }
        if (j < n - 1) {
          const e = c + 1,
            b = h[e];
          if (a > DRY || b > DRY) {
            const vb = b > DRY ? qz[e] / b : 0;
            const open = 1 - Math.max(block[c], block[e]);
            hll(a, va, b, vb);
            const m = fh * open,
              side = m > 0 ? m * ua : b > DRY ? (m * qx[e]) / b : 0;
            dh[c] -= m;
            dh[e] += m;
            dx[c] -= side;
            dx[e] += side;
            if (open < 1) {
              dz[c] -= fq * open + (1 - open) * wall(a, va);
              dz[e] += fq * open + (1 - open) * wall(b, -vb);
            } else {
              dz[c] -= fq;
              dz[e] += fq;
            }
          }
        }
      }
    const k = dt / l;
    // near the edge the water outside takes over little by little, so that waves leave the grid instead of coming back
    const hold = Math.min(1, dt * 16);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const c = i * n + j;
        const e = Math.min(i, j, n - 1 - i, n - 1 - j);
        if (e >= 1) {
          h[c] = Math.max(0, h[c] + dh[c] * k);
          if (h[c] > 0.5) h[c] += (this.sea.level - h[c]) * this.sea.gully * dt;
          if (h[c] > DRY) {
            qx[c] += dx[c] * k;
            qz[c] += dz[c] * k;
            const v = Math.hypot(qx[c], qz[c]) / h[c];
            const d = 1 / (1 + (dt * DRAG * v) / h[c]);
            const cap = v > 900 ? 900 / v : 1;
            qx[c] *= d * cap;
            qz[c] *= d * cap;
          } else qx[c] = qz[c] = 0;
        }
        if (e < RIM) {
          const s = this.sea.at(this.x(j));
          const w = e ? hold * (1 - e / RIM) ** 2 : 1;
          h[c] += (s.h - h[c]) * w;
          qx[c] -= qx[c] * w;
          qz[c] += (s.vz * s.h - qz[c]) * w;
        }
      }
  }
  at(x: number, z: number): Flow {
    const u = (x + this.half) / this.cell - 0.5,
      v = (z + this.half) / this.cell - 0.5;
    const n = this.n;
    if (u < 0 || v < 0 || u >= n - 1 || v >= n - 1) return this.sea.at(z);
    const i = Math.floor(u),
      j = Math.floor(v),
      a = u - i,
      b = v - j,
      c = i * n + j;
    const mix = (q: Float32Array) => (q[c] * (1 - b) + q[c + 1] * b) * (1 - a) + (q[c + n] * (1 - b) + q[c + n + 1] * b) * a;
    const h = mix(this.depth);
    return h > DRY ? { h, vx: mix(this.qx) / h, vz: mix(this.qz) / h } : { h: 0, vx: 0, vz: 0 };
  }
  /** share of the water column at this place that is taken up by parts */
  taken(x: number, z: number) {
    const i = Math.floor((x + this.half) / this.cell),
      j = Math.floor((z + this.half) / this.cell);
    return i < 0 || j < 0 || i >= this.n || j >= this.n ? 0 : this.block[i * this.n + j];
  }
  /** water in the grid, litres */
  volume() {
    let s = 0;
    for (const v of this.depth) s += v;
    return (s * this.cell * this.cell) / 1000;
  }
  /** the picture of the surface for a replay: tenths of a millimetre */
  snapshot(): Surface {
    return { t: this.t, h: pack(this.depth), far: pack(this.sea.depth) };
  }
  restore(s: Surface) {
    this.t = s.t;
    for (let i = 0; i < s.h.length; i++) this.depth[i] = s.h[i] / 100;
    for (let i = 0; i < s.far.length; i++) this.sea.depth[i] = s.far[i] / 100;
  }
}

export type FloodKind = 0 | 1 | 2 | 3 | 4;
export interface Inflow {
  depth: number;
  current: number;
  waves: number;
  time: number;
  /** the wall where the water comes in, cm */ from: number;
  /** the opposite wall */ to: number;
  /** how fast the gullies in the floor work, 1/s */ gully?: number;
}
const limit = (a: number, b: number) => (a * b <= 0 ? 0 : Math.abs(a) < Math.abs(b) ? a : b);
/** The water along the length of the hall. It comes in along the back wall and runs over the whole floor. */
export class Channel {
  readonly cell = 4;
  readonly from: number;
  readonly n: number;
  depth: Float32Array;
  t = 0;
  /** the level that is asked for now, cm */ level = 0;
  readonly gully: number;
  private q: Float32Array;
  private kind: FloodKind;
  private o: Inflow;
  constructor(kind: FloodKind, o: Inflow) {
    this.kind = kind;
    this.o = o;
    this.from = o.from;
    this.gully = o.gully ?? GULLY;
    this.n = Math.max(20, Math.round((o.to - o.from) / this.cell));
    this.depth = new Float32Array(this.n);
    this.q = new Float32Array(this.n);
  }
  /** level and stream that stand behind the wall where the water comes in */
  private inlet(t: number) {
    const { depth, current, waves, time: T } = this.o;
    const ease = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
    const rise = [T * 0.5, 0.4, T * 0.35, Math.min(3, T * 0.25), Math.min(3, T * 0.25)][this.kind];
    // the first sheet of water is a few centimetres deep, otherwise it would creep
    const mean = Math.max(Math.min(depth, 3) * ease(t / 0.4), depth * ease(t / rise));
    const period = 0.7 + waves * 0.08;
    const wave = waves * ease((t - 1.5) / 3) * 0.5 * Math.sin((2 * Math.PI * t) / period);
    // while the hall fills, more water stands behind the wall than in the hall; the difference goes as the level comes up
    let have = 0,
      least = Infinity;
    for (const v of this.depth) {
      have += v;
      if (v < least) least = v;
    }
    const full = have / this.n / Math.max(0.5, mean);
    const lack = Math.max(0, Math.min(1, 1 - full));
    return {
      mean,
      drain: ease((least / Math.max(0.5, mean) - 0.55) / 0.3),
      h: Math.max(0.3, mean * (1 + (this.kind ? 0.9 : 0.3) * lack) + wave),
      v: current * ease(t / 1.5),
    };
  }
  step(dt: number) {
    let left = dt;
    for (let k = 0; k < 40 && left > 1e-7; k++) {
      let fast = 60;
      const { depth: h, q } = this;
      for (let j = 0; j < this.n; j++) if (h[j] > DRY) fast = Math.max(fast, Math.abs(q[j]) / h[j] + Math.sqrt(G * h[j]));
      const s = Math.min(left, (0.4 * this.cell) / fast);
      this.t += s;
      this.sub(s);
      left -= s;
    }
  }
  private a = { h: new Float32Array(0), q: new Float32Array(0) };
  private b = { h: new Float32Array(0), q: new Float32Array(0) };
  /** two stages, second order in space, so that waves keep their height on the way through the hall */
  private sub(dt: number) {
    const { n, depth: h, q } = this;
    if (this.a.h.length !== n) for (const s of [this.a, this.b]) ((s.h = new Float32Array(n)), (s.q = new Float32Array(n)));
    const g = this.inlet(this.t);
    this.level = g.mean;
    this.rate(h, q, this.a.h, this.a.q, g);
    const { h: h1, q: q1 } = this.b;
    for (let j = 0; j < n; j++) {
      h1[j] = Math.max(0, h[j] + dt * this.a.h[j]);
      q1[j] = h1[j] > DRY ? q[j] + dt * this.a.q[j] : 0;
    }
    this.rate(h1, q1, this.a.h, this.a.q, g);
    for (let j = 0; j < n; j++) {
      h[j] = Math.max(0, (h[j] + h1[j] + dt * this.a.h[j]) / 2);
      q[j] = h[j] > DRY ? (q[j] + q1[j] + dt * this.a.q[j]) / 2 : 0;
      if (h[j] > 0.5) h[j] += (g.mean - h[j]) * this.gully * dt;
      if (h[j] > DRY) q[j] /= 1 + (dt * DRAG * Math.abs(q[j])) / (h[j] * h[j]);
    }
  }
  private rate(h: Float32Array, q: Float32Array, dh: Float32Array, dq: Float32Array, g: ReturnType<Channel['inlet']>) {
    const { n, cell: l } = this;
    const u = (j: number) => (h[j] > DRY ? q[j] / h[j] : 0);
    dh.fill(0);
    dq.fill(0);
    // At the ends the water outside sends its own wave in and lets the wave from inside pass.
    const c0 = Math.sqrt(G * g.h),
      c1 = Math.sqrt(G * h[0]);
    const inn = g.v + 2 * c0,
      back = Math.min(inn, u(0) - 2 * c1);
    const cb = (inn - back) / 4;
    hll((cb * cb) / G, (inn + back) / 2, h[0], u(0));
    dh[0] += fh / l;
    dq[0] += fq / l;
    for (let j = 0; j < n - 1; j++) {
      const a = h[j],
        b = h[j + 1];
      if (a <= DRY && b <= DRY) continue;
      let ha = a,
        hb = b,
        ua = u(j),
        ub = u(j + 1);
      if (j > 0 && j < n - 2 && h[j - 1] > 0.5 && a > 0.5 && b > 0.5 && h[j + 2] > 0.5) {
        ha += limit(a - h[j - 1], b - a) / 2;
        hb -= limit(b - a, h[j + 2] - b) / 2;
        const u0 = ua,
          u1 = ub;
        ua += limit(u0 - u(j - 1), u1 - u0) / 2;
        ub -= limit(u1 - u0, u(j + 2) - u1) / 2;
      }
      hll(ha, ua, hb, ub);
      dh[j] -= fh / l;
      dq[j] -= fq / l;
      dh[j + 1] += fh / l;
      dq[j + 1] += fq / l;
    }
    // The drain at the other end keeps the level and the stream; until the water stands that high, it is a wall.
    const e = n - 1;
    if (h[e] > DRY) {
      const up = u(e) + 2 * Math.sqrt(G * h[e]),
        down = g.v - 2 * Math.sqrt(G * g.mean);
      const ue = (up + down) / 2,
        ce = (up - down) / 4;
      const out = wall(h[e], u(e));
      if (ue > 0) hll(h[e], u(e), (ce * ce) / G, ue);
      else fh = 0;
      // it opens when the water stands everywhere, and lets out no more than the stream that is asked for and what stands too high
      const most = g.drain * g.v * h[e] + Math.max(0, h[e] - g.mean) * (120 + 130 * g.drain);
      if (fh > most || ue <= 0) {
        const share = fh > 0 ? most / fh : 0;
        fh *= share;
        fq = fq * share + out * (1 - share);
      }
      dh[e] -= fh / l;
      dq[e] -= fq / l;
    }
  }
  at(z: number): Flow {
    const v = Math.max(0, Math.min(this.n - 1.001, (z - this.from) / this.cell - 0.5));
    const j = Math.floor(v),
      b = v - j;
    const h = this.depth[j] * (1 - b) + this.depth[j + 1] * b;
    return h > DRY ? { h, vx: 0, vz: (this.q[j] * (1 - b) + this.q[j + 1] * b) / h } : { h: 0, vx: 0, vz: 0 };
  }
}
