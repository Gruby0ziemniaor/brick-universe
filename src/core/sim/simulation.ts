/**
 * Dynamic simulation of brick constructions on the Rapier rigid-body engine.
 *
 * World units are centimetre, gram, second with Y up, so constructions keep their true size and
 * weight. Each rigid island of a construction is one body. Hinges are revolute joints; gear trains
 * and motors act on them through the drivetrain model; hard impacts are passed to the structural
 * solver, which decides which connections let go.
 */
import { ASPHALT, TRACK_GRIP, TYRE_GRIP } from './grip.ts';
import RAPIER from '@dimforge/rapier3d-compat';
import type { Connection, Placed } from '../connect/connect.ts';
import type { PartDef } from '../parts/library.ts';
import { assemble, coaxial, gearAxis, type Hinge, partOf, type Mechanism, shockParts } from './assemble.ts';
import { foldStops, tieAngle, tieShape, tiesOf, type Block, type Tie } from './ties.ts';
import type { Gears } from '../model/model.ts';
import { moveRing, placeRing, ramAt, tuneRam, type Shift } from './drives.ts';
import type { MotorSpec } from '../parts/roles.ts';
import { buildTrains, ratioFrom, solveSmall, type Train } from './drivetrain.ts';
import { Stops } from './stops.ts';
import { pairKey } from '../analysis/collide.ts';
import { type Load } from '../analysis/structure.ts';
import { findFracture, type Standing, type Fracture, type SolverCache } from '../analysis/fracture.ts';
import { dice, shell, type PartBox } from './shell.ts';
import { add, cross, dot, mulS, norm, quat, sub, unit, xd, xf, type Mat, type V3 } from '../math.ts';

export const LDU = 0.04;
/** friction of a loose pin, N·cm: about 0.2 of the weight of a small arm, at the radius of the pin */
const FREE = 0.002;
/** stiffness of a link between two balls, N/cm */
const ROD = 1500;
/** machines with steering links or shock absorbers, whose joints form closed chains, get extra rounds of the solver, each worked over more often */
const CHAIN = 20,
  WORK = 4;
/** how much stiffer a servo holds its place than a plain motor its speed, and how it slows down on the way there, 1/s */
const SERVO = 18,
  SETTLE = 20;
/** how much stiffer the teeth hold a shaft to the others than the motor holds its speed */
const FIRM = 30;
/** close to its place a servo also works off what is still missing, 1/s, up to so far beside it, rad: friction does not hold it a degree off */
const TRIM = 5,
  NEAR = 0.05;
/**
 * Load on one wheel, as a share of the machine's weight, that belongs to driving on flat ground: in a hard bend the two outer
 * wheels carry nearly everything, and the front one more than half of that. Only what comes on top is a blow.
 */
const EVERYDAY = 0.75;
/** least share of a machine's mass that each of its moving bodies has in the solver */
const LIGHT = 0.03;
export const NCM = 1e5; // 1 N·cm in g·cm²/s²
/** Hollow tyres and a stud-built chassis give by about 3 mm together, so a landing is spread over some 50 ms. */
export const TYRE_TIME = 0.05;
/** the hub brings a motor up to full speed over this time, s */
export const RAMP = 0.4;
/** steps between two looks at what a moving arm is about to touch, and the gap it keeps, rad */
const LOOK = 8;
/** how far a driven screw gives, rad at its output, under the most its motor or clutch can do; and how fast it settles, 1/s */
const SCREW_GIVE = 0.012,
  LEAD_RATE = 120;
const GAP = 0.008;
export { TRACK_GRIP, TYRE_GRIP };
/** bodies with more boxes than this collide as a merged shell */
export const SHELL_FROM = 80;
/** a construction of more parts than this has rougher shapes for what it touches: to half a centimetre instead of half that */
export const ROUGH_FROM = 900;
export const NEWTON = 1e5; // 1 N in g·cm/s²
export const G = 981;
type R = typeof RAPIER;
export type Quat = { x: number; y: number; z: number; w: number };

export interface Surface {
  friction: number;
  drag: number;
  name: string;
}
export const SURFACES: Record<string, Surface> = {
  asphalt: { name: 'asphalt', friction: ASPHALT, drag: 0 },
  concrete: { name: 'concrete', friction: 0.85, drag: 0 },
  grass: { name: 'grass', friction: 0.6, drag: 0.02 },
  dirt: { name: 'dirt', friction: 0.65, drag: 0.03 },
  sand: { name: 'sand', friction: 0.5, drag: 0.08 },
  ice: { name: 'ice', friction: 0.08, drag: 0 },
  metal: { name: 'metal', friction: 0.5, drag: 0 },
  wood: { name: 'wood', friction: 0.6, drag: 0 },
  rubber: { name: 'rubber', friction: 1.1, drag: 0 },
};
export interface MotorInput {
  /** value reached so far while ramping up */ now: number;
  /** what a servo adds to its goal against a steady load, rad */ trim?: number;
  value: number;
  mode: 'speed' | 'servo';
  speed: number;
}
export interface SpringState {
  part: number;
  /** its middle in the frame the model was built in, LDU */ at: V3;
  /** share of its stroke, 0 = as built, 1 = pressed in all the way */ use: number;
  /** how far it is pressed in, and how far it can be */ mm: number;
  stroke: number;
  /** what it pushes with, newtons, without the damping */ force: number;
}
export interface MotorState {
  brick: number;
  name: string;
  rpm: number;
  /** how fast it turns without any load */ free: number;
  torque: number;
  powered: boolean;
  load: number;
  angle: number;
  /** held by an end stop: what the arm would run into in its own machine */ stopped?: string;
}

export interface Body {
  rb: InstanceType<R['RigidBody']>;
  parts: Placed[];
  com: V3;
  mass: number;
  construct: Construct;
  shafts: Shaft[];
  island: number;
  radius: number;
  /** part boxes in the model frame, when the body collides as a merged shell */ skin?: PartBox[];
  /** velocity before the current step */ was?: { v: V3; w: V3 };
  /** it moves so fast that it looks ahead for walls */ fast?: boolean;
  inertia?: { i: V3; q: Quat };
  /** mass of everything joined to it by hinges */ machine?: number;
  /** principal inertia of the parts themselves, before light bodies are given a share of the main body's mass */ own?: { i: V3; q: Quat };
}
export interface Shaft {
  parts: Placed[];
  p: V3;
  axis: V3;
  hinge: number;
  angle: number;
  sign: number;
  /** the shaft of the same body that carries this one, such as the housing of a differential its small gears; -1 = the body itself */ on: number;
}
/** a tie with the bodies that hold its two ends */
export interface Link {
  t: Tie;
  a: Body;
  b: Body;
  angle: number;
  /** what keeps its ends from coming any closer */ blocks: Block[];
}
interface Joint {
  h: Hinge;
  j: InstanceType<R['RevoluteImpulseJoint']>;
  a: Body;
  b: Body;
  angle: number;
  anchor: number;
  w: number;
  la: V3;
  ie: number;
  da: number;
}
interface TrainState {
  t: Train;
  ext: number[];
  cN: number[][];
  w: number[];
  D: number[][];
  free: number[];
  /** for each motor: speed of every hinge of the train per unit speed of the motor */ ratio: Map<number, number>[];
  /** for each motor: torque at which the clutch of the actuator it turns gives way */ cap: number[];
  /** for each output: how hard a belt holds it to the speed of the others, 0 without a belt */ tie: number[];
  /** the common speed of each output in the last step */ last: number[];
  /** outputs that are only shafts: nothing but the teeth of the train tells them how fast to turn */ firm: boolean[];
  /** a train that drives wheels: how hard each output is held to the others, see `drive`; null for all other trains */ even:
    number[] | null;
  /** and the torque that the teeth pass from one output to another by now */ lead: number[];
}
const sideKey = (hinge: number, dir: number) => (dir > 0 ? '+' : '-') + hinge;
/** end stops of the moving parts, found while they move */
interface Guard {
  stops: Stops;
  /** hinge angles that must not be passed */ lo: Float64Array;
  hi: Float64Array;
  /** what each hinge would run into, by its number and the sign of the direction */ touch: Map<string, string>;
  /** limits the solver was told last */ told: Map<number, string>;
  /** hinge angles at the last look; where nothing has turned since, the answer is the same */ seen: Float64Array;
  /** where the look at the freely swinging hinges of a large machine goes on next time */ turn?: number;
}

interface Blow {
  loads: Load[];
  peak: number;
  point: V3;
  gentle: boolean;
  energy?: number;
}
export interface BreakEvent {
  time: number;
  connections: Connection[];
  peak: number;
  point: V3;
}
export interface Construct {
  id: number;
  parts: Placed[];
  byId: Map<number, Placed>;
  conns: Connection[];
  mech: Mechanism;
  bodies: Body[];
  joints: (Joint | null)[];
  balls: any[];
  springs: any[];
  /** shock absorbers and hanging drive shafts */ links: Link[];
  /** its joints form closed chains */ chained: boolean;
  /** shock absorbers that are pressed in as far as they go, with the joint that stops them */ bumps: Map<number, any>;
  /** seconds since anything last moved */ still: number;
  trains: TrainState[];
  /** size of each part, cm */ reach: Map<number, number>;
  /** strength checks that did not converge and were ignored */ unsolved: number;
  /** tyres, and the wheels that carry a track */ wheels: Set<number>;
  /** radius and half width of the wheels that carry a track, with the track around them, cm */ shod: Map<
    number,
    { r: number; hw: number }
  >;
  /** the largest body each body is hinged to */ carrier: Map<Body, Body>;
  inputs: Map<number, MotorInput>;
  /** which way each gear lever is pressed now */ levers: Map<Shift, number>;
  /** the same for levers that move several rings, by the ring they are bound to */ pressed: Map<number, number>;
  origin: V3;
  yaw: Quat;
  breakable: boolean;
  /** the motors are taken out of gear, so the wheels roll freely while the model is towed */ neutral?: boolean;
  /** knocks before this time do no harm: the model is still being set down */ safeUntil: number;
  strength: number;
  powered: boolean;
  /** there is a pump for the pneumatic cylinders */ air: boolean;
  /** hinge angles that an actuator cannot pass, because its rod is all the way in or out */
  ends: Map<number, { lo: number; hi: number; why: [string, string] }>;
  assumePower: boolean;
  broken: Connection[];
  breaks: BreakEvent[];
  partBody: Map<number, { body: Body; shaft?: Shaft }>;
  hingeRate: Float64Array;
  hingeAngle: Float64Array;
  peakForce: number;
  peakUse: number;
  motorTorque: Map<number, number>;
  guard?: Guard;
  /** motors that hold still because their arm is about to touch its own machine, and what it would hit */ stopped: Map<number, string>;
}
export interface SimStats {
  bodies: number;
  joints: number;
  time: number;
  stepMs: number;
  contacts: number;
}

const flip = (v: ArrayLike<number>): V3 => [v[0] * LDU, -v[1] * LDU, -v[2] * LDU];
const flipDir = (v: ArrayLike<number>): V3 => [v[0], -v[1], -v[2]];
const qmul = (a: Quat, b: Quat): Quat => ({
  w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
  y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
  z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
});
const qinv = (a: Quat): Quat => ({ x: -a.x, y: -a.y, z: -a.z, w: a.w });
export const qrot = (q: Quat, v: ArrayLike<number>): V3 => {
  const t = mulS(cross([q.x, q.y, q.z], v), 2);
  return add(add([v[0], v[1], v[2]], mulS(t, q.w)), cross([q.x, q.y, q.z], t));
};
export const qaxis = (a: V3, t: number): Quat => {
  const s = Math.sin(t / 2);
  return { x: a[0] * s, y: a[1] * s, z: a[2] * s, w: Math.cos(t / 2) };
};
const vo = (v: ArrayLike<number>) => ({ x: v[0], y: v[1], z: v[2] });
const ov = (v: { x: number; y: number; z: number }): V3 => [v.x, v.y, v.z];
/** rotation of a placement expressed in the Y-up frame */
export function physQuat(m: Mat): Quat {
  const f = [1, -1, -1];
  const r = m.slice(3).map((v, i) => v * f[(i / 3) | 0] * f[i % 3]);
  const q = quat([0, 0, 0, ...r]);
  return { x: q[0], y: q[1], z: q[2], w: q[3] };
}

/** figures of whatever a part gives its hinge: a motor, or a pneumatic cylinder counted as a motor of one centimetre per radian */
export const drives = (d: PartDef): MotorSpec | undefined =>
  d.role.motor ??
  (d.role.ram?.air
    ? {
        stall: d.role.ram.force * d.role.ram.lead * LDU,
        rpm: ((d.role.ram.air / d.role.ram.lead) * 60) / (2 * Math.PI),
        mass: d.mass,
        note: 'estimated from the size of the piston at about 2 bar',
      }
    : undefined);

let ready: Promise<void> | undefined;
export const initPhysics = () => (ready ??= RAPIER.init());

