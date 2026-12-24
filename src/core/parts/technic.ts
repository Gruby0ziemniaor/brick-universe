/**
 * What belongs to LEGO Technic. The answer comes from two sources and never from a guess at the shape:
 *   1. the official LDraw name of the part ("Technic Beam 7"),
 *   2. for wheels, tyres, motors, hoses and the like, whose names do not say it: official sets of the Technic theme that contain
 *      the part, counted from Rebrickable's inventories (see scripts/build-sets.ts).
 * Bricks, plates, tiles and slopes never belong, although some Technic sets contain a few of them. Technic bricks and plates with holes
 * (the studded system of 1977 to about 2005) do belong; what the program designs by itself does without them.
 */
import type { CatalogRow } from './library.ts';

export const TECHNIC_KINDS = {
  beam: 'Beams (liftarms)',
  frame: 'Frames',
  panel: 'Panels and fairings',
  studded: 'Bricks and plates with holes',
  pin: 'Pins',
  axle: 'Axles',
  bush: 'Bushes',
  connector: 'Connectors and cross blocks',
  joint: 'Joints',
  link: 'Links and steering rods',
  gear: 'Gears',
  worm: 'Worm gears',
  rack: 'Racks',
  differential: 'Differentials',
  turntable: 'Turntables',
  gearbox: 'Gearbox parts',
  chain: 'Chains, tracks and sprockets',
  belt: 'Pulleys and belts',
  steering: 'Steering parts and wheel hubs',
  suspension: 'Suspension arms',
  shock: 'Shock absorbers',
  wheel: 'Wheels',
  tyre: 'Tyres',
  engine: 'Parts of piston engines',
  motor: 'Motors',
  power: 'Hubs, battery boxes and electronics',
  actuator: 'Linear actuators',
  pneumatic: 'Pneumatics',
  hose: 'Hoses and strings',
  tool: 'Buckets, forks and hooks',
  other: 'Other Technic parts',
} as const;
export type TechnicKind = keyof typeof TECHNIC_KINDS;

/** parts of figures and toys that carry the word Technic in their name without being construction parts */
const TOYS =
  /^Technic (Action Figure|Bionicle|Competition|Darth|Duplo|Hockey|Projectile|Sword|Spiked|Grabber Arm|Blade Curved|Circular Saw|Dome|Disc 5 x 5|Track System|Track|Ball with Grooves|Steel Ball|Tooth .*Claw|Wing with)/;

const NAMES: [RegExp, TechnicKind][] = [
  [/^Linear Actuator/, 'actuator'],
  [/^Pneumatic/, 'pneumatic'],
  [/^(Differential|Gear Ring .*Differential)/, 'differential'],
  [/^Turntable/, 'turntable'],
  [/^Gear Rack|^Steering Rack/, 'rack'],
  [/^Worm Gear/, 'worm'],
  [
    /^(Transmission|Changeover|Gearbox|Gear Box|Gear Block|Clutch|4 Speed|Gear .*Clutch|Axle Joiner 3L with Ridges|Plate .*Gear Shift Gate)/,
    'gearbox',
  ],
  [/^(Chain|Tread|Sprocket|Rubber Foot|Rubber Pin)/, 'chain'],
  [/^(Wedge Belt|Rubber B|(2-Stage )?Pulley|Reel)/, 'belt'],
  [/^Gear\b/, 'gear'],
  [/^(Steering (Wheel|Portal|Constant|Gear|Top)|Wheel (Spindle|Bearing)|Large Wheel Hub)/, 'steering'],
  [/^(Steering (Link|Arm)|Link )/, 'link'],
  [/^(Suspension Arm|Wishbone)/, 'suspension'],
  [/^Shock Absorber/, 'shock'],
  [/^(Engine|Piston|Cylinder Half|Control Centre .*Engine|Frame .*Engine)/, 'engine'],
  [/^Motor/, 'motor'],
  [/^(Universal Joint|Ball Joint|Double Flexible|Rotation Joint)/, 'joint'],
  [/^(Flex-System|Ribbed Hose)/, 'hose'],
  [/^(Excavator Bucket|Forklift|Hook|Handle)/, 'tool'],
  [/^Control Centre|^Cable Clip/, 'power'],
  [/^Beam .*(Open Cent(er|re)|H-shaped|T-shaped|Baseplate)/, 'frame'],
  [/^Beam/, 'beam'],
  [/^(Panel|Side Flaring|Grille|Windscreen|Car Spoiler|Wing|Bumper)/, 'panel'],
  [/^(Brick|Plate|Tile)/, 'studded'],
  [/^(Axle Pin|Pin (?!Joiner|Connector)|Friction Pin|Pin$)/, 'pin'],
  [/^Bush/, 'bush'],
  [/^Axle (Joiner|Connector|and|Hole|Adaptor|Towball)|^Axle with Perp/, 'connector'],
  [/^Axle/, 'axle'],
  [/^(Cross Block|Connector|Angle Connector|Pin Joiner|Pin Connector)/, 'connector'],
];
/** categories of the library whose parts are part of Technic when an official Technic set contains them */
const BY_SET: Record<string, TechnicKind> = {
  Wheel: 'wheel',
  Tyre: 'tyre',
  Electric: 'power',
  Hose: 'hose',
  String: 'hose',
  Winch: 'tool',
  Propeller: 'other',
};

const plain = (n: string) => n.replace(/^[~=_|]+/, '').replace(/\s+/g, ' ');
type Row = Pick<CatalogRow, 'id' | 'name' | 'cat' | 'uses' | 'custom'>;
const known = new WeakMap<object, TechnicKind | ''>();

/** The kind of Technic part, or undefined for everything that is not Technic. */
export function technicKind(r: Row): TechnicKind | undefined {
  let k = known.get(r);
  if (k === undefined) known.set(r, (k = find(r) ?? ''));
  return k || undefined;
}
function find(r: Row): TechnicKind | undefined {
  const n = plain(r.name);
  // parts of their own are not official, so they are never counted in
  if (r.custom) return undefined;
  if (/^Technic\b/.test(n)) {
    if (TOYS.test(n)) return undefined;
    const rest = n.slice(8);
    return NAMES.find(([rx]) => rx.test(rest))?.[1] ?? 'other';
  }
  const k = BY_SET[r.cat];
  if (!k || !r.uses?.technic) return undefined;
  if (r.cat === 'Electric') {
    // light bricks and plates are bricks and plates
    if (/^Electric (Brick|Plate|Light Brick|Light & Sound|Train|Minifig)/.test(n)) return undefined;
    return /\bMotor\b/.test(n) ? 'motor' : 'power';
  }
  if (r.cat === 'Wheel' && /^(Tyre|Wheel .*(Trolley|Minifig|Skateboard))/.test(n)) return /^Tyre/.test(n) ? 'tyre' : undefined;
  return k;
}
export const isTechnic = (r: Row | undefined) => !!r && technicKind(r) !== undefined;

/** Which of the parts do not belong in a construction made only of Technic, with how many there are of each. */
export function notTechnic(ids: Iterable<string>, lib: { resolve(id: string): string | undefined; byId: Map<string, CatalogRow> }) {
  const out = new Map<string, number>();
  for (const id of ids) {
    const k = lib.resolve(id);
    if (!isTechnic(k ? lib.byId.get(k) : undefined)) out.set(k ?? id, (out.get(k ?? id) ?? 0) + 1);
  }
  return out;
}
