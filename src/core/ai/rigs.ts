/**
 * Working rigs that go on any carrier with rails: loader arms that keep their tool level, and what they carry. Figures are in
 * modules, read from the holes of the real parts; forward is -z and y points down.
 */
import { add, at, type V3 } from '../math.ts';
import { bp, crossAxle, pivotRam, standBase, tilted, type Paint } from './machines.ts';
import { MOD, reachAngle, trackLoop, type Tech } from './studless.ts';

const X: V3 = [1, 0, 0],
  Z: V3 = [0, 0, 1];
const both = (f: (s: number) => void) => [-1, 1].forEach(f);

/** a place on the loader arm: f modules forward from its pivot and d below it, while the arm is level */
const lp = (x: number, f: number, d: number): V3 => [x, d, -f];
/** the tool hangs this far from the pivot of the arm; 16 and 12 make the straight way between them exactly 20 modules */
const REACH = 16,
  DROP = 12,
  /** the rods run this far above the arms, over the steering of the front wheels */ OVER = 6;
export type LoaderTool = 'bucket' | 'forks';

/**
 * Arms of a wheel loader. A second pair of rods runs parallel to the arms from a rocker to the tool, so the tool stays level while
 * the arms go up; an actuator at the rocker tips it. The posts stand on rails at x = 3, y = `rail`, with holes at z + 6.
 */
export function loaderArms(k: Tech, c: Paint, rail: number, z: number, tool: LoaderTool = 'bucket') {
  const P: V3 = [0, rail - 8, z],
    A: V3 = [0, rail - 4, z],
    T: V3 = [0, rail - 11, z + 6],
    top: V3 = [0, P[1] - OVER, z];
  const E = lp(0, 6, 2);
  k.body('chassis', () =>
    k.group('Arm mount', () => {
      both(s => {
        // the short rail carries the front posts, the frame of the car the rear ones
        k.bar([s * 3, rail, z - 4], [s * 3, rail, z], 'x', c.frame);
        for (const o of [0, 6]) k.bar([s * 4, rail, z + o], [s * 4, rail - 12, z + o], 'x', c.frame);
        k.frameOf('5x7', [s * 5, rail - 8, z + 3], 'z', 'x', c.frame);
        k.bar([s * 5, A[1] - 1, z], [s * 5, A[1] + 1, z], 'x', c.frame);
        k.bar([s * 5, T[1] - 2, T[2]], [s * 5, T[1], T[2]], 'x', c.frame);
      });
      k.frameOf('5x7', [0, rail - 4, z + 6], 'x', 'z', c.frame);
      k.engine('M', [6, A[1], A[2]], 'x', '-z', { name: 'Arms', mode: 'speed', speed: 1, pos: 'boom', invert: true });
      k.engine('M', [6, T[1], T[2]], 'x', '-z', { name: 'Tool', mode: 'speed', speed: 0.6, pos: 'stick', invert: true });
    }),
  );
  const beta = reachAngle(P, A, E, 6, 0);
  pivotRam(k, 'Arms', A, add(P, tilted(E, beta)), 1, [-5, 6]);
  // the rocker stands upright while the actuator behind it is drawn in; drawn out, it tips the tool forwards
  const F: V3 = [0, T[1], z];
  k.group('Tool actuator', () => {
    pivotRam(k, 'Tool', T, F, 1, [-5, 6]);
    k.body('rocker', () => both(s => k.bar([s, P[1], z], [s, top[1], z], 'x', c.accent)));
    k.body('rocker eye', () => k.part('32556', 71, F));
    both(s => k.body(`rocker top ${s}`, () => k.part('3673', 71, [s * 1.5, top[1], z])));
  });
  k.group('Arms', () => {
    crossAxle(k, 'arm pivot', P, 4, [-2, 2]);
    k.tilt(P, beta, () => {
      k.body('arms', () => {
        both(s => {
          k.bar(lp(s * 3, -1, 0), lp(s * 3, 11, 0), 'x', c.main);
          k.bar(lp(s * 4, 8, 0), lp(s * 4, 16, 0), 'x', c.main);
          k.ell(lp(s * 5, REACH, 0), 'y', 'z', c.main);
          k.bar(lp(s * 4, REACH, 1), lp(s * 4, REACH, 13), 'x', c.main);
          k.tee(lp(s * 4, 6, 0), 'y', 'z', c.frame);
        });
        // behind this frame the rods pass from above the arms to below them
        k.frameOf('5x7', lp(0, 14, 0), 'x', 'y', c.frame);
      });
      crossAxle(k, 'arm eye', E, 4, [-3, -1, 1, 3]);
      crossAxle(k, 'tool pivot', lp(0, REACH, DROP), 4, [-1, 1]);
    });
    // the rods run beside each other from the rocker to the upper eye of the tool
    const a = (-Math.atan2(DROP, REACH) * 180) / Math.PI + beta;
    k.tilt(top, a, () =>
      both(s =>
        k.body(`rod ${s}`, () => {
          k.bar([s * 2, 0, 0], [s * 2, 0, -14], 'x', c.frame);
          k.bar([s, 0, -10], [s, 0, -20], 'x', c.frame);
        }),
      ),
    );
  });
  const B = add(P, tilted(lp(0, REACH, DROP), beta)),
    R: V3 = [0, B[1] - OVER, B[2]];
  k.group(tool === 'bucket' ? 'Bucket' : 'Forks', () => {
    crossAxle(k, 'tool eye', R, 3, [-2, 0, 2]);
    k.body('tool', () => {
      both(s => k.bar([s * 3, B[1] + 2, B[2]], [s * 3, R[1], R[2]], 'x', c.frame));
      if (tool === 'bucket') k.part('15265', c.accent, [0, B[1] - 3, B[2]]);
      else forks(k, c, B);
    });
  });
  return { B, R };
}

