/**
 * Planning for constructions made only of LEGO Technic: which subjects have a tested studless design, which mechanical systems each
 * of them gets, and what is said openly about wishes that are not built. The parts are placed by machinery.ts.
 */
import type { BuildPlan, Kind } from './plan.ts';
import type { Wishes } from './wishes.ts';

/** subjects that exist only as Technic constructions */
export const TECHNIC_ONLY: Kind[] = ['bulldozer', 'tractor', 'motorcycle', 'arm', 'engine', 'machine'];
/** every subject with a tested design made of Technic parts alone */
export const TECHNIC_BUILDS: Kind[] = ['car', 'truck', 'tank', 'excavator', 'crane', 'robot', 'gearbox', ...TECHNIC_ONLY];
export const WHEELED: Kind[] = ['car', 'truck', 'tractor'];
/** Technic designs that run on tracks */
export const TRACKED: Kind[] = ['tank', 'excavator', 'crane', 'robot', 'bulldozer'];

const REFUSED =
  'LEGO TECHNIC ONLY is switched on, and there is no tested design of this subject made of Technic parts alone. Ask for a car, truck, tractor, motorcycle, excavator, crane, bulldozer, tank, robot, mechanical arm, engine, gearbox or pump jack, or switch the mode off.';

const TRACKS = 'Drive: two chain tracks, each with its own XL motor, so that it turns on the spot',
  SLEW = 'Upper part: turns all the way round on a large turntable, driven by a motor',
  RAMS = 'Arm: boom, stick and tool, each moved by its own linear actuator with a motor';
const SYSTEMS: Partial<Record<Kind, string[]>> = {
  excavator: [TRACKS, SLEW, RAMS, 'Cab beside the arm, battery box behind it as a counterweight'],
  crane: [TRACKS, SLEW, 'Boom in three sections, raised by a linear actuator', 'Hook that hangs from the tip and swings freely'],
  tank: [TRACKS, SLEW, 'Gun raised and lowered by a linear actuator'],
  robot: [TRACKS, SLEW, 'Arm with a gripper: every joint moved by its own linear actuator', 'Head with two round eyes'],
  bulldozer: [TRACKS, 'Blade on two push arms, raised and lowered by a linear actuator'],
  arm: ['Stand with feet far to the sides', SLEW, 'Arm with a gripper: every joint moved by its own linear actuator'],
  motorcycle: [
    'Drive: chain from 16 to 40 teeth to the rear wheel',
    'Raked steering head: the fork turns freely and straightens itself while riding',
  ],
  engine: ['Four cylinders in line, their pistons driven by a crankshaft with opposite throws'],
  gearbox: ['Three speeds with two driving rings and gear levers', 'Ratios 1:0.6, 1:1 and 1:1.67 between motor and output'],
  machine: ['Motor geared down 5:1 turns a crank', 'Connecting beam rocks the walking beam, which lifts the pump rod'],
};
const STYLE: Record<string, string> = { hyper: 'super', formula: 'race' };
const BODIES = ['super', 'race', 'suv', 'pickup'];

/** Fits a plan to what is built from Technic: subject, body, running gear. Texts are left alone. */
export function technicFit(p: BuildPlan) {
  p.technic = true;
  if (p.kind === 'mech') p.kind = 'robot';
  if (p.kind === 'robot' && p.style === 'arm') p.kind = 'arm';
  if (!TECHNIC_BUILDS.includes(p.kind)) p.refused = REFUSED;
  p.size = 1;
  delete p.body;
  delete p.real;
  if (p.kind === 'car') p.style = STYLE[p.style] ?? (BODIES.includes(p.style) ? p.style : 'super');
  else if (p.kind === 'truck') p.style = 'dump';
  else p.style = 'standard';
  if (WHEELED.includes(p.kind)) {
    const has = new Set(p.features);
    has.add('independent');
    if (p.kind === 'car') has.delete('solid');
    else has.add('solid');
    p.features = [...has];
    p.wheels = low(p) ? 'street' : 'offroad';
  }
  return p;
}
/** turns the plan to the next body or variation, and says which */
export function nextBody(p: BuildPlan): string {
  if (p.technic && p.kind === 'car') {
    p.style = BODIES[(BODIES.indexOf(p.style) + 1) % BODIES.length];
    technicFit(p);
    return `Style: ${{ super: 'low coupé', race: 'race car', suv: 'off-road suv', pickup: 'pickup' }[p.style]}`;
  }
  p.seed++;
  return 'New variation';
}
export const low = (p: BuildPlan) => p.kind === 'car' && (p.style === 'super' || p.style === 'race');

