/**
 * The engineers. Each looks at the same first draft, decides what belongs to its field, and says why. They only calculate; what they
 * expect is tried out afterwards. Whatever the request laid down stays, everything else is theirs to choose.
 */
import { CAR_SPEEDS, PAIRS, type Pair } from '../ai/wheeled.ts';
import type { Design } from '../ai/design.ts';
import { BUMP_STEER, turnRadius } from '../ai/technic.ts';
import { SIX } from '../ai/works.ts';
import { notTechnic } from '../parts/technic.ts';
import type { PartsLibrary } from '../parts/library.ts';
import { ASPHALT, TYRE_GRIP } from '../sim/grip.ts';
import type { Facts } from './facts.ts';
import { text, type Aims, type Decision, type Option } from './team.ts';

const { one, whole, pct } = text;
const DEG = 180 / Math.PI;
export interface Brief {
  design: Design;
  aims: Aims;
  /** parts of the design that the request laid down */ fixed: Set<string>;
  facts: Facts;
  lib: PartsLibrary;
  /** the design is final: explain it, and choose nothing any more */ decided?: boolean;
}
export interface Advice {
  decision: Decision;
  /** what the engineer would change */ change?: Partial<Design>;
}

// ---- chassis ------------------------------------------------------------------------------------
export function designChassis({ design: d, facts: f }: Brief): Advice {
  const say = (choice: string, why: string[], note: string): Advice => ({
    decision: { agent: 'chassis', topic: 'Chassis and frame', choice, why, basis: 'calculated', note },
  });
  const tip = f.report.stability;
  const stands = tip?.stable
    ? [`Its centre of mass is ${one(tip.height)} cm high, so it would tip over only beyond ${whole(tip.tip)}°.`]
    : [];
  const frames = `${f.frames} closed frames keep it square. Unlike beams on pins, a closed frame cannot be pushed out of shape.`;
  switch (d.base) {
    case 'wheels':
      return say(
        d.tandem ? 'Two rails between three axles' : 'Two rails between the axles',
        [
          'Each axle hangs in its own closed frame. Two double rails join these frames, so the chassis carries every load and the body only hangs on it.',
          frames,
          `The axles are ${one(f.wheelbase)} cm apart and the wheels ${one(f.track)} cm. A long wheelbase keeps it calm when it climbs and brakes.`,
          ...stands,
        ],
        'frame-core',
      );
    case 'tracks':
      return say(
        'Frame between two track units',
        ['Each track is a unit of its own with its motor inside. The frame between them carries the upper part.', frames, ...stands],
        'track-motors',
      );
    case 'stand':
      return say(
        'Stand with wide feet',
        ['The feet reach farther out than the arm is heavy, so it needs no weights.', frames, ...stands],
        'counterweight',
      );
    case 'tower':
      return say(
        `Lattice tower of ${d.storeys} storeys`,
        [
          'Every storey is a box of closed frames. The frames across bridge each joint of the walls, so no joint has to resist bending alone.',
          frames,
          ...stands,
        ],
        'frame-core',
      );
    case 'bridge':
      return say(
        `Bridge of ${d.bays} bays`,
        [
          'The walls carry the load as tall beams. Walls and road are shifted against each other, so a joint never lies over a joint.',
          'No way between two piers is longer than four bays, because the bending grows with the square of the length.',
          frames,
        ],
        'long-chain',
      );
    case 'line':
      return say(
        d.stations === 1 ? 'One station on one frame' : `${d.stations} equal stations on one frame`,
        ['Every station is complete in itself. That way one can be tested alone and then repeated.', frames, ...stands],
        'frame-core',
      );
    case 'motorcycle':
      return say(
        'Two frames side by side',
        ['The wheels run between two equal frames, joined above the wheels and at the swing arm.', ...stands],
        'two-pins',
      );
    default:
      return say(
        'Frame around the shafts',
        ['Every shaft runs through both walls of the frame, so the gears cannot push it aside.', frames],
        'axle-support',
      );
  }
}

// ---- drive train ----------------------------------------------------------------------------------
/**
 * Steepest slope in degrees for which the driven wheels have grip; `h` height of the centre of mass, `L` wheelbase, cm.
 * `twist` belongs to a driven axle that swings: the shaft that turns its wheels also tilts it, and takes this share of its pushing
 * force as weight off one wheel. The body leans the other way on the front axle. A differential gives both wheels only as much
 * as the one with less grip can take.
 */
