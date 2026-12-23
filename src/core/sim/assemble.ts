/**
 * Turns placed parts and their connections into a mechanism: rigid islands joined by hinges,
 * ball joints and springs, plus the gear meshes that couple the hinges.
 */
import type { Connection, Placed } from '../connect/connect.ts';
import { add, cross, dot, mulS, norm, sub, unit, xd, xf, aabb, type V3 } from '../math.ts';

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
  meshes: GearMesh[];
  /** gears that touch but share no carrier, so the mesh cannot be resolved */
  unresolved: [number, number][];
  /** independently floating groups of islands */
  components: number[][];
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
const coaxial = (p: V3, a: V3, q: V3, b: V3) => Math.abs(dot(a, b)) > 0.9994 && norm(cross(sub(q, p), a)) < 1.2;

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
  for (const h of hinges)
    for (let i = 1; i < h.bodies.length; i++) E.push({ a: h.bodies[0], b: h.bodies[i], tw: [twist(h.p, unit(h.axis))], col: 0 });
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

export function assemble(ps: Placed[], conns: Connection[]): Mechanism {
  const ix = new Map(ps.map((p, i) => [p.id, i]));
  const U = new Union(ps.length);
  const springs = ps.map(p => !!p.def.role.spring);
  const link = conns.filter(c => ix.has(c.a) && ix.has(c.b));
  const solid = link.filter(c => !springs[ix.get(c.a)!] && !springs[ix.get(c.b)!]);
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
  for (let again = true; again;) {
    again = false;
    let cl = clusters();
    const seen = new Map<string, number>();
    for (const c of cl)
      for (let i = 0; i < c.bodies.length && !again; i++)
        for (let j = i + 1; j < c.bodies.length; j++) {
          const a = Math.min(c.bodies[i], c.bodies[j]),
            b = Math.max(c.bodies[i], c.bodies[j]);
          const k = a + ':' + b;
          if (seen.has(k)) {
            U.join(a, b);
            again = true;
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
      if (!cs || U.find(r) !== r || !plain(g) || cs.some(c => c.kind === 'motor' || c.dof !== 'hinge')) continue;
      let best = -1,
        bs = -1;
      for (const c of cs) {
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
  ps.forEach((p, i) => {
    if (!springs[i]) return;
    const e = link.filter(c => c.a === p.id || c.b === p.id);
    if (e.length < 2) return;
    const q = e.map(c => ({ c, o: c.a === p.id ? c.b : c.a }));
    const f = q[0];
    const g = q.slice(1).sort((x, y) => norm(sub(y.c.p, f.c.p)) - norm(sub(x.c.p, f.c.p)))[0];
    if (norm(sub(g.c.p, f.c.p)) < 30) return;
    const sp = p.def.role.spring!;
    spr.push({
      part: p.id,
      a: islandOf.get(f.o)!,
      b: islandOf.get(g.o)!,
      pa: f.c.p,
      pb: g.c.p,
      k: sp.k,
      c: sp.c,
      rest: norm(sub(g.c.p, f.c.p)) + sp.preload,
    });
  });

  const { meshes, unresolved } = findMeshes(ps, islandOf, hinges);
  const C = new Union(islands.length);
  for (const h of hinges) C.join(h.a, h.b);
  for (const b of balls) C.join(b.a, b.b);
  for (const s of spr) C.join(s.a, s.b);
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
    meshes,
    unresolved,
    components: [...comp.values()].sort(
      (a, b) => b.reduce((s, i) => s + islands[i].parts.length, 0) - a.reduce((s, i) => s + islands[i].parts.length, 0),
    ),
  };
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

/** pitch radius: LEGO gears are module 1 mm, so r = teeth / 2 mm = 1.25 LDU per tooth */
export const pitchR = (teeth: number) => teeth * 1.25;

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
      if (norm(sub(A.c, B.c)) > 160) continue;
      if (B.g.kind === 'worm') [A, B] = [B, A];
      const d = dot(A.a, B.a);
      const w = sub(B.c, A.c);
      let contact: V3 | null = null,
        tan: V3 | null = null;
      let rA = pitchR(A.g.teeth),
        rB = pitchR(B.g.teeth);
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
        if (Math.abs(Math.abs(ta) - rB - Math.min(A.half, 6)) > tol || Math.abs(Math.abs(tb) - rA - Math.min(B.half, 6)) > tol) continue;
        const u = mulS(B.a, -Math.sign(tb));
        contact = add(A.c, mulS(u, rA));
        tan = cross(A.a, u);
        note = `${A.g.teeth}t to ${B.g.teeth}t at right angles`;
        const rb = mulS(A.a, -Math.sign(ta) * rB);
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
