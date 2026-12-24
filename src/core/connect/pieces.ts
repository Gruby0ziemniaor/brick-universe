/**
 * Joints, shock absorbers and actuators whose pieces are placed one by one, as model files have them when the part is bent or half
 * pressed together. Their pieces carry no connectors for each other; where they lie as they do inside the whole part, they belong
 * together: a joint hands on rotation at its angle, and a rod stays where it is in its tube.
 */
import type { InnerPiece, PartDef } from '../parts/library.ts';
import { add, dot, mulS, norm, sub, unit, xd, xf, type V3 } from '../math.ts';
import type { Connection, Placed } from './connect.ts';

const seat = (a: number, b: number, p: V3, axis: V3, to: Pick<Connection, 'kind' | 'dof'>): Connection => ({
  a,
  b,
  ca: -1,
  cb: -1,
  p,
  axis,
  len: 10,
  friction: false,
  ...to,
});

export function innerSeats(parts: Placed[]): Connection[] {
  const own = parts.flatMap(p =>
    p.def.inner ? [{ p, i: p.def.inner, c: xf(p.m, p.def.inner.at), u: unit(xd(p.m, p.def.inner.axis)) }] : [],
  );
  if (own.length < 2) return [];
  type Own = (typeof own)[0];
  const out: Connection[] = [];
  const same = (a: InnerPiece, b: InnerPiece) => a.of.some(k => b.of.includes(k));
  const busy = new Set<Own>();
  for (const x of own)
    if (x.i.kind === 'cross') {
      const forks = own.filter(f => f.i.kind === 'fork' && !busy.has(f) && same(f.i, x.i) && norm(sub(f.c, x.c)) < 1);
      // the two forks look away from each other
      const f = forks[0],
        g = forks.find(o => o !== f && dot(o.u, f.u) < -0.1);
      if (!f || !g) continue;
      busy.add(f).add(g);
      out.push(
        seat(x.p.id, f.p.id, x.c, f.u, { kind: 'other', dof: 'fixed' }),
        seat(x.p.id, g.p.id, x.c, g.u, { kind: 'cv', dof: 'ball' }),
      );
    }
  for (const x of own)
    if (x.i.kind === 'tube')
      for (const y of own) {
        if ((y.i.kind !== 'rod' && y.i.kind !== 'screw') || busy.has(y) || !same(x.i, y.i) || dot(x.u, y.u) < 0.999) continue;
        // how far the piece has moved along the tube from where it is in the whole part
        const w = sub(y.c, x.c),
          t = dot(w, x.u);
        if (norm(sub(w, mulS(x.u, t))) > 1 || t < y.i.range[0] - 1 || t > y.i.range[1] + 1) continue;
        busy.add(y);
        const p = add(x.c, mulS(x.u, 5));
        out.push(seat(y.p.id, x.p.id, p, x.u, y.i.kind === 'rod' ? { kind: 'other', dof: 'fixed' } : { kind: 'axleFree', dof: 'hinge' }));
      }
  return out;
}

/**
 * The last link of a chain or a track meets the first one with a gap in most model files, because links laid by hand around wheels
 * never come out even. Links that lie end to end up to a quarter of their length apart are taken as joined.
 */
export function chainSeats(parts: Placed[], made: Connection[]): Connection[] {
  const links = parts.flatMap(p => {
    const t = p.def.role.tread;
    return t
      ? [{ p, t, head: xf(p.m, [0, 0, 0]), tail: xf(p.m, [0, 0, t.pitch === 30 ? -30 : t.pitch]), n: unit(xd(p.m, [1, 0, 0])) }]
      : [];
  });
  if (links.length < 6) return [];
  const at = new Map(links.map(l => [l.p.id, l]));
  const tails = new Set<number>(),
    heads = new Set<number>();
  for (const c of made) {
    const a = at.get(c.a),
      b = at.get(c.b);
    if (a && b)
      for (const [x, y] of [
        [a, b],
        [b, a],
      ])
        if (norm(sub(x.tail, y.head)) < 2) (tails.add(x.p.id), heads.add(y.p.id));
  }
  const near: { x: (typeof links)[0]; y: (typeof links)[0]; d: number }[] = [];
  for (const x of links)
    if (!tails.has(x.p.id))
      for (const y of links) {
        if (y === x || heads.has(y.p.id) || y.t.pitch !== x.t.pitch || dot(x.n, y.n) < 0.98) continue;
        const w = sub(y.head, x.tail);
        if (Math.abs(w[0]) > 8 || Math.abs(w[1]) > 8 || Math.abs(w[2]) > 8) continue;
        const d = norm(w);
        // the next link goes on, it does not lie on top of this one
        if (d < x.t.pitch / 4 && Math.abs(dot(w, x.n)) < 2 && norm(sub(y.tail, x.head)) > x.t.pitch) near.push({ x, y, d });
      }
  const out: Connection[] = [];
  for (const { x, y } of near.sort((a, b) => a.d - b.d)) {
    if (tails.has(x.p.id) || heads.has(y.p.id)) continue;
    tails.add(x.p.id);
    heads.add(y.p.id);
    out.push(seat(x.p.id, y.p.id, mulS(add(x.tail, y.head), 0.5), x.n, { kind: 'clip', dof: 'hinge' }));
  }
  return out;
}

