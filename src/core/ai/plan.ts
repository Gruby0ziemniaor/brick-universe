/**
 * What to build. A plan is made from the user's words, either by the offline planner below or by
 * Claude, and both must pass the same validation before anything is generated.
 */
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
  understood: string[];
  limits: string[];
  source: 'offline' | 'claude';
}

const COLOURS: [RegExp, number, string][] = [
  [/\b(dark ?blue|navy|granat\w*)/, 272, 'dark blue'],
  [/\b(dark ?red|maroon|burgundy|bordow\w*)/, 320, 'dark red'],
  [/\b(dark ?green|british racing green|ciemnozielon\w*)/, 288, 'dark green'],
  [/\b(sand|tan|beige|beżow\w*|bezow\w*|piaskow\w*)\b/, 19, 'tan'],
  [/\b(light ?blue|azure|błękitn\w*|blekitn\w*|jasnoniebiesk\w*)/, 322, 'medium azure'],
  [/\b(red|czerwon\w*)/, 4, 'red'],
  [/\b(blue|niebiesk\w*)/, 1, 'blue'],
  [/\b(yellow|żółt\w*|zolt\w*)/, 14, 'yellow'],
  [/\b(lime|limonk\w*)/, 27, 'lime'],
  [/\b(green|zielon\w*)/, 2, 'green'],
  [/\b(black|czarn\w*)/, 0, 'black'],
  [/\b(white|biał\w*|bial\w*)/, 15, 'white'],
  [/\b(orange|pomarańcz\w*|pomarancz\w*)/, 25, 'orange'],
  [/\b(purple|violet|fiolet\w*)/, 85, 'dark purple'],
  [/\b(pink|różow\w*|rozow\w*)/, 29, 'bright pink'],
  [/\b(gold|golden|złot\w*|zlot\w*)/, 297, 'pearl gold'],
  [/\b(silver|srebrn\w*)/, 179, 'flat silver'],
  [/\b(dark ?gr[ae]y|ciemnoszar\w*)/, 72, 'dark bluish gray'],
  [/\b(gr[ae]y|szar\w*)/, 71, 'light bluish gray'],
  [/\b(brown|brązow\w*|brazow\w*)/, 70, 'reddish brown'],
];
type Rule = { kind: Kind; rx: RegExp; style?: string; title: string; colors: [number, number, number] };
const RULES: Rule[] = [
  {
    kind: 'armour',
    rx: /iron ?man|armou?r|pancerz|zbroj\w*|suit of|statue|figurk\w*|posąg|posag/,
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
    rx: /gear ?box|transmission|przekładni\w*|przekladni\w*|skrzyni\w* bieg|reducer|gear train/,
    title: 'Gearbox',
    colors: [71, 4, 14],
  },
  { kind: 'excavator', rx: /excavator|digger|backhoe|koparka|koparkę|koparke|koparki/, title: 'Excavator', colors: [14, 0, 72] },
  { kind: 'crane', rx: /\bcrane|dźwig\w*|dzwig\w*|żuraw|zuraw/, title: 'Mobile crane', colors: [14, 0, 4] },
  { kind: 'tank', rx: /\btank\b|\btanks\b|czołg\w*|czolg\w*|panzer|armou?red vehicle/, title: 'Battle tank', colors: [288, 72, 0] },
  { kind: 'robot', rx: /robot\w*|android|droid/, title: 'Robot', colors: [71, 1, 25] },
  { kind: 'windmill', rx: /wind ?mill|wind ?turbine|wiatrak\w*|młyn|mlyn|\bfan\b|wentylator/, title: 'Windmill', colors: [15, 320, 70] },
  { kind: 'castle', rx: /castle|fort(ress)?\b|zamek|zamk\w*|twierdz\w*/, title: 'Castle', colors: [71, 72, 4] },
  {
    kind: 'skyscraper',
    rx: /sky ?scraper|office tower|high-?rise|\btower\b|wieżowiec|wiezowiec|wież\w*|wiez\w*|drapacz/,
    title: 'Tower',
    colors: [71, 1, 15],
  },
  { kind: 'bridge', rx: /bridge|mostu?\b|wiadukt|viaduct/, title: 'Bridge', colors: [71, 72, 4] },
  { kind: 'plane', rx: /plane|aircraft|jet\b|fighter|samolot\w*|airliner/, title: 'Propeller plane', colors: [15, 4, 72] },
  { kind: 'ship', rx: /\bship|\bboat|yacht|statek|statk\w*|łód\w*|lodz|okręt|okret|żaglow\w*/, title: 'Ship', colors: [4, 15, 72] },
  {
    kind: 'truck',
    rx: /truck|lorry|dump|ciężarów\w*|ciezarow\w*|wywrotk\w*|\bvan\b|\bbus\b|autobus|ambulans|ambulance/,
    title: 'Truck',
    colors: [1, 71, 25],
  },
  {
    kind: 'house',
    rx: /house|home|cottage|villa|building|dom\b|domek|domu|budyn\w*|shop|garage|garaż|barn|school|szkoł\w*/,
    title: 'House',
    colors: [19, 320, 15],
  },
  {
    kind: 'car',
    rx: /\bcars?\b|super ?car|hyper ?car|bugatti|ferrari|lamborghini|porsche|mclaren|race|racing|coupe|sedan|\bsuv\b|jeep|off-?road\w*|pick-?up|taxi|police|auto\b|samochód|samochod\w*|wyścig\w*|wyscig\w*|vehicle|pojazd|roadster|hot ?rod|muscle|rally/,
    title: 'Car',
    colors: [4, 0, 71],
  },
];
const CAR_STYLES: [RegExp, string, string, [number, number, number]?][] = [
  [/bugatti|chiron|veyron/, 'hyper', 'Two-tone hypercar', [1, 272, 71]],
  [/lamborghini|wedge/, 'super', 'Wedge supercar', [25, 0, 72]],
  [/ferrari/, 'super', 'Red supercar', [4, 0, 71]],
  [/super ?car|hyper ?car|mclaren|porsche|roadster/, 'super', 'Supercar'],
  [/race|racing|wyścig|wyscig|formula|rally/, 'race', 'Race car', [1, 15, 25]],
  [/\bsuv\b|jeep|off-?road|teren\w*|rover|4x4/, 'suv', 'Off-road SUV', [288, 0, 19]],
  [/pick-?up/, 'pickup', 'Pickup', [320, 0, 71]],
  [/taxi/, 'sedan', 'Taxi', [14, 0, 15]],
  [/police|policj\w*/, 'police', 'Police car', [15, 0, 1]],
  [/muscle|classic|vintage|klasyczn\w*|hot ?rod/, 'classic', 'Classic car', [320, 15, 0]],
  [/sedan|family|limousine/, 'sedan', 'Sedan', [1, 0, 71]],
];
const TRUCKS: [RegExp, string, string][] = [
  [/dump|wywrotk|tipper/, 'dump', 'Dump truck'],
  [/\bbus\b|autobus/, 'bus', 'Bus'],
  [/\bvan\b|ambul/, 'van', 'Van'],
  [/flat ?bed|platform/, 'flatbed', 'Flatbed truck'],
];
const NUM: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  ten: 10,
  jedno: 1,
  dwu: 2,
  trzy: 3,
  trzech: 3,
  cztero: 4,
  pięcio: 5,
};

