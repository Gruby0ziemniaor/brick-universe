/**
 * The physics verification agent. It puts a design into the simulation, drives it, steers it, changes its gears, moves every arm, and
 * hands it to the test lab. A verdict here always comes from a simulation that ran to its end. This file brings the physics engine
 * with it, so it is loaded only when trials are wanted.
 */
import { mix } from '../control/control.ts';
import type { Connection, Placed } from '../connect/connect.ts';
import { LabRun, type LabReport, type TestId } from '../lab/lab.ts';
import { aabb, type V3 } from '../math.ts';
import type { ControlBinding, Gears } from '../model/model.ts';
import { evenRates } from '../sim/drivetrain.ts';
import { initPhysics, LDU, qrot, Simulation, SURFACES, type Construct, type Quat } from '../sim/simulation.ts';
import type { Design } from '../ai/design.ts';
import { text, type Trial, type TrialId } from './team.ts';

const { one, whole, pct } = text;
const HZ = 240,
  DEG = 180 / Math.PI;
export interface Subject {
  ps: Placed[];
  cs: Connection[];
  controls: ControlBinding[];
  design: Design;
  /** parts of the shaft where the power comes out, on a bench */ output?: Set<number>;
}
export interface Watch {
  /** throws when the work is to be stopped */ stop?: () => void;
  progress?: (f: number, note: string) => void;
}
const rest = () => new Promise<void>(r => setTimeout(r, 0));
const inv = (q: Quat): Quat => ({ x: -q.x, y: -q.y, z: -q.z, w: q.w });
const mul = (a: Quat, b: Quat): Quat => ({
  w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
  y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
  z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
});

/** a model on a road, or in the air like a car on a lift */
class Bed {
  s: Simulation;
  c: Construct;
  time = 0;
  private o: Watch;
  private t: Subject;
  constructor(t: Subject, o: Watch, air = false) {
    this.t = t;
    this.o = o;
    this.s = air ? new Simulation(0) : new Simulation();
    if (!air) this.s.addFloor(SURFACES.asphalt);
    const low = Math.max(...t.ps.map(p => aabb(p.m, p.def.bd)[4])) * LDU;
    this.c = this.s.addConstruct(t.ps, t.cs, [0, low + 0.05, 0], { breakable: !air, assumePower: false });
  }
  async go(t: number) {
    for (let i = 0; i < t * HZ; i++) {
      this.s.step();
      if (i % 24 === 23) {
        this.o.stop?.();
        await rest();
      }
    }
    this.time += t;
  }
  set(o: Record<string, number>) {
    for (const k of this.t.controls)
      if (!k.gears && !k.auto) this.s.setInput(this.c, k.brick, mix(k.pos, o) * (k.invert ? -1 : 1), k.mode, k.speed);
  }
  one(k: ControlBinding, v: number) {
    this.s.setInput(this.c, k.brick, v, k.mode, k.speed, k.gears);
  }
  get main() {
    return this.s.main(this.c).rb;
  }
  at(): V3 {
    const p = this.main.worldCom();
    return [p.x, p.y, p.z];
  }
  up = () => qrot(this.main.rotation(), [0, 1, 0])[1];
  yaw() {
    const f = qrot(this.main.rotation(), [0, 0, 1]);
    return Math.atan2(f[0], f[2]) * DEG;
  }
  /** the first part of every body, seen from the heaviest body */
  places() {
    const m = this.main,
      q = inv(m.rotation() as Quat),
      o = m.translation();
    return this.c.bodies.map(b => {
      const t = b.rb.translation();
      return { p: qrot(q, [t.x - o.x, t.y - o.y, t.z - o.z]), q: mul(q, b.rb.rotation() as Quat), r: b.radius };
    });
  }
  free() {
    this.s.free();
  }
}
const trial = (id: TrialId, verdict: Trial['verdict'], words: string, figures: Record<string, number>, time: number): Trial => ({
  id,
  verdict,
  text: words,
  figures,
  time,
});
/** the gear lever of a vehicle goes into its lowest speed before the start */
function lowest(b: Bed, t: Subject) {
  for (const k of t.controls) if (k.gears?.length) b.s.setSpeed(b.c, k.gears, 0);
}

