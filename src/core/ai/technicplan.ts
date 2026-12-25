/**
 * Planning for constructions made only of LEGO Technic. The words of a request become a design: a base, what works on it, how it is
 * driven, sprung and steered. Any combination the rules of design.ts allow can come out, not only machines that have a name. What is
 * asked for and not built is said openly. The parts are placed by design.ts.
 */
import { rng } from './brickify.ts';
import { BODIES, everyDesign, isLow, nameOf, settle, signature, type Body, type Design, type Mode, type Rig } from './design.ts';
import type { BuildPlan, Kind } from './plan.ts';
import type { Wishes } from './wishes.ts';

/** subjects that exist only as Technic constructions */
export const TECHNIC_ONLY: Kind[] = [
  'bulldozer',
  'tractor',
  'motorcycle',
  'arm',
  'engine',
  'machine',
  'loader',
  'forklift',
  'miner',
  'factory',
];
/** every subject with a tested design made of Technic parts alone */
export const TECHNIC_BUILDS: Kind[] = [
  'car',
  'truck',
  'tank',
  'excavator',
  'crane',
  'robot',
  'gearbox',
  'bridge',
  'skyscraper',
  ...TECHNIC_ONLY,
];
export const WHEELED: Kind[] = ['car', 'truck', 'tractor', 'loader', 'forklift'];
/** Technic designs that run on tracks unless wheels are asked for */
export const TRACKED: Kind[] = ['tank', 'excavator', 'crane', 'robot', 'bulldozer', 'miner'];

const REFUSED =
  'LEGO TECHNIC ONLY is switched on, and there is no tested design of this subject made of Technic parts alone. Ask for a vehicle, a construction or mining machine, a crane, a robot, a production line, a tower, a bridge, an engine or a gearbox, or switch the mode off.';

/** what a request without further words means for each subject */
const PLAIN: Partial<Record<Kind, Design>> = {
  tank: { base: 'tracks', rig: 'gun' },
  excavator: { base: 'tracks', rig: 'digger' },
  crane: { base: 'tracks', rig: 'crane' },
  robot: { base: 'tracks', rig: 'gripper' },
  bulldozer: { base: 'tracks', rig: 'blade' },
  miner: { base: 'tracks', rig: 'cutter' },
  arm: { base: 'stand', rig: 'gripper' },
  loader: { base: 'wheels', rig: 'bucket' },
  forklift: { base: 'wheels', rig: 'forks' },
  factory: { base: 'line', rig: 'gripper' },
  skyscraper: { base: 'tower', rig: 'lookout' },
  bridge: { base: 'bridge' },
  motorcycle: { base: 'motorcycle' },
  engine: { base: 'bench', bench: 'engine' },
  gearbox: { base: 'bench', bench: 'gearbox' },
  machine: { base: 'bench', bench: 'pumpjack' },
  tractor: { base: 'wheels', body: 'tractor' },
};
const STYLE: Record<string, Body> = { hyper: 'super', formula: 'formula', race: 'race', suv: 'suv', pickup: 'pickup' };
/** words for the tools; a name of a whole machine counts for the tool it has */
const RIG_WORDS: [Rig, RegExp][] = [
  ['bucket', /ladowark\w*|lyzk\w* ladow\w*|wheel loader|front loader/],
  ['forks', /\bwidl(y|ami|owy\w*|owk\w*|owe\w*)|widlak\w*|fork ?lift|\bforks\b/],
  ['cutter', /glowic\w* (tnac|urab|skraw|frez|wiert)\w*|wiert\w*|frez\w*|kombajn\w*|cutter|cutting head|\bdrill\w*|tunnel\w*|\btunel\w*/],
  ['gripper', /chwytak\w*|\bchwyt\w*|gripper|\bclaws?\b|szczypc\w*|manipulator\w*|rami\w* robot\w*|robot(ic)? arm/],
  ['digger', /kopark\w*|koparce|\bkopi\w*|digger|digging|excavat|backhoe|lyzk\w*/],
  ['crane', /\bdzwig(?!ni)\w*|zuraw\w*|\bhak(iem|a|i)?\b|\bcranes?\b|\bhook\b/],
  ['gun', /\bdzial(o|em|ka|ko|kiem)\b|armat\w*|\bluf\w*|wiezyczk\w*|\bcannon|\bgun\b|\bturret/],
  ['blade', /lemiesz\w*|spych\w*|\bplug(iem|a)?\b|\bblade\b/],
];
const KIND_OF: Record<Rig, Kind> = {
  digger: 'excavator',
  gripper: 'robot',
  crane: 'crane',
  cutter: 'miner',
  gun: 'tank',
  blade: 'bulldozer',
  bucket: 'loader',
  forks: 'forklift',
  lookout: 'skyscraper',
};
export const kindOf = (d: Design): Kind =>
  d.bench === 'engine'
    ? 'engine'
    : d.bench === 'pumpjack'
      ? 'machine'
      : d.bench
        ? 'gearbox'
        : d.base === 'motorcycle' || d.base === 'bridge'
          ? d.base
          : d.base === 'line'
            ? 'factory'
            : d.rig
              ? d.rig === 'gripper' && (d.base === 'stand' || d.base === 'tower')
                ? 'arm'
                : KIND_OF[d.rig]
              : d.body === 'truck' || d.body === 'bus'
                ? 'truck'
                : d.body === 'tractor'
                  ? 'tractor'
                  : 'car';

