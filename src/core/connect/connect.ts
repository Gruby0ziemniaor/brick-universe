/**
 * Finds real connections between placed parts by matching the connector profiles that come with
 * each part: a stud in a tube, a pin in a hole, an axle in a cross hole, a bar in a clip, a ball in
 * a socket. Nothing is assumed from mere proximity.
 */
import type { Connector } from '../parts/ldraw-geometry.ts';
import type { PartDef } from '../parts/library.ts';
import { chainSeats, innerSeats } from './pieces.ts';
import { cross, dot, norm, sub, unit, xd, xf, type Mat, type V3 } from '../math.ts';

export interface Placed {
  id: number;
  def: PartDef;
  m: Mat;
}
export type JointKind = 'stud' | 'pin' | 'axle' | 'axleFree' | 'motor' | 'bar' | 'clip' | 'finger' | 'ball' | 'cv' | 'other';
export interface Connection {
  /** a holds the male connector, b the female one */
  a: number;
  b: number;
  ca: number;
  cb: number;
  kind: JointKind;
  p: V3;
  axis: V3;
  len: number;
  /** what the connection leaves free */
  dof: 'fixed' | 'hinge' | 'ball';
  friction: boolean;
}
export interface WorldConnector {
  owner: number;
  ci: number;
  c: Connector;
  p: V3;
  a: V3;
  x: V3;
}

/** how far the ring at the end of a steering link may stand from its ball, LDU (0.7 mm) */
export const LINK_GIVE = 1.75;
const TOL = 0.6,
  ANG = Math.cos((1.2 * Math.PI) / 180);

export function worldConnectors(p: Placed): WorldConnector[] {
  return p.def.con.map((c, ci) => ({ owner: p.id, ci, c, p: xf(p.m, c.p), a: unit(xd(p.m, c.a)), x: unit(xd(p.m, c.x)) }));
}
const isStud = (c: Connector) => c.k === 'c' && c.g === 'M' && c.len <= 5 && c.caps !== 'none' && !!c.s && c.s[0][0] === 'R';
export { isStud };

/** Length along which profile m touches profile f when m is shifted by `off` along the shared axis. */
export function engagement(
  m: Connector,
  f: Connector,
  off: number,
  same: boolean,
): { len: number; shape: string; mid: number; blocked: boolean } {
  let len = 0,
    mid = 0,
    shape = '',
    blocked = false;
  let a0 = 0;
  for (const [sm, rm, lm] of m.s!) {
    const a1 = a0 + lm;
    let b0 = 0;
    for (const [sf, rf, lf] of f.s!) {
      const b1 = b0 + lf;
      const [f0, f1] = same ? [b0 + off, b1 + off] : [off - b1, off - b0];
      const lo = Math.max(a0, f0),
        hi = Math.min(a1, f1);
      if (hi - lo > 0.05) {
        if (sm !== 'L' && sf !== 'L') {
          if (rm > rf + 0.35 && !(sm === 'A' && sf === 'S')) {
            if (hi - lo > 0.6) blocked = true;
          } else if (Math.abs(rm - rf) <= 0.35) {
            const ok = sm === sf || (sm === 'A' && sf === 'R') || (sm === 'R' && sf === 'S');
            if (ok) {
              const l = hi - lo;
              mid = (mid * len + ((lo + hi) / 2) * l) / (len + l);
              len += l;
              shape = shape && shape !== sm + sf ? (sm + sf === 'AA' || shape === 'AA' ? 'AA' : shape) : sm + sf;
            } else if (sm === 'R' && sf === 'A') blocked = true;
          }
        }
      }
      b0 = b1;
    }
    a0 = a1;
  }
  return { len, shape, mid, blocked };
}