/**
 * Carrier with two forks on the pair of uprights that end at the pivot B. A row of beams across the uprights holds the forks, so
 * they may stand as far apart as a pallet asks.
 */
function forks(k: Tech, c: Paint, [, y, z]: V3) {
  both(s => {
    k.ell([s * 2, y + 2, z], '-z', '-y', c.accent);
    k.bar([s * 3, y + 2, z - 1], [s * 3, y + 2, z - 11], 'x', c.accent);
    for (const h of [2, 4]) k.part('15100', 0, [s * 2, y - h, z], s > 0 ? 'x' : '-x', 'z');
  });
  // the backrest ties both sides together and keeps a load from sliding onto the arms
  for (const h of [2, 4]) k.bar([-3, y - h, z - 1], [3, y - h, z - 1], 'z', c.main);
  k.bar([0, y - 4, z - 2], [0, y - 2, z - 2], 'z', c.main);
}

/** Mudguards over the wheels of the axle at z; the towers of the axle carry them at y = Y: -8 for off-road wheels, -6 for road wheels. */
export function fenders(k: Tech, c: Paint, z: number, Y: number) {
  both(s => {
    k.frameOf('5x11', [s * 6, Y, z], 'z', 'y', c.frame);
    for (const x of [9, 10]) k.bar([s * x, Y, z - 5], [s * x, Y, z + 5], 'x', c.main);
    if (Y < -6) k.part('24118', c.main, [s * 12, Y + 4, z], s > 0 ? 'x' : '-x', 'y');
    else k.part('69911', c.main, [s * 12, Y + 3, z], s > 0 ? 'x' : '-x', 'y');
  });
}
/** Body of a wheel loader behind its arms: a high cab on the rails, the battery box as a counterweight, and mudguards. */
export function loaderBody(k: Tech, c: Paint, ZF: number, ZR: number) {
  const rail = -4;
  k.body('chassis', () => {
    k.group('Mudguards', () => [ZF, ZR].forEach(z => fenders(k, c, z, -8)));
    k.group('Cab', () => {
      both(s => k.frameOf('7x11', [s * 4, rail - 5, 4], 'y', 'x', c.main));
      for (const z of [0, 8]) for (const h of [3, 9]) k.bar([-4, rail - h, z], [4, rail - h, z], 'z', c.main);
      for (const z of [2, 4, 6]) k.bar([-4, rail - 11, z], [4, rail - 11, z], 'y', z === 4 ? c.accent : c.main);
    });
    k.group('Battery', () => {
      // it lies over the rear axle and is the bonnet at the same time
      k.part('58119', 72, [0, rail - 7, ZR - 2], 'x', 'z');
      both(s => {
        for (const h of [0, 2]) k.bar([s * 5, rail - h, h ? 6 : 2], [s * 5, rail - h, 12], 'x', c.frame);
        k.bar([s * 6, rail - 8, ZR - 4], [s * 6, rail, ZR - 4], 'x', c.frame);
      });
    });
  });
}

