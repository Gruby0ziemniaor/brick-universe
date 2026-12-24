/**
 * What to build. A plan is made from the user's words, either by the offline planner below or by
 * Claude, and both must pass the same validation before anything is generated.
 */
import { fold } from '../text.ts';
import { NUM, readWishes, type Wishes } from './wishes.ts';
import type { Design, Mode } from './design.ts';
import { BENCHES, BASES, BODIES, LIMITS, RIGS } from './design.ts';
import { designOf, isNovel, technicChange, technicFrom, technicPlan, TECHNIC_ONLY, TRACKED, type Setting } from './technicplan.ts';
import { bodyFor, compare, mid, namedVehicle, REAL, vehicle, type CarBody, type Real, type Vehicle } from './vehicles.ts';
export const KINDS = [
  'car',
  'truck',
  'tank',
  'excavator',
  'crane',
  'robot',
  'mech',
  'house',
  'castle',
  'skyscraper',
  'bridge',
  'plane',
  'ship',
  'gearbox',
  'windmill',
  'armour',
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
  'sculpture',
] as const;
export type Kind = (typeof KINDS)[number];
export interface Shape {
  op: 'box' | 'ellipsoid' | 'cylinder' | 'cone' | 'wedge';
  cut?: boolean;
  /** centre in studs; y is the bottom, in studs */ at: [number, number, number];
  size: [number, number, number];
  axis?: 'x' | 'y' | 'z';
  color: number;
}
export interface BuildPlan {
  kind: Kind;
  title: string;
  style: string;
  colors: { main: number; second: number; accent: number };
  size: number;
  seed: number;
  floors?: number;
  length?: number;
  width?: number;
  wheels?: 'small' | 'street' | 'offroad';
  features: string[];
  shapes?: Shape[];
  /** made of LEGO Technic alone */ technic?: boolean;
  /** the assemblies a Technic machine is put together from */ design?: Design;
  /** what the design was made for */ mode?: Mode;
  /** parts of the design that the request laid down; the engineers choose the others */ fixed?: string[];
  /** what the mode added to the request, with the values it would have had without; null: nothing */ added?: Partial<
    Record<keyof Design, unknown>
  >;
  /** what matters most: fast, strong, rough */ aims?: string[];
  /** why this cannot be built, when it cannot */ refused?: string;
  /** the real vehicle this one is modelled on, and the body that follows from its dimensions */ real?: Real;
  body?: CarBody;
  understood: string[];
  limits: string[];
  source: 'offline' | 'claude';
}