/** sets it down, drives it straight ahead, and then steers it as far as it goes */
export async function road(t: Subject, o: Watch): Promise<Trial[]> {
  const b = new Bed(t, o),
    out: Trial[] = [];
  try {
    o.progress?.(0, 'Setting it down');
    await b.go(1);
    const upright = b.up(),
      hurt = b.c.broken.length;
    out.push(
      trial(
        'stand',
        hurt || upright < 0.9 ? 'failed' : 'passed',
        hurt
          ? 'Joints opened when it was set down.'
          : upright < 0.9
            ? 'It fell over on its own.'
            : 'It stands upright on its own, and every joint holds.',
        { lean: Math.acos(Math.min(1, upright)) * DEG, broken: hurt },
        1,
      ),
    );
    const drives = t.controls.some(k => k.pos?.includes('drive'));
    if (!drives || upright < 0.9 || !['wheels', 'tracks', 'motorcycle'].includes(t.design.base)) return out;
    o.progress?.(0.2, 'Driving straight ahead');
    lowest(b, t);
    const a = b.at(),
      T = 2.5;
    b.set({ drive: 1 });
    await b.go(T);
    const e = b.at(),
      v = b.main.linvel();
    const way = Math.hypot(e[0] - a[0], e[2] - a[2]),
      side = Math.abs(e[0] - a[0]),
      speed = Math.hypot(v.x, v.z);
    const broke = b.c.broken.length;
    out.push(
      trial(
        'drive',
        broke || way < 6 ? 'failed' : side > way * 0.2 || b.up() < 0.9 ? 'weak' : 'passed',
        broke
          ? 'Joints opened while it was driving.'
          : way < 6
            ? 'It hardly moved.'
            : `It drove ${whole(way)} cm in ${one(T)} s and reached ${whole(speed)} cm/s.${side > way * 0.2 ? ' It did not keep straight.' : ''}`,
        { way, speed, side },
        T,
      ),
    );
    if (!t.controls.some(k => k.pos?.includes('turn')) || way < 6) return out;
    o.progress?.(0.6, 'Steering');
    const spin = t.design.base === 'tracks';
    b.set(spin ? { turn: 1 } : { drive: 1, turn: 1 });
    let was = b.yaw(),
      turned = 0;
    // the circle is measured once the bend is steady
    const FROM = 12;
    let place = b.at(),
      path = 0,
      begin = 0;
    for (let i = 0; i < 25; i++) {
      if (i === FROM) begin = turned;
      await b.go(0.1);
      const next = b.at();
      if (i >= FROM) path += Math.hypot(next[0] - place[0], next[2] - place[2]);
      place = next;
      let d = b.yaw() - was;
      if (d > 180) d -= 360;
      if (d < -180) d += 360;
      turned += d;
      was = b.yaw();
    }
    const bend = Math.abs(turned - begin) / DEG,
      radius = !spin && bend > 0.3 ? path / bend : 0;
    const circle = radius ? [`The circle had a radius of about ${whole(radius)} cm at ${whole(path / ((25 - FROM) / 10))} cm/s.`] : [];
    const deg = Math.abs(turned),
      bad = b.c.broken.length - broke;
    out.push(
      trial(
        'steer',
        bad || deg < 5 ? 'failed' : deg < 14 || b.up() < 0.85 ? 'weak' : 'passed',
        bad
          ? 'Joints opened while it was turning.'
          : deg < 5
            ? 'The steering hardly changes its direction.'
            : spin
              ? `It turned on the spot by ${whole(deg)}° in ${one(2.5)} s.`
              : [`With the wheels turned fully it changed its direction by ${whole(deg)}° in ${one(2.5)} s.`, ...circle].join(' '),
        { deg, ...(radius ? { radius } : {}) },
        2.5,
      ),
    );
    return out;
  } finally {
    b.free();
  }
}

