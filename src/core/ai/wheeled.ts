/**
 * LEGO Technic vehicles on wheels, built without studs: a car chassis with independent suspension, differentials and steering, and
 * bodywork made of beams, frames, panels and mudguards that carry each other. Figures are in modules; forward is -z, y = 0 is the
 * height of the axles.
 */
import type { V3 } from '../math.ts';
import { at } from '../math.ts';
import { turn, X } from './kit.ts';
import { LOCK, ROAD, ROCK, solidAxle, wishboneAxle } from './technic.ts';
import { MOD as M, Tech } from './studless.ts';
import { crossAxle, pivotRam, type Paint } from './machines.ts';

const XN: V3 = [-1, 0, 0],
  ZN: V3 = [0, 0, -1],
  Z: V3 = [0, 0, 1];

/** pairs of gears whose shafts lie three modules apart: from the motor to the shaft that runs along the car */
export const PAIRS = {
  slow: [12, 36, '32270', '32498'],
  middle: [20, 28, '32269', '46372'],
  fast: [24, 24, '24505', '24505'],
} as const;
export type Pair = keyof typeof PAIRS;

export interface WheeledSpec {
  /** the fixed pair of gears behind the motor, where there is no gearbox */ pair?: Pair;
  /** road car: wheels with low tyres and towers that stay below the bonnet */ low?: boolean;
  drive?: 'front' | 'rear' | 'all';
  /** the rear axle in one stiff piece that swings around its middle */ solid?: boolean;
  shock?: string;
  /** shock absorbers of the rear axles, if they are not the same */ rearShock?: string;
  rim?: number;
  /** smaller wheels in front, as on a tractor */ small?: boolean;
  /** the rear wheels steer as well, against the front ones; only with wishbones behind */ crab?: boolean;
  /** speeds of a gearbox between the axles that the motor drives the shaft through, instead of one fixed pair of gears; a second servo takes the place of the lowest one */ speeds?:
    3 | 4 | 5;
  /** the servo hangs below the rails, which leaves the room above them to what stands there */ flat?: boolean;
  /** a second driven axle behind the rear one, reached by a shaft that passes over its differential */ tandem?: boolean;
}
/** how far the second rear axle stands behind the first */
export const TANDEM = 11;
/** places of the axles; the shafts between them have exactly these lengths */
export const ZF = -15,
  ZR = 16;

/**
 * Chassis with one motor in front of the rear axle, a drive shaft, and a servo behind the front axle. Its rails lie at
 * x = 2 and 3, y = -4.
 */
