/** Finds English words that are left over in a Polish text, also when only one word of a sentence was forgotten. */
import colours from '../../src/core/parts/colors.json' with { type: 'json' };
import { PL } from '../../src/app/i18n/pl.ts';

const split = (s: string) => s.replace(/\{[^}]*\}/g, ' ').match(/\p{L}{2,}/gu) ?? [];
const polish = new Set([
  // the same in both languages: Panel, stop metalu
  'panel',
  'stop',
  ...PL.flatMap(([, pl]) => split(pl.replace(/[{}|]/g, ' '))).map(w => w.toLowerCase()),
]);
/** words of the program's English texts that no Polish text uses */
const english = new Set(PL.flatMap(([en]) => split(en)).filter(w => w === w.toLowerCase() && !polish.has(w)));
const more =
  'wall post blocks at the and of from with is are left right brick plate tile slope wheel tyre gear axle bush beam motor battery electric large medium small';
for (const w of [...more.split(' '), ...colours.flatMap(c => split(c.name.toLowerCase()))]) if (!polish.has(w)) english.add(w);
/** names of products stay as they are */
const BRANDS = /Power Functions|Powered Up|Brick Universe|Control\+|Fabuland|Maersk/g;
export const leftovers = (s: string) => split(s.replace(BRANDS, ' ')).filter(w => english.has(w.toLowerCase()));
export const size = english.size;