/** all settings of the driving rings that make the output turn, for a gearbox with a lever for each ring */
function settings(b: Bed): Gears {
  const rings = b.c.mech.shifts.map(s => s.ring.id);
  if (!rings.length || rings.length > 3) return [];
  const all: Gears = [];
  const each = (i: number, at: [number, number][]) => {
    if (i === rings.length) all.push(at as Gears[number]);
    else for (const to of [-1, 0, 1]) each(i + 1, [...at, [rings[i], to]]);
  };
  each(0, []);
  return all;
}
/** shifts through every speed on a lift and compares the turns of the output with what the teeth say */
export async function gears(t: Subject, o: Watch): Promise<Trial | null> {
  const b = new Bed(t, o, true);
  try {
    if (!b.c.mech.shifts.length) return null;
    const lever = t.controls.find(k => k.gears?.length);
    const list = lever?.gears ?? settings(b);
    const motorId = (
      t.controls.find(k => !k.gears && k.mode !== 'servo' && k.pos?.includes('drive')) ??
      t.controls.find(k => !k.gears && k.mode !== 'servo' && !b.c.mech.shifts.some(s => s.ring.id === k.brick))
    )?.brick;
    const mh = b.c.mech.hinges.find(h => h.motor?.brick === motorId);
    if (motorId === undefined || !mh) return null;
    const told = (n: number) => {
      if (!b.s.setSpeed(b.c, list, n)) return null;
      const train = b.c.trains.find(x => x.t.hinges.includes(mh.id));
      // on a bench a second free motion means neutral: the output is not tied to the motor
      return !train || train.t.locked || (t.output && train.t.dof > 1) ? null : evenRates(train.t, mh.id);
    };
    const rates = list.map((_, n) => told(n));
    // what is watched: the output shaft on a bench, a wheel on a vehicle
    const ends = t.output ?? new Set(t.ps.filter(p => p.def.role.wheel === 'tyre').map(p => p.id));
    const { islands, hinges } = b.c.mech;
    const main = islands.reduce((x, y) => (y.mass > x.mass ? y : x)).id;
    const out =
      hinges.find(h => {
        const [s, l] = [h.a, h.b].sort((x, y) => islands[x].mass - islands[y].mass);
        const own = islands[s].parts;
        // on a bench the gears that run loose on the shaft are not meant, only the shaft itself in the housing
        const right = t.output
          ? own.some(p => ends.has(p.id) && p.def.role.axle) && l === main
          : [s, l].some(i => islands[i].parts.length < 40 && islands[i].parts.some(p => ends.has(p.id)));
        return right && rates.some(r => Math.abs(r?.get(h.id) ?? 0) > 1e-3);
      })?.id ?? -1;
    if (out < 0) return null;
    const steps: { n: number; want: number }[] = [];
    rates.forEach((r, n) => {
      const want = Math.abs(r?.get(out) ?? 0);
      if (want > 1e-3 && !steps.some(x => Math.abs(x.want / want - 1) < 0.02)) steps.push({ n, want });
    });
    steps.sort((a, c) => a.want - c.want);
    const drive = t.controls.find(k => k.brick === motorId)!;
    const seen: { want: number; is: number }[] = [];
    for (const [i, s] of steps.entries()) {
      o.progress?.(i / steps.length, 'Changing gears');
      b.s.setSpeed(b.c, list, s.n);
      b.one(drive, 1);
      await b.go(0.6);
      const w = b.c.hingeRate[mh.id];
      seen.push({ want: s.want, is: Math.abs(w) < 1 ? 0 : Math.abs(b.c.hingeRate[out] / w) });
    }
    const off = seen.filter(x => Math.abs(x.is / x.want - 1) > 0.06);
    return trial(
      'gears',
      off.length ? 'failed' : 'passed',
      off.length
        ? `${off.length} of ${seen.length} speeds did not turn the output as the teeth say.`
        : `All ${seen.length} speeds were engaged one after another. Turns of the output for one of the motor: ${seen.map(x => x.is.toLocaleString('en', { maximumFractionDigits: 2 })).join(', ')}.`,
      Object.fromEntries(seen.map((x, i) => [`speed${i + 1}`, x.is])),
      b.time,
    );
  } finally {
    b.free();
  }
}

/** moves everything that has its own lever, there and back, and measures how far it really went */
export async function arms(t: Subject, o: Watch, names: (id: number) => string): Promise<Trial | null> {
  const shifts = new Set(t.ps.filter(p => p.def.role.ring).map(p => p.id));
  const list = t.controls.filter(
    k =>
      !k.gears &&
      !k.auto &&
      !shifts.has(k.brick) &&
      (t.design.base === 'line' || t.design.base === 'bench' || !/drive|turn/.test(k.pos ?? '')),
  );
  if (!list.length) return null;
  const b = new Bed(t, o);
  try {
    await b.go(0.8);
    const moved: string[] = [],
      still: string[] = [];
    const figures: Record<string, number> = {};
    const start = b.up();
    for (const [i, k] of list.entries()) {
      o.progress?.(i / list.length, `Moving: ${k.name}`);
      let far = 0,
        deg = 0;
      const own = b.c.mech.hinges.find(h => h.motor?.brick === k.brick)?.id;
      const turning = new Set(b.c.trains.find(x => own !== undefined && x.t.hinges.includes(own))?.t.hinges.filter(h => h !== own));
      for (const v of [1, -1]) {
        const a = b.places(),
          was = [...turning].map(h => b.c.hingeAngle[h]);
        b.one(k, v);
        await b.go(1.3);
        b.places().forEach((p, n) => {
          far = Math.max(far, Math.hypot(p.p[0] - a[n].p[0], p.p[1] - a[n].p[1], p.p[2] - a[n].p[2]));
          deg = Math.max(
            deg,
            2 * Math.acos(Math.min(1, Math.abs(p.q.w * a[n].q.w + p.q.x * a[n].q.x + p.q.y * a[n].q.y + p.q.z * a[n].q.z))) * DEG,
          );
        });
        [...turning].forEach((h, n) => (deg = Math.max(deg, Math.abs(b.c.hingeAngle[h] - was[n]) * DEG)));
        b.one(k, 0);
        await b.go(0.1);
      }
      figures[k.name] = far;
      (far > 0.4 || deg > 8 ? moved : still).push(names(k.brick) || k.name);
    }
    const hurt = b.c.broken.length,
      fell = b.up() < start - 0.12;
    return trial(
      t.design.base === 'bench' ? 'run' : 'arms',
      hurt || fell || still.length ? (still.length < list.length && !hurt && !fell ? 'weak' : 'failed') : 'passed',
      hurt
        ? 'Joints opened while the arms were moving.'
        : fell
          ? 'It tipped over while the arms were moving.'
          : still.length
            ? `Did not move: ${still.join(', ')}.`
            : `Every one of these moved there and back: ${moved.join(', ')}.`,
      figures,
      b.time,
    );
  } finally {
    b.free();
  }
}

