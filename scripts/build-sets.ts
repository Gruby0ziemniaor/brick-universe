/**
 * Makes the offline list of official sets with their part inventories (public/sets) from Rebrickable's CSV files.
 *   node scripts/build-sets.ts <folder with *.csv.gz> <date of the files, YYYY-MM-DD> <ldraw dir>
 * Every part number is looked up in this program's own parts database. What is not there is marked, never replaced silently:
 *   0 the same part, 1 the same shape without its print, 2 another mould of the same part, 3 not in the database
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { gunzipSync, gzipSync } from 'node:zlib';
import { PartsLibrary } from '../src/core/parts/library.ts';
import colors from '../src/core/parts/colors.json' with { type: 'json' };

const [dir, date, ldraw] = process.argv.slice(2);
if (!ldraw || !/^\d{4}-\d\d-\d\d$/.test(date)) throw new Error('Usage: node scripts/build-sets.ts <folder> <YYYY-MM-DD> <ldraw dir>');
const SHARDS = 96;
const OUT = new URL('../public/sets/', import.meta.url);

/** rows of a CSV file with quoted fields */
function* rows(name: string): Generator<string[]> {
  const t = gunzipSync(readFileSync(`${dir}/${name}.csv.gz`)).toString('utf8');
  let row: string[] = [],
    s = '',
    q = false,
    first = true;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c !== '"') s += c;
      else if (t[i + 1] === '"') s += t[++i];
      else q = false;
    } else if (c === '"') q = true;
    else if (c === ',') (row.push(s), (s = ''));
    else if (c === '\n') {
      row.push(s.replace(/\r$/, ''));
      if (!first && row.length > 1) yield row;
      first = false;
      row = [];
      s = '';
    } else s += c;
  }
  if (s || row.length) yield [...row, s];
}

/** the files said t and f until 2022 and say True and False now; anything else must not pass as "no" */
function yes(v: string): boolean {
  if (!/^(t|f|true|false)$/i.test(v)) throw new Error(`Not a yes or no: "${v}"`);
  return /^t/i.test(v);
}

// facts.bin is what this script writes, so it is not read
const lib = new PartsLibrary(async f =>
  f === 'facts.bin' ? new Uint8Array() : new Uint8Array(await readFile(new URL('../public/parts/' + f, import.meta.url))),
);
await lib.init();

/** what this program calls the few assemblies that go by another number there */
const SAME: Record<string, string> = { '73983': '2429c01', '92693': '92693c01-f1', '40918': '40918-f1' };
/** the same part in another version, where Rebrickable names no relation between the two */
const VERSION: Record<string, string> = { '9244': '3712c01' };

// colours: the same name, else the same number with nearly the same shade; the rest is only the closest one and is marked
const simple = (n: string) => n.toLowerCase().replace(/_|-/g, ' ').replace(/gray/g, 'grey');
const rgb = (h: string) => [0, 2, 4].map(i => parseInt(h.replace('#', '').slice(i, i + 2), 16));
const apart = (a: string, b: string) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
type Colour = { code: number; name: string; hex: string; alpha?: number; finish?: string; lego?: number };
const palette = (colors as Colour[]).filter(c => c.code !== 16 && c.code !== 24 && c.code < 10000);
const colour: [id: number, code: number, exact: 0 | 1, name: string][] = [...rows('colors')].map(([id, name, hex, trans]) => {
  const n = palette.find(c => simple(c.name) === simple(name)) ?? palette.find(c => c.code === +id && apart(c.hex, hex) < 40);
  if (n) return [+id, n.code, 1, name];
  const clear = yes(trans);
  const near = palette.filter(c => c.lego && !!c.alpha === clear && !c.finish).sort((a, b) => apart(a.hex, hex) - apart(b.hex, hex))[0];
  return [+id, near.code, 0, name];
});

const partName = new Map<string, string>();
for (const [n, name] of rows('parts')) partName.set(n, name);
const plain = new Map<string, string[]>(), // printed part → its plain shape
  mould = new Map<string, Set<string>>();