/**
 * Frame over the rails of a chassis on wheels, for whatever stands on a frame at the height 0 of its own. `f` is drawn there, and
 * what it adds to its base belongs to the chassis. `lift`: 2 leaves room for a motor below the frame.
 */
export function onRails(k: Tech, c: Paint, rail: number, z: number, f: () => void, lift = 1) {
  k.body('base', () =>
    k.group('Platform', () => {
      k.frameOf('7x11', [0, rail - lift, z], 'z', 'y', c.frame);
      both(s => {
        // bent beams: their long side on the rail, their short one up to the frame
        for (const t of [-1, 1]) k.ell([s * 4, rail, z + t * 4], 'z', '-y', c.frame);
      });
    }),
  );
  k.within(at(0, (rail - lift) * MOD, (z - 1) * MOD), f);
  k.tags = k.tags.map(t => (t === 'base' ? 'chassis' : t));
}

/** height of one storey of the lattice tower */
export const STOREY = 12;
/**
 * Lattice tower from frames of 7 x 11: walls at both sides and frames across that reach over the gap between two storeys, so every
 * joint of a wall is bridged. It stands on a frame lying at y = 0 and ends in a frame like that. Returns the height of the upper one.
 */
export function tower(k: Tech, c: Paint, storeys: number) {
  const top = -STOREY * storeys;
  k.body('base', () => {
    for (let i = 0; i < storeys; i++)
      k.group(`Tower storey ${i + 1}`, () => {
        const y = -5 - STOREY * i,
          col = i % 2 ? c.accent : c.main;
        both(s => k.frameOf('7x11', [s * 4, y, 0], 'y', 'x', col));
        if (i + 1 < storeys) both(s => k.frameOf('7x11', [0, y - (s > 0 ? 5 : 7), s * 3], 'y', 'z', c.frame));
        else k.frameOf('5x7', [0, y - 1, 3], 'x', 'z', c.frame);
      });
    k.group('Tower head', () => {
      k.frameOf('7x11', [0, top + 2, 1], 'z', 'y', c.frame);
    });
  });
  return { y: top + 2 };
}
/** viewing platform with a railing and a roof on the head of a tower */
export function lookout(k: Tech, c: Paint, y: number) {
  k.body('base', () =>
    k.group('Viewing platform', () => {
      k.frameOf('11x15', [0, y - 1, 1], 'x', 'y', c.accent);
      both(s => {
        k.frameOf('7x11', [s * 8, y - 4, 2], 'z', 'x', c.frame);
        k.bar([s * 9, y - 3, -3], [s * 9, y - 3, 7], 'x', c.accent);
      });
      k.frameOf('11x15', [0, y - 7, 1], 'x', 'y', c.main);
      for (const z of [-4, 6]) k.bar([-7, y - 8, z], [7, y - 8, z], 'y', c.main);
    }),
  );
}