const COLOURS: [RegExp, number, string][] = [
  [/\b(dark ?blue|navy|granat\w*)/, 272, 'dark blue'],
  [/\b(dark ?red|maroon|burgundy|bordow\w*)/, 320, 'dark red'],
  [/\b(dark ?green|british racing green|ciemnozielon\w*)/, 288, 'dark green'],
  [/\b(sand|tan|beige|bezow\w*|piaskow\w*)\b/, 19, 'tan'],
  [/\b(light ?blue|azure|blekitn\w*|jasnoniebiesk\w*)/, 322, 'medium azure'],
  [/\b(red|czerwon\w*)/, 4, 'red'],
  [/\b(blue|niebiesk\w*)/, 1, 'blue'],
  [/\b(yellow|zolt\w*)/, 14, 'yellow'],
  [/\b(lime|limonk\w*)/, 27, 'lime'],
  [/\b(green|zielon\w*)/, 2, 'green'],
  [/\b(black|czarn\w*)/, 0, 'black'],
  [/\b(white|bial\w*)/, 15, 'white'],
  [/\b(orange|pomarancz\w*)/, 25, 'orange'],
  [/\b(purple|violet|fiolet\w*)/, 85, 'dark purple'],
  [/\b(pink|rozow\w*)/, 29, 'bright pink'],
  [/\b(gold|golden|zlot\w*)/, 297, 'pearl gold'],
  [/\b(silver|srebrn\w*)/, 179, 'flat silver'],
  [/\b(dark ?gr[ae]y|ciemnoszar\w*)/, 72, 'dark bluish gray'],
  [/\b(gr[ae]y|szar\w*)/, 71, 'light bluish gray'],
  [/\b(brown|brazow\w*)/, 70, 'reddish brown'],
];
type Rule = { kind: Kind; rx: RegExp; style?: string; title: string; colors: [number, number, number] };
const RULES: Rule[] = [
  {
    kind: 'armour',
    rx: /iron ?man|armou?r(?!ed)|(?<!o)pancerz(?!on)|zbroj\w*|suit of|statue|figurk\w*|posag/,
    title: 'Hero armour',
    colors: [320, 297, 41],
  },
  {
    kind: 'mech',
    rx: /\bmechs?\b|mecha\b|mech ?suit|exo ?suit|exo-?skeleton|egzoszkielet|walker|kombinezon/,
    title: 'Mech suit',
    colors: [72, 25, 41],
  },
  {
    kind: 'gearbox',
    rx: /gear ?box|transmission|przekladni\w*|skrzyni\w* bieg|reducer|gear train/,
    title: 'Gearbox',
    colors: [71, 4, 14],
  },
  {
    kind: 'engine',
    rx: /(piston|combustion|petrol|diesel|in-?line|v ?\d+|(four|six|\d)[- ]cylinder) engine|engine (model|block)|silnik\w* (tlok\w*|z tlok\w*|spalinow\w*|benzynow\w*|diesl\w*|rzedow\w*|widlast\w*|v ?\d+|\d+ ?-?cylindrow\w*|(cztero|szescio|osmio)cylindrow\w*)|(model|makiet\w*) silnik\w*/,
    title: 'Piston engine',
    colors: [4, 0, 71],
  },
  {
    kind: 'factory',
    rx: /(production|assembly) line|\bfactory|conveyor|fabryk\w*|lini[aei] (produkcyjn|montaz)\w*|hal\w* produkcyjn\w*|tasmociag\w*|przenosnik\w*|(gniazd|stanowisk)\w* (produkcyjn|montaz|zrobotyz)\w*/,
    title: 'Production line',
    colors: [25, 0, 71],
  },
  {
    kind: 'machine',
    rx: /pump ?-?jack|nodding donkey|oil pump|kiwon\w*|pomp\w* (naftow\w*|olejow\w*|kiwak\w*|(do )?rop[ya]\w*)|szyb\w* naftow\w*|(industrial|factory) machine(?!ry)|maszyn\w* przemyslow\w*/,
    title: 'Pump jack',
    colors: [14, 0, 4],
  },
  {
    kind: 'arm',
    rx: /(robot\w*|mechanical|industrial|gripper) arm\b|manipulator\w*|(robotyczn\w*|mechaniczn\w*|przemyslow\w*) rami\w*|rami\w* (robo\w*|mechaniczn\w*|przemyslow\w*|chwyt\w*|z chwyt\w*)/,
    title: 'Mechanical arm',
    colors: [25, 0, 71],
  },
  {
    kind: 'loader',
    rx: /(wheel|front|end|bucket)[- ]?loader|ladowark\w*/,
    title: 'Wheel loader',
    colors: [14, 0, 72],
  },
  {
    kind: 'forklift',
    rx: /fork ?-?lift|lift truck|wozk?\w* widlow\w*|widlak\w*|podnosnik\w* widlow\w*/,
    title: 'Forklift',
    colors: [25, 0, 71],
  },
  {
    kind: 'miner',
    rx: /tunnel\w*( boring)? machine|mining|road ?header|(rock|coal) cutter|drilling (rig|machine)|gornicz\w*|kombajn\w* (chodnikow|weglow|scianow)\w*|maszyn\w* (do drazenia|drazac|wiertnicz|tunel)\w*|wiertnic\w*|\btarcz\w* tunel\w*/,
    title: 'Mining machine',
    colors: [14, 72, 4],
  },
  { kind: 'bulldozer', rx: /bull ?dozer\w*|\bdozer|spychacz\w*|spychar\w*|buldozer\w*/, title: 'Bulldozer', colors: [14, 0, 71] },
  {
    kind: 'motorcycle',
    rx: /motor ?-?(cycle|bike)\w*|motocykl\w*|motorower\w*|\bchopper|\bmotor(ek|a|ze)?\b(?= (z lancuch|sportow|teren|crossow|wyscig|turystycz|szos))|(zbuduj|zrob|zaprojektuj|chce|stworz)( mi)?( \w+)? motor(ek|a)?\b/,
    title: 'Motorcycle',
    colors: [4, 0, 71],
  },
  {
    kind: 'tractor',
    rx: /\btractor(?!-| ?unit| ?trailer)|traktor\w*|ciagnik\w*\b(?! siodl)/,
    title: 'Tractor',
    colors: [2, 0, 14],
  },
  { kind: 'excavator', rx: /excavator|digger|backhoe|kopark\w*|koparce/, title: 'Excavator', colors: [14, 0, 72] },
  { kind: 'crane', rx: /\bcrane|dzwig\w*|zuraw/, title: 'Mobile crane', colors: [14, 0, 4] },
  { kind: 'tank', rx: /\btank\b|\btanks\b|czolg\w*|panzer|armou?red vehicle/, title: 'Battle tank', colors: [288, 72, 0] },
  { kind: 'robot', rx: /robot\w*|android|droid/, title: 'Robot', colors: [71, 1, 25] },
  { kind: 'windmill', rx: /wind ?mill|wind ?turbine|wiatrak\w*|mlyn|\bfan\b|wentylator/, title: 'Windmill', colors: [15, 320, 70] },
  { kind: 'castle', rx: /castle|fort(ress)?\b|zamek|zamk\w*|twierdz\w*/, title: 'Castle', colors: [71, 72, 4] },
  {
    kind: 'skyscraper',
    rx: /sky ?scraper|office tower|high-?rise|\btower\b|wiezowiec|wiez\w*|drapacz/,
    title: 'Tower',
    colors: [71, 1, 15],
  },
  { kind: 'bridge', rx: /bridge|mostu?\b|wiadukt|viaduct/, title: 'Bridge', colors: [71, 72, 4] },
  { kind: 'plane', rx: /plane|aircraft|jet\b|fighter|samolot\w*|airliner/, title: 'Propeller plane', colors: [15, 4, 72] },
  {
    kind: 'ship',
    rx: /\bship|\bboat|yacht|statek|statk\w*|\blod[zk]\w*|okret|motorowk\w*|jacht\w*|zaglow\w*/,
    title: 'Ship',
    colors: [4, 15, 72],
  },
  {
    kind: 'truck',
    rx: /\btrucks?\b|lorry|dump|ciezarow\w*|wywrotk\w*|\btir\w*|lawet\w*|dostawcz\w*|smieciark\w*|ciagnik\w* siodl\w*|\bvan\b|\bbus\b|autobus|ambulans|ambulance/,
    title: 'Truck',
    colors: [1, 71, 25],
  },
  {
    kind: 'house',
    rx: /house|\bhome\b|cottage|villa|\bwill[aei]\b|building|\bdom(ek|ku|u|em)?\b|chat[aek]\w*|budyn\w*|shop|garage|garaz|barn|school|szkol\w*/,
    title: 'House',
    colors: [19, 320, 15],
  },
  {
    kind: 'car',
    rx: /\bcars?\b|super ?car|hyper ?car|monster truck|\bmonster\b|potwor\w*|hiper ?(auto|samochod)\w*|bugatti|ferrari|lamborghini|porsche|mclaren|mercedes|\bbmw\b|\baudi\b|toyota|\bford\b|mustang|volkswagen|\bvw\b|tesla|fiat|\bopel|skoda|honda|nissan|volvo|formul[aey]\b|\brac(?:e|ing|er)\b|coupe|sedan|\bsuv\w*|jeep|off-?road\w*|pick-?up|taxi|taksowk\w*|police|radiowoz\w*|\baut(?:o|a|em|ko|ka|kiem)\b|samochod\w*|terenow\w*|osobowk\w*|sportow\w*|bolid\w*|bryk[aei]\b|bryke|\bfur[aey]\b|kabriolet\w*|\bkombi\b|hatchback|limuzyn\w*|buggy|wyscig\w*|vehicle|pojazd|roadster|hot ?rod|muscle|rally|rajdow\w*|\blazik\w*|\brover/,
    title: 'Car',
    colors: [4, 0, 71],
  },
];
const VEHICLES: Kind[] = ['car', 'truck', 'tank', 'excavator', 'crane'];
/** what is built around an engine, a gearbox or an arm */
const CARRIERS: Kind[] = [...VEHICLES, 'bulldozer', 'tractor', 'motorcycle', 'robot', 'loader', 'forklift', 'miner'];
const CAR_STYLES: [RegExp, string, string, [number, number, number]?][] = [
  [/bugatti|chiron|veyron/, 'hyper', 'Two-tone hypercar', [1, 272, 71]],
  [/lamborghini|wedge/, 'super', 'Wedge supercar', [25, 0, 72]],
  [/ferrari/, 'super', 'Red supercar', [4, 0, 71]],
  [/hyper ?car|hiper ?(auto|samochod)/, 'hyper', 'Hypercar'],
  [/super ?car|super ?samochod|super ?aut|mclaren|porsche|roadster|sport\w*|kabriolet/, 'super', 'Supercar'],
  [/formula|formul[aey]|\bf ?1\b|bolid|open-?wheel/, 'formula', 'Formula car', [4, 15, 0]],
  [/\brac(?:e|ing|er)\b|wyscig|rally|rajdow/, 'race', 'Race car', [1, 15, 25]],
  [
    /\bsuv\w*|g[- ]?klas\w*|g[- ]?(class|wagon)|land ?cruiser|jeep|off-?road|teren\w*|rover|\blazik|4 ?x ?4|monster|potwor|bestia|wojskow|military|army|buggy/,
    'suv',
    'Off-road SUV',
    [288, 0, 19],
  ],
  [/pick-?up/, 'pickup', 'Pickup', [320, 0, 71]],
  [/taxi|taksowk/, 'sedan', 'Taxi', [14, 0, 15]],
  [/police|policj\w*|policyj\w*|radiowoz/, 'police', 'Police car', [15, 0, 1]],
  [/muscle|mustang|classic|vintage|klasyczn\w*|zabytkow\w*|hot ?rod/, 'classic', 'Classic car', [320, 15, 0]],
  [/sedan|family|limousine|limuzyn|rodzinn|osobow|miejsk/, 'sedan', 'Sedan', [1, 0, 71]],
];
const TRUCKS: [RegExp, string, string][] = [
  [/dump|wywrotk|tipper/, 'dump', 'Dump truck'],
  [/\bbus\b|autobus/, 'bus', 'Bus'],
  [/\bvan\b|ambul|dostawcz|karetk/, 'van', 'Van'],
  [/flat ?bed|platform|lawet/, 'flatbed', 'Flatbed truck'],
];