const WHEELS =
    /on wheels|wheeled|na kol(ach|kach)|kolow(a|y|e|ej|ym|ego)\b|samochodow\w*|samojezdn\w*|na (ciezarow|samochod|aut|podwozi)\w*|(truck|car)[- ]mounted|\btruck crane|on (a|the) (truck|car)\b/,
  TRACKS = /gasienic\w*|\btrack(s|ed)\b|crawler|caterpillar/,
  STAND =
    /stacjonarn\w*|nieruchom\w*|na (podstawie|stojaku|statywie|postumencie|stole)|portow\w*|harbou?r|stationary|on a (stand|base|table)/,
  TOWER = /wiezow\w*|na wiez\w*|wiez\w* z|\btower\b/;

const BACKHOE = /koparko-? ?ladowark\w*|backhoe[- ]loader/,
  MILITARY =
    /pojazd\w* (wojskow|militarn|bojow|o?pancern|opancerzon)\w*|(wojskow|militarn|bojow|o?pancern|opancerzon)\w* (pojazd|maszyn|samochod|aut|woz)\w*|(military|armou?red|combat) (vehicle|car)|(samochod|aut|woz)\w* (o?pancern|opancerzon|bojow)\w*|transporter\w*/;
/** What the words ask for, on top of what the subject means by itself. `t` is the folded text. */
function read(t: string, kind: Kind, style: string, w: Wishes, floors?: number): Design {
  const d: Design = { ...(PLAIN[kind] ?? { base: 'wheels' }) };
  if (kind === 'car') d.body = STYLE[style] ?? 'super';
  if (kind === 'truck') d.body = style === 'bus' ? 'bus' : 'truck';
  const vehicle = kind === 'car' || kind === 'truck' || kind === 'tractor';
  if (BACKHOE.test(t)) return wish({ base: 'wheels', rig: 'digger' }, w);
  const named = RIG_WORDS.filter(([, rx]) => rx.test(t)).map(([r]) => r);
  if (kind === 'car' && !named.length && MILITARY.test(t)) named.push('gun');
  const free = vehicle || TRACKED.includes(kind) || kind === 'arm' || kind === 'skyscraper';
  if (free && named.length && !(d.rig && named.includes(d.rig))) {
    d.rig = named[0];
    delete d.body;
  }
  if (d.base !== 'bench' && d.base !== 'motorcycle' && d.base !== 'bridge' && d.base !== 'line') {
    if (WHEELS.test(t) || vehicle) d.base = 'wheels';
    else if (TRACKS.test(t)) d.base = 'tracks';
    else if (TOWER.test(t) && (d.rig === 'crane' || d.rig === 'gripper')) d.base = 'tower';
    else if (STAND.test(t)) d.base = 'stand';
    if (vehicle && TRACKS.test(t) && d.rig) d.base = 'tracks';
  }
  if (
    kind === 'factory' &&
    /conveyor|tasmociag\w*|przenosnik\w*/.test(t) &&
    !/rami\w*|robot|\barm\b|chwyt|fabryk|factory|lini[aei]/.test(t)
  )
    delete d.rig;
  if (kind === 'factory' && /fabryk\w*|factory/.test(t)) d.stations = 2;
  if (kind === 'crane' && /konstrukcj|budowl|structure/.test(t) && !/dzwig|\bcrane/.test(t)) d.base = 'tower';
  if (floors) d.storeys = floors;
  return wish(d, w);
}
/** the wishes about the running gear, applied to a design */
function wish(d: Design, w: Wishes): Design {
  const o = { ...d };
  if (w.drive) o.drive = w.drive;
  if (w.spring) {
    o.spring = w.spring;
    delete o.rearSpring;
  }
  if (w.suspension === 'solid') o.rear = 'pendulum';
  else if (w.suspension && w.suspension !== 'sprung' && w.suspension !== 'none') o.rear = 'wishbone';
  if (w.steer === 'all' || w.steer === 'rear') o.crab = true;
  else if (w.steer === 'front') delete o.crab;
  if (w.axles && w.axles > 2) o.tandem = true;
  else if (w.axles === 2) delete o.tandem;
  if (w.gearbox && o.base === 'wheels') o.speeds = Math.max(3, Math.min(5, w.speeds ?? o.speeds ?? 4)) as 3 | 4 | 5;
  if (w.auto !== undefined) {
    if (w.auto) o.auto = true;
    else delete o.auto;
  }
  if (o.bench === 'gearbox' && w.speeds && w.speeds > 3) o.bench = 'sixspeed';
  if (w.bays) o.bays = w.bays;
  else if (w.length && o.base === 'bridge') o.bays = Math.round(w.length / 12) - 1;
  if (w.stations) o.stations = w.stations;
  if (w.fast && !w.gearbox && o.base === 'wheels') o.pair = 'fast';
  if (w.strong && o.base === 'wheels') o.pair = 'slow';
  return o;
}

