/**
 * Technic kit: small, individually checked mechanical modules that generators combine.
 * Everything is placed in LDU with Y down, using part positions taken from the parts database.
 */
import type { Brick, ControlBinding, Group } from '../model/model.ts';
import { at, axisAngle, mul, rm, type Mat, type V3 } from '../math.ts';

export type Item = Omit<Brick, 'id'>;
export interface KitControl extends Omit<ControlBinding, 'brick'> {
  index: number;
}

/** rotation taking the local axis `from` onto the world axis `to` (axis-aligned) */
export function turn(from: V3, to: V3): number[] {
  const d = from[0] * to[0] + from[1] * to[1] + from[2] * to[2];
  if (d > 0.99) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  if (d < -0.99) {
    const p: V3 = Math.abs(from[0]) < 0.5 ? [1, 0, 0] : [0, 1, 0];
    return axisAngle(p, Math.PI).map(v => Math.round(v) + 0);
  }
  return axisAngle(
    [from[1] * to[2] - from[2] * to[1], from[2] * to[0] - from[0] * to[2], from[0] * to[1] - from[1] * to[0]],
    Math.PI / 2,
  ).map(v => Math.round(v) + 0);
}
export const X: V3 = [1, 0, 0],
  Y: V3 = [0, 1, 0],
  Z: V3 = [0, 0, 1];
export const AX: Record<number, string> = {
  2: '32062',
  3: '4519',
  4: '3705',
  5: '32073',
  6: '3706',
  7: '44294',
  8: '3707',
  9: '60485',
  10: '3737',
  12: '3708',
  16: '50451',
  32: '50450',
};
const BEAM: Record<number, string> = { 2: '43857', 3: '32523', 5: '32316', 7: '32524', 9: '40490', 11: '32525', 13: '41239', 15: '32278' };
const TBRICK: Record<number, string> = { 2: '3700', 4: '3701', 6: '3894', 8: '3702', 10: '2730', 12: '3895', 14: '32018', 16: '3703' };
const GEAR: Record<number, string> = { 8: '3647', 12: '32270', 16: '4019', 20: '32269', 24: '3648b', 40: '3649' };
const PLATE2: Record<number, string> = { 2: '3022', 3: '3021', 4: '3020', 6: '3795', 8: '3034', 10: '3832', 12: '2445', 16: '4282' };
const HOLED: Record<number, string> = { 4: '3709b', 6: '32001', 8: '3738' };
export interface WheelSpec {
  rim: string;
  tyre: string;
  r: number;
  w: number;
  /** how much further in than the tyre the origin of the rim lies */ inset?: number;
}
export const WHEELS: Record<string, WheelSpec> = {
  small: { rim: '56145', tyre: '44309', r: 54, w: 54 },
  street: { rim: '41896', tyre: '41897', r: 70, w: 70 },
  offroad: { rim: '56145', tyre: '55976', r: 71, w: 64 },
};
export const KIT_PARTS = [
  ...Object.values(PLATE2),
  ...Object.values(HOLED),
  ...Object.values(WHEELS).flatMap(w => [w.rim, w.tyre]),
  ...Object.values(AX),
  ...Object.values(BEAM),
  ...Object.values(TBRICK),
  ...Object.values(GEAR),
  '3709b',
  '3738',
  '2780',
  '6558',
  '4716',
  '32270',
  '3713',
  '32123b',
  '6536',
  '32526',
  '32140',
  '3673',
  '32002',
  '60483',
  '99499',
  '58120',
  '99498',
  '58121',
  '18938',
  '18939',
  '84599',
  '3701',
  '24120',
  '3023',
  '60479',
  '32530',
  '18677',
  '3033',
  '4477',
  '3008',
  '3460',
  '6112',
  '3005',
  '3004',
  '3010',
  '3001',
];

