/** A full check-up of a model: how it is held together, what overlaps, what moves, whether it stands. */
import type { Placed, Connection } from '../connect/connect.ts';
import { findConnections } from '../connect/connect.ts';
import { findClashes, pairKey, type Clash } from './collide.ts';
import { selfWeight, standing } from './structure.ts';
import { assemble, type Mechanism } from '../sim/assemble.ts';
import { buildTrains, evenRates } from '../sim/drivetrain.ts';
import { aabb, axisAngle, cross, mul, unit, xf, type V3 } from '../math.ts';

export interface MotorReport {
  brick: number;
  name: string;
  locked: boolean;
  /** output shafts turned by this motor and their speed relative to it */ outputs: { ratio: number; parts: number[] }[];
}
export interface Stability {
  stable: boolean;
  /** smallest tilt that makes the model fall over, degrees */ tip: number;
  /** how far it leans because its feet are not at the same height, degrees */ lean: number;
  /** centre of mass above the ground, cm */ height: number;
  com: V3;
  hull: [number, number][];
}
export interface Report {
  parts: number;
  mass: number;
  size: V3;
  connections: number;
  pieces: { parts: number; ids: number[] }[];
  loose: number[];
  clashes: Clash[];
  uncertain: number;
  moving: number;
  motors: MotorReport[];
  gears: number;
  openMeshes: [number, number][];
  powered: boolean;
  stability: Stability | null;
  strength: { worst: number; weak: { a: number; b: number; use: number }[] } | null;
  ms: number;
}
/** Battery boxes and hubs: a motor needs one of these somewhere in the model. */
export const hasPower = (ps: Placed[]) => ps.some(p => p.def.role.battery);