for (const [rel, child, parent] of rows('part_relationships')) {
  if (rel === 'P' || rel === 'T') plain.set(child, [...(plain.get(child) ?? []), parent]);
  else if (rel === 'M' || rel === 'A') {
    if (!mould.has(child)) mould.set(child, new Set());
    if (!mould.has(parent)) mould.set(parent, new Set());
    mould.get(child)!.add(parent);
    mould.get(parent)!.add(child);
  }
}
const letters = new Map<string, string[]>();
for (const r of lib.rows) {
  const m = /^(\d+)[a-d]$/.exec(r.id);
  if (m && !r.hidden) letters.set(m[1], [...(letters.get(m[1]) ?? []), r.id]);
}
const shape = (n: string): string | undefined => {
  const k = lib.resolve(n);
  return k && !/^~/.test(lib.byId.get(k)!.name) ? k : undefined;
};
const found = new Map<string, [string, number]>();
function look(n: string): [string, number] {
  let r = found.get(n);
  if (r) return r;
  const other = (x: string) => {
    if (VERSION[x]) return shape(VERSION[x]);
    for (const y of mould.get(x) ?? []) if (shape(y)) return shape(y);
    const base = /^(\d+)[a-z]?$/.exec(x)?.[1];
    return base ? (shape(base) ?? letters.get(base)?.at(-1)) : undefined;
  };
  const same = shape(SAME[n] ?? n);
  if (same) r = [same, 0];
  else {
    const up = plain.get(n) ?? [];
    const p = up.map(shape).find(Boolean);
    const m = other(n) ?? up.map(other).find(Boolean);
    r = p ? [p, 1] : m ? [m, up.length ? 1 : 2] : ['', 3];
  }
  found.set(n, r);
  return r;
}

// the newest version of every inventory
const newest = new Map<string, [id: string, version: number]>();
for (const [id, v, num] of rows('inventories')) if ((newest.get(num)?.[1] ?? 0) < +v) newest.set(num, [id, +v]);
const setOf = new Map([...newest].map(([num, [id]]) => [id, num]));
type Lot = [part: string, colour: number, qty: number, spare: boolean];
const own = new Map<string, Lot[]>();
for (const [inv, part, colour, qty, spare] of rows('inventory_parts')) {
  const num = setOf.get(inv);
  if (!num) continue;
  let l = own.get(num);
  if (!l) own.set(num, (l = []));
  l.push([part, +colour, +qty, yes(spare)]);
}
const inside = new Map<string, [string, number][]>();
for (const f of ['inventory_minifigs', 'inventory_sets'])
  for (const [inv, what, qty] of rows(f)) {
    const num = setOf.get(inv);
    if (num) inside.set(num, [...(inside.get(num) ?? []), [what, +qty]]);
  }
/** all parts of a set, with those of its figures and of the sets in it */
function inventory(num: string, depth = 0): Map<string, Lot> {
  const m = new Map<string, Lot>();
  const add = ([p, c, q, s]: Lot, k: number) => {
    const key = `${p}|${c}|${s}`;
    const l = m.get(key);
    if (l) l[2] += q * k;
    else m.set(key, [p, c, q * k, s]);
  };
  for (const l of own.get(num) ?? []) add(l, 1);
  if (depth < 3) for (const [what, q] of inside.get(num) ?? []) for (const l of inventory(what, depth + 1).values()) add(l, q);
  return m;
}

const themes = [...rows('themes')].map(([id, name, parent]) => [+id, name, parent ? +parent : 0] as const);
const sets = [...rows('sets')].map(([num, name, year, theme, parts]) => ({ num, name, year: +year, theme: +theme, parts: +parts }));
sets.sort((a, b) => a.theme - b.theme || a.year - b.year || (a.num < b.num ? -1 : 1));
const lists = sets.map(s => [...inventory(s.num).values()]);
const total = lists.reduce((n, l) => n + l.length, 0);

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const line: string[] = [];
const tally = [0, 0, 0, 0];
let shard = 0,
  used = 0,
  bytes = 0;