/** which parts of a design these wishes lay down */
function fixedBy(w: Wishes, floors?: number): (keyof Design)[] {
  const out: (keyof Design)[] = [];
  if (w.drive) out.push('drive');
  if (w.spring) out.push('spring');
  if (w.suspension && w.suspension !== 'sprung' && w.suspension !== 'none') out.push('rear');
  if (w.steer) out.push('crab');
  if (w.axles) out.push('tandem');
  if (w.gearbox) out.push('speeds');
  if (w.auto !== undefined) out.push('auto');
  if (w.bays || w.length) out.push('bays');
  if (w.stations) out.push('stations');
  if (floors) out.push('storeys');
  return out;
}
const aimsIn = (w: Wishes, t: string) => [
  ...(w.fast ? ['fast'] : []),
  ...(w.strong ? ['strong'] : []),
  ...(/teren|off-?road|potwor|monster|bezdroz|blot\w*|\brough|wertep/.test(t) ? ['rough'] : []),
];

/** Texts of the plan that belong to its design; they are written anew when the design changes. */
const TRACK_LINE = 'Drive: two chain tracks, each with its own XL motor, so that it turns on the spot',
  SLEW = 'Upper part: turns all the way round on a large turntable, driven by a motor';
const RIG_LINES: Record<Rig, string[]> = {
  digger: [
    'Arm: boom, stick and tool, each moved by its own linear actuator with a motor',
    'Cab beside the arm, battery box behind it as a counterweight',
  ],
  gripper: ['Arm with a gripper: every joint moved by its own linear actuator'],
  crane: ['Boom in three sections, raised by a linear actuator', 'Hook that hangs from the tip and swings freely'],
  cutter: ['Cutter head: a cone of gears that a large motor turns at the tip of the boom', 'Boom raised and lowered by a linear actuator'],
  gun: ['Gun raised and lowered by a linear actuator'],
  blade: ['Blade on two push arms, raised and lowered by a linear actuator'],
  bucket: ['Loader arms with parallel rods that keep the bucket level while it goes up', 'Second actuator that tips the bucket'],
  forks: ['Loader arms with parallel rods that keep the forks level while they go up', 'Second actuator that tilts the forks'],
  lookout: ['Viewing platform with a railing and a roof'],
};
const BENCH_LINES = {
  engine: ['Four cylinders in line, their pistons driven by a crankshaft with opposite throws'],
  gearbox: ['Three speeds with two driving rings and gear levers', 'Ratios 1:0.6, 1:1 and 1:1.67 between motor and output'],
  sixspeed: [
    'Six speeds with three driving rings on four shafts, all moved by one gear lever',
    'Ratios from 9:1 down to 1:1.67 between motor and output, evenly spaced',
  ],
  pumpjack: ['Motor geared down 5:1 turns a crank', 'Connecting beam rocks the walking beam, which lifts the pump rod'],
};
export function describe(d: Design): string[] {
  const out: string[] = [];
  const say = (s: string) => void out.push(s);
  if (d.bench) return BENCH_LINES[d.bench];
  if (d.base === 'motorcycle')
    return [
      'Drive: chain from 16 to 40 teeth to the rear wheel',
      'Raked steering head: the fork turns freely and straightens itself while riding',
    ];
  if (d.base === 'bridge')
    return [
      `Bridge of ${d.bays} bays: side walls and road frames overlap, so no joint of one lies over a joint of the other`,
      'Piers under both ends, and between them wherever the way would be longer than four bays',
    ];
  if (d.base === 'tracks') say(TRACK_LINE);
  if (d.base === 'stand') say('Stand with feet far to the sides');
  if (d.base === 'tower') say(`Lattice tower of ${d.storeys} storeys; frames across bridge every joint of its walls`);
  if (d.base === 'line') {
    say(
      d.stations! > 1
        ? `${d.stations} equal stations on one frame, each built and checked as a unit of its own`
        : 'One station on a frame that holds it together',
    );
    say('Belt conveyor from chain links, driven by its own XL motor');
  }
  const turns = d.rig && !['blade', 'bucket', 'forks', 'lookout'].includes(d.rig);
  if (turns) say(SLEW);
  if (d.rig) for (const s of RIG_LINES[d.rig]) say(s);
  if (d.base === 'tracks' && d.rig === 'gripper') say('Head with two round eyes');
  if (d.base === 'wheels') {
    say(
      d.tandem
        ? d.drive === 'all'
          ? 'Drive: all six wheels, with a differential on each axle'
          : 'Drive: both rear axles, each through a differential'
        : d.drive === 'rear'
          ? 'Drive: rear wheels, through a differential'
          : d.drive === 'front'
            ? 'Drive: front wheels, through a differential'
            : 'Drive: all four wheels, with a differential on each axle',
    );
    say(
      d.rear === 'pendulum'
        ? 'Suspension: double wishbones with shock absorbers in front, a solid axle that swings around its middle at the back'
        : 'Suspension: every wheel on its own double wishbones with two shock absorbers',
    );
    if (d.rearSpring && d.rearSpring !== d.spring)
      say(d.spring === 'soft' ? 'Springs: soft in front, hard at the back' : 'Springs: hard in front, soft at the back');
    else say(d.spring === 'hard' ? 'Hard shock absorbers' : 'Soft shock absorbers');
    say(
      d.crab
        ? 'Steering: all four wheels, the rear ones against the front ones, with a servo motor at each end'
        : 'Steering: front wheels, turned by a servo motor',
    );
    if (d.speeds) {
      say(`Gearbox: ${d.speeds} speeds with driving rings, moved by one lever`);
      if (d.auto) say('Gears change by themselves while driving');
    } else if (d.pair === 'middle') say('Gears: 20 to 28 teeth behind the motor, for more speed');
    else if (d.pair === 'fast') say('Gears: 24 to 24 teeth behind the motor, for the highest speed');
    if (d.body === 'truck') say('Loading bed tipped by a linear actuator');
    if (d.body === 'bus') say('Body of a bus: frames as windows carry a long roof');
    if (d.body === 'formula') say('Open racing car: narrow nose, wings in front and behind, wheels that stand free');
  }
  return out;
}

