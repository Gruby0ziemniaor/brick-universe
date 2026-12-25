/**
 * The test laboratory without any graphics: every test sets up a rig, drives the simulation and writes a report.
 * The screen only draws what the rig contains, so the same tests run headless.
 */
import RAPIER from '@dimforge/rapier3d-compat';
import { Simulation, SURFACES, qaxis, qrot, type Construct, type Quat } from '../sim/simulation.ts';
import type { Connection, Placed } from '../connect/connect.ts';
import { supports, type Load } from '../analysis/structure.ts';
import { stability } from '../analysis/report.ts';
import { modelBounds } from '../model/model.ts';
import { aabb, type V3 } from '../math.ts';
import type { ControlBinding } from '../model/model.ts';
import { rng } from '../ai/brickify.ts';
import { Flood, Channel, type FloodKind } from './water.ts';

export interface Param {
  id: string;
  name: string;
  min: number;
  max: number;
  step: number;
  def: number;
  unit: string;
  note?: string;
  options?: [number, string][];
}
export type TestId =
  | 'crash'
  | 'collision'
  | 'drop'
  | 'flood'
  | 'wave'
  | 'storm'
  | 'wind'
  | 'quake'
  | 'load'
  | 'bridge'
  | 'rough'
  | 'jump'
  | 'ball'
  | 'tilt'
  | 'endurance'
  | 'durability';
export interface TestDef {
  id: TestId;
  name: string;
  text: string;
  params: Param[];
}
const P = (id: string, name: string, min: number, max: number, step: number, def: number, unit = '', x: Partial<Param> = {}): Param => ({
  id,
  name,
  min,
  max,
  step,
  def,
  unit,
  ...x,
});
/** lengths of the test track, m */
export const DISTANCE = [5, 10, 20, 50];
export const TESTS: TestDef[] = [
  {
    id: 'drop',
    name: 'Drop',
    text: 'Falls onto a hard floor.',
    params: [
      P('height', 'Height', 5, 300, 5, 50, 'cm'),
      P('pose', 'Lands on', 0, 3, 1, 0, '', {
        options: [
          [0, 'Its base'],
          [1, 'Its nose'],
          [2, 'Its side'],
          [3, 'Its top'],
        ],
      }),
    ],
  },
  {
    id: 'crash',
    name: 'Crash',
    text: 'A towing rail pulls the model over the whole track, lets go just before the wall, and the model hits it.',
    params: [
      P('distance', 'Distance to the wall', 0, 3, 1, 0, '', { options: DISTANCE.map((m, i) => [i, `${m} m`]) }),
      P('speed', 'Speed', 0.5, 8, 0.5, 3, 'm/s'),
      P('obstacle', 'Obstacle', 0, 3, 1, 0, '', {
        options: [
          [0, 'Concrete'],
          [1, 'Steel'],
          [2, 'Post'],
          [3, 'Blocks'],
        ],
        note: 'Wall and post are rigid. The loose concrete blocks give way.',
      }),
      P('size', 'Size of the obstacle', 50, 300, 10, 100, '%'),
      P('overlap', 'Part of the front that hits', 0, 2, 1, 0, '', {
        options: [
          [0, 'All'],
          [1, '50%'],
          [2, '25%'],
        ],
      }),
      P('angle', 'Angle of the wall', 0, 60, 5, 0, '°'),
    ],
  },
  {
    id: 'collision',
    name: 'Collision',
    text: 'Meets a second copy of itself or a heavy trolley. Both can break.',
    params: [
      P('other', 'Meets', 0, 2, 1, 0, '', {
        options: [
          [0, 'Twin, head-on'],
          [1, 'Twin, side'],
          [2, 'Trolley'],
        ],
      }),
      P('distance', 'Distance between them', 0, 3, 1, 0, '', { options: DISTANCE.map((m, i) => [i, `${m} m`]) }),
      P('speed', 'Speed of each', 0.5, 6, 0.5, 2, 'm/s'),
      P('mass', 'Weight of the trolley', 0.5, 20, 0.5, 3, 'kg'),
    ],
  },
  {
    id: 'load',
    name: 'Load',
    text: 'A plate on top gets heavier until something gives.',
    params: [P('max', 'Stop at', 1, 200, 1, 50, 'kg')],
  },
  {
    id: 'bridge',
    name: 'Bridge load',
    text: 'Stands on its two ends and is loaded in the middle.',
    params: [P('max', 'Stop at', 1, 200, 1, 50, 'kg')],
  },
  {
    id: 'quake',
    name: 'Earthquake',
    text: 'The ground shakes under the model.',
    params: [
      P('strength', 'Strength', 1, 10, 1, 6, '', {
        note: 'On the model’s own scale: 6 shakes with about a third of gravity, 9 with one and a half times gravity.',
      }),
      P('time', 'Duration', 4, 30, 1, 10, 's'),
    ],
  },
  {
    id: 'wind',
    name: 'Wind',
    text: 'Wind rises steadily to the chosen speed.',
    params: [
      P('speed', 'Top speed', 10, 300, 10, 100, 'km/h'),
      P('side', 'Blows from', 0, 1, 1, 0, '', {
        options: [
          [0, 'The front'],
          [1, 'The side'],
        ],
      }),
    ],
  },
  {
    id: 'flood',
    name: 'Flood',
    text: 'Water comes in along the back wall, spreads over the whole floor and rises.',
    params: [
      P('kind', 'How it comes', 0, 4, 1, 0, '', {
        options: [
          [0, 'Slowly'],
          [1, 'Fast'],
          [2, 'Deep'],
          [3, 'Current'],
          [4, 'Waves'],
        ],
      }),
      P('depth', 'Depth', 2, 150, 1, 20, 'cm'),
      P('current', 'Current', 0, 300, 10, 40, 'cm/s'),
      P('waves', 'Wave height', 0, 30, 1, 3, 'cm'),
      P('time', 'Duration', 8, 60, 1, 20, 's'),
      P('leak', 'Water gets inside', 0, 2, 1, 1, '', {
        options: [
          [0, 'Never'],
          [1, 'Slowly'],
          [2, 'Fast'],
        ],
        note: 'The air between the bricks escapes, so a model that floats at first sinks later.',
      }),
    ],
  },
  {
    id: 'wave',
    name: 'Giant wave',
    text: 'A wave rolls over the model and leaves a flood behind.',
    params: [P('height', 'Wave height', 3, 80, 1, 25, 'cm'), P('speed', 'Wave speed', 40, 400, 10, 160, 'cm/s')],
  },
  {
    id: 'storm',
    name: 'Storm',
    text: 'Gusts, hail and rising water at the same time.',
    params: [
      P('wind', 'Gusts up to', 20, 250, 10, 90, 'km/h'),
      P('flood', 'Flood depth', 0, 40, 1, 6, 'cm'),
      P('hail', 'Hailstones', 0, 80, 10, 40, ''),
    ],
  },
  {
    id: 'rough',
    name: 'Suspension',
    text: 'Is driven, or pulled, over an uneven track. Shows how well the suspension works.',
    params: [
      P('course', 'Track', 0, 3, 1, 0, '', {
        options: [
          [0, 'Bumps'],
          [1, 'Washboard'],
          [2, 'Ramps'],
          [3, 'Humps'],
        ],
      }),
      P('bump', 'Bump height', 0.2, 4, 0.1, 1, 'cm'),
      P('speed', 'Speed if pulled', 10, 150, 10, 50, 'cm/s'),
      P('time', 'Duration', 3, 20, 1, 8, 's'),
    ],
  },
  {
    id: 'jump',
    name: 'Ramp',
    text: 'Takes off from a ramp and lands on the floor, or climbs a slope with its own motors.',
    params: [
      P('mode', 'What it does', 0, 1, 1, 0, '', {
        options: [
          [0, 'Jump'],
          [1, 'Climb'],
        ],
      }),
      P('speed', 'Take-off speed', 1, 8, 0.5, 3, 'm/s'),
      P('angle', 'Ramp angle', 10, 45, 5, 25, '°'),
    ],
  },
  {
    id: 'ball',
    name: 'Wrecking ball',
    text: 'A heavy ball is thrown at the model.',
    params: [
      P('mass', 'Ball', 10, 5000, 10, 300, 'g'),
      P('speed', 'Speed', 0.5, 15, 0.5, 3, 'm/s'),
      P('level', 'Aims at', 10, 90, 10, 50, '% height'),
    ],
  },
  {
    id: 'tilt',
    name: 'Tilting table',
    text: 'The table tilts until the model slides or falls over.',
    params: [
      P('max', 'Stop at', 10, 80, 5, 60, '°'),
      P('side', 'Tilts', 0, 1, 1, 1, '', {
        options: [
          [0, 'Forward'],
          [1, 'Sideways'],
        ],
      }),
    ],
  },
  {
    id: 'endurance',
    name: 'Endurance',
    text: 'All motors run back and forth at full power for a long time.',
    params: [P('time', 'Running time', 10, 600, 10, 60, 's')],
  },
  {
    id: 'durability',
    name: 'Durability',
    text: 'A press loads the model again and again until a joint has worn out.',
    params: [
      P('load', 'Load', 0.5, 50, 0.5, 2, 'kg'),
      P('cycles', 'Number of loads', 2, 6, 1, 4, '', {
        options: [
          [2, '100'],
          [3, '1,000'],
          [4, '10,000'],
          [5, '100,000'],
        ],
        note: 'Wear is an estimate: a joint loses a few per cent of its grip each time the number of loads grows tenfold, more under a high load.',
      }),
    ],
  },
];
/** settings that every test has */
export const COMMON: Param[] = [
  P('env', 'Place', 0, 1, 1, 0, '', {
    options: [
      [0, 'Hall'],
      [1, 'Outdoors'],
    ],
  }),
  P('surface', 'Floor', 0, 3, 1, 0, '', {
    options: [
      [0, 'Concrete'],
      [1, 'Asphalt'],
      [2, 'Wet'],
      [3, 'Ice'],
    ],
  }),
  P('quality', 'Simulation', 0, 2, 1, 1, '', {
    options: [
      [0, 'Fast'],
      [1, 'Normal'],
      [2, 'Exact'],
    ],
  }),
  P('watch', 'Extra time at the end', 0, 20, 1, 0, 's'),
];
const GRIP = [SURFACES.concrete.friction, SURFACES.asphalt.friction, 0.5, SURFACES.ice.friction];
export const allParams = (id: TestId) => [...testDef(id).params, ...COMMON];
export const testDef = (id: TestId) => TESTS.find(t => t.id === id)!;
export type PropMat = 'steel' | 'concrete' | 'wood' | 'table' | 'red' | 'rubber' | 'ice';
export interface Prop {
  shape: 'box' | 'ball' | 'wedge' | 'cyl' | 'post' | 'plane';
  /** plane: endless, its front is up; width, height, depth; ball: diameter; cyl lies across X, post stands */ s: V3;
  p: V3;
  q?: Quat;
  mass?: number;
  moving?: boolean;
  mat: PropMat;
  friction?: number;
  rb: RAPIER.RigidBody;
  label?: string;
  /** the floor itself: the picture draws it as part of the hall */ base?: boolean;
  kind?: 'wall' | 'platform' | 'pillar' | 'press' | 'trolley';
}
export interface Weak {
  a: number;
  b: number;
  use: number;
  broke: number;
}
export interface Series {
  name: string;
  unit: string;
  x: string;
  pts: [number, number][];
}
export interface LabReport {
  test: TestId;
  params: Record<string, number>;
  /** unsure: nothing broke, but a strength check found no answer, or there was nothing to test */ verdict:
    'held' | 'damaged' | 'failed' | 'unsure';
  headline: string;
  rows: [string, string][];
  broken: number;
  off: number;
  pieces: number;
  peakForce: number;
  peakUse: number;
  weak: Weak[];
  curve: Series;
  /** more measured quantities over time */ more?: Series[];
  /** parts with at least one opened connection */ damaged?: number;
  /** what the test started with */ setup?: [string, string][];
  breaks: { t: number; n: number }[];
  simTime: number;
  wallMs: number;
  stepMs: number;
  unsolved: number;
  parts: number;
  maxLoad?: number;
  /** measured values by name, for whoever goes on calculating with them */ figures: Record<string, number>;
}
const G = 981,
  KMH = 100 / 3.6;
