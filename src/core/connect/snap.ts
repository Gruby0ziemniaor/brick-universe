/**
 * Placement assistant: given what the user holds and where the pointer touches the model, finds the
 * position where real connection points meet, without parts passing through each other.
 */
import type { PartDef } from '../parts/library.ts';
import { clashThreshold, overlapVolume, pairCounts, pairKey } from '../analysis/collide.ts';
import { aabb, add, axisAngle, cross, dot, mul, mulS, norm, rm, sub, unit, xd, type Mat, type V3 } from '../math.ts';
import { innerSeats } from './pieces.ts';
import { ConnectorIndex, isStud, match, tyreSeats, worldConnectors, type Connection, type Placed, type WorldConnector } from './connect.ts';

const CELL = 80;
/** Spatial index of a model: connectors for snapping, boxes for collision queries. */
export class SceneIndex {
  con = new ConnectorIndex();
  private grid = new Map<string, Set<number>>();
  boxes = new Map<number, number[]>();
  get parts() {
    return this.con.parts;
  }
  private keys(b: number[]) {
    const o: string[] = [];
    for (let x = Math.floor(b[0] / CELL); x <= Math.floor(b[3] / CELL); x++)
      for (let y = Math.floor(b[1] / CELL); y <= Math.floor(b[4] / CELL); y++)
        for (let z = Math.floor(b[2] / CELL); z <= Math.floor(b[5] / CELL); z++) o.push(x + ',' + y + ',' + z);
    return o;
  }
  add(p: Placed) {
    if (this.boxes.has(p.id)) this.remove(p.id);
    const b = aabb(p.m, p.def.bb);
    this.boxes.set(p.id, b);
    this.con.add(p);
    for (const k of this.keys(b)) (this.grid.get(k) ?? this.grid.set(k, new Set()).get(k)!).add(p.id);
  }
  remove(id: number) {
    const b = this.boxes.get(id);
    if (!b) return;
    for (const k of this.keys(b)) {
      const s = this.grid.get(k);
      s?.delete(id);
      if (s && !s.size) this.grid.delete(k);
    }
    this.boxes.delete(id);
    this.con.remove(id);
  }
  clear() {
    this.con = new ConnectorIndex();
    this.grid.clear();
    this.boxes.clear();
  }
  touching(b: number[], slack = -0.8): Placed[] {
    const seen = new Set<number>(),
      out: Placed[] = [];
    for (const k of this.keys(b))
      for (const id of this.grid.get(k) ?? []) {
        if (seen.has(id)) continue;
        seen.add(id);
        const c = this.boxes.get(id)!;
        if (
          b[0] - slack < c[3] &&
          c[0] - slack < b[3] &&
          b[1] - slack < c[4] &&
          c[1] - slack < b[4] &&
          b[2] - slack < c[5] &&
          c[2] - slack < b[5]
        )
          out.push(this.parts.get(id)!);
      }
    return out;
  }
  /** connections of a part with the model, including tyre and rim pairs and the pieces of joints */
  connections(p: Placed): Connection[] {
    const c = this.con.of(p);
    if (p.def.role.wheel)
      for (const q of this.touching(aabb(p.m, p.def.bb), 1))
        if (q.id !== p.id && q.def.role.wheel && q.def.role.wheel !== p.def.role.wheel) c.push(...tyreSeats([p, q]));
    if (p.def.inner) {
      const round = this.touching(aabb(p.m, p.def.bb), 1).filter(q => q.id !== p.id && q.def.inner);
      c.push(...innerSeats([p, ...round]).filter(q => q.a === p.id || q.b === p.id));
    }
    return c;
  }
  clashes(p: Placed, conns = this.connections(p), skip?: (id: number) => boolean): number[] {
    const linked = pairCounts(conns);
    const out: number[] = [];
    for (const q of this.touching(aabb(p.m, p.def.bb))) {
      if (q.id === p.id || skip?.(q.id)) continue;
      const lim = clashThreshold(p.def, q.def, linked.get(pairKey(p.id, q.id)) ?? 0);
      if (overlapVolume(p, q, lim * 1.5) > lim) out.push(q.id);
    }
    return out;
  }
}

