/** Collects the notices of everything that is shipped into LICENSES.md. */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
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
const out = `# Licences and sources

Brick Universe is an independent program. LEGO® is a trademark of the LEGO Group, which does not sponsor, authorise or endorse it. Other names of products and services belong to their owners.

## Part shapes and names

LDraw Parts Library, © its contributors, https://www.ldraw.org. Redistributable under the CC Attribution License 2.0 (https://creativecommons.org/licenses/by/2.0/); a few files under CC Attribution 4.0 (https://creativecommons.org/licenses/by/4.0/). The files were converted: curves are drawn as triangles, vertices are rounded, and weight, collision shapes and some stud holes were calculated from the shape. LDraw™ is a trademark owned and licensed by the Estate of James Jessiman, which does not sponsor, endorse or authorise this program.

## Connection points

LDCad Shadow Library, © Roland Melkert and contributors, https://github.com/RolandMelkert/LDCadShadowLibrary, CC Attribution-ShareAlike 4.0 (https://creativecommons.org/licenses/by-sa/4.0/). The connection points inside the files in \`parts/\` are derived from it and stay under the same licence.

## Official sets

The list of sets, their parts lists and the element numbers in \`sets/\` come from the catalogue files of Rebrickable, https://rebrickable.com/downloads, which may be used "for any purpose". The state is that of 6 September 2022, taken from the TidyTuesday collection (https://github.com/rfordatascience/tidytuesday, CC0 1.0). Part and colour numbers were matched with this program's own parts; where a part differs or is missing, the program says so.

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
