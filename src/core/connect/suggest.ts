/**
 * What fits where: which free connection points of a model a held part can join, and which parts would
 * really fit onto a part that is already there. Nothing is guessed from names: every answer is tried
 * out with the same connection and overlap rules that hold the model together.
 */
import type { Connector } from '../parts/ldraw-geometry.ts';
import type { PartDef, PartsLibrary } from '../parts/library.ts';
import { add, aabb, dot, IDENT, mulS, norm, rotAbout, sub, type Mat, type V3 } from '../math.ts';
import { isStud, match, worldConnectors, type Connection, type Placed, type WorldConnector } from './connect.ts';
import { snap, type Held, type SceneIndex } from './snap.ts';

const sig = (c: Connector) =>
  c.k + c.g + (c.grp ?? '') + (c.r ?? '') + (c.s?.map(s => s.join()).join('/') ?? '') + '~' + c.len + (c.caps ?? '');
/** what a connection point is, in words a builder uses */
export type PointKind =
  'stud' | 'tube' | 'pin' | 'pinHole' | 'axle' | 'axleHole' | 'ball' | 'socket' | 'bar' | 'clip' | 'hinge' | 'motor' | 'other';
export function pointKind(c: Connector, def: PartDef): PointKind {
  const male = c.g === 'M';
  if (c.k === 's') return male ? 'ball' : 'socket';
  if (c.k === 'p') return 'clip';
  if (c.k === 'f') return 'hinge';
  if (c.k !== 'c' || !c.s) return 'other';
  if (isStud(c)) return 'stud';
  const cross = c.s.some(s => s[0] === 'A');
  const round = (lo: number, hi: number) => c.s!.some(s => s[0] === 'R' && s[1] > lo && s[1] < hi);
  if (male) return cross ? 'axle' : round(5, 7) ? 'pin' : round(3.5, 4.5) ? 'bar' : 'other';
  if (cross) return def.role.motor ? 'motor' : 'axleHole';
  if (!round(5, 7) && !c.s.some(s => s[0] === 'S')) return 'other';
  // the hole for a pin has a wider rim, or it goes right through; the socket under a brick has neither
  return c.caps !== 'one' || round(7.5, 8.5) ? 'pinHole' : 'tube';
}

/** can these two points ever be joined, whatever the position? */
const known = new Map<string, boolean>();
export function joins(H: Connector, dh: PartDef, S: Connector, ds: PartDef): boolean {
  if (H.g === S.g) return false;
  const flag = (d: PartDef) => (d.role.differential ? 'd' : '') + (d.role.gear?.cone ? 'c' : '') + (d.role.motor ? 'm' : '');
  const k = sig(H) + flag(dh) + '|' + sig(S) + flag(ds);
  const was = known.get(k);
  if (was !== undefined) return was;
  const [m, f, dm, df] = H.g === 'M' ? [H, S, dh, ds] : [S, H, ds, dh];
  let r = false;
  const O: V3 = [0, 0, 0],
    a: V3 = [0, 0, 1],
    x: V3 = [1, 0, 0];
  const M: WorldConnector = { owner: 0, ci: 0, c: m, p: O, a, x };
  for (const same of [true, false]) {
    const at = (off: number): WorldConnector => ({ owner: 1, ci: 0, c: f, p: [0, 0, off], a: same ? a : [0, 0, -1], x });
    if (m.k === 's' || f.k === 's') r ||= m.k === f.k && !!match(M, at(0), dm, df);
    else for (let off = -f.len; off <= m.len + f.len && !r; off += 2) r = !!match(M, at(off), dm, df);
  }
  known.set(k, r);
  return r;
}

/** the points already taken, as "part:connector" */
export function taken(conns: Connection[]): Set<string> {
  const s = new Set<string>();
  for (const c of conns) {
    s.add(c.a + ':' + c.ca);
    s.add(c.b + ':' + c.cb);
  }
  return s;
}
/** a shaft has room for more than one thing */
const open = (w: WorldConnector, used: Set<string>) =>
  (w.c.k !== 'c' || !!w.c.s) && (!used.has(w.owner + ':' + w.ci) || (w.c.k === 'c' && w.c.g === 'M' && w.c.len > 20));
