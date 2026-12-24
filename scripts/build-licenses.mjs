/** Collects the notices of everything that is shipped into LICENSES.md. */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const seen = new Map();
const visit = n => {
  if (seen.has(n) || !existsSync(`node_modules/${n}/package.json`)) return;
  const p = JSON.parse(readFileSync(`node_modules/${n}/package.json`, 'utf8'));
  const f = readdirSync(`node_modules/${n}`).find(x => /^(licen[cs]e|copying)/i.test(x));
  seen.set(n, {
    v: p.version,
    l: typeof p.license === 'string' ? p.license : 'see text',
    t: f ? readFileSync(`node_modules/${n}/${f}`, 'utf8').trim() : '',
  });
  for (const d of Object.keys(p.dependencies ?? {})) visit(d);
};
Object.keys(pkg.dependencies).forEach(visit);
const by = new Map();
for (const m of JSON.parse(gunzipSync(readFileSync('public/models/models.bin')).toString()).models)
  for (const a of m.by) by.set(a, [...new Set([...(by.get(a) ?? []), m.num.replace(/-1$/, '')])]);
const authors = [...by];
const out = `# Licences and sources

Brick Universe is an independent program. LEGO® is a trademark of the LEGO Group, which does not sponsor, authorise or endorse it. Other names of products and services belong to their owners.

## Part shapes and names

LDraw Parts Library, © its contributors, https://www.ldraw.org. State of 29 November 2026. Redistributable under the CC Attribution License 4.0 (https://creativecommons.org/licenses/by/4.0/) or 2.0 (https://creativecommons.org/licenses/by/2.0/), as each file says. The files were converted: curves are drawn as triangles, vertices are rounded, and weight, collision shapes and some stud holes were calculated from the shape. LDraw™ is a trademark owned and licensed by the Estate of James Jessiman, which does not sponsor, endorse or authorise this program.

## Connection points

LDCad Shadow Library, © Roland Melkert and contributors, https://github.com/RolandMelkert/LDCadShadowLibrary, CC Attribution-ShareAlike 4.0 (https://creativecommons.org/licenses/by-sa/4.0/). The connection points inside the files in \`parts/\` are derived from it and stay under the same licence. So do the ones that this program adds for parts that the library does not describe yet.

## Official sets

The list of sets, their parts lists and the element numbers in \`sets/\` come from the catalogue files of Rebrickable, https://rebrickable.com/downloads, which may be used "for any purpose". The state is that of 23 December 2026. Part and colour numbers were matched with this program's own parts; where a part differs or is missing, the program says so.

## Digital models of official sets

LDraw Official Model Repository, https://library.ldraw.org/omr. Builders made these models after the building instructions; they are not files of the LEGO Group. The placements of the parts in \`models/\` were taken from the files, under the CC Attribution License 2.0 (https://creativecommons.org/licenses/by/2.0/). Changed: shapes that the files carry themselves, drawn hoses and cables, stickers and parts that this program does not know were left out, and models that a file holds side by side are kept apart. The program names the authors beside each model. They are, with the numbers of their sets:

${authors
  .sort((a, b) => a[0].localeCompare(b[0], 'en'))
  .map(([n, s]) => `- ${n}: ${s.join(', ')}`)
  .join('\n')}

## Real vehicles

The dimensions of real vehicles are facts read in December 2026 from the pages that the program names beside each vehicle: Wikipedia and the Porsche Newsroom. Names of vehicles are trademarks of their makers, who have nothing to do with this program.

## Prices

Price estimates are calculated by this program from weight, kind and colour. Current offers and part facts come from BrickLink and Rebrickable, only when you enter your own key, and follow the terms of those services.

## Software

Electron and Chromium: see LICENSE.electron.txt and LICENSES.chromium.html beside the program.

${[...seen]
  .sort((a, b) => (a[0] < b[0] ? -1 : 1))
  .map(([n, p]) => `### ${n} ${p.v} (${p.l})\n${p.t ? '\n```text\n' + p.t.replace(/```/g, "'''") + '\n```\n' : ''}`)
  .join('\n')}`;
writeFileSync('LICENSES.md', out);
console.log(`${seen.size} packages`);
