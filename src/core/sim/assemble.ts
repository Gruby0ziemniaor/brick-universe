/**
 * Turns placed parts and their connections into a mechanism: rigid islands joined by hinges,
 * ball joints and springs, plus the gear meshes that couple the hinges.
 */
import type { Connection, Placed } from '../connect/connect.ts';
import { openShocks, type OpenShock } from '../connect/pieces.ts';
import type { PartDef } from '../parts/library.ts';
import {
  findBelts,
  findLoops,
  findPistons,
  findRams,
  findShifts,
  openRams,
  partOf,
  pickPistons,
  pieceId,
  type Belt,
  type Piston,
  type Shift,
  type Ram,
  type Row,
} from './drives.ts';
export { partOf, pieceId };
import { add, cross, dot, mul, mulS, norm, sub, unit, xd, xf, aabb, type Mat, type V3 } from '../math.ts';

export interface Island {
  id: number;
  parts: Placed[];
  mass: number;
  com: V3;
}
export interface Hinge {
  id: number;
  a: number;
  b: number;
  p: V3;
  axis: V3;
  friction: number;
  /** motor part; sign relates the hinge rate to rotation about the motor's own output axis */
  motor?: { brick: number; sign: 1 | -1 };
  conns: Connection[];
}
export interface BallJoint {
  a: number;
  b: number;
  p: V3;
  conns: Connection[];
}
export interface Spring {
  part: number;
  a: number;
  b: number;
  pa: V3;
  pb: V3;
  k: number;
  c: number;
  rest: number;
  /** length at which the piston is pressed in as far as it goes */
  least: number;
  /** length when nothing presses on it; longer than built where a file draws it pressed in */
  most: number;
  /** the other pieces, where a file has them one by one, and the end each keeps to: 0, 1, or 2 for the coil between them */
  more?: { id: number; end: 0 | 1 | 2 }[];
}
/** all parts of a shock absorber */
export const shockParts = (s: Spring): number[] => [s.part, ...(s.more ?? []).map(x => x.id)];
/** A drive shaft that hangs between two universal or CV joints, or a link between two balls, and nowhere else: it follows the two points it joins. */
export interface Strut {
  island: number;
  /** the islands that carry the shafts at its two ends, and the centres of the joints */
  a: number;
  b: number;
  pa: V3;
  pb: V3;
  /** its rotation about the line from pa to pb, as a sum of hinge rates */
  terms: [hinge: number, coef: number][];
  /** it cannot get longer or shorter: the link between two balls */ rod?: true;
}
/** Sum of coef * hinge rate = 0 */
export interface GearMesh {
  a: number;
  b: number;
  terms: [hinge: number, coef: number][];
  ratio: number;
  worm: boolean;
  p: V3;
  note: string;
}
export interface Mechanism {
  islands: Island[];
  islandOf: Map<number, number>;
  hinges: Hinge[];
  balls: BallJoint[];
  springs: Spring[];
  struts: Strut[];
  meshes: GearMesh[];
  /** more equations of the kind sum of coef * hinge rate = 0: shafts that are joined at an angle */
  couplings: [hinge: number, coef: number][][];
  /** and three or more bodies that turn on one line */
  loops: [hinge: number, coef: number][][];
  /** gears that touch but share no carrier, so the mesh cannot be resolved */
  unresolved: [number, number][];
  /** independently floating groups of islands */
  components: number[][];
  /** linear actuators and pneumatic cylinders that move something */ rams: Ram[];
  /** chains and tracks around their wheels */ belts: Belt[];
  /** pistons that follow a crankshaft */ pistons: Piston[];
  /** driving rings that change the gears of a gearbox */ shifts: Shift[];
}

/** Friction torque in N·cm for connections that turn stiffly. Engineering estimates. */
const FRICTION: Record<string, number> = { pin: 1.6, clip: 1.2, finger: 3.5, bar: 1.5, ball: 1.5 };

class Union {
  p: number[];
  constructor(n: number) {
    this.p = Array.from({ length: n }, (_, i) => i);
  }
  find(i: number): number {
    while (this.p[i] !== i) {
      this.p[i] = this.p[this.p[i]];
      i = this.p[i];
    }
    return i;
  }
  join(a: number, b: number) {
    a = this.find(a);
    b = this.find(b);
    if (a === b) return false;
    this.p[Math.max(a, b)] = Math.min(a, b);
    return true;
  }
}
export const coaxial = (p: V3, a: V3, q: V3, b: V3) => Math.abs(dot(a, b)) > 0.9994 && norm(cross(sub(q, p), a)) < 1.2;

/** index of the geometric line each hinge turns about; nearly coincident lines share an index */
function hingeLines(cs: Connection[]): number[] {
  const reps: { p: V3; a: V3; i: number }[] = [];
  const grid = new Map<string, number[]>();
  const out: number[] = [];
  cs.forEach((c, i) => {
    if (c.dof !== 'hinge') {
      out.push(-1);
      return;
    }
    const a = unit(c.axis);
    const foot = sub(c.p, mulS(a, dot(c.p, a)));
    const q = foot.map(v => Math.floor(v / 4));
    let hit = -1;
    for (let x = -1; x <= 1 && hit < 0; x++)
      for (let y = -1; y <= 1 && hit < 0; y++)
        for (let z = -1; z <= 1 && hit < 0; z++)
          for (const k of grid.get(`${q[0] + x},${q[1] + y},${q[2] + z}`) ?? [])
            if (coaxial(reps[k].p, reps[k].a, c.p, a)) {
              hit = k;
              break;
            }
    if (hit < 0) {
      hit = reps.length;
      reps.push({ p: c.p, a, i });
      const k = q.join(',');
      (grid.get(k) ?? grid.set(k, []).get(k)!).push(hit);
    }
    out.push(reps[hit].i);
  });
  return out.map(v => v);
}