let names: [string, string, string, number][] = [],
  index = new Map<string, number>(),
  data: Record<string, number[]> = {};
const flush = () => {
  const z = gzipSync(JSON.stringify({ parts: names, sets: data }), { level: 9 });
  writeFileSync(new URL(`i${shard}.bin`, OUT), z);
  bytes += z.length;
  names = [];
  index = new Map();
  data = {};
};
sets.forEach((s, i) => {
  const l = lists[i];
  let where = -1;
  if (l.length) {
    if (used > ((shard + 1) * total) / SHARDS && shard < SHARDS - 1) {
      flush();
      shard++;
    }
    where = shard;
    used += l.length;
    data[s.num] = l.flatMap(([p, c, q, spare]) => {
      let k = index.get(p);
      if (k === undefined) {
        const [id, how] = look(p);
        index.set(p, (k = names.length));
        names.push([p, how ? (partName.get(p) ?? '') : '', id === p ? '' : id, how]);
      }
      tally[look(p)[1]] += q;
      return [k, c, spare ? -q : q];
    });
  }
  line.push([s.num, s.name.replace(/\t/g, ' '), s.year, s.theme, s.parts, where].join('\t'));
});
flush();
// LEGO element numbers: one part in one colour each, as printed in instructions and on bags
const elements = [...rows('elements')].map(([e, part, colour]) => [+e, part, colour] as const).filter(e => e[0] > 0);
elements.sort((a, b) => a[0] - b[0]);
let last = 0;
const e = gzipSync(
  elements
    .map(([n, part, colour]) => {
      const step = n - last;
      last = n;
      const [id, how] = look(part);
      return `${step}\t${part}\t${colour}\t${id === part ? '' : id}\t${how}`;
    })
    .join('\n'),
  { level: 9 },
);
writeFileSync(new URL('elements.bin', OUT), e);
bytes += e.length;
// Which parts stand for each other when a model is compared with a parts list: moulds and prints of one part, not what Rebrickable
// calls alternates, because a pin with friction and one without do different work…
const up = new Map<string, string>();
const family = (n: string): string => {
  let k = n;
  while (up.has(k)) k = up.get(k)!;
  return k;
};
const join = (a: string, b: string) => {
  const [x, y] = [family(a), family(b)];
  if (x !== y) up.set(x, y);
};
for (const [rel, child, parent] of rows('part_relationships'))
  if ('MPT'.includes(rel)) join(lib.resolve(child) ?? child, lib.resolve(parent) ?? parent);