/** the features older parts of the program and stored plans read; they follow from the design */
function features(p: BuildPlan, d: Design) {
  const has = new Set(p.features.filter(f => !['independent', 'solid', 'rwd', 'fwd', 'soft', 'hard'].includes(f)));
  if (d.base === 'wheels') {
    has.add('independent');
    if (d.rear === 'pendulum') has.add('solid');
    if (d.drive === 'rear') has.add('rwd');
    if (d.drive === 'front') has.add('fwd');
    has.add(d.spring ?? 'soft');
    p.wheels = isLow(d) ? 'street' : 'offroad';
  }
  p.features = [...has];
}
/** puts a settled design into a plan: subject, features, texts */
function apply(p: BuildPlan, d: Design) {
  const lines = new Set(p.design ? describe(p.design) : []);
  p.design = d;
  p.kind = kindOf(d);
  p.style = d.body === 'truck' ? 'dump' : (d.body ?? 'standard');
  features(p, d);
  p.understood = [...p.understood.filter(u => !lines.has(u)), ...describe(d)];
}
/** the same plan with another design, for the engineers who chose it */
export function withDesign(p: BuildPlan, d: Design): BuildPlan {
  const q = structuredClone(p);
  apply(q, d);
  return q;
}
/** plans of earlier versions have no design; it follows from their kind and features */
export function designOf(p: BuildPlan): Design {
  if (p.design) return p.design;
  const has = (f: string) => p.features.includes(f);
  const d: Design = { ...(PLAIN[p.kind] ?? { base: 'wheels' }) };
  if (p.kind === 'car') d.body = BODIES.includes(p.style as Body) ? (p.style as Body) : 'super';
  if (p.kind === 'truck') d.body = 'truck';
  if (d.base === 'wheels') {
    d.drive = has('rwd') ? 'rear' : has('fwd') ? 'front' : 'all';
    d.rear = has('solid') ? 'pendulum' : 'wishbone';
    d.spring = has('hard') ? 'hard' : 'soft';
  }
  return settle(d).design;
}
export const low = (p: BuildPlan) => p.kind === 'car' && isLow(designOf(p));

const pick = <T>(l: readonly T[], R: () => number) => l[Math.floor(R() * l.length) % l.length];
/** colours that go together: main, frame, accent */
const SCHEMES: [number, number, number][] = [
  [25, 0, 71],
  [322, 72, 15],
  [27, 0, 72],
  [85, 0, 14],
  [288, 72, 25],
  [4, 72, 15],
  [15, 0, 4],
  [14, 72, 0],
];
/**
 * What a mode adds where the request leaves the choice open. ENGINEERING keeps to what the task needs, CREATIVE takes unusual
 * mechanics and colours, EXTREME DETAIL takes the richest machine the rules allow.
 */
