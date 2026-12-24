/**
 * Model files often hold the pieces of a part that bends or slides, drawn one by one: two forks and the cross of a universal joint,
 * piston, cylinder and spring of a shock absorber. Where the pieces lie as in the whole part, the whole part takes their place, because
 * only that is known to turn, spring back or push. Pieces in any other position stay as they are.
 */
import { inv, mul, type Mat } from '../math.ts';

export type Pieces = [part: string, color: number, m: Mat][];
type Item = { part: string; color: number; m: Mat; g?: number };

/** `round` tells which pieces look the same however they are turned about their axis: springs, and the cross in a joint */
export function combine<T extends Item>(
  bricks: T[],
  whole: Record<string, Pieces>,
  round: (part: string) => boolean,
): { bricks: T[]; made: Map<string, number> } {
  const by = new Map<string, number[]>();
  bricks.forEach((b, i) => by.set(b.part, [...(by.get(b.part) ?? []), i]));
  const used = new Set<number>(),
    put = new Map<number, T>(),
    made = new Map<string, number>();
  const near = (a: Mat, b: Mat) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1.2;
  /** the same way round, or half a turn about the long axis (0 x, 1 y, 2 z) of the whole */
  const turned = (a: Mat, b: Mat, axis: number, free: boolean) => {
    const rel = mul(inv(b), a);
    const d = [rel[3], rel[7], rel[11]];
    if (free) return Math.abs(d[axis]) > 0.995;
    return d.every((v, i) => (i === axis ? v > 0.995 : Math.abs(v) > 0.995));
  };
  // the largest wholes first, so that a part of one is not taken for a smaller one
  for (const [id, pieces] of Object.entries(whole).sort((a, b) => b[1].length - a[1].length)) {
    if (!pieces.every(p => by.has(p[0]))) continue;
    const a = Math.max(
      0,
      pieces.findIndex(p => p[1] === 16),
    );
    const far = pieces.reduce((x, p) => (Math.hypot(...p[2].slice(0, 3)) > Math.hypot(...x[2].slice(0, 3)) ? p : x));
    const reach = far[2].slice(0, 3).map(Math.abs);
    const axis = Math.max(...reach) < 1 ? 2 : reach.indexOf(Math.max(...reach));
    const base = inv(pieces[a][2]);
    for (const i of by.get(pieces[a][0])!) {
      if (used.has(i)) continue;
      const F = mul(bricks[i].m, base);
      const mine = [i];
      for (let k = 0; k < pieces.length; k++) {
        if (k === a) continue;
        const [part, , m] = pieces[k];
        const want = mul(F, m);
        const hit = by
          .get(part)!
          .find(j => !used.has(j) && !mine.includes(j) && near(bricks[j].m, want) && turned(bricks[j].m, want, axis, round(part)));
        if (hit === undefined) break;
        mine.push(hit);
      }
      if (mine.length < pieces.length) continue;
      for (const j of mine) used.add(j);
      put.set(i, { ...bricks[i], part: id, m: F });
      made.set(id, (made.get(id) ?? 0) + 1);
    }
  }
  return { bricks: bricks.flatMap((b, i) => (put.has(i) ? [put.get(i)!] : used.has(i) ? [] : [b])), made };
}