export class Simulation {
  R = RAPIER;
  world: InstanceType<R['World']>;
  events: InstanceType<R['EventQueue']>;
  constructs: Construct[] = [];
  time = 0;
  dt = 1 / 240;
  water: ((x: number, z: number, t: number) => { h: number; vx?: number; vz?: number } | null) | null = null;
  wind: ((p: V3, t: number) => V3) | null = null;
  /** uneven ground made of several surfaces: which one is under a wheel; null in the air. Such ground is added with friction 1. */
  ground: ((x: number, y: number, z: number) => Surface | null) | null = null;
  /** seconds in which two thirds of the air trapped between bricks under water escape; 0 = it stays */ leak = 0;
  airLeft = new Map<number, number>();
  private tick = 0;
  private gripOf = new WeakMap<Body, number>();
  private tyreOf = new WeakMap<Body, number>();
  surfaces = new Map<number, Surface>();
  stepMs = 0;
  /** when something came off for the last time */ lastBreak = -1e9;
  contactCount = 0;
  onBreak?: (c: Construct, e: BreakEvent) => void;
  private colliderPart = new Map<
    number,
    { c: Construct; part: number; /** a merged shell: indices into the body's skin */ of?: number[]; reach?: number }
  >();
  private bodyOf = new Map<number, Body>();
  private windArea = new WeakMap<Body, { box: number[]; mean: number }>();
  private nextGroup = 0;
  private nextId = 1;
  private acc = 0;
  private impacts = new Map<
    Construct,
    {
      loads: Map<number, { dir: V3; at: V3; w: number; n: number; sum: number; lo: number; hi: number; soft: boolean }>;
      blow: boolean;
      peak: number;
      point: V3;
      energy: number;
      since: number;
    }
  >();

  constructor(gravity = G) {
    this.world = new RAPIER.World({ x: 0, y: -gravity, z: 0 });
    this.world.lengthUnit = 8;
    this.world.timestep = this.dt;
    this.world.numSolverIterations = 12;
    this.world.integrationParameters.contact_natural_frequency = 90; // stiff contacts: a pile of bricks keeps its height
    this.events = new RAPIER.EventQueue(true);
  }
  private freed = false;
  free() {
    if (this.freed) return;
    this.freed = true;
    this.events.free();
    this.world.free();
    this.constructs = [];
  }

