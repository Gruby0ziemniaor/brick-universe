import { load, parse } from './i18n.ts';
import { APP_PL } from './pl-app.ts';
import { BRAIN_PL } from './pl-brain.ts';
import { CORE_PL, NOUNS, WORDS } from './pl-core.ts';
import { colourPl, linePl, partPl } from './pl-parts.ts';
export const PL = [...parse(APP_PL), ...parse(CORE_PL), ...parse(BRAIN_PL)];
export const polish = () => load('pl', PL, WORDS, NOUNS, [colourPl, partPl, linePl]);
export { NOUNS };
