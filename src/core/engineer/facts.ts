/** What the team reads off a model: weight on each axle, the way of the torque from each motor, gears, height above the ground. */
import { findConnections, type Connection, type Placed } from '../connect/connect.ts';
import { analyse, type Report } from '../analysis/report.ts';
import { aabb, dot } from '../math.ts';
import { mechanics, type Mechanics } from '../manager/mechanics.ts';
import { assemble, partOf, type Mechanism } from '../sim/assemble.ts';
import { buildTrains, evenRates, type Train } from '../sim/drivetrain.ts';

const LDU = 0.04,
  M = 20;
export interface GearStep {
  /** parts, and their teeth; the first one drives */ from: number;
  to: number;
  teeth: [number, number];
  kind: 'spur' | 'bevel' | 'worm' | 'chain';
}
/** the way of the torque from a motor to what it turns at the end */
export interface Path {
  motor: number;
  name: string;
  rpm: number;
  stall: number;
  steps: GearStep[];
  /** turns of the last shaft for one of the motor */ ratio: number;
  wheels: number[];
  joints: number;
  differentials: number;
}
export interface AxleFacts {
  z: number;
  wheels: number[];
  /** N on this axle at rest */ load: number;
  driven: boolean;
  springs: number;
  r: number;
}
export interface Facts {
  ps: Placed[];
  cs: Connection[];
  m: Mechanism;
  trains: Train[];
  report: Report;
  mech: Mechanics;
  axles: AxleFacts[];
  /** cm */ wheelbase: number;
  track: number;
  clearance: number;
  paths: Path[];
  /** beams that form a closed ring */ frames: number;
}
const isTyre = (p: Placed) => p.def.role.wheel === 'tyre' || p.def.role.wheel === 'complete';

/** From a motor hinge through every gear, joint and shaft; the parents tell the shortest way back. */
function walk(m: Mechanism, t: Train, start: number) {
  const hs = new Set(t.hinges);
  const edges = new Map<number, { to: number; mesh: number }[]>();
  const join = (l: number[], mesh: number) => {
    for (const a of l)
      for (const b of l) if (a !== b && hs.has(a) && hs.has(b)) (edges.get(a) ?? edges.set(a, []).get(a)!).push({ to: b, mesh });
  };
  t.meshes.forEach(i =>
    join(
      m.meshes[i].terms.map(q => q[0]),
      i,
    ),
  );
  for (const c of [...m.couplings, ...m.loops])
    join(
      c.map(q => q[0]),
      -1,
    );
  const from = new Map<number, { at: number; mesh: number } | null>([[start, null]]);
  const q = [start];
  for (const h of q)
    for (const e of edges.get(h) ?? [])
      if (!from.has(e.to)) {
        from.set(e.to, { at: h, mesh: e.mesh });
        q.push(e.to);
      }
  return from;
}
export function pathsOf(ps: Placed[], m: Mechanism, trains: Train[]): Path[] {
  const by = new Map(ps.map(p => [p.id, p]));
  const teeth = (id: number) => by.get(partOf(id))?.def.role.gear?.teeth ?? 0;
  const out: Path[] = [];
  for (const t of trains) {
    if (t.locked) continue;
    for (const mh of t.motors) {
      const motor = m.hinges[mh].motor!;
      const p = by.get(motor.brick);
      const spec = p?.def.role.motor;
      if (!p || !spec) continue;
      const rates = evenRates(t, mh);
      const from = walk(m, t, mh);
      const wheels = new Map<number, number>();
      let joints = 0,
        diffs = 0;
      const seen = new Set<number>();
      const turns = (h: number) => Math.abs(rates.get(h) ?? 0);
      for (const h of from.keys())
        for (const i of [m.hinges[h].a, m.hinges[h].b]) {
          if (m.islands[i].parts.length > 40) continue;
          // a wheel on a stiff axle is also joined to the differential, and beside that it stands still on a straight road
          for (const x of m.islands[i].parts)
            if (isTyre(x)) {
              const was = wheels.get(partOf(x.id));
              if (was === undefined || turns(h) > turns(was) + 1e-6) wheels.set(partOf(x.id), h);
            }
          if (seen.has(i)) continue;
          seen.add(i);
          for (const x of m.islands[i].parts) {
            if (x.def.role.cardan) joints++;
            if (x.def.role.differential) diffs++;
          }
        }
      // the farthest shaft that turns, when there is no wheel
      const ends = [...wheels.values()];
      const depth = (h: number) => {
        let n = 0;
        for (let q = from.get(h); q; q = from.get(q.at)) n++;
        return n;
      };
      const end = ends.length ? ends.sort((a, b) => depth(a) - depth(b))[0] : [...from.keys()].sort((a, b) => depth(b) - depth(a))[0];
      const steps: GearStep[] = [];
      for (let h = end, q = from.get(h); q; h = q.at, q = from.get(h)) {
        if (q.mesh < 0) continue;
        const g = m.meshes[q.mesh];
        const onA = (id: number) => {
          const i = m.islandOf.get(id);
          return m.hinges[q!.at].a === i || m.hinges[q!.at].b === i;
        };
        const [a, b] = onA(g.a) ? [g.a, g.b] : [g.b, g.a];
        const A = teeth(a),
          B = teeth(b);
        if (!A || !B) continue;
        steps.unshift({
          from: partOf(a),
          to: partOf(b),
          teeth: [A, B],
          kind: g.worm ? 'worm' : Math.abs(dot(m.hinges[h].axis, m.hinges[q.at].axis)) < 0.5 ? 'bevel' : 'spur',
        });
      }
      out.push({
        motor: motor.brick,
        name: p.def.name,
        rpm: spec.rpm,
        stall: spec.stall,
        steps,
        ratio: Math.abs(rates.get(end) ?? 0),
        wheels: [...wheels.keys()],
        joints: Math.round(joints / 2),
        differentials: diffs,
      });
    }
  }
  return out;
}