/** kinds whose size can be chosen; the others stand on a chassis or mechanism of one tested size */
export const SCALABLE: Kind[] = ['house', 'castle', 'skyscraper', 'bridge', 'plane', 'ship', 'armour', 'sculpture'];
const LENGTH: Kind[] = ['house', 'bridge', 'ship'];
const FIXED_SIZE =
  'The size of this kind of model follows from its tested chassis, so it cannot be made longer, smaller or larger. The real size is shown when it is ready.';

/**
 * In the Technic mode the subject can only be a machine, so a loose word is enough. With a third entry the machine is built as the
 * nearest tested one, and the plan says so.
 */
const LOOSE: [RegExp, Kind, 'near'?][] = [
  [/\bsilni(k|cz)\w*|\bengines?\b|\bmotor\b/, 'engine'],
  [/skrzyn\w*( \w+)? \w*bieg\w*|\w*biegow\w* skrzyn\w*|\bbieg(i|ow|ami)?\b|przeloze\w*|\bgears?\b|zebat\w*/, 'gearbox'],
  [/\bwoz\w* (pancern|opancerzon|bojow)\w*/, 'car'],
  [/kombajn\w*|harvester/, 'car', 'near'],
  [/betoniark\w*|mixer|cement\w*|straz\w*|pozarnicz\w*|fire (engine|truck)|holownik\w*|cystern\w*|tanker/, 'truck', 'near'],
  [/\bwalec\b|\bwalc\w* drog\w*|road roller|rowniark\w*|grader/, 'bulldozer', 'near'],
  [/(ruchom\w*|mechaniczn\w*|wysok\w*|duz\w*|wielk\w*) (konstrukcj|budowl)\w*|(moving|large|tall|mechanical) structure/, 'crane'],
  [/mechanizm\w*|\bmechanism/, 'gearbox'],
];
/** "lego technic", "z technica", "liftarms only", but not "technical" or "techniczny" */
export const wantsTechnic = (text: string) => /\btechnic(?!al|z|n)\w{0,3}\b|\bliftarm/.test(fold(text));

/**
 * Reads a request in English or Polish without any network access. `technic`: only LEGO Technic may be used, because the mode is on;
 * naming Technic in the request does the same.
 */
