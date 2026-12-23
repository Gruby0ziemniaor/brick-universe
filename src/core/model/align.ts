/** Lines several parts up with each other. Parts of one group stay together. */
import { aabb, type V3 } from '../math.ts';
import type { Placed } from '../connect/connect.ts';

export type Side = 'low' | 'mid' | 'high';
/** how far each part has to go along one axis, so that the units share an edge or a middle of the whole selection */
export function alignMoves(parts: (Placed & { g?: number })[], axis: 0 | 1 | 2, side: Side): Map<number, V3> {
  const units = new Map<string, { ids: number[]; lo: number; hi: number }>();
  for (const p of parts) {
    const b = aabb(p.m, p.def.bd),
      k = p.g ? 'g' + p.g : 'p' + p.id;
    const u = units.get(k) ?? units.set(k, { ids: [], lo: Infinity, hi: -Infinity }).get(k)!;
    u.ids.push(p.id);
    u.lo = Math.min(u.lo, b[axis]);
    u.hi = Math.max(u.hi, b[axis + 3]);
  }
  const l = [...units.values()];
  const lo = Math.min(...l.map(u => u.lo)),
    hi = Math.max(...l.map(u => u.hi));
  const out = new Map<number, V3>();
  for (const u of l) {
    let d = side === 'low' ? lo - u.lo : side === 'high' ? hi - u.hi : (lo + hi - u.lo - u.hi) / 2;
    // the middle may lie between two studs; half a stud or half a plate is the finest that still fits
    if (side === 'mid') d = axis === 1 ? Math.round(d / 4) * 4 : Math.round(d / 10) * 10;
    if (Math.abs(d) < 1e-6) continue;
    const v: V3 = [0, 0, 0];
    v[axis] = d;
    for (const id of u.ids) out.set(id, v);
  }
  return out;
}
