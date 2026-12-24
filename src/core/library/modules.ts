/**
 * Mechanisms of LEGO Technic to use again, all without studs and all with their own pins: chassis, axles, gears, engines, motor
 * mounts, pneumatics and arms. They are made by the functions of the machine designs, so a module moves as it does in a machine.
 */
import type { V3 } from '../math.ts';
import { turn, X, Y, Z } from '../ai/kit.ts';
import * as M from '../ai/machines.ts';
import { dirOf, facing, MOD, type Tech } from '../ai/studless.ts';
import { ROCK, SHOCKS, solidAxle, wishboneAxle } from '../ai/technic.ts';
import { carBase } from '../ai/wheeled.ts';
import { engine, gearbox, pumpjack } from '../ai/works.ts';

export type ModuleKind = 'chassis' | 'suspension' | 'steering' | 'differential' | 'gears' | 'motor' | 'engine' | 'air' | 'turning' | 'arm';
export interface Module {
  id: string;
  kind: ModuleKind;
  name: string;
  /** what it does and how */ about: string;
  make: (k: Tech) => void;
}
const PAINT: M.Paint = { main: 14, frame: 0, accent: 4 };
const both = (f: (s: number) => void) => [-1, 1].forEach(f);
const XN: V3 = [-1, 0, 0],
  ZN: V3 = [0, 0, -1];

/** two rails over an axle; its towers carry them */
function rails(k: Tech, from: number, to: number) {
  k.body('chassis', () => k.group('Rails', () => both(s => void k.bar([s * 2, -4, from], [s * 2, -4, to], 'x', PAINT.frame))));
}
function axle(k: Tech, name: string, f: () => void, own = ['73507', '64179']) {
  k.group(name, () => k.adopt('chassis', own, f));
}
/** the servo that turns the wheels of a wishbone axle at the origin */
const servo = (k: Tech) =>
  k.body('chassis', () =>
    k.group('Steering', () =>
      k.motor('servo', [0, -80, 2.5 * MOD], Z, 0, { name: 'Steering', mode: 'servo', speed: 0.2, pos: 'turn', invert: true }),
    ),
  );

/** cylinder or actuator below a lever, on a frame with a bracket at both ends */
function lifter(k: Tech, name: string, draw: () => void) {
  k.body('base', () =>
    k.group('Base', () => {
      k.frameOf('7x11', [0, 0, 0], 'z', 'y', PAINT.frame);
      both(s => {
        k.ell([s * 4, 0, -4], '-y', 'z', PAINT.frame);
        k.ell([s * 4, 0, 4], '-y', '-z', PAINT.frame);
      });
    }),
  );
  k.group(name, () => {
    draw();
    k.body('hinge', () => {
      k.rod([-4, -4, 4], [4, -4, 4]);
      both(s => k.collar([s * 3, -4, 4], 'x'));
    });
  });
}