export function planOffline(text: string, seed = 1, technic = false, o: Setting = {}): BuildPlan {
  const t =
    ' ' +
    fold(text)
      .replace(/[^\p{L}\p{N}\s\-./]/gu, ' ')
      .replace(/\s+/g, ' ') +
    ' ';
  const understood: string[] = [],
    limits: string[] = [];
  let best: { r: Rule; i: number } | null = null;
  for (const r of RULES) {
    const m = r.rx.exec(t);
    if (m && (!best || (m.index < best.i && !(best.r.kind === 'armour' || best.r.kind === 'mech')))) best = { r, i: m.index };
  }
  technic ||= wantsTechnic(text);
  let near = false;
  if (technic && !best) {
    const l = LOOSE.find(x => x[0].test(t));
    if (l) {
      best = { r: RULES.find(r => r.kind === l[1])!, i: 0 };
      near = !!l[2];
    }
  }
  // a gearbox or an engine named together with a vehicle is a wish for the vehicle, not the subject
  if (
    (best?.r.kind === 'gearbox' && !/(gear ?box|transmission|bieg\w*) (for|of|from|to|do|dla|z)\b/.test(t)) ||
    (best?.r.kind === 'engine' && !/(engine|silnik\w*)( \w+)? (for|of|from|do|dla|od)\b/.test(t))
  ) {
    const v = RULES.find(r => CARRIERS.includes(r.kind) && r.rx.test(t));
    if (v) best = { r: v, i: 0 };
  }
  // the arm of a digger is not the subject; a robot arm made of bricks is one of the robots
  if (best?.r.kind === 'arm') {
    const v = RULES.find(
      r => (CARRIERS.includes(r.kind) && r.kind !== 'robot' && r.rx.test(t)) || (r.kind === 'robot' && !technic && /robot/.test(t)),
    );
    if (v) best = { r: v, i: 0 };
  }
  // "off-road truck" is a truck, whichever word comes first
  if (best?.r.kind === 'car' && !/pick-?up|monster/.test(t)) {
    const v = RULES.find(r => r.kind === 'truck' && r.rx.test(t));
    if (v) best = { r: v, i: 0 };
  }
  // a named real car is a car, whatever its name sounds like; "a garage for a Fiat 126" stays a garage
  let real = namedVehicle(text);
  if (real && !best) best = { r: RULES.find(r => r.kind === 'car')!, i: 0 };
  else if (real?.id === 'cybertruck' && best!.r.kind === 'truck') best = { r: RULES.find(r => r.kind === 'car')!, i: 0 };
  if (best?.r.kind !== 'car') real = undefined;
  const rule = best?.r ?? RULES.find(r => r.kind === 'house')!;
  let kind = rule.kind;
  let style = rule.style ?? 'standard',
    title = rule.title;
  let colors: [number, number, number] = [...rule.colors];
  if (!best) {
    limits.push(
      'The offline planner did not recognise the subject. It knows vehicles, machines, buildings, aircraft, ships, robots and gearboxes. Connect Claude in Settings for free-form subjects.',
    );
    kind = 'sculpture';
    title = 'Abstract sculpture';
    colors = [1, 14, 4];
  }
  if (kind === 'car') {
    const s = CAR_STYLES.find(s => s[0].test(t));
    style = s?.[1] ?? 'sedan';
    title = s?.[2] ?? 'Car';
    if (s?.[3]) colors = [...s[3]];
    if (real) {
      style = real.style;
      title = `In the style of the ${real.name}`;
    }
  }
  if (kind === 'truck') {
    const s = TRUCKS.find(s => s[0].test(t));
    style = s?.[1] ?? 'box';
    title = s?.[2] ?? 'Box truck';
  }
  if (kind === 'house') {
    style = /modern|nowoczesn/.test(t)
      ? 'modern'
      : /only a garage|sam garaz/.test(t) || (/garage|garaz/.test(t) && !/house|home|villa|\bdom|\bwill[aei]/.test(t))
        ? 'garage'
        : 'gable';
    title = style === 'modern' ? 'Modern house' : style === 'garage' ? 'Garage' : 'House';
    if (style === 'modern') colors = [15, 72, 70];
  }
  if (kind === 'robot' && /arm\b|ramie/.test(t)) style = 'arm';
  if (kind === 'ship') style = /sail|zagl|pirate|pirack/.test(t) ? 'sail' : /war|okret|battle/.test(t) ? 'war' : 'cargo';
  if (
    /bugatti|chiron|ferrari|lamborghini|porsche|mclaren|mercedes|\bbmw\b|\baudi\b|toyota|\bford\b|mustang|volkswagen|\bvw\b|tesla|fiat|\bopel|skoda|honda|nissan|volvo|iron ?man|jeep/.test(
      t,
    )
  )
    limits.push('The model is an original design inspired by the look you named. It does not copy badges, logos or an official set.');
  const found: [number, number, string][] = [];
  let rest = t;
  for (const [rx, code, name] of COLOURS) {
    const g = new RegExp(rx.source, 'g');
    let m: RegExpExecArray | null;
    while ((m = g.exec(rest))) {
      found.push([m.index, code, name]);
      rest = rest.slice(0, m.index) + ' '.repeat(m[0].length) + rest.slice(m.index + m[0].length);
    }
  }
  found.sort((a, b) => a[0] - b[0]);
  const cs = [...new Map(found.map(f => [f[1], f])).values()];
  cs.slice(0, 3).forEach((f, i) => {
    colors[i] = f[1];
  });
  if (cs.length)
    understood.push(
      'Colours: ' +
        cs
          .slice(0, 3)
          .map(f => f[2])
          .join(', '),
    );
  if (colors[0] === colors[1]) colors[1] = colors[0] === 0 ? 72 : 0;
  let size = 1;
  if (/\b(huge|giant|massive|ogromn\w*|gigant\w*|wielk\w*)\b/.test(t)) size = 1.45;
  else if (/\b(big|large|duz\w*)\b/.test(t)) size = 1.2;
  else if (/\b(small|tiny|mini|mal(?:y|a|e|ego|ej|ych|ym|enk\w*|utk\w*)|niewielk\w*)\b/.test(t)) size = 0.75;
  const asked = size !== 1;
  if (!SCALABLE.includes(kind)) size = 1;
  if (size !== 1) understood.push(size > 1 ? 'Larger than usual' : 'Smaller than usual');
  const wanted = { kind, style };
  const p: BuildPlan = {
    kind,
    title,
    style,
    colors: { main: colors[0], second: colors[1], accent: colors[2] },
    size,
    seed,
    features: [],
    understood,
    limits,
    source: 'offline',
  };
  const fl =
    /(\d+|one|two|three|four|five|six|seven|eight|ten|jedno|dwu|trzy|cztero|piecio)[ -]?(floors?|stor(?:e?y|ies|eys)|pietr\w*|pietrow\w*)/.exec(
      t,
    );
  if (fl) p.floors = Math.max(1, Math.min(30, NUM[fl[1]] ?? +fl[1]));
  const w = readWishes(fold(text));
  const dims = [w.length, w.width, w.height, w.scale].some(v => v !== undefined);
  if (w.length && LENGTH.includes(kind)) {
    p.length = Math.max(4, Math.min(160, w.length));
    understood.push(`Length about ${p.length} studs`);
    if (w.width || w.height || w.scale)
      limits.push('Only the length of this kind of model can be set. Its width and height follow from it.');
  } else if ((dims || asked) && !SCALABLE.includes(kind)) limits.push(FIXED_SIZE);
  else if (dims) limits.push('This kind of model can be made smaller or larger, but not to exact dimensions.');
  const has = (rx: RegExp, f: string) => {
    if (rx.test(t)) p.features.push(f);
  };
  has(/spoiler|\bwing\b|skrzydl/, 'spoiler');
  has(/stripe|\bpas(y|ki|ek|em|kiem|ami|kami)\b/, 'stripe');
  has(/chimney|komin/, 'chimney');
  has(/garden|ogrod|tree|drzew/, 'garden');
  if (real?.id !== 'syrena') has(/siren|police|policj|policyj|kogut|syren|ambul/, 'beacon');
  has(/off-?road|terenow/, 'offroad');
  has(/fast|szybk|speed/, 'fast');
  has(/strong|torque|siln[ay]|mocn/, 'torque');
  // working tracks exist among the Technic designs only
  const tracks = !technic && w.tracks && TRACKED.includes(kind);
  if (technic || tracks || TECHNIC_ONLY.includes(kind) || (!best && isNovel(t))) {
    technicPlan(p, w, t, wanted, o);
    if (near && !p.refused)
      p.limits.unshift(`There is no tested design for exactly this yet. The nearest one is built: ${p.title.toLowerCase()}.`);
    if (tracks) limits.push('It is made of LEGO Technic, because working tracks are built from Technic parts.');
    understood.unshift(`Subject: ${p.title.toLowerCase()}`);
    return p;
  }
  if (p.features.includes('offroad') || p.style === 'suv' || p.style === 'pickup') p.wheels = 'offroad';
  if (VEHICLES.includes(kind))
    runningGear(p, real && !w.drive && (p.style === 'suv' || p.style === 'pickup') ? { ...w, drive: real.drive[0] } : w);
  if (real) follow(p, real);
  if (/\bfly|lata(c|jacy)|flying/.test(t) && ['plane', 'robot', 'mech', 'armour'].includes(kind))
    limits.push(
      'It cannot fly. A brick model with this much weight and this motor power does not produce enough lift, so the simulator will not pretend otherwise.',
    );
  if (kind === 'mech' || kind === 'robot')
    limits.push('It moves on motor-driven wheels in its feet. Balanced walking on two legs is not simulated.');
  if (kind === 'crane') limits.push('The boom raises and lowers loads directly. A rope winch is not built in.');
  if (kind === 'tank') limits.push('It runs on driven wheels. Ask for it as LEGO Technic to get working chain tracks.');
  understood.unshift(`Subject: ${real ? title[0].toLowerCase() + title.slice(1) : title.toLowerCase()}`);
  return p;
}

