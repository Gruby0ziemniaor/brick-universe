/**
 * The engineering report: every question a careful builder asks about a machine, answered from the parts themselves. Shafts, gears,
 * bracing and weight are read off the model; springs, steering and the room around the wheels are tried out in the simulation,
 * standing still and pressed down with three times the weight.
 */
import type { Connection, Placed } from '../connect/connect.ts';
import { carry } from '../connect/carry.ts';
import { findConnections } from '../connect/connect.ts';
import { aabb, dot, sub, type Mat, type V3 } from '../math.ts';
import type { PartsLibrary } from '../parts/library.ts';
import { notTechnic } from '../parts/technic.ts';
import { mechanics } from '../manager/mechanics.ts';
import { assemble, partOf, type Mechanism } from '../sim/assemble.ts';
import { buildTrains, evenRates } from '../sim/drivetrain.ts';
import type { Simulation } from '../sim/simulation.ts';
import { count } from '../text.ts';
import { round } from '../sim/stops.ts';
import { breakdown } from './assemblies.ts';
import { clashThreshold, overlapVolume, pairKey } from './collide.ts';
import type { Finding } from './findings.ts';
import { balance } from './insight.ts';
import { analyse, type Report } from './report.ts';

export type Section = 'parts' | 'structure' | 'shafts' | 'suspension' | 'weight' | 'drive';
export const SECTIONS: [Section, string][] = [
  ['parts', 'Parts'],
  ['structure', 'Structure'],
  ['shafts', 'Shafts and gears'],
  ['suspension', 'Suspension and steering'],
  ['weight', 'Weight'],
  ['drive', 'Motors and drive'],
];
export interface Check extends Finding {
  id: string;
  section: Section;
  /** the note of the knowledge base that explains it */ note?: string;
}
export interface Engineering {
  checks: Check[];
  /** what the machine consists of, as pairs of a name and a value */ figures: [string, string][];
  /** the simulation could not be run, and why */ untested: string;
  ms: number;
}
/** the physics engine is loaded only when it is needed, so it comes from outside */
export type Physics = typeof import('../sim/simulation.ts');

const M = 20;
const one = (v: number) => v.toLocaleString('en', { maximumFractionDigits: 1 });
const pct = (v: number) => Math.round(v * 100) + '%';