/**
 * Instantaneous mobility of a hinged structure. Each closed loop of bodies must return to where it
 * started, which gives six linear equations on the joint rates. Joints whose rate is zero in every
 * solution cannot move, so the bodies they join are rigid.
 */
export function mobilityLocks(
  hinges: { bodies: number[]; p: V3; axis: V3 }[],
  balls: { a: number; b: number; p: V3 }[],
  limit = 420,
): [number, number][] {
  interface Edge {
    a: number;
    b: number;
    tw: number[][];
    col: number;
  }
  const E: Edge[] = [];
  const S = 1 / 40;
  const twist = (p: V3, u: V3) => {
    const m = cross(mulS(p, S), u);
    return [u[0], u[1], u[2], m[0], m[1], m[2]];
  };
  // rates are counted from a body that is held in other places too: a pin that only passes through turns freely, and measured
  // against it nothing on its line would ever seem to be locked
  const uses = new Map<number, number>();
  for (const x of [...hinges.flatMap(h => h.bodies), ...balls.flatMap(b => [b.a, b.b])]) uses.set(x, (uses.get(x) ?? 0) + 1);
  for (const h of hinges) {
    const hub = h.bodies.reduce((m, x) => (uses.get(x)! > uses.get(m)! ? x : m));
    for (const x of h.bodies) if (x !== hub) E.push({ a: hub, b: x, tw: [twist(h.p, unit(h.axis))], col: 0 });
  }
  for (const b of balls) E.push({ a: b.a, b: b.b, tw: [twist(b.p, [1, 0, 0]), twist(b.p, [0, 1, 0]), twist(b.p, [0, 0, 1])], col: 0 });
  const adj = new Map<number, number[]>();
  E.forEach((e, i) => {
    for (const x of [e.a, e.b]) (adj.get(x) ?? adj.set(x, []).get(x)!).push(i);
  });
  // joints outside every loop always move freely: strip them (Tarjan bridges)
  const num = new Map<number, number>(),
    low = new Map<number, number>();
  const bridge = new Set<number>();
  let t = 0;
  for (const s of adj.keys()) {
    if (num.has(s)) continue;
    const st: [number, number, number][] = [[s, -1, 0]];
    num.set(s, t);
    low.set(s, t++);
    while (st.length) {
      const f = st[st.length - 1];
      const l = adj.get(f[0])!;
      if (f[2] < l.length) {
        const ei = l[f[2]++];
        if (ei === f[1]) continue;
        const e = E[ei];
        const y = e.a === f[0] ? e.b : e.a;
        if (num.has(y)) low.set(f[0], Math.min(low.get(f[0])!, num.get(y)!));
        else {
          num.set(y, t);
          low.set(y, t++);
          st.push([y, ei, 0]);
        }
      } else {
        st.pop();
        if (st.length) {
          const p = st[st.length - 1][0];
          low.set(p, Math.min(low.get(p)!, low.get(f[0])!));
          if (low.get(f[0])! > num.get(p)!) bridge.add(f[1]);
        }
      }
    }
  }
  const live = E.map((_, i) => i).filter(i => !bridge.has(i));
  const out: [number, number][] = [];
  const done = new Set<number>();
  for (const s0 of live) {
    if (done.has(s0)) continue;
    const comp: number[] = [];
    const q = [E[s0].a];
    const par = new Map<number, { e: number; from: number }>();
    par.set(q[0], { e: -1, from: -1 });
    const tree = new Set<number>();
    while (q.length) {
      const x = q.shift()!;
      for (const ei of adj.get(x)!) {
        if (bridge.has(ei) || done.has(ei)) continue;
        done.add(ei);
        comp.push(ei);
        const e = E[ei];
        const y = e.a === x ? e.b : e.a;
        if (!par.has(y)) {
          par.set(y, { e: ei, from: x });
          tree.add(ei);
          q.push(y);
        }
      }
    }
    let n = 0;
    for (const i of comp) {
      E[i].col = n;
      n += E[i].tw.length;
    }
    if (n > limit) continue;
    const path = (x: number) => {
      const l: [number, number][] = [];
      for (let p = par.get(x)!; p.e >= 0; x = p.from, p = par.get(x)!) l.push([p.e, E[p.e].b === x ? 1 : -1]);
      return l;
    };
    // incremental elimination keeps the matrix at most n rows
    const rows: { r: Float64Array; p: number }[] = [];
    for (const ei of comp) {
      if (tree.has(ei)) continue;
      const C = Array.from({ length: 6 }, () => new Float64Array(n));
      const put = (i: number, s: number) =>
        E[i].tw.forEach((w, k) => {
          for (let a = 0; a < 6; a++) C[a][E[i].col + k] += s * w[a];
        });
      for (const [i, s] of path(E[ei].a)) put(i, s);
      put(ei, 1);
      for (const [i, s] of path(E[ei].b)) put(i, -s);
      for (const r of C) {
        for (const b of rows) {
          const f = r[b.p];
          if (f) for (let j = 0; j < n; j++) r[j] -= f * b.r[j];
        }
        let p = 0;
        for (let j = 1; j < n; j++) if (Math.abs(r[j]) > Math.abs(r[p])) p = j;
        if (Math.abs(r[p]) < 0.02) continue;
        const d = r[p];
        for (let j = 0; j < n; j++) r[j] /= d;
        for (const b of rows) {
          const f = b.r[p];
          if (f) for (let j = 0; j < n; j++) b.r[j] -= f * r[j];
        }
        rows.push({ r, p });
      }
    }
    const pivot = new Map(rows.map(r => [r.p, r.r]));
    const fixed = (c: number) => {
      const r = pivot.get(c);
      if (!r) return false;
      for (let j = 0; j < n; j++) if (j !== c && !pivot.has(j) && Math.abs(r[j]) > 1e-3) return false;
      return true;
    };
    for (const i of comp) if (E[i].tw.every((_, k) => fixed(E[i].col + k))) out.push([E[i].a, E[i].b]);
  }
  return out;
}

