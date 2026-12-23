/** Works out which joints let go under a set of loads. Pure, so it can run in the simulation or in a worker. */
import type { Connection, Placed } from '../connect/connect.ts';
import { failing, interfaces, releaseWork, Structure, type Load } from './structure.ts';
import { mulS, type V3 } from '../math.ts';

export interface Fracture {
  /** indices into the given connections */ open: number[];
  worst: number;
  /** highest use once overloaded joints have slipped and the rest has taken over */ carried: number;
  solved: boolean;
  /** most loaded pairs of parts */ weak?: [number, number, number][];
}
/** a standing check: the model is held by the given parts and feels this gravity (m/s², LDraw axes) */
export interface Standing {
  ground?: number[];
  gravity?: V3;
  /** a blow can only open what its energy pays for (J) */ energy?: number;
}
/** share of the energy of a blow that goes into pulling joints apart; the rest is lost in bouncing, bending and noise (estimate) */
const SPENT = 0.4;
export type SolverCache = Map<string, Structure>;

export function findFracture(
  all: Placed[],
  allConns: Connection[],
  loads: Load[],
  o: { strength: number; /** slow loads do not make joints spring back */ gentle: boolean; cache?: SolverCache } & Standing,
): Fracture {
  const ground = o.ground?.length ? new Set(o.ground) : undefined;
  let weak: [number, number, number][] = [];
  const adj = new Map<number, number[]>();
  for (const k of allConns) {
    (adj.get(k.a) ?? adj.set(k.a, []).get(k.a)!).push(k.b);
    (adj.get(k.b) ?? adj.set(k.b, []).get(k.b)!).push(k.a);
  }
  const comp = new Set<number>();
  const st = [...loads.map(l => l.part), ...(o.ground ?? [])];
  if (o.gravity && !st.length) st.push(...all.map(p => p.id));
  while (st.length) {
    const x = st.pop()!;
    if (comp.has(x)) continue;
    comp.add(x);
    for (const y of adj.get(x) ?? []) st.push(y);
  }
  const parts = all.filter(p => comp.has(p.id));
  if (parts.length < 2) return { open: [], worst: 0, carried: 0, solved: true };
  let conns = allConns.filter(k => comp.has(k.a));
  const gone = new Map<Connection, number>();
  let worst = 0,
    carried = 0,
    solved = true;
  const rebound = o.gentle ? 0 : 0.4;
  const hit = new Set([...loads.map(l => l.part), ...(o.ground ?? [])]);
  const by = new Map(parts.map(p => [p.id, p]));
  const cost = (l: Connection[]) => l.reduce((s, k) => s + releaseWork(k, by.get(k.a)!, by.get(k.b)!), 0);
  const ranked = () => [...gone].sort((a, b) => a[1] - b[1]).map(e => e[0]);
  let solid = parts,
    live = conns;
  const share = o.ground || o.gravity || o.gentle ? 1 : 0.6; // a blow spends energy on every joint it opens
  for (let pass = 0; pass < 6; pass++) {
    const key = `${parts[0].id}:${parts.length}:${rebound}:${o.ground ? `${o.ground.length}/${o.ground[0]}/${o.ground.at(-1)}` : ''}`;
    let s = pass ? undefined : o.cache?.get(key);
    if (!s) {
      s = new Structure(solid, live, { strength: o.strength, rebound, ground });
      if (!pass) o.cache?.set(key, s);
    }
    const r = s.solve(pass && share < 1 ? loads.map(l => ({ ...l, f: mulS(l.f, share ** pass) })) : loads, o.gravity ?? null, {
      tol: pass ? 2e-2 : 1e-2,
      maxIt: pass ? 500 : 1500,
    });
    if (r.residual > 0.03) {
      if (!pass) solved = false;
      break;
    }
    const top = interfaces(r.joints);
    carried = (o.ground || o.gravity ? top[0]?.use : r.worst?.use) ?? 0;
    worst = Math.max(worst, carried);
    if (!pass) weak = top.slice(0, 12).map(w => [w.a, w.b, w.use]);
    const bad = new Set<Connection>();
    for (const j of failing(r.joints)) {
      bad.add(j.conn);
      gone.set(j.conn, pass * 1e6 - Math.min(9e5, j.use));
    }
    if (!bad.size) break;
    conns = conns.filter(k => !bad.has(k));
    if (o.energy !== undefined && cost(separated(parts, conns, ranked(), gone.size)) > o.energy * SPENT) break; // nothing left to break more
    // crumbs and pieces without a load do not break any further
    const near = new Map<number, number[]>(solid.map(p => [p.id, []]));
    for (const k of conns)
      if (near.has(k.a) && near.has(k.b)) {
        near.get(k.a)!.push(k.b);
        near.get(k.b)!.push(k.a);
      }
    const seen = new Set<number>(),
      big = new Set<number>();
    for (const p of solid) {
      if (seen.has(p.id)) continue;
      const q = [p.id];
      seen.add(p.id);
      for (let i = 0; i < q.length; i++)
        for (const n of near.get(q[i])!)
          if (!seen.has(n)) {
            seen.add(n);
            q.push(n);
          }
      if (q.length >= 12 && (o.gravity || q.some(i => hit.has(i)))) for (const i of q) big.add(i);
    }
    solid = solid.filter(p => big.has(p.id));
    live = conns.filter(k => big.has(k.a) && big.has(k.b));
    if (!solid.length) break;
  }
  if (!gone.size) return { open: [], worst, carried, solved, weak };
  const order = ranked();
  const index = new Map(allConns.map((k, i) => [k, i]));
  let open = separated(parts, conns, order, order.length);
  if (o.energy !== undefined) {
    const budget = o.energy * SPENT;
    if (cost(open) > budget) {
      let lo = 0,
        hi = order.length;
      while (hi - lo > 1) {
        const m = (lo + hi) >> 1;
        if (cost(separated(parts, conns, order, m)) <= budget) lo = m;
        else hi = m;
      }
      open = separated(parts, conns, order, lo);
    }
  }
  return {
    open: open.map(k => index.get(k)!).sort((a, b) => a - b),
    worst,
    carried: open.length ? worst : Math.min(1, carried),
    solved,
    weak,
  };
}
/** An overloaded joint only opens when its parts can move apart; if they still hang together elsewhere it slips and seats again. */
function separated(parts: Placed[], rest: Connection[], order: Connection[], n: number): Connection[] {
  const up = new Map<number, number>(parts.map(p => [p.id, p.id]));
  const root = (i: number): number => {
    let r = i;
    while (up.get(r) !== r) r = up.get(r)!;
    while (up.get(i) !== r) {
      const n = up.get(i)!;
      up.set(i, r);
      i = n;
    }
    return r;
  };
  for (const k of rest) up.set(root(k.a), root(k.b));
  for (let i = n; i < order.length; i++) up.set(root(order[i].a), root(order[i].b));
  return order.slice(0, n).filter(k => root(k.a) !== root(k.b));
}
