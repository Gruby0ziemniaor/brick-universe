/**
 * LEGO Technic machines, built without a single stud: tracked base, turntable, and what stands on it. Every figure below is in
 * modules, read from the holes of the real parts.
 */
import { add, cross, mulS, sub, unit, type V3 } from '../math.ts';
import { facing, MOD, reachAngle, Tech, trackLoop, dirOf } from './studless.ts';

export interface Paint {
  main: number;
  frame: number;
  accent: number;
}
const M = MOD;
/** two sprockets 18 modules apart carry 34 shoes */
const HALF = 9;
export const TRACK = { x: 7, half: HALF, ground: (48.54 + 14) / M };

/**
 * Tracked base. Each track has its own motor straight on the shaft of its sprocket, so it drives, turns, and turns on the spot.
 * The frame in the middle ties both tracks together; its top is at y = -0.5.
 */
export function trackedBase(k: Tech, c: Paint, speed = 0.55) {
  k.body('base', () =>
    k.group('Undercarriage', () => {
      k.frameOf('7x11', [0, 0, 1], 'z', 'y', c.frame);
      for (const s of [-1, 1]) {
        const x = s * TRACK.x;
        k.frameOf('5x11', [x, 0, 0], 'z', 'y', c.frame);
        for (const o of [-3, 3]) {
          k.bar([x + o, 0, -10], [x + o, 0, 0], 'x', c.frame);
          k.bar([x + o, 0, 2], [x + o, 0, 10], 'x', c.frame);
        }
      }
      // the far end of each motor is held by the middle frame
      k.bar([0, 0, -5], [2, 0, -5], 'z', c.frame);
      k.bar([0, 0, -6], [2, 0, -6], 'z', c.frame);
    }),
  );
  for (const s of [-1, 1]) {
    const x = s * TRACK.x,
      name = s > 0 ? 'Left track' : 'Right track'; // the front is at -z in the file, so the left hand is at +x
    const drive = s > 0 ? HALF : -HALF;
    k.body('base', () =>
      k.group(name, () =>
        k.engine('XL', [s * 3, 0, drive], s > 0 ? '-x' : 'x', '-y', {
          name,
          mode: 'speed',
          speed,
          pos: s > 0 ? 'drive+turn' : 'drive-turn',
          invert: s > 0,
        }),
      ),
    );
    k.group(name, () => {
      for (const z of [-HALF, HALF])
        k.body(`${name} ${z}`, () => {
          if (z === drive) k.rod([s * 3, 0, z], [s * 10, 0, z]);
          else k.rod([s * 4, 0, z], [s * 10, 0, z]);
          k.part('57519', 0, [x, 0, z], 'z', 'y');
          for (const o of [-1, 1]) k.put('3713', 71, (x + o * 2) * M, 0, z * M, facing(dirOf('z'), dirOf('y')));
          for (const o of [-1, 1]) k.put('32123b', 71, (x + o * 1.25) * M, 0, z * M, facing(dirOf('z'), dirOf('y')));
        });
      k.body(`${name} shoes`, () => trackLoop(k, x, 0, -HALF, HALF, 0));
    });
  }
  return { ground: TRACK.ground, half: 10.5 };
}

/**
 * Turntable on the tracked base with the motor that turns it. Returns the height of the deck: a frame of 7 x 11 whose side holes
 * lie at odd z from -3 to 5.
 */
export function slewingDeck(k: Tech, c: Paint, speed = 0.06) {
  const y = -4;
  k.body('base', () =>
    k.group('Turntable', () => {
      for (const h of [-1, -2]) for (const z of [-2, 2]) k.bar([-4, h, z], [4, h, z], 'y', c.frame);
      for (const s of [-1, 1]) {
        k.bar([s * 3, y + 1, -2], [s * 3, y + 1, 2], 'x', c.frame);
        for (const z of [-2, 2]) k.part('15100', 0, [s * 4, y + 1, z], s > 0 ? '-x' : 'x');
      }
      k.part('18938', 72, [0, y, 0], 'x', '-y');
    }),
  );
  k.body('deck', () => {
    k.group('Turntable', () => {
      k.part('18939', 71, [0, y, 0], 'x', '-y');
      for (const s of [-1, 1]) k.aitch([s * 3, y - 1, 0], 'z', 'y', c.frame);
    });
    k.group('Platform', () => {
      k.frameOf('7x11', [0, y - 2, 1], 'z', 'y', c.frame);
      for (const s of [-1, 1]) k.bar([s * 4, y - 2, -8], [s * 4, y - 2, 6], 'x', c.main);
      k.bar([3, y - 3, 2], [3, y - 3, 6], 'y', c.frame);
      k.engine('M', [3, y - 4, 4], '-y', 'x', { name: 'Slew', mode: 'speed', speed, pos: 'slew' });
    });
  });
  k.group('Turntable', () =>
    k.body('pinion', () => {
      k.rod([3, y - 4, 4], [3, y, 4]);
      k.part('32269', 71, [3, y, 4], 'x', '-z');
    }),
  );
  return { y: y - 2 };
}

