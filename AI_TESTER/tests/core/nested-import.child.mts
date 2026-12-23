/** Started by files.test.ts [IOX-04]: imports a prepared file and prints how long it took. */
import { importLdr } from '../../../src/core/model/ldraw-io.ts';
import { library } from './help.ts';
const L = await library();
const depth = 26,
  l: string[] = [];
for (let i = 0; i < depth; i++) l.push(`0 FILE f${i}.ldr`, ...[0, 1].map(() => `1 16 0 0 0 1 0 0 0 1 0 0 0 1 f${i + 1}.ldr`));
l.push(`0 FILE f${depth}.ldr`);
const t = performance.now();
importLdr(l.join('\n'), L);
console.log(Math.round(performance.now() - t));
