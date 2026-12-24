/**
 * Constructions to use again: assemblies this program knows, and what a person saved from their own projects.
 * The built-in ones are made by the same functions as the generated models, so they fit those and are checked by the same tests.
 */
import { at, axisAngle } from '../math.ts';
import { gearsOf, type Brick, type Group, type LooseControl } from '../model/model.ts';
import { boom, boomBase, carChassis, Kit, skidChassis, slewPlatform, stick, turn, WHEELS, X, Z } from '../ai/kit.ts';

import { generate } from '../ai/generators.ts';
import { finishTechnic } from '../ai/machinery.ts';
import { Tech } from '../ai/studless.ts';
import { notTechnic } from '../parts/technic.ts';
import type { PartsLibrary } from '../parts/library.ts';
import { MODULES, type ModuleKind } from './modules.ts';
import { planOffline } from '../ai/plan.ts';
import { solidAxle, trailChassis, wishboneAxle } from '../ai/technic.ts';

export type Control = LooseControl;
export interface Parts {
  bricks: Omit<Brick, 'id'>[];
  groups: Group[];
  controls: Control[];
}
export interface Construction extends Parts {
  id: string;
  name: string;
  about: string;
  made: number;
  thumb?: string;
}
export type Kind = ModuleKind;
export interface Template {
  id: string;
  kind: Kind;
  name: string;
  /** what it does and how */ about: string;
  /** made of LEGO Technic parts alone, without studs */ technic?: true;
  make: (k: Kit) => void;
}
const battery = (k: Kit, group: string, x: number, y: number, z: number) =>
  k.group(group, () => void k.put('84599', 72, x, y - 96, z, turn(X, Z)));

const STUDDED: Template[] = [
  {
    id: 'trail-4x4',
    kind: 'chassis',
    name: 'Off-road chassis, four-wheel drive',
    about:
      'Every wheel hangs on two wishbones with shock absorbers. One motor drives both axles through a shaft and two differentials, a servo steers.',
    make: k => void trailChassis(k, { drive: 'all' }),
  },
  {
    id: 'trail-rear',
    kind: 'chassis',
    name: 'Chassis with independent suspension, rear-wheel drive',
    about:
      'Double wishbones and shock absorbers all round. The motor drives the rear wheels through a differential, a servo steers the front ones.',
    make: k => void trailChassis(k, { drive: 'rear' }),
  },
  {
    id: 'trail-front',
    kind: 'chassis',
    name: 'Chassis with independent suspension, front-wheel drive',
    about: 'Double wishbones and shock absorbers all round. The front wheels are driven and steered at once, through universal joints.',
    make: k => void trailChassis(k, { drive: 'front' }),
  },
  {
    id: 'trail-solid',
    kind: 'chassis',
    name: 'Truck chassis with a swinging solid axle, four-wheel drive',
    about:
      'The rear axle is one stiff piece on a hinge in the middle, so all four wheels stay on the ground without any springs at the back. In front wishbones and shock absorbers.',
    make: k => void trailChassis(k, { drive: 'all', solid: true }),
  },
  {
    id: 'road',
    kind: 'chassis',
    name: 'Low car chassis with steering',
    about:
      'No suspension, so it stays low and stiff. Each rear wheel has its own motor, which makes a differential unnecessary. A servo steers.',
    make: k => {
      carChassis(k, { spec: WHEELS.street, fast: true });
      battery(k, 'Drive chassis', 10, -16, 0);
    },
  },
  {
    id: 'skid',
    kind: 'chassis',
    name: 'Chassis that steers like a tank',
    about: 'One motor per side turns all wheels of that side. Both forwards: it drives. One each way: it turns on the spot.',
    make: k => void skidChassis(k, { heavy: true, slow: true }),
  },
  {
    id: 'axle-driven',
    kind: 'suspension',
    name: 'Driven axle on double wishbones',
    about: 'A differential in the middle, universal joints to the wheels, wishbones above and below. The shaft comes in from behind.',
    make: k =>
      void k.group('Axle', () => {
        wishboneAxle(k, { drive: true, steer: false });
        // a short piece of the drive shaft, to join the rest of the drive to
        k.axle(5, [0, 0, 74], Z);
        k.bush([0, 0, 80], Z);
      }),
  },
  {
    id: 'axle-free',
    kind: 'suspension',
    name: 'Free-running axle on double wishbones',
    about: 'The wheels turn freely and follow the ground one by one. Tie rods keep them straight.',
    make: k => void k.group('Axle', () => void wishboneAxle(k, { drive: false, steer: false })),
  },
  {
    id: 'axle-solid',
    kind: 'suspension',
    name: 'Driven solid axle that swings around its middle',
    about:
      'Frames and beams make one stiff bridge with a differential in it. A pin in front and the drive shaft behind are its hinge: one wheel goes up, the other goes down.',
    make: k =>
      void k.group('Axle', () => {
        solidAxle(k, { drive: true });
        // the two rails it hangs from, and a piece of the drive shaft to join the rest of the drive to
        for (const s of [-1, 1]) k.beam(15, [s * 40, -80, 0], Z, X, 7);
        k.axle(8, [0, 0, 110], Z);
        k.bush([0, 0, 120], Z);
      }),
  },
  {
    id: 'platform',
    kind: 'turning',
    name: 'Turning platform with a motor',
    about: 'A turntable with teeth on the outside. A motor with a 12-tooth gear walks around it and takes the platform along.',
    make: k => void slewPlatform(k, 0, 0),
  },
  {
    id: 'arm',
    kind: 'turning',
    name: 'Excavator arm on a turning platform',
    about: 'Two joints, each with a worm gear and 40 teeth. A worm holds its load by itself, so the arm stays up with the motor off.',
    make: k => {
      const s = slewPlatform(k, 0, 0),
        c = at(0, 0, s.z);
      k.within(c, () => {
        const b = boomBase(k, s.top, -180);
        k.within(at(0, b.yp, b.zp, axisAngle(X, -0.6)), () => {
          boom(k, { color: 14, stick: true });
          k.within(at(0, 40, -280, axisAngle(X, 1.6)), () => stick(k, { color: 14, bucket: 72 }));
        });
      });
    },
  },
  {
    id: 'gearbox-45',
    kind: 'gears',
    name: 'Reduction gear, 45 to 1',
    about: 'Three pairs of gears, one after the other: 8 to 24, 8 to 24 and 8 to 40 teeth. The output is slow and very strong.',
    make: k => {
      const d = generate(planOffline('gearbox')).kit;
      k.items.push(...d.items);
      k.groups.push(...d.groups);
      k.controls.push(...d.controls);
    },
  },
];
export const TEMPLATES: Template[] = [
  ...MODULES.map(m => ({ ...m, technic: true as const, make: (k: Kit) => m.make(k as Tech) })),
  ...STUDDED,
];
export const KINDS: [Kind, string][] = [
  ['chassis', 'Chassis'],
  ['suspension', 'Suspension'],
  ['steering', 'Steering'],
  ['differential', 'Differentials'],
  ['gears', 'Gears'],
  ['motor', 'Motor mounts'],
  ['engine', 'Engines'],
  ['air', 'Pneumatics'],
  ['turning', 'Turning and lifting'],
  ['arm', 'Mechanical arms'],
];
/** The parts of a built-in construction. The ones without studs look for their pins in the parts themselves, so the library is needed. */
export async function makeTemplate(id: string, lib: PartsLibrary): Promise<Parts | undefined> {
  const t = TEMPLATES.find(t => t.id === id);
  if (!t) return undefined;
  const k = t.technic ? new Tech() : new Kit();
  t.make(k);
  if (k instanceof Tech) await finishTechnic(k, lib);
  return { bricks: k.items, groups: k.groups, controls: k.controls };
}
/** nothing but LEGO Technic in it */
export const allTechnic = (p: Parts, lib: PartsLibrary) =>
  !notTechnic(
    p.bricks.map(b => b.part),
    lib,
  ).size;

