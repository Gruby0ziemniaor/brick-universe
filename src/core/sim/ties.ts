/**
 * Shock absorbers and drive shafts that hang between two moving bodies. They have no body of their own in the solver: here
 * their shape follows from where their two ends are, so the picture, the replay and the tests all show the same thing.
 */
import { clashThreshold, overlapVolume } from '../analysis/collide.ts';
import type { Placed } from '../connect/connect.ts';
import { add, cross, dot, mul, mulS, norm, rotAbout, sub, unit, xf, type Mat, type V3 } from '../math.ts';
import { shockParts, type Mechanism } from './assemble.ts';
import { beltShape, isRodPiece, partOf, pieceId, pistonShape, type Belt, SHIFT, type Piston, type Shift } from './drives.ts';

export interface TiePart {
  /** the part itself, or one piece of it under a number of its own */ id: number;
  m: Mat;
  /** 0 = keeps to the first end, 1 = to the second, 2 = stretched between them */ end: 0 | 1 | 2;
  /** for a coil: where it begins and ends along the line, LDU from the first end */ span: [number, number];
}
/** a shock absorber or a drive shaft between two islands; all places in the model frame, LDU */
export interface Tie {
  a: number;
  b: number;
  pa: V3;
  pb: V3;
  parts: TiePart[];
  /** number in mech.springs */ spring?: number;
  /** a link between two balls, which keeps its length */ rod?: true;
  /** its rotation about the line from pa to pb, as a sum of hinge angles */ terms: [hinge: number, coef: number][];
  /** number in mech.rams: a linear actuator or a pneumatic cylinder */ ram?: number;
  /** a track or chain: `terms` tell how far it has run, LDU; both ends are the body that carries its wheels */ belt?: Belt;
  /** a driving ring; `angle` is how far it has moved along its shaft, LDU */ shift?: Shift;
  /** a piston and its connecting rod; `terms` tell how far the crank has turned */ piston?: Piston;
}
const isCoil = (name: string) => /Spring/.test(name) && !/Holder|without Spring/.test(name);

/** the parts to draw for one part: its moving pieces, or just the part */
export function piecesOf(p: Placed): { id: number; def: Placed['def']; m: Mat; color: number }[] {
  if (!p.def.pieces || p.def.role.cardan) return [{ id: p.id, def: p.def, m: p.m, color: 16 }];
  return p.def.pieces.map((q, k) => ({ id: k ? pieceId(p.id, k) : p.id, def: q.def, m: mul(p.m, q.m), color: q.color }));
}

export function tiesOf(mech: Mechanism, parts: Placed[]): Tie[] {
  const by = new Map(parts.map(p => [p.id, p]));
  const lay = (pa: V3, pb: V3, ps: Placed[]): TiePart[] => {
    const u = unit(sub(pb, pa)),
      L = norm(sub(pb, pa));
    return ps.flatMap(piecesOf).map(q => {
      const b = q.def.bb;
      const t = [0, 1, 2, 3, 4, 5, 6, 7].map(i => dot(sub(xf(q.m, [b[i & 1 ? 3 : 0], b[i & 2 ? 4 : 1], b[i & 4 ? 5 : 2]]), pa), u));
      const lo = Math.min(...t),
        hi = Math.max(...t);
      return { id: q.id, m: q.m, end: isCoil(q.def.name) && ps[0].def.pieces ? 2 : lo + hi > L ? 1 : 0, span: [lo, hi] };
    });
  };
  return [
    ...mech.springs.map((s, i) => ({
      a: s.a,
      b: s.b,
      pa: s.pa,
      pb: s.pb,
      // where a file has the pieces one by one, it is known which end each belongs to
      parts: s.more
        ? lay(s.pa, s.pb, [by.get(s.part)!, ...s.more.map(x => by.get(x.id)!)]).map(p => ({
            ...p,
            end: s.more!.find(x => x.id === p.id)?.end ?? ((1 - s.more![0].end) as 0 | 1),
          }))
        : lay(s.pa, s.pb, [by.get(s.part)!]),
      spring: i,
      terms: [],
    })),
    ...mech.struts.map(s => ({
      a: s.a,
      b: s.b,
      pa: s.pa,
      pb: s.pb,
      parts: lay(s.pa, s.pb, mech.islands[s.island].parts),
      terms: s.terms,
      ...(s.rod ? { rod: s.rod } : {}),
    })),
    ...mech.rams.map((r, i) => {
      const own = [r.body, r.screw, r.rod].flatMap(k => mech.islands[k].parts.map(p => ({ p, end: (k === r.rod ? 1 : 0) as 0 | 1 })));
      return {
        a: r.a,
        b: r.b,
        pa: r.pa,
        pb: r.pb,
        parts: own.flatMap(({ p, end }) => {
          if (partOf(p.id) !== r.part) return piecesOf(p).map(q => ({ id: q.id, m: q.m, end, span: [0, 0] as [number, number] }));
          if (p.id < 0) return []; // the housing stands for the whole part
          const real = by.get(r.part)!;
          return piecesOf(real).map((q, k) => ({
            id: q.id,
            m: q.m,
            end: (real.def.pieces && isRodPiece(real.def.pieces[k]) ? 1 : 0) as 0 | 1,
            span: [0, 0] as [number, number],
          }));
        }),
        ram: i,
        terms: [],
      };
    }),
    ...mech.belts.map(b => ({
      a: b.carrier,
      b: b.carrier,
      pa: b.wheels[0].c,
      pb: add(b.wheels[0].c, [0, 0, 1]),
      parts: b.links.flat().map(p => ({ id: p.id, m: p.m, end: 0 as const, span: [0, 0] as [number, number] })),
      belt: b,
      terms: b.travel,
    })),
    ...mech.pistons.map(k => ({
      a: k.block,
      b: k.block,
      pa: k.c,
      pb: add(k.c, k.bore),
      parts: [k.rod, k.piston].map(p => ({ id: p.id, m: p.m, end: 0 as const, span: [0, 0] as [number, number] })),
      piston: k,
      terms: k.turn,
    })),
    ...mech.shifts.map(s => {
      const c = xf(s.ring.m, [0, 0, 0]);
      const parts = [{ id: s.ring.id, m: s.ring.m, end: 0 as const, span: [0, 0] as [number, number] }];
      return { a: s.island, b: s.island, pa: c, pb: add(c, s.axis), parts, shift: s, terms: [] };
    }),
  ];
}
/** every part that is in no island because it follows others, and those whose islands hold only a stand-in */
export function apart(mech: Mechanism): Set<number> {
  return new Set([
    ...mech.springs.flatMap(shockParts),
    ...mech.rams.map(r => r.part),
    ...mech.belts.flatMap(b => b.links.flat().map(p => p.id)),
    ...mech.pistons.flatMap(k => [k.rod.id, k.piston.id]),
  ]);
}

