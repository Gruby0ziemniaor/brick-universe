/**
 * Takes a model apart into the assemblies a builder would name: bodywork, chassis, front and rear suspension, engine, drive,
 * steering, wheels, electrics. What a part belongs to follows from the mechanism (what turns, what is sprung, what the servo
 * moves), and only then from the groups of the model and the names of its parts. Also works out where each assembly has to go
 * so that all of them can be seen at once.
 */
import type { Connection, Placed } from '../connect/connect.ts';
import { aabb, add, mulS, norm, sub, xf, type V3 } from '../math.ts';
import { assemble, partOf, shockParts, type Mechanism } from '../sim/assemble.ts';
import { buildTrains } from '../sim/drivetrain.ts';

export type System =
  | 'body'
  | 'cabin'
  | 'chassis'
  | 'engine'
  | 'pistons'
  | 'electrics'
  | 'gearbox'
  | 'drive'
  | 'differential'
  | 'steering'
  | 'suspension'
  | 'wheels'
  | 'module'
  | 'level';
export interface Assembly {
  key: string;
  system: System;
  name: string;
  parts: number[];
  /** it travels with this one when that one is taken off */ parent?: string;
  /** g */ mass: number;
  /** model frame, LDU */ centre: V3;
  /** how far it has to move from its parent, LDU */ move: V3;
  /** when it leaves, 0 = first … 1 = last */ order: number;
}
export interface Breakdown {
  assemblies: Assembly[];
  of: Map<number, string>;
  /** -1 when the front points to -z, as usual */ front: 1 | -1;
}

const GAP = 40;
const isSystem = (name: string) =>
  /^[~=_|]*(Brick|Plate|Tile|Slope|Wing|Wedge|Window|Door|Glass|Panel|Arch|Cylinder|Cone|Dish|Hinge|Baseplate|Fence|Plant|Bar|Car|Windscreen)\b/.test(
    name,
  );

type Draft = { system: System; name: string; parent?: string; dir: V3 | 'side' };

/** groups a builder would call bodywork, whatever they are screwed to; the names come from the designs of this program and from LDraw files */
const OUTSIDE =
  /\b(body|bodywork|mudguards?|fenders?|bonnet|hood|doors?|cabin|cab|roof|front|rear|bumper|seats?|spoiler|wing|armour|skirts|shell|panels?|tank and seat|head)\b/i;
const axis = /^(front|rear) (axle|suspension|wheel)/i;

