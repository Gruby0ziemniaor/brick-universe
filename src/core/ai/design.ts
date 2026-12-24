/**
 * The design of a Technic machine as a choice of assemblies: what it stands on, what works on top, how it is driven, sprung and
 * steered. Every choice stands for an assembly that is built and tested, and any combination that passes the rules below can be
 * drawn, so the machines are not a list of ready models. The parts themselves are placed by machines.ts, wheeled.ts, works.ts and
 * rigs.ts.
 */
import * as M from './machines.ts';
import * as R from './rigs.ts';
import { Tech } from './studless.ts';
import { SHOCKS } from './technic.ts';
import { carBase, carBody, PAIRS, tractorBody, ZF, ZR, type WheeledSpec } from './wheeled.ts';
import { engine, gearbox, motorcycle, pumpjack, sixSpeed } from './works.ts';

export const BASES = ['wheels', 'tracks', 'stand', 'tower', 'bridge', 'line', 'bench', 'motorcycle'] as const;
export type Base = (typeof BASES)[number];
/** what works on a turntable, on arms in front, or on top */
export const RIGS = ['digger', 'gripper', 'crane', 'cutter', 'gun', 'blade', 'bucket', 'forks', 'lookout'] as const;
export type Rig = (typeof RIGS)[number];
export const BODIES = ['super', 'race', 'formula', 'suv', 'pickup', 'truck', 'bus', 'tractor'] as const;
export type Body = (typeof BODIES)[number];
export const BENCHES = ['engine', 'gearbox', 'sixspeed', 'pumpjack'] as const;
export type Bench = (typeof BENCHES)[number];
export interface Design {
  base: Base;
  rig?: Rig;
  body?: Body;
  drive?: 'all' | 'rear' | 'front';
  /** the rear wheels on one stiff axle that swings around its middle, or each on its own */ rear?: 'pendulum' | 'wishbone';
  spring?: 'soft' | 'hard';
  /** springs of the rear axle, where they differ from the front */ rearSpring?: 'soft' | 'hard';
  /** the pair of gears between motor and shaft when there is no gearbox; see PAIRS */ pair?: keyof typeof PAIRS;
  /** gears of the gearbox between motor and axles; none: one fixed ratio */ speeds?: 3 | 4 | 5;
  /** the program changes gear by itself */ auto?: boolean;
  /** the rear wheels steer against the front ones */ crab?: boolean;
  /** a second driven axle behind the rear one */ tandem?: boolean;
  /** storeys of a tower */ storeys?: number;
  /** bays of a bridge */ bays?: number;
  /** stations of a production line, each with a conveyor and an arm */ stations?: number;
  bench?: Bench;
}
export const MODES = ['engineering', 'creative', 'extreme'] as const;
export type Mode = (typeof MODES)[number];
export const LIMITS = { storeys: [2, 8], bays: [3, 16], stations: [1, 4] } as const;

/** the rigs that stand on a turntable */
export const TURNING: Rig[] = ['digger', 'gripper', 'crane', 'cutter', 'gun'];
const LOW: Body[] = ['super', 'race', 'formula', 'bus'];
/** road wheels and towers that stay below the bonnet */
export const isLow = (d: Design) => d.base === 'wheels' && !d.rig && LOW.includes(d.body ?? 'super');
/** what each base can carry */
export const CARRIES: Record<Base, readonly (Rig | undefined)[]> = {
  wheels: [undefined, 'digger', 'gripper', 'crane', 'cutter', 'gun', 'bucket', 'forks'],
  tracks: ['digger', 'gripper', 'crane', 'cutter', 'gun', 'blade'],
  stand: ['gripper', 'digger', 'crane', 'cutter'],
  tower: ['lookout', 'crane', 'gripper'],
  bridge: [undefined],
  line: ['gripper', undefined],
  bench: [undefined],
  motorcycle: [undefined],
};