function enrich(d: Design, mode: Mode, seed: number, w: Wishes, t: string): Design {
  const o = { ...d };
  const R = rng(seed);
  const free = (k: keyof Design) => o[k] === undefined;
  const open = !/prost\w*|\bsimple|\beasy|latw\w*/.test(t);
  const room = o.base === 'wheels' && !o.rig && ['super', 'race', 'suv', 'pickup', 'truck'].includes(o.body ?? 'super');
  if (/potwor|monster|bestia/.test(t) && o.base === 'wheels' && !o.rig) {
    o.spring ??= 'soft';
    if (!w.steer) o.crab = true;
    if (!w.gearbox) o.speeds ??= 3;
  }
  if (mode === 'extreme' && open) {
    if (o.base === 'wheels') {
      if (!w.drive) o.drive = 'all';
      if (!w.axles && (o.body === 'truck' || (o.rig && !['bucket', 'forks'].includes(o.rig)))) o.tandem = true;
      if (room && !w.gearbox) o.speeds = o.body === 'truck' ? 4 : o.body === 'suv' || o.body === 'pickup' ? 3 : 5;
      if (room && !w.steer && (o.body === 'suv' || o.body === 'pickup')) o.crab = true;
      if (o.speeds && w.auto === undefined) o.auto = true;
    }
    if (free('storeys')) o.storeys = o.rig === 'lookout' ? 6 : 3;
    if (free('bays')) o.bays = 9;
    if (free('stations')) o.stations = 3;
    if (o.bench === 'gearbox' && !w.speeds) o.bench = 'sixspeed';
  }
  if (mode === 'creative' && o.base === 'wheels') {
    if (room && o.body !== 'truck' && !w.steer && R() < 0.5) o.crab = true;
    else if (room && !w.gearbox && R() < 0.5) o.speeds = 4;
    if (o.rig && !['bucket', 'forks'].includes(o.rig) && !w.axles && R() < 0.5) o.tandem = true;
  }
  return o;
}
/** what makes the second design richer than the first, with the values of the first */
const extras = (plain: Design, rich: Design): BuildPlan['added'] =>
  Object.fromEntries(
    (Object.keys({ ...plain, ...rich }) as (keyof Design)[]).filter(k => plain[k] !== rich[k]).map(k => [k, plain[k] ?? null]),
  );
/** A machine nobody asked for by name: a combination that is neither the usual one of any subject nor among the known ones. */
export function invent(seed: number, known: string[] = []): Design {
  const usual = new Set([...known, ...Object.values(PLAIN).map(signature), ...BODIES.map(body => signature({ base: 'wheels', body }))]);
  const rare = (d: Design) =>
    (d.crab ? 1 : 0) + (d.tandem ? 1 : 0) + (d.speeds ? 1 : 0) + (d.rig && d.base !== 'tracks' ? 2 : 0) + (d.rig === 'cutter' ? 1 : 0);
  const all = everyDesign().filter(d => !d.bench && d.base !== 'motorcycle' && !usual.has(signature(d)) && rare(d) > 1);
  const R = rng(seed);
  return pick(all.length ? all : everyDesign(), R);
}
const NOVEL =
  /czego(s)? (jeszcze )?nie ma|\bnowego\b|wymysl\w*|zaskocz\w*|unikaln\w*|oryginaln\w*|\binvent|surprise me|something new|not in (the|my) library|never been/;
/** the words leave the subject to the program */
export const isNovel = (t: string) => NOVEL.test(t);

