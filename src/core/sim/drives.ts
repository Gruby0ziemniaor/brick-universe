/**
 * Four mechanisms of LEGO Technic that hinges and gears alone do not describe:
 *  - rams: linear actuators, whose screw makes them longer when their shaft turns, and pneumatic cylinders,
 *  - belts: chains and tracks that run around sprockets and give them one common speed,
 *  - pistons that follow a crankshaft,
 *  - driving rings that lock one of two loose gears to a shaft: the gears of a gearbox are changed with them.
 * All of them end up as equations between the speeds of hinges, the same kind that gears give, so a motor that turns an actuator
 * feels the weight of the boom, and an actuator that is not turned holds it.
 */
import type { Connection, Placed } from '../connect/connect.ts';
import type { PartDef, Piece } from '../parts/library.ts';
import type { RamSpec } from '../parts/roles.ts';
import { add, cross, dot, mul, mulS, norm, sub, unit, xd, xf, type Mat, type V3 } from '../math.ts';
import type { Hinge } from './assemble.ts';

/** pieces of a part that moves in itself get numbers below zero, so that they never meet those of real parts */
export const pieceId = (part: number, k: number) => -(part * 8 + k);
export const partOf = (id: number) => (id < 0 ? Math.floor(-id / 8) : id);
/** number of the piece that stands for the turning screw of an actuator; it is never drawn */
const SCREW = 7;

export type Row = [hinge: number, coef: number][];

// ---- rams ------------------------------------------------------------------------------------------------------------------

export interface Ram {
  part: number;
  spec: RamSpec;
  /** islands: the housing with its bracket, the screw with the gear that turns it, the rod */
  body: number;
  screw: number;
  rod: number;
  /** what the two ends are hinged to, and the centres of these hinges, LDU in the model frame */
  a: number;
  b: number;
  pa: V3;
  pb: V3;
  /** the hinge between a and b that the ram moves, and the sense in which b turns against a */
  main: number;
  sense: 1 | -1;
  at: V3;
  n: V3;
  /** hinge of the screw in the housing */
  turn: number;
  /** its two equations, whose numbers change while it moves */ rows: [Row, Row];
  /** angles of the main hinge at which the rod is all the way in or out, or the ram is in line with the hinge */
  lo: number;
  hi: number;
  /** what happens at these ends */ ends: [string, string];
}
export const isRodPiece = (p: Piece) => /Piston/.test(p.def.name);

const cut = new WeakMap<PartDef, { body: PartDef; screw: PartDef; rod: PartDef }>();
const cutOf = (d: PartDef) => {
  let c = cut.get(d);
  if (!c) {
    const { ram: _, ...role } = d.role;
    const base = { ...d, pieces: undefined, role };
    const e = d.role.ram!.eye;
    const u = d.role.ram!.axis;
    c = {
      body: { ...base, mass: d.mass * 0.6, com: mulS(u, e * 0.35) },
      screw: { ...base, mass: d.mass * 0.05, com: [0, 0, 0], box: [], role: { ...role, bush: true } },
      rod: { ...base, mass: d.mass * 0.35, com: mulS(u, e * 0.8), box: [] },
    };
    cut.set(d, c);
  }
  return c;
};
/** An actuator is one part, but its rod slides and its screw turns: three pieces take its place, each with the connectors it has. */
export function openRams(ps: Placed[], conns: Connection[], whole: Set<number>) {
  const by = new Map(ps.map(p => [p.id, p]));
  const open = new Set(ps.filter(p => p.def.role.ram && !whole.has(p.id)).map(p => p.id));
  if (!open.size) return { ps, conns, open };
  const out = ps.flatMap(p => {
    if (!open.has(p.id)) return [p];
    const c = cutOf(p.def);
    return [
      { id: p.id, def: c.body, m: p.m },
      { id: pieceId(p.id, SCREW), def: c.screw, m: p.m },
      { id: pieceId(p.id, 1), def: c.rod, m: p.m },
    ];
  });
  const end = (id: number, ci: number) => {
    if (!open.has(id)) return id;
    const d = by.get(id)!.def,
      c = d.con[ci],
      r = d.role.ram!;
    const t = dot(c.p, r.axis);
    const along = Math.abs(dot(c.a, r.axis)) > 0.99;
    if (!along && t > r.eye - 25) return pieceId(id, 1);
    const off = norm(sub(c.p, mulS(r.axis, t)));
    if (along && off < 0.5 && t < 40 && (c.s ?? []).some(s => s[0] === 'A') && !r.air) return pieceId(id, SCREW);
    return id;
  };
  return {
    ps: out,
    open,
    conns: conns.map(c => (open.has(c.a) || open.has(c.b) ? { ...c, a: end(c.a, c.ca), b: end(c.b, c.cb) } : c)),
  };
}

