/** Draws the program icon from public/icon.svg as .png and .ico (needs Playwright with Chromium). */
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT ?? 'playwright');
const svg = readFileSync('public/icon.svg', 'utf8');
const b = await chromium.launch();
const shots = [];
for (const s of [16, 24, 32, 48, 64, 128, 256, 512]) {
  const p = await b.newPage({ viewport: { width: s, height: s } });
  await p.setContent(`<style>*{margin:0}svg{display:block;width:${s}px;height:${s}px}</style>${svg}`);
  shots.push([s, await p.screenshot({ omitBackground: true })]);
  await p.close();
}
await b.close();
writeFileSync('build/icon.png', shots.at(-1)[1]);
writeFileSync('public/icon.png', shots.at(-2)[1]);
const l = shots.filter(([s]) => s <= 256);
const head = Buffer.alloc(6 + 16 * l.length);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(l.length, 4);
let off = head.length;
l.forEach(([s, d], i) => {
  const o = 6 + 16 * i;
  head[o] = head[o + 1] = s % 256;
  head.writeUInt16LE(1, o + 4);
  head.writeUInt16LE(32, o + 6);
  head.writeUInt32LE(d.length, o + 8);
  head.writeUInt32LE(off, o + 12);
  off += d.length;
});
writeFileSync('build/icon.ico', Buffer.concat([head, ...l.map(x => x[1])]));
console.log('icons ready');