/** a held brick; m is relative to the holding frame, before rotation R is applied */
export interface Held {
  def: PartDef;
  m: Mat;
}
export interface Aim {
  p: V3;
  n: V3;
  /** true when the pointer is on the ground rather than on a brick */ ground?: boolean;
}
export interface SnapResult {
  m: Mat;
  kind: 'connector' | 'ground' | 'surface';
  connections: number;
  clash: boolean;
  rotated: boolean;
}

const at0 = (R: number[], t: V3 = [0, 0, 0]): Mat => [...t, ...R];
export function heldBounds(held: Held[], R: number[], focus = -1, body = true): number[] {
  const r = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const h of focus < 0 ? held : [held[focus]]) {
    const b = aabb(mul(at0(R), h.m), body ? h.def.bd : h.def.bb);
    for (let a = 0; a < 3; a++) {
      r[a] = Math.min(r[a], b[a]);
      r[a + 3] = Math.max(r[a + 3], b[a + 3]);
    }
  }
  return r;
}

/** smallest rotation that turns the held connector onto the scene connector's axis, and to a quarter turn for cross axles */
function alignment(H: WorldConnector, S: WorldConnector, flip: number): number[] {
  const to = mulS(S.a, flip);
  const d = dot(H.a, to);
  const ax = cross(H.a, to);
  const R1 =
    d > 0.99999
      ? axisAngle([1, 0, 0], 0)
      : d < -0.99999
        ? axisAngle(Math.abs(H.a[1]) < 0.9 ? unit(cross(H.a, [0, 1, 0])) : [1, 0, 0], Math.PI)
        : axisAngle(unit(ax), Math.acos(d));
  const cr = (c: WorldConnector) => c.c.s?.some(s => s[0] === 'A' || s[0] === 'S');
  if (!cr(H) || !cr(S)) return R1;
  const x = xd(at0(R1), H.x);
  let a = Math.atan2(dot(cross(x, S.x), to), dot(x, S.x));
  a -= Math.round(a / (Math.PI / 2)) * (Math.PI / 2);
  return Math.abs(a) < 1e-4 ? R1 : rm(axisAngle(to, a), R1);
}
const seatable = (c: WorldConnector) => c.c.k !== 'c' || !!c.c.s;

/** translations that would join H (held, at the origin) to S, nearest to the wanted one */
function offsets(H: WorldConnector, S: WorldConnector, want: V3): V3[] {
  const male = H.c.g === 'M';
  const M = male ? H : S,
    F = male ? S : H;
  if (H.c.k === 's' || S.c.k === 's') return H.c.k === S.c.k ? [sub(S.p, H.p)] : [];
  if ((H.c.k === 'f') !== (S.c.k === 'f')) return [];
  const same = dot(H.a, S.a) > 0;
  const fL = F.c.len,
    mL = M.c.len;
  const base = sub(S.p, H.p);
  const T = (f0: number): V3 => {
    const off = same ? f0 : f0 + fL;
    return male ? add(base, mulS(H.a, -off)) : add(base, mulS(S.a, off));
  };
  if (isStud(M.c)) return [T(0)];
  if (H.c.k === 'f') return [T((mL - fL) / 2)];
  const ax = male ? mulS(H.a, -1) : S.a;
  const off = dot(sub(want, base), ax);
  const f = same ? off : off - fL;
  const lo = -fL + 4,
    hi = mL - 4;
  const o = new Set<number>([Math.max(lo, Math.min(hi, (mL - fL) / 2))]);
  const q = Math.round(f / 10) * 10;
  for (const k of [q, q - 10, q + 10, q - 20, q + 20, 0, mL - fL]) if (k >= lo && k <= hi) o.add(k);
  return [...o].map(T);
}

