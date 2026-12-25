/**
 * Technic chassis with working mechanics: independent suspension on double wishbones, differentials,
 * drive shafts with joints, and steering. Everything is a real part in a place where its holes meet,
 * so the simulator moves the same pieces a builder would. Forward is -z and y = 0 is the wheel centre.
 */
import { at, axisAngle, rm, type V3 } from '../math.ts';
import type { KeepOut } from './compose.ts';
import { basis, turn, X, Y, Z, type Kit, type WheelSpec } from './kit.ts';

const neg = (v: V3): V3 => [-v[0] + 0, -v[1] + 0, -v[2] + 0];
const XN = neg(X),
  YN = neg(Y),
  ZN = neg(Z);

/** wheel with holes for the three pins of a spindle, and its balloon tyre */
export const ROCK: WheelSpec = { rim: '56908', tyre: '45982', r: 102, w: 96 };
/** wide road wheel that fits the same spindle */
export const ROAD: WheelSpec = { rim: '15038', tyre: '44771', r: 86, w: 88, inset: 3 };

/** distances of the wishbone axle, in LDU from the middle of the car and the wheel centre */
const PIVOT = 60, // hinge of both arms
  ARM = 100, // hinge to ball
  EYE = 80, // hinge to the lower eye of the shock absorber
  TOP: V3 = [100, -80, 0], // its upper eye
  // inner ball of the tie rod, sideways and lengthwise. It is far enough from the corner of the frame to swing past it, and with the
  // ball of the knuckle it makes a triangle of 80, 60 and 100, which is exactly the length of the rod
  LINK_X = 80,
  LINK_Z = 100,
  LEVER = 40, // ball of the knuckle, lengthwise
  SHOCK = 110;
/** the grey one with the soft spring and the yellow one, twice as hard; both are found in more than fifty sets */
export const SHOCKS = { soft: '76138', hard: '76537' };
/** how far a wheel goes up until the shock absorber is pressed in completely */
const TRAVEL = 30;
/** play between a pin and its hole that the design may use up */
const PLAY = 0.45;

/** how far the arms hang down while the shock absorber is fully extended */
export const DROOP = (() => {
  let a = 0;
  for (; a < 0.2; a += 1e-4) {
    const d = Math.hypot(PIVOT + EYE * Math.cos(a) - TOP[0], 20 + EYE * Math.sin(a) - TOP[1]);
    if (d >= SHOCK - 2 * PLAY) break;
  }
  return a;
})();

/**
 * The double wishbone as a lever: what happens when the wheel goes up from where it hangs. `rise` is the way of the wheel, `squeeze`
 * that of the shock absorber, `lever` how many times smaller the force at the wheel is than the force of one shock absorber,
 * `scrub` how far the wheel moves sideways; all in LDU.
 */
export function wishboneAt(rise: number) {
  const a = Math.asin(Math.sin(DROOP) - rise / ARM);
  const shock = (b: number) => Math.hypot(PIVOT + EYE * Math.cos(b) - TOP[0], 20 + EYE * Math.sin(b) - TOP[1]);
  const slope = Math.abs(shock(a + 1e-4) - shock(a - 1e-4)) / 2e-4;
  return { squeeze: shock(DROOP) - shock(a), lever: slope / (ARM * Math.cos(a)), scrub: ARM * (Math.cos(a) - Math.cos(DROOP)) };
}
/** how far the servos go, as a share of a quarter turn */
export const LOCK = { front: 0.2, rear: 0.12 };
const CRANK = 80; // from its shaft to the beam that it swings to the side
/** the wheel's own turn when the beam has moved sideways by `shift` and the wheel has gone up by `rise`; degrees, outwards positive */
function knuckle(shift: number, rise = 0) {
  const a = Math.asin(Math.sin(DROOP) - rise / ARM);
  const x = PIVOT + ARM * Math.cos(a) - LINK_X - shift,
    y = ARM * Math.sin(a);
  const rod = Math.hypot(PIVOT + ARM * Math.cos(DROOP) - LINK_X, ARM * Math.sin(DROOP), LINK_Z - LEVER);
  const off = (t: number) => Math.hypot(x + LEVER * Math.sin(t), y, LINK_Z - LEVER * Math.cos(t)) - rod;
  // between the two stops the distance grows steadily with the angle
  let lo = -1,
    hi = 1;
  for (let i = 0; i < 40; i++) {
    const t = (lo + hi) / 2;
    if (off(t) < 0) lo = t;
    else hi = t;
  }
  return ((lo + hi) / 2) * (180 / Math.PI);
}
/** the two wheels of an axle at full lock, and the single angle in the middle that would drive the same circle; degrees */
export function steerAngles(share: number) {
  const shift = CRANK * Math.sin((share * Math.PI * 12) / 2 / 20);
  const [outer, inner] = [knuckle(shift), knuckle(-shift)].map(Math.abs).sort((a, b) => a - b);
  const cot = (v: number) => 1 / Math.tan((v * Math.PI) / 180);
  return { inner, outer, middle: (Math.atan(2 / (cot(inner) + cot(outer))) * 180) / Math.PI };
}
/** radius of the circle that the middle between the axles' tracks runs on when no tyre slips, in the unit of the wheelbase */
export const turnRadius = (wheelbase: number, crab: boolean) => {
  const t = (share: number) => Math.tan((steerAngles(share).middle * Math.PI) / 180);
  return wheelbase / (t(LOCK.front) + (crab ? t(LOCK.rear) : 0));
};
/** how far a wheel turns by itself when the shock absorber is pressed in completely, degrees */
export const BUMP_STEER = Math.abs(knuckle(0, TRAVEL));
export interface AxleSpec {
  /** both wheels are driven through a differential */
  drive: boolean;
  /** the tie rods hang on a moving link; otherwise they hold the wheels straight */
  steer: boolean;
  /** shock absorber, see SHOCKS */
  shock?: string;
  shocks?: 1 | 2;
  spec?: WheelSpec;
  rim?: number;
  frame?: number;
  color?: number;
  /** the towers stand two holes lower, for cars whose bonnet has to pass over them */
  low?: boolean;
}

