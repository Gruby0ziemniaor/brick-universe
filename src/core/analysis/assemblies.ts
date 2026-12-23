/**
 * Takes a model apart into the assemblies a builder would name: bodywork, chassis, front and rear suspension, engine, drive,
 * steering, wheels, electrics. What a part belongs to follows from the mechanism (what turns, what is sprung, what the servo
 * moves), and only then from the groups of the model and the names of its parts. Also works out where each assembly has to go
 * so that all of them can be seen at once.
 */
import type { Connection, Placed } from '../connect/connect.ts';
import { aabb, add, mulS, norm, sub, xf, type V3 } from '../math.ts';
import { assemble, partOf, type Mechanism } from '../sim/assemble.ts';
import { buildTrains } from '../sim/drivetrain.ts';

export type System =
  | 'body'
  | 'cabin'
  | 'chassis'
  | 'engine'
  | 'electrics'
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
      claim([s.part], ...suspension(at(by.get(s.part)!)[2]));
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

  // ---- the solid middle: chassis and bodywork, or floors ------------------------------------
  const machine = drives || m.hinges.length > 0;
  const left = rest().filter(p => m.islandOf.get(p.id) === undefined || m.islandOf.get(p.id) === main.id);
  const technic = left.filter(p => !isSystem(p.def.name));
  const others = new Set(left.map(p => groups.get(p.id)).filter(g => g !== undefined)).size;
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
  'electrics',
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
  'engine',
  'differential',
  'suspension',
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
export function offsets(l: Assembly[], t: number, fixed: ReadonlySet<string> = new Set(), scale = 1): Map<string, V3> {
  const by = new Map(l.map(a => [a.key, a]));
  const out = new Map<string, V3>();
  const at = (a: Assembly): V3 => {
    const was = out.get(a.key);
    if (was) return was;
    const own = fixed.has(a.key) ? ([0, 0, 0] as V3) : mulS(a.move, stage(a, t) * scale);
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
  electrics: 'Feeds the motors. It is heavy, so it belongs low down and near the middle.',
  drive: 'Carries the rotation from the motor to the axles. The gears set how fast and how strongly the wheels turn.',
  differential: 'Lets the left and the right wheel turn at different speeds in a bend, while both are still driven.',
  steering: 'Turns the front wheels left and right. The rods move both wheels together.',
  suspension: 'Arms and shock absorbers let each wheel follow the ground while the body stays calm.',
  wheels: 'Tyre and rim. The tyre grips the ground; its size also changes speed and pulling power.',
  module: 'A part of the machine that moves as one piece.',
  level: 'One layer of the build.',
};