/** Names of the machines, one for each pair of base and rig; a body or a bench brings its own. */
const NAMES: Record<string, string> = {
  'tracks digger': 'Excavator',
  'tracks gripper': 'Tracked robot with a gripper',
  'tracks crane': 'Crawler crane',
  'tracks cutter': 'Tunnelling machine',
  'tracks gun': 'Battle tank',
  'tracks blade': 'Bulldozer',
  'wheels digger': 'Wheeled excavator',
  'wheels gripper': 'Rover with a gripper arm',
  'wheels crane': 'Mobile crane on wheels',
  'wheels cutter': 'Mining vehicle with a cutter head',
  'wheels gun': 'Armoured car',
  'wheels bucket': 'Wheel loader',
  'wheels forks': 'Forklift with loader arms',
  'stand digger': 'Digging arm on a stand',
  'stand gripper': 'Mechanical arm',
  'stand crane': 'Harbour crane on a stand',
  'stand cutter': 'Drilling station',
  'tower crane': 'Tower crane',
  'tower gripper': 'Tower with a gripper arm',
  'tower lookout': 'Lattice tower',
  bridge: 'Bridge',
  line: 'Belt conveyor',
  'line gripper': 'Production line',
  motorcycle: 'Motorcycle',
};
const BODY_NAMES: Record<Body, string> = {
  super: 'Supercar',
  race: 'Race car',
  formula: 'Formula car',
  suv: 'Off-road SUV',
  pickup: 'Pickup',
  truck: 'Dump truck',
  bus: 'Bus',
  tractor: 'Tractor',
};
const BENCH_NAMES: Record<Bench, string> = {
  engine: 'Piston engine',
  gearbox: 'Gearbox',
  sixspeed: 'Six-speed gearbox',
  pumpjack: 'Pump jack',
};
export const nameOf = (d: Design): string =>
  d.bench
    ? BENCH_NAMES[d.bench]
    : d.rig
      ? NAMES[`${d.base} ${d.rig}`]
      : d.base === 'wheels'
        ? BODY_NAMES[d.body ?? 'super']
        : NAMES[d.base];

/**
 * Brings a design into a form that can be built. Whatever is changed is said: two assemblies may want the same place, or a part may
 * have no work to do on this base.
 */