export interface Setting {
  mode?: Mode;
  /** signatures of designs the user has already */ known?: string[];
}
/** Turns a plan into one for Technic parts alone. `t` is the folded text of the request, `asked` what it named. */
export function technicPlan(p: BuildPlan, w: Wishes, t: string, asked: { style: string; kind: Kind }, o: Setting = {}): BuildPlan {
  const say = (s: string) => void p.understood.push(s),
    no = (s: string) => void p.limits.push(s);
  const mode = o.mode ?? 'engineering';
  p.technic = true;
  p.mode = mode;
  p.size = 1;
  delete p.body;
  delete p.real;
  say('Only LEGO Technic parts');
  const novel = isNovel(t) && (asked.kind === 'sculpture' || !TECHNIC_BUILDS.includes(asked.kind));
  if (asked.kind === 'mech') p.kind = 'robot';
  if (p.kind === 'robot' && asked.style === 'arm') p.kind = 'arm';
  if (!novel && !TECHNIC_BUILDS.includes(p.kind)) {
    p.refused = REFUSED;
    return p;
  }
  let d: Design;
  if (novel) {
    d = wish(invent(p.seed, o.known), w);
    p.limits = p.limits.filter(l => !l.startsWith('The offline planner did not recognise'));
    say('A combination of assemblies that is not in your library yet');
  } else d = enrich(read(t, p.kind, asked.style, w, p.floors), mode, p.seed, w, t);
  const s = settle(d);
  if (!novel) p.added = extras(settle(enrich(read(t, p.kind, asked.style, w, p.floors), 'engineering', p.seed, w, t)).design, s.design);
  apply(p, s.design);
  p.fixed = fixedBy(w, p.floors);
  p.aims = aimsIn(w, t);
  p.title = title(p, asked, t);
  if (mode === 'creative' && !p.understood.some(u => u.startsWith('Colours'))) {
    const [main, second, accent] = pick(SCHEMES, rng(p.seed + 7));
    p.colors = { main, second, accent };
  }
  for (const f of s.fixes) no(f);
  honest(p, s.design, w, t, asked).forEach(no);
  return p;
}
/** gives a plan the design that came from outside, corrected where it has to be */
export function technicFrom(p: BuildPlan, wanted: Design) {
  const s = settle(wanted);
  delete p.refused;
  apply(p, s.design);
  p.title ||= nameOf(s.design);
  p.limits = [...new Set([...p.limits, ...s.fixes])];
}
function title(p: BuildPlan, asked: { style: string; kind: Kind }, t: string): string {
  const d = p.design!;
  if (asked.kind === 'car' && !d.rig) {
    if (/potwor|monster|bestia/.test(t)) return 'Off-road monster';
    if (asked.style === 'race' && /rally|rajd/.test(t)) return 'Rally car';
    if (asked.style === 'hyper' || /hyper|hiper/.test(t)) return 'Hypercar';
  }
  if (d.rig === 'gun' && d.base === 'tracks') return 'Battle tank';
  return nameOf(d);
}
/** what was asked for and is not built, or is built in another way than the words may suggest */
function honest(p: BuildPlan, d: Design, w: Wishes, t: string, asked: { style: string; kind: Kind }): string[] {
  const out: string[] = [];
  const no = (s: string) => void out.push(s);
  if (d.base === 'wheels') {
    if (w.suspension === 'strut')
      no('MacPherson struts are not among the tested assemblies. This model gets double wishbones, so each wheel moves on its own.');
    if (w.suspension === 'multilink')
      no('Multi-link suspension is not among the tested assemblies. This model gets double wishbones, so each wheel moves on its own.');
    if (w.suspension === 'none') no('The tested Technic chassis always has suspension.');
    if (w.steer === 'rear' && d.crab)
      no('The rear wheels steer together with the front ones. Steering with the rear wheels alone is not built.');
    if (w.speeds && d.speeds && w.speeds > 5)
      no(
        'The largest gearbox that fits between the axles of a car has five speeds. Six speeds are available as a separate model: ask for a six-speed gearbox.',
      );
    if (w.speeds && w.speeds < 3 && d.speeds) no('The smallest gearbox for a car has three speeds.');
    if (d.auto) no('The gears are changed by the program, like by a hub with a motor, not by a mechanism that feels the load.');
    if (w.axles && w.axles > 3) no(`You asked for ${w.axles} axles. The tested running gear has three at most.`);
    if (/rozstaw\w* (\w+ )?osi|wheel ?base/.test(t))
      no(
        'The distance between the axles follows from the tested chassis. When the model is ready, you can ask for a changed copy of it, with the wheelbase longer or shorter by some modules.',
      );
    if (w.motors && w.motors > 1)
      no(`You asked for ${w.motors} motors. The tested chassis uses one motor for driving and a servo for steering.`);
  }
  if (asked.kind === 'truck' && d.body === 'truck' && asked.style !== 'dump' && asked.style !== 'box')
    no('The tested Technic truck has a tipping bed. Other bodies are not among the designs.');
  if (asked.kind === 'car' && !d.rig && !['super', 'race', 'suv', 'pickup', 'hyper', 'formula', 'sedan'].includes(asked.style))
    no('There is no separate Technic body for this kind of car. It gets the low coupé.');
  if (d.base === 'motorcycle') no('It cannot balance on two wheels by itself, so it has small side wheels, and it is steered by hand.');
  if (d.bench === 'engine') {
    if (/\bv ?(6|8|10|12|16)\b|widlast/.test(t)) no('The tested engine has four cylinders in line. V engines are not among the designs.');
    no('The pistons do not make power: as in LEGO sets, a motor turns the crankshaft and moves them.');
  }
  if ((d.bench === 'gearbox' || d.bench === 'sixspeed') && w.speeds && w.speeds !== (d.bench === 'gearbox' ? 3 : 6))
    no('Gearboxes that stand on their own are tested with three and with six speeds. You get the one that covers your wish.');
  if (d.base === 'wheels' && w.tracks)
    no('This kind of model has wheels. Tracks are used under turntables and blades: excavators, cranes, robots, tanks, bulldozers.');
  if (asked.kind === 'mech') no('Balanced walking on two legs is not simulated. The Technic robot runs on tracks.');
  if (BACKHOE.test(t)) no('A backhoe loader also has a shovel in front. A machine gets one tool here, and this one has the digging arm.');
  if (d.rig === 'crane') no('The boom raises and lowers loads directly. A rope winch is not built in.');
  if (d.rig === 'forks') no('The forks go up on parallel arms. A mast with a chain hoist is not among the tested assemblies.');
  if (d.rig === 'cutter') no('The cutter head turns and swings, but the simulation does not remove any rock.');
  if (w.hydraulic || w.pneumatic)
    if ((d.rig && d.rig !== 'lookout') || d.body === 'truck')
      no(
        'The cylinders are linear actuators: a motor turns a screw that pushes the rod. They do the work of hydraulic cylinders and hold their place without pressure. Air and hoses are not built in.',
      );
    else no('Pneumatic cylinders are not built into this kind of model.');
  if (d.bench !== 'engine' && w.pistons)
    no('An engine with moving pistons is not built into vehicles. It is available as a separate model: ask for a Technic piston engine.');
  if (w.opening) no('Doors and bonnets of generated models do not open. You can add hinges in the editor.');
  if (w.lights) no('Lights are not built in.');
  if (w.winch && d.rig !== 'crane') no('A winch is not built in.');
  if (w.trailer) no('A trailer is not built in.');
  if (p.mode === 'extreme' && /tysi\w*|thousand/.test(t))
    no('The number of parts follows from the machine. More storeys, bays or stations make it larger.');
  return out;
}

