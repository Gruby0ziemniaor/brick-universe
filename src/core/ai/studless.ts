/**
 * Studless building: everything is placed in modules (one module is the distance between two holes, 20 LDU), Y down, forward -z.
 * Parts are only put where they belong; the pins that hold them together are found afterwards from the holes that really line up,
 * so no pin is ever placed where the parts have no holes, and no joint is left with a single pin when there is room for two.
 */
import type { PartDef } from '../parts/library.ts';
import { add, cross, dot, mulS, norm, sub, unit, xd, xf, type Mat, type V3 } from '../math.ts';
import { AX, basis, Kit, X, Y, Z, type Item } from './kit.ts';

export const MOD = 20;
export type Dir = 'x' | 'y' | 'z' | '-x' | '-y' | '-z';
const D: Record<Dir, V3> = { x: X, y: Y, z: Z, '-x': [-1, 0, 0], '-y': [0, -1, 0], '-z': [0, 0, -1] };
export const dirOf = (d: Dir): V3 => D[d];
const neg = (v: V3): V3 => [-v[0] + 0, -v[1] + 0, -v[2] + 0];
/** rotation that takes the local x and y axes of a part to these directions */
export const facing = (x: V3, y: V3) => basis(x, y, cross(x, y));

export const BEAMS: Record<number, string> = {
  1: '18654',
  2: '43857',
  3: '32523',
  5: '32316',
  7: '32524',
  9: '40490',
  11: '32525',
  13: '41239',
  15: '32278',
};
export const FRAME = { '5x7': '64179', '5x11': '64178', '7x11': '39794', '11x15': '39790' };
export const STUDLESS_PARTS = [
  ...Object.values(BEAMS),
  ...Object.values(FRAME),
  ...Object.values(AX),
  '2780',
  '6558',
  '15100',
  '32526',
  '32140',
  '60484',
  '14720',
  '3713',
  '32123b',
  '57518',
  '57519',
  '6589',
  '32270',
  '32269',
  '94925',
  '3648b',
  '10928',
  '18938',
  '18939',
  '58120',
  '99499',
  '58121',
  '99498',
  '58119',
  '92693c01-f1',
  '92693c01-f2',
  '61927-f1',
  '61927-f2',
  '61904',
  '61903',
];