export const MODULES: Module[] = [
  {
    id: 'tech-4x4',
    kind: 'chassis',
    name: 'Studless chassis, four-wheel drive',
    about:
      'Beams and frames without a single stud. Double wishbones on every wheel, two differentials, one motor, and a servo that steers.',
    make: k => void carBase(k, PAINT, { drive: 'all' }),
  },
  {
    id: 'tech-rear',
    kind: 'chassis',
    name: 'Studless low chassis, rear-wheel drive',
    about: 'For supercars and race cars: low towers, road tyres, double wishbones all round, and a differential behind.',
    make: k => void carBase(k, PAINT, { drive: 'rear', low: true }),
  },
  {
    id: 'tech-truck',
    kind: 'chassis',
    name: 'Studless truck chassis with a swinging rear axle',
    about: 'The solid rear axle swings around its middle, so all wheels stay on the ground. In front double wishbones. Four-wheel drive.',
    make: k => void carBase(k, PAINT, { drive: 'all', solid: true }),
  },
  {
    id: 'tech-tracks',
    kind: 'chassis',
    name: 'Tracked undercarriage with two motors',
    about: 'Each track has its own motor, so it drives, turns, and turns on the spot. The frame in the middle carries what you put on it.',
    make: k => void M.trackedBase(k, PAINT),
  },
  {
    id: 'tech-axle-steer',
    kind: 'steering',
    name: 'Steered front axle with a servo',
    about: 'Double wishbones, tie rods, and a servo that moves them through 12 to 20 teeth. The wheels turn freely.',
    make: k => {
      axle(k, 'Front axle', () => void wishboneAxle(k, { drive: false, steer: true }));
      rails(k, -2, 8);
      servo(k);
    },
  },
  {
    id: 'tech-axle-steer-drive',
    kind: 'steering',
    name: 'Steered and driven front axle',
    about:
      'The same axle with a differential and universal joints: the wheels steer and pull at once. The drive shaft comes in from behind.',
    make: k => {
      axle(k, 'Front axle', () => {
        wishboneAxle(k, { drive: true, steer: true });
        k.axle(5, [0, 0, 74], Z);
        k.bush([0, 0, 80], Z);
      });
      rails(k, -2, 8);
      servo(k);
    },
  },
  {
    id: 'tech-axle-rear',
    kind: 'suspension',
    name: 'Driven rear axle on double wishbones',
    about: 'Differential in a 5 x 7 frame, universal joints to the wheels, and two rails that take the load.',
    make: k => {
      axle(k, 'Rear axle', () => {
        wishboneAxle(k, { drive: true, steer: false });
        k.axle(5, [0, 0, 74], Z);
        k.bush([0, 0, 80], Z);
      });
      rails(k, -2, 8);
    },
  },
  {
    id: 'tech-axle-soft',
    kind: 'suspension',
    name: 'Free-running axle with soft springs',
    about: 'Double wishbones with the softest shock absorbers, for light models. The wheels are neither driven nor steered.',
    make: k => {
      axle(k, 'Rear axle', () => void wishboneAxle(k, { drive: false, steer: false, shock: SHOCKS.soft }));
      rails(k, -2, 8);
    },
  },
  {
    id: 'tech-axle-solid',
    kind: 'suspension',
    name: 'Solid axle that swings around its middle',
    about: 'Three frames in one line make a stiff bridge. It hangs on a pin in front and on its drive shaft behind.',
    make: k => {
      axle(
        k,
        'Rear axle',
        () => {
          solidAxle(k, { drive: true, spec: ROCK, wide: true });
          k.axle(8, [0, 0, 110], Z);
          k.bush([0, 0, 120], Z);
        },
        [],
      );
      k.body('chassis', () =>
        k.group('Rails', () =>
          both(s => {
            k.bar([s * 2, -4, -7], [s * 2, -4, 7], 'x', PAINT.frame);
            k.bar([s * 3, -4, -7], [s * 3, -4, 7], 'x', PAINT.frame);
          }),
        ),
      );
    },
  },
  {
    id: 'tech-diff',
    kind: 'differential',
    name: 'Differential with a motor in one frame',
    about:
      'The motor turns the cage of the differential through 20 to 28 teeth. The two half shafts may turn at different speeds, as the wheels of a car do in a bend.',
    make: k => {
      k.body('chassis', () =>
        k.group('Housing', () => {
          k.frameOf('5x7', [0, 0, 0], 'z', 'y', PAINT.frame);
          k.engine('L', [0, 0, 4], 'z', '-y', { name: 'Drive', mode: 'speed', speed: 1, pos: 'drive' });
        }),
      );
      k.group('Differential', () =>
        k.body('~differential', () => {
          k.put('62821', 71, 0, 0, 0, facing(ZN, Y));
          k.put('6589', 19, 0, -17, 0, turn(Z, Y));
          both(s => {
            k.put('6589', 19, s * 17, 0, 0, turn(Z, s > 0 ? XN : X));
            k.axle(5, [s * 60, 0, 0], X);
            k.bush([s * 70, 0, 0], X);
          });
          k.put('32198', 19, 0, 0, 33, turn(Z, ZN));
          k.bush([0, 0, 45], Z, true);
          k.axle(3, [0, 0, 60], Z);
        }),
      );
    },
  },
  {
    id: 'tech-gearbox',
    kind: 'gears',
    name: 'Gearbox with three speeds',
    about:
      'Two driving rings slide on their shafts and take hold of one loose gear or the other: 0.6, 1 and 1.67 turns of the output for one turn in.',
    make: k => gearbox(k, PAINT),
  },
  {
    id: 'tech-worm',
    kind: 'gears',
    name: 'Worm gear with a motor, 24 to 1',
    about:
      'Very slow and very strong. The worm turns the gear, but the gear cannot turn the worm, so a load stays where it is with the motor off.',
    make: k => {
      k.body('chassis', () => {
        k.group('Housing', () => {
          k.frameOf('5x7', [0, 0, 0], 'z', 'y', PAINT.frame);
          both(s => {
            k.bar([s * 3, 0, -2], [s * 3, 0, 2], 'x', PAINT.frame);
            k.tee([s * 4, 0, 0], '-y', 'z', PAINT.main);
          });
        });
        k.group('Motor', () => k.engine('M', [0, 0, 4], 'z', '-y', { name: 'Motor', mode: 'speed', speed: 1, pos: 'boom' }));
      });
      k.group('Worm gear', () => {
        k.body('worm shaft', () => {
          k.rod([0, 0, -3], [0, 0, 4]);
          k.worm([0, 0, 0], Z);
          k.collar([0, 0, 2], 'z');
        });
        k.body('output', () => {
          k.rod([-4, -2, 0], [5, -2, 0]);
          k.gear(24, [0, -2 * MOD, 0], X);
          both(s => k.collar([s * 3, -2, 0], 'x'));
        });
      });
    },
  },
  {
    id: 'tech-reduction',
    kind: 'motor',
    name: 'Motor mount with a reduction of 3 to 1',
    about:
      'The motor is held by four pins and turns the output shaft through 8 to 24 teeth: a third of the speed with three times the force.',
    make: k => {
      k.body('chassis', () => {
        k.group('Housing', () => {
          k.frameOf('5x7', [0, 0, 0], 'z', 'y', PAINT.frame);
          both(s => k.tee([0, 0, s * 4], '-y', 'x', PAINT.main));
        });
        k.group('Motor', () => k.engine('M', [0, 0, 5], 'z', '-y', { name: 'Motor', mode: 'speed', speed: 1, pos: 'drive' }));
      });
      k.group('Gears', () => {
        k.body('motor shaft', () => {
          k.rod([0, 0, -4], [0, 0, 5]);
          k.gear(8, [0, 0, 0], Z);
          both(s => k.collar([0, 0, s * 2], 'z'));
        });
        k.body('output', () => {
          k.rod([0, -2, -7], [0, -2, 4]);
          k.gear(24, [0, -2 * MOD, 0], Z);
          both(s => k.collar([0, -2, s * 3], 'z'));
        });
      });
    },
  },
  {
    id: 'tech-engine',
    kind: 'engine',
    name: 'Four-cylinder engine with moving pistons',
    about: 'A crankshaft of five webs moves four pistons. A motor turns it on the stand; without the motor any shaft can.',
    make: k => engine(k, PAINT),
  },
  {
    id: 'tech-air',
    kind: 'air',
    name: 'Lever with a pneumatic cylinder',
    about:
      'The cylinder pushes the lever up by about 75 degrees and pulls it down again. The hand pump beside it gives the air. Hoses and the switch are for you to lay: they bend, and this program has rigid parts only.',
    make: k =>
      lifter(k, 'Lever', () => {
        k.body('foot', () => {
          k.rod([-4, -2, -4], [4, -2, -4]);
          both(s => k.collar([s * 2, -2, -4], 'x'));
        });
        k.body('cylinder', () => {
          k.put('2793c01-f1', 71, 0, -2 * MOD, -4 * MOD, facing(dirOf('x'), dirOf('-z')));
          k.controls.push({ name: 'Cylinder', mode: 'speed', speed: 1, pos: 'boom', index: k.items.length - 1 });
        });
        k.body('lever', () => both(s => k.ell([s * 2, -4, 2], 'z', 'y', PAINT.main)));
        k.body('eye', () => k.rod([-2, -2, 2], [2, -2, 2]));
        k.body('base', () => k.group('Pump', () => k.put('2797c01-f2', 14, 5.5 * MOD, -1 * MOD, -4 * MOD, facing(X, Y))));
      }),
  },
  {
    id: 'tech-pump',
    kind: 'arm',
    name: 'Crank with a rocking beam',
    about: 'Turns the rotation of a motor into a motion up and down: 8 to 40 teeth, a crank and a connecting beam, as in an oil pump.',
    make: k => pumpjack(k, PAINT),
  },
  {
    id: 'tech-turntable',
    kind: 'turning',
    name: 'Turntable with a motor on a stand',
    about: 'A large turntable carries a frame of 7 x 11. The motor sits on the turning side and walks around the ring with its gear.',
    make: k => {
      M.standBase(k, PAINT);
      M.slewingDeck(k, PAINT);
    },
  },
  {
    id: 'tech-digger',
    kind: 'arm',
    name: 'Digging arm on a turntable',
    about: 'Boom, stick and bucket, each with a linear actuator and its own motor. The screw in the actuator holds the load by itself.',
    make: k => {
      M.standBase(k, PAINT);
      const { y } = M.slewingDeck(k, PAINT);
      M.diggingArm(k, PAINT, y);
      M.armBattery(k, PAINT, y);
    },
  },
  {
    id: 'tech-gripper',
    kind: 'arm',
    name: 'Mechanical arm with a gripper',
    about: 'The same arm with a gripper that closes on what it takes hold of.',
    make: k => {
      M.standBase(k, PAINT);
      const { y } = M.slewingDeck(k, PAINT);
      M.diggingArm(k, PAINT, y, 'gripper');
      M.armBattery(k, PAINT, y);
    },
  },
];
