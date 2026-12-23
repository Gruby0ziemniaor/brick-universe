/**
 * LDraw file flattener. Resolves a part file and everything it references into plain
 * triangles, edge lines and connection points. Used by the database compiler and, at
 * runtime, to add user-supplied .dat parts to the library.
 *
 * Units are LDU (1 LDU = 0.4 mm). LDraw's Y axis points down.
 */
export interface Connector {
  /** c = cylinder (stud, pin, axle, hole), p = clip, f = hinge fingers, s = ball, g = generic */
  k: 'c' | 'p' | 'f' | 's' | 'g';
  g: 'M' | 'F';
  /** start point, axis direction the profile extends along, and a perpendicular reference */
  p: [number, number, number];
  a: [number, number, number];
  x: [number, number, number];
  /** profile sections: shape (R round, A axle cross, S square, L flexible lip), radius, length */
  s?: [string, number, number][];
  r?: number;
  len: number;
  caps?: string;
  slide?: 1;
  id?: string;
  grp?: string;
  seq?: number[];
}
export interface FlatGeometry {
  tri: number[];
  col: number[];
  stud: number[];
  edge: number[];
  ecol: number[];
  con: Connector[];
  certified: boolean;
}
export type FileSource = (name: string) => string | undefined;

type M12 = number[]; // x y z a b c d e f g h i
const num = (s: string) => Number(s);

function apply(m: M12, x: number, y: number, z: number): [number, number, number] {
  return [m[3] * x + m[4] * y + m[5] * z + m[0], m[6] * x + m[7] * y + m[8] * z + m[1], m[9] * x + m[10] * y + m[11] * z + m[2]];
}
function det(m: M12) {
  return m[3] * (m[7] * m[11] - m[8] * m[10]) - m[4] * (m[6] * m[11] - m[8] * m[9]) + m[5] * (m[6] * m[10] - m[7] * m[9]);
}
function rot(m: M12, v: number[]): [number, number, number] {
  return [m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2], m[9] * v[0] + m[10] * v[1] + m[11] * v[2]];
}
const len3 = (v: number[]) => Math.hypot(v[0], v[1], v[2]);
const scale3 = (v: number[], s: number): [number, number, number] => [v[0] * s, v[1] * s, v[2] * s];

/** A snap before being reduced to a Connector: keeps its scaling rules while it is inherited upward. */
interface Snap extends Connector {
  scale: string;
}

function parseAttrs(line: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of line.matchAll(/\[\s*([A-Za-z]+)\s*=\s*([^\]]*)\]/g)) out[m[1].toLowerCase()] = m[2].trim();
  return out;
}

export class LDrawFlattener {
  private cache = new Map<string, FlatGeometry & { snaps: Snap[] }>();
  private shadowCache = new Map<string, { clear: (string | true)[]; snaps: Snap[] }>();
  private source: FileSource;
  private shadow: FileSource;
  constructor(source: FileSource, shadow: FileSource = () => undefined) {
    this.source = source;
    this.shadow = shadow;
  }

  static norm(n: string) {
    return n.trim().toLowerCase().replace(/\\/g, '/');
  }