/** length of a ram, and how it and its direction change with the angle of the hinge it moves */
export function ramAt(r: Pick<Ram, 'pa' | 'pb' | 'at' | 'n'>, angle: number) {
  const rot = (v: V3): V3 => {
    const c = Math.cos(angle),
      s = Math.sin(angle);
    return add(add(mulS(v, c), mulS(cross(r.n, v), s)), mulS(r.n, dot(r.n, v) * (1 - c)));
  };
  const q = rot(sub(r.pb, r.at));
  const w = sub(add(r.at, q), r.pa);
  const L = norm(w),
    u = mulS(w, 1 / L);
  const v = cross(r.n, q);
  return { L, dL: dot(u, v), swing: dot(cross(u, v), r.n) / L };
}
/** lever arm below which a ram no longer moves its hinge, LDU */
const DEAD = 4;
/** puts the numbers of the present angle into the two equations of the ram; tells whether they have changed noticeably */
export function tuneRam(r: Ram, hingeAngle: number): boolean {
  const { dL, swing } = ramAt(r, hingeAngle * r.sense);
  const arm = Math.sign(dL || 1) * Math.max(DEAD, Math.abs(dL));
  const row = r.rows[0],
    k = r.spec.lead / arm;
  if (Math.abs(row[0][1] - k) < Math.abs(k) * 0.004) return false;
  row[0][1] = k;
  row[1][1] = -r.sense;
  r.rows[1][0][1] = -swing * r.sense;
  return true;
}

/**
 * Finds what each opened actuator moves. Adds the hinge of its screw. Those that are not held between two bodies with one common
 * hinge come back in `rigid`: they keep their length.
 */