/**
 * One axle on double wishbones around the origin. Its tie rods lie on the -z side; the drive shaft comes
 * in from +z with its pinion ending at z = 30. The four towers carry holes along x at y = -40, -80, -120 and -160.
 */
export function wishboneAxle(k: Kit, o: AxleSpec) {
  const c = o.frame ?? 0,
    col = o.color ?? 4,
    w = o.spec ?? ROCK;
  const tilt = axisAngle(Z, DROOP);
  const ball: V3 = [PIVOT + ARM * Math.cos(DROOP), ARM * Math.sin(DROOP), 0];
  // what the tie rod is too short or too long for beyond the play of its two balls turns the wheels in or out
  const straight = Math.hypot(ball[0] - LINK_X, ball[1], LINK_Z - LEVER);
  const rod = Math.max(100 - 2 * PLAY, Math.min(100 + 2 * PLAY, straight));
  const toe = Math.asin((ball[0] - LINK_X - Math.sqrt(rod ** 2 - (LINK_Z - LEVER) ** 2 - ball[1] ** 2)) / LEVER);

  k.put('64179', c, 0, 0, 0);
  for (const s of [-1, 1])
    k.within(at(0, 0, 0, s > 0 ? undefined : turn(X, XN)), () => {
      for (const z of [-40, 40]) {
        k.put('73507', c, PIVOT, o.low ? -40 : -80, z, basis(XN, Z, Y));
        k.pin([50, 0, z], X);
        for (const y of [-20, 20]) {
          k.axle(2, [PIVOT, y, z * 0.75], Z);
          k.bush([PIVOT, y, Math.sign(z) * 25], Z, true);
        }
      }
      // the shock absorbers push up on a piece between the towers
      k.put('60484', c, ...TOP, basis(YN, Z, XN));
      const front = o.steer ? -s : 0;
      for (const y of [-60, -100]) k.axle(front ? 6 : 5, [PIVOT, y, front * 10], Z);
      const up = basis(Z, Y, XN),
        down = basis(ZN, YN, XN);
      k.put('57515', col, PIVOT, -20, 0, rm(tilt, up));
      k.put('57515', col, PIVOT, 20, 0, rm(tilt, down));
      const eye: V3 = [PIVOT + EYE * Math.cos(DROOP), 20 + EYE * Math.sin(DROOP), 0];
      const d: V3 = [TOP[0] - eye[0], TOP[1] - eye[1], 0];
      const len = Math.hypot(d[0], d[1]);
      const u: V3 = [d[0] / len, d[1] / len, 0];
      for (const z of o.shocks === 1 ? [s * 20] : [-20, 20]) {
        const p = (len - SHOCK) / 2;
        k.put(o.shock ?? SHOCKS.hard, (o.shock ?? SHOCKS.hard) === SHOCKS.hard ? 14 : 71, eye[0] + u[0] * p, eye[1] + u[1] * p, z, [
          u[1],
          u[0],
          0,
          -u[0],
          u[1],
          0,
          0,
          0,
          1,
        ]);
      }
      k.put('32556', 71, ...TOP, turn(X, Z));
      k.put('32556', 71, ...eye, turn(X, Z));
      // upright with its wheel
      const hub = rm(axisAngle(Y, s * toe), up);
      k.put('32495', 71, ...ball, hub);
      k.put('32496', 0, ...ball, rm(hub, axisAngle(Z, Math.PI / 3)));
      const out: V3 = [Math.cos(toe), 0, -Math.sin(s * toe)];
      const hold: V3 = [ball[0] + out[0] * 50, ball[1], out[2] * 50];
      const inset = w.inset ?? 0;
      k.put(w.rim, o.rim ?? 71, hold[0] - out[0] * inset, hold[1], hold[2] - out[2] * inset, hub);
      k.put(w.tyre, 256, ...hold, hub);
      if (o.drive) {
        // half shaft: gear in the differential, joint, axle, and the ball that turns in the wheel hub
        k.put('6589', 19, 17, 0, 0, turn(Z, XN));
        k.axle(3, [40, 0, 0], X);
        const a = Math.atan2(ball[1], ball[0] - 80);
        k.put('61903', 71, 80, 0, 0, rm(axisAngle(Z, a / 2), turn(Z, X)));
        k.put(AX2, 0, ball[0] - 45 * Math.cos(a), ball[1] - 45 * Math.sin(a), 0, axisAngle(Z, a));
        k.put('32494', 71, ...ball, rm(axisAngle(Z, a), up));
      }
    });
  if (o.drive) {
    const cage = basis(ZN, Y, X);
    k.put('62821', 71, 0, 0, 0, cage);
    k.put('6589', 19, 0, -17, 0, turn(Z, Y));
    k.put('32198', 19, 0, 0, 33, turn(Z, ZN));
    k.bush([0, 0, 45], Z, true);
  }
  for (const z of [-20, 20]) for (const y of [-60, -100]) k.beam(7, [0, y, z], X, Z, c);
  // tie rods between the balls of a cross link and the uprights
  k.beam(9, [0, 0, -80], X, Z, o.steer ? 71 : c);
  if (!o.steer) for (const x of [-20, 20]) k.pin([x, 0, -70], Z);
  for (const s of [-1, 1]) {
    k.put('6628', 71, s * LINK_X, 0, -90, turn(X, Z));
    const from: V3 = [s * LINK_X, 0, -LINK_Z];
    const to: V3 = [s * (ball[0] - LEVER * Math.sin(toe)), ball[1], -LEVER * Math.cos(toe)];
    const v: V3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const l = Math.hypot(...v);
    const z: V3 = [v[0] / l, v[1] / l, v[2] / l];
    const h = Math.hypot(z[0], z[2]);
    const x: V3 = [z[2] / h, 0, -z[0] / h];
    const y: V3 = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    const g = (l - 100) / 2;
    k.put('32005', 0, from[0] + z[0] * g, from[1] + z[1] * g, from[2] + z[2] * g, basis(x, y, z));
  }
  if (o.steer) {
    // two equal cranks carry the link; a small gear on the servo turns one of them with five thirds of its strength
    for (const s of [-1, 1]) k.put('60484', c, s * 20, -80, -60, s > 0 ? basis(Y, Z, X) : basis(YN, Z, XN));
    k.beam(7, [0, -80, -80], X, Z, c);
    for (const x of [-60, -20, 20, 60]) k.pin([x, -80, -70], Z);
    k.axle(10, [0, -80, -30], Z);
    k.gear(12, [0, -80, -110], Z, 0);
    k.gear(20, [40, -80, -110], Z, 0);
    for (const s of [-1, 1]) {
      k.axle(s > 0 ? 4 : 3, [s * 40, -80, s > 0 ? -90 : -80], Z);
      k.put('11478', 4, s * 40, -40, -95, basis(XN, Z, Y));
      k.put('3749', 19, s * 40, 0, -90, turn(X, ZN));
    }
  }
  return { half: ball[0] + 50 + w.w / 2, wheel: ball[0] + 50, y: ball[1] };
}
const AX2 = '32062';