export function stability(ps: Placed[]): Stability | null {
  if (!ps.length) return null;
  const { on: base, lean, a: sx, b: sz } = standing(ps);
  if (lean) {
    // turned so that the plane it stands on is level again
    const n = unit([-sx, 1, -sz]);
    const R = axisAngle(unit(cross(n, [0, 1, 0])), Math.acos(n[1]));
    ps = ps.map(p => ({ ...p, m: mul([0, 0, 0, ...R], p.m) }));
  }
  let M = 0;
  const c: V3 = [0, 0, 0];
  for (const p of ps) {
    const q = xf(p.m, p.def.com);
    M += p.def.mass;
    for (let a = 0; a < 3; a++) c[a] += q[a] * p.def.mass;
  }
  for (let a = 0; a < 3; a++) c[a] /= M || 1;
  let floor = -Infinity;
  const pts: [number, number][] = [];
  const boxes = ps.filter(p => base.has(p.id)).map(p => aabb(p.m, p.def.bd));
  for (const b of boxes) floor = Math.max(floor, b[4]);
  ps.filter(p => base.has(p.id)).forEach((p, i) => {
    const b = boxes[i];
    const round = p.def.role.wheel === 'tyre' || p.def.role.wheel === 'complete';
    const long = Math.max(b[3] - b[0], b[5] - b[2]);
    const x = (b[0] + b[3]) / 2,
      z = (b[2] + b[5]) / 2;
    if (round && b[4] - b[1] > 0.8 * long) {
      if (b[3] - b[0] < b[5] - b[2]) pts.push([b[0], z], [b[3], z]);
      else pts.push([x, b[2]], [x, b[5]]);
    } else pts.push([b[0], b[2]], [b[3], b[2]], [b[3], b[5]], [b[0], b[5]]);
  });
  const hull = convex(pts);
  let margin = Infinity;
  for (let i = 0; i < hull.length; i++) {
    const [ax, az] = hull[i],
      [bx, bz] = hull[(i + 1) % hull.length];
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 1e-6) continue;
    margin = Math.min(margin, ((bx - ax) * (c[2] - az) - (bz - az) * (c[0] - ax)) / L);
  }
  if (hull.length < 3) margin = Math.min(margin, 0);
  const h = Math.max(1, floor - c[1]);
  return { stable: margin > 0.5, lean, tip: Math.max(0, (Math.atan2(margin, h) * 180) / Math.PI), height: h * 0.04, com: c, hull };
}
function convex(p: [number, number][]): [number, number][] {
  const s = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (s.length < 3) return s;
  const cr = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (l: [number, number][]) => {
    const h: [number, number][] = [];
    for (const q of l) {
      while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop();
      h.push(q);
    }
    h.pop();
    return h;
  };
  return [...half(s), ...half(s.reverse())];
}
export function motorReports(ps: Placed[], m: Mechanism): MotorReport[] {
  const byId = new Map(ps.map(p => [p.id, p]));
  const out: MotorReport[] = [];
  const seen = new Set<number>();
  for (const t of buildTrains(m))
    for (const mh of t.motors) {
      const brick = m.hinges[mh].motor!.brick;
      seen.add(brick);
      const outputs: MotorReport['outputs'] = [];
      if (!t.locked)
        for (const [h, r] of evenRates(t, mh)) {
          if (Math.abs(r) < 1e-6) continue;
          const H = m.hinges[h];
          const a = m.islands[H.a].parts,
            b = m.islands[H.b].parts;
          // the side that turns is the smaller one, but a wheel turns even when the arm that holds it has fewer parts
          const rolls = (l: Placed[]) => l.length < 40 && l.some(p => p.def.role.wheel);
          const side = rolls(a) !== rolls(b) ? (rolls(a) ? a : b) : a.length < b.length ? a : b;
          // its own shaft counts only when more than axles and gears sit on it
          if (h === mh && side.every(p => p.def.role.axle || p.def.role.gear || p.def.role.bush || p.def.role.pin)) continue;
          outputs.push({ ratio: r, parts: side.map(p => p.id).filter(i => i >= 0) });
        }
      out.push({ brick, name: byId.get(brick)!.def.name, locked: t.locked, outputs });
    }
  for (const p of ps) if (p.def.role.motor && !seen.has(p.id)) out.push({ brick: p.id, name: p.def.name, locked: false, outputs: [] });
  return out;
}
export function analyse(
  ps: Placed[],
  o: { progress?: (f: number, note: string) => void; strengthLimit?: number; conns?: Connection[] } = {},
): Report {
  const t0 = Date.now();
  o.progress?.(0.05, 'Finding connections');
  const conns = o.conns ?? findConnections(ps);
  o.progress?.(0.35, 'Looking for overlaps');
  const clashes = findClashes(ps, new Set(conns.map(c => pairKey(c.a, c.b))));
  o.progress?.(0.6, 'Working out what moves');
  const m = assemble(ps, conns);
  const pieces = m.components
    .map(l => [
      ...l.flatMap(i => m.islands[i].parts.flatMap(p => (p.id < 0 ? [] : [p.id]))),
      ...m.springs.filter(s => l.includes(s.a)).map(s => s.part),
    ])
    .sort((a, b) => b.length - a.length)
    .map(ids => ({ parts: ids.length, ids }));
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const p of ps) {
    const b = aabb(p.m, p.def.bb);
    for (let a = 0; a < 3; a++) {
      box[a] = Math.min(box[a], b[a]);
      box[a + 3] = Math.max(box[a + 3], b[a + 3]);
    }
  }
  let strength: Report['strength'] = null;
  if (ps.length > 1 && ps.length <= (o.strengthLimit ?? 4000)) {
    o.progress?.(0.75, 'Checking strength under its own weight');
    const w = selfWeight(ps, conns);
    strength = {
      worst: w.interfaces[0]?.use ?? 0,
      weak: w.interfaces
        .filter(i => i.use > 0.5)
        .slice(0, 40)
        .map(i => ({ a: i.a, b: i.b, use: i.use })),
    };
  }
  o.progress?.(1, 'Done');
  return {
    parts: ps.length,
    mass: ps.reduce((s, p) => s + p.def.mass, 0),
    size: ps.length ? ([0, 1, 2].map(a => (box[a + 3] - box[a]) * 0.04) as V3) : [0, 0, 0],
    connections: conns.length,
    pieces,
    loose: pieces.slice(1).flatMap(p => p.ids),
    clashes,
    uncertain: ps.filter(p => !p.def.certified).length,
    moving: m.hinges.length + m.balls.length,
    motors: motorReports(ps, m),
    gears: m.meshes.length,
    openMeshes: m.unresolved,
    powered: hasPower(ps),
    stability: stability(ps),
    strength,
    ms: Date.now() - t0,
  };
}