/** Reads a request in English or Polish without any network access. */
export function planOffline(text: string, seed = 1): BuildPlan {
  const t =
    ' ' +
    text
      .toLowerCase()
      .normalize('NFC')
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
  }
  if (kind === 'truck') {
    const s = TRUCKS.find(s => s[0].test(t));
    style = s?.[1] ?? 'box';
    title = s?.[2] ?? 'Box truck';
  }
  if (kind === 'house') {
    style = /modern|nowoczesn/.test(t) ? 'modern' : /garage|garaż/.test(t) ? 'garage' : 'gable';
    title = style === 'modern' ? 'Modern house' : style === 'garage' ? 'Garage' : 'House';
    if (style === 'modern') colors = [15, 72, 70];
  }
  if (kind === 'robot' && /arm\b|ramię|ramie/.test(t)) style = 'arm';
  if (kind === 'ship') style = /sail|żagl|zagl|pirate|pirack/.test(t) ? 'sail' : /war|okręt|okret|battle/.test(t) ? 'war' : 'cargo';
  if (/bugatti|ferrari|lamborghini|porsche|mclaren|iron ?man|jeep/.test(t))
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
  else if (/\b(big|large|duż\w*|duz\w*)\b/.test(t)) size = 1.2;
  else if (/\b(small|tiny|mini|mał\w*|mal[yaąe]|malutk\w*)\b/.test(t)) size = 0.75;
  if (size !== 1) understood.push(size > 1 ? 'Larger than usual' : 'Smaller than usual');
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
    /(\d+|one|two|three|four|five|six|seven|eight|ten|jedno|dwu|trzy|cztero|pięcio)[ -]?(floors?|stor(?:e?y|ies|eys)|piętr\w*|pietr\w*|piętrow\w*)/.exec(
      t,
    );
  if (fl) p.floors = Math.max(1, Math.min(30, NUM[fl[1]] ?? +fl[1]));
  const ln = /(\d+(?:[.,]\d+)?) ?(studs?|cm)( long| wide| długo\w*)?/.exec(t);
  if (ln) {
    const v = parseFloat(ln[1].replace(',', '.'));
    p.length = Math.round(ln[2] === 'cm' ? v / 0.8 : v);
    understood.push(`Length about ${p.length} studs`);
  }
  const has = (rx: RegExp, f: string) => {
    if (rx.test(t)) p.features.push(f);
  };
  has(/spoiler|wing\b|skrzydł/, 'spoiler');
  has(/stripe|pas(y|ki)\b/, 'stripe');
  has(/chimney|komin/, 'chimney');
  has(/garden|ogród|ogrod|tree|drzew/, 'garden');
  has(/siren|police|policj|ambul/, 'beacon');
  has(/off-?road|terenow/, 'offroad');
  has(/fast|szybk|speed/, 'fast');
  has(/strong|torque|siln[ay]|mocn/, 'torque');
  if (p.features.includes('offroad') || p.style === 'suv' || p.style === 'pickup') p.wheels = 'offroad';
  if (kind === 'car') chooseChassis(p, t);
  if (/\bfly|lata(ć|c|jący)|flying/.test(t) && ['plane', 'robot', 'mech', 'armour'].includes(kind))
    limits.push(
      'It cannot fly. A brick model with this much weight and this motor power does not produce enough lift, so the simulator will not pretend otherwise.',
    );
  if (kind === 'mech' || kind === 'robot')
    limits.push('It moves on motor-driven wheels in its feet. Balanced walking on two legs is not simulated.');
  if (kind === 'crane') limits.push('The boom raises and lowers loads directly. Rope winches are not simulated.');
  if (kind === 'tank') limits.push('It runs on driven wheels. Rubber or chain tracks are not simulated.');
  understood.unshift(`Subject: ${title.toLowerCase()}`);
  return p;
}

