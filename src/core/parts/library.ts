import { gunzipSync } from 'fflate';
import { unpackDelta } from './codec.ts';
import { innerPieces } from '../connect/pieces.ts';
import { inv, type Mat, type V3 } from '../math.ts';
import type { Connector } from './ldraw-geometry.ts';
import { toEnglish } from './polish.ts';
import { roleOf, trueMass, type PartRole } from './roles.ts';

export interface MeshData {
  scale: number;
  pos: Int16Array;
  idx: Uint16Array | Uint32Array;
  edge: Uint16Array | Uint32Array;
  groups: [colour: number, start: number, count: number][];
}
export interface PartDef {
  id: string;
  name: string;
  cat: string;
  /** full bounds and bounds without studs: min xyz, max xyz in LDU */
  bb: number[];
  bd: number[];
  /** grams, centre of mass, and inertia per unit mass (LDU²) about it */
  mass: number;
  com: [number, number, number];
  inertia: [number, number, number];
  box: number[][];
  con: Connector[];
  mesh: MeshData;
  lod?: MeshData;
  certified: boolean;
  role: PartRole;
  custom?: boolean;
  /** what a part that bends or slides is made of: piston, cylinder and spring, or the two forks and the cross of a joint */
  pieces?: Piece[];
  /** this part is such a piece */ inner?: InnerPiece;
}
export interface Piece {
  def: PartDef;
  /** LDraw colour; 16 = the colour of the part itself */
  color: number;
  m: Mat;
}
export interface CatalogRow {
  id: string;
  name: string;
  cat: string;
  shard: number;
  size: [number, number, number];
  mass: number;
  kw: string;
  hidden: boolean;
  search: string;
  custom?: boolean;
  uses?: Uses;
}
/** Where official sets have this part, from Rebrickable's inventories. */
export interface Uses {
  first: number;
  last: number;
  sets: number;
  /** of these, sets of the Technic theme, and pieces in them */ technic: number;
  pieces: number;
  /** known only for another mould of the part */ mould: boolean;
}
export type Loader = (file: string) => Promise<Uint8Array>;

/** what a part is inside a joint, a shock absorber or an actuator; see connect/pieces.ts */
export interface InnerPiece {
  kind: 'fork' | 'cross' | 'tube' | 'rod' | 'screw';
  /** origin and axis of the whole part, in the frame of this piece */ at: V3;
  axis: V3;
  /** how far it can move along the axis from where the whole part is drawn */ range: [number, number];
  /** the whole parts that have it */ of: string[];
  /** in a shock absorber: how it springs. The tube alone does not tell which spring was in it; it gets the middle one of its size */
  spring?: PartDef['role']['spring'];
  /** it is the spring itself */ coil?: true;
}
/** balls, sockets and the pieces of moving parts (joints.json); see scripts/build-joints.ts */
interface Joints {
  con: Record<string, [g: 'M' | 'F', x: number, y: number, z: number, r: number, grp?: string][]>;
  split: Record<string, [part: string, color: number, m: number[]][]>;
  /** complete connector lists for parts whose own record misses some */
  fixed?: Record<string, Connector[]>;
}

const maybeGunzip = (b: Uint8Array) => (b[0] === 0x1f && b[1] === 0x8b ? gunzipSync(b) : b);

export function decodePart(bin: Uint8Array, name: string, cat: string): PartDef {
  const b = bin;
  const n = new DataView(b.buffer, b.byteOffset).getUint32(0, true);
  const j = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n)));
  const mesh = (m: any): MeshData => {
    const I = m.v > 65535 ? Uint32Array : Uint16Array;
    return {
      scale: m.s,
      groups: m.g,
      pos: unpackDelta(b, n + 4 + m.op, new Int16Array(m.v * 3), 3),
      idx: unpackDelta(b, n + 4 + m.oi, new I(m.i), 3),
      edge: unpackDelta(b, n + 4 + m.oe, new I(m.e), 2),
    };
  };
  const role = roleOf(j.id, name);
  return {
    id: j.id,
    name,
    cat,
    bb: j.bb,
    bd: j.bd,
    mass: role.motor?.mass ?? trueMass(j.id, name, j.mass),
    com: j.com,
    inertia: j.in,
    box: j.box,
    con: distinct(leaf(name, j.con)),
    certified: !!j.cert,
    mesh: mesh(j.m[0]),
    lod: j.m[1] ? mesh(j.m[1]) : undefined,
    role,
  };
}

/** hinged leaves and their frames carry the same gender in the source data; the leaf is treated as the socket side */
const leaf = (name: string, con: Connector[]) =>
  /^(Door|Window|Glass|Shutter)/.test(name) && !/Frame/.test(name) && con.some(c => c.k === 'f' && c.grp)
    ? con.map(c => (c.k === 'f' && c.grp ? { ...c, g: 'F' as const } : c))
    : con;