/** one test of the lab, run to its end */
export async function lab(t: Subject, id: TestId, params: Record<string, number>, o: Watch, note: string): Promise<LabReport | null> {
  const s = new Simulation();
  try {
    const r = new LabRun(s, t.ps, t.cs, t.controls, id, { quality: 0, ...params });
    for (const k of t.controls) if (k.gears?.length) s.setSpeed(r.c, k.gears, 0);
    for (let i = 0; !r.done && i < 90 * HZ; i++) {
      s.step();
      if (i % 24 === 23) {
        o.stop?.();
        o.progress?.(r.progress, note);
        await rest();
      }
    }
    return r.done ? r.report : null;
  } finally {
    s.free();
  }
}
/** the bumps that springs are compared on */
export const bumps = (t: Subject, o: Watch) => lab(t, 'rough', { time: 4 }, o, 'Uneven track');

/** what a run over the bumps says about the design */
export function rough(r: LabReport): Trial {
  const f: Record<string, number> = { ...r.figures, broken: r.broken };
  const hit = (f.deepest ?? 0) > 0.98;
  return trial(
    'rough',
    r.verdict === 'failed' || r.broken ? 'failed' : hit ? 'weak' : 'passed',
    r.broken
      ? 'Joints opened on the bumps.'
      : r.verdict === 'failed'
        ? 'It got stuck on the bumps or rolled over.'
        : `It drove ${whole(f.way)} cm over bumps of 1 cm.${f.deepest === undefined ? '' : ` The shock absorbers were pressed in by up to ${pct(f.deepest)}.`}${hit ? ' They hit their end.' : ''}`,
    f,
    r.simTime,
  );
}
export async function climb(t: Subject, o: Watch, angle = 20): Promise<Trial | null> {
  const r = await lab(t, 'jump', { mode: 1, angle, surface: 1 }, o, 'Climbing a slope');
  if (!r) return null;
  const ok = r.verdict !== 'failed' && !r.broken;
  return trial(
    'climb',
    ok ? 'passed' : r.broken ? 'failed' : 'weak',
    ok ? `It climbs a slope of ${angle}°.` : r.broken ? 'Joints opened on the slope.' : `It does not get up a slope of ${angle}°.`,
    { ...r.figures, angle },
    r.simTime,
  );
}
export async function tilt(t: Subject, o: Watch): Promise<Trial | null> {
  const r = await lab(t, 'tilt', { max: 35 }, o, 'Tilting table');
  if (!r) return null;
  const a = r.figures.angle ?? 0,
    fell = r.figures.slid === 0;
  return trial(
    'tilt',
    r.broken || (fell && a < 18) ? 'failed' : fell && a < 30 ? 'weak' : 'passed',
    fell
      ? `On a tilting table it tips over at ${whole(a)}°.`
      : a >= 35
        ? 'It still stands on a table tilted by 35°.'
        : `On a tilting table it slides at ${whole(a)}° before it tips over.`,
    r.figures,
    r.simTime,
  );
}
export async function span(t: Subject, o: Watch): Promise<Trial | null> {
  const r = await lab(t, 'bridge', { max: 20 }, o, 'Load in the middle of the bridge');
  if (!r) return null;
  const kg = r.maxLoad ?? 0;
  return trial(
    'span',
    kg >= 5 ? 'passed' : kg >= 1.5 ? 'weak' : 'failed',
    r.broken
      ? `Resting on its two ends, it carried ${one(kg)} kg in the middle before a joint opened.`
      : `Resting on its two ends, it carried ${one(kg)} kg in the middle.`,
    { kg },
    r.simTime,
  );
}
export async function quake(t: Subject, o: Watch): Promise<Trial | null> {
  const r = await lab(t, 'quake', { strength: 6, time: 4 }, o, 'Earthquake');
  if (!r) return null;
  const ok = r.verdict === 'held' && !r.broken;
  return trial(
    'quake',
    ok ? 'passed' : r.verdict === 'failed' ? 'failed' : 'weak',
    ok
      ? 'It withstood an earthquake that shook it with a third of gravity.'
      : 'An earthquake that shook it with a third of gravity damaged it.',
    r.figures,
    r.simTime,
  );
}
export const ready = () => initPhysics();