export function survey(
  ps: Placed[],
  cs: Connection[] = findConnections(ps),
  m = assemble(ps, cs),
  report = analyse(ps, { conns: cs }),
): Facts {
  const trains = buildTrains(m);
  const tyres = ps.filter(isTyre).map(p => {
    const b = aabb(p.m, p.def.bd);
    return { id: p.id, x: (b[0] + b[3]) / 2, y: b[4], z: (b[2] + b[5]) / 2, r: (b[4] - b[1]) / 2 };
  });
  const floor = tyres.length ? Math.max(...tyres.map(t => t.y)) : 0;
  const paths = pathsOf(ps, m, trains);
  const turned = new Set(paths.flatMap(p => p.wheels));
  const rows: AxleFacts[] = [];
  // small wheels in front of large ones hang a little higher until the springs carry the weight; a spare wheel is far above
  for (const t of tyres.filter(x => floor - x.y < 1.2 * M).sort((a, b) => a.z - b.z)) {
    const a = rows.find(q => Math.abs(q.z - t.z) < 1.5 * M);
    if (a) a.wheels.push(t.id);
    else rows.push({ z: t.z, wheels: [t.id], load: 0, driven: false, springs: 0, r: t.r * LDU });
  }
  const weight = (ps.reduce((s, p) => s + p.def.mass, 0) / 1000) * 9.81;
  if (rows.length > 1) {
    // the weight shared between the first axle and the middle of those behind it, as on a beam on two supports
    const mass = ps.reduce((s, p) => s + p.def.mass, 0) || 1;
    const z = ps.reduce((s, p) => s + p.def.mass * at(p), 0) / mass;
    const back = rows.slice(1),
      mid = back.reduce((s, a) => s + a.z, 0) / back.length;
    const share = Math.max(0, Math.min(1, (z - rows[0].z) / (mid - rows[0].z)));
    rows[0].load = weight * (1 - share);
    for (const a of back) a.load = (weight * share) / back.length;
  }
  for (const a of rows) {
    a.driven = a.wheels.some(w => turned.has(w));
    a.springs = m.springs.filter(s => Math.abs((s.pa[2] + s.pb[2]) / 2 - a.z) < 3 * M).length;
  }
  const xs = tyres.map(t => t.x);
  const inner = rows.length ? { a: rows[0].z, b: rows[rows.length - 1].z } : null;
  let low = -Infinity;
  if (inner)
    for (const p of ps) {
      if (p.def.role.wheel) continue;
      const b = aabb(p.m, p.def.bd);
      if (b[5] > inner.a && b[2] < inner.b) low = Math.max(low, b[4]);
    }
  return {
    ps,
    cs,
    m,
    trains,
    report,
    mech: mechanics(ps, report),
    axles: rows,
    wheelbase: inner ? (inner.b - inner.a) * LDU : 0,
    track: xs.length ? (Math.max(...xs) - Math.min(...xs)) * LDU : 0,
    clearance: inner ? (floor - low) * LDU : 0,
    paths,
    frames: ps.filter(p => /Open Cent/i.test(p.def.name)).length,
  };
}
/** middle of a part along the machine */
function at(p: Placed) {
  const b = aabb(p.m, p.def.bd);
  return (b[2] + b[5]) / 2;
}
