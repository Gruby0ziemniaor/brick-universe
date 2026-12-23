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
  'drop' | 'crash' | 'load' | 'bridge' | 'quake' | 'wind' | 'wave' | 'storm' | 'rough' | 'jump' | 'ball' | 'tilt' | 'endurance';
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
    text: 'Runs into a concrete wall.',
    params: [P('speed', 'Speed', 0.5, 8, 0.5, 2, 'm/s'), P('angle', 'Angle of the wall', 0, 60, 5, 0, '°')],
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
    name: 'Rough road',
    text: 'Is driven, or pulled, over bumps. Shows how well the suspension works.',
    params: [P('bump', 'Bump height', 0.2, 4, 0.1, 1, 'cm'), P('speed', 'Speed if pulled', 10, 150, 10, 50, 'cm/s')],
  },
  {
    id: 'jump',
    name: 'Huge ramp',
    text: 'Takes off from a ramp and lands on the floor.',
    params: [P('speed', 'Take-off speed', 1, 8, 0.5, 3, 'm/s'), P('angle', 'Ramp angle', 10, 45, 5, 25, '°')],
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
];
export const testDef = (id: TestId) => TESTS.find(t => t.id === id)!;
export type PropMat = 'steel' | 'concrete' | 'wood' | 'table' | 'red' | 'rubber' | 'ice';
export interface Prop {
  shape: 'box' | 'ball' | 'wedge' | 'cyl';
  /** width, height, depth; ball: diameter; cyl lies across X */ s: V3;
  p: V3;
  q?: Quat;
  mass?: number;
  moving?: boolean;
  mat: PropMat;
  friction?: number;
  rb: RAPIER.RigidBody;
  label?: string;
}
export interface Weak {
  a: number;
  b: number;
  use: number;
  broke: number;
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
  curve: { name: string; unit: string; x: string; pts: [number, number][] };
  breaks: { t: number; n: number }[];
  simTime: number;
  wallMs: number;
  stepMs: number;
  unsolved: number;
  parts: number;
  maxLoad?: number;
}
const G = 981,
  KMH = 100 / 3.6;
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
  water: ((x: number, z: number) => number) | null = null;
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
  private headline = '';
  private forceFail = false;
  private nothing = false;
  private start: V3 = [0, 0, 0];
  private R = rng(7);
  private lastPeak = 0;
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
    this.params = Object.fromEntries(this.test.params.map(p => [p.id, Math.max(p.min, Math.min(p.max, params[p.id] ?? p.def))]));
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
    sim.beforeStep = dt => this.step(dt);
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
    if (p.shape === 'ball') desc = RAPIER.ColliderDesc.ball(w / 2);
    else if (p.shape === 'cyl') desc = RAPIER.ColliderDesc.cylinder(w / 2, h / 2).setRotation(qaxis([0, 0, 1], Math.PI / 2));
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
  private floor(w = 400, d = 400) {
    return this.add({ shape: 'box', s: [w, 4, d], p: [0, -2, 0], mat: 'table' });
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
      this.floor(1200, 1200);
      const v = P.speed * 100;
      const q = qaxis([0, 1, 0], (P.angle * Math.PI) / 180);
      this.add({
        shape: 'box',
        s: [Math.max(80, W * 3), Math.max(30, H * 1.5), 10],
        p: [0, Math.max(30, H * 1.5) / 2, D / 2 + 12 + (Math.tan((P.angle * Math.PI) / 180) * W) / 2],
        q,
        mat: 'concrete',
      });
      sim.launch(c, [0, 0, v]);
      this.limit = 6;
      this.rows.push(['Energy at impact', `${num((mass / 1000) * P.speed ** 2 * 0.5, 2)} J`]);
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
      for (const p of this.ps) {
        const q = aabb(p.m, p.def.bd);
        const t = [((q[0] + q[3]) / 2 - b[0]) / (b[3] - b[0] || 1), ((q[2] + q[5]) / 2 - b[2]) / (b[5] - b[2] || 1)];
        const k = ax === 2 ? t[1] : t[0];
        if (bridge && Math.abs(k - 0.5) > 0.12) continue;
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
      });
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
      });
      this.add({ shape: 'box', s: [600, 4, 600], p: [0, -14, 0], mat: 'concrete' });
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
      this.floor(3000, 3000);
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
        this.water = (x, z) => level + Math.sin(x * 0.2 + this.time * 3) * 0.25 + Math.sin(z * 0.17 + this.time * 2.3) * 0.25;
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
    } else if (id === 'wave') {
      this.floor(2400, 2400);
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
      this.floor(300, 2400);
      const h = P.bump;
      for (let i = 0; i < 60; i++) {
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
      const drives = controls.filter(k => k.pos && /drive/.test(k.pos));
      this.settle = false;
      this.limit = 9;
      let vy = 0,
        worst = 0,
        sum = 0,
        n = 0,
        lean = 0;
      const goal = 60 * (5 + h * 5);
      this.curveInfo = { name: 'Shaking of the body', unit: 'g', x: 's' };
      let window = 0;
      this.tick = (t, dt) => {
        this.progress = Math.min(1, t / 8);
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
        if (t > 8 || z > goal) {
          this.rows.push(
            ['Distance', `${num(z, 0)} cm`],
            ['Shaking of the body, average', `${num(Math.sqrt(sum / Math.max(1, n)), 2)} g`],
            ['Shaking of the body, peak', `${num(worst, 1)} g`],
            ['Largest lean', `${num(lean, 0)}°`],
          );
          this.headline = this.up() < 0.4 ? 'Rolled over' : z < D * 0.5 ? 'Got stuck on the bumps' : `Drove ${num(z, 0)} cm over the bumps`;
          if (this.up() < 0.4 || z < D * 0.5) this.forceFail = true;
          this.finish();
        }
      };
    } else if (id === 'jump') {
      this.floor(400, 3000);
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
      this.floor(600, 900);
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
      this.add({ shape: 'box', s: [800, 4, 800], p: [0, -s * 0.75, 0], mat: 'concrete' });
      const table = this.add({ shape: 'box', s: [s, 3, s], p: [0, -1.5, 0], moving: true, mat: 'table', friction: 0.95 });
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
            const st = stability(this.ps);
            if (st) this.rows.push(['Calculated tipping angle', `${num(st.tip, 0)}°`]);
          }
        } else if (t > end + 0.3) this.finish();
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
      const all = controls.filter(k => c.partBody.has(k.brick));
      this.tick = (t, dt) => {
        this.progress = t / P.time;
        const dir = Math.floor(t / 4) % 2 ? -1 : 1;
        for (const k of all) sim.setInput(c, k.brick, t > P.time - 0.5 ? 0 : k.mode === 'servo' ? Math.sin(t * 1.6) : dir, k.mode, k.speed);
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
      if (this.quiet > 0.6) {
        this.finish();
        return;
      }
    } else if (this.quiet > 5) {
      this.finish();
      return;
    }
    if (this.time > this.limit) this.finish();
  }
  finish() {
    if (this.done) return;
    this.done = true;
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
    if (!['jump', 'crash', 'rough', 'endurance', 'load', 'bridge', 'tilt'].includes(this.test.id))
      this.rows.push(['Moved', `${num(moved)} cm`]);
    if (this.test.id !== 'drop' && this.test.id !== 'endurance' && this.test.id !== 'rough')
      this.rows.push(['Final lean', `${num(lean, 0)}°`]);
    if (this.maxLoad !== undefined)
      this.rows.unshift(['Carries at least', this.maxLoad < 1 ? `${Math.round(this.maxLoad * 1000)} g` : `${num(this.maxLoad)} kg`]);
    const fell = lean > 45 && !['drop', 'jump', 'tilt', 'endurance'].includes(this.test.id);
    const verdict =
      share > 0.2 || fell || (this.forceFail && this.test.id !== 'load' && this.test.id !== 'bridge')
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
    const step = Math.ceil(this.curve.length / 240);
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
      curve: { ...this.curveInfo, pts: step > 1 ? this.curve.filter((_, i) => i % step === 0) : this.curve },
      breaks,
      simTime: this.time,
      wallMs: performance.now() - this.wall,
      stepMs: sim.stepMs,
      unsolved: c.unsolved,
      parts: this.ps.length,
      maxLoad: this.maxLoad,
    };
    void this.stepSum;
  }
  stop() {
    this.sim.beforeStep = undefined;
    this.sim.wind = null;
    this.sim.water = null;
    this.sim.flow = null;
    this.done = true;
  }
}
