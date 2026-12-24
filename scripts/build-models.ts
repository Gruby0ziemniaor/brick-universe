/**
 * Makes the digital models of official Technic sets (public/models) from files of the LDraw Official Model Repository.
 *   node scripts/build-models.ts <folder with <set number>.mpd, or <set number>_<title>.mpd> <date of the files, YYYY-MM-DD>
 * Only files whose own header allows passing them on are taken. Parts that the database does not have are left out and counted; the
 * model is compared with the parts list of its set, and what was counted is written down, whatever it says.
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { importLdr } from '../src/core/model/ldraw-io.ts';
import { squareUp } from '../src/core/connect/square.ts';
import { PartsLibrary } from '../src/core/parts/library.ts';
import { clean } from '../src/core/math.ts';
import { packModel, type SetModel } from '../src/core/sets/models.ts';
import { SetList, supply } from '../src/core/sets/sets.ts';

const [dir, date] = process.argv.slice(2);
if (!/^\d{4}-\d\d-\d\d$/.test(date ?? '')) throw new Error('Usage: node scripts/build-models.ts <folder> <YYYY-MM-DD>');
const from = (d: string) => async (f: string) => new Uint8Array(await readFile(new URL(`../public/${d}/${f}`, import.meta.url)));
const lib = new PartsLibrary(from('parts'));
await lib.init();
const sets = new SetList(from('sets'));
await sets.open();

const OUT = new URL('../public/models/', import.meta.url);
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const LICENCES: [RegExp, string][] = [
  [/CCAL version 2\.0/, 'CC BY 2.0'],
  [/CC BY 2\.0 and CC BY 4\.0/, 'CC BY 4.0'],
  [/CC BY 4\.0/, 'CC BY 4.0'],
];
/** the file does not name its builder, the page of the set in the repository does */
const BUILDER: Record<string, string> = { '41999-1': 'Orion Pobursky' };
const SOFT = /^~.*\bSegment|^~.*(String End|Flex-System .*End|Tube End|Cable 3LDU)|Chain (End|Link) for Chain|Cable Stub/;
/** submodels and parts written into a file for hoses, bent axles and ropes: by LSynth (LS70.dat), LDCad (…-1.ldr) or by hand */
const DRAWN = /\bLS\d\d\w?\.dat$|flex|faxle|hose|rope|string|cable|x993|rubber|band|\.ldr$/i;
/** "1-1-3-rear-suspension" and "step10sub2" are names of files; these are for people. The same name twice gets a number. */
function named<T extends { name: string }>(groups: T[]): T[] {
  const seen = new Map<string, number>();
  return groups.map(g => {
    let t = g.name
      .replace(/^(\d+[-.\s]+)+(?=.*[a-z]{2})/i, '')
      .replace(/^s?(?:tep)?(\d+)\s*(?:-|-?s(?:ub)?)(\d+)$/i, 'step $1 assembly $2')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/([a-z]{2})(\d)/gi, '$1 $2')
      .replace(/(\d)([a-z]{3})/gi, (_, n, w) => (/^(nd|rd|th|st)/i.test(w) ? n + w : `${n} ${w}`))
      .replace(/[\s_-]+/g, ' ')
      .trim();
    if (/^[\d\s.]*$/.test(t)) t = `assembly ${g.name}`;
    t = t[0].toUpperCase() + t.slice(1);
    const n = (seen.get(t) ?? 0) + 1;
    seen.set(t, n);
    return { ...g, name: n > 1 ? `${t} (${n})` : t };
  });
}
const kin = await sets.kin();
const models: SetModel[] = [];
const refused: string[] = [];
const lacks = new Map<string, number>(),
  short = new Map<string, number>();
let bytes = 0,
  squared = 0;