/** Boom with a turning cutter head, for a machine that digs its way through rock: a cone of gears on the shaft of a motor. */
export function cutterBoom(k: Tech, c: Paint, y: number, foot: (draw: () => void) => { P: V3; beta: number }) {
  const { P, beta } = foot(() =>
    k.body('boom', () => {
      both(s => {
        k.bar(bp(s * 2, -1, -1), bp(s * 2, 11, -1), 'x', c.main);
        k.bar(bp(s * 2, 1, 1), bp(s * 2, 11, 1), 'x', c.main);
      });
      k.engine('L', bp(0, 11, 0), 'z', '-y', { name: 'Cutter', mode: 'speed', speed: 1, pos: 'aux1' });
    }),
  );
  k.group('Cutter head', () =>
    k.tilt(P, beta, () =>
      k.body('cutter', () => {
        const on = (u: number) => bp(0, u, 0).map(v => v * MOD) as V3;
        k.axle(8, on(14.5), Z);
        [40, 40, 24, 24, 16, 8].forEach((t, n) => k.gear(t, on(13 + n), Z));
      }),
    ),
  );
}

/**
 * Belt conveyor: two loops of track shoes side by side on common shafts, driven by one motor, between side walls and on legs. The
 * belt runs 3.1 modules above y, the legs stand 11.5 below it.
 */
export function conveyor(k: Tech, c: Paint, y: number) {
  const H = 9;
  k.body('base', () => {
    k.group('Conveyor frame', () => {
      for (const x of [-6, 0, 6]) {
        k.bar([x, y, -10], [x, y, 0], 'x', c.frame);
        k.bar([x, y, 2], [x, y, 10], 'x', c.frame);
      }
      both(s => {
        k.frameOf('5x11', [s * 3, y, 0], 'z', 'y', c.frame);
        // side walls that keep the load on the belt
        k.frameOf('5x7', [s * 7, y - 2, 0], 'z', 'x', c.main);
        k.bar([s * 6, y - 4, -7], [s * 6, y - 4, 7], 'x', c.accent);
      });
    });
    k.group('Legs', () => {
      both(t => {
        both(s => {
          k.ell([s * 7, y, t * 6], 'y', t > 0 ? '-z' : 'z', c.main);
          k.bar([s * 6, y + 1, t * 6], [s * 6, y + 11, t * 6], 'x', c.frame);
          k.ell([s * 7, y + 11, t * 6], t > 0 ? 'z' : '-z', '-y', c.main);
        });
        k.frameOf('7x11', [0, y + 8, t * 6], 'x', 'z', c.frame);
      });
      both(s => k.bar([s * 5, y + 7, 5], [s * 5, y + 9, 5], 'z', c.frame));
      k.part('58119', 72, [0, y + 8, 3]);
    });
    k.group('Belt', () => k.engine('XL', [7, y, H], 'x', '-y', { name: 'Belt', mode: 'speed', speed: 0.4, pos: 'drive' }));
  });
  k.group('Belt', () => {
    both(t =>
      k.body(`belt shaft ${t}`, () => {
        k.axle(16, [0, y * MOD, t * H * MOD], X);
        both(s => {
          k.part('57519', 0, [s * 3, y, t * H], 'z', 'y');
          for (const o of [1.25, 4.75]) k.bush([s * o * MOD, y * MOD, t * H * MOD], X, true);
        });
      }),
    );
    both(s => k.body(`belt ${s}`, () => trackLoop(k, s * 3, y, -H, H, 0)));
  });
}

/** length of one bay of the bridge */
export const BAY = 12;
/**
 * Bridge from bays of 12 modules: side walls and road frames are shifted against each other by five modules, so no joint of one lies
 * over a joint of the other. It stands on piers at both ends, and on more of them if the way between would be longer than `span` bays.
 */