/** a vector of the frame that `Tech.tilt` makes, seen from outside it */
export function tilted(v: V3, deg: number): V3 {
  const t = (deg * Math.PI) / 180;
  return [v[0], v[1] * Math.cos(t) + v[2] * Math.sin(t), -v[1] * Math.sin(t) + v[2] * Math.cos(t)];
}
/**
 * Linear actuator from pivot A to the eye E in the plane x = A[0], turned by a motor beside it: the shaft of the motor lies in the
 * pivot and drives the actuator through a bevel pair, so the actuator may swing as it likes. The body that carries it needs beams
 * with a hole for the shaft at x ± 2 from A, and a beam at x ± 4 on the side of the motor with holes one module before and behind.
 * What it pushes needs an axle through E. `shaft` tells from where to where the shaft reaches.
 */
export function pivotRam(k: Tech, name: string, A: V3, E: V3, side: 1 | -1 = 1, shaft: [number, number] = [-2, 5]) {
  k.group(name, () => {
    k.body(`${name} shaft`, () => {
      k.rod([A[0] + side * shaft[0], A[1], A[2]], [A[0] + side * shaft[1], A[1], A[2]]);
      k.put('6589', 71, A[0] * M + side * 17, A[1] * M, A[2] * M, facing([0, 1, 0], [0, 0, -side]));
    });
    k.body(`${name} actuator`, () => {
      k.ram('small', A, E);
      const u = unit(sub(E, A));
      k.put('6589', 71, ...add(mulS(A, M), mulS(u, 17)), facing([1, 0, 0], cross(mulS(u, -1), [1, 0, 0])));
    });
  });
}
/** axle across x through a pivot, with the bushes that keep it there; `at` are their places, `half` half the length of the axle */
export function crossAxle(k: Tech, name: string, p: V3, half: number, at: number[]) {
  k.body(name, () => {
    k.rod(add(p, [-half, 0, 0]), add(p, [half, 0, 0]));
    for (const x of at) k.collar(add(p, [x, 0, 0]), 'x');
  });
}

/** frame of a boom: u goes forward and v up; its pivot lies at u = -1, v = -1 */
export const bp = (x: number, u: number, v: number): V3 => [x, -v - 1, -u - 1];
const EYE1 = bp(0, 6, -3);
/**
 * Foot of a boom on the deck, with the actuator that raises it. It is built with the actuator drawn out, so the boom is up, or
 * drawn in, and then the boom is level. `draw` works in the frame of `bp` and must put a beam at x = ± 2 with holes at u = 5 to 7,
 * v = -1.
 */
export function boomFoot(k: Tech, c: Paint, y: number, name: string, up: boolean, draw: () => void) {
  const P: V3 = [0, y - 4, -5],
    A: V3 = [0, y, -6];
  k.body('deck', () =>
    k.group('Boom mount', () => {
      for (const s of [-1, 1]) {
        k.bar([s * 2, y, -7], [s * 2, y, -5], 'x', c.frame);
        k.ell([s * 3, y, -5], '-y', '-z', c.frame);
      }
      k.engine('M', [5, y, -6], 'x', '-y', { name, mode: 'speed', speed: 1, pos: 'boom', invert: true });
    }),
  );
  const beta = up ? reachAngle(P, A, EYE1, 9, 42) : reachAngle(P, A, EYE1, 6, 0);
  pivotRam(k, name, A, add(P, tilted(EYE1, beta)));
  k.group(name, () => {
    crossAxle(k, 'boom pivot', P, 3, [-1, 1]);
    k.tilt(P, beta, () => {
      k.body('boom', () => {
        for (const s of [-1, 1]) k.tee(bp(s * 3, 6, -1), 'y', 'z', c.accent);
      });
      crossAxle(k, 'boom eye', EYE1, 3, [-2, -1, 1, 2]);
      draw();
    });
  });
  return { P, beta };
}