export function gearAxis(p: Placed): { c: V3; a: V3; half: number } {
  const bb = p.def.bb;
  const holes = p.def.con.filter(c => c.k === 'c' && (c.s ?? []).some(s => s[0] === 'A' || s[1] > 12));
  const con = holes.sort((a, b) => Math.hypot(...mid(a)) - Math.hypot(...mid(b)))[0];
  const axis = con?.a ?? [0, 0, 1];
  const c: V3 = [(bb[0] + bb[3]) / 2, (bb[1] + bb[4]) / 2, (bb[2] + bb[5]) / 2];
  const ax = [0, 1, 2].reduce((m, i) => (Math.abs(axis[i]) > Math.abs(axis[m]) ? i : m), 0);
  // the rotation axis passes through the hole, not necessarily the bounding box centre
  if (con) for (let i = 0; i < 3; i++) if (i !== ax) c[i] = con.p[i];
  return { c: xf(p.m, c), a: xd(p.m, axis), half: (bb[ax + 3] - bb[ax]) / 2 };
}
const mid = (c: { p: V3; a: V3; len: number }): V3 => add(c.p, mulS(c.a, c.len / 2));

const halves = new WeakMap<PartDef, { def: PartDef; m: Mat }[]>();
/** the two forks and the cross of a universal joint as parts of their own, with the mass of the whole shared out among them */
function halvesOf(d: PartDef): { def: PartDef; m: Mat }[] {
  let h = halves.get(d);
  if (!h) {
    const sum = d.pieces!.reduce((s, p) => s + p.def.mass, 0);
    const at = (p: { def: PartDef; m: Mat }) => xf(p.m, mulS(add(p.def.bb.slice(0, 3) as V3, p.def.bb.slice(3) as V3), 0.5))[2];
    h = d
      .pieces!.map(p => ({ def: { ...p.def, mass: (p.def.mass * d.mass) / sum, role: { cardan: true as const } }, m: p.m }))
      .sort((a, b) => at(b) - at(a)); // fork on the +z side, cross, fork on the -z side
    halves.set(d, h);
  }
  return h;
}
/** Universal joints come as one part, but their two forks turn with different shafts. */
function openJoints(ps: Placed[], conns: Connection[]) {
  const joints: { a: number; b: number; p: V3; axis: V3 }[] = [];
  const far = new Map<number, number>();
  if (!ps.some(p => p.def.role.cardan && p.def.pieces)) return { ps, conns, joints };
  const by = new Map(ps.map(p => [p.id, p]));
  const out = ps.flatMap(p => {
    if (!p.def.role.cardan || !p.def.pieces) return [p];
    const [f, x, g] = halvesOf(p.def).map((h, k) => ({ id: k ? pieceId(p.id, k) : p.id, def: h.def, m: mul(p.m, h.m) }));
    joints.push({ a: f.id, b: g.id, p: xf(p.m, [0, 0, 0]), axis: xd(p.m, [0, 0, 1]) });
    far.set(p.id, g.id);
    return [f, x, g];
  });
  const end = (id: number, ci: number) => {
    const c = far.has(id) ? by.get(id)!.def.con[ci] : null;
    return c && c.p[2] + (c.a[2] * c.len) / 2 < 0 ? far.get(id)! : id;
  };
  return {
    ps: out,
    joints,
    conns: conns.map(c => (far.has(c.a) || far.has(c.b) ? { ...c, a: end(c.a, c.ca), b: end(c.b, c.cb) } : c)),
  };
}
/** the two eyes of a shock absorber that is held at both ends */
function eyes(p: Placed, cs: Connection[]) {
  const q = cs.map(c => ({ c, o: c.a === p.id ? c.b : c.a }));
  if (q.length < 2) return null;
  const f = q[0];
  const g = q.slice(1).sort((x, y) => norm(sub(y.c.p, f.c.p)) - norm(sub(x.c.p, f.c.p)))[0];
  return norm(sub(g.c.p, f.c.p)) < 30 || g.o === f.o ? null : { f, g };
}

