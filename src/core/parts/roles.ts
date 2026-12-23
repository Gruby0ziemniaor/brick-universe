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
export interface PartRole {
  gear?: { teeth: number; kind: GearKind };
  motor?: MotorSpec;
  wheel?: 'tyre' | 'rim' | 'complete';
  axle?: number;
  pin?: 'friction' | 'free';
  battery?: boolean;
  propeller?: boolean;
  bush?: boolean;
  /** shock absorber: stiffness N/cm, damping N·s/cm, preload length LDU */
  spring?: { k: number; c: number; preload: number };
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
    r.gear = { teeth: +m[1], kind };
  }
  if (/^Tyre/.test(n)) r.wheel = 'tyre';
  else if (/^Wheel (Rim )?\d/.test(n) || /^Wheel.*(Solid Rubber|Technic)/.test(n))
    r.wheel = / with .*Tyre/.test(n) ? 'complete' : /Solid Rubber|Integral/.test(n) ? 'complete' : 'rim';
  if ((m = /^Technic Axle\s+(\d+(\.\d)?)/.exec(n))) r.axle = +m[1];
  if (/^Technic (Axle )?Pin\b/.test(n)) r.pin = /Friction/.test(n) ? 'friction' : 'free';
  if (/^Technic Bush/.test(n)) r.bush = true;
  if (/^Propell(e|o)r|Propeller/.test(n)) r.propeller = true;
  if (/Battery Box/.test(n) && !/Lid|Cover/.test(n)) r.battery = true;
  if (/^Technic Shock Absorber .*\((Complete|Extended)\)/.test(n))
    r.spring = { k: /Extra (Hard|Stiff)/.test(n) ? 9 : /Hard|Stiff/.test(n) ? 6 : 3, c: 0.12, preload: 4 };
  return r;
}