export function breakdown(ps: Placed[], cs: Connection[], groups: Map<number, string> = new Map(), given?: Mechanism): Breakdown {
  const by = new Map(ps.map(p => [p.id, p]));
  const of = new Map<number, string>();
  const drafts = new Map<string, Draft>();
  const out: Breakdown = { assemblies: [], of, front: -1 };
  if (!ps.length) return out;
  const m = given ?? assemble(ps, cs);
  const at = (p: Placed) => xf(p.m, p.def.com);
  const claim = (ids: Iterable<number>, key: string, d: Draft) => {
    for (const id of ids) {
      const i = partOf(id);
      if (by.has(i) && !of.has(i)) {
        of.set(i, key);
        if (!drafts.has(key)) drafts.set(key, d);
      }
    }
  };
  const isl = (i: number) => m.islands[i].parts.map(p => p.id);
  // ---- wheels, axles and which end is the front -----------------------------------
  const wheelParts = ps.filter(p => p.def.role.wheel);
  const tyres = wheelParts.filter(p => p.def.role.wheel !== 'rim');
  const wheels: { ids: number[]; c: V3; island: number }[] = [];
  const width = (p: Placed) => {
    const b = p.def.bb;
    return Math.min(b[3] - b[0], b[4] - b[1], b[5] - b[2]);
  };
  for (const t of [...tyres, ...wheelParts.filter(p => p.def.role.wheel === 'rim')]) {
    const c = at(t);
    if (wheels.some(w => w.ids.includes(t.id))) continue;
    const ids = wheelParts.filter(q => q === t || norm(sub(at(q), c)) < width(t) * 0.7).map(q => q.id);
    const big = Math.max(...t.def.bb.slice(3).map((v, i) => v - t.def.bb[i])) / 2;
    if (t.def.role.wheel === 'rim' && ids.length === 1 && big < 30) continue; // a pulley, not a wheel
    wheels.push({ ids, c, island: m.islandOf.get(t.id) ?? -1 });
  }
  // the island everything else hangs on: the one that carries the wheels, or the biggest
  const biggest = m.islands.reduce((a, b) => (b.parts.length > a.parts.length ? b : a), m.islands[0]);
  const carried = m.islands.map(() => 0);
  const rolling = new Set(wheels.map(w => w.island));
  for (const h of m.hinges) if (rolling.has(h.a) !== rolling.has(h.b)) carried[rolling.has(h.a) ? h.b : h.a]++;
  const most = carried.indexOf(Math.max(...carried));
  const main = carried[most] >= 3 && m.islands[most].parts.length >= 10 ? m.islands[most] : biggest;
  const wheelIslands = new Set(wheels.map(w => w.island).filter(i => i >= 0 && i !== main.id));
  // the parts that hold a wheel but swing or steer themselves
  const knuckles = new Set<number>();
  for (const h of m.hinges)
    for (const [w, k] of [
      [h.a, h.b],
      [h.b, h.a],
    ])
      if (wheelIslands.has(w) && k !== main.id && !wheelIslands.has(k) && m.balls.some(b => b.a === k || b.b === k)) knuckles.add(k);

  const trains = buildTrains(m);
  const near = (i: number): number[] => [
    ...m.hinges.flatMap(h => (h.a === i ? [h.b] : h.b === i ? [h.a] : [])),
    ...m.balls.flatMap(h => (h.a === i ? [h.b] : h.b === i ? [h.a] : [])),
    ...m.struts.flatMap(h => (h.rod ? (h.a === i ? [h.island, h.b] : h.b === i ? [h.island, h.a] : []) : [])),
  ];
  const shafts = (t: (typeof trains)[0]) => new Set(t.hinges.flatMap(h => [m.hinges[h].a, m.hinges[h].b]).filter(i => i !== main.id));
  const servoOf = (t: (typeof trains)[0]) => t.motors.some(h => by.get(m.hinges[h].motor!.brick)?.def.role.motor?.servo);
  // what a servo moves, as far as the parts that hold the wheels
  /** assemblies that sit on a moving piece and leave together with it: key -> island */
  const lower = new Map<string, number>();
  const steered = new Set<number>(),
    steering = new Set<number>(),
    servos = new Set<number>();
  for (const t of trains.filter(servoOf)) {
    const seen = new Set<number>([main.id]),
      q = [...shafts(t)],
      hit: number[] = [];
    for (const i of q) seen.add(i);
    while (q.length) {
      const i = q.pop()!;
      if (knuckles.has(i) || wheelIslands.has(i)) {
        hit.push(i);
        continue;
      }
      for (const j of near(i))
        if (!seen.has(j)) {
          seen.add(j);
          q.push(j);
        }
    }
    if (!hit.length) continue;
    for (const i of hit) steered.add(i);
    for (const i of seen) if (i !== main.id && !hit.includes(i)) steering.add(i);
    for (const h of t.motors) servos.add(m.hinges[h].motor!.brick);
  }
  const zs = wheels.map(w => w.c[2]).sort((a, b) => a - b);
  const axles: number[] = [];
  for (const z of zs) if (!axles.length || z - axles[axles.length - 1] > 60) axles.push(z);
  const zSteer = [...steered].map(i => m.islands[i].com[2]);
  const middle = axles.length ? (axles[0] + axles[axles.length - 1]) / 2 : 0;
  if (zSteer.length && zSteer.reduce((a, b) => a + b, 0) / zSteer.length > middle + 30) out.front = 1;
  const F: V3 = [0, 0, out.front];
  const axleOf = (z: number) => axles.reduce((b, v, i) => (Math.abs(v - z) < Math.abs(axles[b] - z) ? i : b), 0);
  const place = (z: number): 'front' | 'rear' | 'middle' => {
    const i = out.front < 0 ? axleOf(z) : axles.length - 1 - axleOf(z);
    return i === 0 ? 'front' : i === axles.length - 1 ? 'rear' : 'middle';
  };
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
  const drives = axles.length > 0;

  // ---- wheels ------------------------------------------------------------------
  const sprung = m.springs.length > 0;
  const suspension = (z: number): [string, Draft] => {
    const w = place(z);
    return ['suspension-' + w, { system: 'suspension', name: cap(w) + ' suspension', dir: w === 'rear' ? mulS(F, -1) : F }];
  };
  const midX = wheels.length ? wheels.reduce((s, w) => s + w.c[0], 0) / wheels.length : 0;
  for (const w of wheels) {
    const side = w.c[0] - midX;
    // seen from the driver's seat: with the front at -z and up at -y, the left hand points to +x
    const left = side * out.front < 0;
    const where = axles.length > 1 ? place(w.c[2]) : '';
    const name = Math.abs(side) < 12 ? 'Wheel' : `Wheel, ${where ? where + ' ' : ''}${left ? 'left' : 'right'}`;
    const key = `wheel-${where || 'x'}-${Math.abs(side) < 12 ? 'mid' : left ? 'left' : 'right'}`;
    claim(w.ids, key, { system: 'wheels', name, dir: 'side', ...(sprung ? { parent: suspension(w.c[2])[0] } : {}) });
  }

  // ---- motors and electrics --------------------------------------------------------
  claim(servos, 'steering', { system: 'steering', name: 'Steering', dir: F });
  // motors and shafts on a turning platform or a boom stay with it
  const motors = ps.filter(p => p.def.role.motor && !of.has(p.id) && m.islandOf.get(p.id) === main.id);
  claim(
    motors.map(p => p.id),
    'engine',
    { system: 'engine', name: motors.length > 1 ? 'Motors' : 'Engine', dir: [0, -1, 0] },
  );
  // pistons with their crankshaft: what holds the cylinders stays with the frame
  const engineParts = new Set([
    ...m.pistons.flatMap(p => [p.rod.id, p.piston.id, ...isl(m.islandOf.get(p.crank)!)]),
    ...ps.filter(p => /^[~=_|]*Technic Engine (Crankshaft|Piston|Connecting|Cylinder)/.test(p.def.name)).map(p => p.id),
  ]);
  if (engineParts.size > 3) claim(engineParts, 'pistons', { system: 'pistons', name: 'Piston engine', dir: [0, -1, 0] });
  claim(
    ps
      .filter(
        p => !p.def.role.motor && (p.def.role.battery || /^[~=_|]*(Electric|Light)\b/.test(p.def.name)) && m.islandOf.get(p.id) === main.id,
      )
      .map(p => p.id),
    'electrics',
    { system: 'electrics', name: 'Battery and electrics', dir: [0, -1, 0] },
  );

  // ---- what the servo moves, what the motors turn, what is sprung ------------------------
  for (const i of steering) claim(isl(i), 'steering', { system: 'steering', name: 'Steering', dir: F });
  for (const s of m.struts)
    if (s.rod && steering.has(s.island)) claim(isl(s.island), 'steering', { system: 'steering', name: 'Steering', dir: F });
  for (const p of ps)
    if (p.def.role.differential) {
      const z = at(p)[2];
      const w = axles.length > 1 ? place(z) : '';
      const d: Draft = {
        system: 'differential',
        name: w ? `${cap(w)} differential and half shafts` : 'Differential',
        dir: [0, 1, 0],
        ...(sprung ? { parent: suspension(z)[0] } : {}),
      };
      const key = 'differential' + (w ? '-' + w : '');
      claim(isl(m.islandOf.get(p.id)!), key, d);
      // what turns inside it, and the shafts from there to the wheels
      const c = at(p);
      for (const x of m.islands) {
        if (x === main || steering.has(x.id) || !x.parts.some(q => q.def.role.gear || q.def.role.axle || q.def.role.cardan)) continue;
        if (Math.abs(x.com[2] - c[2]) < 24 && Math.abs(x.com[1] - c[1]) < 30 && !knuckles.has(x.id)) claim(isl(x.id), key, d);
      }
    }
  const turned = trains.filter(t => t.motors.length && !servoOf(t));
  // a gearbox is where driving rings change what turns what; a fixed pair of gears belongs to the drive
  const rings = new Map(m.shifts.map(s => [s.island, s]));
  for (const t of trains) {
    if (servoOf(t)) continue;
    const l = shafts(t);
    const own = [...l].filter(i => rings.has(i) || m.islands[i].parts.some(p => p.def.role.clutch || p.def.role.ring));
    if (!own.length) continue;
    const box = grown(bounds(own.flatMap(i => m.islands[i].parts)), 24);
    const inside = [...l].filter(
      i => own.includes(i) || (!wheelIslands.has(i) && !knuckles.has(i) && within(bounds(m.islands[i].parts), box) && !steering.has(i)),
    );
    for (const i of inside) claim(isl(i), 'gearbox', { system: 'gearbox', name: 'Gearbox', dir: [0, 1, 0] });
  }
  const onMain = new Set(m.hinges.flatMap(h => (h.a === main.id ? [h.b] : h.b === main.id ? [h.a] : [])));
  for (const t of turned)
    for (const i of shafts(t)) {
      if (!onMain.has(i)) continue;
      if (steering.has(i) || knuckles.has(i)) continue;
      // big pieces that turn (a slewing platform, sails) are assemblies of their own
      if (m.islands[i].parts.length > 14 || (wheelIslands.has(i) && !m.islands[i].parts.some(q => q.def.role.gear))) continue;
      claim(isl(i), 'drive', { system: 'drive', name: 'Drive shaft and gears', dir: [0, 1, 0] });
    }
  for (const s of m.struts) if (!s.rod) claim(isl(s.island), 'drive', { system: 'drive', name: 'Drive shaft and gears', dir: [0, 1, 0] });
  if (drives) {
    for (const s of m.springs) {
      claim(shockParts(s), ...suspension(at(by.get(s.part)!)[2]));
      for (const i of [s.a, s.b]) if (i !== main.id && m.islands[i].parts.length < 60) claim(isl(i), ...suspension(m.islands[i].com[2]));
    }
    for (const i of knuckles) claim(isl(i), ...suspension(m.islands[i].com[2]));
    for (const b of m.balls)
      for (const i of [b.a, b.b])
        if (i !== main.id && !steering.has(i) && m.islands[i].parts.length < 60) claim(isl(i), ...suspension(m.islands[i].com[2]));
    for (const s of m.struts) if (s.rod) claim(isl(s.island), ...suspension(m.islands[s.island].com[2]));
    // hubs and the like that turn with a wheel
    for (const w of wheels)
      if (wheelIslands.has(w.island) && m.islands[w.island].parts.length < 30)
        claim(isl(w.island), of.get(w.ids[0])!, drafts.get(of.get(w.ids[0])!)!);
  }

  // ---- tracks and chains -------------------------------------------------------------------
  // a chain drives a wheel; a track is what the machine stands on
  const treads = ps.filter(p => p.def.role.tread && !of.has(p.id));
  const isChain = (p: Placed) => !/\bTread\b/i.test(p.def.name);
  claim(
    treads.filter(isChain).map(p => p.id),
    'drive',
    { system: 'drive', name: 'Drive shaft and gears', dir: [0, 1, 0] },
  );
  const crawl = treads.filter(p => !isChain(p));
  if (crawl.length) {
    const b = bounds(crawl),
      mid = (b[0] + b[3]) / 2;
    const both = b[3] - b[0] > 120;
    for (const s of both ? [1, -1] : [0]) {
      const l = crawl.filter(p => !both || Math.sign(at(p)[0] - mid) === s);
      const left = s * -out.front > 0;
      claim(
        l.map(p => p.id),
        both ? `track-${left ? 'left' : 'right'}` : 'track',
        { system: 'wheels', name: both ? (left ? 'Left track' : 'Right track') : 'Tracks', dir: 'side' },
      );
    }
  }
  // the motors of an undercarriage that turns under the machine, with their shafts
  const runs = new Set(m.belts.flatMap(b => b.wheels.map(w => w.island)));
  for (const w of wheelIslands) runs.add(w);
  for (const t of turned) {
    const l = shafts(t);
    if (![...l].some(i => runs.has(i))) continue;
    for (const h of t.motors) {
      const i = m.hinges[h].motor!.brick,
        on = m.islandOf.get(i);
      if (of.has(i) || on === undefined || on === main.id) continue;
      claim([i], 'engine-under', { system: 'engine', name: 'Drive motors', dir: [0, -1, 0] });
      lower.set('engine-under', on);
      for (const k of l)
        if (k !== on && m.islands[k].parts.length < 14 && !runs.has(k)) {
          claim(isl(k), 'drive-under', { system: 'drive', name: 'Drive shafts to the tracks', dir: [0, 1, 0] });
          lower.set('drive-under', on);
        }
    }
  }

  // ---- the groups of the model take the rest of their parts along ------------------------
  const rest = () => ps.filter(p => !of.has(p.id));
  const members = new Map<string, Placed[]>();
  for (const p of ps) {
    const g = groups.get(p.id);
    if (g !== undefined) (members.get(g) ?? members.set(g, []).get(g)!).push(p);
  }
  for (const [name, l] of members) {
    const open = l.filter(p => !of.has(p.id));
    if (!open.length || open.some(p => isSystem(p.def.name))) continue;
    const n = new Map<string, number>();
    for (const p of l) {
      const k = of.get(p.id);
      const s = k && drafts.get(k)!.system;
      if (k && s && ['suspension', 'steering', 'drive'].includes(s)) n.set(k, (n.get(k) ?? 0) + 1);
    }
    // an axle comes off as a whole, so what is sprung counts first
    const sprungFirst = (k: string) => (k.startsWith('suspension') ? 1000 : 0);
    const [k, v] = [...n].sort((a, b) => b[1] + sprungFirst(b[0]) - a[1] - sprungFirst(a[0]))[0] ?? ['', 0];
    if (k && v > 3 && (/axle|suspension|steering|drive train/i.test(name) || open.length < v))
      claim(
        open.map(p => p.id),
        k,
        drafts.get(k)!,
      );
  }

  // ---- moving pieces of a machine: boom, stick, turret, sails ------------------------------
  // a stick hangs on a boom, and the boom on the platform that turns: each goes along with what carries it
  const carrier = new Map<number, number>([[main.id, -1]]);
  for (const q = [main.id]; q.length;) {
    const i = q.shift()!;
    for (const j of near(i))
      if (!carrier.has(j)) {
        carrier.set(j, i);
        q.push(j);
      }
  }
  const keyOf = new Map<number, string>();
  const pieces = m.islands.filter(x => x !== main && x.parts.filter(p => !of.has(partOf(p.id))).length >= 8);
  const depth = (i: number): number => (i < 0 ? 0 : 1 + depth(carrier.get(i) ?? -1));
  pieces.sort((a, b) => depth(a.id) - depth(b.id));
  let k = 0;
  const used = new Map<string, number>();
  for (const x of pieces) {
    const l = [...new Set(x.parts.map(p => partOf(p.id)))].filter(i => !of.has(i));
    const n = new Map<string, number>();
    for (const i of l) {
      const g = groups.get(i);
      if (g) n.set(g, (n.get(g) ?? 0) + 1);
    }
    const g = [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? `Moving part ${++k}`;
    used.set(g, (used.get(g) ?? 0) + 1);
    let on = carrier.get(x.id) ?? -1;
    while (on >= 0 && !keyOf.has(on)) on = carrier.get(on) ?? -1;
    const c = sub(x.com, on >= 0 ? m.islands[on].com : main.com);
    const a = Math.abs(c[1]) > 0.6 * Math.hypot(c[0], c[2]) ? 1 : Math.abs(c[0]) > Math.abs(c[2]) ? 0 : 2;
    const dir: V3 = [0, 0, 0];
    dir[a] = Math.sign(c[a]) || -1;
    const name = g + (used.get(g)! > 1 ? ' ' + used.get(g) : '');
    storeys(
      l.map(i => by.get(i)!),
      claim,
      'module',
      name,
      dir,
      undefined,
      on >= 0 ? keyOf.get(on) : undefined,
    );
    keyOf.set(x.id, 'module-' + name);
  }
  for (const [key, i] of lower) {
    const p = keyOf.get(i),
      d = drafts.get(key);
    if (p && d) d.parent = p;
  }
  for (const b of m.belts) {
    const p = keyOf.get(b.carrier),
      k = of.get(b.links[0][0].id);
    if (p && k?.startsWith('track')) drafts.get(k)!.parent = p;
  }

  // ---- the solid middle: chassis and bodywork, or floors ------------------------------------
  const machine = drives || m.hinges.length > 0;
  const left = rest().filter(p => m.islandOf.get(p.id) === undefined || m.islandOf.get(p.id) === main.id);
  const technic = left.filter(p => !isSystem(p.def.name));
  const others = new Set(left.map(p => groups.get(p.id)).filter(g => g !== undefined)).size;
  // a frame of beams with bodywork of beams and panels on it: names and shapes do not tell them apart, the load does
  if (machine && left.length > 24 && technic.length > left.length * 0.9) {
    const b = clad(left, cs, by, of, drafts, groups);
    for (const [kind, ids] of b)
      if (ids.length)
        claim(
          ids,
          kind,
          kind === 'electrics'
            ? { system: 'electrics', name: 'Battery and electrics', dir: [0, -1, 0] }
            : kind === 'cabin'
              ? { system: 'cabin', name: 'Cabin and roof', dir: [0, -1, 0] }
              : { system: 'body', name: 'Bodywork', dir: [0, -1, 0] },
        );
  }
  if (machine && technic.length > 3) {
    // plates in a group of beams belong to the frame, bricks in a group of their own do not
    const frame = new Set<string>();
    for (const [name, l] of members) {
      const s = l.filter(p => isSystem(p.def.name)).length;
      if (l.length > 3 && s / l.length < 0.35) frame.add(name);
    }
    claim(
      left.filter(p => !isSystem(p.def.name) || frame.has(groups.get(p.id) ?? '')).map(p => p.id),
      'chassis',
      { system: 'chassis', name: drives ? 'Chassis' : 'Frame', dir: [0, 0, 0] },
    );
    storeys(
      left.filter(p => !of.has(p.id)),
      claim,
      'body',
      drives ? 'Bodywork' : 'Bricks',
      [0, -1, 0],
      drives && !pieces.length ? 'Cabin and roof' : undefined,
    );
  } else if (others > 1) {
    for (const p of left)
      claim([p.id], 'module-' + (groups.get(p.id) ?? 'Other parts'), {
        system: 'module',
        name: groups.get(p.id) ?? 'Other parts',
        dir: [0, -1, 0],
      });
  } else levels(left, claim);

  // ---- single pins and bushes go with whatever they are stuck into ---------------------------
  for (let turn = 0; turn < 6; turn++) {
    const open = new Set(rest().map(p => p.id));
    if (!open.size) break;
    const found = new Map<number, string>();
    for (const c of cs)
      for (const [a, b] of [
        [c.a, c.b],
        [c.b, c.a],
      ])
        if (open.has(a) && !found.has(a) && of.has(b) && !of.get(b)!.startsWith('wheel')) found.set(a, of.get(b)!);
    for (const [i, key] of found) claim([i], key, drafts.get(key)!);
    if (!found.size) break;
  }
  claim(
    rest().map(p => p.id),
    'module-Other parts',
    { system: 'module', name: 'Other parts', dir: [0, -1, 0] },
  );
  layout(out, drafts, by);
  return out;
}

const grown = (b: number[], by: number) => b.map((v, i) => (i < 3 ? v - by : v + by));
const within = (b: number[], o: number[]) => [0, 1, 2].every(i => b[i] >= o[i] && b[i + 3] <= o[i + 3]);
/**
 * Bodywork of a studless model. The frame is what carries: the parts that wheels, springs, shafts and motors are fixed to, the
 * shortest ways between them, and what closes a loop with those. Whatever only hangs on this frame is bodywork. Groups that
 * the builder named keep together.
 */
function clad(
  left: Placed[],
  cs: Connection[],
  by: Map<number, Placed>,
  of: Map<number, string>,
  drafts: Map<string, Draft>,
  groups: Map<number, string>,
): [kind: 'body' | 'cabin' | 'electrics', ids: number[]][] {
  const open = new Set(left.map(p => p.id));
  const near = new Map<number, Set<number>>(left.map(p => [p.id, new Set()]));
  const seeds = new Set<number>();
  const carries: System[] = ['engine', 'pistons', 'gearbox', 'drive', 'differential', 'steering', 'suspension', 'wheels', 'module'];
  for (const c of cs)
    for (const [a, b] of [
      [c.a, c.b],
      [c.b, c.a],
    ]) {
      if (!open.has(a)) continue;
      if (open.has(b)) near.get(a)!.add(b);
      else if (of.has(b) && carries.includes(drafts.get(of.get(b)!)!.system)) seeds.add(a);
    }
  const panel = (i: number) => /^[~=_|]*Technic Panel\b/.test(by.get(i)!.def.name);
  const pin = (i: number) => !!by.get(i)!.def.role.pin || /^[~=_|]*Technic (Pin|Axle|Bush)\b/.test(by.get(i)!.def.name);
  // the shortest ways between the places that carry something
  const core = new Set<number>();
  const start = [...seeds].filter(i => !panel(i)).sort((a, b) => by.get(b)!.def.mass - by.get(a)!.def.mass);
  if (!start.length) return [];
  core.add(start[0]);
  const goal = new Set(start);
  goal.delete(start[0]);
  while (goal.size) {
    const from = new Map<number, number>();
    let wave = [...core],
      hit = -1;
    const seen = new Set(core);
    while (wave.length && hit < 0) {
      const next: number[] = [];
      for (const i of wave)
        for (const k of near.get(i)!) {
          if (seen.has(k) || panel(k)) continue;
          seen.add(k);
          from.set(k, i);
          if (goal.has(k)) {
            hit = k;
            break;
          }
          next.push(k);
        }
      wave = next;
    }
    if (hit < 0) {
      // carried by a panel, or on a piece of its own
      const i = goal.values().next().value!;
      core.add(i);
      goal.delete(i);
      continue;
    }
    for (let i: number | undefined = hit; i !== undefined && !core.has(i); i = from.get(i)) {
      core.add(i);
      goal.delete(i);
    }
  }
  const frame = (i: number) => /^[~=_|]*Technic Beam .* with (Open|Closed) Center|Frame/i.test(by.get(i)!.def.name);
  for (const p of left) if (frame(p.id)) core.add(p.id);
  // a beam that joins two carrying ones closes a loop with them: it stiffens the frame
  const beams = (i: number) => {
    const s = new Set<number>();
    for (const k of near.get(i)!)
      if (!pin(k)) s.add(k);
      else for (const q of near.get(k)!) if (q !== i && !pin(q)) s.add(q);
    return s;
  };
  const floor = bounds([...core].map(i => by.get(i)!));
  const more = left
    .filter(p => !core.has(p.id) && !pin(p.id) && !panel(p.id))
    .filter(p => {
      const b = aabb(p.m, p.def.bb);
      return b[1] > floor[1] - 30 && [...beams(p.id)].filter(k => core.has(k)).length >= 2;
    });
  for (const p of more) core.add(p.id);

  const out = { body: [] as number[], cabin: [] as number[], electrics: [] as number[] };
  const all = bounds(left),
    high = all[1] + (all[4] - all[1]) * 0.42;
  const put = (l: number[], name?: string) => {
    const box = bounds(l.map(i => by.get(i)!));
    const roof = name ? /\b(cabin|cab|roof)\b/i.test(name) : (box[1] + box[4]) / 2 < high && box[4] < all[1] + (all[4] - all[1]) * 0.7;
    (roof ? out.cabin : out.body).push(...l);
  };
  // the groups of the model first: a group is bodywork by its name, or because hardly any of it carries
  const units = new Map<string, number[]>();
  const loose: number[] = [];
  for (const p of left) {
    const g = groups.get(p.id);
    if (g !== undefined && new Set(groups.values()).size > 2) (units.get(g) ?? units.set(g, []).get(g)!).push(p.id);
    else loose.push(p.id);
  }
  for (const [name, l] of units) {
    const load = l.filter(i => core.has(i)).length / l.length;
    const has = [...by.values()].some(p => p.def.role.battery && groups.get(p.id) === name);
    if (has && load < 0.5) out.electrics.push(...l);
    else if (!axis.test(name) && OUTSIDE.test(name)) put(l, name);
    else if (l.length > 5 && load < 0.12 && l.some(panel)) put(l, name);
  }
  // without groups: whatever comes off in one piece once the frame is taken away
  const wait = new Set(loose.filter(i => !core.has(i)));
  while (wait.size) {
    const l = [wait.values().next().value!];
    wait.delete(l[0]);
    for (const i of l)
      for (const k of near.get(i)!)
        if (wait.has(k)) {
          wait.delete(k);
          l.push(k);
        }
    const big = l.filter(i => !pin(i));
    if (big.length > 3 || big.some(panel)) put(l);
  }
  // one piece on top of a machine is its bodywork, not a cabin
  if (!out.body.length && !units.size) out.body = out.cabin.splice(0);
  // nothing would be left of the frame: then the split means nothing
  const n = out.body.length + out.cabin.length + out.electrics.length;
  return n < left.length * 0.94 ? (Object.entries(out) as [keyof typeof out, number[]][]) : [];
}

type Claim = (ids: Iterable<number>, key: string, d: Draft) => void;
/** big bodies come off in two storeys, so that one can look inside */
function storeys(
  l: Placed[],
  claim: Claim,
  system: 'body' | 'module',
  name: string,
  dir: V3,
  top = name + ', upper part',
  parent?: string,
) {
  if (!l.length) return;
  const box = bounds(l);
  const h = box[4] - box[1];
  const up = l.filter(p => xf(p.m, p.def.com)[1] < box[1] + h * 0.42);
  const two = l.length > 150 && h > 130 && up.length > 20 && up.length < l.length;
  const key = system === 'body' ? system : 'module-' + name;
  if (two)
    claim(
      up.map(p => p.id),
      system === 'body' ? 'cabin' : key + '-top',
      { system: system === 'body' ? 'cabin' : 'module', name: top, dir: [0, -1, 0], ...(system === 'module' ? { parent: key } : {}) },
    );
  claim(
    l.map(p => p.id),
    key,
    { system, name: two ? name + ', lower part' : name, dir, ...(parent ? { parent } : {}) },
  );
}
/** a building or a sculpture is lifted apart floor by floor */
function levels(l: Placed[], claim: Claim) {
  if (!l.length) return;
  const box = bounds(l);
  const n = l.length < 12 ? 1 : Math.max(2, Math.min(6, Math.round((box[4] - box[1]) / 120)));
  for (const p of l) {
    const i = Math.min(n - 1, Math.max(0, Math.floor(((box[4] - xf(p.m, p.def.com)[1]) / Math.max(1, box[4] - box[1])) * n)));
    claim([p.id], 'level-' + (i + 1), { system: 'level', name: n === 1 ? 'Model' : `Level ${i + 1}`, dir: i ? [0, -1, 0] : [0, 0, 0] });
  }
}
function bounds(l: Placed[]): number[] {
  const r = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const p of l) {
    const b = aabb(p.m, p.def.bb);
    for (let a = 0; a < 3; a++) {
      r[a] = Math.min(r[a], b[a]);
      r[a + 3] = Math.max(r[a + 3], b[a + 3]);
    }
  }
  return r;
}