export function findRams(
  parts: Placed[],
  open: Set<number>,
  islandOf: Map<number, number>,
  mass: (island: number) => number,
  hinges: Hinge[],
  rate: (island: number, seenFrom: number, p: V3, a: V3) => Row | null,
): { rams: Ram[]; rigid: number[] } {
  const at = new Map<number, Hinge[]>();
  for (const h of hinges) for (const i of [h.a, h.b]) (at.get(i) ?? at.set(i, []).get(i)!).push(h);
  const rams: Ram[] = [],
    rigid: number[] = [];
  for (const p of parts) {
    if (!open.has(p.id)) continue;
    const spec = p.def.role.ram!;
    const body = islandOf.get(p.id)!,
      screw = islandOf.get(pieceId(p.id, SCREW))!,
      rod = islandOf.get(pieceId(p.id, 1))!;
    const u = unit(xd(p.m, spec.axis)),
      o = xf(p.m, [0, 0, 0]);
    const own = new Set([body, screw, rod]);
    // the heaviest body on the line of this end: often there is only a driven axle between it and the actuator
    const holder = (i: number, end: V3) => {
      let best: { h: Hinge; o: number } | undefined;
      for (const h of at.get(i) ?? []) {
        if (Math.abs(dot(h.axis, u)) > 0.05) continue;
        const q = add(h.p, mulS(h.axis, dot(sub(end, h.p), h.axis)));
        if (norm(sub(q, end)) > 75) continue;
        const seen = new Set([i]),
          todo = [i];
        while (todo.length) {
          const x = todo.pop()!;
          for (const g of at.get(x) ?? []) {
            const y = g.a === x ? g.b : g.a;
            if (seen.has(y) || own.has(y) || norm(cross(g.axis, h.axis)) > 0.02 || norm(cross(sub(g.p, h.p), h.axis)) > 0.5) continue;
            seen.add(y);
            todo.push(y);
            if (!best || mass(y) > mass(best.o)) best = { h, o: y };
          }
        }
      }
      return best;
    };
    const eye = add(o, mulS(u, spec.eye));
    const A = own.size === 3 ? holder(body, o) : undefined,
      B = own.size === 3 ? holder(rod, eye) : undefined;
    const main = A && B && A.o !== B.o ? hinges.find(h => (h.a === A.o && h.b === B.o) || (h.a === B.o && h.b === A.o)) : undefined;
    if (!A || !B || !main || Math.abs(dot(main.axis, A.h.axis)) < 0.999 || Math.abs(dot(main.axis, B.h.axis)) < 0.999) {
      rigid.push(p.id);
      continue;
    }
    const n = main.axis;
    // both ends in one plane with the hinge
    const flat = (q: V3) => add(q, mulS(n, dot(sub(main.p, q), n)));
    const pa = flat(A.h.p),
      pb = flat(B.h.p);
    if (norm(sub(pa, main.p)) < 8 || norm(sub(pb, main.p)) < 8) {
      rigid.push(p.id);
      continue;
    }
    const base = rate(body, A.o, pa, n);
    if (!base) {
      rigid.push(p.id);
      continue;
    }
    const turn: Hinge = { id: hinges.length, a: body, b: screw, p: o, axis: u, friction: 0, conns: [] };
    if (spec.air) turn.motor = { brick: p.id, sign: 1 };
    hinges.push(turn);
    const r: Ram = {
      part: p.id,
      spec,
      body,
      screw,
      rod,
      a: A.o,
      b: B.o,
      pa,
      pb,
      main: main.id,
      sense: main.b === B.o ? 1 : -1,
      at: main.p,
      n,
      turn: turn.id,
      rows: [
        [
          [turn.id, 0],
          [main.id, 1],
        ],
        [[main.id, 0], ...base],
      ],
      lo: -Infinity,
      hi: Infinity,
      ends: ['', ''],
    };
    tuneRam(r, 0);
    // how far the hinge turns until the rod is in or out as far as it goes
    const L0 = ramAt(r, 0).L,
      least = L0 - spec.out,
      most = least + spec.stroke;
    const s0 = Math.sign(ramAt(r, 0).dL);
    for (const dir of [-1, 1]) {
      let t = 0,
        why = 'The ram is in line with the hinge and cannot turn it any further';
      for (; t < Math.PI; t += 0.004) {
        const q = ramAt(r, dir * t);
        if (q.L > most + 0.2 || q.L < least - 0.2) {
          why = q.L > most ? 'The rod is all the way out' : 'The rod is all the way in';
          break;
        }
        if (Math.sign(q.dL) !== s0 || Math.abs(q.dL) < DEAD) break;
      }
      const end = dir * Math.max(0, t - 0.004) * r.sense;
      if (end > 0 || (end === 0 && dir * r.sense > 0)) {
        r.hi = end;
        r.ends[1] = why;
      } else {
        r.lo = end;
        r.ends[0] = why;
      }
    }
    rams.push(r);
  }
  return { rams, rigid };
}

// ---- belts -----------------------------------------------------------------------------------------------------------------

export interface Belt {
  /** the links in the order in which they follow each other, each with what is pinned to it */
  links: Placed[][];
  pitch: number;
  thick: number;
  width: number;
  n: V3;
  wheels: { part: number; island: number; c: V3; r: number }[];
  /** the body that carries the wheels */ carrier: number;
  /** how far the belt has run, LDU in the order of its links, as a sum of hinge angles */ travel: Row;
  mass: number;
  com: V3;
}
/** closed loops of chain links or track shoes, before the wheels in them are known */
export function findLoops(ps: Placed[], conns: Connection[]) {
  const tread = new Map(ps.filter(p => p.def.role.tread).map(p => [p.id, p]));
  const loops: Placed[][][] = [];
  if (tread.size < 6) return loops;
  const next = new Map<number, Set<number>>(),
    stuck = new Map<number, Set<number>>();
  const put = (m: Map<number, Set<number>>, a: number, b: number) => (m.get(a) ?? m.set(a, new Set()).get(a)!).add(b);
  for (const c of conns) {
    const A = tread.has(c.a),
      B = tread.has(c.b);
    if (A && B) {
      put(next, c.a, c.b);
      put(next, c.b, c.a);
    } else if (A || B) put(stuck, A ? c.b : c.a, A ? c.a : c.b);
  }
  const by = new Map(ps.map(p => [p.id, p]));
  const seen = new Set<number>();
  for (const id of tread.keys()) {
    if (seen.has(id)) continue;
    const order = [id];
    seen.add(id);
    for (let at = id; ;) {
      const o = [...(next.get(at) ?? [])].find(x => !seen.has(x));
      if (o === undefined) break;
      order.push(o);
      seen.add(o);
      at = o;
    }
    if (order.length < 6 || order.some(i => next.get(i)?.size !== 2) || !next.get(order.at(-1)!)!.has(id)) continue;
    const own = new Map(order.map(i => [i, [tread.get(i)!]]));
    // rubber feet sit on one link and on nothing else
    for (const [foot, on] of stuck) if (on.size === 1 && own.has([...on][0])) own.get([...on][0])!.push(by.get(foot)!);
    loops.push(order.map(i => own.get(i)!));
  }
  return loops;
}
/** Links or pistons that no wheel or crank leads: they stay in their places on the body `to`, or by themselves without one. */
export interface Still {
  parts: Placed[];
  to?: number;
}
export const wrapR = (pitch: number, teeth: number) => pitch / (2 * Math.sin(Math.PI / teeth));