export function carBase(k: Tech, c: Paint, o: WheeledSpec = {}) {
  const drive = o.drive ?? 'all',
    solid = o.solid && !o.crab,
    // with a servo at both ends the motor stands between them, and its gear runs inside a frame of its own
    gear = o.crab && !o.speeds ? 6 : ZR - (solid ? 7 : 5);
  const axle = { frame: c.frame, color: c.accent, rim: o.rim ?? 71, spec: o.low ? ROAD : ROCK, shock: o.shock, low: o.low };
  const rearAxle = { ...axle, shock: o.rearShock ?? o.shock };
  const own = ['73507', '64179'];
  k.group('Front axle', () =>
    k.adopt('chassis', own, () =>
      k.within(
        at(0, 0, ZF * M),
        () => void wishboneAxle(k, { ...axle, ...(o.small ? { spec: ROAD } : {}), steer: true, drive: drive !== 'rear' }),
      ),
    ),
  );
  k.group('Rear axle', () =>
    k.adopt('chassis', solid ? [] : own, () =>
      k.within(at(0, 0, ZR * M, turn(X, XN)), () => {
        if (solid) solidAxle(k, { ...rearAxle, drive: drive !== 'front', wide: true });
        else wishboneAxle(k, { ...rearAxle, steer: !!o.crab, drive: drive !== 'front' });
      }),
    ),
  );
  if (o.speeds) gearCase(k, c, o.crab ? 3 : o.speeds, drive);
  if (o.tandem) secondAxle(k, c, () => wishboneAxle(k, { ...rearAxle, steer: false, drive: true }), gear, o.pair);
  k.body('chassis', () => {
    k.group('Chassis', () => {
      for (const s of [-1, 1]) {
        k.bar([s * 2, -4, ZF - 2], [s * 2, -4, ZF + 12], 'x', c.frame);
        if (solid) {
          // the hangers of the swinging axle need the rails on both sides of it
          k.bar([s * 2, -4, ZR - 8], [s * 2, -4, ZR + 6], 'x', c.frame);
          k.bar([s * 2, -4, -2], [s * 2, -4, 6], 'x', c.frame);
          k.bar([s * 3, -4, -4], [s * 3, -4, 10], 'x', c.frame);
        } else {
          k.bar([s * 2, -4, ZR - 12], [s * 2, -4, ZR + 2], 'x', c.frame);
          k.bar([s * 3, -4, -6], [s * 3, -4, 8], 'x', c.frame);
        }
      }
    });
    // a second bearing right behind the big gear, so that its teeth cannot push the shaft aside
    if (o.crab && !o.speeds)
      k.group('Drive train', () => {
        k.frameOf('7x11', [0, 0, 5], 'z', 'y', c.frame);
        both(s => {
          k.bar([s * 4, -4, 7], [s * 4, 0, 7], 'x', c.frame);
          // the rails have a gap here; this piece holds the motor
          k.bar([s * 2, -4, -2], [s * 2, -4, 2], 'x', c.frame);
        });
      });
    else if (!solid && (!o.speeds || o.tandem)) k.group('Drive train', () => k.bar([-1, 0, ZR - 4], [1, 0, ZR - 4], 'z', c.frame));
    k.group('Steering', () => {
      k.motor('servo', [0, -80, (ZF + 2.5) * M], Z, o.flat ? 2 : 0, {
        name: 'Steering',
        mode: 'servo',
        speed: LOCK.front,
        pos: 'turn',
        invert: true,
      });
      if (o.crab)
        k.motor('servo', [0, -80, (ZR - 2.5) * M], ZN, 0, { name: 'Rear steering', mode: 'servo', speed: LOCK.rear, pos: 'turn' });
    });
    if (!o.speeds)
      k.group('Drive train', () =>
        k.motor('L', [0, -60, (gear - 0.5) * M], ZN, 0, { name: 'Drive', mode: 'speed', speed: 1, pos: 'drive', invert: true }),
      );
  });
  if (o.speeds) {
    // behind the gearbox a pair of gears lifts the drive up to the shaft of the second axle
    if (o.tandem)
      k.group('Drive train', () =>
        k.body('~shafts', () => {
          k.gear(12, [0, -60, gear * M], Z, 0);
          k.put('32498', 0, 0, 0, gear * M, turn(Z, Z));
        }),
      );
    return { ground: (axle.spec.r + 6) / M };
  }
  k.group('Drive train', () =>
    k.body('~shafts', () => {
      const z = gear * M;
      if (!o.tandem) k.axle(2, [0, -60, z - 10], Z);
      gearPair(k, o.pair, z);
      k.bush([0, 0, z - 15], Z, true);
      if (drive === 'rear' && !o.crab) k.axle(solid ? 7 : 5, [0, 0, (ZR - (solid ? 5 : 4)) * M], Z);
      else {
        // the pivot of a swinging axle that is not driven stands right behind the gear
        if (solid && drive === 'front') k.axle(8, [0, 0, (ZR - 9.5) * M], Z);
        else k.axle(12, [0, 0, (ZR - 7.5) * M], Z);
        if (drive === 'rear') return;
        k.axle(16, [0, 0, (ZF + 9.5) * M], Z);
        k.put('59443', 4, 0, 0, (ZF + 17.5) * M);
      }
    }),
  );
  return { ground: (axle.spec.r + 6) / M };
}

/**
 * The pair of gears between the shaft of the motor and the long one, at z.
 */
function gearPair(k: Tech, pair: Pair = 'slow', z: number) {
  const [, , a, b] = PAIRS[pair];
  k.put(a, 0, 0, -60, z, turn(Z, Z));
  k.put(b, 0, 0, 0, z, turn(Z, Z));
}

/**
 * A second rear axle like the first. The shaft of the motor goes on backwards, through the middle holes of the beams over the first
 * differential, and a second pair of 12 and 36 teeth brings it down again, so all axles turn equally fast.
 */