/** The source data sometimes describes one hole or pin twice; keep the entry that covers the other. */
export function distinct(con: Connector[]): Connector[] {
  const key = (c: Connector) => {
    const l = c.a.findIndex(v => Math.abs(v) > 0.7);
    const s = Math.sign(c.a[l]);
    const t = c.p[0] * c.a[0] + c.p[1] * c.a[1] + c.p[2] * c.a[2];
    const f = c.p.map((v, i) => Math.round((v - c.a[i] * t) * 2) + 0);
    return {
      k: `${c.k}${c.g}${c.grp ?? ''}|${c.a.map(v => Math.round(v * s * 100) + 0)}|${f}`,
      lo: s > 0 ? t : -t - c.len,
      hi: s > 0 ? t + c.len : -t,
    };
  };
  const K = con.map(c => (c.k === 'c' && c.s ? key(c) : null));
  const shape = (c: Connector) => c.s!.reduce((a, b) => (b[2] > a[2] ? b : a));
  const drop = new Set<number>();
  for (let i = 0; i < con.length; i++)
    for (let j = 0; j < con.length; j++) {
      const a = K[i],
        b = K[j];
      if (i === j || !a || !b || a.k !== b.k || drop.has(i) || drop.has(j)) continue;
      const A = shape(con[i]),
        B = shape(con[j]);
      if (A[0] !== B[0] && !(/[LR]/.test(A[0]) && /[LR]/.test(B[0]))) continue;
      if (Math.abs(A[1] - B[1]) > 0.6) continue;
      if (a.lo >= b.lo - 0.7 && a.hi <= b.hi + 0.7) drop.add(i);
    }
  return drop.size ? con.filter((_, i) => !drop.has(i)) : con;
}

/** The verified parts database. Parts are loaded in shards on demand; unknown ids are reported, never invented. */
export class PartsLibrary {
  rows: CatalogRow[] = [];
  byId = new Map<string, CatalogRow>();
  alias: Record<string, string> = {};
  source = '';
  /** date of the inventories behind `uses` */ usesDate = '';
  private defs = new Map<string, PartDef>();
  private shards = new Map<number, Promise<void>>();
  private bins = new Map<string, Uint8Array>();
  private joints: Joints = { con: {}, split: {} };
  private inner?: Map<string, InnerPiece>;
  private load: Loader;
  constructor(load: Loader) {
    this.load = load;
  }

  async init(onProgress?: (f: number) => void) {
    const [cat, joints, facts] = await Promise.all([this.load('catalog.bin'), this.load('joints.json'), this.load('facts.bin')]);
    const c = JSON.parse(new TextDecoder().decode(maybeGunzip(cat)));
    this.joints = JSON.parse(new TextDecoder().decode(joints));
    this.alias = c.alias;
    this.source = c.source;
    for (const [id, name, cat, shard, size, mass, kw] of c.rows)
      this.addRow({
        id,
        name,
        cat: c.cats[cat],
        shard,
        size,
        mass: trueMass(id, name, mass),
        kw,
        hidden: /^[~_=|]/.test(name),
        search: '',
      });
    const [line, ...uses] = new TextDecoder().decode(maybeGunzip(facts)).split('\n');
    this.usesDate = line.split('\t')[1] ?? '';
    for (const l of uses) {
      const [id, ...n] = l.split('\t');
      const [first, last, sets, technic, pieces, mould] = n.map(Number);
      const r = this.byId.get(id);
      if (r) r.uses = { first, last, sets, technic, pieces, mould: !!mould };
    }
    onProgress?.(0.4);
    for (let i = 0; i < c.coreShards; i++) {
      await this.loadShard(i);
      onProgress?.(0.4 + (0.6 * (i + 1)) / c.coreShards);
    }
  }
  private addRow(r: CatalogRow) {
    r.search = `${r.id} ${r.name} ${r.cat} ${r.kw}`.toLowerCase().replace(/\s+/g, ' ');
    this.rows.push(r);
    this.byId.set(r.id, r);
  }