export function match(A: WorldConnector, B: WorldConnector, defA: PartDef, defB: PartDef): Connection | null {
  // A is male, B female
  const m = A.c,
    f = B.c;
  if ((m.grp || f.grp) && m.grp !== f.grp) return null;
  if (m.k === 's' && f.k === 's') {
    // the ring of a steering link gives a little: in files that are drawn by hand its length seldom fits to the last tenth
    if (Math.abs(m.r! - f.r!) > 0.8 || norm(sub(A.p, B.p)) > (defB.role.link ? LINK_GIVE : 0.8)) return null;
    // the ball of a drive shaft hands on rotation, and it may slide a little in its cup
    const cv = m.grp === 'cv';
    return {
      a: A.owner,
      b: B.owner,
      ca: A.ci,
      cb: B.ci,
      kind: cv ? 'cv' : 'ball',
      p: A.p,
      axis: A.a,
      len: m.r!,
      dof: 'ball',
      friction: !cv,
    };
  }
  const d = dot(A.a, B.a);
  if (Math.abs(d) < ANG) return null;
  const w = sub(B.p, A.p);
  const off = dot(w, A.a);
  const perp = Math.sqrt(Math.max(0, dot(w, w) - off * off));
  if (perp > TOL) return null;
  const same = d > 0;
  const mk = (kind: JointKind, dof: Connection['dof'], len: number, mid: number, friction: boolean): Connection => ({
    a: A.owner,
    b: B.owner,
    ca: A.ci,
    cb: B.ci,
    kind,
    dof,
    len,
    friction,
    axis: A.a,
    p: [A.p[0] + A.a[0] * mid, A.p[1] + A.a[1] * mid, A.p[2] + A.a[2] * mid],
  });
  if (m.k === 'c' && f.k === 'c') {
    if (defA.role.differential && defB.role.gear?.cone && m.s![0][1] <= 4.4 && f.s!.some(s => s[0] === 'A')) {
      // the small gears of a differential turn on round pins inside its housing
      const lo = Math.max(0, same ? off : off - f.len),
        hi = Math.min(m.len, same ? off + f.len : off);
      return hi - lo >= 5 ? mk('axleFree', 'hinge', hi - lo, (lo + hi) / 2, false) : null;
    }
    const e = engagement(m, f, off, same);
    if (e.blocked || e.len < 0.9) return null;
    if (e.shape === 'AA') {
      // a cross only enters a cross hole at quarter turns
      const c = Math.abs(dot(A.x, B.x)),
        s = norm(cross(A.x, B.x));
      if (Math.min(c, s) > 0.06) return null;
      if (e.len < 1.9) return null;
      return defB.role.motor
        ? mk('motor', 'hinge', e.len, e.mid, false)
        : defA.role.motor
          ? mk('motor', 'hinge', e.len, e.mid, false)
          : mk('axle', 'fixed', e.len, e.mid, true);
    }
    // the housing of an actuator is clamped in its bracket
    if (m.grp === 'linearActBody') return e.len >= 1.9 ? mk('other', 'fixed', e.len, e.mid, true) : null;
    if (e.shape === 'AR') return e.len >= 1.9 ? mk('axleFree', 'hinge', e.len, e.mid, false) : null;
    // a stud only holds when it is pressed home: the socket has to start at the base of the stud
    if (isStud(m)) return (same ? off : off - f.len) <= 0.8 ? mk('stud', 'fixed', e.len, e.mid, true) : null;
    const r = m.s!.find(s => s[0] === 'R' || s[0] === 'S')?.[1] ?? 6;
    if (e.shape === 'SS') return mk('other', 'fixed', e.len, e.mid, true);
    // a tyre sits tight on its rim
    if (r >= 12 && (/Tyre/.test(defA.name) || /Tyre/.test(defB.name))) return mk('other', 'fixed', e.len, e.mid, true);
    if (r <= 4.4) return mk('bar', 'hinge', e.len, e.mid, true);
    return e.len >= 1.9
      ? mk('pin', 'hinge', e.len, e.mid, defA.role.pin === 'friction' || (!defA.role.pin && !/Turntable|Wheel/.test(defA.name)))
      : null;
  }
  if (m.k === 'c' && f.k === 'p') {
    const L = f.len;
    const lo = same ? off : off - L,
      hi = same ? off + L : off;
    let a0 = 0,
      best = 0,
      mid = 0;
    for (const [s, r, l] of m.s!) {
      if (s === 'R' && Math.abs(r - f.r!) < 0.4) {
        const o = Math.min(a0 + l, hi) - Math.max(a0, lo);
        if (o > best) {
          best = o;
          mid = (Math.min(a0 + l, hi) + Math.max(a0, lo)) / 2;
        }
      }
      a0 += l;
    }
    return best >= Math.min(L, 4) * 0.6 ? mk('clip', 'hinge', best, mid, true) : null;
  }
  if (m.k === 'f' && f.k === 'f') {
    if (Math.abs(m.r! - f.r!) > 0.5) return null;
    const lo = Math.max(0, same ? off : off - f.len),
      hi = Math.min(m.len, same ? off + f.len : off);
    return hi - lo > Math.min(m.len, f.len) * 0.6 ? mk('finger', 'hinge', hi - lo, (lo + hi) / 2, true) : null;
  }
  return null;
}

const CELL = 20;
const key = (x: number, y: number, z: number) => ((x + 2048) * 4096 + (y + 2048)) * 4096 + (z + 2048);
/** sample points along a connector used for spatial hashing */
function samples(w: WorldConnector): V3[] {
  const n = Math.max(1, Math.ceil(w.c.len / 10));
  const out: V3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * w.c.len;
    out.push([w.p[0] + w.a[0] * t, w.p[1] + w.a[1] * t, w.p[2] + w.a[2] * t]);
  }
  return out;
}