function secondAxle(k: Tech, c: Paint, axle: () => void, gear: number, pair?: Pair) {
  const z2 = ZR + TANDEM;
  k.group('Second rear axle', () => k.adopt('chassis', ['73507', '64179'], () => k.within(at(0, 0, z2 * M, turn(X, XN)), axle)));
  k.body('chassis', () => {
    k.group('Chassis', () =>
      both(s => {
        k.bar([s * 2, -4, ZR + 3], [s * 2, -4, ZR + 17], 'x', c.frame);
        k.bar([s, -4, ZR - 3], [s, -4, ZR + 5], 'x', c.frame);
      }),
    );
    k.group('Drive train', () => k.bar([-1, 0, z2 - 4], [1, 0, z2 - 4], 'z', c.frame));
  });
  k.group('Drive train', () =>
    k.body('~shafts', () => {
      const a = gear - 1.5,
        b = z2 - 4.5;
      k.axle(9, [0, -60, (a + 4.5) * M], Z);
      k.put('59443', 4, 0, -60, (a + 9) * M);
      k.axle(4, [0, -60, (b - 2) * M], Z);
      gearPair(k, pair, (z2 - 5) * M);
      k.bush([0, 0, (z2 - 5) * M - 15], Z, true);
      k.axle(5, [0, 0, (z2 - 4) * M], Z);
    }),
  );
}

/** middle of the gearbox of a car, and the places of its rings: on the first shaft the front and rear ring, then on the last one */
const CASE = 5;
export const CAR_SPEEDS: Record<3 | 4 | 5, { at: number[]; ratio: number }[]> = {
  3: [
    { at: [-1, 1], ratio: 3 / 5 },
    { at: [-1, -1], ratio: 1 },
    { at: [1, -1], ratio: 5 / 3 },
  ],
  4: [
    { at: [-1, 0, 1], ratio: 1 / 3 },
    { at: [-1, 1, 0], ratio: 3 / 5 },
    { at: [-1, -1, 0], ratio: 1 },
    { at: [1, -1, 0], ratio: 5 / 3 },
  ],
  5: [
    { at: [-1, 0, 0, 1], ratio: 1 / 3 },
    { at: [-1, 0, 1, 0], ratio: 3 / 5 },
    { at: [-1, 0, -1, 0], ratio: 1 },
    { at: [1, 0, -1, 0], ratio: 5 / 3 },
    { at: [0, 1, -1, 0], ratio: 3 },
  ],
};
/**
 * Gearbox inside one frame of 11 x 15 that lies across the car at the height of the axles; the end walls of the frame carry all
 * three shafts, two modules apart. The first and the last shaft have loose gears of 16, 20 and 24 teeth with driving rings between
 * them, the middle one turns gears of 16, 12 and 8 teeth. The last shaft is the drive shaft of the car itself.
 */
function gearCase(k: Tech, c: Paint, speeds: 3 | 4 | 5, drive: string) {
  const g = CASE;
  const rings: number[] = [];
  const set = CAR_SPEEDS[speeds];
  const change = (x: number, z: number) => {
    k.part('18948', 71, [x, 0, z]);
    rings.push(k.put('18947', 4, x * M, 0, z * M + set[0].at[rings.length] * 10));
  };
  const loose = (x: number, name: string, last: boolean) => {
    k.body(`${name} gear 16`, () => k.part('18946', 1, [x, 0, g - 4]));
    k.body(`${name} gear 20`, () => k.part('35185', 14, [x, 0, g]));
    if (last) k.body(`${name} gear 24`, () => k.part('2471', 71, [x, 0, g + 4]));
  };
  k.group('Gearbox', () => {
    k.body('chassis', () => {
      k.frameOf('11x15', [0, 0, g], 'x', 'y', c.frame);
      k.bar([-7, 0, g - 6], [-1, 0, g - 6], 'z', c.frame);
      k.engine('L', [-4, 0, g - 7], '-z', '-y', { name: 'Drive', mode: 'speed', speed: 1, pos: 'drive' });
    });
    k.body('first shaft', () => {
      k.rod([-4, 0, g - 7], [-4, 0, g - 3]);
      change(-4, g - 2);
      if (speeds === 5) {
        k.rod([-4, 0, g - 1], [-4, 0, g + 1]);
        change(-4, g + 2);
        k.rod([-4, 0, g + 3], [-4, 0, g + 5]);
      } else k.rod([-4, 0, g - 1], [-4, 0, g + 5]);
    });
    loose(-4, 'first', speeds === 5);
    k.body('middle shaft', () => {
      k.axle(10, [-2 * M, 0, g * M], Z);
      k.part('94925', 71, [-2, 0, g - 4]);
      k.gear(12, [-2 * M, 0, g * M], Z);
      if (speeds > 3) k.gear(8, [-2 * M, 0, (g + 4) * M], Z);
      for (const z of [-2, 2]) k.collar([-2, 0, g + z], 'z');
    });
    k.body('drive shaft', () => {
      if (drive === 'rear') k.rod([0, 0, g - 5], [0, 0, g - 3]);
      else k.axle(16, [0, 0, (ZF + 9.5) * M], Z);
      change(0, g - 2);
      if (speeds > 3) {
        k.rod([0, 0, g - 1], [0, 0, g + 1]);
        change(0, g + 2);
        if (drive === 'front') k.rod([0, 0, g + 3], [0, 0, g + 5]);
        else k.axle(7, [0, 0, (ZR - 5) * M], Z);
      } else if (drive === 'front') k.rod([0, 0, g - 1], [0, 0, g + 5]);
      else {
        k.axle(3, [0, 0, g * M], Z);
        k.put('59443', 4, 0, 0, (g + 1.5) * M);
        k.axle(8, [0, 0, (ZR - 5.5) * M], Z);
      }
    });
    loose(0, 'last', speeds > 3);
  });
  k.controls.push({
    name: 'Gear',
    mode: 'speed',
    speed: 1,
    pos: 'aux1',
    index: rings[0],
    gears: set.map(s => s.at.map((at, i) => [rings[i], at])),
  });
}