export function findBelts(
  loops: Placed[][][],
  ps: Placed[],
  islandOf: Map<number, number>,
  hinges: Hinge[],
  axisOf: (p: Placed) => { c: V3; a: V3 },
  rate: (island: number, seenFrom: number, p: V3, a: V3) => Row | null,
  massOf: (island: number) => number,
): { belts: Belt[]; rows: Row[]; still: Still[] } {
  const belts: Belt[] = [],
    rows: Row[] = [],
    still: Still[] = [];
  /** what turns with the wheel's axle in it, the heaviest first */
  const around = (w: { island: number }) =>
    [...new Set(hinges.flatMap(h => (h.a === w.island ? [h.b] : h.b === w.island ? [h.a] : [])))].sort((a, b) => massOf(b) - massOf(a));
  for (const links of loops) {
    const { pitch, thick } = links[0][0].def.role.tread!;
    const n = unit(xd(links[0][0].m, [1, 0, 0]));
    const pins = links.map(l => xf(l[0].m, [0, 0, 0]));
    const mid = mulS(pins.reduce(add), 1 / pins.length);
    const u = unit(sub(pins[0], mid)),
      v = cross(n, u);
    const flat = (p: V3) => [dot(sub(p, mid), u), dot(sub(p, mid), v)];
    const poly = pins.map(flat);
    const inside = (p: V3) => {
      const [x, y] = flat(p);
      let r = false;
      poly.forEach(([x1, y1], i) => {
        const [x2, y2] = poly[(i + 1) % poly.length];
        if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) r = !r;
      });
      return r;
    };
    const wheels: Belt['wheels'] = [];
    const wide = links[0][0].def.bb[3] - links[0][0].def.bb[0];
    for (const p of ps) {
      const teeth = p.def.role.sprocket && pitch === 30 ? p.def.role.sprocket : pitch === 16 ? p.def.role.gear?.teeth : undefined;
      if (!teeth || teeth < 6) continue;
      const { c, a } = axisOf(p);
      // a wide link runs on two gears side by side
      if (Math.abs(dot(a, n)) < 0.999 || Math.abs(dot(sub(c, mid), n)) > Math.max(12, wide / 2 - 4) || !inside(c)) continue;
      // the links of the narrow chain are two teeth of an ordinary gear long
      const r = wrapR(pitch, pitch === 16 ? teeth / 2 : teeth);
      const near = Math.min(...pins.map(q => norm(cross(sub(q, c), n))));
      if (Math.abs(near - r) > (pitch === 16 ? 5 : 9)) continue;
      wheels.push({ part: p.id, island: islandOf.get(p.id)!, c, r });
    }
    if (!wheels.length) {
      still.push({ parts: links.flat() });
      continue;
    }
    const cand = around(wheels[0]);
    let best: { carrier: number; t: Row[] } | undefined;
    for (const x of cand) {
      const t = wheels.map(w => (w.island === x ? null : rate(w.island, x, w.c, n)));
      if (t.every(q => q?.length) && (!best || t.flat().length < best.t.flat().length)) best = { carrier: x, t: t as Row[] };
    }
    if (!best) {
      // the wheels have no body in common, as the two of a motorcycle with a swing arm: each is seen from what carries it
      const own = wheels.map(w =>
        around(w)
          .flatMap(x => rate(w.island, x, w.c, n) ?? [])
          .slice(0, 1),
      );
      if (own.every(q => q.length)) best = { carrier: cand[0], t: own };
    }
    if (!best) {
      still.push({ parts: links.flat(), to: cand[0] ?? wheels[0].island });
      continue;
    }
    const scale = (t: Row, k: number): Row => t.map(([h, c]) => [h, c * k]);
    best.t.slice(1).forEach((t, i) => rows.push(joinRows(scale(best!.t[0], 1), scale(t, -wheels[i + 1].r / wheels[0].r))));
    // the way the links are counted, seen where the first wheel carries them
    const k = pins.reduce((m, q, i) => (norm(sub(q, wheels[0].c)) < norm(sub(pins[m], wheels[0].c)) ? i : m), 0);
    const step = sub(pins[(k + 1) % pins.length], pins[k]);
    const way = Math.sign(dot(cross(n, sub(pins[k], wheels[0].c)), step)) || 1;
    const all = links.flat();
    const mass = all.reduce((s, p) => s + p.def.mass, 0);
    const bb = links[0][0].def.bb;
    belts.push({
      links,
      pitch,
      thick,
      width: bb[3] - bb[0],
      n,
      wheels,
      carrier: best.carrier,
      travel: scale(best.t[0], wheels[0].r * way),
      mass,
      com: mulS(
        all.reduce((s, p) => add(s, mulS(xf(p.m, p.def.com), p.def.mass)), [0, 0, 0] as V3),
        1 / mass,
      ),
    });
  }
  return { belts, rows, still };
}
const joinRows = (a: Row, b: Row): Row => {
  const m = new Map<number, number>();
  for (const [h, c] of [...a, ...b]) m.set(h, (m.get(h) ?? 0) + c);
  return [...m].filter(e => Math.abs(e[1]) > 1e-9);
};
/** where the links are when the belt has run this far: every link moves on towards the place of the one after it */
export function beltShape(b: Pick<Belt, 'links' | 'pitch' | 'n'>, travel: number): { id: number; m: Mat }[] {
  const N = b.links.length;
  const s = travel / b.pitch,
    k = Math.floor(s),
    f = s - k;
  return b.links.flatMap((l, i) => {
    const at = (j: number) => b.links[(((i + k + j) % N) + N) % N][0].m;
    const A = at(0),
      B = at(1);
    const za = xd(A, [0, 0, 1]),
      zb = xd(B, [0, 0, 1]);
    const t = Math.atan2(dot(cross(za, zb), b.n), dot(za, zb)) * f;
    const c = Math.cos(t),
      w = Math.sin(t);
    const turn = (v: V3): V3 => add(add(mulS(v, c), mulS(cross(b.n, v), w)), mulS(b.n, dot(b.n, v) * (1 - c)));
    const col = [0, 1, 2].map(q => turn([A[3 + q], A[6 + q], A[9 + q]]));
    const o = add([A[0], A[1], A[2]], mulS(sub([B[0], B[1], B[2]], [A[0], A[1], A[2]]), f));
    const M: Mat = [...o, col[0][0], col[1][0], col[2][0], col[0][1], col[1][1], col[2][1], col[0][2], col[1][2], col[2][2]];
    if (l.length === 1) return [{ id: l[0].id, m: M }];
    const I = l[0].m;
    // what sits on the link moves with it
    const back = (v: V3): V3 => [
      I[3] * v[0] + I[6] * v[1] + I[9] * v[2],
      I[4] * v[0] + I[7] * v[1] + I[10] * v[2],
      I[5] * v[0] + I[8] * v[1] + I[11] * v[2],
    ];
    return l.map((p, j) => {
      if (!j) return { id: p.id, m: M };
      const o2 = back(sub([p.m[0], p.m[1], p.m[2]], [I[0], I[1], I[2]]));
      const c2 = [0, 1, 2].map(q => back([p.m[3 + q], p.m[6 + q], p.m[9 + q]]));
      return {
        id: p.id,
        m: mul(M, [...o2, c2[0][0], c2[1][0], c2[2][0], c2[0][1], c2[1][1], c2[2][1], c2[0][2], c2[1][2], c2[2][2]]),
      };
    });
  });
}

