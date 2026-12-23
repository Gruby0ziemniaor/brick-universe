/** Back-of-the-envelope mechanics from the parts that are really in the model: speed, pull, climbing, lifting off. */
import type { Placed } from '../connect/connect.ts';
import type { Report } from '../analysis/report.ts';
import { hasPower } from '../analysis/report.ts';
import { aabb } from '../math.ts';

export interface Drive {
  motors: number;
  wheelRadius: number;
  ratio: number;
  /** no-load, cm/s */ speed: number;
  /** N at standstill, all driving motors together */ pull: number;
}
export interface Mechanics {
  mass: number;
  motors: number;
  powered: boolean;
  drive: Drive | null;
  /** steepest climb in degrees and what limits it */ slope: { deg: number; by: 'motors' | 'grip' } | null;
  /** N a loss-free rotor could hold up with all motors at their best point, and the weight in N */ lift: {
    best: number;
    weight: number;
    rotor: number;
    propeller: boolean;
  };
  ratios: { motor: number; name: string; ratio: number; rpm: number; torque: number }[];
}
const GRIP = 0.9,
  AIR = 1.2;
export function mechanics(ps: Placed[], r: Report): Mechanics {
  const by = new Map(ps.map(p => [p.id, p]));
  const mass = ps.reduce((s, p) => s + p.def.mass, 0);
  const weight = (mass / 1000) * 9.81;
  const powered = hasPower(ps);
  const counted = new Set<number>();
  const ratios: Mechanics['ratios'] = [];
  let drive: Drive | null = null,
    power = 0;
  const radius = (id: number) => {
    const p = by.get(id)!;
    const b = p.def.bb;
    return (Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 2) * 0.04;
  };
  for (const m of r.motors) {
    const spec = by.get(m.brick)?.def.role.motor;
    if (!spec || m.locked) continue;
    if (!spec.servo) power += ((spec.stall / 100) * spec.rpm * 2 * Math.PI) / 60 / 4;
    for (const o of m.outputs) {
      const wheel = o.parts.filter(i => by.get(i)?.def.role.wheel).sort((a, b) => radius(b) - radius(a))[0];
      const k = Math.abs(o.ratio);
      ratios.push({ motor: m.brick, name: m.name, ratio: o.ratio, rpm: spec.rpm * k, torque: spec.stall / k });
      if (wheel === undefined || spec.servo) continue;
      const R = radius(wheel);
      const speed = ((spec.rpm * k) / 60) * 2 * Math.PI * R,
        pull = spec.stall / k / R;
      if (!drive) drive = { motors: 0, wheelRadius: R, ratio: k, speed, pull: 0 };
      if (drive.speed > speed) Object.assign(drive, { speed, ratio: k, wheelRadius: R });
      if (!counted.has(m.brick)) {
        counted.add(m.brick);
        drive.motors++;
        drive.pull += pull;
      }
    }
  }
  let slope: Mechanics['slope'] = null;
  if (drive && powered) {
    const byMotor = (Math.asin(Math.min(1, (drive.pull * 0.5) / weight)) * 180) / Math.PI,
      byGrip = (Math.atan(GRIP) * 180) / Math.PI;
    slope = byMotor < byGrip ? { deg: byMotor, by: 'motors' } : { deg: byGrip, by: 'grip' };
  }
  const props = ps
    .filter(p => p.def.role.propeller)
    .map(p => {
      const b = aabb(p.m, p.def.bb);
      return (Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 2) * 0.04;
    });
  const rotor = props.length ? Math.max(...props) : 10;
  const A = Math.PI * (rotor / 100) ** 2 * Math.max(1, props.length);
  return {
    mass,
    motors: r.motors.length,
    powered,
    drive,
    slope,
    ratios,
    lift: { best: Math.cbrt(2 * AIR * A * power * power), weight, rotor, propeller: props.length > 0 },
  };
}
const f = (v: number, d = 1) => v.toLocaleString('en', { maximumFractionDigits: d });
export function answer(what: 'speed' | 'pull' | 'slope' | 'fly' | 'gears', m: Mechanics): string {
  if (what !== 'fly' && !m.motors)
    return 'This model has no motor, so nothing in it can drive itself. Add a motor and a battery box or hub.';
  if (what !== 'fly' && !m.powered) return 'There are motors but no battery box or hub, so nothing runs. Add a power source first.';
  const d = m.drive;
  const n = (k: number) => `${k} driving motor${k === 1 ? '' : 's'}`;
  switch (what) {
    case 'speed':
      return d
        ? `About ${f(d.speed, 0)} cm/s (${f(d.speed * 0.036)} km/h) without load. That comes from ${n(d.motors)}, ${f(d.ratio, 2)} wheel turns per motor turn and wheels of ${f(d.wheelRadius * 2)} cm. On the road it is slower because the motors also push against friction.`
        : 'No motor turns a wheel in this model, so it has no driving speed.';
    case 'pull':
      return d
        ? `At standstill the wheels can push with about ${f(d.pull)} N, as long as the tyres grip. The model weighs ${f(m.lift.weight)} N, so ${d.pull > m.lift.weight ? 'grip is the limit, not the motors' : `it could pull roughly ${f((d.pull / 9.81) * 1000, 0)} g straight up, or far more on wheels`}.`
        : 'No motor turns a wheel in this model, so it cannot pull.';
    case 'slope':
      return m.slope
        ? `It should climb about ${f(m.slope.deg, 0)}°. ${m.slope.by === 'grip' ? 'Beyond that the tyres slip.' : 'Beyond that the motors stall; a lower gear ratio would help.'} This keeps half of the stall torque in reserve.`
        : 'No motor turns a wheel in this model, so it cannot climb.';
    case 'gears':
      return m.ratios.length
        ? 'Shafts turned by the motors, without load:\n' +
            m.ratios
              .slice(0, 8)
              .map(
                r =>
                  `- ${r.name}: ${f(Math.abs(r.ratio), 2)} turns per motor turn${r.ratio < 0 ? ', reversed' : ''}, ${f(r.rpm, 0)} rpm, up to ${f(r.torque, 0)} N·cm`,
              )
              .join('\n') +
            (m.ratios.length > 8 ? `\n- and ${m.ratios.length - 8} more` : '')
        : 'The motors do not turn any shaft yet.';
    case 'fly': {
      const { best, weight, propeller, rotor } = m.lift;
      if (best <= 0) return `No. Nothing in the model makes thrust, and it weighs ${f(weight)} N.`;
      return best < weight
        ? `No. Even a loss-free rotor of ${f(rotor * 2, 0)} cm${propeller ? '' : ' (this model has none)'} on these motors would lift ${f(best, 2)} N at best, and the model weighs ${f(weight)} N. The simulator does not add lift that is not there.`
        : `On paper a loss-free rotor of ${f(rotor * 2, 0)} cm could lift ${f(best)} N against ${f(weight)} N of weight. Real blades reach perhaps half of that, and thrust from propellers is not simulated, so treat it as not proven.`;
    }
  }
}
/** what two or more gears in a row do */
export function gearPair(teeth: number[]): string {
  const [a, b] = [teeth[0], teeth[teeth.length - 1]];
  const r = a / b;
  const idle =
    teeth.length > 2
      ? ` The gear${teeth.length > 3 ? 's' : ''} in between only change${teeth.length > 3 ? '' : 's'} the direction, not the ratio.`
      : '';
  const dist = teeth.length === 2 ? ` The shafts must be ${f((a + b) / 16, 2)} studs apart.` : '';
  const rev = teeth.length % 2 === 0;
  return `A ${a}-tooth gear driving a ${b}-tooth gear: the output turns ${f(r, 3)} times per input turn, with ${f(1 / r, 2)} times the torque before friction. ${rev ? 'It turns the opposite way.' : 'It turns the same way.'}${idle}${dist}`;
}