/**
 * Chooses the running gear a vehicle gets, says which of the wishes it fulfils, and which it cannot and what it does instead.
 * Everything named here is built and tested: see technic.ts for the wishbone chassis and generators.ts for the simple ones.
 */
function runningGear(p: BuildPlan, w: Wishes) {
  const say = (s: string) => void p.understood.push(s),
    no = (s: string) => void p.limits.push(s);
  const sprung = w.suspension && w.suspension !== 'none';
  if (p.kind === 'car' || p.kind === 'truck') {
    const rough = p.style === 'suv' || p.style === 'pickup' || (p.kind === 'truck' && p.features.includes('offroad'));
    // what trucks have at the back: a stiff axle, unless each wheel is to move on its own
    const solid = p.kind === 'truck' && (!w.suspension || w.suspension === 'solid' || w.suspension === 'sprung');
    const trail = w.suspension !== 'none' && (sprung || w.drive === 'all' || w.drive === 'front' || w.differential || rough);
    if (trail) {
      p.features.push('independent');
      if (solid) p.features.push('solid');
      p.wheels = 'offroad';
      if (w.drive === 'rear') p.features.push('rwd');
      else if (w.drive === 'front') p.features.push('fwd');
      if (w.spring) p.features.push(w.spring);
      say(
        w.drive === 'rear'
          ? 'Drive: rear wheels, through a differential'
          : w.drive === 'front'
            ? 'Drive: front wheels, through a differential'
            : 'Drive: all four wheels, with a differential on each axle',
      );
      say(
        solid
          ? 'Suspension: double wishbones with shock absorbers in front, a solid axle that swings around its middle at the back'
          : 'Suspension: every wheel on its own double wishbones with two shock absorbers',
      );
      if (w.spring) say(w.spring === 'soft' ? 'Soft shock absorbers' : 'Hard shock absorbers');
      if (w.motor) say('Motor: one large motor, geared down 4.2:1 to the wheels');
      if (w.suspension === 'strut')
        no('MacPherson struts are not among the tested assemblies. This model gets double wishbones, so each wheel moves on its own.');
      if (w.suspension === 'multilink')
        no('Multi-link suspension is not among the tested assemblies. This model gets double wishbones, so each wheel moves on its own.');
      if (w.suspension === 'solid')
        no(
          solid
            ? 'Only the rear axle is solid. The front wheels steer, and for that the tested assembly has double wishbones.'
            : 'Solid axles are tested on trucks only. This car gets double wishbones, so each wheel moves on its own.',
        );
    } else {
      if (w.drive === 'rear') say('Drive: rear wheels, one motor each');
      if (w.motor) say('Motors: one for each rear wheel');
      if (w.suspension === 'none') say('No suspension: the wheels are mounted straight to the frame');
      if (w.drive === 'all' || w.drive === 'front') no('Without suspension only the rear wheels are driven, each by its own motor.');
    }
    if (w.motors && w.motors > (trail ? 1 : 2))
      no(
        trail
          ? `You asked for ${w.motors} motors. The tested chassis uses one motor for driving and a servo for steering.`
          : `You asked for ${w.motors} motors. The tested chassis uses two motors for driving and a servo for steering.`,
      );
  } else {
    if (sprung) no('This kind of model is built without suspension. A car or a truck can have one.');
    if (w.drive === 'rear' || w.drive === 'front') no('This kind of model is driven on both sides, so that it can turn on the spot.');
  }
  if ((p.kind === 'car' || p.kind === 'truck') && w.steer) {
    say('Steering: front wheels, turned by a servo motor');
    if (w.steer !== 'front') no('Only the front wheels steer. Steered rear wheels are not among the tested assemblies.');
  }
  if (w.gearbox) no('Vehicles have one fixed gear. A gearbox to shift is available as a separate model: ask for a two-speed gearbox.');
  if (w.pistons) no('An engine with moving pistons is not built in. An electric motor drives the model.');
  if (w.opening) no('Doors and bonnets of generated models do not open. You can add hinges in the editor.');
  if (w.lights) no('Lights are clear and coloured parts. They do not shine.');
  if (w.winch) no('A winch is not built in.');
  if (w.trailer) no('A trailer is not built in.');
  if (w.pneumatic || w.hydraulic) no('Pneumatic cylinders are not built in, and air pressure is not simulated.');
}

/** gives a car the proportions of a real one and says what follows the original and what does not */
function follow(p: BuildPlan, v: Vehicle) {
  const high = p.features.includes('independent');
  const c = compare(v, high);
  const n = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1));
  p.real = { id: v.id, name: v.name, scale: Math.round(c.scale * 10) / 10 };
  p.body = bodyFor(v, high);
  p.understood.push(
    `Proportions of the ${v.name}: wheelbase ${v.wheelbase} mm, length ${mid(v.length)} mm, height ${mid(v.height)} mm, at a scale of 1:${n(p.real.scale)}`,
  );
  const wide = `The tested chassis decides the width: ${n(c.model.width)} cm instead of ${n(c.real.width)} cm at this scale.`;
  p.limits.push(wide);
  if (c.model.height > c.real.height * 1.06)
    p.limits.push(
      `The model is higher than the original at this scale, ${n(c.model.height)} cm instead of ${n(c.real.height)} cm, because of the wheels and the mechanics.`,
    );
  if (!high && !v.drive.includes('rear'))
    p.limits.push(
      v.drive[0] === 'all'
        ? 'The real one drives all four wheels. This model drives the rear wheels; ask for four-wheel drive to get a higher chassis that drives all of them.'
        : 'The real one drives the front wheels. This model drives the rear wheels; ask for front-wheel drive to get a higher chassis that drives them.',
    );
}
const REAL_LINE = /^Proportions of the /,
  REAL_LIMIT = /^(The tested chassis decides the width|The model is higher than the original|The real one drives)/;