  /** fixed scenery */
  addStatic(desc: InstanceType<R['ColliderDesc']>, surface: Surface, pos: V3 = [0, 0, 0], q?: Quat, body?: InstanceType<R['RigidBody']>) {
    desc
      .setFriction(surface.friction)
      .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Multiply)
      .setRestitution(0.05)
      .setTranslation(...pos)
      .setCollisionGroups(0x0001ffff);
    if (q) desc.setRotation(q);
    const c = this.world.createCollider(desc, body);
    this.surfaces.set(c.handle, surface);
    return c;
  }
  /**
   * An endless level floor. A very large slab would not do: the depth of a rolling tyre in it is rounded so badly that the
   * wheel is thrown into the air now and then.
   */
  addFloor(surface: Surface, y = 0) {
    return this.addStatic(new RAPIER.ColliderDesc(new RAPIER.HalfSpace({ x: 0, y: 1, z: 0 })), surface, [0, y, 0]);
  }
  addDynamic(desc: InstanceType<R['ColliderDesc']>, pos: V3, density: number, friction = 0.6, q?: Quat) {
    const rb = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(...pos)
        .setCcdEnabled(true)
        .setSoftCcdPrediction(6),
    );
    if (q) rb.setRotation(q, true);
    desc
      .setDensity(density)
      .setFriction(friction)
      .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Multiply)
      .setCollisionGroups(0x0002ffff);
    this.world.createCollider(desc, rb);
    return rb;
  }

  /** what drives a hinge: the figures of the motor, or of a pneumatic cylinder, whose unit is one centimetre and one newton */
  private specs = new Map<PartDef, MotorSpec | undefined>();
  private specOf(c: Construct, brick: number): MotorSpec {
    const d = c.byId.get(brick)!.def;
    if (!this.specs.has(d)) this.specs.set(d, drives(d));
    return this.specs.get(d)!;
  }
  private live = (c: Construct, brick: number) => (c.byId.get(brick)!.def.role.ram ? c.air : c.powered);

  /** Add a construction whose origin (LDraw 0,0,0) lands at `origin` in world space. */
  addConstruct(
    parts: Placed[],
    conns: Connection[],
    origin: V3 = [0, 0, 0],
    opts: { yaw?: number; breakable?: boolean; strength?: number; assumePower?: boolean } = {},
  ): Construct {
    const mech = assemble(parts, conns);
    const c: Construct = {
      id: this.nextId++,
      parts,
      byId: new Map(parts.map(p => [p.id, p])),
      conns: conns.slice(),
      mech,
      bodies: [],
      joints: [],
      balls: [],
      springs: [],
      links: [],
      chained: false,
      bumps: new Map(),
      still: 0,
      trains: [],
      wheels: new Set(parts.filter(p => p.def.role.wheel === 'tyre' || p.def.role.wheel === 'complete').map(p => p.id)),
      shod: new Map(),
      carrier: new Map(),
      reach: new Map(
        parts.map(p => [p.id, Math.hypot(p.def.bb[3] - p.def.bb[0], p.def.bb[4] - p.def.bb[1], p.def.bb[5] - p.def.bb[2]) * LDU + 0.2]),
      ),
      unsolved: 0,
      inputs: new Map(),
      levers: new Map(),
      pressed: new Map(),
      origin,
      yaw: qaxis([0, 1, 0], opts.yaw ?? 0),
      breakable: opts.breakable ?? true,
      safeUntil: 0,
      strength: opts.strength ?? 1,
      assumePower: !!opts.assumePower,
      powered: !!opts.assumePower || parts.some(p => p.def.role.battery),
      air: !!opts.assumePower || parts.some(p => p.def.role.pump),
      ends: new Map(),
      broken: [],
      breaks: [],
      partBody: new Map(),
      hingeRate: new Float64Array(0),
      hingeAngle: new Float64Array(0),
      peakForce: 0,
      peakUse: 0,
      motorTorque: new Map(),
      stopped: new Map(),
    };
    this.build(c, new Map());
    this.constructs.push(c);
    return c;
  }
  removeConstruct(c: Construct) {
    for (const b of c.bodies) this.dropBody(b);
    this.constructs = this.constructs.filter(x => x !== c);
    this.impacts.delete(c);
  }
  private dropBody(b: Body) {
    for (let i = 0; i < b.rb.numColliders(); i++) this.colliderPart.delete(b.rb.collider(i).handle);
    this.bodyOf.delete(b.rb.handle);
    this.world.removeRigidBody(b.rb);
  }

  /**
   * Islands that only spin inside one carrier (gears, axles) are not separate bodies: they are lumped into it. So is a whole
   * group of them, such as a differential with its half shafts. Gives the carrier of each, and the hinge that leads towards it.
   */
  private shaftHosts(m: Mechanism, hung: Set<number>): Map<number, { body: number; via: Hinge }> {
    const host = new Map<number, { body: number; via: Hinge }>();
    const by = new Map<number, Hinge[]>();
    for (const h of m.hinges)
      if (!hung.has(h.a) && !hung.has(h.b)) for (const i of [h.a, h.b]) (by.get(i) ?? by.set(i, []).get(i)!).push(h);
    const ballish = new Set([...m.balls, ...m.springs].flatMap(b => [b.a, b.b]));
    const ok = m.islands.map(
      s =>
        !ballish.has(s.id) &&
        s.parts.every(p => {
          const r = p.def.role;
          return (
            (r.gear && r.gear.kind !== 'turntable') ||
            r.axle ||
            r.bush ||
            r.pin ||
            r.cardan ||
            /^Technic (Bush|Axle|Pin|Connector \(Axle)/.test(p.def.name)
          );
        }),
    );
    const other = (h: Hinge, i: number) => (h.a === i ? h.b : h.a);
    const seen = new Set<number>();
    for (const s of m.islands) {
      if (!ok[s.id] || seen.has(s.id) || !by.has(s.id)) continue;
      const group = [s.id];
      seen.add(s.id);
      const out = new Set<number>();
      for (const i of group)
        for (const h of by.get(i)!) {
          const o = other(h, i);
          if (!ok[o]) out.add(o);
          else if (!seen.has(o)) {
            seen.add(o);
            group.push(o);
          }
        }
      const mass = group.reduce((q, i) => q + m.islands[i].mass, 0);
      if (out.size === 1 && m.islands[[...out][0]].mass >= mass * 0.5) {
        const H = [...out][0];
        const todo = [H];
        while (todo.length) {
          const x = todo.shift()!;
          for (const h of by.get(x)!) {
            const y = other(h, x);
            if (!group.includes(y) || host.has(y)) continue;
            host.set(y, { body: H, via: h });
            todo.push(y);
          }
        }
        continue;
      }
      // a gear on an axle that runs through several bodies goes with that axle
      for (const i of group) {
        const o = new Set(by.get(i)!.map(h => other(h, i)));
        // a drive shaft on the line of a hinge between two bodies: it only turns, the hinge itself holds them together
        if (o.size === 2) {
          const [x, y] = [...o].sort((p, q) => m.islands[q].mass - m.islands[p].mass),
            v = by.get(i)!.find(h => other(h, i) === x)!;
          const line = (h: Hinge) => coaxial(v.p, v.axis, h.p, h.axis);
          if (!ok[x] && !ok[y] && by.get(i)!.every(line) && by.get(x)!.some(h => other(h, x) === y && line(h)))
            host.set(i, { body: x, via: v });
          continue;
        }
        if (o.size !== 1) continue;
        const H = [...o][0];
        if (host.has(H) || (ok[H] && H > i && by.get(H)!.length === 1)) continue;
        if (m.islands[H].mass < m.islands[i].mass * 0.5) continue;
        host.set(i, { body: H, via: by.get(i)![0] });
      }
    }
    for (const h of [...host]) if (host.has(h[1].body)) host.delete(h[0]);
    return host;
  }

  private build(c: Construct, old: Map<number, Body>) {
    const m = c.mech;
    c.still = 0;
    const hung = new Set([...m.struts.map(x => x.island), ...m.rams.flatMap(r => [r.body, r.screw, r.rod])]);
    const host = this.shaftHosts(m, hung);
    c.partBody.clear();
    const isl = new Map<number, Body>();
    const reuse = new Set<Body>();
    const prevRate = c.hingeRate;
    const compOf = new Map<number, number>();
    m.components.forEach((l, k) => l.forEach(i => compOf.set(i, k)));
    const bitOf = new Map<number, number>();
    const carrierOf = (i: number) => host.get(i)?.body ?? i;
    // shock absorbers and hanging drive shafts are no bodies of their own: each end carries half of their mass
    const extra = new Map<number, { m: number; p: V3 }[]>();
    const load = (i: number, mass: number, p: V3) =>
      (extra.get(carrierOf(i)) ?? extra.set(carrierOf(i), []).get(carrierOf(i))!).push({ m: mass, p });
    const byId = new Map(c.parts.map(p => [p.id, p]));
    for (const x of m.springs) {
      const q = shockParts(x).reduce((n, i) => n + byId.get(i)!.def.mass, 0) / 2;
      load(x.a, q, x.pa);
      load(x.b, q, x.pb);
    }
    for (const x of m.struts) {
      load(x.a, m.islands[x.island].mass / 2, x.pa);
      load(x.b, m.islands[x.island].mass / 2, x.pb);
    }
    for (const x of m.rams) {
      const q = [x.body, x.screw, x.rod].reduce((n, i) => n + m.islands[i].mass, 0) / 2;
      load(x.a, q, x.pa);
      load(x.b, q, x.pb);
    }
    for (const x of m.belts) load(x.carrier, x.mass, x.com);
    for (const x of m.pistons) load(x.block, x.rod.def.mass + x.piston.def.mass, xf(x.piston.m, x.piston.def.com));
    // the wheels in a track stand on the track: they are as large as it makes them, and as wide
    const shod = new Map(m.belts.flatMap(b => b.wheels.map(w => [w.part, { r: (w.r + b.thick) * LDU, hw: (b.width / 2) * LDU }] as const)));
    c.shod = shod;
    for (const i of shod.keys()) c.wheels.add(i);
    for (const [k, l] of m.components.entries())
      if (l.filter(i => !host.has(i) && !hung.has(i)).length > 1) bitOf.set(k, 2 + (this.nextGroup++ % 13));
    const bodies: Body[] = [];
    for (const s of m.islands) {
      if (host.has(s.id) || hung.has(s.id)) continue;
      const lumps = [...host].filter(x => x[1].body === s.id).map(x => m.islands[x[0]]); // carriers before what they carry
      const more = extra.get(s.id) ?? [];
      const all = [...s.parts, ...lumps.flatMap(l => l.parts)];
      const bit = bitOf.get(compOf.get(s.id)!);
      const prev = old.get(all[0].id);
      let body: Body;
      const mass = all.reduce((q, p) => q + p.def.mass, 0) + more.reduce((q, x) => q + x.m, 0);
      const groups = bit === undefined ? 0x0002ffff : (((1 << bit) << 16) | (0xffff & ~(1 << bit))) >>> 0;
      if (
        prev &&
        !reuse.has(prev) &&
        Math.abs(prev.mass - mass) < 1e-6 &&
        prev.parts.length === s.parts.length &&
        prev.shafts.reduce((q, x) => q + x.parts.length, 0) === all.length - s.parts.length &&
        all.every(p => old.get(p.id) === prev)
      ) {
        body = prev;
        reuse.add(prev);
        body.island = s.id;
        body.shafts = [];
        for (let i = 0; i < body.rb.numColliders(); i++) body.rb.collider(i).setCollisionGroups(groups);
      } else {
        let com: V3 = [0, 0, 0];
        for (const p of all) com = add(com, mulS(xf(p.m, p.def.com), p.def.mass / mass));
        for (const x of more) com = add(com, mulS(x.p, x.m / mass));
        const cp = flip(com);
        const rb = this.world.createRigidBody(
          RAPIER.RigidBodyDesc.dynamic()
            .setCanSleep(true)
            .setAngularDamping(0.05)
            .setCcdEnabled(mass > 1),
        );
        if (prev) {
          const q = prev.rb.rotation(),
            t = ov(prev.rb.translation());
          const r = qrot(q, sub(cp, prev.com));
          rb.setTranslation(vo(add(t, r)), true);
          rb.setRotation(q, true);
          rb.setLinvel(vo(add(ov(prev.rb.linvel()), cross(ov(prev.rb.angvel()), sub(add(t, r), ov(prev.rb.worldCom()))))), true);
          rb.setAngvel(prev.rb.angvel(), true);
        } else {
          rb.setTranslation(vo(add(c.origin, qrot(c.yaw, cp))), true);
          rb.setRotation(c.yaw, true);
        }
        let radius = 0;
        body = { rb, parts: s.parts, com: cp, mass, construct: c, shafts: [], island: s.id, radius: 0 };
        const skin: PartBox[] = [];
        const rough = c.parts.length > ROUGH_FROM;
        const merged = new Set<number>();
        for (const p of all) {
          const R = p.m.slice(3);
          if (p.def.role.wheel || !p.def.box.length) continue;
          if (R.some(v => Math.abs(v) > 1e-3 && Math.abs(Math.abs(v) - 1) > 1e-3)) {
            if (!rough || shod.has(p.id)) continue;
            merged.add(p.id);
            for (const b of p.def.box) skin.push(...dice(p.id, p.m, b));
            continue;
          }
          merged.add(p.id);
          for (const b of p.def.box)
            skin.push({
              part: p.id,
              c: xf(p.m, b),
              h: [0, 1, 2].map(k => Math.abs(R[k * 3]) * b[3] + Math.abs(R[k * 3 + 1]) * b[4] + Math.abs(R[k * 3 + 2]) * b[5]) as V3,
            });
        }
        if (skin.length > (rough ? 8 : SHELL_FROM)) {
          body.skin = skin;
          for (const b of shell(skin, rough ? (skin.length > 400 ? [20, 8, 20] : [10, 8, 10]) : undefined)) {
            const at = sub(flip(b.c), cp);
            const col = this.world.createCollider(
              RAPIER.ColliderDesc.cuboid(b.h[0] * LDU, b.h[1] * LDU, b.h[2] * LDU)
                .setTranslation(...at)
                .setFriction(0.42)
                .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Multiply)
                .setRestitution(0.08)
                .setCollisionGroups(groups)
                .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
                .setContactForceEventThreshold(3e3)
                .setDensity(0),
              rb,
            );
            this.colliderPart.set(col.handle, { c, part: skin[b.of[0]].part, of: b.of, reach: norm(b.h) * LDU + 0.2 });
            radius = Math.max(radius, norm(at) + norm(b.h) * LDU);
          }
        } else merged.clear();
        for (const p of all) {
          if (merged.has(p.id)) continue;
          const q = physQuat(p.m);
          const role = p.def.role;
          let first = true;
          const boxes = p.def.box.length ? p.def.box : [[0, 0, 0, 2, 2, 2]];
          const mk = (d: InstanceType<R['ColliderDesc']>, local: V3, rot: Quat, fr: number) => {
            d.setTranslation(...sub(flip(xf(p.m, local)), cp))
              .setRotation(rot)
              .setFriction(fr)
              .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Multiply)
              .setRestitution(role.wheel || shod.has(p.id) ? 0.05 + (role.wheel ? 0.1 : 0) : 0.08)
              .setCollisionGroups(groups)
              .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
              .setContactForceEventThreshold(3e3);
            d.setDensity(0);
            const col = this.world.createCollider(d, rb);
            this.colliderPart.set(col.handle, { c, part: partOf(p.id) });
            radius = Math.max(radius, norm(sub(flip(xf(p.m, local)), cp)));
          };
          const wheel = role.wheel === 'tyre' || role.wheel === 'complete' || (rough && !!role.wheel);
          const track = shod.get(p.id);
          if (track) {
            const g = gearAxis(p);
            const rd = Math.min(0.25, track.hw * 0.4);
            const inv = p.m.slice(3);
            const o = sub(g.c, [p.m[0], p.m[1], p.m[2]]);
            const local: V3 = [0, 1, 2].map(k => inv[k] * o[0] + inv[k + 3] * o[1] + inv[k + 6] * o[2]) as V3;
            mk(RAPIER.ColliderDesc.roundCylinder(track.hw - rd, track.r - rd, rd), local, fromY(flipDir(g.a)), TRACK_GRIP);
            first = false;
          } else if (wheel) {
            const b = p.def.bb;
            const sz = [b[3] - b[0], b[4] - b[1], b[5] - b[2]];
            const df = [Math.abs(sz[1] - sz[2]), Math.abs(sz[0] - sz[2]), Math.abs(sz[0] - sz[1])];
            const ax = df.indexOf(Math.min(...df));
            const r = (Math.max(...sz.filter((_, i) => i !== ax)) / 2) * LDU,
              hw = (sz[ax] / 2) * LDU;
            const v: V3 = [0, 0, 0];
            v[ax] = 1;
            const rd = Math.min(0.25, hw * 0.4, r * 0.2);
            const u = flipDir(xd(p.m, v));
            mk(
              RAPIER.ColliderDesc.roundCylinder(Math.max(0.02, hw - rd), r - rd, rd),
              [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2],
              fromY(u),
              TYRE_GRIP,
            );
            first = false;
          } else
            for (const b of boxes) {
              mk(
                RAPIER.ColliderDesc.cuboid(Math.max(0.02, b[3] * LDU), Math.max(0.02, b[4] * LDU), Math.max(0.02, b[5] * LDU)),
                [b[0], b[1], b[2]],
                q,
                role.wheel ? 0.8 : 0.42,
              );
              first = false;
            }
          void first;
        }
        // between its wheels a track lies on whatever sticks out of the ground; it slides over it here, which a real one does not
        for (const t of m.belts.filter(t => t.carrier === s.id)) {
          const across = Math.abs(t.n[1]) < 0.01 ? unit(cross(t.n, [0, 1, 0])) : null;
          if (!across || t.wheels.length < 2) continue;
          const l = t.wheels.map(w => ({ x: dot(w.c, across), low: w.c[1] + w.r + t.thick, w })).sort((a, b) => a.x - b.x);
          const [A, B] = [l[0], l.at(-1)!];
          if (Math.abs(A.low - B.low) > 1 || B.x - A.x < 20) continue;
          const q = physQuat([0, 0, 0, across[0], 0, t.n[0], 0, 1, 0, across[2], 0, t.n[2]].map(v => v) as Mat);
          const mid = mulS(add(A.w.c, B.w.c), 0.5);
          const d = RAPIER.ColliderDesc.cuboid(((B.x - A.x) / 2) * LDU, 6 * LDU, (t.width / 2) * LDU)
            .setTranslation(...sub(flip([mid[0], A.low - 9, mid[2]]), cp))
            .setRotation(q)
            .setFriction(0.12)
            .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Multiply)
            .setRestitution(0.02)
            .setCollisionGroups(groups)
            .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
            .setContactForceEventThreshold(3e3)
            .setDensity(0);
          this.colliderPart.set(this.world.createCollider(d, rb).handle, { c, part: s.parts[0].id });
        }
        // mass comes from the parts themselves, not from the collision shapes
        const I = [
          [0, 0, 0],
          [0, 0, 0],
          [0, 0, 0],
        ];
        for (const p of all) {
          const r = sub(flip(xf(p.m, p.def.com)), cp);
          const rr = dot(r, r);
          const Rm = p.m.slice(3).map((v, i) => v * [1, -1, -1][(i / 3) | 0]);
          for (let a = 0; a < 3; a++)
            for (let b = 0; b < 3; b++) {
              let t = 0;
              for (let k = 0; k < 3; k++) t += Rm[a * 3 + k] * Rm[b * 3 + k] * p.def.inertia[k] * LDU * LDU;
              I[a][b] += p.def.mass * (t + (a === b ? rr : 0) - r[a] * r[b]);
            }
        }
        for (const x of more) {
          const r = sub(flip(x.p), cp);
          for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) I[a][b] += x.m * ((a === b ? dot(r, r) : 0) - r[a] * r[b]);
        }
        const e = eigen(I);
        body.own = { i: e.v, q: e.q };
        body.radius = radius + 1;
      }
      isl.set(s.id, body);
      bodies.push(body);
      this.bodyOf.set(body.rb.handle, body);
      for (const p of s.parts) c.partBody.set(p.id, { body });
      const order = lumps.map(l => l.id);
      for (const l of lumps) {
        const h = host.get(l.id)!.via;
        const sh: Shaft = {
          parts: l.parts,
          p: sub(flip(h.p), body.com),
          axis: flipDir(h.axis),
          hinge: h.id,
          angle: 0,
          sign: h.b === l.id ? 1 : -1,
          on: order.indexOf(h.b === l.id ? h.a : h.b),
        };
        body.shafts.push(sh);
        for (const p of l.parts) c.partBody.set(p.id, { body, shaft: sh });
      }
    }
    for (const b of new Set(old.values())) if (!reuse.has(b)) this.dropBody(b);
    c.bodies = bodies;
    c.carrier.clear();
    for (const l of m.components) {
      const bs = l.flatMap(i => isl.get(i) ?? []);
      if (bs.length < 2) continue;
      const big = bs.reduce((a, b) => (b.mass > a.mass ? b : a));
      for (const b of bs) c.carrier.set(b, big);
    }
    this.shareMass(
      c,
      m.components.map(l => l.flatMap(i => isl.get(i) ?? [])),
    );
    // joints: a reused pair still needs its joint recreated because hinge ids changed
    for (const j of c.joints) if (j && this.world.getImpulseJoint(j.j.handle)) this.world.removeImpulseJoint(j.j, true);
    for (const j of c.balls) if (this.world.getImpulseJoint(j.handle)) this.world.removeImpulseJoint(j, true);
    c.hingeRate = new Float64Array(m.hinges.length);
    c.hingeAngle = new Float64Array(m.hinges.length);
    void prevRate;
    c.joints = m.hinges.map(h => {
      const a = isl.get(h.a),
        b = isl.get(h.b);
      if (!a || !b) return null;
      const u = flipDir(h.axis),
        p = flip(h.p);
      const d = RAPIER.JointData.revolute(vo(sub(p, a.com)), vo(sub(p, b.com)), vo(u));
      const j = this.world.createImpulseJoint(d, a.rb, b.rb, true) as InstanceType<R['RevoluteImpulseJoint']>;
      j.setContactsEnabled(false);
      j.configureMotorModel(RAPIER.MotorModel.ForceBased);
      const J: Joint = { h, j, a, b, angle: 0, anchor: 0, w: 0, da: 0, la: u, ie: this.hingeInertia(a, b, u, p) };
      J.angle = J.anchor = this.jointAngle(J, 0);
      return J;
    });
    c.balls = m.balls.flatMap(h => {
      const a = isl.get(carrierOf(h.a)),
        b = isl.get(carrierOf(h.b));
      if (!a || !b || a === b) return [];
      const p = flip(h.p);
      const j = this.world.createImpulseJoint(RAPIER.JointData.spherical(vo(sub(p, a.com)), vo(sub(p, b.com))), a.rb, b.rb, true);
      j.setContactsEnabled(false);
      return [j];
    });
    c.trains = buildTrains(m).map(t => this.prepareTrain(c, t));
    // the solver itself works the springs out, together with the joints: pushed from outside, a light lever would be thrown about
    for (const j of c.springs) if (this.world.getImpulseJoint(j.handle)) this.world.removeImpulseJoint(j, true);
    c.springs = m.springs.flatMap(s => {
      const a = isl.get(carrierOf(s.a)),
        b = isl.get(carrierOf(s.b));
      if (!a || !b || a === b) return [];
      const pa = vo(sub(flip(s.pa), a.com)),
        pb = vo(sub(flip(s.pb), b.com));
      return [
        RAPIER.JointData.spring(s.rest * LDU, s.k * NEWTON, s.c * NEWTON, pa, pb),
        RAPIER.JointData.rope(s.most * LDU, pa, pb), // the piston cannot be pulled out further than it goes
      ].map(d => {
        const j = this.world.createImpulseJoint(d, a.rb, b.rb, true);
        j.setContactsEnabled(false);
        return j;
      });
    });
    // a link between two balls is as good as rigid, and it can neither be stretched nor pressed together
    for (const s of m.struts) {
      const a = isl.get(carrierOf(s.a)),
        b = isl.get(carrierOf(s.b));
      if (!s.rod || !a || !b || a === b) continue;
      const pa = vo(sub(flip(s.pa), a.com)),
        pb = vo(sub(flip(s.pb), b.com));
      const l = norm(sub(s.pb, s.pa)) * LDU;
      for (const d of [RAPIER.JointData.spring(l, ROD * NEWTON, ROD * 0.004 * NEWTON, pa, pb), RAPIER.JointData.rope(l, pa, pb)]) {
        const j = this.world.createImpulseJoint(d, a.rb, b.rb, true);
        j.setContactsEnabled(false);
        c.springs.push(j);
      }
    }
    // the load on a screw is read from how far it gives; without a thorough solution an arm of 60 g looked like 4 kg and stood still
    c.chained = m.springs.length > 0 || m.rams.length > 0 || m.struts.some(x => x.rod) || m.meshes.some(g => g.worm);
    for (const b of bodies) b.rb.setAdditionalSolverIterations(c.chained ? (c.parts.length > ROUGH_FROM ? CHAIN / 2 : CHAIN) : 0);
    for (const j of c.bumps.values()) if (this.world.getImpulseJoint(j.handle)) this.world.removeImpulseJoint(j, true);
    c.bumps.clear();
    c.links = tiesOf(m, c.parts).flatMap(t => {
      const a = isl.get(carrierOf(t.a)),
        b = isl.get(carrierOf(t.b));
      if (!a || !b) return [];
      const parts = (x: Body) => [...x.parts, ...x.shafts.flatMap(q => q.parts)];
      const spring = t.spring === undefined ? undefined : m.springs[t.spring];
      const blocks = spring
        ? [{ a: t.pa, b: t.pb, least: spring.least }]
        : t.rod && a !== b
          ? foldStops(t, [parts(a), parts(b)], byId)
          : [];
      return [{ t, a, b, angle: 0, blocks }];
    });
    const no = new Map(bodies.map((b, i) => [b, i]));
    const at = (island: number) => no.get(isl.get(carrierOf(island))!) ?? 0;
    const stops = new Stops(
      bodies.map(b => ({ parts: [...b.parts, ...b.shafts.flatMap(x => x.parts)] })),
      [
        ...c.joints.map(J => (J ? { a: no.get(J.a)!, b: no.get(J.b)!, p: J.h.p, axis: J.h.axis } : { a: 0, b: 0 })),
        ...m.balls.map(h => ({ a: at(h.a), b: at(h.b) })),
        ...m.springs.map(h => ({ a: at(h.a), b: at(h.b) })),
      ],
      new Set(c.conns.map(k => pairKey(k.a, k.b))),
    );
    c.stopped = new Map();
    c.ends = new Map();
    for (const r of m.rams) {
      const e = c.ends.get(r.main) ?? { lo: -Infinity, hi: Infinity, why: ['', ''] };
      if (r.lo > e.lo) [e.lo, e.why[0]] = [r.lo, r.ends[0]];
      if (r.hi < e.hi) [e.hi, e.why[1]] = [r.hi, r.ends[1]];
      c.ends.set(r.main, e);
    }
    c.guard =
      stops.idle && !c.ends.size
        ? undefined
        : {
            stops,
            lo: new Float64Array(m.hinges.length).fill(-Infinity),
            hi: new Float64Array(m.hinges.length).fill(Infinity),
            told: new Map(),
            touch: new Map(),
            seen: new Float64Array(m.hinges.length).fill(NaN),
          };
    for (const [i, e] of c.ends) {
      const J = c.joints[i];
      if (!J) continue;
      c.guard!.lo[i] = e.lo;
      c.guard!.hi[i] = e.hi;
      c.guard!.touch.set(sideKey(i, -1), e.why[0]).set(sideKey(i, 1), e.why[1]);
      J.j.setLimits(Math.max(-Math.PI, e.lo - 0.004), Math.min(Math.PI, e.hi + 0.004));
    }
  }
  /** an actuator does not move its boom evenly: its equations follow the angle, and the gear train is worked out again */
  private follow(c: Construct) {
    let changed = false;
    for (const r of c.mech.rams) if (tuneRam(r, c.hingeAngle[r.main])) changed = true;
    if (!changed) return;
    const has = new Set(c.mech.rams.map(r => r.turn));
    const fresh = buildTrains(c.mech);
    c.trains = fresh.map((t, i) => {
      const old = c.trains[i];
      if (old && !t.hinges.some(h => has.has(h))) return old;
      return this.prepareTrain(c, t);
    });
  }
  /** how far the rod of each linear actuator and cylinder is out, as a share of its stroke */
  ramStates(c: Construct): { part: number; out: number }[] {
    return c.mech.rams.map(r => {
      const L = ramAt(r, c.hingeAngle[r.main] * r.sense).L,
        L0 = ramAt(r, 0).L;
      return { part: r.part, out: Math.max(0, Math.min(1, (L - L0 + r.spec.out) / r.spec.stroke)) };
    });
  }
  /**
   * Sets mass and inertia. A steering link of 2 g in a car of 1,700 g is more than the joint solver can hold: the joints
   * open, the wheels steer themselves and the model trembles. So a light body in a machine is given at least LIGHT of the
   * machine's mass, and the main body gives up as much. Total mass and centre of gravity stay exactly right.
   */
  private shareMass(c: Construct, components: Body[][]) {
    const set = (b: Body, mass: number, at: V3 = [0, 0, 0]) => {
      const { i, q } = b.own!;
      const k = mass / b.mass;
      // a thin link turns too easily for the solver, so it gets a little extra rotational inertia; all of it grows with the mass
      const floor = Math.max(Math.max(...i) * 0.05 + 0.02, c.carrier.has(b) && b.mass < 6 ? 5 : 0);
      const v = i.map(x => Math.max(x, floor) * k);
      b.rb.setAdditionalMassProperties(mass, vo(at), { x: v[0], y: v[1], z: v[2] }, q, true);
      b.inertia = undefined;
    };
    for (const l of components) {
      if (!l.length) continue;
      const total = l.reduce((s, b) => s + b.mass, 0),
        big = l.reduce((a, b) => (b.mass > a.mass ? b : a));
      const need = l.filter(b => b !== big).map(b => ({ b, more: Math.max(0, total * LIGHT - b.mass) }));
      const sum = need.reduce((s, n) => s + n.more, 0);
      const share = Math.min(1, (big.mass * 0.25) / Math.max(sum, 1e-9));
      let shift: V3 = [0, 0, 0];
      for (const b of l) b.machine = total;
      for (const { b, more } of need) {
        set(b, b.mass + more * share);
        shift = sub(shift, mulS(sub(b.com, big.com), more * share));
      }
      const rest = big.mass - sum * share;
      set(big, rest, mulS(shift, 1 / rest));
    }
  }
  /** smallest contact force that has been seen to bring a joint to its limit; much smaller hits need no solve */
  private safeLoad = new Map<Construct, number>();

  private hingeInertia(a: Body, b: Body, u: V3, p: V3): number {
    const I = (B: Body) => {
      let s = 0;
      for (const q of [...B.parts, ...B.shafts.flatMap(x => x.parts)]) {
        const r = sub(flip(xf(q.m, q.def.com)), p);
        const t = dot(r, u);
        const own = ((q.def.inertia[0] + q.def.inertia[1] + q.def.inertia[2]) / 3) * LDU * LDU;
        s += q.def.mass * (dot(r, r) - t * t + own);
      }
      return Math.max(s, 0.05);
    };
    const x = I(a),
      y = I(b);
    return (x * y) / (x + y);
  }
  private jointAngle(J: Joint, prev: number): number {
    const q = qmul(qinv(J.a.rb.rotation()), J.b.rb.rotation());
    let t = 2 * Math.atan2(dot([q.x, q.y, q.z], J.la), q.w);
    while (t - prev > Math.PI) t -= 2 * Math.PI;
    while (t - prev < -Math.PI) t += 2 * Math.PI;
    return t;
  }

  private prepareTrain(c: Construct, t: Train): TrainState {
    const ext = t.hinges.map((h, i) => (c.joints[h] ? i : -1)).filter(i => i >= 0);
    const r = t.dof;
    const cN = ext.map(i => t.N[i]);
    // motor torque reaches the outputs with the least total effort that respects the gear constraints
    const A = Array.from({ length: r }, (_, i) =>
      Array.from({ length: r }, (_, j) => cN.reduce((s, n) => s + n[i] * n[j], i === j ? 1e-9 : 0)),
    );
    const D = ext.map(() => new Array(t.motors.length).fill(0));
    t.motors.forEach((m, k) => {
      const y = solveSmall(A, t.N[t.hinges.indexOf(m)].slice());
      cN.forEach((n, e) => {
        D[e][k] = n.reduce((s, v, q) => s + v * y[q], 0);
      });
    });
    const ratio = t.motors.map(m => ratioFrom(t, m));
    const cap = ratio.map(q =>
      c.mech.rams.reduce((n, r) => {
        const k = r.spec.air ? 0 : Math.abs(q.get(r.turn) ?? 0);
        return k > 1e-6 ? Math.min(n, r.spec.force * r.spec.lead * LDU * k) : n;
      }, Infinity),
    );
    // the outputs that carry wheels, as against the shafts beside them; the lighter side of a joint can also be the hub that holds it
    const main = c.bodies.reduce((a, b) => (b.mass > a.mass ? b : a));
    const belted = (i: number) => {
      const h = c.mech.hinges[t.hinges[i]];
      return c.mech.belts.some(b => b.wheels.some(q => q.island === h.a || q.island === h.b));
    };
    const rolls =
      t.motors.length > 0 &&
      !t.worm &&
      !ext.some(belted) &&
      ext.some(i => {
        const { a, b } = c.joints[t.hinges[i]]!;
        return [a, b].some(x => x !== main && x.parts.some(p => c.wheels.has(p.id)));
      });
    const even = rolls
      ? ext.map((i, e) => {
          const pull = t.motors.reduce((s, m, k) => {
            const spec = this.specOf(c, c.mech.hinges[m].motor!.brick);
            return s + ((spec.stall * NCM * 60) / (spec.rpm * 2 * Math.PI)) * D[e][k] ** 2;
          }, 0);
          return (0.4 * c.joints[t.hinges[i]]!.ie) / this.dt + pull * ext.length;
        })
      : null;
    return {
      cap,
      t,
      ext,
      cN,
      even,
      lead: ext.map(() => 0),
      w: even ?? ext.map(i => c.joints[t.hinges[i]]!.ie),
      D,
      free: new Array(r).fill(0),
      ratio,
      // the wheels of a track cannot turn at different speeds: the one that stands on the ground gets the whole force if it must
      tie: ext.map(i => {
        const h = c.mech.hinges[t.hinges[i]];
        const w = c.mech.belts.flatMap(b => b.wheels).find(q => q.island === h.a || q.island === h.b);
        return w ? (c.bodies.reduce((n, b) => n + b.mass, 0) * (w.r * LDU) ** 2) / this.dt : 0;
      }),
      last: ext.map(() => 0),
      firm: ext.map(i => {
        const { a, b } = c.joints[t.hinges[i]]!;
        return !(a.mass < b.mass ? a : b).parts.some(p => c.wheels.has(p.id));
      }),
    };
  }

  setInput(c: Construct, brick: number, value: number, mode: 'speed' | 'servo' = 'speed', speed = 1, gears?: Gears) {
    if (gears?.length) return this.gearLever(c, brick, gears, value);
    const was = c.inputs.get(brick);
    value = Math.max(-1, Math.min(1, value));
    const ring = c.mech.shifts.find(s => s.ring.id === brick);
    if (ring) return this.lever(c, ring, value);
    c.inputs.set(brick, { value, mode, speed, now: was?.now ?? 0, trim: was?.trim ?? 0 });
    if ((was?.value ?? 0) === value && was?.mode === mode && was.speed === speed) return;
    c.still = 0;
    for (const b of c.bodies) if (b.rb.isSleeping()) b.rb.wakeUp();
  }

  /** which of the speeds the rings of a gear lever stand in now, or -1 */
  speedOf(c: Construct, gears: Gears): number {
    const at = new Map(c.mech.shifts.map(s => [s.ring.id, s.at]));
    return gears.findIndex(g => g.every(([id, to]) => at.get(id) === to));
  }
  /** moves all rings of a gear lever to the speed with this number; false when a ring has nothing to grip there */
  setSpeed(c: Construct, gears: Gears, n: number): boolean {
    const own = new Map(c.mech.shifts.map(s => [s.ring.id, s]));
    const all = (gears[n] ?? []).map(([id, to]) => [own.get(id), to] as const);
    if (!all.length || all.some(([s, to]) => !s || !this.live(c, s.ring.id) || (to && !s.rows[to > 0 ? 1 : 0]))) return false;
    for (const [s, to] of all) placeRing(s!, to);
    this.regear(c);
    return true;
  }
  /** every press of the lever chooses the next speed */
  private gearLever(c: Construct, brick: number, gears: Gears, value: number) {
    const was = c.pressed.get(brick) ?? 0,
      now = Math.abs(value) > 0.5 ? Math.sign(value) : 0;
    c.pressed.set(brick, now);
    if (now && now !== was) this.setSpeed(c, gears, Math.max(0, Math.min(gears.length - 1, this.speedOf(c, gears) + now)));
  }
  private regear(c: Construct) {
    c.trains = buildTrains(c.mech).map(t => this.prepareTrain(c, t));
    c.still = 0;
    for (const b of c.bodies) if (b.rb.isSleeping()) b.rb.wakeUp();
  }

  /** the lever of a driving ring: every press takes it one place further, and there it stays */
  private lever(c: Construct, s: Shift, value: number) {
    const was = c.levers.get(s) ?? 0,
      now = Math.abs(value) > 0.5 ? Math.sign(value) : 0;
    c.levers.set(s, now);
    if (!now || now === was || !this.live(c, s.ring.id) || !moveRing(s, now)) return;
    this.regear(c);
  }

  /** tyres take the grip of what they roll on, and soft ground slows them down */
  private roll(c: Construct) {
    const w = c.bodies.filter(b => b.parts.some(p => c.wheels.has(p.id)));
    if (!w.length) return;
    const load = (c.bodies.reduce((s, b) => s + b.mass, 0) * G) / w.length;
    for (const b of w) {
      if (b.rb.isSleeping()) continue;
      let r = this.tyreOf.get(b);
      if (!r) {
        r = Math.max(
          ...b.parts
            .filter(p => c.wheels.has(p.id))
            .map(p => {
              if (c.shod.has(p.id)) return c.shod.get(p.id)!.r;
              const e = [0, 1, 2].map(a => p.def.bb[a + 3] - p.def.bb[a]).sort((x, y) => x - y);
              return (e[2] / 2) * LDU;
            }),
        );
        this.tyreOf.set(b, r);
      }
      const t = b.rb.translation();
      const s = this.ground!(t.x, t.y - r, t.z);
      const f = s?.friction ?? 1;
      if (Math.abs((this.gripOf.get(b) ?? 1) - f) > 0.01) {
        this.gripOf.set(b, f);
        for (let i = 0; i < b.rb.numColliders(); i++) {
          const k = b.rb.collider(i);
          const p = this.colliderPart.get(k.handle);
          if (p && c.wheels.has(p.part)) k.setFriction((c.shod.has(p.part) ? TRACK_GRIP : TYRE_GRIP) * f);
        }
      }
      if (s?.drag) {
        const v = b.rb.angvel();
        const n = Math.hypot(v.x, v.y, v.z);
        if (n > 0.2) {
          const J = Math.min(s.drag * load * r * this.dt * 4, n * b.mass * r ** 2 * 0.2);
          b.rb.applyTorqueImpulse({ x: (-v.x / n) * J, y: (-v.y / n) * J, z: (-v.z / n) * J }, true);
        }
      }
    }
  }

  /**
   * Nothing moves and no motor turns: the joints keep what they were told last. Telling them again in every step would keep
   * the solver awake for good, and a house with fourteen shutters would cost as much as a car at full speed.
   */
  private atRest(c: Construct): boolean {
    const quiet =
      ![...c.inputs].some(([b, i]) => i.mode === 'speed' && Math.abs(i.value) > 0.01 && c.byId.has(b) && this.live(c, b)) &&
      c.bodies.every(b => {
        if (b.rb.isSleeping()) return true;
        const v = b.rb.linvel(),
          w = b.rb.angvel();
        return v.x * v.x + v.y * v.y + v.z * v.z < 0.25 && w.x * w.x + w.y * w.y + w.z * w.z < 0.0025;
      });
    c.still = quiet ? c.still + this.dt : 0;
    return c.still > 0.6;
  }
  private drive(c: Construct) {
    const h = this.dt;
    const done = new Set<number>();
    const m = c.mech;
    for (const [i, J] of c.joints.entries())
      if (J) {
        const was = J.angle;
        J.angle = this.jointAngle(J, was);
        J.da = J.angle - was;
        const wa = qrot(J.a.rb.rotation(), J.la);
        J.w = dot(sub(ov(J.b.rb.angvel()), ov(J.a.rb.angvel())), wa);
        c.hingeRate[i] = J.w;
        c.hingeAngle[i] = J.angle;
      }
    if (this.atRest(c)) return;
    if (c.mech.rams.length && this.tick % LOOK === 0) this.follow(c);
    if (c.guard && this.tick % LOOK === 0) this.lookAhead(c, c.guard);
    c.stopped.clear();
    for (const T of c.trains) {
      const { t, ext, cN, D } = T;
      const r = t.dof;
      if (t.locked) {
        for (const e of ext) {
          const i = t.hinges[e];
          const J = c.joints[i]!;
          done.add(i);
          J.j.configureMotorVelocity((J.anchor - J.angle) * 60, (J.ie / h) * 4);
        }
        for (const mh of t.motors) c.motorTorque.set(m.hinges[mh].motor!.brick, c.powered ? 1 : 0);
        continue;
      }
      // consensus speed: least-squares fit of the measured output speeds to the gear constraints
      if (ext.length) {
        const A = Array.from({ length: r }, (_, i) =>
          Array.from({ length: r }, (_, j) => cN.reduce((s, n, e) => s + n[i] * n[j] * T.w[e], i === j ? 1e-9 : 0)),
        );
        const b = Array.from({ length: r }, (_, i) => cN.reduce((s, n, e) => s + n[i] * c.joints[t.hinges[ext[e]]]!.w * T.w[e], 0));
        T.free = solveSmall(A, b);
        // shaft angles follow the measured joint angles, so they never drift from what is on screen
        const da = solveSmall(
          A,
          Array.from({ length: r }, (_, i) => cN.reduce((s, n, e) => s + n[i] * c.joints[t.hinges[ext[e]]]!.da * T.w[e], 0)),
        );
        t.hinges.forEach((hi, i) => {
          if (!c.joints[hi]) c.hingeAngle[hi] += t.N[i].reduce((s, v, z) => s + v * da[z], 0);
        });
      }
      const tq = ext.map(() => 0),
        damp = ext.map(() => 0),
        hold = ext.map(() => 0);
      let anyOn = false;
      // a train that locks itself, with one motor and one output, is led along its path instead of being pushed
      const screw = t.worm && r === 1 && ext.length === 1 && t.motors.length === 1;
      let pace = 0,
        grip = 0;
      t.motors.forEach((mh, k) => {
        const H = m.hinges[mh];
        const brick = H.motor!.brick;
        const spec = this.specOf(c, brick);
        const live = this.live(c, brick);
        const s = H.motor!.sign;
        const w0 = (spec.rpm * 2 * Math.PI) / 60;
        const row = t.N[t.hinges.indexOf(mh)];
        const inp = c.inputs.get(brick);
        if (inp && inp.mode === 'speed') {
          const d = inp.value - inp.now;
          inp.now =
            Math.abs(inp.value) < Math.abs(inp.now) && inp.value * inp.now >= 0
              ? inp.value
              : inp.now + Math.max(-h / RAMP, Math.min(h / RAMP, d));
        }
        const servo = !!inp && (inp.mode === 'servo' || (!!spec.servo && inp.mode !== 'speed'));
        const most = spec.stall * NCM;
        // a servo gives its full torque already a few degrees beside its place; without that the wheels steer themselves
        const cm = (most / w0) * (servo ? SERVO : 1);
        const val = inp ? (inp.mode === 'speed' ? inp.now : inp.value) : 0;
        const on = !!inp && live && (inp.mode === 'servo' || Math.abs(inp.value) > 0.01);
        if (!ext.length) {
          const target = on ? val * inp!.speed * w0 * s : 0;
          const n2 = row.reduce((q, v) => q + v * v, 0);
          if (n2 > 1e-9)
            row.forEach((v, q) => {
              T.free[q] += (((target - row.reduce((x, y, z) => x + y * T.free[z], 0)) * v) / n2) * 0.1;
            });
        }
        const w = row.reduce((q, v, z) => q + v * T.free[z], 0);
        let goal = 0;
        if (on) {
          anyOn = true;
          if (servo) {
            const off = val * inp!.speed * (Math.PI / 2) * s - c.hingeAngle[mh];
            inp!.trim = Math.abs(off) < NEAR ? Math.max(-NEAR, Math.min(NEAR, (inp!.trim ?? 0) + off * TRIM * h)) : 0;
            goal = Math.max(-w0, Math.min(w0, (off + inp!.trim) * SETTLE));
          } else goal = val * inp!.speed * w0 * s;
          const slow = this.easeOff(c, T, k, goal);
          if (slow.k < 0.05 && Math.abs(goal) > 0.05 * w0) c.stopped.set(brick, c.guard!.touch.get(slow.at) ?? '');
          goal *= slow.k;
        }
        const top = Math.min(most, T.cap[k] * NCM);
        let tau = Math.max(-top, Math.min(top, cm * (goal - w)));
        if (screw && on) {
          const J = c.joints[t.hinges[ext[0]]]!;
          grip = (Math.abs(D[0][0]) * top) / SCREW_GIVE;
          tau = (grip * (J.anchor - J.angle)) / (D[0][0] || 1);
          // The place where the output belongs moves on with the speed of the motor under this load. What the output carries can
          // neither push it back nor make it run ahead; when it is more than motor or clutch can move, it stays where it is.
          const against = tau * Math.sign(goal);
          const speed = against >= top ? 0 : Math.sign(goal) * Math.max(0, Math.abs(goal) - Math.max(0, against) / cm);
          pace = speed * (T.ratio[0].get(t.hinges[ext[0]]) ?? 0);
          J.anchor += pace * h;
        }
        c.motorTorque.set(brick, on ? Math.min(1, Math.abs(tau) / top) : 0);
        ext.forEach((_, e) => {
          if (c.neutral && !on) {
            hold[e] += FREE * NCM;
            return;
          }
          if (on) tq[e] += D[e][k] * tau;
          damp[e] += cm * D[e][k] ** 2 * ext.length;
          if (!on) hold[e] += Math.abs(D[e][k]) * 3 * NCM * (t.worm ? 1e3 : 1);
        });
      });
      ext.forEach((e, q) => {
        const i = t.hinges[e];
        const J = c.joints[i]!;
        done.add(i);
        const mean = cN[q].reduce((s, v, z) => s + v * T.free[z], 0);
        // The teeth tie the axles of a car to each other. Held as hard as other shafts, the wheels were braked: more than half of
        // the motor's force was gone on a slope. So they are held no harder than the motor holds its own speed, and what is missing
        // comes as a torque that only passes from one output to another. Wheels that may turn as they like need nothing.
        const wheels = T.even && anyOn;
        T.lead[q] = wheels && ext.length > r ? T.lead[q] * 0.995 + 0.1 * T.even![q] * (mean - J.w) : 0;
        if (wheels) tq[q] += T.lead[q];
        const sync = wheels
          ? ext.length > r
            ? T.even![q]
            : 0
          : ext.length > 1
            ? T.tie[q] || (0.4 * J.ie) / h + (T.firm[q] ? FIRM * damp[q] : 0)
            : 0;
        // a belt goes on speeding up or slowing down as it did, so that holding the wheels together does not hold them back
        const want = T.tie[q] ? 2 * mean - T.last[q] : mean;
        T.last[q] = mean;
        if (anyOn && screw) {
          J.j.configureMotorVelocity((J.anchor - J.angle) * LEAD_RATE + pace, grip / LEAD_RATE);
        } else if (anyOn) {
          J.anchor = J.angle;
          const d = damp[q] + 1;
          J.j.configureMotorVelocity((d * (J.w + tq[q] / d) + sync * want) / (d + sync), d + sync);
        } else if (t.motors.length) this.stick(J, hold[q], damp[q], sync, want);
        else J.j.configureMotorVelocity(want, sync + 50);
      });
      t.hinges.forEach((hi, i) => {
        if (!c.joints[hi]) {
          const w = t.N[i].reduce((s, v, z) => s + v * T.free[z], 0);
          c.hingeRate[hi] = w;
          if (!ext.length) c.hingeAngle[hi] += w * h;
        }
      });
    }
    c.joints.forEach((J, i) => {
      if (J && !done.has(i)) this.stick(J, Math.max(J.h.friction, J.h.motor ? 3 : FREE) * NCM, 0, 0, 0);
    });
    for (const b of c.bodies) for (const s of b.shafts) s.angle = c.hingeAngle[s.hinge] * s.sign;
    for (const l of c.links) l.angle = tieAngle(l.t, c.hingeAngle);
  }
  /**
   * Where are the parts that can move about to touch their own machine? Looks a tenth of a second ahead, thirty times a second,
   * and gives each hinge end stops. A hinge that swings freely gets them too: a crane's hook comes to rest against the boom.
   */
  private lookAhead(c: Construct, g: Guard) {
    const want = new Float64Array(c.joints.length);
    if (c.powered || c.air)
      for (const T of c.trains)
        T.t.motors.forEach((mh, k) => {
          const H = c.mech.hinges[mh].motor!;
          const inp = c.inputs.get(H.brick);
          if (!inp || T.t.locked || !this.live(c, H.brick)) return;
          const spec = this.specOf(c, H.brick);
          const w0 = (spec.rpm * 2 * Math.PI) / 60;
          const servo = inp.mode === 'servo' || (!!spec.servo && inp.mode !== 'speed');
          const goal = servo
            ? Math.max(-w0, Math.min(w0, (inp.value * inp.speed * (Math.PI / 2) * H.sign - c.hingeAngle[mh]) * SETTLE))
            : inp.value * inp.speed * w0 * H.sign;
          for (const [i, q] of T.ratio[k]) want[i] += q * goal;
        });
    // an arm that rests at its stop needs no new look
    const still = c.joints.every((J, i) => !J || !g.stops.matters[i] || Math.abs(J.angle - g.seen[i]) < 0.002);
    if (!still) c.joints.forEach((J, i) => J && (g.seen[i] = J.angle));
    const now: Mat[] = [];
    const pose = (k: number) => (now[k] ??= this.bodyPose(c.bodies[k]));
    // in a machine of thousands of parts the hinges that no motor turns are looked at in turns, a few at a time
    const n = c.joints.length,
      from = c.parts.length > ROUGH_FROM ? (g.turn ?? 0) % n : 0;
    let few = c.parts.length > ROUGH_FROM ? 6 : Infinity;
    for (let q = 0; q < n; q++) {
      const i = (from + q) % n,
        J = c.joints[i];
      if (!J || !g.stops.side[i]) continue;
      if (Math.abs(want[i]) < 1e-6 && Math.max(Math.abs(J.w), Number.isFinite(g.hi[i]) || Number.isFinite(g.lo[i]) ? 1 : 0) >= 0.03) {
        if (few <= 0) continue;
        if (!--few) g.turn = i + 1;
      }
      for (const dir of [1, -1]) {
        const end = dir > 0 ? g.hi : g.lo;
        const rate = Math.max(want[i] * dir, J.w * dir, 0);
        if (rate < 0.03 && !Number.isFinite(end[i])) continue;
        if (still && Number.isFinite(end[i])) continue;
        const { free, touch } = g.stops.room(i, dir, Math.min(0.5, 0.03 + rate * 0.12), pose);
        end[i] = touch ? J.angle + dir * (free - GAP) : dir * Infinity;
        if (touch) g.touch.set(sideKey(i, dir), `${touch[0].def.name} would hit ${touch[1].def.name}`);
        const own = c.ends.get(i);
        if (own && (end[i] - (dir > 0 ? own.hi : own.lo)) * dir > 0) {
          end[i] = dir > 0 ? own.hi : own.lo;
          g.touch.set(sideKey(i, dir), own.why[dir > 0 ? 1 : 0]);
        }
      }
      if (g.lo[i] > g.hi[i]) g.lo[i] = g.hi[i] = (g.lo[i] + g.hi[i]) / 2;
      const turn = J.angle - Math.atan2(Math.sin(J.angle), Math.cos(J.angle));
      const lo = Math.max(-Math.PI, g.lo[i] - turn),
        hi = Math.min(Math.PI, g.hi[i] - turn);
      const say = lo.toFixed(4) + hi.toFixed(4);
      if ((g.told.get(i) ?? '') !== say && (g.told.has(i) || lo > -Math.PI || hi < Math.PI)) {
        J.j.setLimits(lo, hi);
        g.told.set(i, say);
      }
    }
  }
  /** a motor slows down on the last degrees before an end stop; 1 = full speed, 0 = it holds still */
  private easeOff(c: Construct, T: TrainState, motor: number, goal: number): { k: number; at: string } {
    let k = 1,
      at = '';
    if (!c.guard) return { k, at };
    for (const e of T.ext) {
      const i = T.t.hinges[e];
      const w = (T.ratio[motor].get(i) ?? 0) * goal;
      const end = w > 0 ? c.guard.hi[i] : c.guard.lo[i];
      if (Math.abs(w) < 1e-6 || !Number.isFinite(end)) continue;
      const q = (Math.max(0, (end - c.joints[i]!.angle) * Math.sign(w)) * 12) / Math.abs(w);
      if (q < k) {
        k = q;
        at = sideKey(i, w);
      }
    }
    return { k, at };
  }
  /** where a body is, as a placement of the model frame in LDU */
  private bodyPose(b: Body): Mat {
    const { x, y, z, w } = b.rb.rotation();
    const t = b.rb.translation();
    const R = [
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
    const at: Mat = [t.x / LDU, -t.y / LDU, -t.z / LDU, ...R];
    return [...xf(at, [-b.com[0] / LDU, b.com[1] / LDU, b.com[2] / LDU]), ...R];
  }
  /** Dry friction: hold position up to the limit torque, then slide with constant torque. */
  private stick(J: Joint, limit: number, extra: number, sync: number, want: number) {
    const slip = 0.03;
    const e = J.anchor - J.angle;
    if (Math.abs(e) > slip) J.anchor = J.angle + Math.sign(e) * slip;
    const sliding = Math.abs(J.w) > 0.6 && Math.abs(e) >= slip;
    const d = sliding ? limit / Math.abs(J.w) : Math.min(limit / 0.4, (J.ie / this.dt) * 6 + limit);
    // a shaft that bears none of the motor's torque has nothing that holds it, and must not get 0 / 0 either
    const target = sliding || !d ? 0 : ((limit / slip) * (J.anchor - J.angle)) / d;
    const D = d + extra + sync + 1e-9;
    J.j.configureMotorVelocity((d * target + sync * want) / D, D);
  }

  private fluids(c: Construct) {
    const h = this.dt;
    for (const b of c.bodies) {
      if (b.rb.isSleeping() && !this.wind && !this.water) continue;
      const q = b.rb.rotation(),
        t = ov(b.rb.translation());
      if (this.water) {
        const w0 = this.water(t[0], t[2], this.time);
        if (w0 && t[1] - b.radius < w0.h)
          for (const p of [...b.parts, ...b.shafts.flatMap(s => s.parts)]) {
            const bd = p.def.bd;
            const hy = Math.max(0.1, ((bd[4] - bd[1]) / 2) * LDU);
            const lc = sub(flip(xf(p.m, [(bd[0] + bd[3]) / 2, (bd[1] + bd[4]) / 2, (bd[2] + bd[5]) / 2])), b.com);
            const wp = add(t, qrot(q, lc));
            const w = this.water(wp[0], wp[2], this.time);
            if (!w) continue;
            const f = Math.max(0, Math.min(1, (w.h - wp[1] + hy) / (2 * hy)));
            if (!f) continue;
            // assembled bricks trap most of the air inside them
            const outer = (bd[3] - bd[0]) * (bd[4] - bd[1]) * (bd[5] - bd[2]) * 6.4e-5;
            const plastic = p.def.mass / 1.05;
            const air =
              p.def.role.motor || p.def.role.battery
                ? Math.max(0, outer * 0.9 - plastic)
                : 0.6 * Math.max(0, Math.min(outer, plastic * 4) - plastic);
            let left = 1;
            if (this.leak > 0) {
              // the air between the bricks finds its way out while they are under water
              left = (this.airLeft.get(p.id) ?? 1) * Math.exp((-h * f) / this.leak);
              this.airLeft.set(p.id, left);
            }
            const vol = plastic + air * left;
            const v = ov(b.rb.velocityAtPoint(vo(wp)));
            const rel = sub(v, [w.vx ?? 0, 0, w.vz ?? 0]);
            const A = Math.pow(outer, 2 / 3);
            const s = norm(rel);
            const drag = Math.min(0.5 * A * s * f * 0.9 + vol * 1.5 * f, (p.def.mass * 0.35) / h);
            const push: V3 = [-rel[0] * drag, vol * f * G - rel[1] * drag, -rel[2] * drag];
            b.rb.applyImpulseAtPoint(vo(mulS(push, h)), vo(wp), true);
            if (this.flow) this.flow.set(p.id, flipDir(qrot(qinv(q), mulS(push, 1 / NEWTON))));
          }
      }
      if (this.wind) {
        const v = sub(this.wind(t, this.time), ov(b.rb.linvel()));
        const s = norm(v);
        if (s > 1) {
          const lv = qrot(qinv(q), v);
          const a = this.areas(b);
          const A = (Math.abs(lv[0]) * a.box[0] + Math.abs(lv[1]) * a.box[1] + Math.abs(lv[2]) * a.box[2]) / s;
          const F = mulS(v, 0.5 * 1.2e-3 * 1.15 * A * s * h);
          b.rb.applyImpulse(vo(F), true);
        }
      }
    }
    // propellers push whatever fluid they are in
    for (const p of c.parts)
      if (p.def.role.propeller) {
        const e = c.partBody.get(p.id);
        if (!e || e.shaft) continue;
        const sz = [0, 1, 2].map(a => p.def.bb[a + 3] - p.def.bb[a]);
        const ax = sz.indexOf(Math.min(...sz));
        const u: V3 = [0, 0, 0];
        u[ax] = 1;
        const wu = qrot(e.body.rb.rotation(), flipDir(xd(p.m, u)));
        const n = dot(ov(e.body.rb.angvel()), wu) / (2 * Math.PI);
        if (Math.abs(n) < 0.3) continue;
        const D = Math.max(...sz) * LDU;
        const at = add(ov(e.body.rb.translation()), qrot(e.body.rb.rotation(), sub(flip(xf(p.m, [0, 0, 0])), e.body.com)));
        const w = this.water?.(at[0], at[2], this.time);
        const rho = w && at[1] < w.h ? 1 : 1.2e-3;
        const F = 0.12 * rho * n * Math.abs(n) * D ** 4 * h;
        e.body.rb.applyImpulseAtPoint(vo(mulS(wu, F)), vo(at), true);
        e.body.rb.applyTorqueImpulse(vo(mulS(wu, -0.015 * rho * n * Math.abs(n) * D ** 5 * h)), true);
      }
  }
  /** silhouette areas of a body along its own axes, cm² */
  areas(b: Body) {
    let a = this.windArea.get(b);
    if (a) return a;
    const cell = 0.4;
    const sets = [new Set<number>(), new Set<number>(), new Set<number>()];
    for (const p of [...b.parts, ...b.shafts.flatMap(s => s.parts)])
      for (const bx of p.def.box) {
        const c = flip(xf(p.m, bx));
        const e = [0, 1, 2].map(
          i => (Math.abs(p.m[3 + i * 3]) * bx[3] + Math.abs(p.m[4 + i * 3]) * bx[4] + Math.abs(p.m[5 + i * 3]) * bx[5]) * LDU,
        );
        for (let k = 0; k < 3; k++) {
          const u = (k + 1) % 3,
            v = (k + 2) % 3;
          for (let i = Math.round((c[u] - e[u]) / cell); i < Math.round((c[u] + e[u]) / cell); i++)
            for (let j = Math.round((c[v] - e[v]) / cell); j < Math.round((c[v] + e[v]) / cell); j++)
              sets[k].add((i + 5000) * 10000 + j + 5000);
        }
      }
    const box = sets.map(s => s.size * cell * cell);
    a = { box, mean: (box[0] + box[1] + box[2]) / 3 };
    this.windArea.set(b, a);
    return a;
  }

  /**
   * Pieces wedged between each other, a wall and the floor right after a break make the contact solver report
   * forces up to millions of newtons on a model that hardly moves. In one step no contact can take more momentum
   * than everything had and could have the other way round, on top of weight and what a driven plate presses with.
   * The factors leave room for levers.
   */
  private trim(seen: [number, number, V3][]) {
    if (!seen.some(s => norm(s[2]) > 20 * NEWTON)) return;
    let mass = 0,
      energy = 0,
      most = 5 * NEWTON;
    for (const c of this.constructs)
      for (const b of c.bodies) {
        mass += b.rb.mass();
        if (b.was) energy += this.kinetic(b, b.was.v, b.was.w) * 1e7;
      }
    this.world.forEachActiveRigidBody(rb => {
      if (!rb.isDynamic() || this.bodyOf.has(rb.handle)) return;
      const v = norm(this.prior.get(rb.handle)?.v ?? [0, 0, 0]);
      mass += rb.mass();
      energy += (rb.mass() * v * v) / 2;
    });
    most += 3 * mass * G + (3 * Math.sqrt(2 * mass * energy)) / this.dt;
    for (const [h1, h2, f] of seen) if ([h1, h2].some(h => this.world.getCollider(h)?.parent()?.isKinematic())) most += 3 * norm(f);
    for (const s of seen) {
      const F = norm(s[2]);
      if (F > most) {
        s[2] = mulS(s[2], most / F);
        this.trimmed++;
      }
    }
  }
  /** contact forces cut down to what is physically possible */
  trimmed = 0;

  private collectImpacts() {
    let n = 0;
    const seen: [number, number, V3][] = [];
    this.events.drainContactForceEvents(e => {
      n++;
      const f = e.totalForce();
      seen.push([e.collider1(), e.collider2(), [f.x, f.y, f.z]]);
    });
    this.contactCount = n;
    this.trim(seen);
    for (const [h1, h2, f] of seen)
      for (const [h, o, s] of [
        [h1, h2, -1],
        [h2, h1, 1],
      ] as [number, number, number][]) {
        const cp = this.colliderPart.get(h);
        if (!cp || !cp.c.breakable || this.time < cp.c.safeUntil) continue;
        if (this.colliderPart.get(o)?.c === cp.c && this.time - (cp.c.breaks.at(-1)?.time ?? -9) < 0.4) continue;
        /* pieces that just came apart still overlap */ const e = cp.c.partBody.get(cp.part);
        if (!e) continue;
        const F = norm(f) / NEWTON;
        if (F < 0.02) continue;
        // a wheel carries its share of the whole machine all the time: that is no blow
        const blow = F >= Math.max(1.2, Math.max(e.body.mass * 5, e.body.machine ?? 0) * 0.00981);
        const co = this.world.getCollider(h),
          oo = this.world.getCollider(o);
        if (!co || !oo) continue;
        const mid = ov(co.translation());
        const pts: V3[] = [];
        const bb = cp.reach ?? cp.c.reach.get(cp.part)!; /* the engine occasionally reports a contact point far away from both shapes */
        this.world.contactPair(co, oo, mf => {
          for (let i = 0; i < mf.numSolverContacts(); i++) {
            const q = mf.solverContactPoint(i);
            if (q && norm(sub(ov(q), mid)) < bb) pts.push(ov(q));
          }
        });
        if (!pts.length)
          this.world.contactPair(co, oo, (mf, flipped) => {
            /* uneven ground reports its contacts only in local coordinates */ for (let i = 0; i < mf.numContacts(); i++) {
              if (mf.contactDist(i) > 0.25) continue;
              const q = flipped ? mf.localContactPoint2(i) : mf.localContactPoint1(i);
              if (q && norm(ov(q)) < bb) pts.push(add(mid, qrot(co.rotation(), ov(q))));
            }
          });
        const pt: V3 = pts.length
          ? mulS(
              pts.reduce((a, b) => add(a, b), [0, 0, 0] as V3),
              1 / pts.length,
            )
          : mid;
        // the event's force is the one acting on the second collider
        const rolling = !cp.of && cp.c.wheels.has(cp.part);
        const own = e.body.rb.rotation();
        const q = rolling ? (cp.c.carrier.get(e.body) ?? e.body).rb.rotation() : own;
        /* a wheel turns under its load, so the load is seen from the chassis */ const fw = mulS(f, s / NEWTON);
        const lf = flipDir(qrot(qinv(q), fw));
        const local = (w: V3): V3 => {
          const lp = rolling
            ? add(qrot(qinv(q), sub(w, ov(e.body.rb.worldCom()))), e.body.com)
            : add(qrot(qinv(q), sub(w, ov(e.body.rb.translation()))), e.body.com);
          return [lp[0] / LDU, -lp[1] / LDU, -lp[2] / LDU];
        };
        let I = this.impacts.get(cp.c);
        if (!I) this.impacts.set(cp.c, (I = { loads: new Map(), blow: false, peak: 0, point: pt, since: this.time, energy: 0 }));
        const wk = this.contactWork(e.body, oo.parent(), pt, f, s);
        const bal = this.balance.get(cp.c) ?? { gain: 0, loss: 0, until: 0 };
        this.balance.set(cp.c, bal);
        bal.gain += wk.gain;
        bal.loss += wk.loss;
        if (blow) bal.until = this.time + 0.3;
        const put = (part: number, k: number, at: V3) => {
          const w = F * k,
            dir = mulS(lf, k);
          const cur = I.loads.get(part);
          if (!cur) I.loads.set(part, { dir, at: mulS(at, w), w, n: 1, sum: w, lo: w, hi: w, soft: rolling });
          else {
            cur.dir = add(cur.dir, dir);
            cur.at = add(cur.at, mulS(at, w));
            cur.w += w;
            cur.n++;
            cur.sum += w;
            cur.lo = Math.min(cur.lo, w);
            cur.hi = Math.max(cur.hi, w);
          }
        };
        if (cp.of && e.body.skin)
          for (const t of this.spread(e.body.skin, cp.of, (pts.length ? pts : [pt]).map(local))) put(t.part, t.k, t.at);
        else put(cp.part, 1, local(pt));
        if (blow) I.blow = true;
        if (F > I.peak) {
          I.peak = F;
          I.point = pt;
        }
        cp.c.peakForce = Math.max(cp.c.peakForce, F);
      }
  }
  /** Energy at one contact during this step (J): brought in by the other body, and the least a real knock would lose. */
  private contactWork(b: Body, other: RAPIER.RigidBody | null, at: V3, f: V3, s: number) {
    const vel = (rb: RAPIER.RigidBody, v: V3, w: V3) => add(v, cross(w, sub(at, ov(rb.worldCom()))));
    const was = b.was ? vel(b.rb, b.was.v, b.was.w) : vel(b.rb, ov(b.rb.linvel()), ov(b.rb.angvel()));
    let o: V3 = [0, 0, 0],
      ow: V3 = [0, 0, 0],
      peer = false;
    if (other && !other.isFixed()) {
      const k = this.bodyOf.get(other.handle);
      const n = vel(other, ov(other.linvel()), ov(other.angvel()));
      const pr = k ? k.was : this.prior.get(other.handle);
      ow = pr ? vel(other, pr.v, pr.w) : other.isDynamic() ? [0, 0, 0] /* it was asleep */ : n;
      o = mulS(add(n, ow), 0.5);
      if (k && k.construct !== b.construct) {
        // two constructions give way alike: the surface between them moves at the mean speed, and each takes half of what is lost
        peer = true;
        o = mulS(add(o, mulS(add(was, vel(b.rb, ov(b.rb.linvel()), ov(b.rb.angvel()))), 0.5)), 0.5);
      }
    }
    const J = mulS(f, s * this.dt * 1e-7);
    const own = !!other && this.bodyOf.get(other.handle)?.construct === b.construct;
    /* between two pieces of one construction nothing comes in from outside, and the pair is visited twice */ return {
      gain: own ? 0 : Math.max(0, dot(J, o)),
      loss: Math.max(0, -dot(J, sub(was, ow))) * (own || peer ? 0.21 : 0.42),
    };
  }
  /** speeds of loose bodies before the step; what they had cannot be worked out afterwards when a hinge holds them */
  private prior = new Map<number, { v: V3; w: V3 }>();
  private balance = new Map<Construct, { gain: number; loss: number; until: number }>();
  /** kinetic energy of a body (J) */
  private kinetic(b: Body, v: V3, w: V3): number {
    const I = (b.inertia ??= { i: ov(b.rb.principalInertia()), q: b.rb.principalInertiaLocalFrame() });
    const l = qrot(qinv(qmul(b.rb.rotation(), I.q)), w);
    return (b.rb.mass() * dot(v, v) + I.i[0] * l[0] ** 2 + I.i[1] * l[1] ** 2 + I.i[2] * l[2] ** 2) * 0.5e-7;
  }
  /**
   * Light wheels under a heavy chassis make the contact solver overshoot, which would throw a model higher than
   * it fell. After a knock the motion may keep what it had plus the work done on it, less what a real knock loses.
   * All velocities shrink by the same factor, so the joints stay satisfied.
   */
  private tame() {
    for (const [c, bal] of this.balance) {
      if (this.time > bal.until || !this.constructs.includes(c)) {
        this.balance.delete(c);
        continue;
      }
      let before = 0,
        after = 0,
        weight = 0;
      for (const b of c.bodies) {
        if (b.rb.isSleeping()) continue;
        const v = ov(b.rb.linvel()),
          w = ov(b.rb.angvel());
        const e = this.kinetic(b, v, w);
        after += e;
        before += b.was ? this.kinetic(b, b.was.v, b.was.w) : e;
        weight -= b.rb.mass() * G * v[1] * this.dt * 1e-7;
      }
      const had = before + weight + bal.gain;
      const I = this.impacts.get(c);
      const most = Math.max(0, had - bal.loss) + 1e-5 + c.trains.reduce((n, t) => n + t.t.motors.length, 0) * 4 * this.dt;
      bal.gain = bal.loss = 0;
      if (I) I.energy += Math.max(0, had - Math.min(after, most));
      if (after > most) {
        const k = Math.sqrt(most / after);
        for (const b of c.bodies)
          if (!b.rb.isSleeping()) {
            const v = b.rb.linvel(),
              w = b.rb.angvel();
            b.rb.setLinvel({ x: v.x * k, y: v.y * k, z: v.z * k }, true);
            b.rb.setAngvel({ x: w.x * k, y: w.y * k, z: w.z * k }, true);
          }
      }
    }
  }
  /** shares the force on a merged shell among the parts whose surface lies in the contact patch */
  private spread(skin: PartBox[], of: number[], pts: V3[]): { part: number; k: number; at: V3 }[] {
    const lo = [0, 1, 2].map(k => Math.min(...pts.map(p => p[k])) - [5, 3, 5][k]),
      hi = [0, 1, 2].map(k => Math.max(...pts.map(p => p[k])) + [5, 3, 5][k]);
    const res: { part: number; k: number; at: V3 }[] = [];
    let sum = 0,
      near = of[0],
      nd = Infinity;
    for (const i of of) {
      const b = skin[i];
      const at: V3 = [0, 0, 0],
        len = [0, 0, 0];
      let d = 0;
      for (let k = 0; k < 3; k++) {
        const a = Math.max(lo[k], b.c[k] - b.h[k]),
          z = Math.min(hi[k], b.c[k] + b.h[k]);
        at[k] = (a + z) / 2;
        len[k] = z - a;
        d += Math.max(0, a - z) ** 2;
      }
      if (d < nd) {
        nd = d;
        near = i;
      }
      if (Math.min(...len) <= 0) continue;
      len.sort((x, y) => y - x);
      const k = len[0] * len[1];
      sum += k;
      res.push({ part: b.part, k, at });
    }
    if (!res.length)
      return [
        {
          part: skin[near].part,
          k: 1,
          at: mulS(
            pts.reduce((a, b) => add(a, b), [0, 0, 0] as V3),
            1 / pts.length,
          ),
        },
      ];
    for (const r of res) r.k /= sum;
    return res;
  }
  /**
   * A blow is an impulse; the force it produces depends on how long contact lasts. Plastic on a hard floor
   * is taken as 2.5 ms. A model landing on its tyres comes to rest over TYRE_TIME: the force on each wheel is
   * the average over that time.
   */
  private resolveImpacts() {
    for (const [c, I] of [...this.impacts]) {
      const soft = [...I.loads.values()].every(l => l.soft);
      const span = this.time - I.since;
      if (span < (soft ? TYRE_TIME : 0.008)) continue;
      this.impacts.delete(c);
      if (!I.blow || (c.broken.length && I.energy < 0.006)) continue; // resting contact, or debris settling with too little energy to open anything

      const loads: Load[] = [...I.loads].map(([part, l]) => {
        const steady = l.n > 1 ? l.lo : 0;
        const F = l.soft ? (l.sum * this.dt) / Math.max(span, TYRE_TIME) : steady + ((l.hi - steady) * this.dt) / 0.0025;
        return { part, f: mulS(unit(l.dir), F), at: mulS(l.at, 1 / l.w) };
      });
      const pk = Math.max(...loads.map(l => norm(l.f)));
      const weight = c.bodies.reduce((q, b) => Math.max(q, b.machine ?? b.mass), 0) * 0.00981;
      if (soft && pk < EVERYDAY * weight) continue;
      if (pk < 1 || pk < 0.6 * (this.safeLoad.get(c) ?? 0) || this.known(c, loads)) continue;
      this.fracture(c, loads, pk, I.point, soft, I.energy);
    }
  }
  private proven = new WeakMap<Connection[], { by: Map<number, V3>; margin: number }[]>();
  /** a load no worse, part by part, than one the construction has already carried needs no new calculation */
  private known(c: Construct, loads: Load[]): boolean {
    return (this.proven.get(c.conns) ?? []).some(p =>
      loads.every(l => {
        const f = p.by.get(l.part);
        if (!f) return norm(l.f) < 0.15;
        const n = norm(l.f),
          m = norm(f);
        return n <= m * p.margin && (n < 0.3 || dot(l.f, f) > 0.93 * n * m);
      }),
    );
  }
  private prove(conns: Connection[], loads: Load[], worst: number) {
    if (!(worst > 0)) return;
    const l = this.proven.get(conns) ?? [];
    l.unshift({ by: new Map(loads.map(x => [x.part, x.f])), margin: Math.min(3, Math.max(1.04, 0.93 / worst)) });
    l.length = Math.min(l.length, 10);
    this.proven.set(conns, l);
  }
  private solvers = new WeakMap<Connection[], SolverCache>();
  /** When set, strength checks of large models run elsewhere (a worker) and their result is applied when it arrives. */
  offload?: (c: Construct, loads: Load[], gentle: boolean, standing?: Standing) => Promise<Fracture>;
  private waiting = new Map<Construct, Blow | null>();
  /** Which connections fail under these loads? Removes them and splits the construction. */
  fracture(c: Construct, loads: Load[], peak: number, point: V3, gentle = false, energy?: number): Connection[] {
    if (this.offload && c.parts.length > 120) {
      this.queueCheck(c, { loads, peak, point, gentle, energy });
      return [];
    }
    let cache = this.solvers.get(c.conns);
    if (!cache) this.solvers.set(c.conns, (cache = new Map()));
    return this.applyFracture(
      c,
      findFracture(c.parts, c.conns, loads, { strength: c.strength, gentle, cache, energy }),
      peak,
      point,
      loads,
    );
  }
  private applyFracture(c: Construct, f: Fracture, peak: number, point: V3, loads: Load[]): Connection[] {
    if (f.solved && !f.open.length) this.prove(c.conns, loads, f.worst);
    if (!f.solved) c.unsolved++;
    if (f.worst) {
      c.peakUse = Math.max(c.peakUse, f.carried);
      this.safeLoad.set(c, Math.min(this.safeLoad.get(c) ?? Infinity, peak / Math.max(f.worst, 0.05)));
    }
    const open = f.open.map(i => c.conns[i]);
    if (open.length) this.breakConnections(c, open, peak, point);
    return open;
  }
  private probing = new Set<Construct>();
  /** Strength under loads the contact solver does not see: weight, shaking, wind, flowing water. Null while an earlier check runs. */
  check(c: Construct, loads: Load[], o: Standing & { peak?: number; point?: V3 } = {}): Promise<Fracture | null> {
    if (this.probing.has(c)) return Promise.resolve(null);
    this.probing.add(c);
    const conns = c.conns;
    const done = (f: Fracture) => {
      this.probing.delete(c);
      if (this.freed || !this.constructs.includes(c) || c.conns !== conns) return null;
      if (!f.solved) c.unsolved++;
      c.peakUse = Math.max(c.peakUse, f.carried);
      const open = f.open.map(i => conns[i]);
      if (open.length) this.breakConnections(c, open, o.peak ?? 0, o.point ?? ov(this.main(c).rb.worldCom()));
      return f;
    };
    if (this.offload && c.parts.length > 120)
      return this.offload(c, loads, true, { ground: o.ground, gravity: o.gravity })
        .catch(() => findFracture(c.parts, conns, loads, { strength: c.strength, gentle: true, ground: o.ground, gravity: o.gravity }))
        .then(done);
    let cache = this.solvers.get(conns);
    if (!cache) this.solvers.set(conns, (cache = new Map()));
    return Promise.resolve(
      done(findFracture(c.parts, conns, loads, { strength: c.strength, gentle: true, cache, ground: o.ground, gravity: o.gravity })),
    );
  }
  /** strength checks are still being worked out elsewhere */
  get checking() {
    return this.waiting.size > 0 || this.probing.size > 0;
  }
  /** turn and move a whole construction about a point, at rest */
  move(c: Construct, pivot: V3, q: Quat, by: V3 = [0, 0, 0]) {
    for (const b of c.bodies) {
      const t = ov(b.rb.translation());
      b.rb.setTranslation(vo(add(add(pivot, qrot(q, sub(t, pivot))), by)), true);
      b.rb.setRotation(qmul(q, b.rb.rotation()), true);
      b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
      b.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }
  }
  /** set the velocity of a whole construction */
  launch(c: Construct, v: V3) {
    for (const b of c.bodies) b.rb.setLinvel(vo(v), true);
  }
  /** the second end of a link as seen from the body at its first end, in the model frame */
  private farEnd(l: Link, p = l.t.pb): V3 {
    const at = add(ov(l.b.rb.translation()), qrot(l.b.rb.rotation(), sub(flip(p), l.b.com)));
    const q = add(qrot(qinv(l.a.rb.rotation()), sub(at, ov(l.a.rb.translation()))), l.a.com);
    return [q[0] / LDU, -q[1] / LDU, -q[2] / LDU];
  }
  /** the pieces of a link in the frame of the body at its first end */
  linkShape = (l: Link) => tieShape(l.t, this.farEnd(l), l.angle);
  /** how far each shock absorber is pressed in, as a share of its stroke */
  springs(c: Construct): number[] {
    return c.links.flatMap(l => {
      if (l.t.spring === undefined || l.a === l.b) return [];
      const s = c.mech.springs[l.t.spring];
      return [(s.most - norm(sub(this.farEnd(l), l.t.pa))) / (s.most - s.least)];
    });
  }
  /** every shock absorber that still holds at both ends: how far it is pressed in and how hard it pushes */
  springStates(c: Construct): SpringState[] {
    return c.links.flatMap(l => {
      if (l.t.spring === undefined || l.a === l.b) return [];
      const s = c.mech.springs[l.t.spring];
      const now = norm(sub(this.farEnd(l), l.t.pa));
      return [
        {
          part: s.part,
          at: l.t.pa.map((v, i) => (v + l.t.pb[i]) / 2) as V3,
          use: (s.most - now) / (s.most - s.least),
          mm: (s.most - now) * LDU * 10,
          stroke: (s.most - s.least) * LDU * 10,
          force: Math.max(0, s.k * (s.rest - now) * LDU),
        },
      ];
    });
  }
  /** a piston that is pressed in all the way hits the end of its cylinder, and a tie rod can lie against the lever that holds it */
  private bump(c: Construct) {
    for (const [i, l] of c.links.entries()) {
      if (!l.blocks.length || l.a === l.b || (l.a.rb.isSleeping() && l.b.rb.isSleeping())) continue;
      for (const [k, q] of l.blocks.entries()) {
        const now = norm(sub(this.farEnd(l, q.b), q.a));
        const at = i * 4 + k;
        const has = c.bumps.get(at);
        if (now < q.least && !has) {
          const d = RAPIER.JointData.spring(
            q.least * LDU,
            120 * NEWTON,
            1.2 * NEWTON,
            vo(sub(flip(q.a), l.a.com)),
            vo(sub(flip(q.b), l.b.com)),
          );
          const j = this.world.createImpulseJoint(d, l.a.rb, l.b.rb, true);
          j.setContactsEnabled(false);
          c.bumps.set(at, j);
        } else if (has && now > q.least + 0.2) {
          this.world.removeImpulseJoint(has, true);
          c.bumps.delete(at);
        }
      }
    }
  }
  /** steps per second: 240, or 120 for a heap of debris in which nothing fast happens any more */
  setRate(hz: 120 | 240) {
    if (Math.abs(this.dt * hz - 1) < 1e-6) return;
    this.dt = 1 / hz;
    this.world.timestep = this.dt;
  }
  /** called before every step, for moving platforms and changing loads */
  beforeStep?: (dt: number) => void;
  /** called when a step is complete */ afterStep?: () => void;
  /** force of flowing water on each part (N, LDraw axes of the model), kept when set to a map */
  flow: Map<number, V3> | null = null;
  /** one check per construction at a time; while it runs only the hardest later blow is kept */
  private queueCheck(c: Construct, b: Blow) {
    const w = this.waiting.get(c);
    if (w !== undefined) {
      if (!w || b.peak > w.peak) this.waiting.set(c, b);
      return;
    }
    this.waiting.set(c, null);
    const conns = c.conns;
    void this.offload!(c, b.loads, b.gentle, { energy: b.energy })
      .then(
        f => {
          if (this.freed || !this.constructs.includes(c)) return;
          if (c.conns === conns) this.applyFracture(c, f, b.peak, b.point, b.loads);
        },
        () => {
          /* the other thread is gone: work it out here, a blow must not be forgotten */ if (
            this.freed ||
            !this.constructs.includes(c) ||
            c.conns !== conns
          )
            return;
          this.applyFracture(
            c,
            findFracture(c.parts, c.conns, b.loads, { strength: c.strength, gentle: b.gentle, energy: b.energy }),
            b.peak,
            b.point,
            b.loads,
          );
        },
      )
      .finally(() => {
        const n = this.waiting.get(c);
        this.waiting.delete(c);
        if (n && !this.freed && this.constructs.includes(c)) this.queueCheck(c, n);
      });
  }
  breakConnections(c: Construct, gone: Connection[], peak: number, point: V3) {
    const set = new Set(gone);
    c.conns = c.conns.filter(k => !set.has(k));
    c.broken.push(...gone);
    this.safeLoad.delete(c);
    const ev = { time: this.time, connections: gone, peak, point };
    c.breaks.push(ev);
    const old = new Map<number, Body>();
    for (const [id, e] of c.partBody) old.set(id, e.body);
    c.mech = assemble(c.parts, c.conns);
    this.build(c, old);
    this.lastBreak = this.time;
    this.onBreak?.(c, ev);
  }
  /**
   * A wreck of hundreds of pieces is followed with fewer iterations once the blow itself is over. The pieces lie where they
   * would lie anyway, and the picture does not stand still. Not for whoever measures something on the wreck.
   */
  spare() {
    const n = this.constructs.reduce((q, c) => q + c.bodies.length, 0);
    this.world.numSolverIterations = n > 120 && this.time - this.lastBreak > 0.15 ? 5 : 12;
  }

  step() {
    const t0 = performance.now();
    this.beforeStep?.(this.dt);
    this.flow?.clear();
    this.tick++;
    for (const c of this.constructs) {
      this.drive(c);
      if (c.links.length) this.bump(c);
      if (this.ground && this.tick % 4 === 0) this.roll(c);
      if (this.water || this.wind || c.parts.some(p => p.def.role.propeller)) this.fluids(c);
    }
    for (const c of this.constructs)
      for (const b of c.bodies) {
        if (b.rb.isSleeping()) continue;
        const v = ov(b.rb.linvel());
        if (c.breakable) b.was = { v, w: ov(b.rb.angvel()) };
        // what is fast looks ahead for walls it would jump into; at rest this would only make it tremble
        const fast = v[0] * v[0] + v[1] * v[1] + v[2] * v[2] > 3600;
        if (fast !== !!b.fast) b.rb.setSoftCcdPrediction((b.fast = fast) ? 3 : 0);
      }
    this.prior.clear();
    if (this.constructs.some(c => c.breakable))
      this.world.forEachActiveRigidBody(rb => {
        if (rb.isDynamic() && !this.bodyOf.has(rb.handle)) this.prior.set(rb.handle, { v: ov(rb.linvel()), w: ov(rb.angvel()) });
      });
    this.world.integrationParameters.numInternalPgsIterations = this.constructs.some(c => c.chained) ? WORK : 1;
    this.world.step(this.events);
    this.time += this.dt;
    this.collectImpacts();
    this.tame();
    this.resolveImpacts();
    this.afterStep?.();
    this.stepMs = this.stepMs * 0.95 + (performance.now() - t0) * 0.05;
  }
  /** hang a load on a part, as a person would with a sling: a ball joint between two points that are close together */
  attach(c: Construct, part: number, local: V3, load: InstanceType<R['RigidBody']>, at: V3) {
    const b = c.partBody.get(part)!.body;
    const p = c.parts.find(q => q.id === part)!;
    const a = sub(flip(xf(p.m, local)), b.com);
    return this.world.createImpulseJoint(RAPIER.JointData.spherical(vo(a), vo(at)), b.rb, load, true);
  }
  detach(j: InstanceType<R['ImpulseJoint']>) {
    this.world.removeImpulseJoint(j, true);
  }
  /** advance by real elapsed time; returns steps taken. Falls behind gracefully instead of spiralling. */
  advance(elapsed: number, maxSteps = 8, budget = 26): number {
    this.acc = Math.min(this.acc + elapsed, maxSteps * this.dt);
    let n = 0;
    const t0 = performance.now();
    while (this.acc >= this.dt && n < maxSteps) {
      this.step();
      this.acc -= this.dt;
      n++;
      if (performance.now() - t0 > budget) {
        this.acc = 0;
        break;
      }
    }
    return n;
  }

  /** world pose of a part: position of its LDraw origin and its rotation in the Y-up frame */
  pose(c: Construct, p: Placed): { p: V3; q: Quat } | null {
    let e = c.partBody.get(p.id),
      m = p.m;
    if (!e) {
      const k = c.links.find(x => x.t.parts.some(y => y.id === p.id));
      if (!k) return null;
      e = { body: k.a };
      m = this.linkShape(k).find(y => y.id === p.id)!.m;
    }
    const bq = e.body.rb.rotation();
    let l = sub(flip([m[0], m[1], m[2]]), e.body.com);
    let q = physQuat(m);
    for (let s = e.shaft; s; s = e.body.shafts[s.on]) {
      const r = qaxis(s.axis, s.angle);
      l = add(s.p, qrot(r, sub(l, s.p)));
      q = qmul(r, q);
    }
    return { p: add(ov(e.body.rb.translation()), qrot(bq, l)), q: qmul(bq, q) };
  }
  motors(c: Construct): MotorState[] {
    return c.mech.hinges
      .filter(h => h.motor)
      .map(h => {
        const p = c.parts.find(q => q.id === h.motor!.brick)!;
        return {
          brick: p.id,
          name: p.def.name,
          rpm: (c.hingeRate[h.id] * h.motor!.sign * 60) / (2 * Math.PI),
          free: this.specOf(c, p.id).rpm,
          torque: (c.motorTorque.get(p.id) ?? 0) * this.specOf(c, p.id).stall,
          load: c.motorTorque.get(p.id) ?? 0,
          powered: this.live(c, p.id),
          angle: c.hingeAngle[h.id] * h.motor!.sign,
          stopped: c.stopped.get(p.id),
        };
      });
  }
  main(c: Construct): Body {
    return c.bodies.reduce((a, b) => (b.mass > a.mass ? b : a));
  }
  stats(): SimStats {
    return {
      bodies: this.world.bodies.len(),
      joints: this.world.impulseJoints.len(),
      time: this.time,
      stepMs: this.stepMs,
      contacts: this.contactCount,
    };
  }
}

