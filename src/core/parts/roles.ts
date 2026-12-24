import type { V3 } from '../math.ts';

/** Mechanical role of a part, read from its official LDraw name (never guessed from geometry). */
export type GearKind = 'spur' | 'bevel' | 'double' | 'crown' | 'worm' | 'turntable';
export interface MotorSpec {
  /** stall torque in N·cm and no-load speed in rpm at nominal voltage */
  stall: number;
  rpm: number;
  /** grams, where it has been weighed */ mass?: number;
  servo?: boolean;
  note: string;
}
/** where the teeth of a bevel gear are: height of their wide end along the axis, and the side their cone points to */
export interface Cone {
  at: number;
  to: 1 | -1;
}
export interface PartRole {
  gear?: { teeth: number; kind: GearKind; cone?: Cone[]; /** pitch in millimetres per tooth, where it is not 1 */ module?: number };
  /** housing of a differential: its short pins carry the bevel gears that turn between the two half shafts */
  differential?: true;
  /** a joint that hands on rotation between two shafts at an angle; its centre is the part's origin, its axis z */
  cardan?: true;
  /** a rod with a ring for a ball at each end */ link?: true;
  motor?: MotorSpec;
  wheel?: 'tyre' | 'rim' | 'complete';
  axle?: number;
  pin?: 'friction' | 'free';
  battery?: boolean;
  propeller?: boolean;
  bush?: boolean;
  /** shock absorber: stiffness N/cm, damping N·s/cm, preload length LDU, and how far it can be pressed together, LDU */
  spring?: { k: number; c: number; preload: number; travel: number };
  /** a part that gets longer and shorter by itself: linear actuator or pneumatic cylinder */
  ram?: RamSpec;
  /** link of a chain or a track */
  tread?: { pitch: number; /** from the middle of the pins to the outside, LDU */ thick: number };
  /** wheel that carries a track: number of links that go once around it */
  sprocket?: number;
  /** driving ring of a gearbox: slides on its shaft and locks a clutch gear beside it to that shaft */ ring?: number;
  /** gear that turns freely on its shaft until a driving ring takes hold of it */ clutch?: true;
  /** where that gear is gripped, along its own axis, when it is not at the teeth, LDU */ clutchAt?: number;
  /** pump that gives the pressure for pneumatic cylinders */ pump?: true;
}
export interface RamSpec {
  /** which way it gets longer, in the frame of the part; it is held at the origin or by a bracket there */
  axis: V3;
  /** hole at the end of the rod, LDU from the origin, as the part is drawn */ eye: number;
  /** how far the rod is out as the part is drawn, and how far it goes in all */ out: number;
  stroke: number;
  /** how far one radian of the input shaft moves the rod, LDU; for a cylinder the unit in which its speed is counted */ lead: number;
  /** the hardest it pushes, newtons */ force: number;
  /** driven by air instead of a shaft: fastest movement, LDU per second */ air?: number;
}

// Bench figures at 9 V as published by Philo (philohome.com/motors/motorcomp.htm) and weights by Sariel (motors.sariel.pl); for the
// three angular motors the technical fact sheets of LEGO Education. They are labelled as approximate in the program.
const M = (stall: number, rpm: number, mass?: number, servo?: boolean): MotorSpec => ({
  stall,
  rpm,
  mass,
  servo,
  note: 'approximate published bench figures',
});
export const MOTORS: Record<string, MotorSpec> = {
  '58120': M(11, 380, 31),
  '58120c01': M(11, 380, 31),
  '99499': M(18, 380, 42),
  '99499c01': M(18, 380, 42),
  '58121': M(40, 210, 69),
  '58121c01': M(40, 210, 69),
  '99498': M(25, 100, 44, true),
  '99498c01': M(25, 100, 44, true),
  '22169': M(26, 315, 55),
  '22169c01': M(26, 315, 55),
  '22172': M(22, 330, 80),
  '22172c01': M(22, 330, 80),
  '21980': M(11, 380, 34),
  '21980c01': M(11, 380, 34),
  '26913': M(9.5, 255),
  '26913c01': M(9.5, 255),
  '87577': M(3.4, 780, 50),
  '2838c01': M(0.85, 4100, 48),
  '74569': M(0.85, 4100, 48),
  '71427': M(6, 360, 42),
  '47154c01': M(6, 460),
  '53787': M(50, 170, 80),
  '95658': M(43, 175, 82),
  '99455': M(15, 260, 39),
};
const ANGULAR: Record<string, MotorSpec> = {
  '54675': M(25, 175, 71),
  '69730': M(25, 175, 71),
  '54696': M(18, 185, 49),
  '68488': M(5, 110, 23),
};
// the same motors with another print on the back or with a cable
for (const [id, spec] of Object.entries(ANGULAR))
  for (const v of ['', 'p01', 'p02']) for (const c of ['', 'c01']) MOTORS[id + v + c] = spec;