/** a placement of the model frame, from where the simulation has a part */
function matOf(q: { p: V3; q: { x: number; y: number; z: number; w: number } }, ldu: number): Mat {
  const { x, y, z, w } = q.q;
  return [
    q.p[0] / ldu,
    -q.p[1] / ldu,
    -q.p[2] / ldu,
    1 - 2 * (y * y + z * z),
    -2 * (x * y - z * w),
    -2 * (x * z + y * w),
    -2 * (x * y + z * w),
    1 - 2 * (x * x + z * z),
    2 * (y * z - x * w),
    -2 * (x * z - y * w),
    2 * (y * z + x * w),
    1 - 2 * (x * x + y * y),
  ];
}
interface Touch {
  /** the wheel, and what it runs into */ tyre: number;
  part: number;
}
interface Trial {
  rest: { part: number; use: number }[];
  pressed: { part: number; use: number }[];
  /** degrees to either side, per servo */ steer: { servo: number; left: number; right: number }[];
  touch: { when: 'standing' | 'steered' | 'pressed' | 'both'; l: Touch[] }[];
  fell: boolean;
}
/** stands the machine on a floor, presses it down and turns its steering, and looks each time at what the wheels touch */
function tryOut(ps: Placed[], cs: Connection[], m: Mechanism, P: Physics, reach: Map<number, number>): Trial {
  const { Simulation, SURFACES, LDU } = P;
  const out: Trial = { rest: [], pressed: [], steer: [], touch: [], fell: false };
  const tyres = ps.filter(p => p.def.role.wheel === 'tyre' || p.def.role.wheel === 'complete');
  const servos = ps.filter(p => p.def.role.motor?.servo);
  const joined = new Set(cs.map(c => pairKey(c.a, c.b)));
  const own = (t: Placed, q: Placed) => m.islandOf.get(t.id) === m.islandOf.get(q.id) || joined.has(pairKey(t.id, q.id));
  const rate = new Map<string, number>();
  const touches = (s: Simulation, c: ReturnType<Simulation['addConstruct']>): Touch[] => {
    if (!tyres.length) return [];
    const now = new Map<number, Mat>();
    for (const p of ps) {
      const q = s.pose(c, p);
      if (q && !p.def.role.spring && !p.def.role.wheel) now.set(p.id, matOf(q, LDU));
    }
    const l: Touch[] = [];
    for (const t of tyres) {
      const q = s.pose(c, t);
      if (!q) continue;
      const A = { ...t, m: matOf(q, LDU) },
        a = aabb(A.m, t.def.bd);
      for (const p of ps) {
        const mat = now.get(p.id);
        if (!mat || own(t, p)) continue;
        const b = aabb(mat, p.def.bd);
        if ([0, 1, 2].some(i => a[i] + 0.8 >= b[i + 3] || b[i] + 0.8 >= a[i + 3])) continue;
        const k = pairKey(t.id, p.id);
        if (!rate.has(k)) rate.set(k, overlapVolume(t, p));
        const lim = clashThreshold(t.def, p.def, false) + rate.get(k)!;
        if (overlapVolume(A, { ...p, m: mat }, lim * 2) > lim) l.push({ tyre: t.id, part: p.id });
      }
    }
    return l;
  };
  const low = Math.max(...ps.map(p => aabb(p.m, p.def.bd)[4]));
  for (const g of [1, 3]) {
    const s = new Simulation(P.G * g);
    try {
      // slippery, so that the steering shows its way and not the grip of tyres that stand still
      s.addFloor(SURFACES.ice);
      const c = s.addConstruct(ps, cs, [0, low * LDU + 0.02, 0], { breakable: false });
      const run = (t: number) => {
        for (let i = 0; i < t * 240; i++) s.step();
      };
      run(1.2);
      const up = s.pose(c, ps[0])!;
      const tilt = matOf(up, LDU),
        was = ps[0].m;
      // how far the whole thing has leant over: a machine that lies on its side tells nothing about its springs
      const lean = [0, 1, 2].reduce((k, i) => k + tilt[6 + i] * was[6 + i], 0);
      if (g === 1 && lean < 0.8 && !m.hinges.some(h => h.a === m.islandOf.get(ps[0].id) || h.b === m.islandOf.get(ps[0].id)))
        out.fell = true;
      const springs = s.springStates(c).map(x => ({ part: partOf(x.part), use: x.use }));
      if (g === 1) out.rest = springs;
      else out.pressed = springs;
      out.touch.push({ when: g === 1 ? 'standing' : 'pressed', l: touches(s, c) });
      if (!tyres.length) continue;
      const heading = (t: Placed): V3 => {
        const q = matOf(s.pose(c, t)!, LDU);
        const main = s.main(c).rb.rotation();
        const b = matOf({ p: [0, 0, 0], q: main }, 1);
        const d = t.def.bb.slice(3).map((v, i) => v - t.def.bb[i]);
        const a = d.indexOf(Math.min(...d));
        const w: V3 = [q[3 + a], q[6 + a], q[9 + a]];
        return [
          b[3] * w[0] + b[6] * w[1] + b[9] * w[2],
          b[4] * w[0] + b[7] * w[1] + b[10] * w[2],
          b[5] * w[0] + b[8] * w[1] + b[11] * w[2],
        ];
      };
      const flat = (v: V3) => Math.atan2(v[2], v[0]);
      const turnOf = (a: number, b: number) => {
        let d = a - b;
        while (d > Math.PI / 2) d -= Math.PI;
        while (d < -Math.PI / 2) d += Math.PI;
        return (d * 180) / Math.PI;
      };
      for (const v of servos) {
        const zero = tyres.map(t => flat(heading(t)));
        const most = () => {
          const d = tyres.map((t, i) => turnOf(flat(heading(t)), zero[i]));
          return d.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), 0);
        };
        const turn = [1, -1].map(x => {
          s.setInput(c, v.id, x, 'servo', reach.get(v.id) ?? 1);
          // until it does not turn any farther
          let was = NaN,
            is = most();
          for (let k = 0; k < 6 && !(Math.abs(is - was) < 0.4 && k > 1); k++) {
            run(0.35);
            was = is;
            is = most();
          }
          out.touch.push({ when: g === 1 ? 'steered' : 'both', l: touches(s, c) });
          return is;
        });
        if (g === 1) out.steer.push({ servo: v.id, left: Math.max(...turn.map(Math.abs)), right: Math.min(...turn.map(Math.abs)) });
        s.setInput(c, v.id, 0, 'servo', reach.get(v.id) ?? 1);
        run(0.5);
      }
    } finally {
      s.free();
    }
  }
  return out;
}