interface Seg {
  item: number;
  t0: number;
  t1: number;
  free: boolean;
}
interface Line {
  a: V3;
  o: V3;
  segs: Seg[];
}
export class Tech extends Kit {
  /** which rigid body each part belongs to */
  tags: string[] = [];
  /** what is worth knowing about the design */ notes: string[] = [];
  private tag = 'frame';
  body(name: string, f: () => void) {
    const t = this.tag;
    this.tag = name;
    f();
    this.tag = t;
    return this;
  }
  override put(part: string, color: number, x: number, y: number, z: number, r?: number[]) {
    this.tags.push(this.tag);
    return super.put(part, color, x, y, z, r);
  }
  /** a part at a place in modules, with its local x and y axes turned to these directions */
  part(id: string, c: number, p: V3, x: Dir = 'x', y: Dir = 'y') {
    return this.put(id, c, p[0] * MOD, p[1] * MOD, p[2] * MOD, facing(D[x], D[y]));
  }
  /** beam from one hole to another, both included; its holes point along `hole` */
  bar(a: V3, b: V3, hole: Dir, c = 0) {
    const w = sub(b, a),
      n = Math.round(norm(w)) + 1;
    if (!BEAMS[n]) throw new Error(`No beam has ${n} holes`);
    const along = n === 1 ? (hole === 'x' || hole === '-x' ? Z : X) : unit(w);
    const m = mulS(add(a, b), 0.5 * MOD);
    return this.put(BEAMS[n], c, m[0], m[1], m[2], facing(cross(D[hole], along), D[hole]));
  }
  /** axle that fills the modules from a to b, both included */
  rod(a: V3, b: V3, c?: number) {
    const w = sub(b, a),
      n = Math.round(norm(w)) + 1;
    if (!AX[n]) throw new Error(`No axle is ${n} long`);
    const u = unit(w),
      m = mulS(add(a, b), 0.5 * MOD);
    const y = Math.abs(u[1]) > 0.9 ? Z : Y;
    return this.put(AX[n], c ?? (n % 2 ? 7 : 0), m[0], m[1], m[2], facing(u, y));
  }
  /** bent beam 5 x 3: the corner, the way of its long arm and the way of its short one */
  ell(corner: V3, long: Dir, short: Dir, c = 0) {
    const z = neg(D[long]),
      x = D[short];
    const m = mulS(add(corner, mulS(D[long], 4)), MOD);
    return this.put('32526', c, ...m, basis(x, cross(z, x), z));
  }
  /** T-shaped beam: the middle of its bar, the way of the stem, the way of the bar */
  tee(mid: V3, stem: Dir, bar: Dir, c = 0) {
    const z = neg(D[stem]),
      x = D[bar];
    return this.put('60484', c, ...mulS(add(mid, mulS(D[stem], 2)), MOD), basis(x, cross(z, x), z));
  }
  /** H-shaped beam 5 x 3: three holes to the side in the middle, three through each end */
  aitch(mid: V3, along: Dir, ends: Dir, c = 0) {
    return this.put('14720', c, ...mulS(mid, MOD), basis(cross(D[ends], D[along]), D[ends], D[along]));
  }
  frameOf(size: keyof typeof FRAME, mid: V3, long: Dir, normal: Dir, c = 0) {
    return this.put(FRAME[size], c, ...mulS(mid, MOD), basis(cross(D[normal], D[long]), D[normal], D[long]));
  }
  /** motor whose front is the module p; its body goes on along dir; `up` is where its flat side faces */
  engine(kind: 'M' | 'L' | 'XL' | 'servo', p: V3, dir: Dir, up: Dir, ctl?: Parameters<Kit['motor']>[4]) {
    const o = mulS(sub(p, mulS(D[dir], 0.5)), MOD);
    const z = D[dir],
      y = neg(D[up]);
    const i = this.put({ L: '99499', M: '58120', XL: '58121', servo: '99498' }[kind], 71, ...o, basis(cross(y, z), y, z));
    if (ctl) this.controls.push({ ...ctl, index: i });
    return i;
  }

  /** local frame at p, turned about the x axis until its forward direction (-z) points this many degrees above the horizon */
  tilt(p: V3, deg: number, f: () => void) {
    const a = (deg * Math.PI) / 180,
      c = Math.cos(a),
      s = Math.sin(a);
    return this.within([...mulS(p, MOD), ...basis(X, [0, c, -s], [0, s, c])], f);
  }
  /** linear actuator between two pivots in a plane across x; it has to be drawn all the way in or all the way out */
  ram(kind: 'small' | 'large', a: V3, b: V3) {
    const [id, short, stroke] = kind === 'small' ? ['92693c01', 6, 3] : ['61927', 9.5, 5];
    const w = sub(b, a),
      L = norm(w);
    const out = Math.abs(L - short - stroke) < 0.02;
    if (!out && Math.abs(L - short) > 0.02) throw new Error(`An actuator of ${short} modules does not span ${L.toFixed(2)}`);
    const z = unit(w);
    return this.put(`${id}-f${out ? 2 : 1}`, 72, ...mulS(a, MOD), basis(X, cross(z, X), z));
  }
  /** beam at any angle in the plane across x: one of its holes lies at `a`, the fifth one after it at `b`, five modules away */
  slant(a: V3, b: V3, c = 0) {
    const w = sub(b, a);
    if (Math.abs(norm(w) - 5) > 1e-6) throw new Error('Only legs of 3 and 4 modules bring both ends of a slanting beam to a hole');
    const z = unit(w);
    return this.put(BEAMS[7], c, ...mulS(add(a, mulS(w, 0.6)), MOD), basis(cross(X, z), X, z));
  }
  /** runs f, then gives the parts of these kinds that it placed to the body `name`; the others keep their own pins */
  adopt(name: string, ids: string[], f: () => void) {
    const n = this.items.length;
    this.body('~loose', f);
    for (let i = n; i < this.items.length; i++) if (ids.includes(this.items[i].part)) this.tags[i] = name;
    return this;
  }
  /** bush on an axle through p */
  collar(p: V3, axis: Dir, half = false) {
    return this.bush(mulS(p, MOD), D[axis], half);
  }