for (const f of readdirSync(dir)
  .filter(f => f.endsWith('.mpd'))
  .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))) {
  const name = f.slice(0, -4);
  const [num, title = ''] = name.split(/_(.*)/);
  const set = sets.get(num);
  const text = readFileSync(`${dir}/${f}`, 'utf8');
  // the submodels; parts that are written into the file are not passed on
  const blocks = (/^0 FILE /m.test(text) ? text.split(/^0 FILE /m).slice(1) : [text]).filter(
    b => !/^.*\.dat\s*$/im.test(b.split(/\r?\n/)[0]),
  );
  const said = blocks.map(b => /^0 !LICENSE (.*?)\s*$/m.exec(b)?.[1] ?? '');
  const licence = [...new Set(said.map(s => LICENCES.find(([rx]) => rx.test(s))?.[1]))];
  if (!set || !blocks.length || licence.includes(undefined)) {
    refused.push(`${num}: ${set ? [...new Set(said)].join(' / ') || 'no submodels' : 'set not in the list'}`);
    continue;
  }
  const by = [
    ...new Set(
      blocks.map(b => /^0 Author:\s*(.*?)\s*$/m.exec(b)?.[1].replace(/\s*\[.*?\]$/, '') ?? '').filter(a => a && !/^LDCad/i.test(a)),
    ),
  ].filter((a, _, l) => a !== 'LDraw' || l.length === 1);
  if (!by.length && BUILDER[name]) by.push(BUILDER[name]);
  if (!by.length) throw new Error(`${name} names no builder`);
  const r = importLdr(text, lib);
  if (r.cut) throw new Error(`${num} is too large`);
  const bricks = r.bricks.filter(b => !SOFT.test(lib.byId.get(b.part)!.name));
  const soft = r.bricks.length - bricks.length;
  r.bricks = bricks;
  r.groups = named(r.groups.filter(g => bricks.some(b => b.g === g.id)));
  await lib.ensure(bricks.map(b => b.part));
  const right = squareUp(bricks.map((b, i) => ({ id: i, def: lib.must(b.part), m: b.m })));
  for (const [i, m] of right) bricks[i].m = clean(m);
  squared += right.size;
  const lots = await sets.inventory(num);
  const c = supply(
    bricks.map((b, i) => ({ ...b, id: i + 1 })),
    lots,
    lib,
    kin,
  );
  for (const l of c.lots)
    if (l.used < l.lot.qty)
      short.set(
        lib.byId.get(lib.resolve(l.lot.part)!)!.name,
        (short.get(lib.byId.get(lib.resolve(l.lot.part)!)!.name) ?? 0) + l.lot.qty - l.used,
      );
  const unknown = [...r.unknown].filter(([k]) => !DRAWN.test(k));
  for (const [k, n] of unknown) lacks.set(k, (lacks.get(k) ?? 0) + n);
  const z = gzipSync(packModel(r), { level: 9 });
  bytes += z.length;
  writeFileSync(new URL(name + '.bin', OUT), z);
  models.push({
    num,
    by,
    licence: licence.includes('CC BY 2.0') ? 'CC BY 2.0' : licence[0]!,
    title: title
      .replace(/^\d+---/, '')
      .replace(/---/g, ' - ')
      .replace(/\b-\b/g, ' '),
    parts: bricks.length,
    used: c.used,
    other: c.other,
    total: c.total + c.missing,
    missing: c.missing,
    extra: c.extra,
    left: unknown.reduce((a, [, n]) => a + n, 0),
    leftNames: unknown.map(([k]) => k).slice(0, 6),
    soft: soft + [...r.unknown].reduce((a, [k, n]) => a + (DRAWN.test(k) ? n : 0), 0),
    file: name + '.bin',
  });
}
const head = gzipSync(JSON.stringify({ source: 'LDraw Official Model Repository, https://library.ldraw.org/omr', date, models }), {
  level: 9,
});
writeFileSync(new URL('models.bin', OUT), head);
console.log(
  `${models.length} models, ${((bytes + head.length) / 1e6).toFixed(1)} MB; ${squared} loose parts put right; refused ${refused.length}`,
  refused,
);
const share = (m: SetModel) => m.used / m.total;
for (const m of models)
  if (process.env.ALL || share(m) < 0.9)
    console.log(
      m.num,
      m.title,
      sets.get(m.num)!.name,
      `${m.used}/${m.total} (${(share(m) * 100).toFixed(0)}%) lacking ${m.missing}, other ${m.other}, extra ${m.extra}, left out ${m.left}, soft ${m.soft}`,
      m.leftNames.join(' | '),
      m.by.join(', '),
    );
console.log(
  'complete:',
  models.filter(m => m.used >= m.total).length,
  'from 98%:',
  models.filter(m => share(m) >= 0.98).length,
  'from 95%:',
  models.filter(m => share(m) >= 0.95).length,
);
const top = (l: Map<string, number>, n: number) =>
  [...l]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([k, n]) => `${n} ${k}`)
    .join(' | ');
console.log('not in the database:', top(lacks, 40), '\nof the sets, not in the models:', top(short, 60));