export class Kit {
  items: Item[] = [];
  controls: KitControl[] = [];
  groups: Group[] = [];
  private frame: Mat[] = [at(0, 0, 0)];
  private grp: number | undefined;
  private unit = '';
  get F() {
    return this.frame[this.frame.length - 1];
  }
  /** run f with a local coordinate frame */
  within(m: Mat, f: () => void) {
    this.frame.push(mul(this.F, m));
    f();
    this.frame.pop();
    return this;
  }
  /** whatever f draws belongs to one of several equal units: its groups and controls carry the number of the unit */
  station(name: string, f: () => void) {
    const was = this.unit,
      n = this.controls.length;
    this.unit = name;
    f();
    this.unit = was;
    if (name) for (const c of this.controls.slice(n)) c.name = `${c.name} ${name.replace(/^\D+/, '')}`;
    return this;
  }
  group(title: string, f: () => void) {
    const name = this.unit ? `${this.unit}: ${title}` : title;
    const old = this.groups.find(g => g.name === name);
    const id = old?.id ?? this.groups.length + 1;
    if (!old) this.groups.push({ id, name });
    const p = this.grp;
    this.grp = id;
    f();
    this.grp = p;
    return this;
  }
  put(part: string, color: number, x: number, y: number, z: number, r: number[] = [1, 0, 0, 0, 1, 0, 0, 0, 1]) {
    this.items.push({ part, color, m: mul(this.F, at(x, y, z, r)), ...(this.grp ? { g: this.grp } : {}) });
    return this.items.length - 1;
  }
  /** axle centred at p along dir (axle length runs along local x) */
  axle(len: number, p: V3, dir: V3, c = len % 2 ? 7 : 0) {
    return this.put(AX[len], c, ...p, turn(X, dir));
  }
  /** beam centred at p; holes run along `along`, hole axis is `hole` */
  beam(len: number, p: V3, along: V3, hole: V3, c = 71) {
    return this.put(BEAM[len], c, ...p, basis(cross3(hole, along), hole, along));
  }
  /** technic brick, top at p.y, long axis x or z */
  tbrick(len: number, p: V3, along: 'x' | 'z', c = 0) {
    return this.put(TBRICK[len], c, ...p, along === 'x' ? undefined : turn(X, Z));
  }
  pin(p: V3, dir: V3, long = false) {
    return this.put(long ? '6558' : '2780', long ? 1 : 0, ...p, turn(X, dir));
  }
  gear(t: number, p: V3, dir: V3, c = 71) {
    return this.put(GEAR[t], c, ...p, turn(Z, dir));
  }
  bush(p: V3, dir: V3, half = false) {
    return this.put(half ? '32123b' : '3713', 71, ...p, turn(Z, dir));
  }
  worm(p: V3, dir: V3) {
    return this.put('4716', 71, ...p, turn(Z, dir));
  }
  /** motor whose output face is at p, body extending along dir */
  motor(kind: 'L' | 'M' | 'XL' | 'servo', p: V3, dir: V3, spin = 0, ctl?: Omit<KitControl, 'index'>) {
    const r = rm(
      turn(Z, dir),
      axisAngle(Z, (spin * Math.PI) / 2).map(v => Math.round(v) + 0),
    );
    const i = this.put({ L: '99499', M: '58120', XL: '58121', servo: '99498' }[kind], 71, ...p, r);
    if (ctl) this.controls.push({ ...ctl, index: i });
    return i;
  }
  wheel(p: V3, dir: V3, rim = 71, spec: WheelSpec = WHEELS.small) {
    this.put(spec.rim, rim, ...p, turn(Z, dir));
    this.put(spec.tyre, 256, ...p, turn(Z, dir));
  }
  /** plate two studs deep, long side along x or z, top at p.y */
  plate(len: number, p: V3, along: 'x' | 'z' = 'x', c = 0) {
    return this.put(PLATE2[len], c, ...p, along === 'x' ? undefined : turn(X, Z));
  }
  /** plate with pin holes between its studs */
  holed(len: number, p: V3, c = 0) {
    return this.put(HOLED[len], c, ...p);
  }
}
const cross3 = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** rotation whose columns are the images of local x, y, z */
export const basis = (x: V3, y: V3, z: V3): number[] => {
  if (dotc(x, y, z) < 0) throw new Error('mirrored basis');
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]].map(v => v + 0);
};
const dotc = (x: V3, y: V3, z: V3) => {
  const c = cross3(x, y);
  return c[0] * z[0] + c[1] * z[1] + c[2] * z[2];
};