/**
 * Bevel gears with teeth on one side, read off their official shape: where the tips of the teeth are widest, and which way the
 * cone goes. The large gear of a differential is part of its housing.
 */
const CONES: Record<string, Cone[]> = {
  '6589': [{ at: 2, to: 1 }],
  '32198': [{ at: -2, to: 1 }],
  '32198b': [{ at: -2, to: 1 }],
  '62821': [{ at: 25, to: -1 }],
  '73071': [
    { at: 15, to: -1 },
    { at: 25, to: 1 },
  ],
};
/** two gears with larger teeth, which fit only each other; their radius in the LDraw files is 1.5 mm for every two teeth */
const MODULE: Record<string, number> = { '69761': 1.5, '69762': 1.5 };
/** housings of differentials with the teeth they carry */
const HOUSING: Record<string, [teeth: number, kind: GearKind]> = { '62821': [28, 'bevel'], '73071': [28, 'double'] };
/**
 * Force that presses each shock absorber fully together, in grams, and its stroke in LDU. Measured by builders and published at
 * bricks.stackexchange.com (question 15441) and Eurobricks (topics 41909 and 103445): grey ones 520 to 600 g, yellow ones 1,100 to
 * 1,300 g. The names in LDraw and in shops disagree about what is soft, so the figures follow the colours. Not LEGO specifications.
 */
const SHOCKS: Record<string, [full: number, stroke: number]> = {
  '41838': [430, 20],
  '73129': [530, 20],
  '76138': [530, 20],
  '89953c01': [530, 20],
  '76537': [1135, 20],
  '74741-f1': [530, 40],
  '75348-f1': [800, 40],
  '41475-f1': [1000, 40],
  '95292-f1': [1200, 40],
  '65151-f1': [533, 40],
  '65151c02-f1': [533, 40],
  '76320-f1': [530, 60],
  // no measurements known: the stroke is read from the LDraw files, the force is taken from the closest relative
  '67498-f1': [530, 60],
  '79717p01-f1': [530, 20],
  '79717p02-f1': [530, 20],
  '79717p03-f1': [530, 20],
  '79717p04-f1': [530, 20],
};

/**
 * Linear actuators: turns of the input shaft for the whole stroke as measured by builders (Eurobricks topic 196207: 9,649 degrees
 * for the large one, 7,160 for the small one). A large one driven by an M motor lifts about 3.5 kg (Eurobricks topic 108076); then
 * its clutch slips. The force of the small one and of the pneumatic cylinders (piston area at about 2 bar) are estimates of this
 * program. None of these are LEGO specifications.
 */
const LARGE = 100 / ((9649 * Math.PI) / 180),
  SMALL = 60 / ((7160 * Math.PI) / 180);
const RAMS: Record<string, [axis: V3, eye: number, stroke: number, lead: number, force: number, air?: number]> = {
  '61927': [[0, 0, 1], 190, 100, LARGE, 34],
  '43097': [[0, 0, 1], 190, 100, LARGE, 34],
  '40918': [[0, 0, 1], 270, 160, LARGE, 34],
  '92693c01': [[0, 0, 1], 120, 60, SMALL, 15],
  '19475': [[0, -1, 0], 78, 38, 25, 6, 120],
  '19476': [[0, -1, 0], 200, 120, 25, 6, 150],
  '19478': [[0, -1, 0], 200, 120, 25, 22, 100],
  '2793c01': [[0, -1, 0], 120, 68, 25, 22, 100],
};
const ramOf = (id: string): RamSpec | undefined => {
  const m = /^(.+)-f([12])$/.exec(id),
    r = m && RAMS[m[1]];
  if (!r) return undefined;
  const [axis, eye, stroke, lead, force, air] = r;
  const out = m[2] === '2' ? stroke : 0;
  return { axis, eye: eye + out, out, stroke, lead, force, ...(air ? { air } : {}) };
};
const TREADS: Record<string, [pitch: number, thick: number]> = {
  '57518': [30, 14],
  '88323': [30, 14],
  '69910': [30, 22],
  '3711': [16, 5],
  '14696': [16, 5],
  '3873': [16, 5],
};
/** driving rings of gearboxes: how far from their middle the teeth of a clutch gear begin to take hold, LDU */
const RINGS: Record<string, number> = { '18947': 34, '6539': 26 };
const SPROCKETS: Record<string, number> = { '57519': 10, '57520': 6, '42529': 14 };