/** two points, each fixed to one of the bodies, that cannot come closer than `least` LDU; all in the model frame */
export interface Block {
  /** the point on the body at the first end of the tie, and the one at its second end */ a: V3;
  b: V3;
  least: number;
}
/**
 * How far a link can swing towards the part that holds its ball before it lies against it. A steering lever never lines up with
 * its tie rod for this reason; without the stop the linkage could fold over. `held` are the parts of the bodies at both ends.
 */
export function foldStops(t: Tie, held: [Placed[], Placed[]], all: Map<number, Placed>): Block[] {
  const rod = t.parts.flatMap(q => all.get(q.id) ?? []);
  const L = norm(sub(t.pb, t.pa));
  return ([0, 1] as const).flatMap(end => {
    const p = end ? t.pb : t.pa,
      far = end ? t.pa : t.pb;
    const near = held[end].filter(q => norm(sub(xf(q.m, q.def.com), p)) < 160);
    const by = near.reduce((x, q) => (norm(sub(xf(q.m, q.def.com), p)) < norm(sub(xf(x.m, x.def.com), p)) ? q : x), near[0]);
    if (!by || !rod.length) return [];
    const u = sub(xf(by.m, by.def.com), p);
    if (norm(u) < 8) return [];
    const to = unit(u),
      v = unit(sub(far, p));
    const n = cross(v, to);
    if (norm(n) < 0.05) return [];
    const axis = unit(n),
      whole = Math.atan2(norm(n), dot(v, to));
    const built = near.map(q => rod.map(r => overlapVolume(r, q)));
    for (let a = 0.05; a < whole; a += 0.05)
      if (
        near.some((q, i) =>
          rod.some((r, k) => overlapVolume({ ...r, m: rotAbout(r.m, p, axis, a) }, q) > built[i][k] + clashThreshold(r.def, q.def, false)),
        )
      ) {
        const point = add(p, mulS(to, L));
        const least = 2 * L * Math.sin((whole - a + 0.05) / 2);
        return [end ? { a: t.pa, b: point, least } : { a: point, b: t.pb, least }];
      }
    return [];
  });
}

/** how far a tie has run or turned, from the angles of the hinges it follows */
export const tieAngle = (t: Tie, hinges: ArrayLike<number>) =>
  t.shift ? (t.shift.at - t.shift.built) * SHIFT : t.terms.reduce((q, [i, k]) => q + k * hinges[i], 0);
/** Where the pieces are when the second end has moved to `pb`, seen from the island that holds the first end. */
export function tieShape(t: Tie, pb: V3, angle: number): { id: number; m: Mat }[] {
  if (t.belt) return beltShape(t.belt, angle);
  if (t.piston) return pistonShape(t.piston, angle);
  if (t.shift) return t.parts.map(p => ({ id: p.id, m: [...add([p.m[0], p.m[1], p.m[2]], mulS(t.shift!.axis, angle)), ...p.m.slice(3)] }));
  const u = unit(sub(t.pb, t.pa)),
    v = unit(sub(pb, t.pa));
  const more = norm(sub(pb, t.pa)) - norm(sub(t.pb, t.pa));
  const n = cross(u, v);
  const s = norm(n);
  return t.parts.map(p => {
    let m = p.m;
    if (p.end === 1) m = [...add([m[0], m[1], m[2]], mulS(u, more)), ...m.slice(3)];
    if (p.end === 2) {
      const [lo, hi] = p.span;
      const k = Math.max(0.05, (hi - lo + more) / (hi - lo));
      const o = add(t.pa, mulS(u, lo));
      // everything is squeezed along u, towards the end the coil sits on
      const squeeze = (x: V3): V3 => add(x, mulS(u, (k - 1) * dot(x, u)));
      const at = add(o, squeeze(sub([m[0], m[1], m[2]], o)));
      const col = [0, 1, 2].map(c => squeeze([m[3 + c], m[6 + c], m[9 + c]]));
      m = [...at, col[0][0], col[1][0], col[2][0], col[0][1], col[1][1], col[2][1], col[0][2], col[1][2], col[2][2]];
    }
    if (angle) m = rotAbout(m, t.pa, u, angle);
    if (s > 1e-7) m = rotAbout(m, t.pa, mulS(n, 1 / s), Math.atan2(s, dot(u, v)));
    return { id: p.id, m };
  });
}