/** cross member: two staggered layers of plates over both rails */
const cm = (k: Kit, z: number, c: number) => {
  k.plate(8, [-30, -8, z], 'x', c);
  k.plate(3, [80, -8, z], 'x', c);
  k.plate(3, [-80, -16, z], 'x', c);
  k.plate(8, [30, -16, z], 'x', c);
};

/**
 * Skid-steer chassis: rails at x = ±100 with their tops at y = 0, one L motor per side and a train of
 * 24-tooth gears that turns every wheel on that side. Forward is -z. Studs lie on multiples of 20 in x.
 */
export function skidChassis(
  k: Kit,
  o: {
    frame?: number;
    rim?: number;
    wheels?: 2 | 3;
    spec?: WheelSpec;
    heavy?: boolean;
    /** drives at half speed, but steers with the whole motor */ slow?: boolean;
  } = {},
) {
  const c = o.frame ?? 0;
  const w = o.spec ?? WHEELS.small;
  const wx = 137 + w.w / 2;
  k.group('Drive chassis', () => {
    for (const s of [-1, 1]) {
      const out: V3 = [s, 0, 0];
      k.tbrick(16, [s * 100, 0, 0], 'z', c);
      const zs = o.wheels === 2 ? [-120, 120] : [-120, 0, 120];
      for (const z of zs) {
        k.axle(6, [s * 130, 10, z], X);
        k.wheel([s * wx, 10, z], X, o.rim, w);
        k.bush([s * 80, 10, z], X);
      }
      if (o.wheels === 2) {
        k.axle(3, [s * 100, 10, 0], X);
        k.bush([s * 80, 10, 0], X);
      }
      const mz = s < 0 ? -60 : 60;
      k.motor('L', [s * 90, 10, mz], [-s, 0, 0], 0, {
        name: s > 0 ? 'Left drive' : 'Right drive',
        mode: 'speed',
        speed: 1,
        pos: o.slow ? (s > 0 ? '0.5*drive+0.75*turn' : '0.5*drive-0.75*turn') : s > 0 ? 'drive+turn' : 'drive-turn',
        invert: s < 0,
      });
      k.pin([s * 90, 10, mz - 20], X);
      k.pin([s * 90, 10, mz + 20], X);
      k.axle(3, [s * 100, 10, mz], X);
      k.axle(3, [s * 100, 10, -mz], X);
      k.bush([s * 80, 10, -mz], X);
      for (const z of [-120, -60, 0, 60, 120]) k.gear(24, [s * 120, 10, z], out);
    }
    for (const z of [-140, 0, 140]) cm(k, z, c);
    // extra height at both ends lets a wide turntable base pass over the motors
    if (o.heavy) for (const z of [-140, 140]) k.within(at(0, -16, 0), () => cm(k, z, c));
  });
  return {
    ground: 10 + w.r,
    deck: o.heavy ? -32 : -16,
    half: wx + w.w / 2,
    wheels: [-120, 0, 120].filter(z => z || o.wheels !== 2).flatMap(z => [-1, 1].map(s => ({ x: s * wx, y: 10, z, r: w.r, w: w.w }))),
  };
}

/**
 * Car chassis: two L motors drive the rear wheels independently (which does the job of a differential)
 * and a servo turns both front wheels through a bevel pair and a tie rod.
 */