const GEAR_WISHES: (keyof Wishes)[] = ['drive', 'suspension', 'spring', 'differential'];
const GEAR_FEATURES = ['independent', 'solid', 'rwd', 'fwd', 'soft', 'hard'];
const GEAR_LINE = /^(Drive:|Suspension:|Soft shock|Hard shock|Motors?:|No suspension|Steering:)/;
/** Applies a follow-up request such as "make it blue" or "two more floors" to an existing plan. */
export function modifyPlan(old: BuildPlan, text: string, o: Setting = {}): { plan: BuildPlan; changes: string[] } {
  const n = planOffline(text, old.seed, old.technic, o);
  const t = fold(text);
  if (old.technic) return modifyTechnic(old, n, text, t);
  const p: BuildPlan = structuredClone(old);
  const changes: string[] = [];
  const cols = n.understood.find(u => u.startsWith('Colours'));
  if (cols) {
    p.colors.main = n.colors.main;
    if (cols.includes(',')) p.colors.second = n.colors.second;
    if (p.colors.second === p.colors.main) p.colors.second = p.colors.main === 0 ? 72 : 0;
    changes.push(cols);
  }
  const resize = /bigger|larger|wieksz|longer|dluz|smaller|mniejsz|shorter|krot/.test(t) || n.size !== 1;
  if (resize && !SCALABLE.includes(old.kind)) {
    if (!p.limits.includes(FIXED_SIZE)) p.limits.push(FIXED_SIZE);
  } else if (/bigger|larger|wieksz|longer|dluz/.test(t)) {
    p.size = Math.min(1.8, p.size * 1.2);
    changes.push('Larger');
  } else if (/smaller|mniejsz|shorter|krot/.test(t)) {
    p.size = Math.max(0.6, p.size / 1.2);
    changes.push('Smaller');
  } else if (n.size !== 1) {
    p.size = n.size;
    changes.push('New size');
  }
  const more = /(\d+|one|two|three|jedno|dwa|trzy)? ?more floors?|kolejne piet|higher|taller|wyzsz/.exec(t);
  if (n.floors) {
    p.floors = n.floors;
    changes.push(`${n.floors} floors`);
  } else if (more) {
    p.floors = (p.floors ?? 2) + (NUM[more[1]] ?? (+more[1] || 1));
    changes.push(`${p.floors} floors`);
  }
  if (n.length && LENGTH.includes(old.kind)) {
    p.length = n.length;
    changes.push(`${n.length} studs long`);
  }
  const w = readWishes(t);
  if ((old.kind === 'car' || old.kind === 'truck') && GEAR_WISHES.some(k => w[k] !== undefined)) {
    // the running gear as it is, with the new wishes on top
    const had = (f: string) => old.features.includes(f);
    const now: Wishes = had('independent')
      ? {
          suspension: had('solid') ? 'solid' : 'independent',
          drive: had('rwd') ? 'rear' : had('fwd') ? 'front' : 'all',
          ...(had('soft') ? { spring: 'soft' } : had('hard') ? { spring: 'hard' } : {}),
        }
      : {};
    const q: BuildPlan = { ...p, features: p.features.filter(f => !GEAR_FEATURES.includes(f)), understood: [], limits: [] };
    // softer springs or another drive leave the kind of suspension as it is
    if (w.suspension === 'sprung' && now.suspension) delete w.suspension;
    runningGear(q, { ...now, ...w });
    p.features = q.features;
    if (q.features.includes('independent')) p.wheels = 'offroad';
    p.understood = p.understood.filter(u => !GEAR_LINE.test(u));
    p.limits = [...new Set([...p.limits, ...q.limits])];
    const v = p.real && vehicle(p.real.id);
    if (v) {
      p.understood = p.understood.filter(u => !REAL_LINE.test(u));
      p.limits = p.limits.filter(u => !REAL_LIMIT.test(u));
      follow(p, v);
    }
    if ([...q.features].sort().join() !== [...old.features].sort().join()) changes.push(...q.understood);
    else p.understood.push(...q.understood);
  }
  for (const f of n.features.filter(f => !GEAR_FEATURES.includes(f)))
    if (/(no|without|remove|bez|usun) /.test(t)) {
      if (p.features.includes(f)) {
        p.features = p.features.filter(x => x !== f);
        changes.push('Without ' + f);
      }
    } else if (!p.features.includes(f)) {
      p.features.push(f);
      changes.push('With ' + f);
    }
  if (n.wheels && n.wheels !== p.wheels && !p.features.includes('independent')) {
    p.wheels = n.wheels;
    changes.push('Off-road wheels');
  }
  if (/another|different|variation|inny|inna|wariant/.test(t)) {
    p.seed = old.seed + 1;
    changes.push('New variation');
  }
  const known = n.kind !== 'sculpture' && n.kind !== old.kind;
  if (known) {
    const q = { ...n, colors: cols ? n.colors : n.colors, seed: old.seed };
    return { plan: q, changes: [`New subject: ${n.title.toLowerCase()}`] };
  }
  if (
    n.kind === old.kind &&
    n.style !== old.style &&
    n.style !== 'standard' &&
    n.style !== 'sedan' &&
    n.style !== 'box' &&
    n.style !== 'gable' &&
    n.style !== 'cargo'
  ) {
    p.style = n.style;
    p.title = n.title;
    p.real = n.real;
    p.body = n.body;
    p.understood = p.understood.filter(u => !REAL_LINE.test(u));
    p.limits = p.limits.filter(u => !REAL_LIMIT.test(u));
    if (n.real) {
      p.understood.push(...n.understood.filter(u => REAL_LINE.test(u)));
      p.limits.push(...n.limits.filter(u => REAL_LIMIT.test(u)));
    }
    changes.push('Style: ' + n.title.toLowerCase());
  }
  p.understood = [...p.understood.filter(u => !(cols && u.startsWith('Colours'))), ...changes];
  return { plan: p, changes };
}

/** first words of a sentence that changes something, and words that point at the machine on the table */
const CHANGES =
    /^ ?(prosze |a |i |teraz |jeszcze |ok |okej |dobra |to |please |now |and |also )*(dodaj|doloz|dorzuc|zmien|zamien|wymien|usun|zdejmij|zabierz|przerob|popraw|ulepsz|wzmocnij|powieksz|pomniejsz|zwieksz|zmniejsz|podnies|obniz|wydluz|skroc|pomaluj|przemaluj|niech|daj|zamiast|przyspiesz|add|change|replace|remove|swap|make it|give it|turn it|paint|repaint|instead|improve|let it)\b/,
  POINTS =
    /\b(mu|jej|jemu|jego|w nim|w niej|do niego|do niej)\b|(zeby|aby|by) (on |ona |ono )?(mial\w*|byl\w*|jezdzil\w*|skrecal\w*)|\b(ma|powinien|powinna) (miec|byc)\b|\bit (should|needs|must)\b/,
  ANEW = /\b(od nowa|from scratch|now(y|a|ego) (model|projekt|konstrukcj\w*)|new (model|project|design)|osobn\w*|oddzieln\w*|separate)\b/;