/** where something would be put in or on: both ends of a hole that goes through, a little outside the part */
function mouths(w: WorldConnector): V3[] {
  if (w.c.k === 's' || isStud(w.c)) return [w.p];
  const out = (t: number): V3 => add(w.p, mulS(w.a, t));
  if (w.c.k !== 'c') return [out(w.c.len / 2)];
  return w.c.caps === 'one' && w.c.g === 'F' ? [out(-1)] : [out(-1), out(w.c.len + 1)];
}

/** the free points of the model that at least one free point of the held parts could join */
export function placesFor(held: Held[], parts: Iterable<Placed>, used: Set<string>, limit = 4000): V3[] {
  const own = new Map<string, { c: Connector; d: PartDef }>();
  for (const h of held) for (const c of h.def.con) if (c.k !== 'c' || c.s) own.set(sig(c) + h.def.id, { c, d: h.def });
  const out: V3[] = [];
  const fits = new Map<string, boolean>();
  for (const p of parts) {
    for (const w of worldConnectors(p)) {
      if (!open(w, used)) continue;
      const k = sig(w.c) + (p.def.role.motor ? 'm' : p.def.role.differential ? 'd' : p.def.role.gear?.cone ? 'c' : '');
      let ok = fits.get(k);
      if (ok === undefined) {
        const tube = pointKind(w.c, p.def) === 'tube';
        fits.set(k, (ok = [...own.values()].some(o => (!tube || isStud(o.c)) && joins(o.c, o.d, w.c, p.def))));
      }
      if (ok && out.push(...mouths(w)) >= limit) return out;
    }
  }
  return out;
}

/** common parts that are worth trying: on which points, and what each is for (nothing is said where the shape says it all) */
export const COMMON: [part: string, on: PointKind[], why: string][] = [
  ['2780', ['pinHole'], 'Holds two beams together'],
  ['6558', ['pinHole'], 'Holds three beams together'],
  ['3673', ['pinHole'], 'Lets two beams turn against each other'],
  ['43093', ['pinHole', 'axleHole'], 'Joins an axle hole to a pin hole'],
  ['6628', ['pinHole'], 'Ball for a steering or suspension link'],
  ['62520', ['ball'], 'Carries rotation round a bend'],
  ['4519', ['motor', 'axleHole', 'pinHole'], 'Short shaft for gears and wheels'],
  ['3705', ['motor', 'axleHole', 'pinHole'], 'Shaft for gears and wheels'],
  ['32073', ['motor', 'axleHole', 'pinHole'], 'Long shaft for gears and wheels'],
  ['32123b', ['axle'], 'Keeps a shaft from sliding'],
  ['3713', ['axle'], 'Keeps a shaft from sliding'],
  ['3647', ['axle'], 'Small gear: drives a larger one with more force'],
  ['3648b', ['axle'], 'Middle gear, 24 teeth'],
  ['3649', ['axle'], 'Large gear: slow and strong'],
  ['32270', ['axle'], 'Bevel gear: also drives round a corner'],
  ['32269', ['axle'], 'Bevel gear: also drives round a corner'],
  ['4716', ['axle'], 'Worm: very slow, very strong, and cannot be turned back'],
  ['59443', ['axle'], 'Makes a shaft longer'],
  ['61903', ['axle'], 'Lets a shaft bend'],
  ['56908', ['axle'], 'Rim of a wheel'],
  ['32005', ['ball'], 'Link for steering or suspension'],
  ['32184', ['axle', 'pin'], 'Holds a shaft across a beam'],
  ['6536', ['axle', 'pin'], 'Holds a shaft across a beam'],
  ['32523', ['axle', 'pin'], ''],
  ['32316', ['axle', 'pin'], ''],
  ['40490', ['axle', 'pin'], ''],
  ['32526', ['axle', 'pin'], 'Makes a stiff corner'],
  ['60484', ['axle', 'pin'], ''],
  ['3001', ['stud', 'tube'], ''],
  ['3003', ['stud', 'tube'], ''],
  ['3004', ['stud', 'tube'], ''],
  ['3010', ['stud', 'tube'], ''],
  ['3020', ['stud', 'tube'], ''],
  ['3022', ['stud', 'tube'], ''],
  ['3023', ['stud', 'tube'], ''],
  ['3024', ['stud', 'tube'], ''],
  ['3068b', ['stud'], 'Smooth cover'],
  ['3069b', ['stud'], 'Smooth cover'],
  ['3040b', ['stud'], ''],
  ['85984', ['stud'], ''],
  ['3700', ['stud', 'tube'], 'Brick with a hole for a pin or a shaft'],
  ['30374', ['clip'], ''],
  ['4085c', ['bar'], 'Holds a bar'],
  ['3731', ['socket'], 'Ball joint'],
  ['3730', ['ball'], 'Ball joint'],
];