/** the running gear that suits the car, unless the words say otherwise */
function chooseChassis(p: BuildPlan, t: string) {
  const rigid = /solid axle|rigid axle|sztywn\w* (oś|os|osi)|bez zawieszenia|(no|without) suspension/.test(t);
  const asked =
    /suspension|zawieszeni\w*|wishbone|wahacz\w*|shock absorber|amortyzator\w*|differential|dyferencja\w*|mechanizm\w* różnicow\w*|4 ?x ?4|\b4wd\b|\bawd\b|four[- ]wheel|all[- ]wheel|cztery koła|czterech kół|napęd\w* na (4|cztery|wszystkie)/.test(
      t,
    );
  if (rigid || !(asked || p.style === 'suv' || p.style === 'pickup')) return;
  p.features.push('independent');
  p.wheels = 'offroad';
  if (/rear[- ]wheel drive|\brwd\b|napęd\w* na (tył|tyl|tylne)|tylnonapęd\w*/.test(t)) p.features.push('rwd');
  else if (/front[- ]wheel drive|\bfwd\b|napęd\w* na (przód|przod|przednie)|przednionapęd\w*/.test(t)) p.features.push('fwd');
}

/** Applies a follow-up request such as "make it blue" or "two more floors" to an existing plan. */
export function modifyPlan(old: BuildPlan, text: string): { plan: BuildPlan; changes: string[] } {
  const n = planOffline(text, old.seed);
  const t = text.toLowerCase();
  const p: BuildPlan = structuredClone(old);
  const changes: string[] = [];
  const cols = n.understood.find(u => u.startsWith('Colours'));
  if (cols) {
    p.colors.main = n.colors.main;
    if (cols.includes(',')) p.colors.second = n.colors.second;
    if (p.colors.second === p.colors.main) p.colors.second = p.colors.main === 0 ? 72 : 0;
    changes.push(cols);
  }
  if (/bigger|larger|większ|wieksz|longer|dłuż|dluz/.test(t)) {
    p.size = Math.min(1.8, p.size * 1.2);
    changes.push('Larger');
  } else if (/smaller|mniejsz|shorter|krót|krot/.test(t)) {
    p.size = Math.max(0.6, p.size / 1.2);
    changes.push('Smaller');
  } else if (n.size !== 1) {
    p.size = n.size;
    changes.push('New size');
  }
  const more = /(\d+|one|two|three|jedno|dwa|trzy)? ?more floors?|kolejne pięt|higher|taller|wyższ|wyzsz/.exec(t);
  if (n.floors) {
    p.floors = n.floors;
    changes.push(`${n.floors} floors`);
  } else if (more) {
    p.floors = (p.floors ?? 2) + (NUM[more[1]] ?? (+more[1] || 1));
    changes.push(`${p.floors} floors`);
  }
  if (n.length) {
    p.length = n.length;
    changes.push(`${n.length} studs long`);
  }
  for (const f of n.features)
    if (/(no|without|remove|bez|usuń|usun) /.test(t)) {
      if (p.features.includes(f)) {
        p.features = p.features.filter(x => x !== f);
        changes.push('Without ' + f);
      }
    } else if (!p.features.includes(f)) {
      p.features.push(f);
      changes.push('With ' + f);
    }
  if (n.wheels && n.wheels !== p.wheels) {
    p.wheels = n.wheels;
    changes.push('Off-road wheels');
  }
  if (/another|different|variation|inny|inną|wariant/.test(t)) {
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
    changes.push('Style: ' + n.title.toLowerCase());
  }
  p.understood = [...old.understood.filter(u => !(cols && u.startsWith('Colours'))), ...changes];
  return { plan: p, changes };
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
    title: { type: 'string' },
    style: {
      type: 'string',
      description:
        'car: super, hyper, race, sedan, suv, pickup, police, classic. truck: box, dump, bus, van, flatbed. house: gable, modern, garage. ship: cargo, sail, war. Otherwise standard.',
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
    wheels: { type: 'string', enum: ['small', 'street', 'offroad'] },
    features: {
      type: 'array',
      items: { type: 'string', enum: ['spoiler', 'stripe', 'chimney', 'garden', 'beacon', 'offroad', 'fast', 'torque'] },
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
/** Checks a plan from outside; throws with a readable reason when it cannot be used. */
export function checkPlan(j: any, colourOk: (c: number) => boolean, seed = 1): BuildPlan {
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
  if (j.floors !== undefined) p.floors = Math.round(clamp(j.floors, 1, 30, 2));
  if (j.length !== undefined) p.length = Math.round(clamp(j.length, 4, 120, 24));
  if (['small', 'street', 'offroad'].includes(j.wheels)) p.wheels = j.wheels;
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
