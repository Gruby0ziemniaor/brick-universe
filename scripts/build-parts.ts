/**
 * Compiles an LDraw library plus the LDCad shadow library into the app's parts database.
 *   node scripts/build-parts.ts <ldraw dir> <shadow dir> [out dir]
 * Only parts whose header marks them as official LDraw parts are included.
 */
import { readFileSync, existsSync, readdirSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { gzipSync } from 'node:zlib';
import { cpus } from 'node:os';
import { LDrawFlattener } from '../src/core/parts/ldraw-geometry.ts';
import { packDelta } from '../src/core/parts/codec.ts';
import { pack, physical, titleOf } from '../src/core/parts/compile.ts';

const [ldraw, shadow, out = 'public/parts'] = isMainThread ? process.argv.slice(2) : (workerData.args as string[]);

const reader = (roots: string[]) => (n: string) => {
  for (const r of roots) {
    const p = r + '/' + n;
    if (existsSync(p)) return readFileSync(p, 'latin1').replace(/\r/g, '');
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
  bin: Uint8Array;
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
  const head = Buffer.from(JSON.stringify(json));
  const padH = (4 - ((4 + head.length) % 4)) % 4;
  const res = new Uint8Array(4 + head.length + padH + off);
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

function compile(id: string, F: LDrawFlattener, L: LDrawFlattener): CompiledPart | null {
  const file = `${ldraw}/parts/${id}.dat`;
  const text = readFileSync(file, 'latin1').replace(/\r/g, '');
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
      con: g.con,
      cert: g.certified ? 1 : 0,
      m: meshes.map(m => ({ s: m.scale, g: m.groups })),
    },
    meshes,
  );
  return { id, name: title, cat, kw, tris: g.col.length, size: [0, 1, 2].map(a => Math.round((bb[a + 3] - bb[a]) * 100) / 100), mass, bin };
}

if (!isMainThread) {
  const p = [`${ldraw}/parts`, `${ldraw}/p`];
  const sh = reader([`${shadow}/parts`, `${shadow}/p`]);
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
  let unofficial = 0,
    third = 0,
    internal = 0;
  for (const f of readdirSync(`${ldraw}/parts`)) {
    if (!f.endsWith('.dat')) continue;
    const text = readFileSync(`${ldraw}/parts/${f}`, 'latin1');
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
  for (const d of done) if (core.has(d.id)) put(d, 6e6);
  flush();
  const coreShards = shard;
  for (const d of done) if (!core.has(d.id)) put(d, 1.5e6);
  flush();
  const missing = [...core].filter(c => !done.some(d => d.id === c));
  rows.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const cat = gzipSync(
    JSON.stringify({ version: 1, source: 'LDraw.org parts library, updates 2022-06 and earlier', cats, coreShards, alias, rows }),
    { level: 9 },
  );
  writeFileSync(`${out}/catalog.bin`, cat);
  console.log({
    parts: rows.length,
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