export function gripSlope(drive: 'all' | 'rear' | 'front', rearShare: number, h: number, L: number, mu: number, twist = 0): number {
  if (drive === 'all' && !twist) return Math.atan(mu) * DEG;
  let best = 0;
  for (let a = 0; a < 60; a += 0.5) {
    const t = a / DEG;
    const back = Math.max(0, Math.min(1, rearShare + (h / L) * Math.tan(t)));
    const rear = drive === 'front' ? 0 : (mu * back) / (1 + 2 * twist * mu),
      front = drive === 'rear' ? 0 : Math.max(0, mu * (1 - back - 2 * twist * rear));
    if (rear + front >= Math.tan(t)) best = a;
  }
  return best;
}
/** what a pair of gears behind the motor makes of the machine */
function gearing(f: Facts, from: Pair, to: Pair) {
  const p = f.paths.find(x => x.wheels.length);
  if (!p) return null;
  const k = PAIRS[to][0] / PAIRS[to][1] / (PAIRS[from][0] / PAIRS[from][1]);
  const ratio = p.ratio * k,
    r = f.axles.find(a => a.driven)?.r ?? 4,
    weight = (f.report.mass / 1000) * 9.81;
  const pull = p.stall / ratio / r;
  return {
    ratio,
    speed: ((p.rpm * ratio) / 60) * 2 * Math.PI * r,
    pull,
    // half of the force at standstill, so that the motor still turns
    slope: Math.asin(Math.min(1, (pull * 0.5) / weight)) * DEG,
  };
}
const PAIR_NAMES: Record<Pair, string> = {
  slow: '12 to 36 teeth behind the motor',
  middle: '20 to 28 teeth behind the motor',
  fast: '24 to 24 teeth behind the motor',
};
/** what is lost in each mesh, bevel gear and joint; estimates from builders' measurements, and named as such */
export const LOSS = { spur: 0.05, bevel: 0.1, worm: 0.6, chain: 0.07, joint: 0.03 };
export const efficiency = (p: Facts['paths'][number]) => p.steps.reduce((e, s) => e * (1 - LOSS[s.kind]), 1) * (1 - LOSS.joint) ** p.joints;
export const wayOf = (p: Facts['paths'][number]) => p.steps.map(s => s.teeth.join(' : ')).join(', ');

/**
 * Learned from trials: on bumps of 1 cm the pins of the wishbones worked loose at 95 cm/s, and held at 70. So a car on wishbones that
 * is faster than this gets fewer points, and is tried out all the same when speed was asked for.
 */
