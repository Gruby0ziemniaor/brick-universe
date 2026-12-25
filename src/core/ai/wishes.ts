/**
 * What a sentence asks of the mechanics: drive, suspension, steering, motors, gears, size. Works on folded text
 * (see `fold`), in everyday or technical Polish and English. It only reads; what can be built is decided by the planner.
 */
export interface Wishes {
  drive?: 'all' | 'rear' | 'front';
  /** sprung: some suspension, whichever suits the vehicle */ suspension?:
    'sprung' | 'independent' | 'wishbone' | 'strut' | 'multilink' | 'solid' | 'none';
  spring?: 'soft' | 'hard';
  steer?: 'front' | 'rear' | 'all';
  differential?: boolean;
  gearbox?: boolean;
  /** speeds of the gearbox */ speeds?: number;
  /** changes gear by itself */ auto?: boolean;
  /** axles with wheels */ axles?: number;
  /** spans of a bridge */ bays?: number;
  /** places of work along a production line */ stations?: number;
  /** a model of a combustion engine with pistons */ pistons?: boolean;
  motor?: boolean;
  motors?: number;
  opening?: boolean;
  lights?: boolean;
  winch?: boolean;
  trailer?: boolean;
  pneumatic?: boolean;
  /** hydraulic cylinders */ hydraulic?: boolean;
  /** runs on tracks */ tracks?: boolean;
  /** in studs */ length?: number;
  width?: number;
  height?: number;
  /** 10 stands for 1:10 */ scale?: number;
  fast?: boolean;
  strong?: boolean;
}
export const NUM: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  ten: 10,
  jeden: 1,
  jedno: 1,
  jednym: 1,
  dwa: 2,
  dwu: 2,
  dwoma: 2,
  dwiema: 2,
  trzy: 3,
  trzech: 3,
  trzema: 3,
  dwoch: 2,
  czterech: 4,
  cztery: 4,
  cztero: 4,
  czterema: 4,
  piec: 5,
  piecio: 5,
  pieciu: 5,
  piecioma: 5,
  szesc: 6,
  szescio: 6,
  szesciu: 6,
  szescioma: 6,
  siedem: 7,
  siedmio: 7,
  siedmiu: 7,
  siedmioma: 7,
  osiem: 8,
  osmio: 8,
  osmiu: 8,
  osmioma: 8,
};
const N = `(\\d+|${Object.keys(NUM)
  .sort((a, b) => b.length - a.length)
  .join('|')})`;
/** the number that stands before one of these words: "sześcioma przełożeniami", "3-osiowa", "sześciobiegowa" */
function before(t: string, words: string): number | undefined {
  const m = new RegExp(`(?<![\\p{L}\\d.,])${N}[- ]?(?:${words})`, 'u').exec(t);
  return m ? (NUM[m[1]] ?? +m[1]) : undefined;
}
const LONG = '(?:long|in length|length|dlug\\w*)',
  WIDE = '(?:wide|in width|width|szer\\w*)',
  HIGH = '(?:high|tall|in height|height|wys\\w*)';
/** "30 cm long", "o długości 30 cm", "szeroki na 12 wypustek" → studs */
function measure(t: string, dim: string): number | undefined {
  const n = '(\\d+(?:[.,]\\d+)?) ?(studs?|cm|mm|m|wypust\\w*|centymetr\\w*|milimetr\\w*)(?![\\p{L}/])';
  const m =
    new RegExp(`${n} (?:na |of )?${dim}`, 'u').exec(t) ??
    new RegExp(`${dim}(?: (?:of|na|o|about|okolo|ok|do|about|rowna|to))* ${n}`, 'u').exec(t);
  return m ? toStuds(m[1], m[2]) : undefined;
}
function toStuds(v: string, unit: string) {
  const x = parseFloat(v.replace(',', '.'));
  const cm = /^(cm|cent)/.test(unit) ? x : /^(mm|mili)/.test(unit) ? x / 10 : unit === 'm' ? x * 100 : x * 0.8;
  return Math.round(cm / 0.8);
}