export function carChassis(k: Kit, o: { frame?: number; rim?: number; spec?: WheelSpec; fast?: boolean; speed?: number } = {}) {
  const c = o.frame ?? 0;
  const w = o.spec ?? WHEELS.street;
  const zc = -260,
    zr = 200;
  const wx = 145 + w.w / 2;
  k.group('Drive chassis', () => {
    for (const s of [-1, 1]) {
      k.tbrick(16, [s * 100, 0, -160], 'z', c);
      k.tbrick(16, [s * 100, 0, 160], 'z', c);
      for (const y of [24, 32]) k.put('60479', c, s * 100, y, y === 24 ? 0 : 20, turn(X, Z));
    }
    for (const z of [0, 60, 200]) cm(k, z, c);
    // rear axles: 40 to 24 teeth for speed, or 24 to 24 for torque
    for (const s of [-1, 1]) {
      const d = o.fast === false ? 60 : 80;
      const mz = zr + (s < 0 ? -d : d);
      k.axle(7, [s * 130, 10, zr], X);
      k.bush([s * 80, 10, zr], X);
      k.wheel([s * wx, 10, zr], X, o.rim, w);
      k.gear(24, [s * 120, 10, zr], X);
      k.motor('L', [s * 90, 10, mz], [-s, 0, 0], 0, {
        name: s > 0 ? 'Left rear drive' : 'Right rear drive',
        mode: 'speed',
        speed: o.speed ?? 1,
        pos: 'drive',
        invert: s < 0,
      });
      k.pin([s * 90, 10, mz - 20], X);
      k.pin([s * 90, 10, mz + 20], X);
      k.axle(3, [s * 100, 10, mz], X);
      k.gear(d === 80 ? 40 : 24, [s * 120, 10, mz], X);
    }
  });
  k.group('Steering', () => {
    // carrier: two staggered layers of plates with holes, kingpins at x = ±130
    k.holed(6, [-90, -8, zc], c);
    k.put('3023', c, -20, -8, zc, turn(X, Z));
    k.holed(8, [70, -8, zc], c);
    k.holed(8, [-70, -16, zc], c);
    k.put('3023', c, 20, -16, zc, turn(X, Z));
    k.holed(6, [90, -16, zc], c);
    // a third cross member and a plate along each rail share the pull of the front wheels between six rows of studs
    cm(k, zc - 40, c);
    for (const s of [-1, 1]) k.put('3460', c, s * 100, -24, zc + 20, turn(X, Z));
    const V: V3 = [0, 1, 0];
    for (const x of [-130, 50, 130]) {
      if (x === 50) k.axle(3, [x, -15, zc], V);
      else k.axle(5, [x, -5, zc], V);
      k.bush([x, -21, zc], V, true);
      k.put('60483', 71, x, -36, zc);
      k.put('3673', 71, x, -46, zc + 20, turn(X, V));
    }
    k.beam(15, [10, -56, zc + 20], X, V, 0);
    for (const s of [-1, 1]) {
      // the kingpin is held again below the knuckle, by a plate that bears on the underside of the rail
      k.put('3710', c, s * 100, 24, zc, turn(X, Z));
      k.put('3709b', c, s * 110, 32, zc);
      // knuckle: axle hole on the kingpin, pin hole carries the wheel axle
      k.put('6536', 72, s * 130, 10, zc, basis([0, 1, 0], [0, 0, 1], [1, 0, 0]));
      k.axle(5, [s * 160, 10, zc + 20], X);
      k.bush([s * 115, 10, zc + 20], X, true);
      k.wheel([s * wx, 10, zc + 20], X, o.rim, w);
    }
    // servo below the deck, hung from plates with holes, turning the crank through 12-tooth bevels
    k.gear(12, [50, 10, zc], V);
    k.gear(12, [50, 30, zc + 20], Z);
    const zs = zc + 30;
    k.put('99498', 71, 50, 30, zs, basis([0, -1, 0], [1, 0, 0], Z));
    k.controls.push({ name: 'Steering', mode: 'servo', speed: 0.36, pos: 'turn', index: k.items.length - 1 });
    k.axle(2, [50, 30, zc + 30], Z);
    for (const z of [zs + 10, zs + 130]) {
      k.holed(6, [-90, -8, z], c);
      k.put('3023', c, -20, -8, z, turn(X, Z));
      k.holed(8, [70, -8, z], c);
      k.holed(8, [-70, -16, z], c);
      k.put('3023', c, 20, -16, z, turn(X, Z));
      k.holed(6, [90, -16, z], c);
    }
    k.pin([50, 0, zs + 10], V);
    k.pin([10, 0, zs + 10], V);
    k.pin([50, 0, zs + 130], V);
  });
  const gap = o.fast === false ? 60 : 80;
  return {
    /** room for a 40-tooth gear at both ends of the rear gear pairs, so that the gearing can be changed later */
    gears: [-1, 1].flatMap(s => [zr, zr + s * gap].map(z => ({ p: [s * 120, 10, z] as V3, axis: X, r: 53, len: 8 }))),
    ground: 10 + w.r,
    deck: -16,
    half: wx + w.w / 2,
    wheels: [-1, 1].flatMap(s => [
      { x: s * wx, y: 10, z: zc + 20, r: w.r, w: w.w, steer: true },
      { x: s * wx, y: 10, z: zr, r: w.r, w: w.w, steer: false },
    ]),
  };
}