const both = (f: (s: number) => void) => [-1, 1].forEach(f);
/** battery box lying across the rails, its middle at z */
function battery(k: Tech, c: Paint, z: number) {
  k.group('Battery', () => {
    k.part('58119', 72, [0, -7, z], 'x', 'z');
    both(s => {
      for (const o of [-2, 2]) k.bar([s * 6, -8, z + o], [s * 6, -4, z + o], 'x', c.frame);
      k.bar([s * 5, -4, z - 9], [s * 5, -4, z + 3], 'x', c.frame);
    });
  });
}

/** outlines of the car bodies; `sill` is the height of the window sill, the bonnet and the mudguards */
interface Shape {
  sill: number;
  arch: string;
  /** height of the origin of the mudguard above the sill */ hang: number;
  /** modules of roof behind the cabin */ rear: 'fast' | 'box' | 'bed' | 'tip';
  wing?: boolean;
}
export const SHAPES: Record<string, Shape> = {
  super: { sill: -6, arch: '69911', hang: 3, rear: 'fast' },
  race: { sill: -6, arch: '69911', hang: 3, rear: 'fast', wing: true },
  suv: { sill: -8, arch: '24118', hang: 4, rear: 'box' },
  pickup: { sill: -8, arch: '24118', hang: 4, rear: 'bed' },
  truck: { sill: -8, arch: '24118', hang: 4, rear: 'tip' },
};

/**
 * Bodywork on a car chassis. Everything hangs on holes: frames over the wheels tie the towers to long beams at x = 9, which run
 * from bumper to bumper and carry the roof on slanting beams (3 modules long and 4 high, so both ends meet a hole).
 */