/** turns the plan to the next body or variation, and says which */
export function nextBody(p: BuildPlan): string {
  const d = p.technic ? designOf(p) : undefined;
  if (d?.base === 'wheels' && !d.rig && d.body !== 'truck' && d.body !== 'tractor' && d.body !== 'bus') {
    const l = ['super', 'race', 'suv', 'pickup'] as const;
    const body = l[(l.indexOf(d.body as (typeof l)[number]) + 1) % l.length];
    apply(p, settle({ ...d, body }).design);
    p.title = nameOf(p.design!);
    return `Style: ${{ super: 'low coupé', race: 'race car', suv: 'off-road suv', pickup: 'pickup' }[body]}`;
  }
  p.seed++;
  return 'New variation';
}

const BETTER =
  /(zawieszeni\w*|suspension).*(zaawansowan\w*|lepsz\w*|advanced|better|sophisticated)|(zaawansowan\w*|lepsz\w*|advanced|better)( \w+)? (zawieszeni\w*|suspension)/;
const NOT = /\b(bez|usun\w*|zdejmij|zabierz|wyrzuc|without|remove|no|drop)\b/;
/** the same design as another mode would make it; what the request laid down stays */
export function inMode(old: BuildPlan, mode: Mode): { plan: BuildPlan; changes: string[] } {
  const was = designOf(old),
    kept = new Set(old.fixed ?? []);
  // first without what the mode before had added, unless somebody asked for it since
  const base: Design = { ...was };
  for (const [k, v] of Object.entries(old.added ?? {})) if (!kept.has(k)) Object.assign(base, { [k]: v ?? undefined });
  const plain = settle(base).design;
  const start = { ...plain };
  if (mode === 'extreme') for (const k of ['storeys', 'bays', 'stations'] as const) if (!kept.has(k)) delete start[k];
  const rich = enrich(start, mode, old.seed + 1, {}, '');
  const d = { ...rich };
  for (const k of Object.keys({ ...was, ...rich }) as (keyof Design)[]) if (kept.has(k)) Object.assign(d, { [k]: was[k] });
  const s = settle(d);
  const plan = withDesign(old, s.design);
  plan.mode = mode;
  plan.added = extras(plain, s.design);
  const before = describe(was),
    changes = describe(s.design).filter(x => !before.includes(x));
  const auto = 'The gears are changed by the program, like by a hub with a motor, not by a mechanism that feels the load.';
  if (s.design.auto && !plan.limits.includes(auto)) plan.limits.push(auto);
  return { plan, changes };
}
/**
 * Changes a Technic design in the open project by what a sentence says. Whatever the sentence does not mention stays. `n` is the plan
 * the sentence would give by itself; it tells whether another machine is named.
 */