export function bridge(k: Tech, c: Paint, bays: number, span = 4) {
  k.body('base', () => {
    for (let i = 0; i < bays; i++)
      k.group(`Bridge bay ${i + 1}`, () => {
        const z = BAY * i;
        both(s => {
          k.frameOf('7x11', [s * 8, -3, z], 'z', 'x', c.main);
          if (i + 1 < bays) k.bar([s * 7, -6, z + 1], [s * 7, -6, z + 11], 'x', c.accent);
        });
      });
    k.group('Road', () => {
      for (let i = -1; i < bays; i++) {
        const z = BAY * i + 5;
        k.frameOf('11x15', [0, 0, z], 'x', 'y', c.frame);
        for (const x of [-5, -3, -1, 1, 3, 5]) k.bar([x, -1, z - 5], [x, -1, z + 5], 'y', c.accent);
      }
    });
    const fields = Math.max(1, Math.ceil((bays - 1) / span));
    for (let p = 0; p <= fields; p++) {
      const z = BAY * Math.round(((bays - 1) * p) / fields);
      k.group(`Pier ${p + 1}`, () => {
        for (const o of [-3, 3]) {
          both(s => {
            k.bar([s * 9, -6, z + o], [s * 9, 8, z + o], 'x', c.main);
            k.bar([s * 8, 1, z + o], [s * 8, 11, z + o], 'x', c.frame);
            k.ell([s * 9, 11, z + o], o > 0 ? 'z' : '-z', '-y', c.main);
          });
          k.frameOf('11x15', [0, 6, z + o], 'x', 'z', c.frame);
        }
      });
    }
  });
  return { ground: 11.5 };
}

/** Bus on a chassis of 31 modules between its axles: frames as windows stand on the frames over the wheels and carry the roof. */
export function busBody(k: Tech, c: Paint, ZF: number, ZR: number, crab = false) {
  // the frames over the wheels lie at y = Y, where the low towers of the axles end
  const Y = -6;
  k.body('chassis', () => {
    k.group('Mudguards', () => [ZF, ZR].forEach(z => fenders(k, c, z, Y)));
    k.group('Chassis', () => both(s => k.bar([s * 4, -4, crab ? -5 : -3], [s * 4, -4, crab ? 5 : 7], 'x', c.frame)));
    k.group('Windows', () =>
      both(s => {
        for (const z of [-14, -3, 8, 19]) k.frameOf('7x11', [s * 8, Y - 4, z], 'z', 'x', c.main);
        for (const y of [Y - 1, Y - 7])
          for (const [a, b] of [
            [-19, -5],
            [-4, 10],
            [11, 23],
          ])
            k.bar([s * 9, y, a], [s * 9, y, b], 'x', y === Y - 1 ? c.accent : c.main);
        k.part('64782', c.main, [s * 10, Y + 1, 1], 'z', 'x');
      }),
    );
    k.group('Roof', () => {
      for (const z of [-13, -2, 9, 20]) k.frameOf('11x15', [0, Y - 7, z], 'x', 'y', c.main);
      for (const x of [-3, 3]) for (const z of [-8, 3, 14]) k.bar([x, Y - 8, z - 5], [x, Y - 8, z + 5], 'y', c.accent);
    });
    for (const [name, z, out] of [
      ['Front', -20, -1],
      ['Rear', 25, 1],
    ] as const)
      k.group(name, () => {
        for (const y of [Y - 6, Y - 2]) both(s => k.bar([s * 8, y, z], [s * 2, y, z], 'z', y === Y - 6 ? c.main : c.frame));
        k.bar([-6, Y - 6, z + out], [6, Y - 6, z + out], 'z', c.main);
        both(s => k.bar([s * 7, Y - 6, z + out], [s * 7, Y - 2, z + out], 'z', c.main));
        // bumper and belt line stay above the gears of the steering
        for (const h of [Y - 2, Y - 4]) k.bar([-7, h, z + 2 * out], [7, h, z + 2 * out], 'z', h === Y - 2 ? c.accent : c.main);
      });
    k.group('Battery', () => {
      k.part('58119', 72, [0, -7, 6], 'x', 'z');
      both(s => {
        for (const o of [4, 8]) k.bar([s * 6, -8, o], [s * 6, -4, o], 'x', c.frame);
        k.bar([s * 5, -4, -3], [s * 5, -4, 9], 'x', c.frame);
      });
    });
  });
}