/** Whether a sentence goes on with the machine of this plan, or asks for another one. */
export function continues(old: BuildPlan, text: string): boolean {
  const t = fold(text);
  if (ANEW.test(t) || isNovel(t)) return false;
  if (CHANGES.test(t) || POINTS.test(t)) return true;
  const n = planOffline(text, old.seed);
  const w = readWishes(t);
  if (n.kind === 'sculpture') return Object.keys(w).length > 0 || n.understood.some(u => u.startsWith('Colours'));
  // a gearbox is part of a vehicle that has room for one, unless it is asked for on its own
  return n.kind === 'gearbox' && !!old.technic && designOf(old).base === 'wheels';
}
/** changes to a design of Technic assemblies */
function modifyTechnic(old: BuildPlan, n: BuildPlan, text: string, t: string): { plan: BuildPlan; changes: string[] } {
  const raw = planOffline(text, old.seed);
  const cols = n.understood.find(u => u.startsWith('Colours'));
  const w = readWishes(t);
  const { plan, changes } = technicChange(old, n, raw, w, t);
  if (cols) {
    plan.colors.main = n.colors.main;
    if (cols.includes(',')) plan.colors.second = n.colors.second;
    if (plan.colors.second === plan.colors.main) plan.colors.second = plan.colors.main === 0 ? 72 : 0;
    plan.understood = [...plan.understood.filter(u => !u.startsWith('Colours')), cols];
    changes.push(cols);
  }
  if (/another|different|variation|inny|inna|wariant/.test(t) && !changes.length) {
    plan.seed = old.seed + 1;
    changes.push('New variation');
  }
  // another machine is named, and nothing about this one
  if (!continues(old, text) && raw.kind !== 'sculpture' && !n.refused) {
    const same =
      n.design && old.design && n.design.base === old.design.base && n.design.rig === old.design.rig && n.design.body === old.design.body;
    if (!same) return { plan: { ...n, seed: old.seed }, changes: [`New subject: ${n.title.toLowerCase()}`] };
  }
  return { plan, changes };
}

