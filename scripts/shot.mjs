/** Renders brick lists to images: node scripts/shot.mjs <outdir> <file.json>... (needs `npm run dev`). DIR="x,y,z;x,y,z" sets the views. */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
let playwright;
try {
  playwright = createRequire(import.meta.url)('playwright');
} catch {
  playwright = createRequire('/opt/node-tools/node_modules/')('playwright');
}
const [out, ...files] = process.argv.slice(2);
const dirs = (process.env.DIR ?? '-0.8,0.55,1').split(';').map(d => d.split(',').map(Number));
const [W, H] = (process.env.SIZE ?? '900x620').split('x').map(Number);
const b = await playwright.chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const p = await b.newPage({ viewport: { width: W, height: H } });
p.on('pageerror', e => console.log('PAGE ERROR', e.message));
p.on('console', m => {
  if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 300));
});
await p.goto('http://localhost:5173/tools/preview.html');
await p.waitForFunction(() => window.ready, null, { timeout: 60000 });
for (const f of files) {
  const j = JSON.parse(readFileSync(f, 'utf8'));
  const items = j.items ?? j;
  for (let i = 0; i < dirs.length; i++) {
    const st = await p.evaluate(([a, d, z]) => window.show(a, d, z), [items, dirs[i], +(process.env.ZOOM ?? 0.72)]);
    const o = join(out, basename(f, '.json') + (dirs.length > 1 ? '-' + i : '') + '.png');
    await p.screenshot({ path: o });
    console.log(o, JSON.stringify(st));
  }
}
await b.close();