export interface SolidSpec {
  /** the wheels are driven through a differential */ drive?: boolean;
  spec?: WheelSpec;
  rim?: number;
  frame?: number;
  color?: number;
  /** the innermost cross shaft goes through beams beside the rails as well */ wide?: boolean;
}
/** how far a wheel of the swinging axle may go up or down; the bodywork leaves this much room */
const SWING = 44;
/**
 * A driven axle in one stiff piece, that swings around its middle like the axle of a tractor or a truck: when one wheel goes
 * up, the other goes down, and both stay on the ground. Three frames in a row carry the shafts, two long beams hold them
 * together. A pin and the drive shaft itself, both on one line, are the hinge. Needs rails along z at x = ±40, y = -80 that
 * reach from z = -120 to z = 120. The shaft comes in from +z as with the wishbone axle.
 */
export function solidAxle(k: Kit, o: SolidSpec = {}) {
  const c = o.frame ?? 0,
    col = o.color ?? 4,
    w = o.spec ?? ROCK,
    drive = o.drive !== false;
  for (const x of [-100, 0, 100]) k.put('64179', x ? col : c, x, 0, 0);
  for (const s of [-1, 1]) {
    for (const z of [-40, 40]) k.pin([s * 50, 0, z], X);
    k.beam(15, [0, 0, s * 80], X, Z, c);
    for (const x of [-120, -80, -20, 20, 80, 120]) k.pin([x, 0, s * 70], Z);
    // the hanger: an upright held at two places, so that it cannot lean forwards
    k.beam(5, [0, -40, s * 100], Y, Z, c);
    for (const z of [80, 120]) {
      k.axle(o.wide && s > 0 && z > 100 ? 7 : 5, [0, -80, s * z], X);
      k.put('42003', c, 0, -60, s * z);
      for (const x of [-20, 20]) k.bush([x, -80, s * z], X);
    }
    for (const y of [-60, -40]) k.pin([0, y, s * 100], Z, true);
    const hub = basis(Z, Y, XN);
    k.within(at(0, 0, 0, s > 0 ? undefined : turn(X, XN)), () => {
      if (drive) k.put('6589', 19, 17, 0, 0, turn(Z, XN));
      k.axle(12, [130, 0, 0], X);
      k.bush([155, 0, 0], X, true);
      k.put(w.rim, o.rim ?? 71, 210, 0, 0, hub);
      k.put(w.tyre, 256, 210, 0, 0, hub);
      k.bush([240, 0, 0], X);
    });
  }
  k.put('3673', 71, 0, 0, -90, turn(X, Z));
  if (drive) {
    k.put('62821', 71, 0, 0, 0, basis(ZN, Y, X));
    k.put('6589', 19, 0, -17, 0, turn(Z, Y));
    k.put('32198', 19, 0, 0, 33, turn(Z, ZN));
    k.bush([0, 0, 45], Z, true);
  } else k.put('3673', 71, 0, 0, 90, turn(X, Z));
  return { half: 210 + w.w / 2, wheel: 210, y: 0 };
}