/**
 * Slewing platform on a 60-tooth turntable. The geared half is fixed to the chassis deck at y = deck and
 * the motor rides on the platform, so its pinion walks around the ring. Platform studs sit at z0 + 10 +
 * odd tens. Returns the platform deck height and the z offset of its grid.
 */
export function slewPlatform(k: Kit, deck: number, z0: number, c = 0) {
  const yT = deck - 34;
  const V: V3 = [0, 1, 0];
  const top = yT - 46;
  const flip = [1, 0, 0, 0, -1, 0, 0, 0, -1];
  k.group('Turntable base', () => {
    // beams carry the ring out to four studded bricks clear of the teeth
    k.put('18938', 72, 0, yT, z0, flip);
    for (const s of [-1, 1]) {
      k.beam(11, [s * 60, yT + 20, z0], Z, X, c);
      for (const z of [-20, 20]) k.pin([s * 50, yT + 20, z0 + z], X);
      for (const e of [-1, 1]) {
        k.tbrick(4, [s * 80, yT + 10, z0 + e * 120], 'z', c);
        k.pin([s * 70, yT + 20, z0 + e * 100], X);
      }
    }
  });
  k.group('Slewing platform', () => {
    k.put('18939', 71, 0, yT, z0, flip);
    k.within(at(0, 0, z0 + 10), () => {
      for (const s of [-1, 1])
        for (const [z, o] of [
          [-40, 1],
          [20, -1],
        ]) {
          k.put('18677', c, s * 60, yT - 30, z, o > 0 ? [0, 0, -1, 0, 1, 0, 1, 0, 0] : [0, 0, 1, 0, 1, 0, -1, 0, 0]);
          k.pin([s * 50, yT - 20, z + o * 10], X);
        }
      k.put('3033', c, -10, top + 8, -40, turn(X, Z));
      k.put('4477', c, 60, top + 8, -40, turn(X, Z));
      k.put('3033', c, 10, top, -40, turn(X, Z));
      k.put('4477', c, -60, top, -40, turn(X, Z));
      // motor mount: holes at x = 10 ± 20 around the pinion shaft
      k.holed(6, [10, top + 8, 80], c);
      k.put('3023', c, -60, top + 8, 80, turn(X, Z));
      k.holed(6, [-10, top, 80], c);
      k.put('3023', c, 60, top, 80, turn(X, Z));
      k.plate(4, [-30, top + 8, 120], 'x', c);
      k.plate(3, [40, top + 8, 120], 'x', c);
      k.plate(3, [-40, top, 120], 'x', c);
      k.plate(4, [30, top, 120], 'x', c);
      for (const s of [-1, 1]) k.tbrick(16, [s * 60, top - 24, -20], 'z', c);
      k.motor('M', [10, top - 4, 80], [0, -1, 0], 0, { name: 'Slew', mode: 'speed', speed: 0.35, pos: 'slew' });
      k.pin([30, top - 4, 80], V);
      k.pin([-10, top - 4, 80], V);
      k.axle(4, [10, top + 18, 80], V);
      k.gear(12, [10, yT - 2, 80], V);
    });
  });
  return { top, z: z0 + 10 };
}