  /** Connection points declared for one file, ignoring anything it inherits. */
  private shadowOf(name: string, depth = 0): { clear: (string | true)[]; snaps: Snap[] } {
    const hit = this.shadowCache.get(name);
    if (hit) return hit;
    const res = { clear: [] as (string | true)[], snaps: [] as Snap[] };
    const text = depth < 8 ? this.shadow(name) : undefined;
    if (text)
      for (const raw of text.split('\n')) {
        const m = /^0\s+!LDCAD\s+(SNAP_\w+)(.*)$/.exec(raw.trim());
        if (!m) continue;
        const at = parseAttrs(m[2]);
        if (m[1] === 'SNAP_CLEAR') {
          res.clear.push(at.id ? at.id.toLowerCase() : true);
          if (!at.id) res.snaps.length = 0;
          continue;
        }
        const pos = (at.pos ?? '0 0 0').split(/\s+/).map(num);
        const ori = (at.ori ?? '1 0 0 0 1 0 0 0 1').split(/\s+/).map(num);
        const base: M12 = [...pos, ...ori];
        let local: Snap[] = [];
        const center = at.center === 'true';
        const mk = (o: Partial<Snap>): Snap => ({
          k: 'c',
          g: at.gender === 'F' ? 'F' : 'M',
          p: [0, 0, 0],
          a: [0, -1, 0],
          x: [1, 0, 0],
          len: 0,
          scale: (at.scale ?? 'none').toLowerCase(),
          ...(at.id ? { id: at.id } : {}),
          ...(at.group ? { grp: at.group } : {}),
          ...(at.slide === 'true' ? { slide: 1 as const } : {}),
          ...o,
        });
        if (m[1] === 'SNAP_CYL') {
          const t = (at.secs ?? '').split(/\s+/);
          const s: [string, number, number][] = [];
          for (let i = 0; i + 2 < t.length; i += 3) s.push([/L/.test(t[i]) ? 'L' : t[i], num(t[i + 1]), num(t[i + 2])]);
          const L = s.reduce((q, e) => q + e[2], 0);
          local.push(mk({ k: 'c', s, len: L, caps: at.caps ?? 'one', p: [0, center ? L / 2 : 0, 0] }));
        } else if (m[1] === 'SNAP_CLP') {
          const L = num(at.length ?? '8');
          local.push(mk({ k: 'p', g: 'F', r: num(at.radius ?? '4'), len: L, p: [0, center ? L / 2 : 0, 0] }));
        } else if (m[1] === 'SNAP_FGR') {
          const seq = (at.seq ?? '').split(/\s+/).map(num);
          const L = seq.reduce((q, e) => q + e, 0);
          local.push(
            mk({ k: 'f', g: at.genderofs === 'F' ? 'F' : 'M', r: num(at.radius ?? '4'), seq, len: L, p: [0, center ? L / 2 : 0, 0] }),
          );
        } else if (m[1] === 'SNAP_SPH') {
          local.push(mk({ k: 's', r: num(at.radius ?? '8'), len: 0 }));
        } else if (m[1] === 'SNAP_GEN') {
          const ball = /^sph\s+(\S+)/.exec(at.bounding ?? '');
          local.push(ball ? mk({ k: 's', r: num(ball[1]), len: 0 }) : mk({ k: 'g', len: 0 }));
        } else if (m[1] === 'SNAP_INCL' && at.ref) {
          local = this.shadowOf(LDrawFlattener.norm(at.ref), depth + 1).snaps;
        }
        if (at.grid) {
          const toks = at.grid.split(/\s+/);
          const cnt: [number, boolean][] = [];
          let i = 0;
          const nums = toks.filter(t => t !== 'C').length;
          const axes = nums >= 6 ? 3 : 2;
          for (let a = 0; a < axes; a++) {
            let c = false;
            if (toks[i] === 'C') {
              c = true;
              i++;
            }
            cnt.push([num(toks[i++]), c]);
          }
          const step = toks.slice(i).map(num);
          const full = axes === 3 ? cnt : [cnt[0], [1, false] as [number, boolean], cnt[1]];
          const st = axes === 3 ? step : [step[0], 0, step[1]];
          const out: Snap[] = [];
          for (let a = 0; a < full[0][0]; a++)
            for (let b = 0; b < full[1][0]; b++)
              for (let c = 0; c < full[2][0]; c++) {
                const o = [a, b, c].map((v, q) => (v - (full[q][1] ? (full[q][0] - 1) / 2 : 0)) * st[q]);
                for (const s of local) out.push({ ...s, p: [s.p[0] + o[0], s.p[1] + o[1], s.p[2] + o[2]] });
              }
          local = out;
        }
        for (const s of local) {
          const t = transformSnap(s, base);
          if (t) res.snaps.push(t);
        }
      }
    this.shadowCache.set(name, res);
    return res;
  }

