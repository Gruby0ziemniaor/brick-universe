/** From which side a step is shown. */
import type { PartDef } from '../../core/parts/library.ts';
import type { Mat } from '../../core/math.ts';
export interface Item {
  id: number;
  def: PartDef;
  color: number;
  m: Mat;
}
export const FRONT: [number, number, number] = [0.75, 0.62, 1],
  BACK: [number, number, number] = [-0.75, 0.62, -1];
/** which side to show so that the new parts are not behind the model */
export function side(items: Item[], fresh: Set<number>): [number, number, number] {
  if (!fresh.size || fresh.size === items.length) return FRONT;
  const mid = (l: Item[], k: number) => l.reduce((s, i) => s + i.m[k], 0) / (l.length || 1);
  const on = items.filter(i => fresh.has(i.id));
  const top = Math.min(...items.map(i => i.m[1])),
    high = Math.min(...on.map(i => i.m[1]));
  if (high <= top + 12) return FRONT;
  const x = mid(on, 0) - mid(items, 0),
    z = -(mid(on, 2) - mid(items, 2));
  const span = Math.max(...items.map(i => Math.abs(i.m[0] - items[0].m[0]) + Math.abs(i.m[2] - items[0].m[2])), 40);
  return (x * 0.75 + z) / span < -0.12 ? BACK : FRONT;
}
