/**
 * Builds the web edition into dist-web: the same program, with the parts database
 * in a few large packs. They are JSON because a page in Claude may not carry files of an unknown binary kind.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
const OUT = 'dist-web',
  PACK = 1_600_000;
rmSync(OUT, { recursive: true, force: true });
execFileSync('npx', ['vite', 'build', '--mode', 'web', '--outDir', OUT], { stdio: ['ignore', 'ignore', 'inherit'] });

for (const dir of ['parts', 'sets', 'models']) pack(dir);
function pack(dir) {
  rmSync(`${OUT}/${dir}`, { recursive: true });
  mkdirSync(`${OUT}/${dir}`);
  const files = readdirSync('public/' + dir).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  // a set needs one file of the list, so its packs are small; what is read at the start stands alone
  const alone = f => !/^[a-z]?\d/.test(f);
  const index = {};
  let open = {},
    size = 0;
  const flush = () => {
    if (!size) return;
    // named after what is in it: a page that is open keeps its packs when a new version comes, and only new packs are uploaded
    const text = JSON.stringify(open);
    const name = `p${createHash('sha256').update(text).digest('hex').slice(0, 12)}.json`;
    writeFileSync(`${OUT}/${dir}/${name}`, text);
    for (const f of Object.keys(open)) index[f] = name;
    open = {};
    size = 0;
  };
  for (const f of files) {
    const b = readFileSync(`public/${dir}/${f}`);
    if (alone(f) || size + b.length > (dir === 'parts' ? PACK : 200_000)) flush();
    open[f] = b.toString('base64');
    size += b.length;
    if (alone(f)) flush();
  }
  flush();
  writeFileSync(`${OUT}/${dir}/packs.json`, JSON.stringify(index));
}

let html = readFileSync(OUT + '/index.html', 'utf8');
// the page host sets its own, stricter policy
html = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\n?/, '');
html = html.replace(
  /<title>[^<]*<\/title>/,
  t =>
    t +
    '<meta name="claude:search" content="A 3D brick construction program. A person describes a model or builds it brick by brick, then drives it in an open world, tests it in a lab and makes building instructions with a parts list. Dark or light interface with a large 3D view. Also called a brick CAD, virtual brick builder or building brick simulator.">',
);
html = html.replace(
  '<div id="root"></div>',
  '<div id="root"><p style="font:16px system-ui;margin:40px;color:#8b97a3">Loading Brick Universe</p></div>',
);
writeFileSync(OUT + '/index.html', html);
copyFileSync('LICENSES.md', OUT + '/LICENSES.md');

const all = readdirSync(OUT, { recursive: true, withFileTypes: true }).filter(f => f.isFile());
const bytes = all.reduce((t, f) => t + statSync(`${f.parentPath}/${f.name}`).size, 0);
console.log(`dist-web ready: ${all.length} files, ${(bytes / 1e6).toFixed(1)} MB`);