export const SHAKEN = 85;
export function designDrive(b: Brief): Advice {
  const { design: d, facts: f, aims, fixed } = b;
  const main = f.paths.find(p => p.wheels.length);
  if (d.base === 'wheels' && main && f.axles.length > 1) {
    const h = f.report.stability?.height ?? 5,
      L = f.wheelbase;
    const total = f.axles.reduce((s, a) => s + a.load, 0);
    const back = 1 - f.axles[0].load / total;
    const names = { all: 'All wheels', rear: 'Rear wheels', front: 'Front wheels' };
    const last = main.steps.at(-1);
    const twist = d.rear === 'pendulum' && last ? (f.axles.at(-1)!.r * last.teeth[0]) / last.teeth[1] / f.track : 0;
    const drives = (['all', 'rear', 'front'] as const).map(k => {
      const slope = gripSlope(k, back, h, L, TYRE_GRIP * ASPHALT, twist);
      // the second differential and its shaft weigh about 30 g and cost power
      const score = Math.min(
        100,
        (slope / 45) * (60 * aims.rough + 40 * aims.load + 25) + (k === 'all' ? 0 : 45 * aims.speed + 8) + (k === 'rear' ? 6 : 0),
      );
      return { k, slope, score };
    });
    const best = [...drives].sort((x, y) => y.score - x.score)[0].k;
    const drive = b.decided || fixed.has('drive') || d.tandem ? d.drive! : best;
    const pairs = d.speeds
      ? []
      : (['slow', 'middle', 'fast'] as const).flatMap(k => {
          const g = gearing(f, d.pair ?? 'slow', k);
          if (!g) return [];
          const need = 10 + 18 * Math.max(aims.rough, aims.load);
          const loose = g.speed > SHAKEN;
          const score =
            50 +
            Math.min(0, g.slope - need) * 4 +
            (g.speed / 100) * 40 * aims.speed +
            Math.min(20, g.slope - need) * aims.load -
            (loose ? 14 : 0);
          return [{ k, ...g, loose, score: Math.max(0, Math.min(100, score)) }];
        });
    const pair = d.speeds
      ? undefined
      : b.decided || fixed.has('pair')
        ? (d.pair ?? 'slow')
        : ([...pairs].sort((x, y) => y.score - x.score)[0]?.k ?? 'slow');
    const chosen = pairs.find(p => p.k === pair);
    const slope = drives.find(x => x.k === drive)!.slope;
    const options: Option[] = [
      ...drives.map(x => ({
        name: `Drive: ${names[x.k].toLowerCase()}`,
        score: Math.round(x.score),
        figures: [`The tyres hold up to ${whole(x.slope)}°`],
        ...(x.k === drive ? { chosen: true as const } : {}),
      })),
      ...pairs.map(p => ({
        name: PAIR_NAMES[p.k],
        score: Math.round(p.score),
        figures: [
          `${whole(p.speed)} cm/s without load`,
          `${one(p.pull)} N of push`,
          p.slope >= slope ? 'More force than the tyres can hold' : `Strong enough for slopes of up to ${whole(p.slope)}°`,
          ...(p.loose ? ['At this speed bumps can pull joints apart'] : []),
        ],
        ...(p.k === pair ? { chosen: true as const } : {}),
      })),
    ];
    return {
      decision: {
        agent: 'drivetrain',
        topic: 'Drive train',
        choice: d.tandem && drive === 'rear' ? 'Drive: both rear axles' : `Drive: ${names[drive].toLowerCase()}`,
        why: [
          main.differentials
            ? `From the motor to the wheels: ${wayOf(main)}, then through a differential, which lets the outer wheel turn faster in a bend.`
            : `From the motor to the wheels: ${wayOf(main)}.`,
          `The rear wheels carry ${pct(back)} of the weight. Driven this way, the tyres hold on slopes of up to ${whole(slope)}° on asphalt.`,
          ...(twist && drive !== 'front'
            ? [
                'The shaft that drives the swinging axle also tries to tilt it. That takes weight off one wheel, so the tyres slip earlier than with wishbones.',
              ]
            : []),
          ...(drive === 'all' && Math.abs(f.axles[0].r / f.axles.at(-1)!.r - 1) > 0.03
            ? [
                'The front wheels are smaller than the rear ones and turn just as fast. So on firm ground the tyres always slip a little, which costs power.',
              ]
            : []),
          ...(chosen
            ? [
                `One turn of the wheels takes ${one(1 / chosen.ratio)} turns of the motor. That gives about ${whole(chosen.speed)} cm/s and ${one(chosen.pull)} N of push.`,
              ]
            : ['The gearbox decides how fast and how strong it is.']),
          `About ${pct(1 - efficiency(main))} of the power is lost in gears and joints. This is an estimate from typical losses.`,
          ...(main.joints
            ? ['Joints in the half shafts bend with the wheels, so the drive works however far the springs are pressed in.']
            : []),
        ],
        basis: 'calculated',
        options,
        note: drive === 'all' ? 'four-by-four' : drive === 'rear' ? 'rear-drive' : 'grip-weight',
      },
      change: { ...(drive !== d.drive ? { drive } : {}), ...(pair && pair !== d.pair ? { pair } : {}) },
    };
  }
  const list = f.paths.filter(p => p.steps.length || p.ratio);
  const why: string[] = [];
  if (d.base === 'tracks')
    why.push(
      'Two motors, one for each track: run at different speeds they steer, against each other they turn it on the spot. No steering gear is needed.',
    );
  if (f.m.rams.length)
    why.push(
      f.m.rams.length === 1
        ? 'One linear actuator moves the arms. A screw pushes the rod, so the arm stays where it is when the motor stops.'
        : `Linear actuators that move the arms: ${f.m.rams.length}. A screw pushes the rod, so the arm stays where it is when the motor stops.`,
    );
  const slew = list.find(p => p.steps.some(s => s.teeth[1] >= 56));
  if (slew)
    why.push(
      `A pair of ${slew.steps.find(s => s.teeth[1] >= 56)!.teeth.join(' : ')} teeth turns the platform slowly and with ${one(1 / slew.ratio)} times the torque of the motor.`,
    );
  if (d.base === 'line') why.push('The belt has its own motor, so it can stop while the arm works.');
  if (d.base === 'motorcycle') why.push('A chain leads from the motor to the rear wheel. It bridges the long way without a row of gears.');
  if (d.bench === 'engine')
    why.push('The motor turns the crankshaft, and the crankshaft moves the pistons. In a real engine it is the other way round.');
  if (d.bench === 'pumpjack') why.push('The motor is geared down five to one, so the crank turns slowly and strongly.');
  if (d.base === 'bridge') why.push('A bridge has no drive.');
  if (d.rig === 'lookout') why.push('A viewing tower has no drive.');
  const n = f.report.motors.length;
  return {
    decision: {
      agent: 'drivetrain',
      topic: 'Drives',
      choice: !n ? 'No motors' : n === 1 ? 'One motor with one task' : `Motors: ${n}, each with one task`,
      why: why.length ? why : ['Every motor turns one mechanism, so nothing has to be switched over.'],
      basis: 'checked',
      note: f.m.rams.length ? 'actuator' : d.base === 'tracks' ? 'track-motors' : 'ratio',
    },
  };
}