/** where an axle begins and ends, and what sits on it, measured along it */
function shaft(p: Placed, l: Connection[]) {
  const c = p.def.con.find(x => x.k === 'c' && x.g === 'M' && x.len > 12);
  if (!c || !l.length) return null;
  const u = l[0].axis;
  const line = l.filter(x => Math.abs(dot(x.axis, u)) > 0.999);
  const at = (q: V3) => dot(sub(q, [p.m[0], p.m[1], p.m[2]]), u);
  const b = aabb(p.m, p.def.bb);
  const mid = at([(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2]);
  const half = Math.max(...p.def.bb.slice(3).map((v, i) => v - p.def.bb[i])) / 2;
  const on = line.map(x => [at(x.p) - x.len / 2, at(x.p) + x.len / 2]);
  return { from: mid - half, to: mid + half, low: Math.min(...on.map(x => x[0])), high: Math.max(...on.map(x => x[1])) };
}

export function engineer(
  bricks: { id: number; part: string; m: Mat }[],
  lib: PartsLibrary,
  o: {
    technic?: boolean;
    /** how far each servo is allowed to turn, as a share of 90° */ servos?: Map<number, number>;
    /** taken from a file: what its author joined to nothing rides along in the trials, as it does in the world */ file?: boolean;
    physics?: Physics;
    progress?: (f: number, note: string) => void;
    limit?: number;
  } = {},
): Engineering {
  const t0 = Date.now();
  const checks: Check[] = [];
  const put = (id: string, section: Section, level: Finding['level'], title: string, text: string, more: Partial<Check> = {}) =>
    checks.push({ id, section, level, title, text, ...more });
  const ps: Placed[] = bricks.flatMap(b => {
    const def = lib.get(b.part);
    return def ? [{ id: b.id, def, m: b.m }] : [];
  });
  const by = new Map(ps.map(p => [p.id, p]));
  const out: Engineering = { checks, figures: [], untested: '', ms: 0 };
  if (!ps.length && !bricks.length) return out;

  // ---- parts -----------------------------------------------------------------------------
  const gone = bricks.length - ps.length,
    own = ps.filter(p => p.def.custom),
    odd = o.technic ? notTechnic(new Set(ps.map(p => p.def.id)), lib) : null;
  if (gone)
    put(
      'exist',
      'parts',
      'bad',
      `${count(gone, 'part')} unknown to the database`,
      'Their numbers are not in the parts library, so nothing about them can be checked.',
    );
  else if (own.length)
    put(
      'exist',
      'parts',
      'warn',
      `${count(own.length, 'part')} of your own`,
      'Everything else is in the verified parts database. These shapes were added by hand, and no such LEGO element is confirmed.',
      { ids: own.map(p => p.id) },
    );
  else
    put(
      'exist',
      'parts',
      'ok',
      'All parts exist',
      `${count(ps.length, 'part')} of ${count(new Set(ps.map(p => p.def.id)).size, 'kind')}, each in the parts database.`,
    );
  if (odd)
    if (odd.size)
      put(
        'technic',
        'parts',
        'bad',
        'Not only LEGO Technic',
        `${count(odd.size, 'kind')} of parts here ${odd.size === 1 ? 'is' : 'are'} not LEGO Technic.`,
        { ids: ps.filter(p => odd.has(p.def.id)).map(p => p.id) },
      );
    else put('technic', 'parts', 'ok', 'Only LEGO Technic', 'No bricks, plates or other ordinary elements were found.');

  // ---- how it is held together ---------------------------------------------------------------
  o.progress?.(0.05, 'Finding connections');
  const cs = findConnections(ps);
  const r: Report = analyse(ps, { conns: cs, progress: (f, note) => o.progress?.(0.05 + f * 0.4, note) });
  o.progress?.(0.5, 'Following shafts and gears');
  const m = assemble(ps, cs);
  const trains = buildTrains(m);
  const of = new Map<number, Connection[]>();
  for (const c of cs) for (const i of [c.a, c.b]) (of.get(i) ?? of.set(i, []).get(i)!).push(c);
  if (r.clashes.length)
    put(
      'overlaps',
      'structure',
      o.file ? 'warn' : 'bad',
      'Parts overlap',
      o.file
        ? `${count(r.clashes.length, 'pair')} of parts take up the same space. In a model that somebody drew by hand, parts often stand a little beside their place; look at each before you build it.`
        : `${count(r.clashes.length, 'pair')} of parts take up the same space, so it cannot be built like this.`,
      {
        ids: [...new Set(r.clashes.slice(0, 200).flatMap(c => [c.a, c.b]))],
      },
    );
  else
    put(
      'overlaps',
      'structure',
      'ok',
      'Every joint is possible',
      `${count(cs.length, 'joint')} checked, and no parts take up the same space.`,
    );
  if (r.pieces.length > 1)
    put(
      'pieces',
      'structure',
      'warn',
      `It is in ${r.pieces.length} pieces`,
      `${count(r.loose.length, 'part')} not joined to the main piece.`,
      {
        ids: r.loose.slice(0, 400),
      },
    );
  else put('pieces', 'structure', 'ok', 'One piece', 'Every part is joined to the rest.');
  if (r.strength) {
    const w = r.strength.worst;
    const ids = r.strength.weak.flatMap(x => [x.a, x.b]);
    const text = `At rest the most loaded joint uses ${pct(w)} of its strength, and ${pct(w * 3)} when three times the weight comes down on it.`;
    if (w >= 1) put('strength', 'structure', 'bad', 'It does not carry its own weight', text, { ids, note: 'cross-lock' });
    else if (w * 3 >= 1) put('strength', 'structure', 'warn', 'A hard landing would break it', text, { ids, note: 'cross-lock' });
    else put('strength', 'structure', 'ok', 'Strong enough with a reserve', text);
  }
  // pieces that hang on a single pin and that nothing moves or holds
  const driven = new Set(trains.filter(t => t.motors.length).flatMap(t => t.hinges));
  const held = new Set([
    ...m.springs.flatMap(s => [s.a, s.b]),
    ...m.balls.flatMap(b => [b.a, b.b]),
    ...m.rams.flatMap(x => [x.a, x.b, x.body, x.rod, x.screw]),
    ...m.struts.flatMap(s => [s.island]),
    ...m.pistons.flatMap(p => [p.rod, p.piston].flatMap(q => m.islandOf.get(q.id) ?? [])),
  ]);
  const near = new Map<number, number[]>();
  for (const h of m.hinges)
    for (const [a, b] of [
      [h.a, h.b],
      [h.b, h.a],
    ])
      (near.get(a) ?? near.set(a, []).get(a)!).push(b);
  const swings = m.hinges.filter(h => {
    if (driven.has(h.id)) return false;
    const [s] = [h.a, h.b].sort((a, b) => m.islands[a].parts.length - m.islands[b].parts.length);
    const l = m.islands[s].parts;
    return (
      near.get(s)!.length === 1 &&
      !held.has(s) &&
      l.length > 1 &&
      !l.some(p => p.def.role.wheel || p.def.role.gear || p.def.role.motor || p.def.role.differential || p.def.role.ring) &&
      // a pulley or a round lamp may turn, nobody sees a difference
      !round(l, h.p, h.axis)
    );
  });
  const loose = [
    ...new Set(
      swings.flatMap(h => m.islands[m.islands[h.a].parts.length < m.islands[h.b].parts.length ? h.a : h.b].parts.map(p => partOf(p.id))),
    ),
  ];
  if (swings.length)
    put(
      'bracing',
      'structure',
      'warn',
      `${count(swings.length, 'piece')} can swing freely`,
      'Each is held at one point, and nothing moves or stops it. If it is not a door or a cover, hold it with a second pin.',
      { ids: loose, note: 'two-pins' },
    );
  else put('bracing', 'structure', 'ok', 'Nothing hangs loose', 'Whatever is meant to stay put is held at two points or more.');

  // ---- shafts and gears --------------------------------------------------------------------
  const axles = ps.filter(p => p.def.role.axle);
  const long: { p: Placed; by: number }[] = [],
    shallow: number[] = [];
  for (const p of axles) {
    const l = of.get(p.id) ?? [];
    const s = shaft(
      p,
      l.filter(c => c.a === p.id),
    );
    if (s) {
      const spare = Math.max(s.low - s.from, s.to - s.high);
      if (spare > 1.6 * M) long.push({ p, by: spare / M });
    }
    for (const c of l) {
      if (c.kind !== 'axle' || c.a !== p.id) continue;
      const b = by.get(partOf(c.b));
      const f = b?.def.con[c.cb];
      const full = Math.min(f && 'len' in f ? f.len : M, M, p.def.role.axle! * M);
      if (b && !b.def.role.bush && c.len < full * 0.45) shallow.push(p.id, b.id);
    }
  }
  if (axles.length) {
    if (shallow.length)
      put(
        'grip',
        'shafts',
        'bad',
        'Axles are too short',
        `${count(shallow.length / 2, 'axle end')} ${shallow.length === 2 ? 'reaches' : 'reach'} less than half way into the part it has to turn, so it slips out.`,
        {
          ids: [...new Set(shallow)],
          note: 'axle-length',
        },
      );
    if (long.length)
      put(
        'length',
        'shafts',
        'info',
        `${count(long.length, 'axle')} longer than needed`,
        `The longest free end is ${one(Math.max(...long.map(x => x.by)))} modules. It does no harm as long as nothing turns there.`,
        { ids: long.map(x => x.p.id), note: 'axle-length' },
      );
    if (!shallow.length && !long.length)
      put(
        'length',
        'shafts',
        'ok',
        'Axles have the right length',
        `${count(axles.length, 'axle')} reach fully into what they turn, without long free ends.`,
      );
  }
  // shafts that carry a working gear
  const meshing = new Set(m.meshes.flatMap(g => [partOf(g.a), partOf(g.b)]));
  const lone: number[] = [];
  let shafts = 0;
  for (const x of m.islands) {
    const g = x.parts.find(p => meshing.has(partOf(p.id)) && p.def.role.gear);
    if (!g || x.parts.length > 30 || !x.parts.some(p => p.def.role.axle)) continue;
    const hs = m.hinges.filter(h => h.a === x.id || h.b === x.id);
    if (!hs.length) continue;
    shafts++;
    const u = hs[0].axis;
    const at = hs
      .filter(h => Math.abs(dot(h.axis, u)) > 0.99)
      .flatMap(h => h.conns.map(c => [dot(c.p, u) - c.len / 2, dot(c.p, u) + c.len / 2]));
    const span = Math.max(...at.map(a => a[1])) - Math.min(...at.map(a => a[0]));
    // a joint at the far end carries the shaft as well
    // and the shaft of a motor runs in its own bearings
    const jointed =
      hs.some(h => h.motor) ||
      x.parts.some(p => p.def.role.cardan || p.def.role.differential) ||
      m.balls.some(b => b.a === x.id || b.b === x.id);
    if (span < 1.3 * M && !jointed && !m.rams.some(q => q.screw === x.id)) lone.push(...x.parts.map(p => partOf(p.id)));
  }
  if (shafts)
    if (lone.length)
      put(
        'support',
        'shafts',
        'warn',
        'A gear shaft has one bearing',
        'It is held at one place only, so the gears push it aside under load and jump teeth.',
        {
          ids: [...new Set(lone)],
          note: 'axle-support',
        },
      );
    else
      put(
        'support',
        'shafts',
        'ok',
        'Gear shafts are held well',
        `${count(shafts, 'shaft')} with gears, each carried in two places or in a long bearing.`,
      );
  const locked = trains.filter(t => t.locked && t.meshes.length);
  if (m.meshes.length || r.openMeshes.length) {
    if (locked.length)
      put('locked', 'shafts', 'bad', 'Gears lock each other', 'They drive one another in opposite directions, so nothing can turn.', {
        ids: [...new Set(locked.flatMap(t => t.meshes.flatMap(i => [partOf(m.meshes[i].a), partOf(m.meshes[i].b)])))],
        note: 'gear-ring',
      });
    if (r.openMeshes.length)
      put(
        'distance',
        'shafts',
        'warn',
        'Gears at the wrong distance',
        `${count(r.openMeshes.length, 'pair')} of gears nearly touch, but their teeth do not meet.`,
        {
          ids: r.openMeshes.flat(),
          note: 'spacing',
        },
      );
    if (!locked.length && !r.openMeshes.length)
      put(
        'distance',
        'shafts',
        'ok',
        'Gears mesh properly',
        `${count(m.meshes.length, 'pair')} at the right distance, and every train can turn.`,
      );
  }

  // ---- motors ------------------------------------------------------------------------------
  const mech = mechanics(ps, r);
  if (r.motors.length) {
    const idle = r.motors.filter(x => !x.locked && !x.outputs.length);
    if (!r.powered)
      put('power', 'drive', 'bad', 'Motors have no power', 'There is no battery box and no hub in the model.', {
        ids: r.motors.map(x => x.brick),
      });
    else if (idle.length)
      put('power', 'drive', 'warn', `${count(idle.length, 'motor')} turning nothing`, 'Nothing is attached to the shaft.', {
        ids: idle.map(x => x.brick),
      });
    else
      put(
        'power',
        'drive',
        'ok',
        'Motors are in use',
        `${count(r.motors.length, 'motor')}, each turns something, and there is a power source.`,
      );
    const firm = r.motors.filter(x => (of.get(x.brick) ?? []).filter(c => c.kind !== 'axle' && c.dof !== 'ball').length < 2);
    if (firm.length)
      put(
        'mount',
        'drive',
        'warn',
        'A motor is held at one point',
        'It twists itself out of place when it works hard. Hold it on two sides.',
        { ids: firm.map(x => x.brick), note: 'motor-mount' },
      );
    else put('mount', 'drive', 'ok', 'Motors are held firmly', 'Every motor is fixed at two points or more.');
  }
  if (mech.drive && r.powered) {
    const d = mech.drive,
      share = d.pull / mech.lift.weight;
    const text = `${count(d.motors, 'driving motor')}, ${one(1 / d.ratio)} motor turns for one of the wheels. About ${one(d.speed)} cm/s without load, and ${one(d.pull)} N of push against ${one(mech.lift.weight)} N of weight.`;
    if (share < 0.3) put('traction', 'drive', 'warn', 'Geared too fast for its weight', text, { note: 'ratio' });
    else put('traction', 'drive', 'ok', 'The gearing suits the weight', text);
  }

  // ---- weight --------------------------------------------------------------------------------
  const bd = breakdown(ps, cs, new Map(), m);
  if (r.stability) {
    const t = r.stability;
    const text = t.stable
      ? `It tips over beyond ${Math.round(t.tip)}°. Its centre of mass is ${one(t.height)} cm above the ground.${t.lean > 0.7 ? ` It leans by ${one(t.lean)}°, because not everything it stands on ends at the same height.` : ''}`
      : 'Its centre of mass lies outside the area it stands on.';
    if (!t.stable) put('tipping', 'weight', 'bad', 'It falls over', text, { note: 'tipping' });
    else if (t.tip < 15) put('tipping', 'weight', 'warn', 'It tips over easily', text, { note: 'tipping' });
    else put('tipping', 'weight', 'ok', 'It stands firmly', text);
  }
  const bal = balance(ps, bd.front);
  if (bal) {
    const text = `Front wheels ${pct(bal.front)}, rear wheels ${pct(1 - bal.front)}. Left side ${pct(bal.left)}, right side ${pct(1 - bal.left)}.`;
    if (bal.front < 0.25 || bal.front > 0.75 || Math.abs(bal.left - 0.5) > 0.1)
      put('balance', 'weight', 'warn', 'Too much weight on one side', text, { note: 'nose-heavy' });
    else put('balance', 'weight', 'ok', 'The weight is shared well', text);
  }

  // ---- springs, steering, room for the wheels --------------------------------------------------
  const tyres = ps.filter(p => p.def.role.wheel === 'tyre' || p.def.role.wheel === 'complete');
  const servos = ps.filter(p => p.def.role.motor?.servo);
  if (tyres.length > 1 || m.springs.length) {
    if (!o.physics) out.untested = 'The simulation is not available here.';
    else if (ps.length > (o.limit ?? 3000))
      out.untested = `With ${count(ps.length, 'part')} this trial would take too long. Try it in the test lab.`;
    else if (r.pieces.length > 1 && r.loose.length > ps.length * 0.3) out.untested = 'The model is in several pieces. Join them first.';
    if (out.untested) put('trial', 'suspension', 'info', 'Springs and steering were not tried out', out.untested);
    else {
      o.progress?.(0.6, 'Pressing the suspension down');
      const more = o.file ? carry(ps, cs).conns : [];
      const t = more.length
        ? tryOut(ps, [...cs, ...more], assemble(ps, [...cs, ...more]), o.physics!, o.servos ?? new Map())
        : tryOut(ps, cs, m, o.physics!, o.servos ?? new Map());
      const mean = (l: { use: number }[]) => l.reduce((s, x) => s + x.use, 0) / (l.length || 1);
      if (t.rest.length) {
        const a = mean(t.rest),
          b = mean(t.pressed);
        const ids = t.rest.map(x => x.part);
        const text = `Standing still the shock absorbers are pressed in by ${pct(Math.max(0, a))} of their stroke, and by ${pct(Math.max(0, b))} under three times the weight.`;
        if (b - a < 0.05 && a < 0.9)
          put('travel', 'suspension', 'bad', 'The suspension does not move', text, { ids, note: 'motion-ratio' });
        else if (a > 0.8) put('travel', 'suspension', 'warn', 'The springs are too soft', text, { ids, note: 'spring-choice' });
        else if (b < 0.12) put('travel', 'suspension', 'warn', 'The springs are too hard', text, { ids, note: 'spring-choice' });
        else put('travel', 'suspension', 'ok', 'The suspension works', text, { ids });
      } else if (m.springs.length === 0 && tyres.length > 2)
        put('travel', 'suspension', 'info', 'No springs', 'The wheels are fixed to the frame. On uneven ground a wheel may lift off.', {
          note: 'pendular',
        });
      if (servos.length) {
        const w = t.steer.reduce((a, b) => (b.left > a.left ? b : a), { servo: 0, left: 0, right: 0 });
        const text = `The wheels turn up to ${Math.round(w.left)}° one way and ${Math.round(w.right)}° the other.`;
        const ids = servos.map(p => p.id);
        if (!r.powered) put('steering', 'suspension', 'info', 'The steering was not tried out', 'The servo motor has no power.', { ids });
        else if (w.left < 5)
          put('steering', 'suspension', 'bad', 'The steering does not turn the wheels', text, { ids, note: 'servo-gear' });
        else if (w.left < 15 || w.right < w.left * 0.6)
          put('steering', 'suspension', 'warn', 'The steering angle is small or uneven', text, { ids, note: 'ackermann' });
        else put('steering', 'suspension', 'ok', 'The steering works', text, { ids });
      }
      if (tyres.length) {
        const hit = (l: Trial['touch']) => l.flatMap(x => x.l);
        const soon = hit(t.touch.filter(x => x.when === 'standing' || x.when === 'steered')),
          late = hit(t.touch.filter(x => x.when === 'pressed' || x.when === 'both'));
        const ids = (l: Touch[]) => [...new Set(l.flatMap(x => [x.tyre, x.part]))];
        const steered = servos.length && r.powered ? ', also with the steering turned fully' : '';
        if (soon.length)
          put(
            'room',
            'suspension',
            'bad',
            'A wheel rubs against the model',
            'It touches other parts already in normal driving, so it cannot turn freely.',
            { ids: ids(soon), note: 'no-room' },
          );
        else if (late.length)
          put(
            'room',
            'suspension',
            'warn',
            'A wheel touches when pressed in',
            'In normal driving there is room. When the springs are pressed in fully, the tyre meets other parts.',
            {
              ids: ids(late),
              note: 'no-room',
            },
          );
        else
          put('room', 'suspension', 'ok', 'The wheels have room', `They touch nothing at rest or under three times the weight${steered}.`);
      }
      if (t.fell)
        put(
          'upright',
          'suspension',
          'warn',
          'It did not stay upright',
          'The model leant over during the trial, so the figures above say little.',
        );
    }
  }
  // arms and platforms that a motor moves
  const arms = r.motors.length ? trains.filter(t => t.motors.length && !t.locked && !t.hinges.some(h => rolls(m, h))) : [];
  const moving = arms.reduce((n, t) => n + (evenRates(t, t.motors[0]).size > 1 ? 1 : 0), 0);

  // ---- figures -----------------------------------------------------------------------------
  const n = (f: (p: Placed) => unknown) => ps.filter(f).length;
  const kinds: [string, number][] = [
    ['Moving joints', r.moving],
    ['Gear pairs', m.meshes.length],
    ['Differentials', n(p => p.def.role.differential)],
    ['Universal joints', n(p => p.def.role.cardan)],
    ['Shock absorbers', n(p => p.def.role.spring)],
    ['Motors', r.motors.length],
    ['Machines moved by motors', moving],
    ['Actuators and cylinders', m.rams.length],
    ['Chains and tracks', m.belts.length],
    ['Pistons', m.pistons.length],
    ['Wheels', tyres.length],
  ];
  out.figures = [
    ['Parts', ps.length.toLocaleString('en')],
    ['Kinds of parts', String(new Set(ps.map(p => p.def.id)).size)],
    ['Mass, computed', r.mass < 1000 ? `${Math.round(r.mass)} g` : `${(r.mass / 1000).toFixed(2)} kg`],
    ['Size', `${one(r.size[0])} × ${one(r.size[2])} × ${one(r.size[1])} cm`],
    ...kinds.filter(k => k[1]).map(([k, v]): [string, string] => [k, String(v)]),
  ];
  const L = { bad: 0, warn: 1, info: 2, ok: 3 };
  const S = SECTIONS.map(s => s[0]);
  checks.sort((a, b) => S.indexOf(a.section) - S.indexOf(b.section) || L[a.level] - L[b.level]);
  o.progress?.(1, 'Done');
  out.ms = Date.now() - t0;
  return out;
}
/** does this hinge carry a wheel of the machine? */
const rolls = (m: Mechanism, h: number) =>
  [m.hinges[h].a, m.hinges[h].b].some(i => m.islands[i].parts.length < 40 && m.islands[i].parts.some(p => p.def.role.wheel));

/** the verdict in one word, from the worst of the checks */
export const verdict = (e: Engineering): 'bad' | 'warn' | 'ok' =>
  e.checks.some(c => c.level === 'bad') ? 'bad' : e.checks.some(c => c.level === 'warn') ? 'warn' : 'ok';
export const VERDICT = { bad: 'It has faults that must be repaired', warn: 'It works, with weak points', ok: 'It passed every check' };