  /** finds the holes that line up in every body and joins them with pins */
  fasten(get: (id: string) => PartDef | undefined) {
    const defs = this.items.map(q => get(q.part));
    const bodies = new Set(this.tags);
    for (const b of bodies) {
      // assemblies that bring their own pins are left alone
      if (b.startsWith('~')) continue;
      const lines = this.lines(defs, b);
      this.pinUp(lines, b);
    }
    return this;
  }
  private lines(defs: (PartDef | undefined)[], body: string): Line[] {
    const lines: Line[] = [];
    const key = new Map<string, Line[]>();
    const find = (p: V3, a: V3, make: boolean) => {
      const o = sub(p, mulS(a, dot(p, a)));
      const cell = o.map(v => Math.round(v / 10));
      for (let i = 0; i < 27; i++) {
        const k = [cell[0] + (i % 3) - 1, cell[1] + (((i / 3) | 0) % 3) - 1, cell[2] + ((i / 9) | 0) - 1].join();
        for (const l of key.get(k) ?? []) if (Math.abs(dot(l.a, a)) > 0.9999 && norm(sub(l.o, o)) < 0.6) return l;
      }
      if (!make) return undefined;
      const l: Line = { a, o, segs: [] };
      lines.push(l);
      const k = cell.join();
      (key.get(k) ?? key.set(k, []).get(k)!).push(l);
      return l;
    };
    const wide = (d: PartDef) => !/Wheel|Tyre|Tread/.test(d.name) && (!d.role.gear || d.role.gear.kind === 'turntable');
    this.items.forEach((q, i) => {
      const d = defs[i];
      if (!d || this.tags[i] !== body || !wide(d)) return;
      for (const c of d.con) {
        if (c.k !== 'c' || c.g !== 'F' || !c.s) continue;
        let t = 0;
        const holes: [number, number][] = [];
        for (const [s, r, l] of c.s) {
          if (s === 'R' && Math.abs(r - 6) < 0.4) holes.push([t, t + l]);
          t += l;
        }
        if (!holes.length || c.len < 15) continue;
        const a = unit(xd(q.m, c.a)),
          p = xf(q.m, c.p);
        const l = find(p, a, true)!;
        const s = dot(a, l.a),
          p0 = dot(p, l.a);
        // a deep hole takes a pin from its open end only one module far; ends are rounded to the module they belong to
        const n = Math.max(1, Math.round(c.len / 20));
        for (let k = 0; k < n; k++) {
          const e = [k * 20, (k + 1) * 20].map(v => p0 + s * (v + (c.len < 20 ? (c.len - 20) / 2 : 0)));
          if (holes.some(h => h[0] < (k + 1) * 20 - 5 && h[1] > k * 20 + 5))
            l.segs.push({ item: i, t0: Math.min(...e), t1: Math.max(...e), free: true });
        }
      }
    });
    // whatever already sticks in a hole, of this body or another, keeps it
    this.items.forEach((q, i) => {
      for (const c of defs[i]?.con ?? []) {
        if (c.k !== 'c' || c.g !== 'M' || !c.s?.some(s => s[1] > 5 && s[1] < 7)) continue;
        const a = unit(xd(q.m, c.a)),
          p = xf(q.m, c.p);
        const l = find(p, a, false);
        if (!l) continue;
        const e = [dot(p, l.a), dot(p, l.a) + dot(a, l.a) * c.len];
        for (const s of l.segs) if (Math.min(s.t1, Math.max(...e)) - Math.max(s.t0, Math.min(...e)) > 2) s.free = false;
      }
    });
    for (const l of lines) l.segs.sort((a, b) => a.t0 - b.t0);
    return lines;
  }
  private pinUp(lines: Line[], body: string) {
    interface Cand {
      l: Line;
      k: Seg[];
      p: V3;
    }
    const pair = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);
    const cands: Cand[] = [];
    const mids = new Map<string, V3[]>();
    for (const l of lines)
      for (let i = 0; i + 1 < l.segs.length; i++)
        for (const n of [2, 3]) {
          const k = l.segs.slice(i, i + n);
          if (k.length < n || k.some(s => !s.free)) continue;
          if (k.some((s, j) => j && (Math.abs(s.t0 - k[j - 1].t1) > 1.6 || s.item === k[j - 1].item))) continue;
          const p = add(l.o, mulS(l.a, (k[0].t0 + k[n - 1].t1) / 2));
          cands.push({ l, k, p });
          if (n === 2) {
            const q = pair(k[0].item, k[1].item);
            (mids.get(q) ?? mids.set(q, []).get(q)!).push(p);
          }
        }
    const centre = new Map([...mids].map(([q, ps]) => [q, mulS(ps.reduce(add), 1 / ps.length)]));
    const span = new Map([...mids].map(([q, ps]) => [q, Math.max(...ps.map(p => norm(sub(p, centre.get(q)!)))) * 2]));
    const have = new Map<string, V3[]>();
    const gain = (c: Cand) => {
      let g = 0;
      for (let j = 0; j + 1 < c.k.length; j++) {
        const q = pair(c.k[j].item, c.k[j + 1].item),
          h = have.get(q) ?? [];
        const most = 2 + Math.floor((span.get(q) ?? 0) / 130);
        if (h.length >= most) continue;
        const far = h.length ? Math.min(...h.map(p => norm(sub(p, c.p)))) : norm(sub(centre.get(q) ?? c.p, c.p));
        // joints with few places for a pin choose first
        if (h.length < 2) g += 120 / (mids.get(q)?.length ?? 1);
        g += (h.length === 0 ? 100 : h.length === 1 ? 60 : 8) + Math.min(39, far / 8);
      }
      return g / (c.k.length === 3 ? 1.15 : 1);
    };
    for (let guard = 0; guard < 2000; guard++) {
      let best: Cand | undefined,
        top = 7;
      for (const c of cands) {
        if (c.k.some(s => !s.free)) continue;
        const g = gain(c);
        if (g > top + 1e-9) {
          top = g;
          best = c;
        }
      }
      if (!best) return;
      for (const s of best.k) s.free = false;
      for (let j = 0; j + 1 < best.k.length; j++) {
        const q = pair(best.k[j].item, best.k[j + 1].item);
        (have.get(q) ?? have.set(q, []).get(q)!).push(best.p);
      }
      const long = best.k.length === 3;
      const a = best.l.a;
      const y: V3 = Math.abs(a[1]) > 0.9 ? Z : unit(sub(Y, mulS(a, a[1])));
      const m: Mat = [...best.p, ...facing(a, y)];
      const first = this.items[best.k[0].item];
      this.items.push({ part: long ? '6558' : '2780', color: long ? 1 : 0, m, ...(first.g ? { g: first.g } : {}) } as Item);
      this.tags.push(body);
    }
  }
}