// ---- pistons ---------------------------------------------------------------------------------------------------------------

/** half cranks and the place of their pin: middle of the pin and its axis, in the frame of the part */
const CRANKS: Record<string, { p: V3; a: V3; half: number }> = { '2853': { p: [-10, 0, 5], a: [0, 0, 1], half: 16 } };
const ROD_LONG = 40;
export interface Piston {
  rod: Placed;
  piston: Placed;
  crank: number;
  /** the island that holds the cylinder */ block: number;
  /** a point on the line of the crankshaft, its direction, the crank pin and the line of the cylinder */
  c: V3;
  n: V3;
  pin: V3;
  bore: V3;
  turn: Row;
}
/** pistons with their connecting rods, which no pin holds to the crank in the parts database: they are found by where they are */
export function pickPistons(ps: Placed[]) {
  const rods = ps.filter(p => p.def.id === '2852'),
    heads = ps.filter(p => p.def.id === '2851'),
    // the middle throws of a crankshaft are short axles between two webs
    cranks = ps.filter(p => CRANKS[p.def.id] || (p.def.role.axle ?? 9) <= 3);
  const out: { rod: Placed; piston: Placed; crank: Placed; pin: V3 }[] = [];
  for (const rod of rods) {
    const big = xf(rod.m, [0, 0, -5]),
      small = xf(rod.m, [0, -ROD_LONG, 0]);
    const piston = heads.find(h => norm(sub(xf(h.m, [0, 0, 0]), small)) < 2);
    const crank = cranks.find(k => {
      const q = CRANKS[k.def.id] ?? { p: [0, 0, 0], a: [1, 0, 0], half: k.def.role.axle! * 10 };
      const w = sub(big, xf(k.m, q.p)),
        a = xd(k.m, q.a);
      return Math.abs(dot(xd(rod.m, [0, 0, 1]), a)) > 0.99 && norm(cross(w, a)) < 2 && Math.abs(dot(w, a)) < q.half;
    });
    if (piston && crank) out.push({ rod, piston, crank, pin: big });
  }
  return out;
}
export function findPistons(
  picked: ReturnType<typeof pickPistons>,
  ps: Placed[],
  islandOf: Map<number, number>,
  hinges: Hinge[],
  rate: (island: number, seenFrom: number, p: V3, a: V3) => Row | null,
): { pistons: Piston[]; still: Still[] } {
  const still: Still[] = [];
  const cylinders = ps.filter(p => /^Technic (Engine Cylinder|Cylinder Half)/.test(p.def.name));
  const pistons = picked.flatMap(({ rod, piston, crank, pin }) => {
    const stay = (to?: number) => (still.push({ parts: [rod, piston], to }), []);
    const bore = unit(xd(piston.m, [0, 1, 0])),
      at = xf(piston.m, [0, 0, 0]);
    const cyl = cylinders.find(
      c => norm(cross(sub(xf(c.m, [0, 20, 0]), at), bore)) < 3 && Math.abs(dot(sub(xf(c.m, [0, 20, 0]), at), bore)) < 40,
    );
    if (!cyl) return stay();
    const block = islandOf.get(cyl.id)!,
      isl = islandOf.get(crank.id)!;
    const way = xd(rod.m, [0, 0, 1]);
    const own = hinges.find(h => (h.a === isl || h.b === isl) && Math.abs(dot(h.axis, way)) > 0.999);
    if (!own) return stay(block);
    const { p: c, axis: a } = own;
    // the cylinders of a V engine can hang on a body of their own beside the one in which the crankshaft turns
    const turn = isl === block ? null : (rate(isl, block, c, a) ?? rate(isl, own.a === isl ? own.b : own.a, c, a));
    return turn?.length ? [{ rod, piston, crank: crank.id, block, c, n: a, pin, bore, turn }] : stay(block);
  });
  return { pistons, still };
}
export function pistonShape(k: Piston, angle: number): { id: number; m: Mat }[] {
  const spin = (v: V3, t: number): V3 => {
    const c = Math.cos(t),
      s = Math.sin(t);
    return add(add(mulS(v, c), mulS(cross(k.n, v), s)), mulS(k.n, dot(k.n, v) * (1 - c)));
  };
  const turned = (m: Mat, t: number, o: V3): Mat => {
    const col = [0, 1, 2].map(q => spin([m[3 + q], m[6 + q], m[9 + q]], t));
    return [...o, col[0][0], col[1][0], col[2][0], col[0][1], col[1][1], col[2][1], col[0][2], col[1][2], col[2][2]];
  };
  const small = xf(k.rod.m, [0, -ROD_LONG, 0]);
  const pin = add(k.c, spin(sub(k.pin, k.c), angle));
  // the piston keeps to the line of its cylinder, one length of the rod away from the pin
  const side = unit(cross(k.n, k.bore));
  const x = dot(sub(pin, small), side);
  const out = Math.sign(dot(sub(small, k.pin), k.bore)) || 1;
  const y = dot(sub(pin, small), k.bore) + out * Math.sqrt(Math.max(0, ROD_LONG ** 2 - x * x));
  const top = add(small, mulS(k.bore, y));
  const dir0 = unit(sub(small, xf(k.rod.m, [0, 0, 0]))),
    big0 = xf(k.rod.m, [0, 0, 0]);
  const flatPin = add(pin, mulS(k.n, dot(sub(big0, pin), k.n)));
  const dir1 = unit(sub(top, flatPin));
  const t = Math.atan2(dot(cross(dir0, dir1), k.n), dot(dir0, dir1));
  const p = k.piston.m;
  return [
    { id: k.rod.id, m: turned(k.rod.m, t, flatPin) },
    { id: k.piston.id, m: [...add([p[0], p[1], p[2]], mulS(k.bore, y)), ...p.slice(3)] },
  ];
}

