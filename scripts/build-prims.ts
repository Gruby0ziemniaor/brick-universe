/** Packs the LDraw primitives (studs, cylinders, boxes) and their connection data, so that people can add their own part files. */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
const [ldraw, shadow, out = 'public/parts/prims.bin'] = process.argv.slice(2);
const strip = (t: string, keep: RegExp) =>
  t
    .replace(/\r/g, '')
    .split('\n')
    .map(l => l.trim().replace(/\s+/g, ' '))
    .filter(l => l && (!l.startsWith('0') || keep.test(l)))
    .join('\n');
const files: Record<string, string> = {},
  snaps: Record<string, string> = {};
const read = (root: string, pre: string, to: Record<string, string>, keep: RegExp) => {
  for (const f of readdirSync(root))
    if (f.toLowerCase().endsWith('.dat')) to[pre + f.toLowerCase()] = strip(readFileSync(`${root}/${f}`, 'latin1'), keep);
};
read(`${ldraw}/p`, '', files, /^0 BFC/);
read(`${ldraw}/p/48`, '48/', files, /^0 BFC/);
read(`${shadow}/p`, '', snaps, /^0 !LDCAD/);
for (const k of Object.keys(files)) if (/^(typestn|t\d\d[io]\d{4})/.test(k) && files[k].length > 30000) delete files[k];
const b = gzipSync(
  JSON.stringify({ source: 'LDraw.org primitives (CCAL 2.0 / CC BY 2.0) and LDCad Shadow Library (CC BY-SA 4.0)', files, shadow: snaps }),
  { level: 9 },
);
writeFileSync(out, b);
console.log({ files: Object.keys(files).length, shadow: Object.keys(snaps).length, KB: b.length >> 10 });