export interface Fit {
  part: string;
  why: string;
  m: Mat;
  /** how many points it would hold at */
  points: number;
  at: PointKind;
}
/** Parts that really fit onto part `id`, each with a place where it holds without overlapping anything. `turn` lets the caller breathe. */
export async function suggest(
  ix: SceneIndex,
  lib: PartsLibrary,
  id: number,
  used: Set<string>,
  opts: { from?: typeof COMMON; limit?: number; turn?: () => Promise<boolean> } = {},
): Promise<{ free: Map<PointKind, number>; fits: Fit[] }> {
  const p = ix.parts.get(id);
  const free = new Map<PointKind, number>();
  if (!p) return { free, fits: [] };
  const spots = new Map<string, { w: WorldConnector; kind: PointKind }[]>();
  for (const w of worldConnectors(p)) {
    if (!open(w, used)) continue;
    const kind = pointKind(w.c, p.def);
    free.set(kind, (free.get(kind) ?? 0) + 1);
    const k = sig(w.c);
    (spots.get(k) ?? spots.set(k, []).get(k)!).push({ w, kind });
  }
  const box = aabb(p.m, p.def.bb),
    mid: V3 = [(box[0] + box[3]) / 2, (box[1] + box[4]) / 2, (box[2] + box[5]) / 2];
  const fits: Fit[] = [];
  const from = opts.from ?? COMMON;
  for (const [part, on, why] of from) {
    if (opts.turn && !(await opts.turn())) return { free, fits };
    const def = lib.get(part);
    if (!def) continue;
    let best: (Fit & { s: number }) | null = null;
    // the first purpose of a part first: a shaft belongs in the motor rather than in one of its screw holes
    for (const l of [...spots.values()].sort((a, b) => on.indexOf(a[0].kind) - on.indexOf(b[0].kind))) {
      if (!on.includes(l[0].kind) || !def.con.some(c => joins(c, def, l[0].w.c, p.def))) continue;
      // the outer places first: there is more room
      const order = l.map(x => ({ ...x, d: norm(sub(x.w.p, mid)) })).sort((a, b) => b.d - a.d);
      for (const { w, kind } of order.slice(0, 3)) {
        const holes = !isStud(w.c) && w.c.k === 'c';
        for (const end of holes ? [0, 1] : [0]) {
          const n = end ? w.a : (mulS(w.a, isStud(w.c) ? 1 : -1) as V3);
          const a = end ? add(w.p, mulS(w.a, w.c.len)) : w.p;
          for (const R of [IDENT.slice(3), turned(n)]) {
            const r = snap(ix, [{ def, m: IDENT.slice() }], R, { p: a, n }, { grid: 20 });
            if (r.kind !== 'connector' || r.clash) continue;
            const cs = ix.connections({ id: -1, def, m: r.m });
            const mine = cs.filter(c => c.a === id || c.b === id).length;
            if (!mine) continue;
            const s = cs.length + (Math.abs(dot(n, [0, 1, 0])) < 0.1 ? 0 : 0.1);
            if (!best || s > best.s + 1e-6) best = { part, why, m: r.m, points: cs.length, at: kind, s };
          }
        }
        if (best) break;
      }
    }
    if (best) {
      const { part, why, m, points, at } = best;
      fits.push({ part, why, m, points, at });
      if (fits.length >= (opts.limit ?? 99)) break;
    }
  }
  return { free, fits };
}
/** a quarter turn about the direction something is put on from, so long parts try both ways */
const turned = (n: V3) => rotAbout(IDENT.slice(), [0, 0, 0], n, Math.PI / 2).slice(3);