export function settle(d: Design): { design: Design; fixes: string[] } {
  const o: Design = { ...d },
    fixes: string[] = [];
  const fix = (why: string) => void fixes.push(why);
  const num = (v: number | undefined, [a, b]: readonly [number, number], def: number) => Math.max(a, Math.min(b, Math.round(v ?? def)));
  if (!CARRIES[o.base].includes(o.rig)) {
    if (o.rig) fix('This tool has no tested mount on this base, so the base gets the tool that belongs to it.');
    o.rig = CARRIES[o.base][0];
  }
  if (!o.rig) delete o.rig;
  if (o.base === 'bench') o.bench ??= 'gearbox';
  else delete o.bench;
  if (o.base === 'tower') {
    const most = o.rig === 'lookout' ? LIMITS.storeys[1] : 3;
    if ((o.storeys ?? 0) > most)
      fix(
        o.rig === 'lookout'
          ? 'The tower gets eight storeys. Its feet are as wide as the longest beams allow, and higher than this it would tip over too easily.'
          : 'The tower gets three storeys. With a machine on top it would tip over if it were higher.',
      );
    o.storeys = Math.min(most, num(o.storeys, LIMITS.storeys, o.rig === 'lookout' ? 3 : 2));
  } else delete o.storeys;
  if (o.base === 'bridge') o.bays = num(o.bays, LIMITS.bays, 4);
  else delete o.bays;
  if (o.base === 'line') o.stations = num(o.stations, LIMITS.stations, 1);
  else delete o.stations;
  if (o.base !== 'wheels') {
    for (const k of ['body', 'drive', 'rear', 'spring', 'rearSpring', 'pair', 'speeds', 'auto', 'crab', 'tandem'] as const) delete o[k];
    return { design: o, fixes };
  }
  o.drive ??= isLow(o) ? 'rear' : 'all';
  o.spring ??= 'soft';
  if (o.rig) delete o.body;
  else o.body ??= 'super';
  const loader = o.rig === 'bucket' || o.rig === 'forks',
    room = !o.rig && o.body !== 'tractor' && o.body !== 'bus' && o.body !== 'formula';
  if (o.speeds && !room) {
    delete o.speeds;
    fix('It keeps one fixed gear. The gearbox needs the room between the axles, and the battery box or the turntable stands there.');
  }
  if (o.tandem && (loader || (!o.rig && o.body !== 'truck'))) {
    delete o.tandem;
    fix('It keeps two axles. A second rear axle has a tested place on trucks and under turntables only.');
  }
  if (o.tandem && o.drive === 'front') {
    o.drive = 'all';
    fix('All axles are driven, because the shaft to the second rear axle runs over the first one.');
  }
  if (o.tandem && o.speeds === 5) {
    o.speeds = 4;
    fix('The gearbox gets four speeds. With two rear axles the pair of gears of the fifth has no room.');
  }
  if (o.crab && o.tandem) {
    delete o.crab;
    fix('Only the front wheels steer. With two rear axles steered rear wheels would drag the tyres sideways.');
  }
  if (o.crab && o.body === 'tractor') {
    delete o.crab;
    fix('Only the front wheels steer. The large rear wheels of the tractor sit on a stiff axle.');
  }
  if (o.crab && (loader || o.body === 'formula' || o.body === 'truck')) {
    delete o.crab;
    fix('Only the front wheels steer. The battery box, the cab or the actuator of the bed stands where the second servo would go.');
  }
  if (o.crab && o.speeds && o.speeds > 3) {
    o.speeds = 3;
    fix('The gearbox gets three speeds. The servo of the rear wheels takes the place of the lowest and the highest one.');
  }
  // a stiff axle cannot be steered, and nothing but a tipping body and a tractor hang from it
  if (!o.rig && o.body === 'tractor') {
    if (o.rear === 'wishbone') fix('The tractor keeps its swinging rear axle. Wishbones for its large rear wheels are not tested.');
    o.rear = 'pendulum';
  } else if (o.rear === 'pendulum' && (o.crab || o.tandem || o.rig || o.speeds || o.body !== 'truck')) {
    o.rear = 'wishbone';
    fix('Every wheel gets its own wishbones. The swinging axle is tested on trucks with two axles and one fixed gear, and on tractors.');
  }
  o.rear ??= o.body === 'truck' && !o.tandem && !o.speeds ? 'pendulum' : 'wishbone';
  if (!o.speeds) delete o.auto;
  // the gearbox brings its own pairs of gears
  if (o.speeds) delete o.pair;
  else o.pair ??= 'slow';
  return { design: o, fixes };
}

/** the names of the two halves of a design */
export const BASE_NAMES: Record<Base, string> = {
  wheels: 'Machine on wheels',
  tracks: 'Machine on tracks',
  stand: 'Machine on a stand',
  tower: 'Tower',
  bridge: 'Bridge',
  line: 'Production line',
  bench: 'Mechanism on a bench',
  motorcycle: 'Motorcycle',
};
/** two designs with the same signature are the same machine */
export function signature(d: Design): string {
  const o = settle(d).design;
  return [
    o.base,
    o.rig ?? o.body ?? o.bench ?? '',
    o.drive ?? '',
    o.rear ?? '',
    o.speeds ? `${o.speeds}-speed` : '',
    o.crab ? 'crab' : '',
    o.tandem ? 'tandem' : '',
    o.pair && o.pair !== 'slow' ? `${o.pair} gear` : '',
    o.spring === 'hard' ? 'hard springs' : '',
    o.rearSpring && o.rearSpring !== (o.spring ?? 'soft') ? `${o.rearSpring} at the back` : '',
    o.storeys ?? o.bays ?? o.stations ?? '',
  ]
    .filter(x => x !== '')
    .join(' ');
}

