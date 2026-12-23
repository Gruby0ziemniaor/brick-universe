/** Converts LDConfig.ldr into src/core/parts/colors.json. */
import { readFileSync, writeFileSync } from 'node:fs';
const out: any[] = [];
let lego = '';
for (const l of readFileSync(process.argv[2], 'latin1').split(/\r?\n/)) {
  const a = /LEGOID\s+(\d+)\s+-\s+(.*)/.exec(l);
  if (a) {
    lego = a[1];
    continue;
  }
  const m = /!COLOUR\s+(\S+)\s+CODE\s+(\d+)\s+VALUE\s+(#\w+)\s+EDGE\s+(\S+)(.*)/.exec(l);
  if (!m) continue;
  const alpha = /ALPHA\s+(\d+)/.exec(m[5]);
  const fin = /\b(CHROME|PEARLESCENT|RUBBER|MATTE_METALLIC|METAL|MATERIAL (\w+))/.exec(m[5]);
  out.push({
    code: +m[2],
    name: m[1].replace(/_/g, ' '),
    hex: m[3],
    edge: m[4],
    ...(alpha ? { alpha: +alpha[1] / 255 } : {}),
    ...(fin ? { finish: fin[2] ?? fin[1] } : {}),
    ...(lego ? { lego: +lego } : {}),
  });
  lego = '';
}
writeFileSync('src/core/parts/colors.json', '[\n' + out.map(o => JSON.stringify(o)).join(',\n') + '\n]\n');
console.log(out.length, 'colours');