/**
 * Digging arm: boom, stick and bucket, each moved by a linear actuator with its own motor. The motors of stick and bucket lie in
 * line with their actuators and turn them through a universal joint that sits exactly in the pivot. The machine is built with
 * boom and stick actuators drawn out, so that the bucket hangs clear of the ground and the joint of the stick is straight.
 * `y` is the deck, whose front holes lie at z = -3.
 */
export function diggingArm(k: Tech, c: Paint, y: number, tool: 'bucket' | 'gripper' = 'bucket') {
  boomFoot(k, c, y, 'Boom', true, () => {
    k.body('boom', () => {
      for (const s of [-1, 1]) {
        k.bar(bp(s * 2, -1, -1), bp(s * 2, 9, -1), 'x', c.main);
        k.bar(bp(s * 2, 1, 1), bp(s * 2, 9, 1), 'x', c.main);
        k.bar(bp(s * 2, 10, 1), bp(s * 2, 10, -3), 'x', c.main);
        k.bar(bp(s * 2, 12, -3), bp(s * 2, 18, -3), 'x', c.main);
        // corner plates that tie the upright to the rear beams and to the nose
        k.part('32140', c.main, bp(s * 3, 7, 1), 'y', 'x');
        k.ell(bp(s * 3, 10, -3), '-z', '-y', c.main);
      }
      k.engine('L', bp(0, 8, 0), 'z', '-y', { name: 'Stick', mode: 'speed', speed: 1, pos: 'stick' });
    });
    stick(k, c, tool);
  });
}
function stick(k: Tech, c: Paint, tool: 'bucket' | 'gripper') {
  const Q = bp(0, 18, -3),
    A2 = bp(0, 10, 0);
  // stick, in its own frame: z runs along it towards the machine, w to its front; its pivot is at z = 0, w = -1
  const sp = (x: number, z: number, w: number): V3 => [x, -w - 1, z];
  const gamma = reachAngle(Q, A2, sp(0, 3, 0), 9, -90);
  k.group('Stick', () => {
    k.body('stick shaft', () => {
      k.rod(bp(0, 8, 0), bp(0, 9, 0));
      k.part('61903', 71, A2);
    });
    k.body('stick actuator', () => k.ram('small', A2, bp(0, 19, 0)));
    k.body('stick actuator pins', () => {
      // long pins: they also hold the corner plates to the upright
      for (const s of [-1, 1]) k.part('32556', 71, add(A2, [s * 2, 0, 0]));
    });
    k.body('stick pivot', () => {
      k.rod(add(Q, [-2, 0, 0]), add(Q, [2, 0, 0]));
      k.collar(Q, 'x');
    });
  });
  k.tilt(Q, gamma, () => {
    k.group('Stick', () => {
      k.body('stick', () => {
        for (const s of [-1, 1]) {
          k.bar(sp(s, 3, 0), sp(s, -11, 0), 'x', c.main);
          k.bar(sp(s, 1, -1), sp(s, -3, -1), 'x', c.main);
          k.bar(sp(0, s, -1), sp(0, s, 0), 'x', c.main);
          k.bar(sp(s, -3, 1), sp(s, -5, 1), 'x', c.main);
          k.ell(sp(s * 2, -5, 0), '-z', '-y', c.main);
        }
        k.aitch(sp(0, -3, 0), 'y', 'z', c.frame);
        k.bar(sp(0, -7, 0), sp(0, -9, 0), 'x', c.frame);
        k.engine('M', sp(0, -2, 2), 'z', '-y', {
          name: tool === 'bucket' ? 'Bucket' : 'Gripper',
          mode: 'speed',
          speed: 1,
          pos: 'aux1',
          invert: true,
        });
      });
      k.body('stick eye', () => k.part('6558', 1, sp(0, 3, 0)));
    });
    const name = tool === 'bucket' ? 'Bucket' : 'Gripper';
    k.group(name, () => {
      const A3 = sp(0, -5, 2),
        B = sp(0, -11, 0),
        R = sp(0, -11, 2);
      k.body('tool shaft', () => {
        k.rod(sp(0, -2, 2), sp(0, -4, 2));
        k.part('61903', 71, A3);
      });
      k.body('tool actuator', () => k.ram('small', A3, R));
      k.body('tool actuator pins', () => {
        for (const s of [-1, 1]) k.part('3673', 71, add(A3, [s * 1.5, 0, 0]));
      });
      if (tool === 'bucket') {
        k.body('tool', () => k.part('2951', c.main, R, '-x', '-y'));
        crossAxle(k, 'tool pivot', B, 2.5, [-2.5, 0, 2.5]);
        crossAxle(k, 'tool eye', R, 2.5, [-2.5, -1, 1, 2.5]);
      } else {
        // the outer fingers belong to the stick, the inner ones close against them
        for (const s of [-1, 1]) {
          k.body('stick', () => {
            k.tee(sp(s * 3, -8, 0), 'y', 'z', c.frame);
            k.ell(sp(s * 2, -8, -3), '-z', '-y', c.accent);
            k.bar(sp(s * 3, -11, -3), sp(s * 3, -15, -3), 'x', c.accent);
          });
          k.body('tool', () => k.ell(sp(s * 2, -11, 0), '-z', '-y', c.accent));
        }
        crossAxle(k, 'tool pivot', B, 3, [-3, 0, 3]);
        crossAxle(k, 'tool eye', R, 3, [-3, -1, 1, 3]);
      }
    });
  });
}

