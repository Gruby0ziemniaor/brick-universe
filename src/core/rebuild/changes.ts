/** What a sentence asks to change on a finished model, in everyday or technical Polish and English. It only reads. */
import { NUM, readWishes } from '../ai/wishes.ts';
import { fold } from '../text.ts';

export type Change =
  | { kind: 'wheelbase'; /** modules of 8 mm, negative is shorter */ by: number }
  | { kind: 'wheels'; to: 'bigger' | 'smaller' | 'offroad' | 'road' }
  | { kind: 'clearance' }
  | { kind: 'springs'; to: 'harder' | 'softer' }
  | { kind: 'motor'; to: 'stronger' | 'M' | 'L' | 'XL' }
  | { kind: 'gears'; to: 'faster' | 'stronger' }
  | { kind: 'reinforce' }
  /** things that need a new design and cannot be done by exchanging parts */
  | { kind: 'design'; what: 'drive' | 'suspension' | 'body' | 'gearbox' | 'pistons' };

const COUNT = '(\\d+(?:[.,]\\d+)?|' + Object.keys(NUM).join('|') + ')';
/** "o 3 moduły", "by 2 studs", "o 24 mm" → modules of 8 mm */
function amount(t: string): number | undefined {
  const m = new RegExp(
    `(?:\\bo|\\bby|\\bna)? ?${COUNT} ?(modul\\w*|studs?|wypust\\w*|dziur\\w*|otwor\\w*|holes?|cm|mm|centym\\w*|milim\\w*)`,
  ).exec(t);
  if (!m) return undefined;
  const v = NUM[m[1]] ?? parseFloat(m[1].replace(',', '.'));
  const mm = /^(cm|centy)/.test(m[2]) ? v * 10 : /^(mm|mili)/.test(m[2]) ? v : v * 8;
  return Math.max(1, Math.round(mm / 8));
}
const LESS = /krot\w*|skroc\w*|skrac\w*|zmniejsz\w*|mniejsz\w*|short\w*|small\w*|reduc\w*/,
  MORE = /dluz\w*|wydluz\w*|zwieksz\w*|wieksz\w*|poszerz\w*|long\w*|lengthen|big\w*|larg\w*|increas\w*|extend\w*/;