// ---- gearbox ----------------------------------------------------------------------------------------
const spread = (n: 3 | 4 | 5) => {
  const l = CAR_SPEEDS[n].map(x => x.ratio);
  return Math.max(...l) / Math.min(...l);
};
export function designGearbox({ design: d, fixed }: Brief): Advice | null {
  if (d.bench === 'gearbox' || d.bench === 'sixspeed') {
    const six = d.bench === 'sixspeed';
    const l = six ? SIX.map(x => x.ratio) : [3 / 5, 1, 5 / 3];
    return {
      decision: {
        agent: 'gearbox',
        topic: 'Gearbox',
        choice: six ? 'Six speeds with three driving rings' : 'Three speeds with two driving rings',
        why: [
          'All gears stay in mesh all the time. A driving ring locks one of them to its shaft, so changing does not grind any teeth.',
          `Turns of the output for one of the motor: ${l.map(x => one2(x)).join(', ')}.`,
          'The steps between neighbouring speeds are nearly equal, so none of them feels missing.',
        ],
        basis: 'calculated',
        note: 'gear-steps',
      },
    };
  }
  if (d.base !== 'wheels' || d.rig || !['super', 'race', 'suv', 'pickup', 'truck'].includes(d.body ?? '')) return null;
  const most = d.crab ? 3 : d.tandem ? 4 : 5;
  const options: Option[] = [
    { name: 'One fixed gear', figures: ['Least parts and least loss'], ...(d.speeds ? {} : { chosen: true as const }) },
    ...([3, 4, 5] as const).map(n => ({
      name: `${n} speeds`,
      figures: [
        `The highest is ${one(spread(n))} times as fast as the lowest`,
        ...(n > most ? ['No room beside the other assemblies'] : []),
      ],
      ...(d.speeds === n ? { chosen: true as const } : {}),
      ...(n > most ? { unbuilt: true as const } : {}),
    })),
    { name: 'Six speeds', figures: ['Only as a model of its own. It is longer than the room between the axles.'], unbuilt: true },
  ];
  return {
    decision: {
      agent: 'gearbox',
      topic: 'Gearbox',
      choice: d.speeds ? `${d.speeds} speeds, one lever` : 'One fixed gear',
      why: d.speeds
        ? [
            `The lowest speed is for climbing, the highest is ${one(spread(d.speeds))} times as fast.`,
            'All gears stay in mesh all the time. A driving ring locks one of them to its shaft, so changing does not grind any teeth.',
            'One lever moves all rings, so two speeds can never be engaged at once.',
            ...(d.auto ? ['The program watches how fast the motor turns and changes by itself. No mechanism in the model does this.'] : []),
          ]
        : [
            fixed.has('speeds')
              ? 'You did not want a gearbox.'
              : 'You did not ask for a gearbox. One pair of gears weighs less and loses less power. Say "add a gearbox" if you want one.',
          ],
      basis: 'calculated',
      options,
      note: d.speeds ? 'ring-gearbox' : 'ratio',
    },
  };
}
const one2 = (v: number) => v.toLocaleString('en', { maximumFractionDigits: 2 });

