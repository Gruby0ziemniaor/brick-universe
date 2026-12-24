/**
 * Compiles an LDraw library plus the LDCad shadow library into the app's parts database.
 *   node scripts/build-parts.ts <ldraw dir> <shadow dir> [out dir] [earlier database]
 * Only parts whose header marks them as official LDraw parts are included. Connection points that the shadow library lacks are in
 * scripts/connectors, in its own format.
 *
 * With an earlier database (a folder with its catalog.bin and s*.bin) the new library is added to it, and saved projects keep working:
 *   - a part that was there stays as it is, with its number, shape and connectors,
 *   - unless the new library describes the same shape with more connectors; then the old ones keep their order and the others follow,
 *   - a part that the library has given another number is found under both,
 *   - files of the earlier database stay the same unless a part in them did change; new parts go into new files.
 */
import { readFileSync, existsSync, readdirSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { gunzipSync, gzipSync } from 'node:zlib';
import { cpus } from 'node:os';
import { LDrawFlattener } from '../src/core/parts/ldraw-geometry.ts';
import { oldNumbers } from './old-numbers.ts';
import { packDelta } from '../src/core/parts/codec.ts';
import { pack, physical, titleOf } from '../src/core/parts/compile.ts';

const [ldraw, shadow, out = 'public/parts', earlier] = isMainThread ? process.argv.slice(2) : (workerData.args as string[]);

const reader = (roots: string[]) => (n: string) => {
  for (const r of roots) {
    const p = r + '/' + n;
    if (existsSync(p)) return readFileSync(p, 'utf8').replace(/\r/g, '');
  }
  return undefined;
};

export interface CompiledPart {
  id: string;
  name: string;
  cat: string;
  kw: string;
  tris: number;
  size: number[];
  mass: number;
  con: { k: string; g: string; p: number[]; a: number[]; len: number; s?: unknown; grp?: string }[];
  /** bounds with studs */ box: number[];
  bin: Uint8Array;
}
/** a header and the packed arrays after it, each beginning at a multiple of four bytes */
function frame(json: unknown, chunks: Uint8Array[]): Uint8Array {
  const head = Buffer.from(JSON.stringify(json));
  const padH = (4 - ((4 + head.length) % 4)) % 4;
  const res = new Uint8Array(4 + head.length + padH + chunks.reduce((n, c) => n + c.length, 0));
  new DataView(res.buffer).setUint32(0, head.length + padH, true);
  res.set(head, 4);
  res.fill(32, 4 + head.length, 4 + head.length + padH);
  let p = 4 + head.length + padH;
  for (const c of chunks) {
    res.set(c, p);
    p += c.length;
  }
  return res;
}

function encode(json: any, arrays: { pos: number[]; idx: number[]; edge: number[] }[]): Uint8Array {
  const chunks: Uint8Array[] = [];
  let off = 0;
  const add = (u: Uint8Array) => {
    const at = off;
    chunks.push(u);
    off += u.length;
    return at;
  };
  json.m = arrays.map((a, i) => {
    return {
      ...json.m[i],
      v: a.pos.length / 3,
      i: a.idx.length,
      e: a.edge.length,
      op: add(packDelta(a.pos, 3)),
      oi: add(packDelta(a.idx, 3)),
      oe: add(packDelta(a.edge, 2)),
    };
  });
  return frame(json, chunks);
}

function compile(id: string, F: LDrawFlattener, L: LDrawFlattener): CompiledPart | null {
  const file = `${ldraw}/parts/${id}.dat`;
  const text = readFileSync(file, 'utf8').replace(/\r/g, '');
  const title = titleOf(text);
  const cat = /^0 !CATEGORY (.*)$/m.exec(text)?.[1].trim() ?? title.replace(/^[~=_|]+/, '').split(' ')[0];
  const kw = [...text.matchAll(/^0 !KEYWORDS (.*)$/gm)]
    .map(m => m[1])
    .join(', ')
    .slice(0, 160);
  const g = F.part(id + '.dat');
  if (!g.col.length) return null;
  const { bb, bd, mass, com, inertia, box } = physical(g, title, cat);
  const main = pack(g);
  const lodg = g.col.length > 500 && !/Pattern|Sticker/.test(title) ? L.part(id + '.dat') : null;
  const lod = lodg && lodg.col.length < g.col.length * 0.65 ? pack({ ...lodg, edge: [], ecol: [] }) : null;
  const meshes = lod ? [main, lod] : [main];
  const bin = encode(
    {
      id,
      bb,
      bd,
      mass,
      com,
      in: inertia,
      box,
      // balls and their sockets come from joints.json, see build-joints.ts
      con: g.con.filter(c => c.k !== 's'),
      cert: g.certified ? 1 : 0,
      m: meshes.map(m => ({ s: m.scale, g: m.groups })),
    },
    meshes,
  );
  return {
    id,
    name: title,
    cat,
    kw,
    tris: g.col.length,
    size: [0, 1, 2].map(a => Math.round((bb[a + 3] - bb[a]) * 100) / 100),
    mass,
    con: g.con.filter(c => c.k !== 's'),
    box: bb,
    bin,
  };
}

type Con = CompiledPart['con'][number];
const same = (a: Con, b: Con) =>
  a.k === b.k &&
  a.g === b.g &&
  a.grp === b.grp &&
  Math.abs(a.len - b.len) < 1 &&
  a.p.every((v, i) => Math.abs(v - b.p[i]) < 0.6) &&
  a.a.every((v, i) => Math.abs(v - b.a[i]) < 0.02) &&
  JSON.stringify(a.s) === JSON.stringify(b.s);
/** the part as it was, or with connectors that it lacked; never with fewer or other ones */
function better(old: CompiledPart, now: CompiledPart): CompiledPart {
  if (now.con.length <= old.con.length || old.box.some((v, i) => Math.abs(v - now.box[i]) > 0.6)) return old;
  const left = [...now.con];
  const first = old.con.map(c => {
    const i = left.findIndex(d => same(c, d));
    return i < 0 ? undefined : left.splice(i, 1)[0];
  });
  if (first.some(c => !c)) return old;
  const n = new DataView(now.bin.buffer, now.bin.byteOffset).getUint32(0, true);
  const j = JSON.parse(new TextDecoder().decode(now.bin.subarray(4, 4 + n)));
  j.con = [...(first as Con[]), ...left];
  return { ...now, name: old.name, cat: old.cat, kw: old.kw, con: j.con, bin: frame(j, [now.bin.subarray(4 + n)]) };
}
/** everything in a database made before */
function read(dir: string) {
  const c = JSON.parse(gunzipSync(readFileSync(`${dir}/catalog.bin`)).toString());
  const parts = new Map<string, CompiledPart>();
  const files: string[][] = [];
  const row = new Map<string, any[]>(c.rows.map((r: any[]) => [r[0], r]));
  for (const f of readdirSync(dir)) {
    if (!/^s\d+\.bin$/.test(f)) continue;
    const b = gunzipSync(readFileSync(`${dir}/${f}`));
    const n = b.readUInt32LE(0);
    const table = JSON.parse(b.subarray(4, 4 + n).toString()) as [string, number, number][];
    files[+f.slice(1, -4)] = table.map(t => t[0]);
    for (const [id, off, len] of table) {
      const bin = Uint8Array.from(b.subarray(4 + n + off, 4 + n + off + len));
      const j = JSON.parse(new TextDecoder().decode(bin.subarray(4, 4 + new DataView(bin.buffer).getUint32(0, true))));
      const [, name, cat, , size, mass, kw] = row.get(id)!;
      parts.set(id, { id, name, cat: c.cats[cat], kw, tris: 0, size, mass, con: j.con, box: j.bb, bin });
    }
  }
  return { parts, files, coreShards: c.coreShards as number, alias: c.alias as Record<string, string> };
}

if (!isMainThread) {
  const p = [`${ldraw}/parts`, `${ldraw}/p`];
  const theirs = reader([`${shadow}/parts`, `${shadow}/p`]),
    ours = reader([new URL('connectors', import.meta.url).pathname]);
  const sh = (n: string) => [theirs(n), ours(n)].filter(t => t !== undefined).join('\n') || undefined;
  const F = new LDrawFlattener(reader(p), sh);
  const L = new LDrawFlattener(reader([`${ldraw}/p/8`, ...p]), sh);
  parentPort!.on('message', (ids: string[]) => {
    parentPort!.postMessage(
      ids.map(id => {
        try {
          return compile(id, F, L);
        } catch (e) {
          return { id, err: String(e) };
        }
      }),
    );
  });
} else {
  const t0 = Date.now();
  const ids: string[] = [];
  const alias: Record<string, string> = {};
  const before = earlier ? read(earlier) : undefined;
  let unofficial = 0,
    third = 0,
    internal = 0;
  for (const f of readdirSync(`${ldraw}/parts`)) {
    if (!f.endsWith('.dat')) continue;
    const text = readFileSync(`${ldraw}/parts/${f}`, 'utf8');
    const id = f.slice(0, -4).toLowerCase();
    const title = text.slice(2, 120);
    const moved = /^~Moved to (\S+)/i.exec(title);
    const ref = /^1 .*?(\S+)\.dat\s*$/im.exec(text)?.[1];
    if (moved || title.startsWith('=')) {
      if (ref) alias[id] = ref.toLowerCase().replace(/\\/g, '/');
      continue;
    }
    if (!/^0 !LDRAW_ORG (Part|Shortcut)/m.test(text)) {
      unofficial++;
      continue;
    }
    if (/^~?\|/.test(title)) {
      third++;
      continue;
    }
    if (/Obsolete\)/i.test(title)) continue;
    if (title.startsWith('_') || title.startsWith('~_')) {
      internal++;
      continue;
    }
    ids.push(id);
  }
  if (before) {
    // a number that is only a new name for a part of the earlier database, drawn in the same place, leads to that part
    for (const id of before.parts.keys()) {
      const text = existsSync(`${ldraw}/parts/${id}.dat`) ? readFileSync(`${ldraw}/parts/${id}.dat`, 'utf8') : '';
      const to = /^0 ~Moved to/i.test(text) && /^1 \S+ 0 0 0 1 0 0 0 1 0 0 0 1 (\S+)\.dat\s*$/im.exec(text)?.[1].toLowerCase();
      if (!to || before.parts.has(to) || !ids.includes(to)) continue;
      ids.splice(ids.indexOf(to), 1);
      alias[to] = id;
    }
    for (const id of Object.keys(alias)) if (before.parts.has(id)) delete alias[id];
    Object.assign(alias, before.alias);
  }
  ids.sort();
  console.log(
    `${ids.length} official parts, ${unofficial} unofficial and ${third} third-party skipped, ${internal} colour shortcuts skipped`,
  );
  const jobs: string[][] = [];
  for (let i = 0; i < ids.length; i += 24) jobs.push(ids.slice(i, i + 24));
  const done: CompiledPart[] = [];
  const errs: string[] = [];
  let next = 0,
    finished = 0;
  const nw = Math.max(1, cpus().length);
  await new Promise<void>(res => {
    for (let w = 0; w < nw; w++) {
      const wk = new Worker(new URL(import.meta.url), { workerData: { args: [ldraw, shadow, out] } });
      const give = () => {
        if (next < jobs.length) wk.postMessage(jobs[next++]);
        else {
          void wk.terminate();
          if (++finished === nw) res();
        }
      };
      wk.on('message', (r: any[]) => {
        for (const p of r) {
          if (!p) continue;
          if (p.err) errs.push(p.id + ' ' + p.err);
          else done.push(p);
        }
        if (next % 100 < 1) console.log(next, '/', jobs.length);
        give();
      });
      wk.on('error', e => {
        throw e;
      });
      give();
    }
  });
  let improved = 0,
    added = done.length;
  if (before) {
    added = 0;
    const now = new Map(done.map(d => [d.id, d]));
    for (const d of done) if (!before.parts.has(d.id)) added++;
    done.length = 0;
    for (const [id, old] of before.parts) {
      const d = now.has(id) ? better(old, now.get(id)!) : old;
      if (d !== old) improved++;
      now.delete(id);
      done.push(d);
    }
    done.push(...now.values());
  }
  done.sort((a, b) => (a.id < b.id ? -1 : 1));
  const core = new Set(
    existsSync('scripts/core-parts.txt') ? readFileSync('scripts/core-parts.txt', 'utf8').split(/\s+/).filter(Boolean) : [],
  );
  mkdirSync(out, { recursive: true });
  for (const f of readdirSync(out)) if (/^(s\d+|catalog)\.bin$/.test(f)) rmSync(`${out}/${f}`);
  const cats = [...new Set(done.map(d => d.cat))].sort();
  const rows: any[] = [];
  let total = 0,
    shard = 0;
  let buf: CompiledPart[] = [],
    size = 0;
  const flush = () => {
    if (!buf.length) return;
    let off = 0;
    const table = buf.map(b => {
      const e = [b.id, off, b.bin.length];
      off += b.bin.length;
      return e;
    });
    const head = Buffer.from(JSON.stringify(table));
    const padH = (4 - (head.length % 4)) % 4;
    const raw = Buffer.alloc(4 + head.length + padH + off, 32);
    raw.writeUInt32LE(head.length + padH, 0);
    head.copy(raw, 4);
    let p = 4 + head.length + padH;
    for (const b of buf) {
      raw.set(b.bin, p);
      p += b.bin.length;
    }
    const gz = gzipSync(raw, { level: 9 });
    total += gz.length;
    writeFileSync(`${out}/s${shard}.bin`, gz);
    for (const b of buf) rows.push([b.id, b.name, cats.indexOf(b.cat), shard, b.size.map(v => Math.round(v)), b.mass, b.kw]);
    shard++;
    buf = [];
    size = 0;
  };
  const put = (d: CompiledPart, lim: number) => {
    while (d.bin.length % 4) d.bin = Uint8Array.from([...d.bin, 0]);
    buf.push(d);
    size += d.bin.length;
    if (size > lim) flush();
  };
  let coreShards = before?.coreShards ?? 0;
  if (before) {
    const now = new Map(done.map(d => [d.id, d]));
    for (const ids of before.files) {
      const l = ids.map(id => now.get(id)!);
      const kept = l.every(d => d === before.parts.get(d.id));
      const raw = kept && readFileSync(`${earlier}/s${shard}.bin`);
      for (const d of l) put(d, Infinity);
      const at = shard;
      flush();
      // the very same bytes, not only the same parts
      if (raw) writeFileSync(`${out}/s${at}.bin`, raw);
    }
  } else {
    for (const d of done) if (core.has(d.id)) put(d, 6e6);
    flush();
    coreShards = shard;
  }
  for (const d of done) if (before ? !before.parts.has(d.id) : !core.has(d.id)) put(d, 1.5e6);
  flush();
  const at = new Map(done.map(d => [d.id, d]));
  const here = (id: string): string | undefined => (at.has(id) ? id : alias[id] ? here(alias[id]) : undefined);
  Object.assign(
    alias,
    oldNumbers(ldraw, here, id => at.get(id)!.box),
  );
  const missing = [...core].filter(c => !done.some(d => d.id === c));
  rows.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const cat = gzipSync(
    JSON.stringify({ version: 1, source: `LDraw.org parts library, update ${newestUpdate()}`, cats, coreShards, alias, rows }),
    { level: 9 },
  );
  writeFileSync(`${out}/catalog.bin`, cat);
  console.log({
    parts: rows.length,
    added,
    improved,
    shards: shard,
    coreShards,
    MB: +(total / 1e6).toFixed(1),
    catalogKB: cat.length >> 10,
    errors: errs.slice(0, 5),
    nErr: errs.length,
    missingCore: missing,
    seconds: (Date.now() - t0) / 1000,
  });
}

/** the last update of the library that any of its files names, such as 2026-11 */
function newestUpdate(): string {
  let last = '';
  for (const f of readdirSync(`${ldraw}/parts`))
    if (f.endsWith('.dat')) {
      const u = /^0 !LDRAW_ORG .*UPDATE (\d{4}-\d\d)/m.exec(readFileSync(`${ldraw}/parts/${f}`, 'utf8').slice(0, 1200))?.[1] ?? '';
      if (u > last) last = u;
    }
  return last;
}