// ---- driving rings ---------------------------------------------------------------------------------------------------------

/** a ring moves half a module to either side of the middle between its gears */
export const SHIFT = 10;
export interface Shift {
  ring: Placed;
  /** island of the shaft it slides on */ island: number;
  axis: V3;
  /** the clutch gears before and after it along the axis; what locks each of them to the shaft */
  gears: [number | null, number | null];
  rows: [Row | null, Row | null];
  /** which one it holds: 0 is neutral. `built` is how the model was made */
  at: -1 | 0 | 1;
  built: -1 | 0 | 1;
}
export function findShifts(
  ps: Placed[],
  islandOf: Map<number, number>,
  axisOf: (p: Placed) => { c: V3; a: V3 },
  rate: (island: number, seenFrom: number, p: V3, a: V3) => Row | null,
): Shift[] {
  const loose = ps.filter(p => p.def.role.clutch);
  if (!loose.length) return [];
  return ps.flatMap(ring => {
    const reach = ring.def.role.ring;
    if (!reach) return [];
    const o = axisOf(ring),
      c = o.c;
    // the lever moves every ring the same way, however the part was turned when it was put on
    const a = mulS(o.a, Math.sign(o.a.reduce((m, v) => (Math.abs(v) > Math.abs(m) + 1e-6 ? v : m), 0)));
    const island = islandOf.get(ring.id)!;
    const side: [{ d: number; id: number; row: Row } | null, { d: number; id: number; row: Row } | null] = [null, null];
    for (const g of loose) {
      const q = axisOf(g),
        w = sub(g.def.role.clutchAt ? xf(g.m, [0, 0, g.def.role.clutchAt]) : q.c, c),
        d = dot(w, a),
        isl = islandOf.get(g.id)!;
      if (isl === island || Math.abs(dot(q.a, a)) < 0.999 || norm(cross(w, a)) > 1.5 || Math.abs(d) > reach + 2.5 * SHIFT) continue;
      const row = rate(isl, island, c, a);
      const k = d > 0 ? 1 : 0;
      if (row?.length && Math.abs(d) < (side[k]?.d ?? Infinity)) side[k] = { d: Math.abs(d), id: g.id, row };
    }
    if (!side[0] && !side[1]) return [];
    const at = side[1] && side[1].d < reach ? 1 : side[0] && side[0].d < reach ? -1 : 0;
    return [
      {
        ring,
        island,
        axis: a,
        gears: [side[0]?.id ?? null, side[1]?.id ?? null],
        rows: [side[0]?.row ?? null, side[1]?.row ?? null],
        at,
        built: at,
      },
    ];
  });
}
/** the equation of the gear that is engaged now */
export const shiftRow = (s: Shift): Row | null => (s.at ? s.rows[s.at > 0 ? 1 : 0] : null);
/** puts a ring where a gear lever for several rings wants it; false when there is no gear on that side */
export function placeRing(s: Shift, to: number): boolean {
  if (to && !s.rows[to > 0 ? 1 : 0]) return false;
  s.at = Math.sign(to) as -1 | 0 | 1;
  return true;
}
/** moves the ring one place on: to the next gear or to neutral. False when there is no gear on that side. */
export function moveRing(s: Shift, way: number): boolean {
  const to = Math.max(-1, Math.min(1, s.at + Math.sign(way))) as -1 | 0 | 1;
  if (to === s.at || (to && !s.rows[to > 0 ? 1 : 0])) return false;
  s.at = to;
  return true;
}