/** Best placement for the held bricks. `R` is their current rotation; `grid` the free-placement step in LDU. */
export function snap(
  ix: SceneIndex,
  held: Held[],
  R: number[],
  aim: Aim,
  opts: { focus?: number; grid?: number; reach?: number; auto?: boolean; ground?: number } = {},
): SnapResult {
  const focus = opts.focus ?? (held.length === 1 ? 0 : -1);
  const reach = opts.reach ?? 34;
  const grid = opts.grid ?? 20;
  const expected = (rot: number[]) => {
    const b = heldBounds(held, rot, focus);
    const c: V3 = [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2];
    const h =
      (Math.abs(aim.n[0]) * (b[3] - b[0])) / 2 + (Math.abs(aim.n[1]) * (b[4] - b[1])) / 2 + (Math.abs(aim.n[2]) * (b[5] - b[2])) / 2;
    return { b, want: sub(add(aim.p, mulS(aim.n, h)), c) as V3 };
  };
  type Cand = { t: V3; R: number[]; s: number; rotated: boolean };
  const gather = (rot: number[], rotated: boolean, only?: WorldConnector[]): Cand[] => {
    const { want } = expected(rot);
    const out = new Map<string, Cand>();
    const H: { w: WorldConnector; def: PartDef }[] = held.flatMap((h, i) =>
      worldConnectors({ id: -1 - i, def: h.def, m: mul(at0(rot), h.m) })
        .filter(seatable)
        .map(w => ({ w, def: h.def })),
    );
    for (const g of ['M', 'F'] as const) {
      const scene = only ? only.filter(s => s.c.g === g) : ix.con.near(aim.p, reach, g);
      if (!scene.length) continue;
      for (const { w, def } of H) {
        if (w.c.g === g) continue;
        for (const S of scene) {
          const slack = reach + 12 + (isStud(S.c) || isStud(w.c) ? 0 : Math.max(w.c.len, S.c.len));
          if (norm(sub(sub(S.p, w.p), want)) > slack) continue;
          if (w.c.k !== 's' && Math.abs(dot(w.a, S.a)) < 0.9997) continue;
          for (const t of offsets(w, S, want)) {
            const k = t.map(v => Math.round(v * 10)).join();
            if (out.has(k)) continue;
            const W = { ...w, p: add(w.p, t) };
            const sd = ix.parts.get(S.owner)!.def;
            if (!(g === 'F' ? match(W, S, def, sd) : match(S, W, sd, def))) continue;
            out.set(k, { t, R: rot, s: norm(sub(t, want)) + (rotated ? 5 : 0), rotated });
          }
        }
      }
    }
    // tyres and rims seat on each other's centre
    if (held.length === 1 && held[0].def.role.wheel)
      for (const q of ix.touching([aim.p[0] - 10, aim.p[1] - 10, aim.p[2] - 10, aim.p[0] + 10, aim.p[1] + 10, aim.p[2] + 10]))
        if (q.def.role.wheel && q.def.role.wheel !== held[0].def.role.wheel) {
          const c = (d: PartDef): V3 => [(d.bb[0] + d.bb[3]) / 2, (d.bb[1] + d.bb[4]) / 2, (d.bb[2] + d.bb[5]) / 2];
          const Q = q.m.slice(3);
          const o = xd(q.m, c(q.def));
          const t = sub(add([q.m[0], q.m[1], q.m[2]], o), xd(at0(Q), c(held[0].def)));
          const m: Mat = [...t, ...Q];
          if (tyreSeats([q, { id: -1, def: held[0].def, m }]).length) {
            const back = mul(m, invRigid(held[0].m));
            out.set('tyre' + q.id, { t: [back[0], back[1], back[2]], R: back.slice(3), s: 0, rotated: true });
          }
        }
    return [...out.values()];
  };
  const judge = (c: Cand[]): { c: Cand; n: number; clash: boolean; s: number } | null => {
    c.sort((a, b) => a.s - b.s);
    let best: { c: Cand; n: number; clash: boolean; s: number } | null = null;
    const tries = c.slice(0, held.length > 60 ? 4 : held.length > 8 ? 8 : 18);
    for (const k of tries) {
      let n = 0,
        clash = false;
      if (best && !best.clash && k.s - 9 > best.s) break;
      for (const [i, h] of held.entries()) {
        const p: Placed = { id: -1 - i, def: h.def, m: mul(at0(k.R, k.t), h.m) };
        if (!ix.touching(aabb(p.m, p.def.bb), 1).length) continue;
        const cs = ix.connections(p);
        n += cs.length;
        if (!clash && ix.clashes(p, cs).length) clash = true;
      }
      const s = k.s - Math.min(n, 6) * 1.5 + (clash ? 60 : 0);
      if (!best || s < best.s) best = { c: k, n, clash, s };
    }
    return best;
  };
  let best = judge(gather(R, false));
  if ((!best || best.clash || best.s > 9) && opts.auto !== false && !aim.ground) {
    const near = [...ix.con.near(aim.p, 14, 'M'), ...ix.con.near(aim.p, 14, 'F')]
      .filter(seatable)
      .map(s => {
        const t = Math.max(0, Math.min(s.c.len || 0, dot(sub(aim.p, s.p), s.a)));
        return { s, d: norm(sub(aim.p, add(s.p, mulS(s.a, t)))) };
      })
      .sort((a, b) => a.d - b.d)
      .slice(0, 5);
    const c: Cand[] = [];
    const seen = new Set<string>();
    const first = held[Math.max(0, focus)];
    for (const { s } of near)
      for (const H of worldConnectors({ id: -1, def: first.def, m: mul(at0(R), first.m) })
        .filter(h => h.c.g !== s.c.g && seatable(h) && (isStud(h.c) || isStud(s.c) ? h.c.k === 'c' && s.c.k === 'c' : true))
        .slice(0, 40))
        for (const f of [1, -1]) {
          const q = rm(alignment(H, s, f), R).map(v => (Math.abs(v - Math.round(v)) < 1e-6 ? Math.round(v) + 0 : v));
          const k = s.owner + ':' + s.ci + '|' + q.map(v => Math.round(v * 50)).join();
          if (seen.has(k) || seen.size > 24) continue;
          seen.add(k);
          c.push(...gather(q, true, [s]));
        }
    const r = judge(c);
    if (r && !r.clash && (!best || r.s < best.s)) best = r;
  }
  if (best && !best.clash)
    return { m: at0(best.c.R, best.c.t), kind: 'connector', connections: best.n, clash: false, rotated: best.c.rotated };
  // no connection here: rest on the surface, on a regular grid
  const { b, want } = expected(R);
  const t: V3 = [...want];
  for (let a = 0; a < 3; a++)
    if (Math.abs(aim.n[a]) < 0.7) {
      const lo = b[a] + t[a];
      const g = a === 1 ? Math.min(grid, 8) : grid;
      t[a] += a === 1 ? -Math.round(-(b[a + 3] + t[a]) / g) * g - (b[a + 3] + t[a]) : Math.round(lo / g) * g - lo;
    }
  if (aim.ground) t[1] = (opts.ground ?? 0) - heldBounds(held, R)[4];
  const m = at0(R, t);
  const clash = held.some((h, i) => ix.clashes({ id: -1 - i, def: h.def, m: mul(m, h.m) }).length > 0);
  if (clash && best) return { m: at0(best.c.R, best.c.t), kind: 'connector', connections: best.n, clash: true, rotated: best.c.rotated };
  return { m, kind: aim.ground ? 'ground' : 'surface', connections: 0, clash, rotated: false };
}
const invRigid = (m: Mat): Mat => {
  const o: V3 = [
    -(m[3] * m[0] + m[6] * m[1] + m[9] * m[2]),
    -(m[4] * m[0] + m[7] * m[1] + m[10] * m[2]),
    -(m[5] * m[0] + m[8] * m[1] + m[11] * m[2]),
  ];
  return [...o, m[3], m[6], m[9], m[4], m[7], m[10], m[5], m[8], m[11]];
};