/**
 * Boom raised by an L motor through a worm and a 40-tooth gear (40:1, self-locking), built on the
 * platform rails. D is the deck height, zp the pivot position; forward is -z. Returns the pivot.
 */
export function boomBase(k: Kit, D: number, zp: number, c = 0, bricks = 5) {
  const yp = D - bricks * 24 + 10;
  const ym = yp + 60;
  k.group('Slewing platform', () => {
    for (const s of [-1, 1]) {
      for (let i = 1; i < bricks; i++) {
        const len = i === bricks - 1 ? 4 : i % 2 ? 8 : 4;
        k.tbrick(len as 4 | 8, [s * 60, D - 24 * (i + 1), zp + (len === 8 ? 60 : 20)], 'z', c);
      }
      // motor cradle: hole row 20 below the motor axis
      const y0 = ym + 20 - 10;
      let y = y0 + 24;
      k.tbrick(8, [s * 40, y0, zp + 140], 'z', c);
      while (y < D - 0.5) {
        if (D - y >= 24) {
          k.put('3008', c, s * 40, y, zp + 140, turn(X, Z));
          y += 24;
        } else {
          k.put('3460', c, s * 40, y, zp + 140, turn(X, Z));
          y += 8;
        }
      }
      for (const z of [80, 200]) k.pin([s * 30, ym + 20, zp + z], X);
    }
    k.motor('L', [0, ym, zp + 70], Z, 0, { name: 'Boom', mode: 'speed', speed: 0.5, pos: 'boom' });
    k.axle(5, [0, ym, zp + 40], Z);
    k.worm([0, ym, zp + 10], Z);
    k.bush([0, ym, zp + 40], Z);
    k.bush([0, ym, zp + 60], Z);
  });
  return { yp, zp };
}

/** The boom itself, in a frame whose origin is the pivot and which extends along -z. */
export function boom(k: Kit, o: { color: number; stick?: boolean }) {
  k.group('Boom', () => {
    k.axle(7, [0, 0, 0], X);
    k.gear(40, [0, 0, 0], X);
    k.axle(5, [0, 0, -20], X);
    for (const s of [-1, 1]) {
      k.bush([s * 20, 0, 0], X);
      k.beam(15, [s * 40, 0, -140], Z, X, o.color);
    }
    if (o.stick) {
      for (const s of [-1, 1]) {
        for (const z of [-220, -100]) k.pin([s * 30, 0, z], X);
        // drop links carry the stick pivot 40 below the boom line
        k.put('32140', o.color, s * 60, 60, -280, basis([0, 0, 1], [-1, 0, 0], [0, -1, 0]));
        for (const z of [-280, -260]) k.pin([s * 50, 0, z], X);
      }
      k.motor('L', [0, -20, -230], Z, 0, { name: 'Stick', mode: 'speed', speed: 0.5, pos: 'stick' });
      k.axle(4, [0, -20, -250], Z);
      k.worm([0, -20, -270], Z);
      k.bush([0, -20, -240], Z);
    }
  });
}
/** Second arm link on a worm-driven 40-tooth gear; origin at its pivot. */
export function stick(k: Kit, o: { color: number; bucket?: number }) {
  k.group('Stick', () => {
    k.axle(7, [0, 0, 0], X);
    k.gear(40, [0, 0, 0], X);
    k.axle(3, [0, 0, -20], X);
    for (const s of [-1, 1]) {
      k.beam(11, [s * 20, 0, -100], Z, X, o.color);
      k.bush([s * 40, 0, 0], X);
    }
    if (o.bucket !== undefined) {
      k.put('24120', o.bucket, 0, 0, -200, basis([1, 0, 0], [0, 0, 1], [0, -1, 0]));
      for (const z of [-200, -180]) k.pin([0, 0, z], X, true);
    }
  });
}