export function assemble(all: Placed[], given: Connection[], whole = new Set<number>()): Mechanism {
  // links of tracks and the pistons of an engine follow the wheels and cranks that move them; no island holds them
  const loops = findLoops(all, given),
    picked = pickPistons(all);
  const led = new Set([...loops.flat(2), ...picked.flatMap(k => [k.rod, k.piston])].map(p => p.id));
  const free0 = led.size ? given.filter(c => !led.has(c.a) && !led.has(c.b)) : given;
  const rams = openRams(led.size ? all.filter(p => !led.has(p.id)) : all, free0, whole);
  const jointed = openJoints(rams.ps, rams.conns),
    joints = jointed.joints;
  let { ps, conns } = jointed;
  // a shock absorber in pieces is one part here, as long as each of its two ends holds something else
  const shocks = new Map<number, { s: OpenShock; /** the end that holds the rod */ rod: 0 | 1 }>(),
    held = new Map<number, NonNullable<ReturnType<typeof eyes>>>();
  for (const s of openShocks(ps, conns)) {
    const id = s.tube.id;
    const own = new Set([s.tube, s.rod, ...s.coils].map(p => p.id));
    const outside = conns.filter(c => own.has(c.a) !== own.has(c.b));
    const at = (p: Placed) => outside.filter(c => c.a === p.id || c.b === p.id).map(c => c.p);
    const as = (c: Connection) => ({ ...c, a: own.has(c.a) ? id : c.a, b: own.has(c.b) ? id : c.b });
    const e = at(s.tube).length && at(s.rod).length ? eyes(s.tube, outside.map(as)) : null;
    if (!e || at(s.rod).includes(e.f.c.p) === at(s.rod).includes(e.g.c.p)) continue;
    shocks.set(id, { s, rod: at(s.rod).includes(e.f.c.p) ? 0 : 1 });
    held.set(id, e);
    ps = ps.filter(p => p === s.tube || !own.has(p.id));
    conns = conns.flatMap(c => (own.has(c.a) && own.has(c.b) ? [] : own.has(c.a) || own.has(c.b) ? [as(c)] : [c]));
  }
  const ix = new Map(ps.map((p, i) => [p.id, i]));
  const U = new Union(ps.length);
  const link = conns.filter(c => ix.has(c.a) && ix.has(c.b));
  // a shock absorber that has come loose at one end is a part like any other
  for (const p of ps)
    if (p.def.role.spring) {
      const e = eyes(
        p,
        link.filter(c => c.a === p.id || c.b === p.id),
      );
      if (e) held.set(p.id, e);
    }
  const springs = ps.map(p => held.has(p.id));
  for (const q of joints) U.join(ix.get(q.a)!, ix.get(pieceId(q.a, 1))!); // the cross goes with the first fork
  const turning = [...joints, ...link.filter(c => c.kind === 'cv').map(c => ({ a: c.a, b: c.b, p: c.p, axis: null as V3 | null }))];
  const solid = link.filter(c => c.kind !== 'cv' && !springs[ix.get(c.a)!] && !springs[ix.get(c.b)!]);
  for (const c of solid) if (c.dof === 'fixed') U.join(ix.get(c.a)!, ix.get(c.b)!);
  const free = solid.filter(c => c.dof !== 'fixed');
  const line = hingeLines(free);
  // Hinges that share a line couple every body on it. Two bodies sharing two lines cannot move
  // against each other; everything else is decided by the mobility of the closed loops.
  const clusters = () => {
    const P = new Map<string, number[]>();
    const root = new Map<string, string>();
    const f = (k: string): string => {
      let r = root.get(k)!;
      while (r !== root.get(r)!) r = root.get(r)!;
      root.set(k, r);
      return r;
    };
    free.forEach((c, i) => {
      if (c.dof !== 'hinge') return;
      const a = U.find(ix.get(c.a)!) + '|' + line[i],
        b = U.find(ix.get(c.b)!) + '|' + line[i];
      for (const k of [a, b]) if (!root.has(k)) root.set(k, k);
      if (a !== b) root.set(f(a), f(b));
    });
    for (const k of root.keys()) {
      const r = f(k);
      (P.get(r) ?? P.set(r, []).get(r)!).push(Number(k.split('|')[0]));
    }
    return [...P].map(([k, bodies]) => ({ line: Number(k.split('|')[1]), bodies })).filter(c => c.bodies.length > 1);
  };
  // what two shared lines hold stays held whatever else is joined, so a large machine need not start over after every find
  const many = ps.length > 900;
  for (let again = true; again;) {
    again = false;
    let cl = clusters();
    const seen = new Map<string, number>();
    for (const c of cl)
      for (let i = 0; i < c.bodies.length && (many || !again); i++)
        for (let j = i + 1; j < c.bodies.length; j++) {
          const a = Math.min(c.bodies[i], c.bodies[j]),
            b = Math.max(c.bodies[i], c.bodies[j]);
          const k = a + ':' + b;
          if (seen.has(k)) {
            U.join(a, b);
            again = true;
            if (many) continue;
            break;
          }
          seen.set(k, c.line);
        }
    if (again) continue;
    const balls = free
      .map((c, i) => ({ c, i, a: U.find(ix.get(c.a)!), b: U.find(ix.get(c.b)!) }))
      .filter(q => q.c.dof === 'ball' && q.a !== q.b);
    for (const q of mobilityLocks(
      cl.map(c => ({ bodies: c.bodies, p: free[line.indexOf(c.line)].p, axis: free[line.indexOf(c.line)].axis })),
      balls.map(q => ({ a: q.a, b: q.b, p: q.c.p })),
    ))
      if (U.join(q[0], q[1])) again = true;
  }
  // a plain pin or axle that only holds other parts together turns with the part that grips it most
  {
    const groups = new Map<number, number[]>();
    ps.forEach((_, i) => {
      const r = U.find(i);
      (groups.get(r) ?? groups.set(r, []).get(r)!).push(i);
    });
    const by = new Map<number, Connection[]>();
    for (const c of free) {
      const a = U.find(ix.get(c.a)!),
        b = U.find(ix.get(c.b)!);
      if (a === b) continue;
      for (const x of [a, b]) (by.get(x) ?? by.set(x, []).get(x)!).push(c);
    }
    const plain = (g: number[]) =>
      g.every(i => {
        const r = ps[i].def.role;
        return !r.gear && !r.wheel && !r.motor && (r.pin || r.bush || r.axle);
      });
    const mass = (g: number[]) => g.reduce((s, i) => s + ps[i].def.mass, 0);
    for (const [r, g] of groups) {
      const cs = by.get(r);
      if (!cs || U.find(r) !== r || !plain(g) || cs.some(c => c.kind === 'motor')) continue;
      // the ball of a ball pin sits on the line the pin turns about, so its turning makes no difference either
      const own = cs.find(c => c.dof === 'hinge');
      if (!own || cs.some(c => c.dof !== 'hinge' && (c.kind !== 'ball' || norm(cross(sub(c.p, own.p), own.axis)) > 0.5))) continue;
      let best = -1,
        bs = -1;
      for (const c of cs) {
        if (c.dof !== 'hinge') continue;
        const o = U.find(ix.get(U.find(ix.get(c.a)!) === r ? c.b : c.a)!);
        if (o === r || plain(groups.get(o) ?? [o])) continue;
        const s = (c.friction ? 1e6 : 0) + mass(groups.get(o) ?? [o]);
        if (s > bs) {
          bs = s;
          best = o;
        }
      }
      if (best >= 0) {
        const m = [...(groups.get(best) ?? []), ...g];
        U.join(best, r);
        groups.set(U.find(r), m);
      }
    }
    // A tile or a small rim that weighs less than half a gram sits on its pin with thousands of times the grip that its weight could
    // overcome, so it stays where it was put. Wheels that can touch the ground are left free.
    const low = Math.max(...ps.map(p => aabb(p.m, p.def.bb)[4]));
    const idle = (g: number[]) =>
      mass(g) < 0.5 &&
      g.every(i => {
        const { gear, motor, tread, sprocket, ring, cardan, wheel } = ps[i].def.role;
        return !gear && !motor && !tread && !sprocket && !ring && !cardan && !(wheel && low - aabb(ps[i].m, ps[i].def.bb)[4] < 20);
      });
    for (const [r, g] of groups) {
      const cs = by.get(r);
      if (!cs || U.find(r) !== r || !idle(g)) continue;
      const to = new Set(cs.map(c => U.find(ix.get(U.find(ix.get(c.a)!) === r ? c.b : c.a)!)));
      // without friction only what is round about its pin: nobody sees it turn, and nothing makes it
      const round = (c: Connection) =>
        g.every(i => !ps[i].def.role.wheel && norm(cross(sub(xf(ps[i].m, ps[i].def.com), c.p), unit(c.axis))) < 2);
      if (to.size === 1 && !to.has(r) && cs.every(c => c.dof === 'hinge' && c.kind !== 'motor' && (c.friction || round(c))))
        U.join([...to][0], r);
    }
  }
  const roots = new Map<number, number>();
  const islands: Island[] = [];
  const islandOf = new Map<number, number>();
  ps.forEach((p, i) => {
    if (springs[i]) return;
    const r = U.find(i);
    let k = roots.get(r);
    if (k === undefined) {
      k = islands.length;
      roots.set(r, k);
      islands.push({ id: k, parts: [], mass: 0, com: [0, 0, 0] });
    }
    islands[k].parts.push(p);
    islandOf.set(p.id, k);
  });
  for (const s of islands) {
    let c: V3 = [0, 0, 0];
    for (const p of s.parts) {
      s.mass += p.def.mass;
      c = add(c, mulS(xf(p.m, p.def.com), p.def.mass));
    }
    s.com = mulS(c, 1 / s.mass);
  }

  const hinges: Hinge[] = [];
  const balls: BallJoint[] = [];
  const pair = new Map<string, Connection[]>();
  for (const c of free) {
    const a = islandOf.get(c.a)!,
      b = islandOf.get(c.b)!;
    if (a === b) continue;
    const k = a < b ? a + ':' + b : b + ':' + a;
    (pair.get(k) ?? pair.set(k, []).get(k)!).push(c);
  }
  for (const [k, l] of pair) {
    const [a, b] = k.split(':').map(Number);
    const h = l.filter(c => c.dof === 'hinge'),
      s = l.filter(c => c.dof === 'ball');
    if (h.length) {
      const c = h[0];
      let lo = 0,
        hi = 0;
      for (const q of h) {
        const t = dot(sub(q.p, c.p), c.axis);
        lo = Math.min(lo, t);
        hi = Math.max(hi, t);
      }
      const m = h.find(q => q.kind === 'motor');
      const H: Hinge = {
        id: hinges.length,
        a,
        b,
        axis: unit(c.axis),
        p: add(c.p, mulS(c.axis, (lo + hi) / 2)),
        friction: h.reduce((q, e) => q + (e.friction ? (FRICTION[e.kind] ?? 0) : 0), 0),
        conns: h,
      };
      if (m) {
        const mb = ps[ix.get(m.b)!].def.role.motor ? m.b : m.a;
        const mp = ps[ix.get(mb)!];
        const face = xd(mp.m, mp.def.con[m.b === mb ? m.cb : m.ca].a);
        H.motor = { brick: mb, sign: ((islandOf.get(mb) === a ? 1 : -1) * (dot(face, H.axis) < 0 ? -1 : 1)) as 1 | -1 };
      }
      hinges.push(H);
    } else if (s.length === 2)
      hinges.push({
        id: hinges.length,
        a,
        b,
        p: mulS(add(s[0].p, s[1].p), 0.5),
        axis: unit(sub(s[1].p, s[0].p)),
        friction: FRICTION.ball,
        conns: s,
      });
    else balls.push({ a, b, p: s[0].p, conns: s });
  }
  const spr: Spring[] = [];
  for (const [id, { f, g }] of held) {
    const open = shocks.get(id),
      s = open?.s;
    const sp = s?.spring ?? ps[ix.get(id)!].def.role.spring!;
    const a = islandOf.get(f.o),
      b = islandOf.get(g.o);
    if (a === undefined || b === undefined) continue; // one shock absorber hung on another
    const most = norm(sub(g.c.p, f.c.p)) + (s?.pressed ?? 0);
    const more = open && [{ id: open.s.rod.id, end: open.rod }, ...open.s.coils.map(p => ({ id: p.id, end: 2 as const }))];
    spr.push({
      part: id,
      a,
      b,
      pa: f.c.p,
      pb: g.c.p,
      k: sp.k,
      c: sp.c,
      rest: most + sp.preload,
      least: most - sp.travel,
      most,
      ...(more ? { more } : {}),
    });
  }
  const mainHinges = hinges.length;
  const at = new Map<number, Hinge[]>();
  for (const h of hinges) for (const i of [h.a, h.b]) (at.get(i) ?? at.set(i, []).get(i)!).push(h);
  const rate = (i: number, from: number, p: V3, a: V3): Row | null => relRate(i, from, p, a, hinges, at);
  const { rams: moved, rigid } = findRams(all, rams.open, islandOf, i => islands[i].mass, hinges, rate);
  if (rigid.length) return assemble(all, given, new Set([...whole, ...rigid]));
  const { struts, couplings, loose } = shafts(
    turning.map(q => ({ a: islandOf.get(q.a)!, b: islandOf.get(q.b)!, p: q.p })),
    islands,
    hinges,
    new Set([...balls.flatMap(b => [b.a, b.b]), ...spr.flatMap(b => [b.a, b.b])]),
  );
  for (const q of loose) balls.push({ a: q.a, b: q.b, p: q.p, conns: [] });
  // a steering link that hangs between two balls only keeps them at one distance
  const joined = new Set([
    ...hinges.flatMap(h => [h.a, h.b]),
    ...spr.flatMap(h => [h.a, h.b]),
    ...struts.flatMap(h => [h.a, h.b]),
    ...turning.flatMap(q => [islandOf.get(q.a)!, islandOf.get(q.b)!]),
  ]);
  for (const { id } of islands) {
    const l = balls.filter(q => q.a === id || q.b === id);
    if (joined.has(id) || l.length !== 2 || norm(sub(l[1].p, l[0].p)) < 10) continue;
    const [a, b] = l.map(q => (q.a === id ? q.b : q.a));
    if (a === b || struts.some(q => q.rod && (q.island === a || q.island === b))) continue;
    struts.push({ island: id, a, b, pa: l[0].p, pb: l[1].p, terms: [], rod: true });
    for (const q of l) balls.splice(balls.indexOf(q), 1);
  }

  const { meshes, unresolved } = findMeshes(ps, islandOf, hinges);
  const { belts, rows, still } = findBelts(loops, ps, islandOf, hinges, gearAxis, rate, i => islands[i].mass);
  const { pistons, still: idle } = findPistons(picked, ps, islandOf, hinges, rate);
  const shifts = findShifts(ps, islandOf, gearAxis, rate);
  couplings.push(...moved.flatMap(r => r.rows), ...rows);
  // what follows nothing stays where it was built
  for (const { parts, to } of [...still, ...idle]) {
    const id = to ?? islands.length;
    const i = (islands[id] ??= { id, parts: [], mass: 0, com: [0, 0, 0] });
    for (const p of parts) {
      islandOf.set(p.id, id);
      i.parts.push(p);
      i.com = mulS(add(mulS(i.com, i.mass), mulS(xf(p.m, p.def.com), p.def.mass)), 1 / (i.mass + p.def.mass));
      i.mass += p.def.mass;
    }
  }
  const C = new Union(islands.length);
  for (const h of hinges) C.join(h.a, h.b);
  for (const b of balls) C.join(b.a, b.b);
  for (const s of spr) C.join(s.a, s.b);
  for (const s of struts) {
    C.join(s.a, s.island);
    C.join(s.island, s.b);
  }
  const comp = new Map<number, number[]>();
  islands.forEach((_, i) => {
    const r = C.find(i);
    (comp.get(r) ?? comp.set(r, []).get(r)!).push(i);
  });
  return {
    islands,
    islandOf,
    hinges,
    balls,
    springs: spr,
    struts,
    couplings,
    loops: lineLoops(hinges.slice(0, mainHinges)),
    meshes,
    unresolved,
    components: [...comp.values()].sort(
      (a, b) => b.reduce((s, i) => s + islands[i].parts.length, 0) - a.reduce((s, i) => s + islands[i].parts.length, 0),
    ),
    rams: moved,
    belts,
    pistons,
    shifts,
  };
}