/** Parts whose hollow-shell mesh misses the electronics or cells inside; grams. */
export const MASS_OVERRIDE: Record<string, number> = { '58123c01': 55, '58119': 55, '84599': 77 };

/** Baseplates are pressed from thin sheet with hollow studs, but drawn solid. The factor brings a 32 x 32 plate to about 87 g. */
export const trueMass = (id: string, name: string, mass: number) =>
  MASS_OVERRIDE[id] ?? (/^Baseplate/.test(name) ? mass * 0.52 : Math.max(mass - studs(name) * STUD, 0.005));
/** The studs of bricks and plates are hollow from below, but drawn solid: 4.8 mm wide and 1.6 mm high, in grams. */
const STUD = Math.PI * 0.24 ** 2 * 0.16 * 1.05;
const studs = (name: string) => {
  const m = /^(?:Brick|Plate)\s+(\d+) x\s+(\d+)(?: x\s+\d+)?$/.exec(name);
  return m ? +m[1] * +m[2] : 0;
};
export function roleOf(id: string, name: string): PartRole {
  const r: PartRole = {};
  const n = name.replace(/^[~=_|]+/, '');
  if (MOTORS[id]) r.motor = MOTORS[id];
  let m: RegExpExecArray | null;
  if (/^Technic Worm Gear/.test(n)) r.gear = { teeth: 1, kind: 'worm' };
  else if ((m = /^Technic Turntable .*?(\d+) Tooth/.exec(n)) && /Top/.test(n)) r.gear = { teeth: +m[1], kind: 'turntable' };
  else if ((m = /^Technic Gear\s+(\d+) Tooth/.exec(n))) {
    const kind: GearKind = /Double Bevel/.test(n) ? 'double' : /Bevel/.test(n) ? 'bevel' : /Crown/.test(n) ? 'crown' : 'spur';
    r.gear = { teeth: +m[1], kind, ...(CONES[id] ? { cone: CONES[id] } : {}), ...(MODULE[id] ? { module: MODULE[id] } : {}) };
  } else if (HOUSING[id]) r.gear = { teeth: HOUSING[id][0], kind: HOUSING[id][1], cone: CONES[id] };
  if (HOUSING[id]) r.differential = true;
  if (/^Technic Universal Joint .*\(Complete/.test(n)) r.cardan = true;
  if (/^Technic Steering Link/.test(n)) r.link = true;
  if (/^Tyre/.test(n)) r.wheel = 'tyre';
  else if (/^Wheel (Rim )?\d/.test(n) || /^Wheel.*(Solid Rubber|Technic)/.test(n))
    r.wheel = / with .*Tyre/.test(n) ? 'complete' : /Solid Rubber|Integral/.test(n) ? 'complete' : 'rim';
  if ((m = /^Technic Axle\s+(\d+(\.\d)?)/.exec(n))) r.axle = +m[1];
  if (/^Technic (Axle )?Pin\b/.test(n)) r.pin = /Friction/.test(n) ? 'friction' : 'free';
  if (/^Technic Bush/.test(n)) r.bush = true;
  if (/^Propell(e|o)r|Propeller/.test(n)) r.propeller = true;
  if (/Battery Box/.test(n) && !/Lid|Cover/.test(n)) r.battery = true;
  const ram = ramOf(id);
  if (ram) r.ram = ram;
  const link = TREADS[id.replace(/c\d\d$/, '')];
  if (link) r.tread = { pitch: link[0], thick: link[1] };
  if (SPROCKETS[id]) r.sprocket = SPROCKETS[id];
  if (RINGS[id]) r.ring = RINGS[id];
  if (/^Technic Gear\s+\d+ Tooth.* with Clutch\b/.test(n)) r.clutch = true;
  if (r.clutch && /Clutch on One Side/.test(n)) r.clutchAt = 20;
  if (/^Technic Pneumatic Pump|^Electric Mindstorms EV3 .*Compressor/.test(n)) r.pump = true;
  if (/^Technic Shock Absorber .*\((Complete|Extended)\)/.test(n) && !/L( Thick| Damped)?( Fake| Internal)? Spring\b/.test(n)) {
    // a rate not on the list is taken from the closest relative
    const [full, travel] = SHOCKS[id] ?? [/Hard|Stiff/.test(n) ? 1100 : 530, /6\.5L/.test(n) ? 20 : 40];
    const preload = 0.12 * travel;
    r.spring = { k: (full * 0.00981) / ((travel + preload) * 0.04), c: full * 2.2e-4, preload, travel };
  }
  return r;
}