/** What rides on the deck of a digger: side beams, the battery box as a counterweight, bonnet panels and the driver's cab. `on` is the body it is pinned to. */
export function superstructure(k: Tech, c: Paint, y: number, on = 'deck') {
  k.body(on, () => {
    k.group('Battery', () => {
      k.bar([5, y, -1], [5, y, 3], 'x', c.frame);
      k.bar([6, y, -4], [6, y, 10], 'x', c.frame);
      k.bar([-5, y, -4], [-5, y, 4], 'x', c.frame);
      k.bar([-6, y, -6], [-6, y, 0], 'x', c.frame);
      k.bar([-6, y, 1], [-6, y, 11], 'x', c.frame);
      k.part('58119', 72, [0, y - 2, 9]);
      for (const s of [-1, 1]) k.bar([s * 5, y - 3, 11], [s * 5, y - 1, 11], 'z', c.frame);
      for (const h of [1, 2, 3]) k.bar([-5, y - h, 12], [5, y - h, 12], 'z', h === 2 ? c.accent : c.main);
    });
    k.group('Bonnet', () => {
      for (const s of [-1, 1]) k.part('15458', c.main, [s * 7, y - 1, 5], 'z', 'x');
    });
    k.group('Cab', () => cab(k, c, [-9, y, -4]));
  });
}
/** cab of 5 x 5 modules; p is the middle of its floor, whose side holes lie at z = -2 and 2 from there */
export function cab(k: Tech, c: Paint, [x, y, z]: V3) {
  for (const s of [-1, 1]) k.frameOf('5x7', [x + s * 2, y - 3, z], 'y', 'x', c.main);
  for (const h of [1, 5]) for (const o of [-3, 3]) k.bar([x - 2, y - h, z + o], [x + 2, y - h, z + o], 'z', h === 1 ? c.main : c.frame);
  for (const o of [-1, 0, 1]) k.bar([x - 2, y - 7, z + o], [x + 2, y - 7, z + o], 'y', c.main);
}

/**
 * Boom of a crane in three sections, with a hook that hangs from its tip and swings freely. Two beams above each other and
 * straight links between them would fold like a parallelogram, so bent beams tie the rows together.
 */