const FORMAT = 'brick-constructions';
const LIMIT = 20_000;
export const toFile = (list: Construction[]) => JSON.stringify({ format: FORMAT, version: 1, items: list });
export const isConstructions = (text: string) => text.slice(0, 200).includes(`"${FORMAT}"`);
/** Reads a file of constructions. Anything that is not one of ours, or damaged, is refused with a reason. */
export function fromFile(text: string): Construction[] {
  let j: { format?: unknown; items?: unknown };
  try {
    j = JSON.parse(text);
  } catch {
    throw new Error('This is not a file of constructions.');
  }
  if (j?.format !== FORMAT || !Array.isArray(j.items)) throw new Error('This is not a file of constructions.');
  return j.items.flatMap(x => {
    const c = check(x);
    return c ? [c] : [];
  });
}
const str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
function check(x: any): Construction | undefined {
  if (!x || !Array.isArray(x.bricks) || !x.bricks.length || x.bricks.length > LIMIT) return undefined;
  const bricks: Construction['bricks'] = [];
  for (const b of x.bricks) {
    if (
      !b ||
      typeof b.part !== 'string' ||
      !Number.isInteger(b.color) ||
      !Array.isArray(b.m) ||
      b.m.length !== 12 ||
      !b.m.every(Number.isFinite)
    )
      return undefined;
    bricks.push({ part: b.part.slice(0, 40), color: b.color, m: b.m.slice(), ...(Number.isInteger(b.g) ? { g: b.g } : {}) });
  }
  const groups: Group[] = (Array.isArray(x.groups) ? x.groups : []).flatMap((g: any) =>
    g && Number.isInteger(g.id) ? [{ id: g.id, name: str(g.name, 80) || 'Group' }] : [],
  );
  const controls: Control[] = (Array.isArray(x.controls) ? x.controls : []).filter(
    (c: any) =>
      c &&
      Number.isInteger(c.index) &&
      c.index >= 0 &&
      c.index < bricks.length &&
      (c.mode === 'speed' || c.mode === 'servo') &&
      Number.isFinite(c.speed),
  );
  return {
    id: str(x.id, 60),
    name: str(x.name, 80) || 'Construction',
    about: str(x.about, 400),
    made: Number.isFinite(x.made) ? x.made : 0,
    bricks,
    groups,
    controls: controls.map(({ gears, ...c }) => ({ ...c, name: str(c.name, 40), ...gearsOf(gears, n => n >= 0 && n < bricks.length) })),
    ...(typeof x.thumb === 'string' && /^data:image\/(webp|png|jpeg);base64,[\w+/=]+$/.test(x.thumb) && x.thumb.length < 400_000
      ? { thumb: x.thumb }
      : {}),
  };
}