/** Reads from the parts that are made of moving pieces what each piece is in them. */
export function innerPieces(
  wholes: Record<string, [part: string, color: number, m: number[]][]>,
  role: (id: string) => PartDef['role'] | undefined,
  name: (id: string) => string,
  inv: (m: number[]) => number[],
): Map<string, InnerPiece> {
  const out = new Map<string, InnerPiece>();
  for (const [id, pieces] of Object.entries(wholes)) {
    const r = role(id);
    if (!r || !(r.cardan || r.spring || r.ram)) continue;
    const far = pieces.map(p => p[2].slice(0, 3)).reduce((a, b) => (norm(b) > norm(a) ? b : a));
    const axis: V3 = r.cardan ? [0, 0, 1] : (r.ram?.axis ?? ([0, 1, 2].map(i => (Math.abs(far[i]) > 1 ? 1 : 0)) as V3));
    for (const [part, , m] of pieces) {
      const n = name(part);
      const kind: InnerPiece['kind'] = r.cardan
        ? /Cent(re|er)/.test(n)
          ? 'cross'
          : 'fork'
        : /Axle (Bush|Actuator)/.test(n)
          ? 'screw'
          : /Spring|Piston/.test(n)
            ? 'rod'
            : 'tube';
      const back = inv(m);
      const had = out.get(part);
      if (had) {
        if (!had.of.includes(id)) had.of.push(id);
        continue;
      }
      const move: [number, number] =
        kind !== 'rod' ? [0, 0] : r.ram ? [-r.ram.out, r.ram.stroke - r.ram.out] : [-(r.spring?.travel ?? 0), 0];
      // the origin and the axis of the whole part, seen from the piece; a fork looks to its own side
      const side = r.cardan ? xd(back, axis) : axis;
      const z = r.cardan && kind === 'fork' ? (m[2] < 0 || m[11] < 0 ? mulS(side, -1) : side) : xd(back, axis);
      out.set(part, { kind, at: xf(back, [0, 0, 0]), axis: z, range: move, of: [id] });
    }
  }
  for (const [part, x] of out) {
    const l = x.of.flatMap(id => role(id)?.spring ?? []).sort((a, b) => a.k - b.k);
    if (!l.length) continue;
    x.spring = l[(l.length - 1) >> 1];
    if (/Spring/.test(name(part)) && !/Piston/.test(name(part))) x.coil = true;
  }
  // a spring that the library has pressed together as well goes to the same place
  for (const [part, x] of [...out]) {
    const short = part.replace(/-f1$/, '-f2');
    if (x.coil && short !== part && !out.has(short) && /Compressed/.test(name(short))) out.set(short, x);
  }
  return out;
}
/** a shock absorber whose pieces lie one by one */
export interface OpenShock {
  tube: Placed;
  rod: Placed;
  coils: Placed[];
  spring: NonNullable<InnerPiece['spring']>;
  /** how far the file draws it pressed in, LDU */ pressed: number;
}
/** the shock absorbers in pieces that are still together */
export function openShocks(parts: Placed[], conns: Connection[]): OpenShock[] {
  const own = new Map(parts.filter(p => p.def.inner?.spring).map(p => [p.id, p]));
  if (!own.size) return [];
  const found = new Map<number, { rod?: Placed; coils: Placed[] }>();
  for (const c of conns) {
    if (c.ca !== -1 || c.cb !== -1 || c.kind !== 'other') continue;
    const r = own.get(c.a),
      t = own.get(c.b);
    if (!r || !t || t.def.inner!.kind !== 'tube' || r.def.inner!.kind !== 'rod') continue;
    const x = found.get(t.id) ?? found.set(t.id, { coils: [] }).get(t.id)!;
    if (r.def.inner!.coil) x.coils.push(r);
    else x.rod ??= r;
  }
  return [...found].flatMap(([id, { rod, coils }]) => {
    if (!rod) return [];
    const tube = own.get(id)!;
    const at = (p: Placed) => xf(p.m, p.def.inner!.at);
    const spring = (coils[0] ?? tube).def.inner!.spring!;
    const pressed = -dot(sub(at(rod), at(tube)), unit(xd(tube.m, tube.def.inner!.axis)));
    return [{ tube, rod, coils, spring, pressed: Math.min(Math.max(pressed, 0), spring.travel) }];
  });
}