const wheeled = (d: Design): WheeledSpec => ({
  low: isLow(d),
  drive: d.drive,
  solid: d.rear === 'pendulum',
  small: d.body === 'tractor',
  shock: SHOCKS[d.spring ?? 'soft'],
  rearShock: SHOCKS[d.rearSpring ?? d.spring ?? 'soft'],
  speeds: d.speeds,
  pair: d.pair,
  crab: d.crab,
  tandem: d.tandem,
  flat: !!d.rig,
});
/** the turntable and what stands on it; `y` is where the base ends */
function onTurntable(k: Tech, c: M.Paint, rig: Rig, tracks = false) {
  const { y } = M.slewingDeck(k, c);
  if (rig === 'digger') M.diggingArm(k, c, y);
  if (rig === 'gripper') {
    M.diggingArm(k, c, y, 'gripper');
    M.armBattery(k, c, y);
  }
  if (rig === 'crane') M.craneBoom(k, c, y);
  if (rig === 'cutter') R.cutterBoom(k, c, y, draw => M.boomFoot(k, c, y, 'Boom', false, draw));
  if (rig === 'gun') M.gunTurret(k, c, y, tracks);
  if (rig === 'digger' || rig === 'crane' || rig === 'cutter') M.superstructure(k, c, y);
  return y;
}
/** Draws a design. It has to be settled; everything that comes out of `settle` can be drawn. */
export function draw(d: Design, c: M.Paint): Tech {
  const k = new Tech();
  switch (d.base) {
    case 'bench':
      ({ engine, gearbox, sixspeed: sixSpeed, pumpjack })[d.bench!](k, c);
      break;
    case 'motorcycle':
      motorcycle(k, c);
      break;
    case 'bridge':
      R.bridge(k, c, d.bays!);
      break;
    case 'line':
      R.productionLine(k, c, d.stations!, d.rig ? () => onTurntable(k, c, 'gripper') : undefined);
      break;
    case 'tower':
    case 'stand': {
      // an arm on a tower pulls to one side, and a high tower tips over more easily
      M.standBase(k, c, d.base === 'tower' && (d.rig !== 'lookout' || d.storeys! > 4));
      const y = d.base === 'tower' ? R.tower(k, c, d.storeys!).y : 0;
      if (d.rig === 'lookout') R.lookout(k, c, y);
      else R.raised(k, y, () => onTurntable(k, c, d.rig!));
      break;
    }
    case 'tracks': {
      M.trackedBase(k, c);
      if (d.rig === 'blade') {
        const { y } = M.fixedDeck(k, c);
        M.superstructure(k, c, y, 'base');
        M.dozerBlade(k, c, y);
      } else {
        const y = onTurntable(k, c, d.rig!, true);
        if (d.rig === 'gripper') M.robotHead(k, c, y);
      }
      break;
    }
    case 'wheels': {
      const o = wheeled(d);
      carBase(k, c, o);
      if (d.rig === 'bucket' || d.rig === 'forks') {
        R.loaderArms(k, c, -4, -8, d.rig);
        R.loaderBody(k, c, ZF, ZR);
      } else if (d.rig) {
        k.body('chassis', () => k.group('Mudguards', () => (d.tandem ? [ZF] : [ZF, ZR]).forEach(z => R.fenders(k, c, z, -8))));
        R.onRails(k, c, -4, -2, () => void onTurntable(k, c, d.rig!), d.crab ? 2 : 1);
      } else if (d.body === 'tractor') tractorBody(k, c);
      else if (d.body === 'bus') R.busBody(k, c, ZF, ZR, d.crab);
      else if (d.body === 'formula') R.formulaBody(k, c, ZF, ZR);
      else carBody(k, c, d.body!, o);
    }
  }
  return k;
}

/** every machine the grammar allows, apart from springs, the fixed pair of gears and the number of storeys, bays and stations */
export function everyDesign(): Design[] {
  const out = new Map<string, Design>();
  const add = (d: Design) => {
    const s = settle(d);
    if (!s.fixes.length) out.set(signature(s.design), s.design);
  };
  for (const base of BASES)
    if (base === 'bench') for (const bench of BENCHES) add({ base, bench });
    else if (base !== 'wheels') for (const rig of CARRIES[base]) add({ base, rig });
    else
      for (const drive of ['all', 'rear', 'front'] as const)
        for (const crab of [false, true])
          for (const tandem of [false, true]) {
            const o: Design = { base, drive, ...(crab ? { crab } : {}), ...(tandem ? { tandem } : {}) };
            for (const rig of CARRIES.wheels) if (rig) add({ ...o, rig });
            for (const body of BODIES)
              for (const speeds of [undefined, 3, 4, 5] as const)
                for (const rear of ['pendulum', 'wishbone'] as const) add({ ...o, body, rear, ...(speeds ? { speeds } : {}) });
          }
  return [...out.values()];
}