  flatten(rawName: string, depth = 0): FlatGeometry & { snaps: Snap[] } {
    const name = LDrawFlattener.norm(rawName);
    const hit = this.cache.get(name);
    if (hit) return hit;
    const out: FlatGeometry & { snaps: Snap[] } = { tri: [], col: [], stud: [], edge: [], ecol: [], con: [], certified: true, snaps: [] };
    const text = depth < 24 ? this.source(name) : undefined;
    if (text === undefined) {
      out.certified = false;
      return out;
    }
    const isStud = /(^|\/)stud/.test(name) ? 1 : 0;
    let cw = false,
      certified = false,
      invert = false;
    const tri = (c: number, a: number[], b: number[], d: number[]) => {
      if (cw) out.tri.push(a[0], a[1], a[2], d[0], d[1], d[2], b[0], b[1], b[2]);
      else out.tri.push(a[0], a[1], a[2], b[0], b[1], b[2], d[0], d[1], d[2]);
      out.col.push(c);
      out.stud.push(isStud);
    };
    for (const raw of text.split('\n')) {
      const line = raw.trim();
      if (!line) continue;
      const t = line.split(/\s+/);
      if (t[0] === '0') {
        if (t[1] === 'BFC') {
          if (t.includes('NOCERTIFY')) certified = false;
          else if (t.includes('CERTIFY')) certified = true;
          if (t.includes('CW')) cw = true;
          else if (t.includes('CCW')) cw = false;
          if (t.includes('INVERTNEXT')) invert = true;
        }
        continue;
      }
      if (t[0] === '1' && t.length >= 15) {
        const c = colour(t[1]);
        const m = t.slice(2, 14).map(num);
        const sub = this.flatten(t.slice(14).join(' '), depth + 1);
        if (!sub.certified && sub.tri.length) out.certified = false;
        const flip = det(m) < 0 !== invert;
        invert = false;
        for (let i = 0; i < sub.col.length; i++) {
          const o = i * 9;
          const a = apply(m, sub.tri[o], sub.tri[o + 1], sub.tri[o + 2]);
          const b = apply(m, sub.tri[o + 3], sub.tri[o + 4], sub.tri[o + 5]);
          const d = apply(m, sub.tri[o + 6], sub.tri[o + 7], sub.tri[o + 8]);
          if (flip) out.tri.push(...a, ...d, ...b);
          else out.tri.push(...a, ...b, ...d);
          out.col.push(sub.col[i] === 16 ? c : sub.col[i]);
          out.stud.push(sub.stud[i] | isStud);
        }
        for (let i = 0; i < sub.ecol.length; i++) {
          const o = i * 6;
          out.edge.push(
            ...apply(m, sub.edge[o], sub.edge[o + 1], sub.edge[o + 2]),
            ...apply(m, sub.edge[o + 3], sub.edge[o + 4], sub.edge[o + 5]),
          );
          out.ecol.push(sub.ecol[i]);
        }
        for (const s of sub.snaps) {
          const q = transformSnap(s, m);
          if (q) out.snaps.push(q);
        }
        continue;
      }
      if (t[0] === '2' && t.length >= 8) {
        out.edge.push(...t.slice(2, 8).map(num));
        out.ecol.push(colour(t[1]));
      } else if (t[0] === '3' && t.length >= 11) {
        const v = t.slice(2, 11).map(num);
        tri(colour(t[1]), v.slice(0, 3), v.slice(3, 6), v.slice(6, 9));
      } else if (t[0] === '4' && t.length >= 14) {
        const v = t.slice(2, 14).map(num);
        const c = colour(t[1]);
        tri(c, v.slice(0, 3), v.slice(3, 6), v.slice(6, 9));
        tri(c, v.slice(0, 3), v.slice(6, 9), v.slice(9, 12));
      }
      invert = false;
    }
    if (!certified && out.col.length) out.certified = false;
    const sh = this.shadowOf(name);
    for (const c of sh.clear) out.snaps = c === true ? [] : out.snaps.filter(s => s.id?.toLowerCase() !== c);
    out.snaps.push(...sh.snaps);
    if (depth > 0) this.cache.set(name, out);
    return out;
  }

  /** Flatten a whole part and return deduplicated, cleaned connection points. */
  part(name: string): FlatGeometry {
    const f = this.flatten(name);
    const seen = new Set<string>();
    const con: Connector[] = [];
    const r = (v: number) => Math.round(v * 100) / 100 + 0;
    for (const s of f.snaps) {
      if (s.k === 'g') continue;
      const { scale: _drop, ...c } = s;
      const q: Connector = {
        ...c,
        p: s.p.map(r) as Connector['p'],
        a: s.a.map(v => Math.round(v * 1e4) / 1e4 + 0) as Connector['a'],
        x: s.x.map(v => Math.round(v * 1e4) / 1e4 + 0) as Connector['x'],
        len: r(s.len),
      };
      const key = JSON.stringify([q.k, q.g, q.p, q.a, q.s, q.r]);
      if (!seen.has(key)) {
        seen.add(key);
        con.push(q);
      }
    }
    return { ...f, con };
  }
}

function colour(t: string) {
  return t.startsWith('0x') ? parseInt(t, 16) : Number(t);
}

function transformSnap(s: Snap, m: M12): Snap | null {
  const a = rot(m, s.a),
    x = rot(m, s.x);
  const la = len3(a),
    lx = len3(x);
  if (la < 1e-6 || lx < 1e-6) return null;
  const ys = Math.abs(la - 1) > 0.01,
    rs = Math.abs(lx - 1) > 0.01;
  const okY = s.scale === 'yonly' || s.scale === 'yandr',
    okR = s.scale === 'ronly' || s.scale === 'yandr';
  if ((ys && !okY) || (rs && !okR)) return null;
  return {
    ...s,
    p: apply(m, s.p[0], s.p[1], s.p[2]),
    a: scale3(a, 1 / la),
    x: scale3(x, 1 / lx),
    len: s.len * la,
    ...(s.s ? { s: s.s.map(e => [e[0], e[1] * (rs ? lx : 1), e[2] * la] as [string, number, number]) } : {}),
    ...(s.r ? { r: s.r * (rs ? lx : 1) } : {}),
  };
}