export class ConnectorIndex {
  private female = new Map<number, WorldConnector[]>();
  private male = new Map<number, WorldConnector[]>();
  parts = new Map<number, Placed>();
  private own = new Map<number, WorldConnector[]>();
  add(p: Placed) {
    this.parts.set(p.id, p);
    const cs = worldConnectors(p);
    this.own.set(p.id, cs);
    for (const c of cs) {
      const g = c.c.g === 'F' ? this.female : this.male;
      for (const k of this.cells(c)) {
        let l = g.get(k);
        if (!l) g.set(k, (l = []));
        l.push(c);
      }
    }
  }
  remove(id: number) {
    for (const c of this.own.get(id) ?? []) {
      const g = c.c.g === 'F' ? this.female : this.male;
      for (const k of this.cells(c)) {
        const l = g.get(k);
        if (l) {
          const i = l.indexOf(c);
          if (i >= 0) l.splice(i, 1);
          if (!l.length) g.delete(k);
        }
      }
    }
    this.own.delete(id);
    this.parts.delete(id);
  }
  private cells(c: WorldConnector) {
    return new Set(samples(c).map(s => key(Math.floor(s[0] / CELL), Math.floor(s[1] / CELL), Math.floor(s[2] / CELL))));
  }
  near(p: V3, r: number, gender: 'M' | 'F'): WorldConnector[] {
    const g = gender === 'F' ? this.female : this.male;
    const out = new Set<WorldConnector>();
    const c = [0, 1, 2].map(a => [Math.floor((p[a] - r) / CELL), Math.floor((p[a] + r) / CELL)]);
    for (let x = c[0][0]; x <= c[0][1]; x++)
      for (let y = c[1][0]; y <= c[1][1]; y++)
        for (let z = c[2][0]; z <= c[2][1]; z++) for (const w of g.get(key(x, y, z)) ?? []) out.add(w);
    return [...out];
  }
  /** every connection made by part p with the indexed parts (p itself need not be indexed) */
  of(p: Placed): Connection[] {
    const out: Connection[] = [];
    for (const c of worldConnectors(p)) {
      const other = c.c.g === 'F' ? this.male : this.female;
      const tried = new Set<WorldConnector>();
      for (const s of samples(c)) {
        const cx = Math.floor(s[0] / CELL),
          cy = Math.floor(s[1] / CELL),
          cz = Math.floor(s[2] / CELL);
        const fx = s[0] / CELL - cx,
          fy = s[1] / CELL - cy,
          fz = s[2] / CELL - cz;
        const e = 0.3;
        for (let dx = fx < e ? -1 : 0; dx <= (fx > 1 - e ? 1 : 0); dx++)
          for (let dy = fy < e ? -1 : 0; dy <= (fy > 1 - e ? 1 : 0); dy++)
            for (let dz = fz < e ? -1 : 0; dz <= (fz > 1 - e ? 1 : 0); dz++)
              for (const w of other.get(key(cx + dx, cy + dy, cz + dz)) ?? []) {
                if (w.owner === p.id || tried.has(w)) continue;
                tried.add(w);
                const q = this.parts.get(w.owner)!;
                const r = c.c.g === 'M' ? match(c, w, p.def, q.def) : match(w, c, q.def, p.def);
                if (r) out.push(r);
              }
      }
    }
    return out;
  }
}

export function findConnections(parts: Placed[]): Connection[] {
  const ix = new ConnectorIndex();
  const out: Connection[] = [];
  for (const p of parts) {
    out.push(...ix.of(p));
    ix.add(p);
  }
  out.push(...tyreSeats(parts), ...innerSeats(parts), ...chainSeats(parts, out));
  return out;
}

/** Tyres carry no connector data: a tyre is seated when it shares a rim's axis and centre and encloses it. */
export function tyreSeats(parts: Placed[]): Connection[] {
  const tyres = parts.filter(p => p.def.role.wheel === 'tyre');
  if (!tyres.length) return [];
  const rims = parts.filter(p => p.def.role.wheel === 'rim');
  const out: Connection[] = [];
  const frame = (p: Placed) => {
    const b = p.def.bb;
    const s = [b[3] - b[0], b[4] - b[1], b[5] - b[2]];
    const d = [Math.abs(s[1] - s[2]), Math.abs(s[0] - s[2]), Math.abs(s[0] - s[1])];
    const ax = d.indexOf(Math.min(...d));
    const v: V3 = [0, 0, 0];
    v[ax] = 1;
    return { a: xd(p.m, v), c: xf(p.m, [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2]), r: Math.max(...s) / 2, w: s[ax] };
  };
  for (const t of tyres) {
    const T = frame(t);
    for (const r of rims) {
      const R = frame(r);
      if (Math.abs(dot(T.a, R.a)) < 0.999 || R.r > T.r + 1) continue;
      const w = sub(R.c, T.c);
      const ax = dot(w, T.a);
      if (Math.abs(ax) > Math.max(12, R.w / 2) || Math.sqrt(Math.max(0, dot(w, w) - ax * ax)) > 1.5) continue;
      for (const o of [-1, 1])
        out.push({
          a: r.id,
          b: t.id,
          ca: -1,
          cb: -1,
          kind: 'other',
          dof: 'fixed',
          friction: true,
          axis: T.a,
          len: 10,
          p: [T.c[0] + (T.a[0] * o * T.w) / 4, T.c[1] + (T.a[1] * o * T.w) / 4, T.c[2] + (T.a[2] * o * T.w) / 4],
        });
      break;
    }
  }
  return out;
}
