/**
 * Real vehicles with their published dimensions, for models built after their proportions. Every number was read from the
 * page named with it (December 2026). A range is given where the source gives one for the versions of a car.
 */
import { fold } from '../text.ts';

type Mm = number | [from: number, to: number];
export interface Vehicle {
  id: string;
  name: string;
  years: string;
  /** folded words by which a request means this vehicle */ rx: RegExp;
  wheelbase: number;
  length: Mm;
  width: Mm;
  height: Mm;
  /** the wheels that the real one drives, first the usual version */ drive: ('rear' | 'front' | 'all')[];
  /** body style of the car generator */ style: 'super' | 'hyper' | 'formula' | 'sedan' | 'classic' | 'suv' | 'pickup';
  tail?: 'fast' | 'notch' | 'box';
  source: string;
}
const wiki = (page: string) => 'https://en.wikipedia.org/wiki/' + page;
export const REAL: Vehicle[] = [
  {
    id: 'chiron',
    name: 'Bugatti Chiron',
    years: '2016–2024',
    rx: /\bchiron\w*/,
    wheelbase: 2711,
    length: 4544,
    width: 2038,
    height: 1212,
    drive: ['all'],
    style: 'hyper',
    source: wiki('Bugatti_Chiron'),
  },
  {
    id: 'veyron',
    name: 'Bugatti Veyron',
    years: '2005–2015',
    rx: /\bveyron\w*/,
    wheelbase: 2710,
    length: 4462,
    width: 1998,
    height: 1204,
    drive: ['all'],
    style: 'hyper',
    source: wiki('Bugatti_Veyron'),
  },
  {
    id: 'sian',
    name: 'Lamborghini Sián FKP 37',
    years: '2020–2022',
    rx: /\bsian\w*/,
    wheelbase: 2700,
    length: 4980,
    width: 2101,
    height: 1133,
    drive: ['all'],
    style: 'super',
    source: wiki('Lamborghini_Si%C3%A1n_FKP_37'),
  },
  {
    id: 'aventador',
    name: 'Lamborghini Aventador',
    years: '2011–2022',
    rx: /\baventador\w*/,
    wheelbase: 2700,
    length: 4780,
    width: 2030,
    height: 1136,
    drive: ['all'],
    style: 'super',
    source: wiki('Lamborghini_Aventador'),
  },
  {
    id: 'countach',
    name: 'Lamborghini Countach',
    years: '1974–1990',
    rx: /\bcountach\w*/,
    wheelbase: 2450,
    length: 4140,
    width: [1887, 2000],
    height: 1070,
    drive: ['rear'],
    style: 'super',
    source: wiki('Lamborghini_Countach'),
  },
  {
    id: 'gt3rs',
    name: 'Porsche 911 GT3 RS (992)',
    years: '2022–2024',
    rx: /\b(gt ?3( ?rs)?|(porsche )?911|992)\b/,
    wheelbase: 2457,
    length: 4572,
    width: 1900,
    height: 1322,
    drive: ['rear'],
    style: 'super',
    source: 'https://newsroom.porsche.com/dam/jcr:1d390f77-93c3-49c0-89c7-634f5f02b26a/S22_3515_en.pdf',
  },
  {
    id: 'amggt',
    name: 'Mercedes-AMG GT (C190)',
    years: '2014–2022',
    rx: /\bamg( gt)?\b/,
    wheelbase: 2630,
    length: 4546,
    width: [1939, 2007],
    height: 1288,
    drive: ['rear'],
    style: 'super',
    source: wiki('Mercedes-AMG_GT'),
  },
  {
    id: 'gclass',
    name: 'Mercedes-Benz G-Class',
    years: '2018–2024',
    rx: /\bg[- ]?(class|klas\w*|wagon|wagen)\b|\bklas\w* g\b|\bgelend\w*/,
    wheelbase: 2890,
    length: [4725, 4817],
    width: 1931,
    height: 1969,
    drive: ['all'],
    style: 'suv',
    source: wiki('Mercedes-Benz_G-Class'),
  },
  {
    id: 'sl300',
    name: 'Mercedes-Benz 300 SL',
    years: '1954–1963',
    rx: /\b300 ?sl\b|gull ?wing/,
    wheelbase: 2400,
    length: 4520,
    width: 1790,
    height: 1300,
    drive: ['rear'],
    style: 'classic',
    source: wiki('Mercedes-Benz_300_SL'),
  },
  {
    id: 'jesko',
    name: 'Koenigsegg Jesko Attack',
    years: '2020–',
    rx: /\b(koenigsegg|jesko)\w*/,
    wheelbase: 2700,
    length: 4626,
    width: 2030,
    height: 1210,
    drive: ['rear'],
    style: 'hyper',
    source: wiki('Koenigsegg_Jesko'),
  },
  {
    id: 'f40',
    name: 'Ferrari F40',
    years: '1987–1996',
    rx: /\bf ?40\b/,
    wheelbase: 2450,
    length: 4430,
    width: 1970,
    height: 1124,
    drive: ['rear'],
    style: 'super',
    source: wiki('Ferrari_F40'),
  },
  {
    id: 'sp3',
    name: 'Ferrari Daytona SP3',
    years: '2022–2025',
    rx: /\b(daytona|sp ?3)\b/,
    wheelbase: 2651,
    length: 4686,
    width: 2050,
    height: 1142,
    drive: ['rear'],
    style: 'super',
    source: wiki('Ferrari_Daytona_SP3'),
  },
  {
    id: 'f2004',
    name: 'Ferrari F2004 (Formula One)',
    years: '2004',
    rx: /\bf ?2004\b|\bformul\w* ?(1|one|jeden)?\b|\bf ?1\b/,
    wheelbase: 3050,
    length: 4545,
    width: 1796,
    height: 959,
    drive: ['rear'],
    style: 'formula',
    source: wiki('Ferrari_F2004'),
  },
  {
    id: 'p1',
    name: 'McLaren P1',
    years: '2013–2015',
    rx: /\bp ?1\b/,
    wheelbase: 2670,
    length: 4588,
    width: 1946,
    height: 1188,
    drive: ['rear'],
    style: 'super',
    source: wiki('McLaren_P1'),
  },
  {
    id: 'senna',
    name: 'McLaren Senna',
    years: '2018–2019',
    rx: /\bsenn[ay]\b/,
    wheelbase: 2670,
    length: 4744,
    width: 2153,
    height: 1195,
    drive: ['rear'],
    style: 'super',
    source: wiki('McLaren_Senna'),
  },
  {
    id: 'fordgt',
    name: 'Ford GT',
    years: '2016–2022',
    rx: /\bford\w* gt\b/,
    wheelbase: 2710,
    length: 4762,
    width: 2004,
    height: 1110,
    drive: ['rear'],
    style: 'super',
    source: wiki('Ford_GT'),
  },
  {
    id: 'mustang',
    name: 'Ford Mustang (first generation)',
    years: '1966–1968',
    rx: /\bmustang\w*/,
    wheelbase: 2743,
    length: 4663,
    width: 1801,
    height: 1311,
    drive: ['rear'],
    style: 'classic',
    source: wiki('Ford_Mustang_(first_generation)'),
  },
  {
    id: 'challenger',
    name: 'Dodge Challenger',
    years: '2008–2023',
    rx: /\bchalleng[ae]r\w*/,
    wheelbase: 2950,
    length: 5020,
    width: 1920,
    height: 1450,
    drive: ['rear', 'all'],
    style: 'classic',
    source: wiki('Dodge_Challenger_(2008)'),
  },
  {
    id: 'corvette',
    name: 'Chevrolet Corvette (C8)',
    years: '2020–',
    rx: /\bcorvett\w*/,
    wheelbase: 2723,
    length: 4630,
    width: 1933,
    height: 1234,
    drive: ['rear', 'all'],
    style: 'super',
    source: wiki('Chevrolet_Corvette_(C8)'),
  },
  {
    id: 'r8',
    name: 'Audi R8 (Type 4S)',
    years: '2014–2024',
    rx: /\br ?8\b/,
    wheelbase: 2650,
    length: 4426,
    width: 1940,
    height: 1240,
    drive: ['all', 'rear'],
    style: 'super',
    source: wiki('Audi_R8_(Type_4S)'),
  },
  {
    id: 'm4',
    name: 'BMW M4 (G82)',
    years: '2020–',
    rx: /\bm ?4\b/,
    wheelbase: 2857,
    length: 4803,
    width: 1887,
    height: 1391,
    drive: ['rear', 'all'],
    style: 'sedan',
    source: wiki('BMW_M4'),
  },
  {
    id: 'gtr',
    name: 'Nissan GT-R (R35)',
    years: '2007–2025',
    rx: /\bgt[- ]?r\b/,
    wheelbase: 2780,
    length: [4656, 4709],
    width: [1895, 1902],
    height: [1369, 1372],
    drive: ['all'],
    style: 'sedan',
    source: wiki('Nissan_GT-R'),
  },
  {
    id: 'supra',
    name: 'Toyota Supra (A80)',
    years: '1993–2002',
    rx: /\bsupr[aey]\b/,
    wheelbase: 2550,
    length: [4515, 4520],
    width: 1810,
    height: 1275,
    drive: ['rear'],
    style: 'super',
    source: wiki('Toyota_Supra'),
  },
  {
    id: 'model3',
    name: 'Tesla Model 3',
    years: '2017–',
    rx: /\btesl\w*( model 3)?\b|\bmodel 3\b/,
    wheelbase: 2875,
    length: [4694, 4720],
    width: 1849,
    height: [1441, 1443],
    drive: ['rear', 'all'],
    style: 'sedan',
    source: wiki('Tesla_Model_3'),
  },
  {
    id: 'cybertruck',
    name: 'Tesla Cybertruck',
    years: '2023–',
    rx: /\bcyber ?truck\w*/,
    wheelbase: 3635,
    length: 5683,
    width: 2032,
    height: 1796,
    drive: ['all', 'rear'],
    style: 'pickup',
    source: wiki('Tesla_Cybertruck'),
  },
  {
    id: 'golf',
    name: 'Volkswagen Golf (Mk8)',
    years: '2019–',
    rx: /\bgolf\w*/,
    wheelbase: 2636,
    length: 4284,
    width: 1789,
    height: 1456,
    drive: ['front', 'all'],
    style: 'sedan',
    tail: 'fast',
    source: wiki('Volkswagen_Golf_Mk8'),
  },
  {
    id: 'beetle',
    name: 'Volkswagen Beetle',
    years: '1938–2003',
    rx: /\b(beetle|garbus\w*|kafer)\b/,
    wheelbase: 2400,
    length: [4079, 4140],
    width: [1539, 1585],
    height: 1500,
    drive: ['rear'],
    style: 'classic',
    tail: 'fast',
    source: wiki('Volkswagen_Beetle'),
  },
  {
    id: 'mini',
    name: 'Mini (classic)',
    years: '1959–2000',
    rx: /\bmini( |-)?\(?(cooper\w*|morris|austin|classic|clubman)|\b(austin|morris|klasyczn\w*) mini\b/,
    wheelbase: 2036,
    length: 3054,
    width: 1410,
    height: 1346,
    drive: ['front'],
    style: 'sedan',
    tail: 'fast',
    source: wiki('Mini'),
  },
  {
    id: 'fiat126',
    name: 'Fiat 126 (Polski Fiat 126p)',
    years: '1972–2000',
    rx: /\b126 ?p?\b|\bmaluch\w*/,
    wheelbase: 1840,
    length: 3054,
    width: 1378,
    height: 1302,
    drive: ['rear'],
    style: 'sedan',
    tail: 'fast',
    source: wiki('Fiat_126'),
  },
  {
    id: 'polonez',
    name: 'FSO Polonez',
    years: '1978–1991',
    rx: /\bpolonez\w*/,
    wheelbase: 2509,
    length: 4272,
    width: 1650,
    height: 1420,
    drive: ['rear'],
    style: 'sedan',
    tail: 'fast',
    source: wiki('FSO_Polonez'),
  },
  {
    id: 'syrena',
    name: 'FSO Syrena',
    years: '1957–1983',
    rx: /\bsyren(a|e|ka|ke|ki)\b/,
    wheelbase: 2300,
    length: [4030, 4080],
    width: 1530,
    height: 1520,
    drive: ['front'],
    style: 'classic',
    source: wiki('FSO_Syrena'),
  },
  {
    id: 'wrangler',
    name: 'Jeep Wrangler (JL, two doors)',
    years: '2017–',
    rx: /\b(wrangler\w*|jeep\w*)/,
    wheelbase: 2459,
    length: 4237,
    width: 1877,
    height: 1801,
    drive: ['all'],
    style: 'suv',
    source: wiki('Jeep_Wrangler_(JL)'),
  },
  {
    id: 'defender',
    name: 'Land Rover Defender 110 (L663)',
    years: '2019–',
    rx: /\b(defender\w*|land ?rover\w*)/,
    wheelbase: 3022,
    length: 5018,
    width: 2008,
    height: 1967,
    drive: ['all'],
    style: 'suv',
    source: wiki('Land_Rover_Defender_(L663)'),
  },
  {
    id: 'jimny',
    name: 'Suzuki Jimny (JB74)',
    years: '2018–',
    rx: /\bjimny\w*/,
    wheelbase: 2250,
    length: [3550, 3645],
    width: 1645,
    height: [1720, 1730],
    drive: ['all'],
    style: 'suv',
    source: wiki('Suzuki_Jimny'),
  },
  {
    id: 'landcruiser',
    name: 'Toyota Land Cruiser (J300)',
    years: '2021–',
    rx: /\bland ?cruiser\w*/,
    wheelbase: 2850,
    length: [4950, 5015],
    width: [1980, 1990],
    height: 1945,
    drive: ['all'],
    style: 'suv',
    source: wiki('Toyota_Land_Cruiser'),
  },
];
export const vehicle = (id: string) => REAL.find(v => v.id === id);
export const mid = (v: Mm) => (typeof v === 'number' ? v : (v[0] + v[1]) / 2);
/** "4544 mm" or "4725–4817 mm" */
export const span = (v: Mm) => (typeof v === 'number' ? `${v}` : `${v[0]}–${v[1]}`) + ' mm';

/** short codes that are also other things ("p1", "r8", "m4", "sp3") count only next to the maker's name */
const NEEDS_MAKER: Record<string, RegExp> = {
  p1: /mclaren/,
  r8: /audi/,
  m4: /\bbmw/,
  sp3: /ferrari|daytona/,
  f40: /ferrari/,
  gtr: /nissan|\bgt-r\b/,
  golf: /volkswagen|\bvw\b|golf\w* (gti|mk|[1-8]\b)/,
  f2004: /2004/,
};
/** the real vehicle that a request names, if it names one of the list */
export function namedVehicle(text: string): Vehicle | undefined {
  const t = fold(text).replace(/[^\p{L}\p{N}\s-]/gu, ' ');
  let best: [number, Vehicle] | undefined;
  for (const v of REAL) {
    const m = v.rx.exec(t);
    if (!m || (NEEDS_MAKER[v.id] && !NEEDS_MAKER[v.id].test(t))) continue;
    // the longer name is the more exact one
    if (!best || m[0].length > best[0]) best = [m[0].length, v];
  }
  return best?.[1];
}
/** vehicles for a search field: every word must begin a word of the name, or be one of the known other names */
export function searchVehicles(q: string): Vehicle[] {
  const words = fold(q)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(w => w && !/^(samochod|auto|car|model|lego|the|a)$/.test(w));
  if (!words.length) return REAL;
  const named = namedVehicle(q);
  const all = words.join(' ');
  const hits = REAL.filter(v => {
    if ((v.rx.exec(all)?.[0].length ?? 0) > all.length * 0.6) return true;
    const names = fold(`${v.name} ${v.years} ${v.style} ${v.drive.join(' ')}`).split(/[^\p{L}\p{N}]+/u);
    return words.every(w => names.some(n => n.startsWith(w)) || (w.length > 2 && new RegExp(`^(${v.rx.source})$`).test(w)));
  });
  return named ? [named, ...hits.filter(v => v !== named)] : hits;
}

/** wheel to wheel along the car on the two tested chassis, in studs: it stays as it is, so it sets the scale */
export const WHEELBASE = { low: 22, high: 23.14 };
export interface CarBody {
  /** first and last row of studs */ z0: number;
  z1: number;
  /** height of the roof over the lower edge line, in plates, for the low chassis */ roof: number;
  tail?: 'fast' | 'notch' | 'box';
}
export interface Real {
  id: string;
  name: string;
  /** 15 stands for 1:15 */ scale: number;
}
/** what a model of this vehicle measures in studs, when its wheels stand as far apart as the chassis has them */
export function scaled(v: Vehicle, high = false) {
  const base = high ? WHEELBASE.high : WHEELBASE.low;
  const k = base / v.wheelbase;
  return { scale: v.wheelbase / (base * 8), length: mid(v.length) * k, width: mid(v.width) * k, height: mid(v.height) * k };
}

/** the lowest and highest roof that clears the wheels, motors and battery and still has a cabin, in plates */
const ROOF = { low: 17, suv: 18, pickup: 23, top: 34 };
/** top of the air intake of an open racing car */
export const INTAKE = 17;
/** from the ground to a roof 0 plates high, in LDU, on the low chassis and on the one with wishbones */
const LOW_DECK = 96,
  HIGH_DECK = 178;
/** The body with the proportions of a real vehicle, as far as the chassis below it allows. */
export function bodyFor(v: Vehicle, high: boolean): CarBody {
  const s = scaled(v, high);
  // the overhangs: the sources give only their sum. Both cover the mechanics behind the axles.
  const over = Math.max(high ? 17 : 14, Math.min(20, Math.round(s.length - (high ? WHEELBASE.high : WHEELBASE.low))));
  const rear = Math.max(7, Math.round(over * (v.style === 'classic' || v.style === 'sedan' ? 0.53 : 0.48)));
  const roof = Math.round((s.height * 20 - (high ? HIGH_DECK : LOW_DECK)) / 8);
  return {
    z0: (high ? -13 : -12) - (over - rear),
    z1: 9 + rear,
    roof:
      v.style === 'formula' && !high
        ? INTAKE
        : Math.max(high ? (v.style === 'pickup' ? ROOF.pickup : ROOF.suv) : ROOF.low, Math.min(ROOF.top, roof)),
    ...(v.tail ? { tail: v.tail } : {}),
  };
}
/** outer width of the two chassis in studs: it stays as it is, whatever the original measures */
export const WIDTH = { low: 21, high: 26 };
/** the size of the finished model against the original at the same scale, in centimetres */
export function compare(v: Vehicle, high: boolean) {
  const s = scaled(v, high),
    b = bodyFor(v, high);
  const cm = (studs: number) => Math.round(studs * 8) / 10;
  return {
    scale: s.scale,
    model: {
      length: cm(b.z1 + 1 - b.z0),
      width: cm(high ? WIDTH.high : WIDTH.low),
      height: cm((b.roof * 8 + (high ? HIGH_DECK : LOW_DECK)) / 20),
    },
    real: { length: cm(s.length), width: cm(s.width), height: cm(s.height) },
  };
}