/**
 * Angle, in degrees, at which a body that turns about p has its point e (given in its own frame) at the distance `len` from a.
 * Everything lies in one plane across x; of the angles that fit the one nearest to `near` is taken.
 */
export function reachAngle(p: V3, a: V3, e: V3, len: number, near: number): number {
  const miss = (deg: number) => {
    const t = (deg * Math.PI) / 180;
    const y = p[1] + e[1] * Math.cos(t) + e[2] * Math.sin(t),
      z = p[2] - e[1] * Math.sin(t) + e[2] * Math.cos(t);
    return Math.hypot(y - a[1], z - a[2]) - len;
  };
  let best = NaN;
  for (let d = -180; d < 180; d++) {
    let lo = d,
      hi = d + 1;
    if (miss(lo) * miss(hi) > 0) continue;
    for (let i = 0; i < 60; i++) {
      const m = (lo + hi) / 2;
      if (miss(lo) * miss(m) <= 0) hi = m;
      else lo = m;
    }
    if (!(Math.abs(lo - near) >= Math.abs(best - near))) best = lo;
  }
  if (Number.isNaN(best)) throw new Error('No angle brings the actuator to this length');
  return best;
}

/** a loop of track shoes around two sprockets on one line: `x` is its middle, the sprockets stand at z0 and z1 (modules) */
export function trackLoop(k: Tech, x: number, y: number, z0: number, z1: number, c = 0) {
  const r = 30 / (2 * Math.sin(Math.PI / 10));
  const n = ((z1 - z0) * MOD) / 30;
  if (Math.abs(n - Math.round(n)) > 1e-6) throw new Error('The sprockets must be a whole number of links apart');
  const pins: [number, number][] = [];
  for (let i = 0; i < n; i++) pins.push([z0 * MOD + i * 30, -r]);
  for (let i = 0; i < 5; i++) pins.push([z1 * MOD + r * Math.sin((i * Math.PI) / 5), -r * Math.cos((i * Math.PI) / 5)]);
  for (let i = 0; i < n; i++) pins.push([z1 * MOD - i * 30, r]);
  for (let i = 0; i < 5; i++) pins.push([z0 * MOD - r * Math.sin((i * Math.PI) / 5), r * Math.cos((i * Math.PI) / 5)]);
  pins.forEach(([z, h], i) => {
    const [zn, hn] = pins[(i + 1) % pins.length];
    // the clips of a shoe hold the bar of the next one; its flat side looks out
    const back = unit([0, h - hn, z - zn]);
    k.put('57518', c, x * MOD, y * MOD + h, z, basis([-1, 0, 0], cross(back, [-1, 0, 0]), back));
  });
}