export function readWishes(t: string): Wishes {
  const w: Wishes = {};
  if (
    /4 ?x ?4|\b4wd\b|\bawd\b|(four|all)[- ]wheel[- ]drive|(four|all|4) (driven|powered) wheels|naped\w* (na )?(4|cztery|wszystki\w*|obie osie)|(cztery|czterech|4|wszystkie) (naped\w*|kola naped\w*)|na (cztery|wszystkie) kola|czteronaped\w*/.test(
      t,
    )
  )
    w.drive = 'all';
  else if (/rear[- ]wheel[- ]drive|\brwd\b|naped\w* (jest )?(na )?(tyl\w*)|tylnonaped\w*|tyln\w* naped/.test(t)) w.drive = 'rear';
  else if (/front[- ]wheel[- ]drive|\bfwd\b|naped\w* (jest )?(na )?(przod\w*|przedni\w*)|przednionaped\w*|przedni\w* naped/.test(t))
    w.drive = 'front';

  if (/bez (zadnego )?(zawiesz|amortyz|resor)|(no|without) (any )?(suspension|springs)|sztywne podwozie|rigid chassis/.test(t))
    w.suspension = 'none';
  else if (/mac ?-?pherson|kolumn\w* (mac|resor)|strut suspension/.test(t)) w.suspension = 'strut';
  else if (/multi-?link|wielowahacz\w*/.test(t)) w.suspension = 'multilink';
  else if (/(solid|rigid|live) axle|sztywn\w* (os|osi|osia|osie|osiami|most\w*)\b|mos(t|ty) naped\w*|\bzalezn\w* zawieszen\w*/.test(t))
    w.suspension = 'solid';
  else if (/wishbone|podwojn\w* wahacz\w*|wahacz\w*/.test(t)) w.suspension = 'wishbone';
  else if (/independent\w* (\w+ )?suspen|niezalezn\w*/.test(t)) w.suspension = 'independent';
  else if (/suspension|zawieszeni\w*|zawiesz\w*|shock absorber|amortyz\w*|resor\w*|sprezyn\w*|springs?\b/.test(t)) w.suspension = 'sprung';
  if (
    /(soft|comfortable|plush)\w* (suspension|springs|shock)|mi(?:ekk|eksz)\w* (zawiesz|amortyz|sprezyn|resor)|(zawieszeni\w*|amortyz\w*|sprezyn\w*|resor\w*) (na |sa |jest |bardziej )?(miekk|miekc)/.test(
      t,
    )
  )
    w.spring = 'soft';
  else if (
    /(hard|stiff|firm)\w* (suspension|springs|shock)|tward\w* (zawiesz|amortyz|sprezyn|resor)|(zawieszeni\w*|amortyz\w*|sprezyn\w*|resor\w*) (na |sa |jest |bardziej )?tward/.test(
      t,
    )
  )
    w.spring = 'hard';

  if (/(four|all)[- ]wheel steering|(cztery|wszystkie) kola skretne|skretn\w* (wszystkie|cztery|4)|4ws\b/.test(t)) w.steer = 'all';
  else if (/rear[- ]wheel steering|(tyln\w*) (kol\w* )?skretn\w*|skretn\w* tyln\w*/.test(t)) w.steer = 'rear';
  else if (/steer\w*|skretn\w*|skreca\w*|kierownic\w*|uklad\w* kierownicz\w*/.test(t)) w.steer = 'front';

  if (
    !w.steer?.startsWith('all') &&
    /(rear|back) (wheels?|axles?)( \w+)? (steer|turn)|steer\w* (rear|back) (axle|wheel)|skret\w* (tez |takze |rowniez )?(tyl(?!ko)\w*)|tyln\w* (os|osi|osia|kola|kolami|kol|most)\b( \w+){0,2} (skret|skrec)\w*|skreca\w* (tez |takze |rowniez )?tyln\w*/.test(
      t,
    )
  )
    w.steer = 'rear';

  if (/differential|dyferencja\w*|mechanizm\w* roznicow\w*/.test(t)) w.differential = true;
  if (/gear ?box|transmission|skrzyni\w* bieg\w*|(\d|two|three|four|dwu|trzy|cztero|piecio)[- ]?(speed|bieg\w*)/.test(t)) w.gearbox = true;
  const speeds =
    before(t, 'stopniow\\w*|bieg(?!un)\\w*|przelozen\\w*|(?:forward )?(?:speeds?|gears?)\\b(?! (?:bricks|parts))') ??
    before(t, '(?:roznych |rozne |different )(?:bieg|przeloz|speed|gear)');
  if (speeds) {
    w.speeds = speeds;
    w.gearbox = true;
  }
  if (
    /automat\w* (skrzyni|przekladni|zmian)|(skrzyni|przekladni)\w* (bieg\w* )?automat|automatic (gear|trans|shift)|(sam\w*|automatycznie) (zmieni|przelacz)\w* bieg|(zmieni|przelacz)\w* bieg\w* (sam|automat)/.test(
      t,
    )
  )
    w.auto = w.gearbox = true;
  else if (/(reczn|manualn)\w* (skrzyni|zmian|przekladni)|(skrzyni|przekladni)\w* (bieg\w* )?(reczn|manualn)|manual (gear|trans)/.test(t)) {
    w.auto = false;
    w.gearbox = true;
  }
  w.axles =
    before(t, 'osiow\\w*|osi(?:e|ami)?\\b|axles?|mostow\\w*') ??
    (/\b8 ?x ?[468]\b|(osiem|8) kol\b|(eight|8)[- ]wheel/.test(t) ? 4 : undefined) ??
    (/\b6 ?x ?[46]\b|(szesc|6) kol\b|(six|6)[- ]wheel|podwojn\w* (tyln\w* )?os|tandem/.test(t) ? 3 : undefined);
  w.bays = before(t, 'przes(?:el|la|lami|lowy|lem)\\w*|spans?|bays?');
  w.stations = before(t, 'stacj\\w*|stanowisk\\w*|(?:work ?)?stations?|gniazd\\w*');
  if (/\bv ?(6|8|10|12)\b|pistons?|tlok\w*|cylinder engine|silnik\w* (spalinow|v\d|rzedow|z tlok|tlokow|diesl|benzynow)/.test(t))
    w.pistons = true;
  const mot = /(\d+|one|two|three|four|jeden|jednym|dwa|dwoma|trzy|trzema|cztery|czterema) (?:\w+ )?(?:motors?|engines?|silnik\w*)/.exec(t);
  if (mot) w.motors = NUM[mot[1]] ?? +mot[1];
  if (/motor(s|ised|ized)?\b|engine|silnik\w*|elektryczn\w*|zdalnie|remote/.test(t)) w.motor = true;
  if (/(opening|open) (doors?|hood|bonnet|trunk)|doors? (that )?open|otwieran\w*|otwiera(ne|ja|jac)/.test(t)) w.opening = true;
  if (/\b(lights|headlights|led)\b|swiatl\w*|reflektor\w*/.test(t)) w.lights = true;
  if (/\bwinch|wyciagark\w*|wciagark\w*/.test(t)) w.winch = true;
  if (/pneumat\w*/.test(t)) w.pneumatic = true;
  if (/hydraul\w*|silownik\w*/.test(t)) w.hydraulic = true;
  if (/gasienic\w*|\btrack(s|ed)\b|crawler|caterpillar/.test(t)) w.tracks = true;
  if (/trailer|naczep\w*|przyczep(a|y|e|ka|k\w*)\b/.test(t)) w.trailer = true;

  w.width = measure(t, WIDE);
  w.height = measure(t, HIGH);
  w.length = measure(t, LONG);
  if (!w.length && !w.width && !w.height) {
    const m = /(\d+(?:[.,]\d+)?) ?(studs?|cm|wypust\w*|centymetr\w*|m)(?![\p{L}/])/u.exec(t);
    if (m) w.length = toStuds(m[1], m[2]);
  }
  const sc = /\b1 ?[:/] ?(\d{1,3})\b/.exec(t);
  if (sc && /scal|skal/.test(t)) w.scale = +sc[1];
  if (/\bfast|quick|szybk\w*|\bspeed\b|predkosc\w*/.test(t)) w.fast = true;
  if (/\bstrong|torque|pulling|siln[ay]\b|mocn\w*|uciag\w*|moment obrot\w*|sile\b/.test(t)) w.strong = true;
  for (const k of Object.keys(w) as (keyof Wishes)[]) if (w[k] === undefined) delete w[k];
  return w;
}