export function readChanges(text: string): Change[] {
  const t = fold(text).replace(/\s+/g, ' ');
  const w = readWishes(t);
  const out: Change[] = [];
  const has = (r: RegExp) => r.test(t);
  if (
    has(
      /rozstaw\w* osi|wheel ?base|(wydluz|przedluz|skroc|skrac)\w* (\w+ )?(podwozi|ram|model|samoch|auto|pojazd|ciezarow)\w*|(lengthen|extend|shorten) (the )?(chassis|frame|model|car|truck|vehicle)/,
    )
  ) {
    const by = amount(t) ?? 2;
    // the word nearest to the wheelbase decides, as in "krótszy rozstaw osi i większe koła"
    const at = t.search(/rozstaw|wheel ?base|podwozi|chassis|frame|ram[aey]\b/);
    const near = at < 0 ? t : t.slice(Math.max(0, at - 24), at + 44);
    const shorter = LESS.test(near) && !(MORE.test(near) && near.search(MORE) < near.search(LESS));
    out.push({ kind: 'wheelbase', by: shorter ? -by : by });
  }
  const terrain = has(/off-?road|terenow\w*|w teren\w*|do jazdy po/) && !has(/z terenow\w*|from off-?road/);
  const street =
    has(
      /\b(na|to|into an?) (szosow|drogow|sportow|road|street)\w*|(szosow|drogow)\w* (kol|opon)|(kol|opon)\w* (szosow|drogow|ulicz)|(road|street) (tyres|tires|wheels)/,
    ) && !terrain;
  if (has(/(wieksz|grubsz)\w* (kol|opon)|(kol|opon)\w* (na )?wieksz|(bigger|larger) (wheels|tyres|tires)/))
    out.push({ kind: 'wheels', to: 'bigger' });
  else if (has(/mniejsz\w* (kol|opon)|(kol|opon)\w* (na )?mniejsz|smaller (wheels|tyres|tires)/))
    out.push({ kind: 'wheels', to: 'smaller' });
  else if (terrain) out.push({ kind: 'wheels', to: 'offroad' });
  else if (street) out.push({ kind: 'wheels', to: 'road' });
  if (
    has(
      /przeswit\w*|ground clearance|\bclearance|(wyzej|podnies\w*|podwyzsz\w*) (nad )?(\w+ )?(podwozi|zawiesz|ziemi|auto|samoch|pojazd|model)\w*|lift (the )?(body|chassis|suspension|car|truck)/,
    ) &&
    !out.some(c => c.kind === 'wheels')
  )
    out.push({ kind: 'clearance' });
  if (w.spring) out.push({ kind: 'springs', to: w.spring === 'hard' ? 'harder' : 'softer' });
  else if (
    w.suspension === 'sprung' &&
    has(/(popraw|ulepsz|wzmocn|usprawn|utwardz|zmiekcz|lepsz|improv|better|upgrad|stiffen|soften)\w*/) &&
    has(/zawiesz\w*|amortyz\w*|sprezyn\w*|suspension|shock|springs/)
  )
    out.push({ kind: 'springs', to: has(/zmiekcz|soften/) ? 'softer' : 'harder' });
  const engine = /silnik\w*|\bmotor\w*|engine/;
  if (has(engine) && !w.pistons) {
    const size =
      /\b(xl|l|m)\b[- ]?(?:motor|engine)|(?:silnik\w*|motor\w*|engine) (?:na |typu |to |with )*(?:silnik\w* |an? )?(xl|l|m)\b/.exec(t);
    if (size) out.push({ kind: 'motor', to: (size[1] ?? size[2]).toUpperCase() as 'M' | 'L' | 'XL' });
    else if (has(/(wymien|zmien|zamien|mocniejsz|silniejsz|inn|lepsz|replace|change|swap|stronger|more powerful|bigger|wieksz)\w*/))
      out.push({ kind: 'motor', to: 'stronger' });
  }
  if (!out.some(c => c.kind === 'motor') && !w.drive) {
    if (has(/szybsz\w*|przyspiesz\w*|wieksz\w* predkosc|faster|quicker|more speed|top speed/)) out.push({ kind: 'gears', to: 'faster' });
    else if (
      has(/wiec\w* (sil|moment|uciag)\w*|wieksz\w* (sil|moment|uciag)\w*|more (torque|power|pull)|przelozeni\w* (na )?wolniejsz/) &&
      !has(/ram[aey]\b|podwozi|frame|chassis|konstrukcj/)
    )
      out.push({ kind: 'gears', to: 'stronger' });
  }
  if (
    has(
      /wzmocn\w*|wzmacn\w*|usztywn\w*|sztywniejsz\w*|reinforc\w*|strengthen\w*|brace\b|stiffer (frame|chassis)|(mocniejsz|solidniejsz)\w* (ram|podwozi|konstrukcj)\w*/,
    ) &&
    !out.some(c => c.kind === 'springs')
  )
    out.push({ kind: 'reinforce' });
  if (w.drive) out.push({ kind: 'design', what: 'drive' });
  if (w.suspension && w.suspension !== 'sprung') out.push({ kind: 'design', what: 'suspension' });
  else if (
    w.suspension === 'sprung' &&
    has(/(dodaj|dodac|zamontuj|add|fit|z)\b.{0,16}(zawiesz|amortyz|suspension|springs)/) &&
    !out.some(c => c.kind === 'springs')
  )
    out.push({ kind: 'design', what: 'suspension' });
  if (w.gearbox) out.push({ kind: 'design', what: 'gearbox' });
  if (w.pistons) out.push({ kind: 'design', what: 'pistons' });
  if (has(/nadwozi\w*|karoseri\w*|\bbody(work)?\b|alternat\w* (body|version|wygl)/) && !has(/lift (the )?body/))
    out.push({ kind: 'design', what: 'body' });
  return out;
}
