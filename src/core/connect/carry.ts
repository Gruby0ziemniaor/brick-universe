/**
 * A digital model drawn by hand has pieces that hold onto nothing: a pin a little beside its hole, a tile with no stud under it,
 * the load in a bucket. Left alone they would fall out, or rattle about inside the machine. Such pieces ride along on the part
 * nearest to them. Only for models taken from a file; what somebody builds here falls apart where it is not joined.
 */
import { aabb } from '../math.ts';
import type { Connection, Placed } from './connect.ts';

/** no farther than this from the machine, LDU */
const REACH = 12;

/** the joints that take loose pieces along, and how many parts they hold */
export function carry(ps: Placed[], conns: Connection[]): { conns: Connection[]; parts: number } {
  const ix = new Map(ps.map((p, i) => [p.id, i]));
  const u = ps.map((_, i) => i);
  const find = (i: number): number => {
    while (u[i] !== i) i = u[i] = u[u[i]];
    return i;
  };
  for (const c of conns) u[find(ix.get(c.a)!)] = find(ix.get(c.b)!);
  const by = new Map<number, number[]>();
  ps.forEach((_, i) => (by.get(find(i)) ?? by.set(find(i), []).get(find(i))!).push(i));
  const all = [...by.values()].sort((a, b) => b.length - a.length);
  const main = all.shift();
  // two machines of like size in one file are two machines
  let left = all.filter(l => l.length <= 0.1 * main!.length);
  if (!main || !left.length) return { conns: [], parts: 0 };
  const box = ps.map(p => aabb(p.m, p.def.bd));
  const gap = (a: number[], b: number[]) => Math.hypot(...[0, 1, 2].map(k => Math.max(0, a[k] - b[k + 3], b[k] - a[k + 3])));
  const deep = (a: number[], b: number[]) =>
    [0, 1, 2].reduce((q, k) => q * Math.max(0, Math.min(a[k + 3], b[k + 3]) - Math.max(a[k], b[k])), 1);
  const out: Connection[] = [];
  let parts = 0;
  for (let seat = main; seat.length && left.length;) {
    const next: number[] = [];
    left = left.filter(l => {
      let best = { g: REACH, d: 0, i: -1, j: -1 };
      for (const i of l)
        for (const j of seat) {
          const g = gap(box[i], box[j]);
          if (g > best.g) continue;
          const d = g ? 0 : deep(box[i], box[j]);
          if (g < best.g || d > best.d || best.j < 0) best = { g, d, i, j };
        }
      if (best.j < 0) return true;
      const [a, b] = [box[best.i], box[best.j]];
      const p = [0, 1, 2].map(k => (Math.max(a[k], b[k]) + Math.min(a[k + 3], b[k + 3])) / 2) as Connection['p'];
      out.push({
        a: ps[best.i].id,
        b: ps[best.j].id,
        ca: -1,
        cb: -1,
        kind: 'other',
        p,
        axis: [0, 1, 0],
        len: 8,
        dof: 'fixed',
        friction: true,
      });
      parts += l.length;
      next.push(...l);
      return false;
    });
    seat = next;
  }
  return { conns: out, parts };
}
