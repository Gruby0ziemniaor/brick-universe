/**
 * LEGO Technic vehicles on wheels, built without studs: a car chassis with independent suspension, differentials and steering, and
 * bodywork made of beams, frames, panels and mudguards that carry each other. Figures are in modules; forward is -z, y = 0 is the
 * height of the axles.
 */
import type { V3 } from '../math.ts';
import { at } from '../math.ts';
import { turn, X } from './kit.ts';
import { ROAD, ROCK, solidAxle, wishboneAxle } from './technic.ts';
import { MOD as M, Tech } from './studless.ts';
import { crossAxle, pivotRam, type Paint } from './machines.ts';

const XN: V3 = [-1, 0, 0],
  ZN: V3 = [0, 0, -1],
  Z: V3 = [0, 0, 1];

export interface WheeledSpec {
  /** road car: wheels with low tyres and towers that stay below the bonnet */ low?: boolean;
  drive?: 'front' | 'rear' | 'all';
  /** the rear axle in one stiff piece that swings around its middle */ solid?: boolean;
  shock?: string;
  rim?: number;
  /** smaller wheels in front, as on a tractor */ small?: boolean;
}
/** places of the axles; the shafts between them have exactly these lengths */
export const ZF = -15,
  ZR = 16;

/**
 * Chassis with one motor in front of the rear axle, a drive shaft, and a servo behind the front axle. Its rails lie at
 * x = 2 and 3, y = -4.
 */
export function carBase(k: Tech, c: Paint, o: WheeledSpec = {}) {
  const drive = o.drive ?? 'all',
    gear = ZR - (o.solid ? 7 : 5);
  const axle = { frame: c.frame, color: c.accent, rim: o.rim ?? 71, spec: o.low ? ROAD : ROCK, shock: o.shock, low: o.low };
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
    k.adopt('chassis', o.solid ? [] : own, () =>
      k.within(at(0, 0, ZR * M, turn(X, XN)), () => {
        if (o.solid) solidAxle(k, { ...axle, drive: drive !== 'front', wide: true });
        else wishboneAxle(k, { ...axle, steer: false, drive: drive !== 'front' });
      }),
    ),
  );
  k.body('chassis', () => {
    k.group('Chassis', () => {
      for (const s of [-1, 1]) {
        k.bar([s * 2, -4, ZF - 2], [s * 2, -4, ZF + 12], 'x', c.frame);
        if (o.solid) {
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
    if (!o.solid) k.group('Drive train', () => k.bar([-1, 0, ZR - 4], [1, 0, ZR - 4], 'z', c.frame));
    k.group('Steering', () =>
      k.motor('servo', [0, -80, (ZF + 2.5) * M], Z, 0, { name: 'Steering', mode: 'servo', speed: 0.2, pos: 'turn', invert: true }),
    );
    k.group('Drive train', () =>
      k.motor('L', [0, -60, (gear - 0.5) * M], ZN, 0, { name: 'Drive', mode: 'speed', speed: 1, pos: 'drive', invert: true }),
    );
  });
  k.group('Drive train', () =>
    k.body('~shafts', () => {
      const z = gear * M;
      k.axle(2, [0, -60, z - 10], Z);
      k.gear(12, [0, -60, z], Z, 0);
      k.put('32498', 0, 0, 0, z, turn(Z, Z));
      k.bush([0, 0, z - 15], Z, true);
      if (drive === 'rear') k.axle(o.solid ? 7 : 5, [0, 0, (ZR - (o.solid ? 5 : 4)) * M], Z);
      else {
        k.axle(12, [0, 0, (ZR - 7.5) * M], Z);
        k.axle(16, [0, 0, (ZF + 9.5) * M], Z);
        k.put('59443', 4, 0, 0, (ZF + 17.5) * M);
      }
    }),
  );
  return { ground: (axle.spec.r + 6) / M };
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
export function carBody(k: Tech, c: Paint, kind: string) {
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
  if (tip) tippingBed(k, c);
}

/** Loading bed that a linear actuator tips backwards by about 45 degrees. */
function tippingBed(k: Tech, c: Paint) {
  // the actuator pushes at a point above the hinge, or it would press the bed down
  const A: V3 = [0, -6, 11],
    E: V3 = [0, -6, 17],
    hinge = 21;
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
      k.frameOf('11x15', [0, -10, 15], 'z', 'y', c.accent);
      both(s => {
        for (const z of [hinge, E[2]]) k.ell([s * 4, -10, z], 'y', '-z', c.frame);
        k.bar([s * 3, -8, hinge], [s * 3, -4, hinge], 'x', c.frame);
        k.frameOf('5x11', [s * 8, -10, 15], 'z', 'y', c.accent);
        k.part('64782', c.accent, [s * 11, -12, 15], 'z', 'x');
      });
      // front wall, held by the end of the frame
      k.part('64782', c.accent, [0, -12, 7], 'x', 'z');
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