// ---- steering -----------------------------------------------------------------------------------------
export function designSteering({ design: d, facts: f }: Brief): Advice | null {
  if (d.base !== 'wheels') return null;
  const L = f.wheelbase;
  const front = whole(turnRadius(L, false)),
    all = whole(turnRadius(L, true));
  return {
    decision: {
      agent: 'chassis',
      topic: 'Steering',
      choice: d.crab ? 'All four wheels steer' : 'The front wheels steer',
      why: [
        'A servo motor swings two cranks through 12 and 20 teeth, and they push a beam to the side. Tie rods turn both wheels, and their levers point inwards, so the inner wheel turns farther.',
        d.crab
          ? `The rear wheels turn against the front ones. That shrinks the radius of the turning circle from about ${front} to ${all} cm.`
          : `It turns in a circle with a radius of about ${front} cm.`,
        'That is what the geometry gives. The tyres slip in a bend, so the circle that it really drives is larger. The steering trial in the simulation measures it.',
        `The tie rods lie almost parallel to the arms of the wishbones. A wheel turns by no more than ${one(BUMP_STEER)}° when its springs are pressed in completely.`,
      ],
      basis: 'calculated',
      note: d.crab ? 'four-wheel-steer' : 'ackermann',
      options: [
        {
          name: 'Front wheels',
          figures: [`Radius of about ${front} cm`],
          ...(d.crab ? {} : { chosen: true as const }),
        },
        {
          name: 'All four wheels',
          figures: [`Radius of about ${all} cm`, 'A second servo motor'],
          ...(d.crab ? { chosen: true as const } : {}),
        },
      ],
    },
  };
}

// ---- structure --------------------------------------------------------------------------------------------
export function checkStructure({ facts: f }: Brief): Advice {
  const r = f.report,
    s = r.strength,
    t = r.stability;
  return {
    decision: {
      agent: 'structure',
      topic: 'Strength and stability',
      choice:
        !s || s.worst * 3 < 1
          ? 'Strong enough with a reserve'
          : s.worst < 1
            ? 'It carries itself, but not much more'
            : 'It does not carry its own weight',
      why: [
        ...(s
          ? [
              `At rest the most loaded joint uses ${pct(s.worst)} of its strength, and ${pct(s.worst * 3)} when three times the weight comes down on it.`,
            ]
          : []),
        `${f.cs.length} joints hold ${f.ps.length} parts together, ${one((f.cs.length * 2) / Math.max(1, f.ps.length))} for each part.`,
        ...(t ? [t.stable ? `It tips over beyond ${whole(t.tip)}°.` : 'Its centre of mass lies outside the area it stands on.'] : []),
      ],
      basis: 'checked',
      note: 'cross-lock',
    },
  };
}

// ---- parts -------------------------------------------------------------------------------------------------
export function checkParts({ facts: f, lib }: Brief): Advice {
  const kinds = new Set(f.ps.map(p => p.def.id));
  const odd = notTechnic(kinds, lib);
  const clash = f.report.clashes.length,
    loose = f.report.pieces.length - 1;
  return {
    decision: {
      agent: 'parts',
      topic: 'Parts and joints',
      choice: odd.size || clash || loose ? 'There are faults in the joints' : 'Every part exists and every joint fits',
      why: [
        `${whole(f.ps.length)} parts of ${kinds.size} kinds, each of them in the parts database.`,
        odd.size ? `${odd.size} kinds are not LEGO Technic.` : 'Only LEGO Technic, no bricks or plates.',
        clash ? `${clash} pairs of parts take up the same space.` : 'No part takes up the space of another.',
        loose ? `${loose} pieces are not joined to the rest.` : 'All parts form one piece.',
      ],
      basis: 'checked',
      note: 'pin-kinds',
    },
  };
}