/**
 * Universal and CV joints hand rotation on from shaft to shaft. A shaft that hangs only between two of them becomes a strut.
 * Both kinds are taken as running evenly: at 20 degrees a real universal joint runs up to 2 degrees ahead and behind twice a turn.
 */
function shafts(joints: { a: number; b: number; p: V3 }[], islands: Island[], hinges: Hinge[], busy: Set<number>) {
  const struts: Strut[] = [];
  const couplings: [number, number][][] = [];
  const loose: { a: number; b: number; p: V3 }[] = [];
  const by = new Map<number, Hinge[]>();
  for (const h of hinges) for (const i of [h.a, h.b]) (by.get(i) ?? by.set(i, []).get(i)!).push(h);
  const live = joints.filter(q => q.a !== q.b);
  const at = new Map<number, typeof live>();
  for (const q of live) for (const i of [q.a, q.b]) (at.get(i) ?? at.set(i, []).get(i)!).push(q);
  /** how island i turns about the line through p along dir, seen from the heaviest body that bears it */
  const turn = (i: number, p: V3, dir: V3): { ground: number; terms: [number, number][] } | null => {
    let best: { ground: number; terms: [number, number][] } | null = null;
    for (const h of by.get(i) ?? []) {
      if (norm(cross(sub(p, h.p), h.axis)) > 3 || Math.abs(dot(h.axis, dir)) < 0.5) continue;
      const a = mulS(h.axis, Math.sign(dot(h.axis, dir)));
      const seen = new Set([i]);
      const todo = [i];
      while (todo.length)
        for (const g of by.get(todo.pop()!) ?? [])
          for (const y of [g.a, g.b])
            if (!seen.has(y) && coaxial(h.p, h.axis, g.p, g.axis)) {
              seen.add(y);
              todo.push(y);
            }
      seen.delete(i);
      for (const y of seen) {
        if (best && islands[best.ground].mass >= islands[y].mass) continue;
        const terms = relRate(i, y, h.p, a, hinges, by);
        if (terms) best = { ground: y, terms };
      }
    }
    return best;
  };
  const used = new Set<(typeof live)[number]>();
  const hangs = (i: number) => !by.has(i) && !busy.has(i) && at.get(i)!.length === 2;
  for (const s of at.keys()) {
    if (!hangs(s)) continue;
    const [q, r] = at.get(s)!;
    const a = q.a === s ? q.b : q.a,
      b = r.a === s ? r.b : r.a;
    if (a === b || norm(sub(r.p, q.p)) < 10 || used.has(q) || used.has(r)) continue;
    const dir = unit(sub(r.p, q.p));
    const A = turn(a, q.p, dir),
      B = turn(b, r.p, dir);
    if (!A || !B) continue;
    used.add(q);
    used.add(r);
    struts.push({ island: s, a: A.ground, b: B.ground, pa: q.p, pb: r.p, terms: A.terms });
    couplings.push([...A.terms, ...B.terms.map(([h, c]): [number, number] => [h, -c])]);
  }
  for (const q of live) {
    if (used.has(q)) continue;
    const near = (i: number) => (by.get(i) ?? []).find(h => norm(cross(sub(q.p, h.p), h.axis)) <= 3)?.axis;
    const dir = near(q.a) ?? near(q.b);
    const A = dir && turn(q.a, q.p, dir),
      B = dir && turn(q.b, q.p, dir);
    if (A && B) couplings.push([...A.terms, ...B.terms.map(([h, c]): [number, number] => [h, -c])]);
    else loose.push(q); // nothing bears the shaft on one side: it dangles from the joint
  }
  return { struts, couplings, loose };
}
/** Three bodies on one line, each turning on the other two: the three rates add up to nothing. */
function lineLoops(hinges: Hinge[]): [number, number][][] {
  const out: [number, number][][] = [];
  const left = new Set(hinges);
  for (const h of hinges) {
    if (!left.delete(h)) continue;
    const line = [h, ...[...left].filter(g => coaxial(h.p, h.axis, g.p, g.axis))];
    for (const g of line) left.delete(g);
    if (line.length < 3) continue;
    // rate of each body against the first one of its group, along the tree of hinges
    const rate = new Map<number, [number, number][]>();
    for (const s of line) {
      if (rate.has(s.a) || rate.has(s.b)) continue;
      rate.set(s.a, []);
      for (let more = true; more;) {
        more = false;
        for (const g of line) {
          const k = Math.sign(dot(g.axis, h.axis));
          if (rate.has(g.a) && !rate.has(g.b)) rate.set(g.b, [...rate.get(g.a)!, [g.id, k]]);
          else if (rate.has(g.b) && !rate.has(g.a)) rate.set(g.a, [...rate.get(g.b)!, [g.id, -k]]);
          else continue;
          more = true;
        }
      }
    }
    for (const g of line) {
      const sum = new Map<number, number>([[g.id, Math.sign(dot(g.axis, h.axis))]]);
      for (const [l, s] of [
        [rate.get(g.a)!, 1],
        [rate.get(g.b)!, -1],
      ] as const)
        for (const [i, c] of l) sum.set(i, (sum.get(i) ?? 0) + s * c);
      const t = [...sum].filter(e => e[1]);
      if (t.length) out.push(t);
    }
  }
  return out;
}