export function fromY(u: V3): Quat {
  const d = u[1];
  if (d > 0.99999) return { x: 0, y: 0, z: 0, w: 1 };
  if (d < -0.99999) return { x: 1, y: 0, z: 0, w: 0 };
  const a = unit(cross([0, 1, 0], u));
  return qaxis(a, Math.acos(d));
}
/** eigen decomposition of a symmetric 3x3 matrix (Jacobi) */
export function eigen(M: number[][]): { v: V3; q: Quat } {
  const A = M.map(r => [...r]);
  let V = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  for (let it = 0; it < 24; it++)
    for (const [p, q] of [
      [0, 1],
      [0, 2],
      [1, 2],
    ]) {
      if (Math.abs(A[p][q]) < 1e-12 * (Math.abs(A[p][p]) + Math.abs(A[q][q]) + 1e-12)) continue;
      const th = 0.5 * Math.atan2(2 * A[p][q], A[q][q] - A[p][p]);
      const c = Math.cos(th),
        s = Math.sin(th);
      for (let k = 0; k < 3; k++) {
        const x = A[k][p],
          y = A[k][q];
        A[k][p] = c * x - s * y;
        A[k][q] = s * x + c * y;
      }
      for (let k = 0; k < 3; k++) {
        const x = A[p][k],
          y = A[q][k];
        A[p][k] = c * x - s * y;
        A[q][k] = s * x + c * y;
      }
      for (let k = 0; k < 3; k++) {
        const x = V[k][p],
          y = V[k][q];
        V[k][p] = c * x - s * y;
        V[k][q] = s * x + c * y;
      }
    }
  const det = dot(cross([V[0][0], V[1][0], V[2][0]], [V[0][1], V[1][1], V[2][1]]), [V[0][2], V[1][2], V[2][2]]);
  if (det < 0) V = V.map(r => [r[0], r[1], -r[2]]);
  const q = quat([0, 0, 0, ...V[0], ...V[1], ...V[2]]);
  return { v: [A[0][0], A[1][1], A[2][2]], q: { x: q[0], y: q[1], z: q[2], w: q[3] } };
}