/** Open racing car with a narrow nose, wings in front and behind, and side pods between wheels that stand free. */
export function formulaBody(k: Tech, c: Paint, ZF: number, ZR: number) {
  k.body('chassis', () => {
    k.group('Nose', () => {
      both(s => k.bar([s * 4, -6, ZF - 11], [s * 4, -6, ZF + 3], 'x', c.main));
      k.frameOf('7x11', [0, -6, ZF - 8], 'z', 'y', c.frame);
      for (let z = ZF - 13; z <= ZF - 3; z += 2) k.bar([-3, -7, z], [3, -7, z], 'y', c.main);
    });
    k.group('Front wing', () => {
      for (const z of [ZF - 13, ZF - 11]) k.bar([-7, -5, z], [7, -5, z], 'y', c.accent);
      both(s => k.bar([s * 7, -4, ZF - 13], [s * 7, -4, ZF - 11], 'y', c.main));
    });
    k.group('Side pods', () =>
      both(s => {
        k.frameOf('5x11', [s * 6, -4, -1], 'z', 'y', c.frame);
        for (const x of [4, 8]) for (const z of [-3]) k.bar([s * x, -5, z - 1], [s * x, -5, z + 5], 'y', c.main);
      }),
    );
    k.group('Battery', () => {
      k.part('58119', 72, [0, -7, 10], 'x', 'z');
      both(s => {
        k.bar([s * 4, -4, 5], [s * 4, -4, 9], 'x', c.frame);
        k.bar([s * 5, -4, 5], [s * 5, -4, 13], 'x', c.frame);
        for (const z of [8, 12]) k.bar([s * 6, -8, z], [s * 6, -4, z], 'x', c.frame);
      });
    });
    k.group('Cockpit', () =>
      both(s => {
        k.ell([s * 2, -4, 3], '-z', '-y', c.main);
      }),
    );
    k.group('Rear wing', () => {
      both(s => {
        k.bar([s * 4, -11, ZR + 2], [s * 4, -3, ZR + 2], 'x', c.frame);
        k.ell([s * 3, -12, ZR + 2], 'y', 'z', c.main);
      });
      k.frameOf('5x7', [0, -12, ZR + 4], 'z', 'y', c.frame);
      for (const z of [1, 3, 5, 7]) k.bar([-7, -13, ZR + z], [7, -13, ZR + z], 'y', z === 5 ? c.accent : c.main);
    });
  });
}

/** draws `f` on a base that ends at the height y */
export const raised = (k: Tech, y: number, f: () => void) => k.within(at(0, y * MOD, 0), f);

/** how far one station of a production line stands from the next, with an arm in it and without */
const STATION = 48,
  BELT = 24;
/**
 * Production line from equal stations. In each of them an arm on a stand works beside a belt conveyor; sleepers on the ground tie
 * the stands and the conveyors to one frame. `arm` draws what stands on the stand; without it the conveyors stand end to end, so
 * that each belt hands over to the next.
 */
export function productionLine(k: Tech, c: Paint, stations: number, arm?: () => void) {
  for (let i = 0; i < stations; i++) {
    const more = i + 1 < stations;
    k.station(stations > 1 ? `Station ${i + 1}` : '', () =>
      k.within(arm ? at(i * STATION * MOD, 0, 0) : at(0, 0, i * BELT * MOD), () => {
        if (arm) {
          standBase(k, c);
          arm();
        }
        k.within(at((arm ? 24 : 0) * MOD, -9 * MOD, 0), () => conveyor(k, c, 0));
        k.body('base', () =>
          k.group('Sleepers', () => {
            // the free end of the first stand rests on a sleeper as well, or it would hang from the others
            if (arm && !i) k.bar([-13, 3, -6], [-13, 3, 8], 'y', c.frame);
            if (arm)
              for (const z of [-6, 6]) {
                k.bar([13, 3, z], [23, 3, z], 'y', c.frame);
                if (more) k.bar([25, 3, z], [35, 3, z], 'y', c.frame);
              }
            else if (more)
              // bent beams hold on with two pins each, so the line cannot shear sideways
              both(s => {
                k.ell([s * 4, 3, 6], 'z', s > 0 ? '-x' : 'x', c.frame);
                k.ell([s * 4, 3, 18], '-z', s > 0 ? '-x' : 'x', c.frame);
                k.bar([s * 4, 2, 8], [s * 4, 2, 16], 'y', c.accent);
              });
          }),
        );
      }),
    );
  }
}