export function craneBoom(k: Tech, c: Paint, y: number) {
  const tip = bp(0, 34, -1);
  const { P, beta } = boomFoot(k, c, y, 'Boom', true, () =>
    k.body('boom', () => {
      for (const s of [-1, 1]) {
        k.bar(bp(s * 2, -1, -1), bp(s * 2, 13, -1), 'x', c.main);
        k.bar(bp(s * 2, 1, 1), bp(s * 2, 13, 1), 'x', c.main);
        k.bar(bp(s * 3, 2, -1), bp(s * 3, 2, 1), 'x', c.frame);
        k.ell(bp(s * 3, 12, -1), 'z', '-y', c.frame);
        k.bar(bp(s, 9, -1), bp(s, 23, -1), 'x', c.main);
        k.bar(bp(s, 9, 1), bp(s, 19, 1), 'x', c.main);
      }
      k.ell(bp(0, 10, -1), '-z', '-y', c.frame);
      k.ell(bp(0, 19, -1), 'z', '-y', c.frame);
      k.bar(bp(0, 20, -1), tip, 'x', c.main);
    }),
  );
  const T = add(P, tilted(tip, beta)),
    low = add(T, [0, 8, 0]);
  k.group('Hook', () => {
    k.body('hook', () => {
      for (const s of [-1, 1]) k.bar(add(T, [s, 0, 0]), add(low, [s, 0, 0]), 'x', c.frame);
    });
    k.body('hook end', () => k.part('32551', c.accent, low, '-z', 'y'));
    k.body('hook pin', () => k.part('32556', 71, T));
    k.body('hook block', () => k.part('32556', 71, low));
  });
}

/** Gun that is raised by an actuator, side skirts for the tracks, and armour around the turret. */
export function gunTurret(k: Tech, c: Paint, y: number, tracks = true) {
  boomFoot(k, c, y, 'Gun', false, () =>
    k.body('boom', () => {
      for (const s of [-1, 1]) {
        k.bar(bp(s * 2, -1, -1), bp(s * 2, 7, -1), 'x', c.frame);
        k.bar(bp(s, 1, -1), bp(s, 15, -1), 'x', c.frame);
        k.bar(bp(s, 23, -1), bp(s, 25, -1), 'x', c.main);
      }
      k.bar(bp(0, 11, -1), bp(0, 25, -1), 'x', c.frame);
    }),
  );
  k.body('deck', () => {
    batteryPack(k, c, y);
    k.group('Armour', () => {
      for (const s of [-1, 1]) k.part('64782', c.main, [s * 7, y - 2, 5], 'z', 'x');
    });
  });
  if (tracks) skirts(k, c);
}
/** panels in front of the upper run of both tracks */
export function skirts(k: Tech, c: Paint) {
  k.body('base', () =>
    k.group('Skirts', () => {
      for (const s of [-1, 1]) for (const z of [-6, 6]) k.part('15458', c.main, [s * 11, -1, z], 'z', 'x');
    }),
  );
}
/** side beams on both sides of the deck with the battery box across them, a counterweight for whatever is in front */
function batteryPack(k: Tech, c: Paint, y: number) {
  k.group('Battery', () => {
    for (const s of [-1, 1]) {
      k.bar([s * 5, y, -1], [s * 5, y, 3], 'x', c.frame);
      k.bar([s * 6, y, -4], [s * 6, y, 10], 'x', c.frame);
      k.bar([s * 5, y - 3, 11], [s * 5, y - 1, 11], 'z', c.frame);
    }
    k.part('58119', 72, [0, y - 2, 9]);
    for (const h of [1, 2, 3]) k.bar([-5, y - h, 12], [5, y - h, 12], 'z', h === 2 ? c.accent : c.main);
  });
}

/** Deck of a machine that does not turn on its tracks: it stands on the base with four posts. Returns its height. */
export function fixedDeck(k: Tech, c: Paint) {
  const y = -5;
  k.body('base', () =>
    k.group('Platform', () => {
      for (const s of [-1, 1]) {
        for (const z of [-3, 3]) {
          for (const o of [-1, 1]) k.part('15100', 0, [s * 3, -1, z + o], 'y', 'x');
          k.tee([s * 4, -1, z], '-y', 'z', c.frame);
          k.bar([s * 3, -1, z], [s * 3, y, z], 'x', c.frame);
        }
        k.bar([s * 4, y, -10], [s * 4, y, 4], 'x', c.main);
      }
      k.frameOf('5x11', [0, y, 1], 'z', 'y', c.frame);
    }),
  );
  return { y };
}
/**
 * Blade in front of the tracks on two push arms, raised and lowered by an actuator that stands almost upright, so that it lifts
 * with nearly its whole force. `y` is the deck.
 */