/** The running gear of a Technic vehicle, in the same words as for the other models. */
export function technicGear(p: BuildPlan, w: Wishes) {
  const say = (s: string) => void p.understood.push(s),
    no = (s: string) => void p.limits.push(s);
  const drive = w.drive ?? (low(p) ? 'rear' : 'all');
  p.features = p.features.filter(f => !['rwd', 'fwd', 'soft', 'hard'].includes(f));
  if (drive === 'rear') p.features.push('rwd');
  if (drive === 'front') p.features.push('fwd');
  if (w.spring) p.features.push(w.spring);
  say(
    drive === 'rear'
      ? 'Drive: rear wheels, through a differential'
      : drive === 'front'
        ? 'Drive: front wheels, through a differential'
        : 'Drive: all four wheels, with a differential on each axle',
  );
  const solid = p.features.includes('solid');
  say(
    solid
      ? 'Suspension: double wishbones with shock absorbers in front, a solid axle that swings around its middle at the back'
      : 'Suspension: every wheel on its own double wishbones with two shock absorbers',
  );
  if (w.spring) say(w.spring === 'soft' ? 'Soft shock absorbers' : 'Hard shock absorbers');
  say('Steering: front wheels, turned by a servo motor');
  if (w.motor) say('Motor: one large motor, geared down 4.2:1 to the wheels');
  if (w.suspension === 'strut')
    no('MacPherson struts are not among the tested assemblies. This model gets double wishbones, so each wheel moves on its own.');
  if (w.suspension === 'multilink')
    no('Multi-link suspension is not among the tested assemblies. This model gets double wishbones, so each wheel moves on its own.');
  if (w.suspension === 'solid' && !solid)
    no('Solid axles are tested on trucks only. This car gets double wishbones, so each wheel moves on its own.');
  if (w.suspension === 'none') no('The tested Technic chassis always has suspension.');
  if (w.steer && w.steer !== 'front') no('Only the front wheels steer. Steered rear wheels are not among the tested assemblies.');
  if (w.motors && w.motors > 1)
    no(`You asked for ${w.motors} motors. The tested chassis uses one motor for driving and a servo for steering.`);
}

/** What a Technic plan contains and what it does not, said openly. `t` is the folded text of the request. */
export function technicWords(p: BuildPlan, w: Wishes, t: string, asked: { style: string; kind: Kind }) {
  const say = (s: string) => void p.understood.push(s),
    no = (s: string) => void p.limits.push(s);
  say('Only LEGO Technic parts');
  if (p.refused) return;
  for (const s of SYSTEMS[p.kind] ?? []) say(s);
  if (WHEELED.includes(p.kind)) technicGear(p, w);
  if (p.kind === 'truck') {
    say('Loading bed tipped by a linear actuator');
    if (asked.style !== 'dump' && asked.style !== 'box')
      no('The tested Technic truck has a tipping bed. Other bodies are not among the designs.');
  }
  if (p.kind === 'car' && !['super', 'race', 'suv', 'pickup', 'hyper', 'formula'].includes(asked.style) && asked.style !== 'sedan')
    no('There is no separate Technic body for this kind of car. It gets the low coupé.');
  if (p.kind === 'motorcycle') no('It cannot balance on two wheels by itself, so it has small side wheels, and it is steered by hand.');
  if (p.kind === 'engine') {
    if (/\bv ?(6|8|10|12|16)\b|widlast/.test(t)) no('The tested engine has four cylinders in line. V engines are not among the designs.');
    no('The pistons do not make power: as in LEGO sets, a motor turns the crankshaft and moves them.');
  }
  if (TRACKED.includes(p.kind)) {
    if (/on wheels|wheeled|na kolach|kolow(a|y|e|ej|ym)\b/.test(t))
      no('This kind of model runs on tracks. A wheeled version is not among the designs.');
  } else if (w.tracks) no('This kind of model has wheels. Tracks are used on excavators, cranes, bulldozers, tanks and robots.');
  if (asked.kind === 'mech') no('Balanced walking on two legs is not simulated. The Technic robot runs on tracks.');
  if (p.kind === 'crane') no('The boom raises and lowers loads directly. A rope winch is not built in.');
  if (w.hydraulic || w.pneumatic)
    if (['excavator', 'crane', 'tank', 'robot', 'bulldozer', 'arm', 'truck'].includes(p.kind))
      no(
        'The cylinders are linear actuators: a motor turns a screw that pushes the rod. They do the work of hydraulic cylinders and hold their place without pressure. Air and hoses are not built in.',
      );
    else no('Pneumatic cylinders are not built into this kind of model.');
  if (p.kind !== 'gearbox' && w.gearbox)
    no('Vehicles have one fixed gear. A gearbox with three speeds is available as a separate model: ask for a Technic gearbox.');
  if (p.kind !== 'engine' && w.pistons)
    no('An engine with moving pistons is not built into vehicles. It is available as a separate model: ask for a Technic piston engine.');
  if (w.opening) no('Doors and bonnets of generated models do not open. You can add hinges in the editor.');
  if (w.lights) no('Lights are not built in.');
  if (w.winch && p.kind !== 'crane') no('A winch is not built in.');
  if (w.trailer) no('A trailer is not built in.');
}