export function carBody(k: Tech, c: Paint, kind: string, o: WheeledSpec = {}) {
  const b = SHAPES[kind] ?? SHAPES.super;
  const Y = b.sill,
    low = Y + 8,
    top = Y - 4;
  // the long mudguards leave a little less room for the doors
  const long = b.arch === '24118',
    door = long ? -2 : -3,
    tub = door + 3,
    // how far the bumpers stand from the axles
    end = long ? 8 : 7;
  const tip = b.rear === 'tip';
  k.body('chassis', () => {
    k.group('Chassis', () =>
      both(s => {
        if (o.speeds) {
          // the frame of the gearbox is the floor of the car; it hangs on the beams under the windows
          for (const z of tip ? [-4, -2] : [-4, -2, 2]) k.bar([s * 8, Y, CASE + z], [s * 8, 0, CASE + z], 'x', c.frame);
          k.bar([s * 4, -4, 1], [s * 4, -4, 9], 'x', c.frame);
          return;
        }
        // side walls of the tub, and flat frames that carry the doors
        if (long) k.frameOf('5x11', [s * 4, -2, tub], 'z', 'x', c.frame);
        else k.frameOf('7x11', [s * 4, -1, tub], 'z', 'x', c.frame);
        k.frameOf('7x11', [s * 8, low, door], 'z', 'y', c.frame);
      }),
    );
    k.group('Mudguards', () => {
      both(s => {
        for (const z of tip ? [ZF] : [ZF, ZR]) {
          k.frameOf('5x11', [s * 6, Y, z], 'z', 'y', c.frame);
          k.part(b.arch, c.main, [s * 12, Y + b.hang, z], s > 0 ? 'x' : '-x', 'y');
        }
        const run = (x: number, z0: number, z1: number) => k.bar([s * x, Y, z0], [s * x, Y, z1], 'x', c.main);
        run(9, ZF - end, ZF - end + 12);
        run(9, -9, 5);
        if (tip) return void run(10, ZF + 5 - end, ZF + 15 - end);
        run(9, 6, 12);
        run(9, ZR + end - 10, ZR + end);
        run(10, ZF + 5 - end, ZF + 15 - end);
        run(10, 3, 7);
        run(10, ZR + end - 15, ZR + end - 5);
      });
    });
    k.group('Bonnet', () => {
      for (const z of long ? [-3, -1, 1, 3] : [-3, -1, 1]) k.bar([-7, Y - 1, ZF + z], [7, Y - 1, ZF + z], 'y', c.main);
      k.part('64782', c.main, [0, Y - 2, ZF - 1], 'x', 'y');
    });
    // front and rear: a panel on both sides, tied together behind their inner edges
    for (const [name, z, out] of [
      ['Front', ZF - end, -1],
      ['Rear', ZR + end, 1],
    ] as const) {
      if (tip && out > 0) continue;
      k.group(name, () => {
        both(s => {
          k.ell([s * 10, Y, z], out < 0 ? 'z' : '-z', 'y', c.main);
          k.aitch([s * 11, Y + 1, z], 'y', 'z', c.frame);
          k.part('64782', c.main, [s * 6, Y + 1, z + out], 'x', 'z');
        });
        for (const h of [Y - 1, Y + 3]) k.bar([-3, h, z], [3, h, z], 'z', c.frame);
        k.bar([0, Y - 1, z + out], [0, Y + 3, z + out], 'z', c.accent);
      });
    }
    k.group('Doors', () =>
      both(s => {
        k.part('64782', c.main, [s * 12, low - 2, door], 'z', 'x');
        k.part('15458', c.main, [s * 12, low - 6, door], 'z', 'x');
        for (const z of [door - 4, door + 4]) k.bar([s * 11, low - 1, z], [s * 11, low - 7, z], 'x', c.frame);
        k.bar([s * 10, low - 4, -7], [s * 10, low - 4, 7], 'x', c.frame);
        k.bar([s * 11, low - 4, 3], [s * 11, low - 4, 9], 'x', c.frame);
        // air intakes in front of the rear wheels
        if (long) k.frameOf('5x7', [s * 12, low - 3, 6], 'y', 'x', c.frame);
        else k.frameOf('5x7', [s * 12, low - 2, 6], 'z', 'x', c.frame);
      }),
    );
    k.group('Cabin', () => {
      both(s => {
        k.frameOf('7x11', [s * 4, top, -2], 'z', 'y', c.main);
        k.slant([s * 8, Y, -9], [s * 8, top, -6], c.main);
        k.bar([s * 8, Y, -4], [s * 8, top, -4], 'x', c.frame);
        if (b.rear !== 'box') k.slant([s * 8, top, 2], [s * 8, Y, 5], c.main);
        else {
          k.frameOf('7x11', [s * 4, top, 9], 'z', 'y', c.main);
          for (const z of [2, 9]) k.bar([s * 8, Y, z], [s * 8, top, z], 'x', c.frame);
        }
      });
      if (b.rear === 'box') {
        k.bar([0, top, -7], [0, top, 7], 'x', c.accent);
        k.bar([0, top, 8], [0, top, 14], 'x', c.accent);
      } else k.bar([0, top, -7], [0, top, 3], 'x', c.accent);
    });
    battery(k, c, tip ? 0 : 6);
    if (b.wing)
      k.group('Wing', () => {
        // two posts on the rear bumper carry three rows of beams with staggered joints
        const z = ZR + end + 1,
          y = Y - 7;
        both(s => k.bar([s * 12, Y + 3, z], [s * 12, y, z], 'z', c.frame));
        k.bar([-7, y, z], [7, y, z], 'z', c.accent);
        both(s => {
          k.bar([-12 * s, y, z + s], [2 * s, y, z + s], 'z', c.main);
          k.bar([4 * s, y, z + s], [12 * s, y, z + s], 'z', c.main);
        });
      });
  });
  if (tip) {
    // behind wishbones the rails end above the axle; the bed is hinged further back
    if (!o.solid && !o.tandem)
      k.body('chassis', () =>
        k.group('Bed', () =>
          both(s => {
            k.bar([s, -4, ZR - 3], [s, -4, ZR + 5], 'x', c.frame);
            k.bar([s * 2, -4, ZR + 3], [s * 2, -4, ZR + 5], 'x', c.frame);
          }),
        ),
      );
    tippingBed(k, c, !!o.tandem);
  }
}