export const PLAN_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['kind', 'title', 'style', 'colors', 'size', 'features', 'understood', 'limits'],
  properties: {
    kind: {
      type: 'string',
      enum: [...KINDS],
      description: 'Use a specific kind when it fits: those have working, tested mechanics. Use sculpture with shapes for anything else.',
    },
    technic: {
      type: 'boolean',
      description:
        'true when the request asks for LEGO Technic. Available for car, truck, tank, excavator, crane, robot, gearbox, bridge, skyscraper (a lattice tower); the kinds bulldozer, tractor, motorcycle, arm (robot arm), engine (piston engine), machine (pump jack), loader, forklift, miner (cutter head) and factory (production line) exist only as Technic. Describe the assemblies in design.',
    },
    title: { type: 'string' },
    style: {
      type: 'string',
      description:
        'car: super, hyper, race, formula, sedan, suv, pickup, police, classic. truck: box, dump, bus, van, flatbed. house: gable, modern, garage. ship: cargo, sail, war. Otherwise standard.',
    },
    colors: {
      type: 'object',
      additionalProperties: false,
      required: ['main', 'second', 'accent'],
      properties: { main: { type: 'integer', description: 'LDraw colour code' }, second: { type: 'integer' }, accent: { type: 'integer' } },
    },
    size: { type: 'number', description: '1 is normal, allowed 0.6 to 1.8' },
    floors: { type: 'integer' },
    length: { type: 'integer', description: 'studs' },
    vehicle: {
      type: 'string',
      enum: REAL.map(v => v.id),
      description:
        'Only for a car, when the request names one of these real vehicles: ' +
        REAL.map(v => `${v.id} = ${v.name}`).join(', ') +
        '. Its published dimensions are then used for the body. Never state dimensions of a real vehicle yourself.',
    },
    wheels: { type: 'string', enum: ['small', 'street', 'offroad'] },
    design: {
      type: 'object',
      additionalProperties: false,
      required: ['base'],
      description:
        'Only with technic: the assemblies the machine is put together from. Every combination that makes sense is allowed, so unusual machines are welcome. What does not go together is corrected and reported.',
      properties: {
        base: {
          type: 'string',
          enum: [...BASES],
          description:
            'What it stands on. bench is for single mechanisms, line for a production line, bridge and motorcycle for themselves.',
        },
        rig: {
          type: 'string',
          enum: [...RIGS],
          description:
            'What works on it. digger, gripper, crane, cutter (rotating cutter head), gun stand on a motorised turntable on wheels, tracks, a stand or a tower; blade needs tracks; bucket (wheel loader) and forks need wheels; lookout is the platform of a tower.',
        },
        body: { type: 'string', enum: [...BODIES], description: 'Bodywork of a vehicle on wheels without a rig.' },
        bench: { type: 'string', enum: [...BENCHES] },
        drive: { type: 'string', enum: ['all', 'rear', 'front'] },
        rear: {
          type: 'string',
          enum: ['pendulum', 'wishbone'],
          description: 'pendulum: stiff swinging rear axle, for trucks and tractors.',
        },
        spring: { type: 'string', enum: ['soft', 'hard'] },
        rearSpring: { type: 'string', enum: ['soft', 'hard'] },
        speeds: { type: 'integer', enum: [3, 4, 5], description: 'A gearbox between the axles of a car, SUV, pickup or truck.' },
        auto: { type: 'boolean', description: 'The program changes the gears of that gearbox by itself.' },
        crab: { type: 'boolean', description: 'The rear wheels steer too.' },
        tandem: { type: 'boolean', description: 'A second driven rear axle, for trucks and under turntables.' },
        storeys: { type: 'integer', description: 'Height of a tower, 2 to 8.' },
        bays: { type: 'integer', description: 'Length of a bridge, 3 to 16 bays of 12 studs.' },
        stations: { type: 'integer', description: 'Stations of a production line, 1 to 8.' },
      },
    },
    features: {
      type: 'array',
      items: {
        type: 'string',
        enum: [
          'spoiler',
          'stripe',
          'chimney',
          'garden',
          'beacon',
          'offroad',
          'fast',
          'torque',
          'independent',
          'solid',
          'rwd',
          'fwd',
          'soft',
        ],
      },
      description:
        'independent: car or truck on double wishbones with shock absorbers, differentials and four-wheel drive; with rwd or fwd only that axle is driven; soft gives softer shock absorbers; solid, for trucks and only together with independent, gives a stiff rear axle that swings around its middle. Without independent a car has no suspension and one motor for each rear wheel.',
    },
    shapes: {
      type: 'array',
      description:
        'Only for sculpture: solids added in order; cut removes material. Keep everything connected and the base wide enough to stand. Up to 80 studs in each direction.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['op', 'at', 'size', 'color'],
        properties: {
          op: { type: 'string', enum: ['box', 'ellipsoid', 'cylinder', 'cone', 'wedge'] },
          cut: { type: 'boolean' },
          at: { type: 'array', items: { type: 'number' }, description: 'x, y, z in studs: centre in x and z, bottom in y (up)' },
          size: { type: 'array', items: { type: 'number' }, description: 'full size x, y, z in studs' },
          axis: { type: 'string', enum: ['x', 'y', 'z'] },
          color: { type: 'integer', description: 'LDraw colour code' },
        },
      },
    },
    understood: { type: 'array', items: { type: 'string' }, description: 'Short facts taken from the request' },
    limits: { type: 'array', items: { type: 'string' }, description: 'Honest limits: what cannot work physically or is simplified' },
  },
} as const;
/** a design from outside: only values that exist are taken over */
function readDesign(j: any): Design {
  const one = <T extends string>(v: any, l: readonly T[]) => (l.includes(v) ? (v as T) : undefined);
  const num = (v: any, [a, b]: readonly [number, number]) => (Number.isFinite(+v) ? Math.max(a, Math.min(b, Math.round(+v))) : undefined);
  const d: Design = { base: one(j.base, BASES) ?? 'wheels' };
  const set = <K extends keyof Design>(k: K, v: Design[K] | undefined) => {
    if (v !== undefined) d[k] = v;
  };
  set('rig', one(j.rig, RIGS));
  set('body', one(j.body, BODIES));
  set('bench', one(j.bench, BENCHES));
  set('drive', one(j.drive, ['all', 'rear', 'front']));
  set('rear', one(j.rear, ['pendulum', 'wishbone']));
  set('spring', one(j.spring, ['soft', 'hard']));
  set('rearSpring', one(j.rearSpring, ['soft', 'hard']));
  if ([3, 4, 5].includes(j.speeds)) d.speeds = j.speeds;
  for (const k of ['auto', 'crab', 'tandem'] as const) if (j[k] === true) d[k] = true;
  set('storeys', num(j.storeys, LIMITS.storeys));
  set('bays', num(j.bays, LIMITS.bays));
  set('stations', num(j.stations, LIMITS.stations));
  return d;
}
/** Checks a plan from outside; throws with a readable reason when it cannot be used. */
export function checkPlan(j: any, colourOk: (c: number) => boolean, seed = 1, technic = false, o: Setting = {}): BuildPlan {
  if (!j || typeof j !== 'object' || !KINDS.includes(j.kind)) throw new Error('The plan names no known kind of model.');
  const clamp = (v: any, a: number, b: number, d: number) => (Number.isFinite(+v) ? Math.max(a, Math.min(b, +v)) : d);
  const col = (v: any, d: number) => (Number.isInteger(v) && colourOk(v) ? v : d);
  const strs = (a: any, n = 8) =>
    Array.isArray(a)
      ? a
          .filter(s => typeof s === 'string')
          .map(s => s.slice(0, 240))
          .slice(0, n)
      : [];
  const v3 = (a: any): [number, number, number] | null =>
    Array.isArray(a) && a.length === 3 && a.every(v => Number.isFinite(+v))
      ? (a.map(v => clamp(v, -80, 80, 0)) as [number, number, number])
      : null;
  const base = RULES.find(r => r.kind === j.kind);
  const c = base?.colors ?? [1, 14, 4];
  const p: BuildPlan = {
    kind: j.kind,
    title: String(j.title || base?.title || 'Model').slice(0, 80),
    style: String(j.style || 'standard').slice(0, 20),
    colors: { main: col(j.colors?.main, c[0]), second: col(j.colors?.second, c[1]), accent: col(j.colors?.accent, c[2]) },
    size: clamp(j.size, 0.6, 1.8, 1),
    seed,
    features: strs(j.features),
    understood: strs(j.understood),
    limits: strs(j.limits),
    source: 'claude',
  };
  if (technic || j.technic === true || TECHNIC_ONLY.includes(p.kind)) {
    const own = p.understood;
    p.understood = [];
    const has = (f: string) => strs(j.features).includes(f);
    const w: Wishes = {
      ...(has('rwd') ? { drive: 'rear' } : has('fwd') ? { drive: 'front' } : {}),
      ...(has('soft') ? { spring: 'soft' } : {}),
    };
    technicPlan(p, w, '', { kind: p.kind, style: p.style }, o);
    if (j.design && typeof j.design === 'object') {
      const d = readDesign(j.design);
      technicFrom(p, d);
      // what the planner named comes from the request; the rest is left to the engineers
      p.fixed = Object.keys(d);
    }
    p.understood = [...new Set([...own, ...p.understood])];
    return p;
  }
  // the solid axle belongs to the sprung truck chassis; anywhere else the word would promise something that is not built
  if (p.kind !== 'truck' || !p.features.includes('independent')) p.features = p.features.filter(f => f !== 'solid');
  if (j.floors !== undefined) p.floors = Math.round(clamp(j.floors, 1, 30, 2));
  if (j.length !== undefined) p.length = Math.round(clamp(j.length, 4, 120, 24));
  if (['small', 'street', 'offroad'].includes(j.wheels)) p.wheels = j.wheels;
  const v = j.kind === 'car' && typeof j.vehicle === 'string' ? vehicle(j.vehicle) : undefined;
  if (v) {
    p.style = v.style;
    if ((v.style === 'suv' || v.style === 'pickup') && !p.features.includes('independent')) p.features.push('independent');
    if (p.features.includes('independent')) p.wheels = 'offroad';
    follow(p, v);
  }
  if (j.kind === 'sculpture') {
    p.shapes = (Array.isArray(j.shapes) ? j.shapes : []).slice(0, 400).flatMap((s: any) => {
      const at = v3(s?.at),
        size = v3(s?.size);
      if (!at || !size || !['box', 'ellipsoid', 'cylinder', 'cone', 'wedge'].includes(s.op) || size.some(v => v <= 0)) return [];
      return [
        {
          op: s.op,
          cut: !!s.cut,
          at,
          size,
          axis: ['x', 'y', 'z'].includes(s.axis) ? s.axis : 'y',
          color: col(s.color, p.colors.main),
        } as Shape,
      ];
    });
    if (!p.shapes!.length) throw new Error('The plan contains no usable shapes.');
  }
  return p;
}