export function dozerBlade(k: Tech, c: Paint, y: number) {
  const O: V3 = [0, 0, -2],
    A: V3 = [0, y - 2, -8],
    // in the frame of the arms, whose origin is O
    E: V3 = [0, 1, -11],
    z = -13;
  k.body('base', () =>
    k.group('Blade', () => {
      for (const s of [-1, 1]) {
        for (const x of [2, 3]) k.ell([s * x, y, -8], '-y', 'z', c.frame);
        k.bar([s * 4, y - 3, -8], [s * 4, y - 1, -8], 'x', c.frame);
      }
      k.engine('M', [5, y - 2, -8], 'x', '-z', { name: 'Blade', mode: 'speed', speed: 1, pos: 'boom' });
    }),
  );
  const a = reachAngle(O, A, E, 9, 0);
  pivotRam(k, 'Blade', A, add(O, tilted(E, a)));
  k.group('Blade', () =>
    k.tilt(O, a, () => {
      k.body('blade', () => {
        for (const s of [-1, 1]) {
          k.bar([s * 11, 0, 1], [s * 11, 0, -11], 'x', c.frame);
          k.ell([s * 12, 0, z], 'z', 'y', c.frame);
          k.tee([s, 1, z], 'z', 'y', c.frame);
          for (const x of [2, 11]) k.aitch([s * x, 1, z], 'y', 'z', c.frame);
          k.part('64782', c.accent, [s * 6, 1, z - 1], 'x', 'z');
        }
        // both halves are tied together behind the panels as well
        for (const h of [-1, 3]) k.bar([-3, h, z + 1], [3, h, z + 1], 'z', c.frame);
        k.bar([0, -1, z], [0, 3, z], 'z', c.accent);
      });
      crossAxle(k, 'blade eye', E, 2, [-2, 2]);
      for (const s of [-1, 1]) k.body(`blade pivot ${s}`, () => k.part('32556', 71, [s * 10, 0, 0]));
    }),
  );
}

/** Head of a robot: a neck of two beams on the battery box, a face of four beams, and two round eyes that look forward. */
export function robotHead(k: Tech, c: Paint, y: number) {
  k.body('deck', () =>
    k.group('Head', () => {
      for (const s of [-1, 1]) k.bar([s, y - 11, 13], [s, y - 1, 13], 'z', c.frame);
      for (const h of [8, 9, 10, 11]) k.bar([-4, y - h, 12], [4, y - h, 12], 'z', h === 9 || h === 10 ? c.main : c.accent);
      for (const s of [-1, 1]) {
        k.part('43093', 1, [s * 3, y - 9, 11.5], '-z', 'y');
        k.part('4185', 15, [s * 3, y - 9, 11], 'x', 'y');
      }
    }),
  );
}

/** Base that stands still on feet far to both sides, for an arm that reaches out to any side. */
/** Stand with four feet; the wide one reaches farther to the front and to the back, for what stands high. */
export function standBase(k: Tech, c: Paint, wide = false) {
  k.body('base', () =>
    k.group('Stand', () => {
      k.frameOf('7x11', [0, 0, 1], 'z', 'y', c.frame);
      for (const z of [-4, 6]) {
        k.bar([-3, 1, z], [3, 1, z], 'y', c.frame);
        for (const s of [-1, 1]) k.bar([s * 4, 1, z], [s * 14, 1, z], 'y', c.main);
        k.bar([-7, 2, z], [7, 2, z], 'y', c.frame);
      }
      for (const s of [-1, 1]) {
        k.bar([s * 13, 2, -6], [s * 13, 2, 8], 'y', c.main);
        if (wide)
          for (const [a, b] of [
            [-15, -1],
            [3, 17],
          ])
            k.bar([s * 13, 3, a], [s * 13, 3, b], 'y', c.frame);
      }
    }),
  );
  return { ground: wide ? 3.5 : 2.5 };
}
/** battery box behind an arm, as its counterweight */
export function armBattery(k: Tech, c: Paint, y: number) {
  k.body('deck', () => batteryPack(k, c, y));
}