/** Loading bed that a linear actuator tips backwards by about 45 degrees; the long one reaches over two rear axles. */
function tippingBed(k: Tech, c: Paint, long: boolean) {
  // the actuator pushes at a point above the hinge, or it would press the bed down
  const by = long ? TANDEM : 0;
  const A: V3 = [0, -6, 11 + by],
    E: V3 = [0, -6, 17 + by],
    hinge = 21 + by;
  k.body('chassis', () =>
    k.group('Bed', () => {
      both(s => k.ell([s * 3, -4, A[2]], '-y', 'z', c.frame));
      k.bar([4, -7, A[2]], [4, -5, A[2]], 'x', c.frame);
      k.engine('M', [5, -6, A[2]], 'x', '-z', { name: 'Bed', mode: 'speed', speed: 1, pos: 'boom', invert: true });
    }),
  );
  pivotRam(k, 'Bed', A, E, 1, [-4, 5]);
  k.group('Bed', () => {
    crossAxle(k, 'bed eye', E, 4, [-3, -1, 1, 3]);
    both(s => k.body(`bed hinge ${s}`, () => k.part('3673', 71, [s * 2.5, -4, hinge])));
    k.body('bed', () => {
      // the long bed has two frames in a row, tied together at their sides
      const mid = long ? [13, 28] : [15];
      for (const z of mid) k.frameOf('11x15', [0, -10, z], 'z', 'y', c.accent);
      both(s => {
        for (const z of [hinge, E[2]]) k.ell([s * 4, -10, z], 'y', '-z', c.frame);
        k.bar([s * 3, -8, hinge], [s * 3, -4, hinge], 'x', c.frame);
        for (const z of long ? [11, 22, 33] : mid) {
          k.frameOf('5x11', [s * 8, -10, z], 'z', 'y', c.accent);
          k.part('64782', c.accent, [s * 11, -12, z], 'z', 'x');
        }
      });
      // front wall, held by the end of the frame
      k.part('64782', c.accent, [0, -12, long ? 5 : 7], 'x', 'z');
    });
  });
}

/** Tractor: narrow bonnet, driver's cab over the rear axle, wide mudguards. Stands on the chassis with a solid rear axle. */
export function tractorBody(k: Tech, c: Paint) {
  k.body('chassis', () => {
    k.group('Mudguards', () =>
      both(s => {
        k.ell([s * 3, -4, ZR - 2], '-y', 'z', c.frame);
        k.ell([s * 3, -4, ZR + 2], '-y', 'z', c.frame);
        k.frameOf('5x11', [s * 6, -8, ZR], 'z', 'y', c.frame);
        for (const x of [9, 10]) k.bar([s * x, -8, ZR - 5], [s * x, -8, ZR + 5], 'x', c.main);
        k.part('24118', c.main, [s * 12, -4, ZR], s > 0 ? 'x' : '-x', 'y');
      }),
    );
    k.group('Cab', () => {
      both(s => {
        k.ell([s * 3, -8, ZR + 4], '-y', 'z', c.main);
        k.ell([s * 3, -8, ZR - 4], '-y', '-z', c.main);
        for (const z of [ZR - 4, ZR + 4]) k.bar([s * 4, -11, z], [s * 4, -17, z], 'x', c.main);
        k.frameOf('5x11', [s * 3, -17, ZR], 'z', 'y', c.main);
      });
      k.bar([0, -17, ZR - 5], [0, -17, ZR + 5], 'x', c.accent);
    });
    k.group('Bonnet', () => {
      k.frameOf('7x11', [0, -10, ZF + 2], 'z', 'y', c.main);
      both(s => {
        for (const z of [ZF - 2, ZF + 2]) k.bar([s * 4, -10, z], [s * 4, -4, z], 'x', c.frame);
        if (s < 0) k.bar([s * 4, -10, ZF + 6], [s * 4, -6, ZF + 6], 'x', c.frame);
        k.part('64782', c.main, [s * 5, -8, ZF + 2], 'z', 'x');
      });
      // the exhaust pipe is the longer one of the two rear uprights
      k.bar([4, -16, ZF + 6], [4, -6, ZF + 6], 'x', 0);
    });
    k.group('Chassis', () => both(s => k.bar([s * 4, -4, -3], [s * 4, -4, 1], 'x', c.frame)));
    battery(k, c, -1);
  });
}