/** what is put in place first when the pieces are laid out, and what comes off first */
const LAY: System[] = [
  'chassis',
  'level',
  'engine',
  'pistons',
  'electrics',
  'gearbox',
  'drive',
  'suspension',
  'differential',
  'steering',
  'body',
  'cabin',
  'module',
  'wheels',
];
const OFF: System[] = [
  'module',
  'cabin',
  'body',
  'level',
  'wheels',
  'electrics',
  'steering',
  'pistons',
  'engine',
  'differential',
  'suspension',
  'gearbox',
  'drive',
  'chassis',
];
function layout(out: Breakdown, drafts: Map<string, Draft>, by: Map<number, Placed>) {
  const parts = new Map<string, Placed[]>();
  for (const [i, k] of out.of) (parts.get(k) ?? parts.set(k, []).get(k)!).push(by.get(i)!);
  const middle = bounds([...by.values()]);
  const done: number[][] = [];
  const total = new Map<string, V3>();
  const keys = [...parts.keys()].sort((a, b) => {
    const p = drafts.get(a)!,
      q = drafts.get(b)!;
    // what carries another goes before it; otherwise from the ground up, and outwards
    const up = (k: string): string[] => (drafts.get(k)?.parent ? [drafts.get(k)!.parent!, ...up(drafts.get(k)!.parent!)] : []);
    if (up(b).includes(a)) return -1;
    if (up(a).includes(b)) return 1;
    return (
      up(a).length - up(b).length ||
      LAY.indexOf(p.system) - LAY.indexOf(q.system) ||
      bounds(parts.get(b)!)[4] - bounds(parts.get(a)!)[4] ||
      a.localeCompare(b)
    );
  });
  for (const key of keys) {
    const d = drafts.get(key)!,
      l = parts.get(key)!;
    const box = bounds(l);
    const parent = d.parent !== undefined && parts.has(d.parent) ? d.parent : undefined;
    const base = parent ? total.get(parent)! : ([0, 0, 0] as V3);
    const dir: V3 = d.dir === 'side' ? [Math.sign((box[0] + box[3]) / 2 - (middle[0] + middle[3]) / 2) || 1, 0, 0] : d.dir;
    const a = dir.findIndex(v => v !== 0);
    let move: V3 = [0, 0, 0];
    if (a >= 0 && done.length) {
      const s = dir[a];
      const me = box.map((v, i) => v + base[i % 3]);
      const o = [0, 1, 2].filter(i => i !== a);
      let need = 0;
      for (const q of done) {
        if (o.some(i => me[i] >= q[i + 3] || me[i + 3] <= q[i])) continue;
        need = Math.max(need, s > 0 ? q[a + 3] - me[a] : me[a + 3] - q[a]);
      }
      move = mulS(dir, need > 0 ? need + GAP : GAP);
    }
    const t = add(base, move);
    total.set(key, t);
    done.push(box.map((v, i) => v + t[i % 3]));
    const mass = l.reduce((s, p) => s + p.def.mass, 0);
    const c = l.reduce((s, p) => add(s, mulS(xf(p.m, p.def.com), p.def.mass / mass)), [0, 0, 0] as V3);
    out.assemblies.push({
      key,
      system: d.system,
      name: d.name,
      parts: l.map(p => p.id),
      ...(parent ? { parent } : {}),
      mass,
      centre: c,
      move,
      // of several floors or modules the highest goes first
      order:
        OFF.indexOf(d.system) +
        (d.system === 'level' || d.system === 'module' ? (0.5 * (c[1] - middle[1])) / Math.max(1, middle[4] - middle[1]) : 0),
    });
  }
  const n = [...new Set(out.assemblies.map(x => x.order))].sort((a, b) => a - b);
  for (const x of out.assemblies) x.order = n.length > 1 ? n.indexOf(x.order) / (n.length - 1) : 0;
  out.assemblies.sort((x, y) => LIST.indexOf(x.system) - LIST.indexOf(y.system) || x.name.localeCompare(y.name, 'en', { numeric: true }));
}
const LIST: System[] = [
  'cabin',
  'body',
  'chassis',
  'suspension',
  'steering',
  'engine',
  'pistons',
  'gearbox',
  'drive',
  'differential',
  'wheels',
  'electrics',
  'module',
  'level',
];