/**
 * Chain around two gears, whose middles are z1 - z0 modules apart. Every tooth space of the chain takes two teeth of a gear, so
 * the number of links follows from the distance. Returns how much of its length the chain has to spare: below 0 it is too tight.
 */
export function chainLoop(k: Tech, x: number, a: [y: number, z: number, teeth: number], b: [y: number, z: number, teeth: number], c = 0) {
  const pitch = 16;
  const wrap = (teeth: number) => pitch / (2 * Math.sin((2 * Math.PI) / teeth));
  const [ra, rb] = [wrap(a[2]), wrap(b[2])];
  const A = [a[1] * MOD, a[0] * MOD],
    B = [b[1] * MOD, b[0] * MOD];
  const d = Math.hypot(B[0] - A[0], B[1] - A[1]);
  const u = [(B[0] - A[0]) / d, (B[1] - A[1]) / d],
    n = [-u[1], u[0]];
  const t = Math.asin((rb - ra) / d),
    run = Math.sqrt(d * d - (rb - ra) ** 2);
  // the closed curve of the pins: along one side, around b, back along the other side, around a
  const arcB = rb * (Math.PI + 2 * t),
    arcA = ra * (Math.PI - 2 * t),
    whole = 2 * run + arcA + arcB;
  const at = (o: number[], r: number, f: number) => [
    o[0] + r * (Math.cos(f) * n[0] + Math.sin(f) * u[0]),
    o[1] + r * (Math.cos(f) * n[1] + Math.sin(f) * u[1]),
  ];
  const point = (s: number): number[] => {
    if (s < run) {
      const p = at(A, ra, -t),
        q = at(B, rb, -t);
      return p.map((v, i) => v + ((q[i] - v) * s) / run);
    }
    s -= run;
    if (s < arcB) return at(B, rb, -t + s / rb);
    s -= arcB;
    if (s < run) {
      const p = at(B, rb, Math.PI + t),
        q = at(A, ra, Math.PI + t);
      return p.map((v, i) => v + ((q[i] - v) * s) / run);
    }
    return at(A, ra, Math.PI + t + (s - run) / ra);
  };
  // every link is as long as the next one in a straight line, not along the curve
  const walk = (step: number) => {
    const out = [point(0)];
    for (let s = 0; ;) {
      const p = out[out.length - 1];
      let lo = s,
        hi = s + step * 1.2;
      for (let i = 0; i < 40; i++) {
        const m = (lo + hi) / 2,
          q = point(m % whole);
        if (Math.hypot(q[0] - p[0], q[1] - p[1]) < step) lo = m;
        else hi = m;
      }
      s = lo;
      if (s >= whole) return { out, links: out.length - 1 + (whole - (s - step)) / step };
      out.push(point(s));
    }
  };
  const links = Math.round(walk(pitch).links);
  let lo = pitch * 0.94,
    hi = pitch * 1.06;
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (walk(m).links > links) lo = m;
    else hi = m;
  }
  const pins = walk(hi).out.slice(0, links);
  pins.forEach(([z, y], i) => {
    // the bar of a link lies in the clips of the one before
    const [zn, yn] = pins[(i + links - 1) % links];
    const back = unit([0, yn - y, zn - z]);
    k.put('3711', c, x * MOD, y, z, basis([-1, 0, 0], cross(back, [-1, 0, 0]), back));
  });
  return { links, slack: 1 - hi / pitch };
}