/** Rotation rate of island i relative to island h about a line, as a sum of hinge rates. */
function relRate(i: number, h: number, p: V3, a: V3, hinges: Hinge[], by: Map<number, Hinge[]>): [number, number][] | null {
  if (i === h) return [];
  const prev = new Map<number, { from: number; h: Hinge }>();
  const q = [h];
  prev.set(h, null as any);
  while (q.length) {
    const x = q.shift()!;
    for (const g of by.get(x) ?? []) {
      const y = g.a === x ? g.b : g.a;
      if (prev.has(y) || !coaxial(p, a, g.p, g.axis)) continue;
      prev.set(y, { from: x, h: g });
      if (y === i) {
        const t: [number, number][] = [];
        for (let z = i; z !== h;) {
          const e = prev.get(z)!;
          t.push([e.h.id, (e.h.b === z ? 1 : -1) * Math.sign(dot(a, e.h.axis))]);
          z = e.from;
        }
        return t;
      }
      q.push(y);
    }
  }
  return null;
}

/** pitch radius: nearly all LEGO gears are module 1 mm, so r = teeth / 2 mm = 1.25 LDU per tooth */
export const pitchR = (teeth: number, module = 1) => teeth * 1.25 * module;

function findMeshes(ps: Placed[], islandOf: Map<number, number>, hinges: Hinge[]) {
  const gs = ps
    .filter(p => p.def.role.gear)
    .map(p => ({ p, g: p.def.role.gear!, isl: islandOf.get(p.id)!, bb: aabb(p.m, p.def.bb), ...gearAxis(p) }));
  const by = new Map<number, Hinge[]>();
  for (const h of hinges) for (const i of [h.a, h.b]) (by.get(i) ?? by.set(i, []).get(i)!).push(h);
  const meshes: GearMesh[] = [];
  const unresolved: [number, number][] = [];
  for (let i = 0; i < gs.length; i++)
    for (let j = i + 1; j < gs.length; j++) {
      let A = gs[i],
        B = gs[j];
      if (A.isl === B.isl) continue;
      if (norm(sub(A.c, B.c)) > 160 || (A.g.module ?? 1) !== (B.g.module ?? 1)) continue;
      if (B.g.kind === 'worm') [A, B] = [B, A];
      const d = dot(A.a, B.a);
      const w = sub(B.c, A.c);
      let contact: V3 | null = null,
        tan: V3 | null = null;
      let rA = pitchR(A.g.teeth, A.g.module),
        rB = pitchR(B.g.teeth, B.g.module);
      let note = '';
      if (A.g.kind === 'worm') {
        if (B.g.kind === 'worm' || Math.abs(d) > 0.05) continue;
        const n = unit(cross(A.a, B.a));
        const gap = Math.abs(dot(w, n));
        if (Math.abs(gap - (rB + 10)) > 2.5) continue;
        if (Math.abs(dot(w, A.a)) > A.half + 4 || Math.abs(dot(w, B.a)) > B.half + 6) continue;
        // screw contact: thread advances one tooth per turn along the worm axis
        const r2 = mulS(n, -Math.sign(dot(w, n)) * rB);
        const vB = dot(cross(B.a, r2), A.a);
        contact = add(B.c, r2);
        const terms = solve(A, B, -1.25, vB);
        if (terms)
          meshes.push({
            a: A.p.id,
            b: B.p.id,
            terms,
            ratio: B.g.teeth,
            worm: true,
            p: contact,
            note: `worm to ${B.g.teeth}t (${B.g.teeth}:1, self-locking)`,
          });
        else unresolved.push([A.p.id, B.p.id]);
        continue;
      }
      if (Math.abs(d) > 0.999) {
        if (A.g.kind === 'bevel' || B.g.kind === 'bevel') continue;
        const ax = dot(w, A.a);
        const r = sub(w, mulS(A.a, ax));
        const dist = norm(r);
        if (Math.abs(dist - rA - rB) > 1.3 || Math.abs(ax) > A.half + B.half - 2) continue;
        const u = unit(r);
        contact = add(A.c, mulS(u, rA));
        tan = cross(A.a, u);
        note = `${A.g.teeth}t to ${B.g.teeth}t`;
      } else if (Math.abs(d) < 0.05) {
        const n = unit(cross(A.a, B.a));
        if (Math.abs(dot(w, n)) > 2.5) continue;
        const okKind = (k: string) => k === 'bevel' || k === 'double' || k === 'crown';
        if (!okKind(A.g.kind) && !okKind(B.g.kind)) continue;
        if (
          ![A, B].every(q => okKind(q.g.kind) || q.g.kind === 'spur') ||
          (A.g.kind === 'spur' && B.g.kind !== 'crown') ||
          (B.g.kind === 'spur' && A.g.kind !== 'crown')
        )
          continue;
        const ta = dot(w, A.a),
          tb = -dot(w, B.a); // apex = A.c + ta*A.a = B.c + tb*B.a
        const crown = A.g.kind === 'crown' || B.g.kind === 'crown';
        const tol = crown ? 6 : 3.2;
        // which way along its axle a gear shows its teeth to the other one, or 0 where they do not meet; the toothed
        // side of a differential is far from its middle, so the place of the other gear alone does not tell
        const meet = (G: (typeof gs)[0], t: number, r: number) => {
          if (!G.g.cone) return Math.abs(Math.abs(t) - r - Math.min(G.half, 6)) <= tol ? -Math.sign(t) : 0;
          const k = G.g.cone.find(k => Math.abs(dot(sub(xf(G.p.m, [0, 0, k.at + k.to * r]), G.c), G.a) - t) < tol);
          return k ? -k.to * Math.sign(dot(xd(G.p.m, [0, 0, 1]), G.a)) : 0;
        };
        const sa = meet(A, ta, rB),
          sb = meet(B, tb, rA);
        if (!sa || !sb) continue;
        const u = mulS(B.a, sb);
        contact = add(A.c, mulS(u, rA));
        tan = cross(A.a, u);
        note = `${A.g.teeth}t to ${B.g.teeth}t at right angles`;
        const rb = mulS(A.a, sa * rB);
        const terms = solve(A, B, rA, dot(cross(B.a, rb), tan));
        if (terms) meshes.push({ a: A.p.id, b: B.p.id, terms, ratio: B.g.teeth / A.g.teeth, worm: false, p: contact, note });
        else unresolved.push([A.p.id, B.p.id]);
        continue;
      } else continue;
      const terms = solve(A, B, rA, dot(cross(B.a, sub(contact!, add(B.c, mulS(B.a, dot(sub(contact!, B.c), B.a))))), tan!));
      if (terms) meshes.push({ a: A.p.id, b: B.p.id, terms, ratio: B.g.teeth / A.g.teeth, worm: false, p: contact!, note });
      else unresolved.push([A.p.id, B.p.id]);
    }
  /** surface speed of A equals surface speed of B, seen from a body that carries both axles */
  function solve(A: (typeof gs)[0], B: (typeof gs)[0], vA: number, vB: number): [number, number][] | null {
    const cand = new Set<number>([A.isl, B.isl]);
    for (const h of by.get(A.isl) ?? []) {
      cand.add(h.a);
      cand.add(h.b);
    }
    for (const h of by.get(B.isl) ?? []) {
      cand.add(h.a);
      cand.add(h.b);
    }
    for (const x of [...cand])
      for (const h of by.get(x) ?? []) {
        cand.add(h.a);
        cand.add(h.b);
      }
    let best: [number, number][] | null = null;
    for (const h of cand) {
      const a = relRate(A.isl, h, A.c, A.a, hinges, by);
      if (!a) continue;
      const b = relRate(B.isl, h, B.c, B.a, hinges, by);
      if (!b) continue;
      const m = new Map<number, number>();
      for (const [k, c] of a) m.set(k, (m.get(k) ?? 0) + c * vA);
      for (const [k, c] of b) m.set(k, (m.get(k) ?? 0) - c * vB);
      const t = [...m].filter(e => Math.abs(e[1]) > 1e-9);
      if (t.length && (!best || t.length < best.length)) best = t;
    }
    if (!best) return null;
    const s = Math.max(...best.map(e => Math.abs(e[1])));
    return best.map(e => [e[0], e[1] / s]);
  }
  return { meshes, unresolved };
}