/** share of its way that an assembly has gone when the whole is taken apart by `t`, 0…1: one after the other, gently */
export function stage(a: Assembly, t: number): number {
  const len = 0.45;
  const s = a.order * (1 - len);
  const x = Math.max(0, Math.min(1, (t - s) / len));
  return x * x * (3 - 2 * x);
}
/** where every assembly is when the model is taken apart by `t`; `fixed` ones stay where they belong, unless what carries them leaves */
export function offsets(
  l: Assembly[],
  t: number,
  /** or how firmly each one stays, 0…1 */ fixed: ReadonlySet<string> | ReadonlyMap<string, number> = new Set(),
  scale = 1,
): Map<string, V3> {
  const hold = (k: string) => (fixed instanceof Map ? (fixed.get(k) ?? 0) : fixed.has(k) ? 1 : 0);
  const by = new Map(l.map(a => [a.key, a]));
  const out = new Map<string, V3>();
  const at = (a: Assembly): V3 => {
    const was = out.get(a.key);
    if (was) return was;
    const go = (1 - hold(a.key)) * stage(a, t) * scale;
    const own: V3 = go ? mulS(a.move, go) : [0, 0, 0];
    const p = a.parent !== undefined ? by.get(a.parent) : undefined;
    const v = p ? add(at(p), own) : own;
    out.set(a.key, v);
    return v;
  };
  for (const a of l) at(a);
  return out;
}
/** what an assembly is for, in plain words */
export const PURPOSE: Record<System, string> = {
  cabin: 'The roof and the windows. They keep the weather out and close the top of the body.',
  body: 'The outer shape. It carries no driving forces, so it can be changed without touching the mechanism.',
  chassis: 'The backbone. Every force from the wheels, the motor and the body runs through it, so it has to be stiff.',
  engine: 'Turns electricity into rotation. Gears after it trade speed for pulling power.',
  pistons: 'Shows how an engine works: the crankshaft moves the pistons up and down in their cylinders. A motor or the wheels turn it.',
  gearbox: 'Changes the gear while driving. A driving ring locks one of the loose gears to its shaft, and with it the speed and the pull.',
  electrics: 'Feeds the motors. It is heavy, so it belongs low down and near the middle.',
  drive: 'Carries the rotation from the motor to the axles. The gears set how fast and how strongly the wheels turn.',
  differential: 'Lets the left and the right wheel turn at different speeds in a bend, while both are still driven.',
  steering: 'Turns the front wheels left and right. The rods move both wheels together.',
  suspension: 'Arms and shock absorbers let each wheel follow the ground while the body stays calm.',
  wheels: 'Tyre and rim. The tyre grips the ground; its size also changes speed and pulling power.',
  module: 'A part of the machine that moves as one piece.',
  level: 'One layer of the build.',
};