  /** Canonical id for a possibly renamed part, or undefined when the part is not in the database. */
  resolve(id: string): string | undefined {
    let k = id.toLowerCase().replace(/\.dat$/, '');
    for (let i = 0; i < 6 && !this.byId.has(k) && this.alias[k]; i++) k = this.alias[k];
    return this.byId.has(k) ? k : undefined;
  }
  has(id: string) {
    return this.resolve(id) !== undefined;
  }
  /** parts that bend or slide, with the pieces they are made of */
  get wholes(): Joints['split'] {
    return this.joints.split;
  }
  get(id: string): PartDef | undefined {
    const k = this.resolve(id);
    if (!k) return undefined;
    let d = this.defs.get(k);
    if (d) return d;
    const bin = this.bins.get(k);
    if (!bin) return undefined;
    const split = this.joints.split[k];
    const pieces = split?.map(([part, color, m]) => ({ def: this.get(part), color, m }));
    if (pieces?.some(p => !p.def)) return undefined; // its pieces are still to be loaded, see ensure()
    const row = this.byId.get(k)!;
    d = decodePart(bin, row.name, row.cat);
    if (this.joints.fixed?.[k]) d.con = this.joints.fixed[k];
    // added after the others, so that the numbers of the older connectors stay as they are
    for (const [g, x, y, z, r, grp] of this.joints.con[k] ?? [])
      d.con.push({ k: 's', g, p: [x, y, z] as V3, a: [0, 1, 0], x: [1, 0, 0], len: 0, r, ...(grp ? { grp } : {}) });
    if (pieces) d.pieces = pieces as Piece[];
    this.inner ??= innerPieces(
      this.joints.split,
      id => (this.byId.has(id) ? roleOf(id, this.byId.get(id)!.name) : undefined),
      id => this.byId.get(id)?.name ?? '',
      inv,
    );
    if (this.inner.has(k)) d.inner = this.inner.get(k);
    this.bins.delete(k);
    this.defs.set(k, d);
    return d;
  }
  must(id: string): PartDef {
    const d = this.get(id);
    if (!d) throw new Error(`Part ${id} is not ${this.has(id) ? 'loaded' : 'in the verified parts database'}`);
    return d;
  }

  private loadShard(i: number) {
    let p = this.shards.get(i);
    if (!p) {
      p = this.load(`s${i}.bin`).then(raw => {
        const b = maybeGunzip(raw);
        const n = new DataView(b.buffer, b.byteOffset).getUint32(0, true);
        const table = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))) as [string, number, number][];
        for (const [id, off, len] of table) if (!this.defs.has(id)) this.bins.set(id, b.slice(4 + n + off, 4 + n + off + len));
      });
      p.catch(() => this.shards.delete(i)); // allow a retry after a failed load
      this.shards.set(i, p);
    }
    return p;
  }
  /** Load every listed part. Returns the ids that do not exist in the database. */
  async ensure(ids: Iterable<string>): Promise<string[]> {
    const missing: string[] = [];
    const need = new Set<number>();
    const all = new Set(ids);
    for (const id of all) {
      const k = this.resolve(id);
      if (k) for (const [part] of this.joints.split[k] ?? []) all.add(part);
      if (!k) missing.push(id);
      else if (!this.defs.has(k) && !this.bins.has(k)) need.add(this.byId.get(k)!.shard);
    }
    await Promise.all([...need].map(s => this.loadShard(s)));
    return missing;
  }
  addCustom(d: PartDef) {
    if (this.byId.has(d.id)) throw new Error(`Part ${d.id} already exists`);
    d.custom = true;
    this.defs.set(d.id, d);
    this.addRow({
      id: d.id,
      name: d.name,
      cat: 'My parts',
      shard: -1,
      size: [0, 1, 2].map(a => Math.round(d.bb[a + 3] - d.bb[a])) as [number, number, number],
      mass: d.mass,
      kw: 'custom',
      hidden: false,
      search: '',
      custom: true,
    });
  }
  search(q: string, cat?: string, limit = 400): CatalogRow[] {
    const typed = q
      .toLowerCase()
      .replace(/(\d)\s*x\s*(?=\d)/g, '$1 x ')
      .split(/\s+/)
      .filter(Boolean);
    const terms = toEnglish(typed);
    const phrase = terms.join(' ');
    const out: [number, CatalogRow][] = [];
    for (const r of this.rows) {
      if (r.hidden || (cat && r.cat !== cat)) continue;
      if (!terms.every(t => r.search.includes(t))) continue;
      const printed = /p[0-9a-z]{2,}$/.test(r.id) || /Pattern|Sticker/.test(r.name);
      let s = printed ? 50 : 0;
      if (/^(Duplo|Modulex|Quatro|Primo|Fabuland)/.test(r.name) && !/duplo|modulex|quatro|primo|fabuland/i.test(q)) s += 40;
      const nm = r.name.toLowerCase().replace(/\s+/g, ' ');
      const words = nm.split(/[ ,()]+/);
      if (r.id === q.toLowerCase()) s -= 200;
      if (terms[0] && words[0].startsWith(terms[0])) s -= 20;
      // a whole word counts more than a piece of one: "4" is meant by 2 x 4, not by 24, and a motor is no motorcycle
      s += terms.filter(t => !words.includes(t)).length * 15;
      if (nm === phrase) s -= 100;
      else if (terms.length > 1 && (nm + ' ').startsWith(phrase + ' ')) s -= 40;
      s += Math.min(r.name.length, 80) / 4;
      out.push([s, r]);
    }
    out.sort((a, b) => a[0] - b[0] || (a[1].name < b[1].name ? -1 : 1));
    return out.slice(0, limit).map(o => o[1]);
  }
}
