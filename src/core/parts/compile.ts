/** Turns LDraw source files into a part with mesh, mass, collision boxes and connection points. Used for the shipped library and for parts people add. */
import { LDrawFlattener, type FlatGeometry } from './ldraw-geometry.ts';
import { inferSockets } from './infer.ts';
import { voxelize, massProps, collisionBoxes, bounds } from './solid.ts';
import { distinct, type MeshData, type PartDef } from './library.ts';
import { roleOf } from './roles.ts';

export function pack(g: FlatGeometry) {
  // vertices are deduplicated on a 0.02 LDU grid and stored as int16
  let max = 1;
  for (const v of g.tri) max = Math.max(max, Math.abs(v));
  for (const v of g.edge) max = Math.max(max, Math.abs(v));
  const scale = Math.max(max / 32000, 0.01);
  const map = new Map<string, number>();
  const pos: number[] = [];
  const vid = (x: number, y: number, z: number) => {
    const a = Math.round(x / scale),
      b = Math.round(y / scale),
      c = Math.round(z / scale);
    const k = a + ',' + b + ',' + c;
    let i = map.get(k);
    if (i === undefined) {
      i = map.size;
      map.set(k, i);
      pos.push(a, b, c);
    }
    return i;
  };
  const by = new Map<number, number[]>();
  for (let t = 0; t < g.col.length; t++) {
    const o = t * 9;
    const a = vid(g.tri[o], g.tri[o + 1], g.tri[o + 2]),
      b = vid(g.tri[o + 3], g.tri[o + 4], g.tri[o + 5]),
      c = vid(g.tri[o + 6], g.tri[o + 7], g.tri[o + 8]);
    if (a === b || b === c || a === c) continue;
    let l = by.get(g.col[t]);
    if (!l) by.set(g.col[t], (l = []));
    l.push(a, b, c);
  }
  const seen = new Set<string>();
  const edge: number[] = [];
  for (let e = 0; e < g.ecol.length; e++) {
    const o = e * 6;
    const a = vid(g.edge[o], g.edge[o + 1], g.edge[o + 2]),
      b = vid(g.edge[o + 3], g.edge[o + 4], g.edge[o + 5]);
    const k = a < b ? a + ',' + b : b + ',' + a;
    if (a !== b && !seen.has(k)) {
      seen.add(k);
      edge.push(a, b);
    }
  }
  const idx: number[] = [];
  const groups: [number, number, number][] = [];
  for (const [c, l] of [...by].sort((a, b) => (a[0] === 16 ? -1 : b[0] === 16 ? 1 : a[0] - b[0]))) {
    groups.push([c, idx.length, l.length]);
    for (const v of l) idx.push(v);
  }
  return { scale, pos, idx, edge, groups };
}
export const RUBBER = /^(Tyre|Hose|Rubber)|Rubber Belt|Chain Tread/;
const r2 = (v: number) => Math.round(v * 100) / 100;
/** solid, mass, boxes and connection points of a flattened part */
export function physical(g: FlatGeometry, title: string, cat: string) {
  const hasBody = g.stud.some(s => !s);
  const vox = voxelize(g.tri, g.certified, 2);
  const mp = massProps(vox);
  const bb = bounds(g.tri),
    body = hasBody ? bounds(g.tri, g.stud) : bb;
  const box = collisionBoxes(hasBody ? voxelize(g.tri, g.certified, 2, 150000, g.stud) : vox);
  if (g.certified) g.con.push(...inferSockets(cat, g.con, [...body.lo, ...body.hi], vox));
  // 1 LDU = 0.04 cm. ABS 1.05 g/cm3; tyre rubber (SEBS) about 1.1
  const mass = Math.round(mp.volume * 6.4e-5 * (RUBBER.test(title) ? 1.1 : 1.05) * 1000) / 1000;
  return {
    bb: [...bb.lo, ...bb.hi].map(r2),
    bd: [...body.lo, ...body.hi].map(r2),
    mass,
    com: mp.com.map(r2) as [number, number, number],
    inertia: mp.inertia.map(v => Math.round(v)) as [number, number, number],
    box,
    con: g.con,
  };
}
export const titleOf = (text: string) =>
  text
    .slice(2, text.indexOf('\n') < 0 ? undefined : text.indexOf('\n'))
    .trim()
    .replace(/\s+/g, ' ');
const LIMIT = 400_000;
/** compiles a part from its text; `source` finds the files it refers to, `shadow` their connection data */
export function compilePart(
  id: string,
  text: string,
  source: (n: string) => string | undefined,
  shadow: (n: string) => string | undefined,
): PartDef {
  const clean = text.replace(/\r/g, '');
  const lines = clean.split('\n').filter(l => l.trim());
  if (!lines.length || lines.some(l => /^\s*\d/.test(l) === false)) throw new Error('This is not an LDraw file.');
  if (!lines.some(l => /^\s*[1-5]\s/.test(l))) throw new Error('The file has no shape in it.');
  const missing = new Set<string>();
  let size = 0;
  const F = new LDrawFlattener(n => {
    if (n === '~self') return clean;
    const t = source(n);
    if (t === undefined) missing.add(n);
    else if ((size += t.length) > 40e6) throw new Error('The part is too large.');
    return t;
  }, shadow);
  const g = F.part('~self');
  if (missing.size) {
    const l = [...missing];
    throw new Error(
      `It needs ${l.length === 1 ? 'a file that is' : 'files that are'} missing: ${l.slice(0, 5).join(', ')}${l.length > 5 ? ` and ${l.length - 5} more` : ''}. Select ${l.length === 1 ? 'it' : 'them'} together with the part.`,
    );
  }
  if (!g.col.length) throw new Error('The file has no surfaces.');
  if (g.col.length > LIMIT)
    throw new Error(`It has ${g.col.length.toLocaleString('en')} triangles; the limit is ${LIMIT.toLocaleString('en')}.`);
  if (![...g.tri].every(Number.isFinite)) throw new Error('It contains coordinates that are not numbers.');
  const name = titleOf(clean) || id;
  const cat = /^0 !CATEGORY (.*)$/m.exec(clean)?.[1].trim() ?? name.replace(/^[~=_|]+/, '').split(' ')[0];
  const p = physical(g, name, cat);
  const m = pack(g);
  const I = m.pos.length / 3 > 65535 ? Uint32Array : Uint16Array;
  const mesh: MeshData = { scale: m.scale, groups: m.groups, pos: Int16Array.from(m.pos), idx: I.from(m.idx), edge: I.from(m.edge) };
  const role = roleOf('', name);
  return {
    id,
    name,
    cat: 'My parts',
    bb: p.bb,
    bd: p.bd,
    mass: Math.max(0.005, p.mass),
    com: p.com,
    inertia: p.inertia,
    box: p.box,
    con: distinct(p.con),
    mesh,
    certified: g.certified,
    role,
    custom: true,
  };
}