export interface TrailSpec {
  frame?: number;
  color?: number;
  rim?: number;
  spec?: WheelSpec;
  shock?: string;
  /** which axles the motor turns */
  drive?: 'front' | 'rear' | 'all';
  /** the rear axle in one stiff piece that swings around its middle, for trucks and tractors */
  solid?: boolean;
}
/** Car chassis with one motor, a drive shaft and a servo. In front wishbones, behind them the same or a swinging solid axle. */
export function trailChassis(k: Kit, o: TrailSpec = {}) {
  const c = o.frame ?? 0,
    zf = -260,
    zr = o.solid ? 260 : 200;
  const drive = o.drive ?? 'all';
  const axle = { frame: c, color: o.color, rim: o.rim, spec: o.spec, shock: o.shock };
  let g = { half: 0, wheel: 0, y: 0 };
  k.group('Front axle', () =>
    k.within(at(0, 0, zf), () => {
      g = wishboneAxle(k, { ...axle, steer: true, drive: drive !== 'rear' });
    }),
  );
  k.group('Rear axle', () =>
    k.within(at(0, 0, zr, turn(X, XN)), () => {
      if (o.solid) solidAxle(k, { ...axle, drive: drive !== 'front', wide: true });
      else wishboneAxle(k, { ...axle, steer: false, drive: drive !== 'front' });
    }),
  );
  k.group('Drive chassis', () => {
    for (const s of [-1, 1]) {
      k.beam(15, [s * 40, -80, -160], Z, X, c);
      k.beam(15, [s * 40, -80, o.solid ? 240 : 140], Z, X, c);
      for (const z of o.solid ? [-300, -220] : [-300, -220, 160, 240]) k.pin([s * 50, -80, z], X);
      k.tbrick(16, [s * 60, -90, o.solid ? 0 : -20], 'z', c);
      for (const z of o.solid ? [-140, -100, -60, 120] : [-160, -100, -60, 0, 40, 80]) k.pin([s * 50, -80, z], X);
      if (o.solid)
        for (const t of [-1, 1]) {
          // uprights for the bodywork, each held by the rail at two places
          k.put('32526', c, s * 60, -160, zr + t * 40, basis(t > 0 ? Z : ZN, t > 0 ? X : XN, Y));
          for (const z of [40, 60]) k.pin([s * 50, -80, zr + t * z], X);
        }
      // arms with studs on both ends of the car carry the bodywork
      for (const [z, t] of [
        [zf - 40, zf],
        [zr + 40, zr],
      ]) {
        k.tbrick(10, [s * 80, -170, z], 'z', c);
        for (const q of [-40, 40]) k.pin([s * 70, -160, t + q], X);
      }
    }
    // two plates across, and two along above the motor to stand the battery on
    for (const z of [-50, 130]) k.put('60479', c, z < 0 ? 10 : -10, -98, z);
    for (const x of [-20, 40]) k.put('4477', c, x, -106, 40, turn(X, Z));
    k.put('84599', 72, 10, -202, 40, turn(X, Z));
  });
  k.group('Steering', () => {
    k.motor('servo', [0, -80, zf + 50], Z, 0, { name: 'Steering', mode: 'servo', speed: LOCK.front, pos: 'turn', invert: true });
    for (const s of [-1, 1]) for (const z of [60, 140, 180]) k.pin([s * 30, -80, zf + z], X);
  });
  k.group('Drive train', () => {
    k.motor('L', [0, -60, 110], ZN, 0, { name: 'Drive', mode: 'speed', speed: 1, pos: 'drive', invert: true });
    for (const s of [-1, 1]) for (const z of [-20, 100]) k.pin([s * 30, -80, z], X);
    k.axle(2, [0, -60, 110], Z);
    k.gear(12, [0, -60, 120], Z, 0);
    k.put('32498', 0, 0, 0, 120, turn(Z, Z));
    k.bush([0, 0, 105], Z, true);
    // to the axle behind, or only as far as the gear that turns it
    const long = o.solid && drive !== 'front';
    if (o.solid && !long) k.axle(10, [0, 0, 30], Z);
    else k.axle(12, [0, 0, long ? 110 : 50], Z);
    if (!o.solid || drive !== 'rear') {
      k.axle(8, [0, 0, -150], Z);
      k.put('59443', 4, 0, 0, -70);
    }
    if (long && drive !== 'rear') {
      k.axle(3, [0, 0, -40], Z);
      k.put('59443', 4, 0, 0, -10);
    }
  });
  const w = o.spec ?? ROCK;
  const room: KeepOut[] = [];
  if (o.solid) {
    // the axle with its beams, tilted either way; the wheels as high as they swing and as low
    room.push({ min: [-152, -44, zr - 92], max: [152, 60, zr + 92] }, { min: [-60, -92, zr - 132], max: [60, 60, zr + 132] });
    for (const s of [-1, 1]) {
      const inner = 152,
        outer = g.half + 10;
      for (const y of [0, -SWING]) room.push({ p: [(s * (inner + outer)) / 2, y, zr], axis: X, r: w.r + 8, len: outer - inner - 16 });
      room.push({ min: [s > 0 ? inner : -outer, 0, zr - w.r - 6], max: [s > 0 ? outer : -inner, w.r + 40, zr + w.r + 6] });
    }
  }
  for (const [z, steer] of o.solid
    ? ([[zf, true]] as const)
    : ([
        [zf, true],
        [zr, false],
      ] as const)) {
    // arms, shock absorbers and half shafts, then the tie rods with their link and cranks
    room.push({ min: [-172, -104, z - 62], max: [172, 60, z + 62] });
    room.push(steer ? { min: [-172, -104, z - 126], max: [172, 24, z - 50] } : { min: [-172, -30, z + 50], max: [172, 30, z + 94] });
    for (const s of [-1, 1]) {
      // the wheel at rest, pressed up as far as it goes, and turned to its lock
      const inner = steer ? 96 : 152,
        outer = g.half + 10;
      for (const y of [g.y, g.y - TRAVEL])
        room.push({ p: [(s * (inner + outer)) / 2, y, z], axis: X, r: w.r + (steer ? 16 : 8), len: outer - inner - 16 });
      room.push({ min: [s > 0 ? inner : -outer, 0, z - w.r - 6], max: [s > 0 ? outer : -inner, w.r + 40, z + w.r + 6] });
    }
  }
  return {
    room,
    ground: w.r + g.y,
    deck: -98,
    half: g.half,
    wheels: [-1, 1].flatMap(s => [
      { x: s * g.wheel, y: g.y, z: zf, r: w.r, w: w.w, steer: true },
      { x: s * g.wheel, y: o.solid ? 0 : g.y, z: zr, r: w.r, w: w.w, steer: false },
    ]),
  };
}