for (const r of lib.rows) {
  const base = lib.resolve(r.id.replace(/(?<=\d[a-z]?)(p[a-z0-9]{1,4}|pr\d+)$/, ''));
  if (base && base !== r.id) join(r.id, base);
}
const kin = new Map<string, string[]>();
for (const r of lib.rows) kin.set(family(r.id), [...(kin.get(family(r.id)) ?? []), r.id]);
// …and the pieces that LDraw makes a part of. Springs are left out, because model files draw them in their own way.
const madeOf = (id: string, depth = 0): string[] => {
  const f = `${ldraw}/parts/${id}.dat`;
  if (depth > 3 || !existsSync(f)) return [];
  const t = readFileSync(f, 'utf8');
  const moved = /^0 ~Moved to (\S+)/.exec(t);
  if (moved) return madeOf(moved[1], depth + 1);
  if (/^\s*[345]\s/m.test(t)) return [];
  const refs = [...t.matchAll(/^\s*1\s+(?:\S+\s+){13}(.+?)\s*$/gm)].map(m => lib.resolve(m[1].toLowerCase().replace(/\.dat$/, '')));
  return refs.every(Boolean) ? refs.map(r => r!).filter(r => !/Spring/.test(lib.byId.get(r)!.name)) : [];
};
const made: Record<string, string[]> = {};
for (const r of lib.rows) {
  const l = [r.id, r.id + '-f1'].map(i => madeOf(i)).find(x => x.length);
  if (l && (l.length > 1 || family(l[0]) !== family(r.id))) made[r.id] = l;
}
{
  const groups = [...kin.values()].filter(g => g.length > 1);
  const z = gzipSync(JSON.stringify({ kin: groups, made }), { level: 9 });
  writeFileSync(new URL('kin.bin', OUT), z);
  bytes += z.length;
  console.log(groups.length, 'families of parts,', Object.keys(made).length, 'parts made of pieces');
}
// how long and how often each part was in official sets, for the parts database: this says which parts belong to Technic
const top = new Map(themes.map(([id, name, up]) => [id, [name, up] as const]));
const technic = (id: number): boolean => {
  for (let t = top.get(id); t; t = top.get(t[1])) if (t[0] === 'Technic' && !t[1]) return true;
  return false;
};
type Use = { first: number; last: number; sets: number; technic: number; pieces: number };
const uses = [new Map<string, Use>(), new Map<string, Use>()]; // the same shape, and only another mould of it
sets.forEach((s, i) => {
  const isTechnic = technic(s.theme);
  const seen = [new Set<string>(), new Set<string>()];
  for (const [p, , q] of lists[i]) {
    const [id, how] = look(p);
    if (how === 3) continue;
    const k = how === 2 ? 1 : 0;
    let u = uses[k].get(id);
    if (!u) uses[k].set(id, (u = { first: 9999, last: 0, sets: 0, technic: 0, pieces: 0 }));
    if (isTechnic) u.pieces += q;
    if (seen[k].has(id)) continue;
    seen[k].add(id);
    u.first = Math.min(u.first, s.year);
    u.last = Math.max(u.last, s.year);
    u.sets++;
    if (isTechnic) u.technic++;
  }
});
const facts = [...uses[0]].map(([id, u]) => [id, u.first, u.last, u.sets, u.technic, u.pieces, 0]);
for (const [id, u] of uses[1]) if (!uses[0].has(id)) facts.push([id, u.first, u.last, u.sets, u.technic, u.pieces, 1]);
// a part that moves is there twice, drawn in and out (-f1, -f2); sets list it once
const known = new Set(facts.map(f => f[0]));
for (const [id, ...u] of [...facts]) {
  const out = String(id).replace(/-f1$/, '-f2');
  if (!known.has(out) && lib.byId.has(out)) facts.push([out, ...u]);
}
facts.sort((a, b) => (a[0] < b[0] ? -1 : 1));
writeFileSync(
  new URL('../public/parts/facts.bin', import.meta.url),
  gzipSync(`Rebrickable\t${date}\n` + facts.map(f => f.join('\t')).join('\n'), { level: 9 }),
);
console.log(facts.length, 'parts with the years and number of their sets');
const head = JSON.stringify({ source: 'Rebrickable', date, themes, colours: colour });
console.log('colours:', colour.filter(c => c[2]).length, 'the same,', colour.filter(c => !c[2]).length, 'closest');
const z = gzipSync(head + '\n' + line.join('\n'), { level: 9 });
writeFileSync(new URL('sets.bin', OUT), z);
const all = tally.reduce((a, b) => a + b, 0);
console.log(
  `${sets.length} sets, ${lists.filter(l => l.length).length} with inventory, ${readdirSync(OUT).length} files, ${((bytes + z.length) / 1e6).toFixed(1)} MB (list ${(z.length / 1e3).toFixed(0)} kB)`,
);
console.log('pieces: same', pc(tally[0]), 'without print', pc(tally[1]), 'other mould', pc(tally[2]), 'not in the database', pc(tally[3]));
function pc(n: number) {
  return ((n / all) * 100).toFixed(1) + '%';
}
const t = new Map<string, number>();
sets.forEach((s, i) => {
  for (const [p, , q] of lists[i]) if (look(p)[1] === 3) t.set(p, (t.get(p) ?? 0) + q);
});
if (process.env.TOP) for (const [p, q] of [...t].sort((a, b) => b[1] - a[1]).slice(0, +process.env.TOP)) console.log(q, p, partName.get(p));