export function technicChange(
  old: BuildPlan,
  n: BuildPlan,
  asked: { kind: Kind; style: string },
  w: Wishes,
  t: string,
): { plan: BuildPlan; changes: string[] } {
  const p: BuildPlan = structuredClone(old);
  const was = designOf(old);
  p.design = was;
  let d: Design = { ...was };
  const off = NOT.test(t),
    changes: string[] = [];
  const named = RIG_WORDS.filter(([, rx]) => rx.test(t)).map(([r]) => r);
  const gears = w.gearbox && was.base === 'wheels';
  if (off && w.gearbox) {
    delete d.speeds;
    delete d.auto;
    w = { ...w, gearbox: undefined, speeds: undefined, auto: undefined };
  }
  if (off && (w.steer === 'rear' || w.steer === 'all')) {
    delete d.crab;
    w = { ...w, steer: undefined };
  }
  if (off && w.axles && w.axles > 2) {
    delete d.tandem;
    w = { ...w, axles: undefined };
  }
  const turning = was.base !== 'bench' && was.base !== 'motorcycle' && was.base !== 'bridge' && was.base !== 'line';
  const vehicle = asked.kind === 'car' || asked.kind === 'truck' || asked.kind === 'tractor';
  if (turning && named.length && !off) {
    // "zamiast łyżki daj chwytak": the tool after "instead of" goes away
    const gone = /(zamiast|instead of|zamien) (\w+ )?(\w+)/.exec(t)?.[0] ?? '';
    const next = named.find(r => !RIG_WORDS.find(([q]) => q === r)![1].test(gone)) ?? named[0];
    if (next !== d.rig) {
      d.rig = next;
      if (next === 'bucket' || next === 'forks') d.base = 'wheels';
    }
  } else if (off && named.length && d.base === 'wheels') {
    delete d.rig;
    d.body = 'suv';
  }
  if (turning && d.rig) {
    if (/\bna kol(a|ach)\b|on(to)? wheels|\bkola zamiast|wheels instead/.test(t) && !w.drive) d.base = 'wheels';
    else if (TRACKS.test(t) && !off && d.base !== 'tracks') d.base = 'tracks';
    else if (/\bna wiez\w*|on(to)? a tower/.test(t)) d.base = 'tower';
    else if (/\bna (podstaw|stoj|statyw)\w*|on(to)? a stand/.test(t)) d.base = 'stand';
  }
  if (was.base === 'wheels' && !d.rig && asked.kind !== 'sculpture' && vehicle && !gears) {
    // another body for the same running gear
    if (asked.kind === 'car' && STYLE[asked.style] && STYLE[asked.style] !== was.body && n.title !== 'Car') d.body = STYLE[asked.style];
    else if (asked.kind === 'truck' && /ciezarow|wywrot|autobus|\bbus|truck|dump/.test(t)) d.body = asked.style === 'bus' ? 'bus' : 'truck';
    else if (asked.kind === 'tractor') d.body = 'tractor';
  }
  d = wish(d, w);
  const more =
      /\b(wyzsz\w*|wyzej|dluzsz\w*|dluzej|wieksz\w*|higher|taller|longer|bigger|larger|more)\b|kolejn\w* (pietr|przes|stanow|stacj)\w*/.test(
        t,
      ),
    less = /\b(nizsz\w*|krotsz\w*|mniejsz\w*|lower|shorter|smaller|fewer)\b/.test(t);
  if (n.floors && was.base === 'tower') d.storeys = n.floors;
  else if (more || less) {
    const by = more ? 1 : -1;
    if (was.base === 'tower' && !n.floors) d.storeys = (was.storeys ?? 3) + by * 2;
    if (was.base === 'bridge' && !w.bays && !w.length) d.bays = (was.bays ?? 4) + by * 2;
    if (was.base === 'line' && !w.stations) d.stations = (was.stations ?? 1) + by;
    if (was.base === 'wheels' && more && was.body === 'truck' && !w.axles) d.tandem = true;
  }
  if (/\b(szybsz\w*|szybciej|przyspiesz\w*|faster|quicker|more speed)\b/.test(t) && was.base === 'wheels' && !was.speeds)
    d.pair = was.pair === 'middle' || was.pair === 'fast' ? 'fast' : 'middle';
  if (/\b(silniejsz\w*|mocniejsz\w*|mocniej|stronger|more (torque|power|force))\b/.test(t) && was.base === 'wheels' && !was.speeds)
    d.pair = was.pair === 'fast' ? 'middle' : 'slow';
  let told = '';
  if (BETTER.test(t) && was.base === 'wheels') {
    // the steps from a simple suspension to the best one that is built and tested
    if (was.rear === 'pendulum') d.rear = 'wishbone';
    else if (!was.rearSpring) {
      d.spring = 'soft';
      d.rearSpring = 'hard';
    } else
      told =
        'This is the most advanced suspension among the tested assemblies already: double wishbones on every wheel, with springs chosen for each axle.';
  }
  const s = settle(d);
  const before = describe(was),
    after = describe(s.design);
  if (signature(s.design) !== signature(was) || after.join() !== before.join()) {
    if (kindOf(s.design) !== kindOf(was) || s.design.body !== was.body || s.design.base !== was.base) {
      p.title = nameOf(s.design);
      changes.push(`Now: ${p.title.toLowerCase()}`);
    }
    changes.push(...after.filter(a => !before.includes(a)));
    if (!changes.length) changes.push(...before.filter(b => !after.includes(b)).map(() => 'One assembly less'));
    apply(p, s.design);
  }
  const limits = [...s.fixes, ...honest(p, s.design, w, t, { kind: p.kind, style: p.style }), ...(told ? [told] : [])];
  p.fixed = [...new Set([...(old.fixed ?? []), ...fixedBy(w, n.floors), ...(s.design.pair !== was.pair ? ['pair'] : [])])];
  if (s.design.spring !== was.spring || s.design.rearSpring !== was.rearSpring) p.fixed = [...new Set([...p.fixed, 'spring'])];
  p.aims = [...new Set([...(old.aims ?? []), ...aimsIn(w, t)])];
  // limits that spoke of the old design go with it
  const stale = new Set(honest(old, was, {}, '', { kind: old.kind, style: old.style }));
  p.limits = [...new Set([...p.limits.filter(l => !stale.has(l)), ...limits])];
  return { plan: p, changes };
}
