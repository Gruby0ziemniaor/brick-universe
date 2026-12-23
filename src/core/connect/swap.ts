/** Exchanges one part for a similar one, in a place where everything that held on to it still does. */
import { add, IDENT, mul, norm, sub, type Mat, type V3 } from '../math.ts';
import type { CatalogRow, PartsLibrary } from '../parts/library.ts';
import { worldConnectors, type Placed, type WorldConnector } from './connect.ts';
import type { SceneIndex } from './snap.ts';

/** the words before the first size; a name without sizes is told by its first two words */
const key = (name: string) => {
  const w = name.replace(/\s+/g, ' ').trim().toLowerCase();
  return /\d/.test(w) ? w.split(/\d/)[0].trim() : w.split(' ').slice(0, 2).join(' ');
};
const sizes = (name: string) => (name.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
const plain = (name: string) => !/pattern|sticker|\bwith\b.*(print|decor)|\bprint/i.test(name);

/** Parts of the same family as this one, the closest in size first: other lengths of a shaft, other gears, another brick. */
export function family(lib: PartsLibrary, id: string, limit = 40): CatalogRow[] {
  const me = lib.byId.get(id);
  if (!me) return [];
  const k = key(me.name),
    s = sizes(me.name);
  if (k.length < 3) return [];
  const far = (r: CatalogRow) => {
    const q = sizes(r.name);
    let d = Math.abs(q.length - s.length) * 3;
    for (let i = 0; i < Math.min(q.length, s.length); i++) d += Math.abs(q[i] - s[i]);
    return d + r.name.replace(/\s+/g, ' ').length / 10;
  };
  return lib.rows
    .filter(r => r.id !== id && !r.hidden && r.cat === me.cat && key(r.name) === k && plain(r.name))
    .map(r => ({ r, d: far(r) }))
    .sort((a, b) => a.d - b.d || (a.r.id < b.r.id ? -1 : 1))
    .slice(0, limit)
    .map(x => x.r);
}

export interface Swap {
  part: string;
  m: Mat;
  /** points it holds at, and those the old part held at */
  points: number;
  before: number;
  /** a gear with another number of teeth: what it meshed with may be too far or too near now */ teeth?: boolean;
}
const same = (a: WorldConnector, b: WorldConnector) =>
  a.c.k === b.c.k && a.c.g === b.c.g && Math.abs(a.a[0] * b.a[0] + a.a[1] * b.a[1] + a.a[2] * b.a[2]) > 0.999;

/** Of these parts, the ones that can take the place of part `id`: joined to the same neighbours and touching nothing else. */
export async function swaps(
  ix: SceneIndex,
  lib: PartsLibrary,
  id: number,
  from: string[],
  opts: { limit?: number; turn?: () => Promise<boolean> } = {},
): Promise<Swap[]> {
  const p = ix.parts.get(id);
  if (!p) return [];
  const other = (c: { a: number; b: number }) => (c.a === id ? c.b : c.a);
  const old = ix.connections(p);
  const mates = new Set(old.map(other));
  const points = worldConnectors(p);
  const held = new Set(old.flatMap(c => (c.a === id ? [c.ca] : [c.cb])));
  // points something holds on to come first; a part that stands alone keeps its place
  const used = points.filter((_, i) => held.has(i));
  const out: Swap[] = [];
  for (const part of from) {
    if (opts.turn && !(await opts.turn())) return out;
    const def = lib.get(part);
    if (!def) continue;
    const mine = worldConnectors({ id, def, m: p.m });
    const tries = new Map<string, V3>([['0,0,0', [0, 0, 0]]]);
    for (const u of used.slice(0, 4))
      for (const w of mine) {
        if (!same(u, w)) continue;
        const spare = u.c.len - w.c.len;
        // shafts and holes of another length: flush at either end, or in the middle
        for (const f of spare ? [0, 1, 0.5] : [0]) {
          const from = add(w.p, [0, 0, 0]);
          const sign = u.a[0] * w.a[0] + u.a[1] * w.a[1] + u.a[2] * w.a[2] > 0 ? 1 : -1;
          const start = sign > 0 ? u.p : add(u.p, [u.a[0] * u.c.len, u.a[1] * u.c.len, u.a[2] * u.c.len]);
          const t = sub(add(start, [w.a[0] * spare * f, w.a[1] * spare * f, w.a[2] * spare * f]), from);
          tries.set(t.map(v => Math.round(v * 10) || 0).join(), t);
        }
      }
    let best: (Swap & { s: number }) | null = null;
    for (const t of [...tries.values()].sort((a, b) => norm(a) - norm(b)).slice(0, 60)) {
      const m = mul([...t, ...IDENT.slice(3)], p.m);
      const q: Placed = { id, def, m };
      const cs = ix.connections(q);
      const now = new Set(cs.map(other));
      if ([...mates].some(k => !now.has(k)) || (best && cs.length <= best.points) || ix.clashes(q, cs).length) continue;
      best = { part, m, points: cs.length, before: old.length, s: norm(t) };
      if (p.def.role.gear && p.def.role.gear.teeth !== def.role.gear?.teeth) best.teeth = true;
    }
    if (best) {
      const { s: _, ...r } = best;
      out.push(r);
      if (out.length >= (opts.limit ?? 99)) break;
    }
  }
  return out;
}