/** at most about 240 points, and the highest value of every group is kept */
const thin = (l: [number, number][]): [number, number][] => {
  const n = Math.ceil(l.length / 240);
  if (n <= 1) return l;
  const out: [number, number][] = [];
  for (let i = 0; i < l.length; i += n) out.push(l.slice(i, i + n).reduce((a, b) => (b[1] > a[1] ? b : a)));
  return out;
};
const num = (v: number, d = 1) => v.toLocaleString('en', { maximumFractionDigits: d });
/** share of gravity for the 1–10 scale */
export const quakeG = (s: number) => [0.005, 0.01, 0.025, 0.06, 0.14, 0.32, 0.6, 1, 1.5, 2.5][Math.max(0, Math.min(9, Math.round(s) - 1))];

export class LabRun {
  sim: Simulation;
  c: Construct;
  ps: Placed[];
  test: TestDef;
  params: Record<string, number>;
  props: Prop[] = [];
  done = false;
  report: LabReport | null = null;
  /** short live message */ note = '';
  time = 0;
  /** how far the test has got */ progress = 0;
  /** height of the water surface; at or below 0 the floor is dry */ water: ((x: number, z: number) => number) | null = null;
  flood: Flood | null = null;
  /** the part of the hall that the test needs, cm; floor: height of the hall's own floor */ room = {
    z0: -700,
    z1: 700,
    half: 700,
    floor: 0,
  };
  /** marked track: where the nose starts and where it ends */ track: { start: number; end: number } | null = null;
  /** place and time of the hardest moment so far, for the close-up camera */ moment: { t: number; p: V3 } | null = null;
  /** the decisive moment is near: slow-motion cameras slow down */ action = false;
  /** seconds until the expected impact */ eta = Infinity;
  /** measured values for the screen */ live: [string, string][] = [];
  /** further constructions of the test */ others: Construct[] = [];
  onProp?: (p: Prop) => void;
  size: V3;
  low = 0;
  /** half length, width */ private curve: [number, number][] = [];
  private curveInfo = { name: 'Force', unit: 'N', x: 's' };
  private rows: [string, string][] = [];
  private tick?: (t: number, dt: number) => void;
  private limit = 10;
  private quiet = 0;
  private settle = true;
  private wall = performance.now();
  private stepSum = 0;
  private steps = 0;
  private weakSeen = new Map<string, Weak>();
  private pieces0: number;
  private size0: number;
  private nextCurve = 0;
  private maxLoad?: number;
  private figures: Record<string, number> = {};
  private headline = '';
  private forceFail = false;
  private nothing = false;
  private start: V3 = [0, 0, 0];
  private R = rng(7);
  private lastPeak = 0;
  private more: Series[] = [];
  private top = { speed: 0, acc: 0 };
  private body: { v: V3; a: V3 } | null = null;
  private nextMore = 0;
  private worst = 0;
  private lastBreak = -9;
  private wasBroken = 0;
  private press = 0;
  constructor(
    sim: Simulation,
    ps: Placed[],
    conns: Connection[],
    controls: ControlBinding[],
    id: TestId,
    params: Record<string, number>,
    onProp?: (p: Prop) => void,
  ) {
    this.sim = sim;
    this.ps = ps;
    this.test = testDef(id);
    this.onProp = onProp;
    this.params = Object.fromEntries(allParams(id).map(p => [p.id, Math.max(p.min, Math.min(p.max, params[p.id] ?? p.def))]));
    sim.world.numSolverIterations = [8, 12, 20][this.params.quality];
    sim.leak = 0;
    sim.airLeft.clear();
    const b = modelBounds(ps);
    this.size = [0, 1, 2].map(k => (b[k + 3] - b[k]) * 0.04) as V3;
    this.low = Math.max(...ps.map(p => aabb(p.m, p.def.bd)[4])) * 0.04;
    const cx = ((b[0] + b[3]) / 2) * 0.04,
      cz = -((b[2] + b[5]) / 2) * 0.04;
    {
      const g = this.groups(conns);
      this.pieces0 = g.length;
      this.size0 = g[0]?.length ?? 0;
    }
    this.c = sim.addConstruct(ps, conns, [-cx, this.low + 0.05, -cz], { breakable: true, assumePower: false });
    this.start = this.centre();
    this.setup(id, controls);
    if (!this.params.env) this.walls();
    sim.beforeStep = dt => this.step(dt);
  }
  /**
   * Somebody sits at the wheel: until the drive gets its order the machine stands on its brakes, and the steering is held straight.
   * With nobody there the front wheels turned a little while a truck rolled back, and it drove off the side of the ramp.
   */
  private driver(controls: ControlBinding[]): ControlBinding[] {
    const drives = controls.filter(k => k.pos && /drive/.test(k.pos));
    for (const k of controls)
      if (!k.gears && (drives.includes(k) || (k.mode === 'servo' && /turn/.test(k.pos ?? ''))))
        this.sim.setInput(this.c, k.brick, 0, k.mode, k.speed);
    return drives;
  }
  private groups(conns: Connection[]): number[][] {
    const adj = new Map<number, number[]>(this.ps.map(p => [p.id, []]));
    for (const k of conns) {
      adj.get(k.a)?.push(k.b);
      adj.get(k.b)?.push(k.a);
    }
    const seen = new Set<number>();
    const out: number[][] = [];
    for (const p of this.ps) {
      if (seen.has(p.id)) continue;
      const l = [p.id];
      seen.add(p.id);
      for (let i = 0; i < l.length; i++)
        for (const n of adj.get(l[i])!)
          if (!seen.has(n)) {
            seen.add(n);
            l.push(n);
          }
      out.push(l);
    }
    return out.sort((a, b) => b.length - a.length);
  }
  private centre(): V3 {
    const t = this.sim.main(this.c).rb.worldCom();
    return [t.x, t.y, t.z];
  }
  private up() {
    return qrot(this.sim.main(this.c).rb.rotation(), [0, 1, 0])[1];
  }
  private speed() {
    const v = this.sim.main(this.c).rb.linvel();
    return Math.hypot(v.x, v.y, v.z);
  }
  add(p: Omit<Prop, 'rb'>): Prop {
    const [w, h, d] = p.s;
    let desc: RAPIER.ColliderDesc;
    if (p.shape === 'plane') desc = new RAPIER.ColliderDesc(new RAPIER.HalfSpace({ x: 0, y: 1, z: 0 }));
    else if (p.shape === 'ball') desc = RAPIER.ColliderDesc.ball(w / 2);
    else if (p.shape === 'cyl') desc = RAPIER.ColliderDesc.cylinder(w / 2, h / 2).setRotation(qaxis([0, 0, 1], Math.PI / 2));
    else if (p.shape === 'post') desc = RAPIER.ColliderDesc.cylinder(h / 2, w / 2);
    else if (p.shape === 'wedge')
      desc = RAPIER.ColliderDesc.convexHull(
        new Float32Array([
          -w / 2,
          -h / 2,
          -d / 2,
          w / 2,
          -h / 2,
          -d / 2,
          -w / 2,
          -h / 2,
          d / 2,
          w / 2,
          -h / 2,
          d / 2,
          -w / 2,
          h / 2,
          d / 2,
          w / 2,
          h / 2,
          d / 2,
        ]),
      )!;
    else desc = RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2);
    const rbd = p.mass
      ? RAPIER.RigidBodyDesc.dynamic().setCcdEnabled(true)
      : p.moving
        ? RAPIER.RigidBodyDesc.kinematicPositionBased()
        : RAPIER.RigidBodyDesc.fixed();
    const rb = this.sim.world.createRigidBody(rbd.setTranslation(...p.p).setRotation(p.q ?? { x: 0, y: 0, z: 0, w: 1 }));
    const vol = p.shape === 'ball' ? (Math.PI / 6) * w ** 3 : w * h * d;
    desc
      .setFriction(p.friction ?? SURFACES.concrete.friction)
      .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Multiply)
      .setCollisionGroups(p.mass ? 0x0002ffff : 0x0001ffff)
      .setRestitution(0.05);
    if (p.mass) desc.setDensity(p.mass / vol);
    this.sim.world.createCollider(desc, rb);
    const q: Prop = { ...p, rb };
    this.props.push(q);
    this.onProp?.(q);
    return q;
  }
  /**
   * An endless plane, so nothing can fall off or through it. (A very large slab would not do: far from its centre the rounding
   * of its contact points makes a rolling model hop.)
   */
  private floor(y = 0) {
    this.room.floor = y;
    return this.add({ shape: 'plane', s: [0, 0, 0], p: [0, y, 0], mat: 'table', friction: GRIP[this.params.surface], base: true });
  }
  /** the walls of the hall: nothing leaves it */
  private walls() {
    const { z0, z1, half, floor } = this.room;
    const up = floor;
    for (const [p, axis, turn] of [
      [[0, up, z0], [1, 0, 0], Math.PI / 2],
      [[0, up, z1], [1, 0, 0], -Math.PI / 2],
      [[-half, up, 0], [0, 0, 1], -Math.PI / 2],
      [[half, up, 0], [0, 0, 1], Math.PI / 2],
    ] as [V3, V3, number][])
      this.add({ shape: 'plane', s: [0, 0, 0], p, q: qaxis(axis, turn), mat: 'concrete', base: true });
  }
  /**
   * Pulls a construction along the track the way a crash laboratory does it: a rail holds it straight, all parts are pulled
   * alike, so that nothing is stressed, and just before the obstacle it is let go.
   */
  private tow(c: Construct, dir: V3, v: number, way: number) {
    c.neutral = true;
    const from = this.sim.main(c).rb.worldCom();
    const o: V3 = [from.x, from.y, from.z];
    const a = Math.max((v * v) / (1.2 * way), 300);
    // what has no wheels stands on a sledge that hardly rubs
    const grip = new Map<RAPIER.Collider, number>();
    if (!c.wheels.size)
      for (const b of c.bodies)
        for (let i = 0; i < b.rb.numColliders(); i++) {
          const k = b.rb.collider(i);
          grip.set(k, k.friction());
          k.setFriction(0.02);
        }
    let on = true;
    return {
      get on() {
        return on;
      },
      gone: () => {
        const p = this.sim.main(c).rb.worldCom();
        return (p.x - o[0]) * dir[0] + (p.z - o[2]) * dir[2];
      },
      speed: () => {
        const q = this.sim.main(c).rb.linvel();
        return q.x * dir[0] + q.z * dir[2];
      },
      pull: (t: number, dt: number) => {
        const m = this.sim.main(c).rb;
        const q = m.linvel(),
          p = m.worldCom();
        const s: V3 = [dir[2], 0, -dir[0]];
        const side = (p.x - o[0]) * s[0] + (p.z - o[2]) * s[2],
          drift = q.x * s[0] + q.z * s[2];
        const lim = (a * 1.5 + 200) * dt;
        const dv = Math.max(-lim, Math.min(lim, Math.min(v, a * t) - (q.x * dir[0] + q.z * dir[2])));
        const ds = Math.max(-lim, Math.min(lim, (-side * 4 - drift) * 0.2));
        for (const b of c.bodies) {
          const k = b.rb.mass();
          b.rb.applyImpulse({ x: (dir[0] * dv + s[0] * ds) * k, y: 0, z: (dir[2] * dv + s[2] * ds) * k }, true);
        }
        const w = m.angvel();
        const f = qrot(m.rotation(), [0, 0, 1]),
          g = qrot(this.yaw0(c), [0, 0, 1]);
        const off = Math.atan2(g[0] * f[2] - g[2] * f[0], f[0] * g[0] + f[2] * g[2]);
        m.setAngvel({ x: w.x, y: w.y + (off * 6 - w.y) * 0.1, z: w.z }, true);
      },
      release: () => {
        on = false;
        for (const [k, f] of grip) if (k.isValid()) k.setFriction(f);
      },
    };
  }
  private yaw0(c: Construct): Quat {
    return c.yaw;
  }
  /** strongest force since the last call */
  private force() {
    const f = this.c.peakForce;
    const v = f > this.lastPeak ? f : 0;
    this.lastPeak = Math.max(this.lastPeak, f);
    return v;
  }
  private look(loads: Load[], o: { ground?: number[]; gravity?: V3; peak?: number } = {}) {
    return this.sim.check(this.c, loads, o).then(f => {
      if (f?.weak) for (const [a, b, use] of f.weak) this.weak(a, b, use, 0);
      return f;
    });
  }
  private weak(a: number, b: number, use: number, broke: number) {
    const k = a < b ? `${a}:${b}` : `${b}:${a}`;
    const w = this.weakSeen.get(k);
    if (w) {
      w.use = Math.max(w.use, use);
      w.broke += broke;
    } else this.weakSeen.set(k, { a, b, use, broke });
  }
  /** parts that face −dir, with the share of the silhouette each one covers (cm²) */
  private facing(axis: 0 | 2, sign: number): Map<number, number> {
    const cell = 10;
    const front = new Map<number, { d: number; id: number }>();
    for (const p of this.ps)
      for (const bx of p.def.box) {
        const b = aabb(p.m, [bx[0] - bx[3], bx[1] - bx[4], bx[2] - bx[5], bx[0] + bx[3], bx[1] + bx[4], bx[2] + bx[5]]);
        const u = axis === 0 ? 2 : 0;
        const d = sign > 0 ? -b[axis] : b[axis + 3];
        for (let i = Math.round(b[u] / cell); i < Math.max(Math.round(b[u] / cell) + 1, Math.round(b[u + 3] / cell)); i++)
          for (let j = Math.round(b[1] / cell); j < Math.max(Math.round(b[1] / cell) + 1, Math.round(b[4] / cell)); j++) {
            const k = (i + 5000) * 10007 + j + 5000;
            const o = front.get(k);
            if (!o || d > o.d) front.set(k, { d, id: p.id });
          }
      }
    const out = new Map<number, number>();
    for (const f of front.values()) out.set(f.id, (out.get(f.id) ?? 0) + (cell * 0.04) ** 2);
    return out;
  }

  private setup(id: TestId, controls: ControlBinding[]) {
    const P = this.params,
      sim = this.sim,
      c = this.c,
      [W, H, D] = this.size;
    const mass = c.parts.reduce((s, p) => s + p.def.mass, 0);
    const S = Math.max(W, H, D);
    const ground = () => [...supports(this.ps)];
    if (id === 'drop') {
      this.floor();
      const q = [null, qaxis([1, 0, 0], Math.PI / 2), qaxis([0, 0, 1], Math.PI / 2), qaxis([1, 0, 0], Math.PI)][P.pose];
      const half = [H, D, W, H][P.pose] / 2;
      sim.move(c, [0, H / 2, 0], q ?? { x: 0, y: 0, z: 0, w: 1 }, [0, P.height + half - H / 2, 0]);
      this.start = this.centre();
      this.limit = Math.sqrt((2 * P.height) / G) + 6;
      this.rows.push(
        ['Energy at impact', `${num((mass / 1000) * 9.81 * (P.height / 100), 2)} J`],
        ['Speed at impact', `${num(Math.sqrt(2 * G * P.height) / 100, 2)} m/s`],
      );
    } else if (id === 'crash') {
      this.floor();
      const v = P.speed * 100,
        way = DISTANCE[P.distance] * 100,
        k = P.size / 100,
        nose = D / 2,
        wall = nose + way;
      const turn = P.angle * (Math.PI / 180);
      const q = qaxis([0, 1, 0], turn);
      const share = [1, 0.5, 0.25][P.overlap];
      const name = ['concrete wall', 'steel wall', 'steel post', 'loose blocks'][P.obstacle];
      const thing = ['wall', 'wall', 'post', 'blocks'][P.obstacle];
      if (P.obstacle < 2) {
        const w = Math.max(120, W * 4) * k,
          h = Math.max(50, H * 1.7) * k,
          d = 30;
        // with a part of the front, the edge of the wall stands that far inside the outline of the model
        const x = share < 1 ? W / 2 - share * W + w / 2 : 0;
        const near = Math.tan(turn) * (W / 2) + d / 2 / Math.cos(turn);
        this.add({ shape: 'box', s: [w, h, d], p: [x, h / 2, wall + near], q, mat: P.obstacle ? 'steel' : 'concrete', kind: 'wall' });
      } else if (P.obstacle === 2) {
        const r = Math.max(3, W * 0.16) * k;
        this.add({
          shape: 'post',
          s: [r, Math.max(50, H * 2) * Math.max(1, k), r],
          p: [share < 1 ? W / 2 - share * W + r / 2 : 0, (Math.max(50, H * 2) * Math.max(1, k)) / 2, wall + r / 2],
          mat: 'steel',
          kind: 'wall',
        });
      } else {
        const e = Math.max(5, Math.min(14, W * 0.35)) * Math.min(1.6, k);
        const n = Math.max(3, Math.round((Math.max(60, W * 2) * k) / (e * 2)));
        for (let y = 0; y < 4; y++)
          for (let i = 0; i < Math.min(12, n); i++)
            this.add({
              shape: 'box',
              s: [e * 2 - 0.1, e - 0.05, e],
              p: [
                (i - (Math.min(12, n) - 1) / 2) * e * 2 + (y % 2 ? e : 0) + (share < 1 ? W / 2 - share * W + Math.min(12, n) * e : 0),
                e * (y + 0.5),
                wall + e / 2,
              ],
              mass: 2.2 * 2 * e ** 3,
              mat: 'concrete',
            });
      }
      this.track = { start: nose, end: wall };
      this.room = { ...this.room, z0: -500, z1: wall + 500 };
      const rail = this.tow(c, [0, 0, 1], v, way);
      const gap = Math.max(4, v * 0.012);
      let hit = 0,
        vi = 0,
        before = 0,
        back = 0;
      this.settle = false;
      this.limit = way / v + v / 300 + 9;
      this.curveInfo = { name: 'Speed', unit: 'm/s', x: 's' };
      this.tick = (t, dt) => {
        const left = way - rail.gone(),
          now = rail.speed();
        if (rail.on) {
          rail.pull(t, dt);
          this.note = `${num(Math.max(0, left) / 100, 1)} m to the ${thing}`;
          this.progress = Math.min(0.9, (rail.gone() / way) * 0.9);
          this.eta = left / Math.max(20, now);
          if (left < gap) {
            rail.release();
            vi = now;
          }
        } else if (!hit) {
          this.eta = Math.max(0, left / Math.max(20, now));
          if (now < before - G * 1.5 * dt || left < 0.3) {
            hit = t;
            vi = before;
            this.eta = 0;
            this.moment = { t, p: [0, H * 0.4, wall] };
            const J = (mass / 1000) * (vi / 100) ** 2 * 0.5;
            this.rows.push(
              ['Way before the impact', `${num(rail.gone() / 100, 2)} m in ${num(t, 1)} s`],
              ['Speed at impact', `${num(vi / 100, 2)} m/s (${num(vi * 0.036, 1)} km/h)`],
              ['Energy at impact', `${num(J, 2)} J`],
            );
          } else if (t > way / v + v / 300 + 6) hit = t;
        } else {
          this.note = `Hit the ${name} at ${num(vi / 100, 1)} m/s`;
          back = Math.max(back, -now);
          this.progress = Math.min(1, 0.92 + (t - hit) * 0.03);
          this.settle = t > hit + 0.8;
          this.limit = Math.min(this.limit, hit + 5.5);
        }
        before = now;
        this.action = this.eta < 0.35 || (!!hit && t < hit + 0.9);
        if (t - this.nextCurve > 0.04 || (hit && t < hit + 0.15 && t - this.nextCurve > 0.008)) {
          this.nextCurve = t;
          this.curve.push([t, Math.hypot(...this.velocity()) / 100]);
        }
      };
      this.last = () => {
        if (vi)
          this.rows.push(
            ['Bounced back at', `${num(back / 100, 2)} m/s`],
            ['Stopped', `${num(Math.max(0, way - rail.gone()), 0)} cm from the ${thing}`],
          );
      };
    } else if (id === 'collision') {
      this.floor();
      const v = P.speed * 100,
        full = DISTANCE[P.distance] * 100;
      const side = P.other === 1;
      let tail = 0;
      let twin: Construct | null = null;
      let car: Prop | null = null;
      const box = Math.max(14, Math.min(60, H * 0.9));
      if (P.other === 2) {
        const w = Math.max(20, W * 1.1),
          d = Math.max(20, Math.min(60, D * 0.6));
        car = this.add({
          shape: 'box',
          s: [w, box, d],
          p: [0, box / 2 + 0.05, D / 2 + full + d / 2],
          mass: P.mass * 1000,
          mat: 'steel',
          friction: 0.02,
          label: `${num(P.mass)} kg`,
          kind: 'trolley',
        });
        tail = d;
      } else {
        const off = 1_000_000;
        const b = modelBounds(this.ps);
        const cx = ((b[0] + b[3]) / 2) * 0.04,
          cz = -((b[2] + b[5]) / 2) * 0.04;
        const yaw = side ? -Math.PI / 2 : Math.PI;
        const cs = Math.cos(yaw),
          sn = Math.sin(yaw);
        const reach = side ? W / 2 : D / 2;
        const at: V3 = side ? [0, 0, D / 2 + full + reach] : [0, 0, D / 2 + full + reach];
        twin = sim.addConstruct(
          this.ps.map(p => ({ ...p, id: p.id + off })),
          c.conns.map(k => ({ ...k, a: k.a + off, b: k.b + off })),
          [at[0] - (cx * cs + cz * sn), this.low + 0.05, at[2] - (-cx * sn + cz * cs)],
          { breakable: true, assumePower: false, yaw },
        );
        this.others.push(twin);
        tail = reach * 2;
      }
      const both = !side; // from the side the twin stands still
      const way = both ? full / 2 : full;
      this.track = { start: D / 2, end: D / 2 + full };
      this.room = { ...this.room, z0: -500, z1: D / 2 + full + tail + 500 };
      const rails = [this.tow(c, [0, 0, 1], v, way)];
      if (twin && both) rails.push(this.tow(twin, [0, 0, -1], v, way));
      const gap = Math.max(5, v * 0.02);
      let hit = 0,
        before = 0;
      this.settle = false;
      this.limit = way / v + v / 300 + 9;
      this.curveInfo = { name: 'Speed', unit: 'm/s', x: 's' };
      this.tick = (t, dt) => {
        const a = rails[0];
        if (car && !hit) car.rb.setLinvel({ x: 0, y: car.rb.linvel().y, z: -Math.min(v, Math.max((v * v) / (1.2 * way), 300) * t) }, true);
        const gone = rails.reduce((q, k) => q + k.gone(), 0) + (car ? D / 2 + full + tail / 2 - car.rb.translation().z : 0);
        const left = full - gone,
          now = a.speed();
        const closing = Math.max(20, now * (both ? 2 : 1));
        if (!hit) this.eta = Math.max(0, left / closing);
        if (a.on) {
          for (const k of rails) k.pull(t, dt);
          this.note = `${num(Math.max(0, left) / 100, 1)} m apart`;
          this.progress = Math.min(0.9, (gone / full) * 0.9);
          if (left < gap) for (const k of rails) k.release();
        } else if (!hit) {
          if (now < before - G * 1.5 * dt || left < 0.2) {
            hit = t;
            this.moment = { t, p: [0, H * 0.4, D / 2 + (both ? full / 2 : full)] };
            this.rows.push(
              ['Speed at impact', `${num(before / 100, 2)} m/s each`.replace(' each', both ? ' each' : '')],
              ['Closing speed', `${num((before * (both ? 2 : 1)) / 100, 2)} m/s`],
              [
                'Energy at impact',
                `${num((mass / 1000) * (before / 100) ** 2 * 0.5 * (twin && both ? 2 : 1) + (car ? P.mass * (v / 100) ** 2 * 0.5 : 0), 2)} J`,
              ],
            );
          }
        } else {
          this.note = 'Collided';
          this.progress = Math.min(1, 0.92 + (t - hit) * 0.03);
          this.settle = t > hit + 1;
          this.limit = Math.min(this.limit, hit + 5.5);
        }
        before = now;
        this.action = this.eta < 0.35 || (!!hit && t < hit + 0.9);
        if (t - this.nextCurve > 0.04) {
          this.nextCurve = t;
          this.curve.push([t, Math.hypot(...this.velocity()) / 100]);
        }
      };
      this.last = () => {
        if (twin) this.rows.push(['Connections opened on the twin', String(twin.broken.length)]);
      };
    } else if (id === 'load' || id === 'bridge') {
      const bridge = id === 'bridge';
      const b = modelBounds(this.ps);
      const mid = (b[2] + b[5]) / 2,
        L = b[5] - b[2];
      const turn = bridge && W > D;
      const ax = turn ? 0 : 2;
      const lo = b[ax],
        len = b[ax + 3] - b[ax];
      let g = ground();
      const up = bridge ? 12 : 0;
      this.floor();
      if (bridge) {
        g = [];
        for (const s of [-1, 1]) {
          // the pillars reach up to whatever is lowest near each end
          const near = this.ps
            .map(p => ({ id: p.id, q: aabb(p.m, p.def.bd) }))
            .filter(({ q }) => (s < 0 ? (q[ax] - lo) / len < 0.12 : (q[ax + 3] - lo) / len > 0.88));
          const base = Math.max(...near.map(n => n.q[4]));
          g.push(...near.filter(n => n.q[4] > base - 3).map(n => n.id));
          const h = up + Math.max(0, this.low - base * 0.04),
            L = len * 0.04,
            w = Math.max(2, L * 0.12),
            off = (L / 2 - w / 2) * s * (ax === 2 ? -1 : 1);
          this.add({
            shape: 'box',
            s: turn ? [w, h, D + 10] : [W + 10, h, w],
            p: turn ? [off, h / 2, 0] : [0, h / 2, off],
            mat: 'concrete',
          });
        }
        sim.move(c, [0, 0, 0], { x: 0, y: 0, z: 0, w: 1 }, [0, up, 0]);
        this.start = this.centre();
      }
      void mid;
      void L;
      const tops = new Map<string, { id: number; y: number }>();
      // a bridge is loaded in the middle: on what reaches into the middle quarter
      const reach = (q: number[]) => q[ax] < lo + len * 0.62 && q[ax + 3] > lo + len * 0.38;
      const middle = bridge ? this.ps.filter(p => reach(aabb(p.m, p.def.bd))) : [];
      for (const p of middle.length ? middle : this.ps) {
        const q = aabb(p.m, p.def.bd);
        const key = `${Math.round(p.m[0] / 40)}:${Math.round(p.m[2] / 40)}`;
        const o = tops.get(key);
        if (!o || q[1] < o.y) tops.set(key, { id: p.id, y: q[1] });
      }
      const level = Math.min(...[...tops.values()].map(t => t.y));
      const on = [...new Set([...tops.values()].filter(t => t.y < level + (bridge ? 60 : 10)).map(t => t.id))];
      const top = bridge ? up + (b[4] - level) * 0.04 : H;
      const plate = this.add({
        shape: 'box',
        s: bridge
          ? turn
            ? [D * 0 + len * 0.04 * 0.24, 2, D]
            : [W, 2, len * 0.04 * 0.24]
          : [Math.max(8, W * 0.7), 2, Math.max(8, D * 0.7)],
        p: [0, top + 1.2, 0],
        mass: 50,
        mat: 'steel',
        friction: 0.7,
        label: '50 g',
        kind: 'press',
      });
      // guided like the plate of a press: on a pitched roof it would slide off, and the weight with it
      plate.rb.setEnabledTranslations(false, true, false, true);
      plate.rb.setEnabledRotations(false, false, false, true);
      this.settle = false;
      this.curveInfo = { name: 'Weakest joint, % of its strength', unit: '%', x: 'kg' };
      let m = 0.05,
        next = 0.4,
        busy = false,
        safe = 0,
        over = -1;
      this.limit = 60;
      let base = 0;
      this.tick = t => {
        if (over >= 0) {
          this.quiet = t - over > 2.5 ? 9 : 0;
          return;
        }
        if (t < next || busy) return;
        busy = true;
        const sd = [...on];
        const n = Math.max(1, sd.length);
        void this.look(
          sd.map(part => ({ part, f: [0, (m * 9.81) / n, 0] as V3 })),
          { ground: g, gravity: [0, 9.81, 0], peak: m * 9.81 },
        ).then(f => {
          busy = false;
          if (!f) return;
          if (!base) base = f.carried;
          this.curve.push([m, Math.min(150, f.carried * 100)]);
          if (f.open.length || this.c.broken.length) {
            over = this.time;
            this.maxLoad = safe;
            this.headline = `Gave way at ${num(m, m < 2 ? 2 : 1)} kg`;
            this.forceFail = true;
            return;
          }
          safe = m;
          if (m >= P.max) {
            over = this.time - 2;
            this.maxLoad = m;
            this.headline = `Carried ${num(m)} kg without breaking`;
            return;
          }
          const grow = f.carried > 0.02 ? Math.min(1.8, Math.max(1.08, 1 + ((1 - f.carried) / f.carried) * 0.75)) : 1.8;
          m = Math.min(P.max, m * grow);
          plate.rb.setAdditionalMass(Math.max(0, m * 1000 - 50), true);
          plate.label = m < 1 ? `${Math.round(m * 1000)} g` : `${num(m)} kg`;
          this.note = `${plate.label} on top`;
          this.progress = Math.max(this.progress, Math.min(0.98, m / P.max, 0.98), Math.min(0.98, f.carried * 0.9));
          next = this.time + 0.2;
        });
      };
    } else if (id === 'quake') {
      const table = this.add({
        shape: 'box',
        s: [Math.max(60, S * 1.8), 4, Math.max(60, S * 1.8)],
        p: [0, -2, 0],
        moving: true,
        mat: 'table',
        friction: 1,
        kind: 'platform',
      });
      this.floor(-12);
      const a = quakeG(P.strength) * G;
      const f = [2.1, 3.3, 1.4, 4.7];
      const w = [0.5, 0.3, 0.35, 0.18];
      const env = (t: number) => Math.min(1, t / 1.5) * Math.min(1, Math.max(0, (P.time + 1 - t) / 1.5));
      const at = (t: number, s: number) => {
        let x = 0;
        for (let i = 0; i < 4; i++) {
          const o = 2 * Math.PI * f[i];
          x -= ((a * w[i]) / (o * o)) * Math.sin(o * t + s * 1.7 + i * 2.1 * s);
        }
        return x * env(t);
      };
      const acc = (t: number, s: number) => (at(t + 0.01, s) - 2 * at(t, s) + at(t - 0.01, s)) / 1e-4;
      const g = ground();
      let last = 0;
      this.limit = P.time + 6;
      this.curveInfo = { name: 'Ground acceleration', unit: 'g', x: 's' };
      let peak = 0;
      this.settle = false;
      this.tick = t => {
        const p = { x: at(t, 1) - at(0, 1), y: -2 + (at(t, 3) - at(0, 3)) * 0.4, z: at(t, 2) - at(0, 2) };
        table.rb.setNextKinematicTranslation(p);
        this.progress = Math.min(1, t / P.time);
        const ax = acc(t, 1),
          az = acc(t, 2),
          ay = acc(t, 3) * 0.4;
        const m = Math.hypot(ax, az) / G;
        if (t - this.nextCurve > 0.06) {
          this.nextCurve = t;
          this.curve.push([t, m]);
        }
        const stands = this.up() > 0.9 && Math.abs(this.centre()[1] - this.start[1]) < H * 0.25;
        if (stands && t < P.time && m > 0.02 && (m > peak * 1.04 || (t - last > 0.35 && m > peak * 0.8))) {
          peak = Math.max(peak, m);
          last = t;
          const q = this.sim.main(c).rb.rotation();
          const e = qrot({ x: -q.x, y: -q.y, z: -q.z, w: q.w }, [-ax / 100, -9.81 - ay / 100, -az / 100]);
          void this.look([], { ground: g, gravity: [e[0], -e[1], -e[2]], peak: m * mass * 0.00981 });
        }
        if (t > P.time + 1.2) this.settle = true;
        this.note = t < P.time ? `Shaking with ${num(m, 2)} g` : 'The shaking stops';
      };
    } else if (id === 'wind' || id === 'storm') {
      this.floor();
      const axis: 0 | 2 = id === 'wind' && P.side ? 0 : 2;
      const dir: V3 = axis === 0 ? [-1, 0, 0] : [0, 0, -1];
      const top = (id === 'wind' ? P.speed : P.wind) * KMH;
      const T = id === 'wind' ? 8 : 12;
      let v = 0;
      const face = this.facing(axis, axis === 0 ? 1 : -1);
      void face;
      sim.wind = p => (p[1] < 0 ? [0, 0, 0] : [dir[0] * v, 0, dir[2] * v]);
      let last = 0,
        moved = 0,
        tipped = 0,
        fell = 0;
      const g = ground();
      this.limit = T + 5;
      this.settle = false;
      this.curveInfo = { name: 'Wind', unit: 'km/h', x: 's' };
      let level = 0;
      const flood = id === 'storm' ? P.flood : 0;
      if (flood > 0) {
        sim.flow = new Map();
        sim.water = () => ({ h: level });
        this.water = (x, z) =>
          flood * Math.min(1, this.time / (T * 0.8)) +
          Math.sin(x * 0.2 + this.time * 3) * 0.25 +
          Math.sin(z * 0.17 + this.time * 2.3) * 0.25;
      }
      let hail = 0;
      const n = id === 'storm' ? P.hail : 0;
      this.tick = t => {
        const gust = id === 'storm' ? 0.55 + 0.45 * Math.sin(t * 2.3) * Math.sin(t * 0.9 + 1) : 1;
        v = top * Math.min(1, t / (T - 2)) * gust * (t > T ? Math.max(0, 1 - (t - T)) : 1) * (fell ? Math.max(0, 1 - (t - fell) / 1.5) : 1);
        level = flood * Math.min(1, t / (T * 0.8));
        this.progress = Math.min(1, t / T);
        if (t - this.nextCurve > 0.08) {
          this.nextCurve = t;
          this.curve.push([t, v / KMH]);
        }
        this.note = `Wind ${num(v / KMH, 0)} km/h${flood ? `, water ${num(level)} cm` : ''}`;
        const p = this.centre();
        const s = Math.hypot(p[0] - this.start[0], p[2] - this.start[2]);
        if (!moved && s > 1) {
          moved = v / KMH;
          this.rows.push([flood ? 'Moved by water and wind at' : 'Starts to slide at', `${num(moved, 0)} km/h`]);
        }
        if (!tipped && this.up() < 0.7) {
          tipped = v / KMH;
          this.rows.push(['Falls over at', `${num(tipped, 0)} km/h`]);
          this.headline = `Blown over at ${num(tipped, 0)} km/h`;
          this.forceFail = true;
          fell = t;
          this.limit = Math.min(this.limit, t + 5);
        }
        if (!fell && s > Math.max(60, S * 3)) {
          this.headline = `Blown away at ${num(v / KMH, 0)} km/h`;
          this.forceFail = true;
          this.finish();
          return;
        }
        if (fell && t > fell + 1.6) this.settle = true;
        while (hail < n && t > 1 + (hail / n) * (T - 2)) {
          hail++;
          const e = this.add({
            shape: 'ball',
            s: [1.4, 1.4, 1.4],
            p: [(this.R() - 0.5) * W * 1.1, H + 60 + this.R() * 30, (this.R() - 0.5) * D * 1.1],
            mass: 1.3,
            mat: 'ice',
            friction: 0.2,
          });
          e.rb.setSoftCcdPrediction(5);
          e.rb.setLinvel({ x: dir[0] * v * 0.2, y: -900, z: dir[2] * v * 0.2 }, true);
        }
        if (t - last > 0.4 && this.up() > 0.9 && v > 5 * KMH) {
          last = t;
          const pr = (0.5 * 1.2e-3 * 1.15 * v * v) / 1e5;
          void this.look(
            [
              ...[...face].map(([part, A]) => ({ part, f: [dir[0] * pr * A, 0, -dir[2] * pr * A] as V3 })),
              ...[...(sim.flow ?? [])].map(([part, f]) => ({ part, f })),
            ],
            { ground: g, gravity: [0, 9.81, 0] },
          );
        }
        if (t > T + 1) this.settle = true;
      };
    } else if (id === 'flood') {
      this.floor();
      const reach = Math.max(110, S * 2.6);
      const wide = Math.max(420, reach + 60);
      this.room = { ...this.room, z0: -wide, z1: wide };
      const far = new Channel(P.kind as FloodKind, {
        depth: P.depth,
        current: P.current,
        waves: P.waves,
        time: P.time,
        from: this.room.z0,
        to: P.env ? wide + 800 : wide,
      });
      const f = (this.flood = new Flood(far, reach, [56, 80, 112][P.quality]));
      // The grid stops the water inside the model, but a model that is pushed or drifts feels the stream that arrives at it.
      const stream = { vx: 0, vz: 0 };
      sim.water = (x, z) => {
        const q = f.at(x, z);
        if (q.h <= 0.05) return null;
        const k = f.taken(x, z);
        return { h: q.h, vx: q.vx * (1 - k) + stream.vx * k, vz: q.vz * (1 - k) + stream.vz * k };
      };
      sim.flow = new Map();
      sim.leak = [0, 45, 12][P.leak];
      this.water = (x, z) => f.at(x, z).h;
      this.settle = false;
      this.limit = P.time + 4;
      this.curveInfo = { name: 'Water level at the model', unit: 'cm', x: 's' };
      const g = ground();
      const lift = this.start[1];
      const drift: [number, number][] = [];
      let last = 0,
        next = 0,
        afloat = 0,
        sunk = 0,
        moved = 0,
        most = 0,
        fast = 0,
        up = 0,
        draught = 0,
        draughts = 0,
        wet = 0;
      let nextBlock = 0;
      this.tick = (t, dt) => {
        if (this.steps % 2 === 0) f.step(dt * 2);
        if (t >= nextBlock) {
          nextBlock = t + 0.1;
          this.dam(f);
        }
        const p = this.centre();
        // the level and the stream around the model, not in the shadow behind one brick
        const ring = [0, 1, 2, 3, 4, 5, 6, 7].map(i =>
          f.at(p[0] + Math.cos((i * Math.PI) / 4) * (W / 2 + 8), p[2] + Math.sin((i * Math.PI) / 4) * (D / 2 + 8)),
        );
        const sum = ring.reduce((a, b) => a + b.h, 0),
          level = sum / 8;
        const mean = (g: 'vx' | 'vz') => (sum > 0.1 ? ring.reduce((a, b) => a + b[g] * b.h, 0) / sum : 0);
        stream.vx = mean('vx');
        stream.vz = mean('vz');
        const flow = sum > 0.1 ? ring.reduce((a, b) => a + Math.hypot(b.vx, b.vz) * b.h, 0) / sum : 0;
        most = Math.max(most, level);
        if (level > 1) fast = Math.max(fast, flow);
        if (level > 0.3 && !wet) wet = t;
        const F = [...sim.flow!.values()].reduce((a, l) => [a[0] + l[0], a[1] - l[1], a[2] + l[2]], [0, 0, 0]);
        const push = Math.hypot(F[0], F[2]);
        const off = Math.hypot(p[0] - this.start[0], p[2] - this.start[2]);
        if (p[1] < lift + 1.2 || level < 1) up = 0;
        else if (!up) up = t;
        // one wave that lifts an edge does not make a boat
        if (!afloat && up && t > up + 0.3) {
          afloat = level;
          this.rows.push(['Floats from', `${num(level)} cm of water`]);
        }
        if (up && t > up + 1) {
          draught += level - (p[1] - lift);
          draughts++;
        }
        if (afloat && !sunk && p[1] < lift + 0.6 && level > H * 0.8 && t > 4) {
          sunk = t;
          this.rows.push(['Sinks again after', `${num(t, 0)} s`]);
        }
        if (!moved && off > 2) {
          moved = level;
          this.rows.push(['Starts to move at', `${num(level)} cm of water`]);
        }
        if (t - this.nextCurve > 0.1) {
          this.nextCurve = t;
          this.curve.push([t, level]);
          drift.push([t, off]);
        }
        if (t > next) {
          next = t + 0.1;
          const air = sim.airLeft.size
            ? [...sim.airLeft.values()].reduce((a, b) => a + b, 0) / this.ps.length + 1 - sim.airLeft.size / this.ps.length
            : 1;
          this.live = [
            ['Water level', `${num(level)} cm`],
            ['Current', `${num(flow, 0)} cm/s`],
            ['Push of the water', `${num(push, 1)} N`],
            ['Moved', `${num(off, 0)} cm`],
            ...(P.leak ? [['Air left between the bricks', `${num(air * 100, 0)}%`] as [string, string]] : []),
          ];
        }
        this.note = level < 0.3 ? 'The water is coming' : `Water ${num(level)} cm deep`;
        this.progress = Math.min(1, t / P.time);
        if (push > 0.3 && t - last > 0.25) {
          last = t;
          c.peakForce = Math.max(c.peakForce, push);
          const load = [...sim.flow!].map(([part, l]) => ({ part, f: l }));
          const still = this.up() > 0.93 && this.speed() < 6 && p[1] < lift + 0.4;
          void this.look(load, still ? { ground: g, gravity: [0, 9.81, 0], peak: push } : { peak: push });
        }
        this.action = !!wet && t < wet + 1.5;
        if (t > P.time) this.finish();
      };
      this.last = () => {
        this.rows.push(
          ['Highest water', `${num(most)} cm`],
          ['Fastest current at the model', `${num(fast, 0)} cm/s`],
          ['Water on the test floor', `${num(f.volume(), 0)} l around the model`],
        );
        if (draughts > 60 && !sunk) this.rows.push(['Draught when it floats', `${num(draught / draughts)} cm`]);
        if (P.leak) {
          const l = [...sim.airLeft.values()];
          if (l.length)
            this.rows.push(['Water got into', `${num((l.reduce((a, b) => a + 1 - b, 0) / this.ps.length) * 100, 0)}% of the hollows`]);
        }
        if (!this.headline && !this.c.broken.length)
          this.headline = sunk
            ? 'Floated, filled up and sank'
            : afloat
              ? 'Floats'
              : moved
                ? 'Was washed away in one piece'
                : 'Stood firm in the water';
        this.more.push({ name: 'Moved', unit: 'cm', x: 's', pts: drift });
      };
    } else if (id === 'wave') {
      this.floor();
      const h = P.height,
        v = P.speed,
        L = Math.max(14, h * 1.6),
        z0 = -D / 2 - L * 3.2;
      const rest = h * 0.18;
      const surf = (z: number, t: number) => {
        const u = z - (z0 + v * t);
        const s = 1 / Math.cosh(u / L);
        return h * s * s + (u < 0 ? rest * Math.min(1, -u / L) : 0) * Math.exp(-Math.max(0, t - 6) * 0.3) - 0.2;
      };
      sim.water = (_x, z, t) => {
        const k = t - t0,
          q = surf(z, k);
        if (q <= 0.2) return { h: q, vz: 0 };
        const u = z - (z0 + v * k);
        const crest = h / Math.cosh(u / L) ** 2;
        /* fast under the crest, a slow drift in the flood behind it */ return {
          h: q,
          vz: (v * crest) / (h * 0.35 + crest) + (u < 0 ? v * 0.06 * Math.exp(-Math.max(0, k - 3)) : 0),
        };
      };
      const t0 = sim.time;
      this.water = (_x, z) => surf(z, this.time) + Math.sin(_x * 0.25 + z * 0.13 + this.time * 5) * 0.2;
      sim.flow = new Map();
      const g = ground();
      let last = 0;
      this.settle = false;
      this.limit = (D + L * 6) / v + 9;
      this.curveInfo = { name: 'Water level at the model', unit: 'cm', x: 's' };
      this.tick = t => {
        this.progress = Math.min(1, t / ((D + L * 5) / v + 1));
        const lvl = Math.max(0, surf(0, t));
        if (t - this.nextCurve > 0.04) {
          this.nextCurve = t;
          this.curve.push([t, lvl]);
        }
        this.note = `Water ${num(lvl)} cm deep`;
        const load = [...sim.flow!].map(([part, f]) => ({ part, f }));
        const F = load.reduce((s, l) => s + Math.hypot(l.f[0], l.f[2]), 0);
        c.peakForce = Math.max(c.peakForce, F);
        if (F > 0.3 && t - last > 0.07) {
          last = t;
          const still = this.up() > 0.93 && this.speed() < 12;
          void this.look(load, still ? { ground: g, gravity: [0, 9.81, 0], peak: F } : { peak: F });
        }
        if (t > (D + L * 5) / v + 1.5) this.settle = true;
      };
    } else if (id === 'rough') {
      this.floor();
      const h = P.bump;
      const z1 = D * 0.75 + 8;
      const long = 60 * (5 + h * 5);
      this.room = { ...this.room, z0: -500, z1: Math.max(700, z1 + long + 400) };
      const lane = Math.max(30, W * 2.2);
      if (P.course === 1)
        for (let z = z1; z < z1 + long; z += Math.max(4, h * 4.5))
          this.add({ shape: 'cyl', s: [lane, h * 2, h * 2], p: [0, -h * 0.45, z], mat: 'concrete' });
      else if (P.course === 2)
        for (let i = 0; i * D * 1.1 < long; i++) {
          // a ramp for the left wheels, then one for the right wheels
          const len = Math.max(20, D * 0.7),
            up = h * 2.2;
          const x = (i % 2 ? 1 : -1) * W * 0.5,
            z = z1 + i * D * 1.1 + len / 2;
          this.add({ shape: 'wedge', s: [W * 0.55, up, len / 2], p: [x, up / 2, z - len / 4], mat: 'wood' });
          this.add({ shape: 'wedge', s: [W * 0.55, up, len / 2], p: [x, up / 2, z + len / 4], q: qaxis([0, 1, 0], Math.PI), mat: 'wood' });
        }
      else if (P.course === 3)
        for (let z = z1 + 10; z < z1 + long; z += Math.max(50, D * 1.6))
          this.add({ shape: 'cyl', s: [lane, h * 6, h * 6], p: [0, -h * 2, z], mat: 'rubber' });
      for (let i = 0; i < (P.course ? 0 : 60); i++) {
        const r = h * (0.7 + this.R() * 0.6);
        for (const s of [-1, 1])
          if (this.R() < 0.75) {
            const w = W * 0.7 + 4;
            this.add({
              shape: 'cyl',
              s: [w, r * 2.6, r * 2.6],
              p: [s * w * 0.52, -r * 0.3, D * 0.75 + 8 + i * (5 + h * 5) + this.R() * 3],
              mat: 'concrete',
            });
          }
      }
      const drives = this.driver(controls);
      this.settle = false;
      this.limit = P.time + 1;
      let vy = 0,
        worst = 0,
        sum = 0,
        n = 0,
        lean = 0;
      const goal = 60 * (5 + h * 5);
      const rest: number[] = [],
        travel = [0, 0];
      let deepest = 0;
      this.curveInfo = { name: 'Shaking of the body', unit: 'g', x: 's' };
      let window = 0;
      this.tick = (t, dt) => {
        this.progress = Math.min(1, t / P.time);
        const m = sim.main(c).rb;
        if (t > 0.6) {
          if (drives.length) for (const k of drives) sim.setInput(c, k.brick, k.invert ? -1 : 1, k.mode, k.speed);
          else {
            const e = P.speed - m.linvel().z;
            m.applyImpulse({ x: 0, y: 0, z: Math.max(-1, Math.min(1, e / 20)) * mass * 0.4 * G * dt }, true);
          }
        }
        const y = m.linvel().y;
        const a = Math.abs((y - vy) / dt) / G;
        vy = y;
        if (t > 1) {
          window = Math.max(window * 0.9, a);
          worst = Math.max(worst, a);
          sum += a * a;
          n++;
          lean = Math.max(lean, Math.acos(Math.min(1, this.up())) * 57.3);
        }
        if (t - this.nextCurve > 0.06) {
          this.nextCurve = t;
          this.curve.push([t, window]);
          window = 0;
        }
        const z = this.centre()[2] - this.start[2];
        this.note = `${num(Math.max(0, z), 0)} cm driven`;
        for (const [i, q] of sim.springs(c).entries()) {
          if (t < 0.5) rest[i] = q;
          else {
            travel[0] = Math.min(travel[0], q - (rest[i] ?? 0));
            travel[1] = Math.max(travel[1], q - (rest[i] ?? 0));
          }
          deepest = Math.max(deepest, q);
        }
        if (t > P.time || z > goal) {
          if (rest.length)
            this.rows.push(
              ['Suspension used', `${num((travel[1] - travel[0]) * 100, 0)}% of the stroke of the shock absorbers`],
              ['Pressed in, most', `${num(deepest * 100, 0)}%`],
            );
          else this.rows.push(['Suspension', 'none: this model has no shock absorbers']);
          this.rows.push(
            ['Distance', `${num(z, 0)} cm`],
            ['Shaking of the body, average', `${num(Math.sqrt(sum / Math.max(1, n)), 2)} g`],
            ['Shaking of the body, peak', `${num(worst, 1)} g`],
            ['Largest lean', `${num(lean, 0)}°`],
          );
          this.figures = {
            way: z,
            shake: Math.sqrt(sum / Math.max(1, n)),
            peak: worst,
            lean,
            ...(rest.length ? { stroke: travel[1] - travel[0], deepest } : {}),
          };
          this.headline = this.up() < 0.4 ? 'Rolled over' : z < D * 0.5 ? 'Got stuck on the bumps' : `Drove ${num(z, 0)} cm over the bumps`;
          if (this.up() < 0.4 || z < D * 0.5) this.forceFail = true;
          this.finish();
        }
      };
    } else if (id === 'jump' && P.mode === 1) {
      this.floor();
      const ang = (P.angle * Math.PI) / 180;
      const len = Math.max(260, D * 5),
        rise = len * Math.sin(ang),
        run = len * Math.cos(ang);
      const z0 = D * 0.5 + 6;
      this.room = { ...this.room, z1: Math.max(700, z0 + run + 400) };
      this.add({
        shape: 'wedge',
        s: [Math.max(W * 2.2, 40), rise, run],
        p: [0, rise / 2, z0 + run / 2],
        mat: 'wood',
        friction: GRIP[P.surface],
      });
      const q = qaxis([1, 0, 0], -ang);
      sim.move(c, [0, 0, 0], q, [0, 0, 0]);
      const mid = z0 + D * 0.5 * Math.cos(ang) + 4;
      const up: V3 = [0, (mid - z0) * Math.tan(ang) + 0.3 / Math.cos(ang), mid];
      for (const b of c.bodies) {
        const t = b.rb.translation();
        b.rb.setTranslation({ x: t.x, y: t.y + up[1], z: t.z + up[2] }, true);
      }
      this.start = this.centre();
      const drives = this.driver(controls);
      this.settle = false;
      this.limit = 12;
      this.curveInfo = { name: 'Way up the slope', unit: 'cm', x: 's' };
      let best = 0,
        low = 0;
      this.tick = t => {
        const p = this.centre();
        const s = ((p[2] - this.start[2]) * Math.cos(ang) + (p[1] - this.start[1]) * Math.sin(ang)) * 1;
        best = Math.max(best, s);
        low = Math.min(low, s);
        if (t > 0.6) for (const k of drives) sim.setInput(c, k.brick, k.invert ? -1 : 1, k.mode, k.speed);
        if (t - this.nextCurve > 0.08) {
          this.nextCurve = t;
          this.curve.push([t, Math.max(0, s)]);
        }
        this.note = `${num(s, 0)} cm up a ${P.angle}° slope`;
        this.progress = Math.min(1, t / 10);
        if (t > 10 || s > len * 0.75 || this.up() < 0.2 || !drives.length || s < -D) {
          if (!drives.length) {
            this.nothing = true;
            this.headline = 'There is no driving motor in this model, so it cannot climb';
          } else {
            const ok = best > D * 0.8 && s > best - 4;
            this.headline =
              this.up() < 0.4
                ? `Tipped over on ${P.angle}°`
                : ok
                  ? `Climbs ${P.angle}°`
                  : best > 4
                    ? `Stops on ${P.angle}°`
                    : `Does not get up ${P.angle}°`;
            this.forceFail = !ok;
          }
          this.figures = { way: best, back: -low };
          this.rows.push(['Way up the slope', `${num(best, 0)} cm`], ['Slid back', `${num(-low, 0)} cm`]);
          this.finish();
        }
      };
    } else if (id === 'jump') {
      this.floor();
      const ang = (P.angle * Math.PI) / 180,
        v = P.speed * 100;
      const len = Math.max(D * 1.4, 30);
      const rise = len * Math.sin(ang),
        run = len * Math.cos(ang);
      this.add({
        shape: 'wedge',
        s: [Math.max(W * 1.5, 20), rise, run],
        p: [0, rise / 2, D * 0.5 + 6 + run / 2 - 0],
        mat: 'wood',
        friction: 0.5,
      });
      const q = qaxis([1, 0, 0], -ang);
      const mid = D * 0.5 + 6 + run * 0.55;
      sim.move(c, [0, 0, 0], q, [0, 0, 0]);
      const n: V3 = [0, Math.cos(ang), -Math.sin(ang)];
      const at: V3 = [0, run * 0.55 * Math.tan(ang) + n[1] * 0.4, mid + n[2] * 0.4];
      for (const b of c.bodies) {
        const t = b.rb.translation();
        b.rb.setTranslation({ x: t.x, y: t.y + at[1], z: t.z + at[2] }, true);
      }
      this.start = this.centre();
      sim.launch(c, [0, v * Math.sin(ang), v * Math.cos(ang)]);
      this.room = { ...this.room, z1: Math.max(700, mid + v * 1.6 + 500) };
      let air = 0,
        high = 0,
        landed = 0;
      this.limit = 9;
      const h0 = this.start[1] - at[1];
      this.curveInfo = { name: 'Height', unit: 'cm', x: 's' };
      this.tick = (t, dt) => {
        const p = this.centre();
        high = Math.max(high, p[1]);
        if (t - this.nextCurve > 0.03 && !landed) {
          this.nextCurve = t;
          this.curve.push([t, Math.max(0, p[1] - h0)]);
        }
        if (!landed) {
          air += dt;
          if (t > 0.12 && sim.contactCount > 0 && p[2] > mid + run * 0.4) {
            landed = p[2];
            this.rows.push(
              ['Time in the air', `${num(air, 2)} s`],
              ['Length of the jump', `${num((landed - (mid + run * 0.45)) / 100, 2)} m`],
              ['Highest point', `${num(high, 0)} cm`],
            );
          }
        }
        this.note = landed ? 'Landed' : `${num(p[1], 0)} cm up`;
      };
    } else if (id === 'ball') {
      this.floor();
      const r = Math.cbrt((P.mass / 2.4) * (3 / (4 * Math.PI)));
      const y = Math.max(r + 0.1, (H * P.level) / 100);
      const z = -D / 2 - r - 25;
      const b = this.add({ shape: 'ball', s: [r * 2, r * 2, r * 2], p: [0, y, z], mass: P.mass, mat: 'red', label: `${P.mass} g` });
      const t = 25 / (P.speed * 100);
      b.rb.setLinvel({ x: 0, y: (G * t) / 2, z: P.speed * 100 }, true);
      this.limit = 6;
      this.rows.push(['Energy of the ball', `${num((P.mass / 1000) * P.speed ** 2 * 0.5, 2)} J`]);
    } else if (id === 'tilt') {
      const s = Math.max(60, S * 1.6);
      this.floor(-s * 0.75);
      const table = this.add({ shape: 'box', s: [s, 3, s], p: [0, -1.5, 0], moving: true, mat: 'table', friction: 0.95, kind: 'platform' });
      this.settle = false;
      this.limit = P.max / 6 + 8;
      let a = 0,
        end = 0;
      this.curveInfo = { name: 'Moved', unit: 'cm', x: '°' };
      const fwd = P.side === 0;
      this.tick = (t, dt) => {
        if (!end) {
          if (t > 0.5) a += 6 * dt;
          const r = (a * Math.PI) / 180;
          const q = fwd ? qaxis([1, 0, 0], r) : qaxis([0, 0, 1], -r);
          table.rb.setNextKinematicRotation(q);
          const o = qrot(q, [0, -1.5, 0]);
          table.rb.setNextKinematicTranslation({ x: o[0], y: o[1], z: o[2] });
          const m = sim.main(c).rb;
          const l = qrot({ x: -q.x, y: -q.y, z: -q.z, w: q.w }, [m.worldCom().x, m.worldCom().y, m.worldCom().z]);
          const slid = Math.hypot(l[0] - this.start[0], l[2] - this.start[2]);
          const u = qrot(m.rotation(), [0, 1, 0]),
            n = qrot(q, [0, 1, 0]);
          const lean = Math.acos(Math.min(1, u[0] * n[0] + u[1] * n[1] + u[2] * n[2])) * 57.3;
          if (t - this.nextCurve > 0.1) {
            this.nextCurve = t;
            this.curve.push([a, slid]);
          }
          this.note = `Table at ${num(a, 0)}°`;
          this.progress = a / P.max;
          if (lean > 12) {
            end = t;
            this.headline = `Tipped over at ${num(a, 0)}°`;
            this.rows.push(['Tips over at', `${num(a, 0)}°`]);
            this.forceFail = a < 20;
          } else if (slid > Math.max(3, S * 0.12)) {
            end = t;
            this.headline = `Slid off at ${num(a, 0)}°`;
            this.rows.push([c.wheels.size ? 'Rolls or slides away at' : 'Slides at', `${num(a, 0)}°`]);
          } else if (a >= P.max) {
            end = t;
            this.headline = `Still standing at ${num(a, 0)}°`;
          }
          if (end) {
            this.figures = { angle: a, slid: lean > 12 ? 0 : 1 };
            const st = stability(this.ps);
            if (st) this.rows.push(['Calculated tipping angle', `${num(st.tip, 0)}°`]);
          }
        } else if (t > end + 0.3) this.finish();
      };
    } else if (id === 'durability') {
      this.floor();
      const g = ground();
      const b = modelBounds(this.ps);
      const level = Math.min(...this.ps.map(p => aabb(p.m, p.def.bd)[1]));
      const on = this.ps.filter(p => aabb(p.m, p.def.bd)[1] < level + 10).map(p => p.id);
      void b;
      const plate = this.add({
        shape: 'box',
        s: [Math.max(8, W * 0.7), 3, Math.max(8, D * 0.7)],
        p: [0, H + 6, 0],
        moving: true,
        mat: 'steel',
        kind: 'press',
        label: `${num(P.load)} kg`,
      });
      const max = 10 ** P.cycles;
      const own = c.strength;
      this.settle = false;
      this.limit = 90;
      this.curveInfo = { name: 'Weakest joint, % of its strength', unit: '%', x: 'loads' };
      let n = 1,
        busy = false,
        use = 0,
        end = 0,
        next = 0.5;
      this.tick = t => {
        // the plate itself does not touch: the weight is worked out in the strength check, the picture shows the rhythm
        this.press = 0.5 - 0.5 * Math.cos(t * 9);
        plate.rb.setNextKinematicTranslation({ x: 0, y: H + 1.7 + 0.4 + (1 - this.press) * 5, z: 0 });
        if (end) {
          if (t > end + 1.5) this.finish();
          return;
        }
        if (busy || t < next) return;
        busy = true;
        // grip that is left after n loads; high loads wear faster
        const left = Math.max(0.05, 1 - (0.025 + 0.06 * use) * Math.log10(n));
        c.strength = own * left;
        void this.look(
          on.map(part => ({ part, f: [0, (P.load * 9.81) / on.length, 0] as V3 })),
          { ground: g, gravity: [0, 9.81, 0], peak: P.load * 9.81 },
        ).then(f => {
          busy = false;
          if (!f) return;
          if (n === 1) use = Math.min(1, f.carried);
          this.curve.push([n, Math.min(150, f.carried * 100)]);
          this.live = [
            ['Loads so far', num(n, 0)],
            ['Grip left (estimate)', `${num(left * 100, 0)}%`],
            ['Weakest joint', `${num(Math.min(1.5, f.carried) * 100, 0)}%`],
          ];
          this.note = `${num(n, 0)} loads of ${num(P.load)} kg`;
          this.progress = Math.min(1, Math.log10(Math.max(1, n)) / P.cycles);
          if (f.open.length || c.broken.length) {
            end = this.time;
            this.headline = n === 1 ? `Broke under the first load of ${num(P.load)} kg` : `Gave way after about ${num(n, 0)} loads`;
            this.forceFail = true;
            this.rows.push(['Loads until it gave way', n === 1 ? 'the first one' : `about ${num(n, 0)}`]);
          } else if (n >= max) {
            end = this.time;
            this.headline = `Took ${num(max, 0)} loads of ${num(P.load)} kg`;
            this.rows.push(['Loads without damage', num(max, 0)]);
          } else {
            n = Math.min(max, Math.ceil(n * 1.78));
            next = this.time + 0.3;
          }
        });
      };
      this.last = () => {
        this.rows.push(['Load each time', `${num(P.load)} kg`], ['Used on the first load', `${num(use * 100, 0)}% of the weakest joint`]);
        c.strength = own;
      };
    } else {
      // endurance
      this.floor();
      const hold = c.bodies.reduce((a, b) => (b.mass > a.mass ? b : a));
      const up = 4;
      sim.move(c, [0, 0, 0], { x: 0, y: 0, z: 0, w: 1 }, [0, up, 0]);
      hold.rb.setBodyType(RAPIER.RigidBodyType.Fixed, true);
      this.add({ shape: 'box', s: [Math.max(4, W * 0.3), up, Math.max(4, D * 0.3)], p: [0, up / 2 - 0.1, 0], mat: 'steel' });
      this.start = this.centre();
      const turns = new Map<number, number>(),
        stall = new Map<number, number>();
      this.settle = false;
      this.limit = P.time + 1;
      this.curveInfo = { name: 'Highest motor load', unit: '%', x: 's' };
      // a gearbox that the program shifts stays in its first speed here
      const all = controls.filter(k => c.partBody.has(k.brick) && !(k.gears && k.auto));
      this.tick = (t, dt) => {
        this.progress = t / P.time;
        const dir = Math.floor(t / 4) % 2 ? -1 : 1;
        for (const k of all)
          sim.setInput(c, k.brick, t > P.time - 0.5 ? 0 : k.mode === 'servo' ? Math.sin(t * 1.6) : dir, k.mode, k.speed, k.gears);
        if (this.steps % 8 === 0) {
          let top = 0;
          for (const m of sim.motors(c)) {
            turns.set(m.brick, (turns.get(m.brick) ?? 0) + (Math.abs(m.rpm) / 60) * dt * 8);
            top = Math.max(top, Math.abs(m.load));
            const k = all.find(q => q.brick === m.brick);
            if (k && k.mode !== 'servo' && t % 4 > 1 && Math.abs(m.rpm) < 3) stall.set(m.brick, (stall.get(m.brick) ?? 0) + dt * 8);
          }
          if (t - this.nextCurve > P.time / 200) {
            this.nextCurve = t;
            this.curve.push([t, top * 100]);
          }
        }
        this.note = `${num(t, 0)} of ${num(P.time, 0)} s`;
        const none = !sim.motors(c).length;
        if (none || t >= P.time) {
          let stuck = 0;
          if (none) {
            this.nothing = true;
            this.headline = 'There is no motor in this model, so nothing could be tested';
          } else if (!c.powered) {
            this.forceFail = true;
            this.headline = 'The motors have no power';
          }
          for (const m of sim.motors(c)) {
            const n = controls.find(k => k.brick === m.brick)?.name ?? 'Motor';
            const s = (stall.get(m.brick) ?? 0) > P.time * 0.2;
            if (s) stuck++;
            this.rows.push([n, s ? 'stalled' : `${num(turns.get(m.brick) ?? 0, 0)} turns`]);
          }
          if (c.powered && !none) {
            this.headline = stuck ? `${stuck} motor${stuck > 1 ? 's' : ''} stalled` : `Ran for ${num(P.time, 0)} s without trouble`;
            if (stuck) this.forceFail = true;
          }
          this.finish();
        }
      };
    }
  }

  private step(dt: number) {
    if (this.done) return;
    this.time += dt;
    this.steps++;
    this.measure(dt);
    this.effort();
    this.tick?.(this.time, dt);
    if (this.done) return;
    const F = this.force();
    if (!this.tick || this.curveInfo.name === 'Force') {
      if (F || this.time - this.nextCurve > 0.05) {
        this.nextCurve = this.time;
        this.curve.push([this.time, F || (this.curve.at(-1)?.[1] ?? 0) * 0.6]);
      }
      this.progress = Math.max(this.progress, Math.min(0.95, this.time / 3));
    }
    if (this.settle && this.time > 0.4) {
      this.quiet = this.speed() < 1.5 ? this.quiet + dt : 0;
      if (this.quiet > 0.6 + this.params.watch) {
        this.finish();
        return;
      }
    } else if (this.quiet > 5) {
      this.finish();
      return;
    }
    if (this.time > this.limit + this.params.watch) this.finish();
  }
  private last?: () => void;
  private velocity(): V3 {
    const v = this.sim.main(this.c).rb.linvel();
    return [v.x, v.y, v.z];
  }
  /** speed and acceleration of the main body, as a sensor in the model would show them (10 ms filter) */
  private measure(dt: number) {
    const v = this.velocity();
    const b = this.body;
    if (!b) this.body = { v, a: [0, 0, 0] };
    else {
      const k = 1 - Math.exp(-dt / 0.01);
      b.a = b.a.map((a, i) => a + ((v[i] - b.v[i]) / dt - a) * k) as V3;
      b.v = v;
    }
    if (this.time < 0.05) return;
    const s = Math.hypot(...v) / 100,
      a = Math.hypot(...this.body!.a) / G;
    this.top.speed = Math.max(this.top.speed, s);
    this.top.acc = Math.max(this.top.acc, a);
    this.worst = Math.max(this.worst, a);
    if (this.c.broken.length > this.wasBroken) {
      this.wasBroken = this.c.broken.length;
      this.lastBreak = this.time;
      const at = this.c.breaks.at(-1);
      if (at && !['crash', 'collision'].includes(this.test.id) && (!this.moment || at.peak > this.lastPeak * 0.9))
        this.moment = { t: this.time, p: [...at.point] as V3 };
    }
    if (!['crash', 'collision', 'flood'].includes(this.test.id)) this.action = this.time - this.lastBreak < 0.7;
    if (this.time - this.nextMore > (this.worst > 3 ? 0.012 : 0.05)) {
      this.nextMore = this.time;
      if (this.curveInfo.name !== 'Speed') this.series('Speed', 'm/s').push([this.time, s]);
      this.series('Acceleration', 'g').push([this.time, this.worst]);
      this.worst = 0;
    }
  }
  /** a wreck of hundreds of pieces is followed with fewer steps once the blow itself is over */
  private effort() {
    if (this.steps % 12) return;
    const n = this.c.bodies.length + this.others.reduce((q, c) => q + c.bodies.length, 0);
    const heap = n > 120 && this.time - this.lastBreak > 0.12 && this.params.quality < 2;
    this.sim.setRate(heap ? 120 : 240);
    this.sim.world.numSolverIterations = heap ? 5 : [8, 12, 20][this.params.quality];
  }
  private series(name: string, unit: string) {
    let q = this.more.find(m => m.name === name);
    if (!q) this.more.push((q = { name, unit, x: 's', pts: [] }));
    return q.pts;
  }
  /** how much of the water column the parts take up, cell by cell */
  private dam(f: Flood) {
    f.block.fill(0);
    const n = f.n,
      l = f.cell;
    for (const b of this.c.bodies) {
      const t = b.rb.translation(),
        q = b.rb.rotation();
      for (const p of b.parts) {
        const e = p.def.bd;
        const o = aabb(p.m, e);
        const c = qrot(q, [
          ((o[0] + o[3]) / 2) * 0.04 - b.com[0],
          -((o[1] + o[4]) / 2) * 0.04 - b.com[1],
          -((o[2] + o[5]) / 2) * 0.04 - b.com[2],
        ]);
        const h = [((o[3] - o[0]) / 2) * 0.04, ((o[4] - o[1]) / 2) * 0.04, ((o[5] - o[2]) / 2) * 0.04];
        const X = qrot(q, [1, 0, 0]),
          Y = qrot(q, [0, 1, 0]),
          Z = qrot(q, [0, 0, 1]);
        const r = [0, 1, 2].map(i => Math.abs(X[i]) * h[0] + Math.abs(Y[i]) * h[1] + Math.abs(Z[i]) * h[2]);
        const x = t.x + c[0],
          y = t.y + c[1],
          z = t.z + c[2];
        const i0 = Math.max(0, Math.round((x - r[0] + f.half) / l)),
          i1 = Math.min(n, Math.max(i0 + 1, Math.round((x + r[0] + f.half) / l))),
          j0 = Math.max(0, Math.round((z - r[2] + f.half) / l)),
          j1 = Math.min(n, Math.max(j0 + 1, Math.round((z + r[2] + f.half) / l)));
        const cover = Math.min(1, (4 * r[0] * r[2]) / ((i1 - i0) * (j1 - j0) * l * l));
        for (let i = i0; i < i1; i++)
          for (let j = j0; j < j1; j++) {
            const k = i * n + j,
              d = f.depth[k];
            const in_ = Math.min(d, y + r[1]) - Math.max(0, y - r[1]);
            if (d > 0.05 && in_ > 0) f.block[k] = Math.min(0.97, f.block[k] + (in_ / d) * cover);
          }
      }
    }
  }
  finish() {
    if (this.done) return;
    this.done = true;
    this.action = false;
    this.last?.();
    const c = this.c,
      sim = this.sim;
    const groups = this.groups(c.conns);
    const off = Math.max(0, this.size0 - groups[0].length);
    const broken = c.broken.length;
    for (const k of c.broken) this.weak(k.a, k.b, 1, 1);
    const p = this.centre(),
      moved = Math.hypot(p[0] - this.start[0], p[2] - this.start[2]);
    const lean = (Math.acos(Math.max(-1, Math.min(1, this.up()))) * 180) / Math.PI;
    const share = off / this.ps.length;
    if (!['jump', 'crash', 'rough', 'endurance', 'load', 'bridge', 'tilt', 'durability'].includes(this.test.id))
      this.rows.push(['Moved', `${num(moved)} cm`]);
    if (this.test.id !== 'drop' && this.test.id !== 'endurance' && this.test.id !== 'rough')
      this.rows.push(['Final lean', `${num(lean, 0)}°`]);
    if (!['endurance', 'load', 'bridge', 'durability', 'tilt'].includes(this.test.id)) {
      this.rows.push(['Highest speed', `${num(this.top.speed, 2)} m/s`]);
      if (this.top.acc > 0.05) this.rows.push(['Highest acceleration', `${num(this.top.acc, 1)} g`]);
    }
    if (this.maxLoad !== undefined)
      this.rows.unshift(['Carries at least', this.maxLoad < 1 ? `${Math.round(this.maxLoad * 1000)} g` : `${num(this.maxLoad)} kg`]);
    const fell = lean > 45 && !['drop', 'jump', 'tilt', 'endurance'].includes(this.test.id);
    const verdict =
      share > 0.2 || fell || (this.forceFail && !['load', 'bridge', 'durability'].includes(this.test.id))
        ? 'failed'
        : broken || this.forceFail
          ? 'damaged'
          : c.unsolved || this.nothing
            ? 'unsure'
            : 'held';
    if (!this.headline)
      this.headline = !broken
        ? fell
          ? 'Fell over in one piece'
          : c.unsolved
            ? 'No damage found, but not every joint could be checked'
            : 'Survived in one piece'
        : share > 0.5
          ? 'Broke into many pieces'
          : off
            ? `${off} part${off > 1 ? 's' : ''} came off`
            : `${broken} connection${broken > 1 ? 's' : ''} opened, but nothing fell off`;
    const breaks = c.breaks.map(b => ({ t: b.time, n: b.connections.length }));
    this.report = {
      test: this.test.id,
      params: this.params,
      verdict,
      headline: this.headline,
      rows: this.rows,
      broken,
      off,
      pieces: groups.length - this.pieces0 + 1,
      peakForce: c.peakForce,
      peakUse: c.peakUse,
      weak: [...this.weakSeen.values()].sort((a, b) => b.broke - a.broke || b.use - a.use).slice(0, 8),
      curve: { ...this.curveInfo, pts: thin(this.curve) },
      more: this.more.map(m => ({ ...m, pts: thin(m.pts) })),
      damaged: new Set(c.broken.flatMap(k => [k.a, k.b])).size,
      setup: [
        ['Parts', num(this.ps.length, 0)],
        [
          'Weight',
          `${num(
            this.ps.reduce((q, p) => q + p.def.mass, 0),
            0,
          )} g`,
        ],
        ...allParams(this.test.id).map(
          p =>
            [
              p.name,
              p.options ? (p.options.find(o => o[0] === this.params[p.id])?.[1] ?? '') : `${num(this.params[p.id])} ${p.unit}`.trim(),
            ] as [string, string],
        ),
      ],
      breaks,
      simTime: this.time,
      wallMs: performance.now() - this.wall,
      stepMs: sim.stepMs,
      unsolved: c.unsolved,
      parts: this.ps.length,
      maxLoad: this.maxLoad,
      figures: this.figures,
    };
    void this.stepSum;
  }
  stop() {
    this.sim.beforeStep = undefined;
    this.sim.wind = null;
    this.sim.water = null;
    this.sim.flow = null;
    this.sim.leak = 0;
    this.sim.setRate(240);
    this.done = true;
  }
}
