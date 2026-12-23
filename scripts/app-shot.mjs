/** Opens the app in Chromium, runs a small script of steps and saves screenshots. Usage: node scripts/app-shot.mjs out steps.mjs [w h] */
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const require = createRequire('/opt/node-tools/node_modules/');
const { chromium } = require('playwright');
const [out, steps, w = 1500, h = 900] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } });
const log = [];
p.on('console', m => {
  if (['error', 'warning'].includes(m.type()) && !m.text().includes('GPU stall')) log.push(m.type() + ': ' + m.text().slice(0, 400));
});
p.on('pageerror', e => log.push('pageerror: ' + e.stack?.slice(0, 700)));
await p.goto(process.env.URL || 'http://localhost:5173/');
await p.waitForSelector('.home', { timeout: 60000 });
const shot = async n => {
  await p.screenshot({ path: `${out}/${n}.png` });
};
try {
  await (await import(pathToFileURL(steps).href)).default({ p, shot, log });
} catch (e) {
  log.push('STEP: ' + e.message.slice(0, 900));
  await shot('fail');
}
console.log(log.slice(0, 30).join('\n') || 'no console errors');
await b.close();
