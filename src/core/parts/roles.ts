/** Mechanical role of a part, read from its official LDraw name (never guessed from geometry). */
export type GearKind = 'spur' | 'bevel' | 'double' | 'crown' | 'worm' | 'turntable';
export interface MotorSpec {
  /** stall torque in N·cm and no-load speed in rpm at nominal voltage */
  stall: number;
  rpm: number;
  mass: number;
  servo?: boolean;
  note: string;
}
/** where the teeth of a bevel gear are: height of their wide end along the axis, and the side their cone points to */
export interface Cone {
  at: number;
  to: 1 | -1;
}
export interface PartRole {
  gear?: { teeth: number; kind: GearKind; cone?: Cone[] };
  /** housing of a differential: its short pins carry the bevel gears that turn between the two half shafts */
  differential?: true;
  /** a joint that hands on rotation between two shafts at an angle; its centre is the part's origin, its axis z */
  cardan?: true;
  motor?: MotorSpec;
  wheel?: 'tyre' | 'rim' | 'complete';
  axle?: number;
  pin?: 'friction' | 'free';
  battery?: boolean;
  propeller?: boolean;
  bush?: boolean;
  /** shock absorber: stiffness N/cm, damping N·s/cm, preload length LDU, and how far it can be pressed together, LDU */
  spring?: { k: number; c: number; preload: number; travel: number };
}

// Third-party bench figures as commonly published for these motors. They are inputs to the
// simulation, not LEGO specifications, and are labelled as approximate in the UI.
const M = (stall: number, rpm: number, mass: number, servo?: boolean): MotorSpec => ({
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
  '22169': M(18, 315, 55),
  '22169c01': M(18, 315, 55),
  '22172': M(40, 330, 80),
  '22172c01': M(40, 330, 80),
  '21980': M(11, 380, 32),
  '21980c01': M(11, 380, 32),
  '2838c01': M(6, 350, 48),
};
/**
 * Bevel gears with teeth on one side, read off their official shape: where the tips of the teeth are widest, and which way the
 * cone goes. The large gear of a differential is part of its housing.
 */
const CONES: Record<string, Cone[]> = {
  '6589': [{ at: 2, to: 1 }],
  '32198': [{ at: -2, to: 1 }],
  '62821': [{ at: 25, to: -1 }],
  '73071': [
    { at: 15, to: -1 },
    { at: 25, to: 1 },
  ],
};
/** housings of differentials with the teeth they carry */
const HOUSING: Record<string, [teeth: number, kind: GearKind]> = { '62821': [28, 'bevel'], '73071': [28, 'double'] };
/**
 * Force that presses each shock absorber fully together, in grams, and its stroke in LDU. Measured by builders and published at
 * bricks.stackexchange.com (question 15441) and in the Eurobricks spring rate guide. Not LEGO specifications.
 */
const SHOCKS: Record<string, [full: number, stroke: number]> = {
  '41838': [530, 20],
  '73129': [530, 20],
  '76138': [1135, 20],
  '76537': [1135, 20],
  '74741-f1': [530, 40],
  '75348-f1': [800, 40],
  '41475-f1': [1000, 40],
  '95292-f1': [1200, 40],
  '65151-f1': [533, 40],
  '76320-f1': [530, 60],
};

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
    r.gear = { teeth: +m[1], kind, ...(CONES[id] ? { cone: CONES[id] } : {}) };
  } else if (HOUSING[id]) r.gear = { teeth: HOUSING[id][0], kind: HOUSING[id][1], cone: CONES[id] };
  if (HOUSING[id]) r.differential = true;
  if (/^Technic Universal Joint .*\(Complete/.test(n)) r.cardan = true;
  if (/^Tyre/.test(n)) r.wheel = 'tyre';
  else if (/^Wheel (Rim )?\d/.test(n) || /^Wheel.*(Solid Rubber|Technic)/.test(n))
    r.wheel = / with .*Tyre/.test(n) ? 'complete' : /Solid Rubber|Integral/.test(n) ? 'complete' : 'rim';
  if ((m = /^Technic Axle\s+(\d+(\.\d)?)/.exec(n))) r.axle = +m[1];
  if (/^Technic (Axle )?Pin\b/.test(n)) r.pin = /Friction/.test(n) ? 'friction' : 'free';
  if (/^Technic Bush/.test(n)) r.bush = true;
  if (/^Propell(e|o)r|Propeller/.test(n)) r.propeller = true;
  if (/Battery Box/.test(n) && !/Lid|Cover/.test(n)) r.battery = true;
  if (/^Technic Shock Absorber .*\((Complete|Extended)\)/.test(n)) {
    // a rate not on the list is taken from the closest relative
    const [full, travel] = SHOCKS[id] ?? [/Hard|Stiff/.test(n) ? 1100 : 530, 40];
    const preload = 0.12 * travel;
    r.spring = { k: (full * 0.00981) / ((travel + preload) * 0.04), c: full * 2.2e-4, preload, travel };
  }
  return r;
}
