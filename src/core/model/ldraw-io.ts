/** Read and write LDraw model files (.ldr, .mpd), the common exchange format of brick CAD tools. */
import type { Brick, Group } from './model.ts';
import { mul, clean, type Mat } from '../math.ts';
import type { PartsLibrary } from '../parts/library.ts';
import { combine } from './combine.ts';
import colors from '../parts/colors.json' with { type: 'json' };

const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const solid = colors.filter(c => !('alpha' in c)).map(c => ({ code: c.code, rgb: rgb(c.hex) }));
const known = new Set(colors.map(c => c.code));
/** LDraw files name a colour by its number, or directly as 0x2RRGGBB; anything else takes the colour of the file around it. */
function colorOf(t: string, around: number): number {
  const m = /^0x[23]([0-9a-f]{6})$/i.exec(t);
  if (!m) return t !== '16' && known.has(Number(t)) ? Number(t) : around;
  const w = rgb('#' + m[1]);
  const far = (c: { rgb: number[] }) => c.rgb.reduce((s, v, i) => s + (v - w[i]) ** 2, 0);
  return solid.reduce((a, b) => (far(b) < far(a) ? b : a)).code;
}
/** Files can contain each other; these limits stop a prepared file from freezing the program. */
const MAX_LINES = 1_000_000,
  MAX_PARTS = 200_000;

export function exportLdr(bricks: Iterable<Brick>, name: string, steps?: number[][]): string {
  const safe = name.replace(/[\r\n]+/g, ' ');
  const by = new Map([...bricks].map(b => [b.id, b]));
  const line = (b: Brick) => `1 ${b.color} ${b.m.map(v => +v.toFixed(5)).join(' ')} ${b.part}.dat`;
  const out = [`0 ${safe}`, `0 Name: ${safe}.ldr`, '0 Author: Brick Universe', '0 !LDRAW_ORG Unofficial_Model', '0 BFC CERTIFY CCW'];
  if (steps?.length)
    for (const s of steps) {
      for (const i of s) {
        const b = by.get(i);
        if (b) out.push(line(b));
      }
      out.push('0 STEP');
    }
  else for (const b of by.values()) out.push(line(b));
  return out.join('\r\n') + '\r\n';
}

export interface ImportResult {
  bricks: Omit<Brick, 'id'>[];
  /** the submodels of the file, so far as they divide the model into its assemblies */ groups: Group[];
  unknown: Map<string, number>;
  name: string;
  /** the file asks for more than the limits allow, so only its beginning was read */ cut: boolean;
}
/** what the import has to know about the parts */
export type PartNames = Pick<PartsLibrary, 'resolve'> & Partial<Pick<PartsLibrary, 'wholes' | 'byId'>>;
/** shapes that parts are drawn with, not parts: cylinders, studs, subfiles. A submodel made of them is a hose or a spring drawn for this model. */
const SHAPE = /^((s|p|48|8)[\\/]|\d+-\d+\w*\.dat$|(\d+(-\d+)? - )?(stud|axle|box|rect|ring|tri|disc|npeg|peg|connect|confric)\w*\.dat$)/;
/** springs, and the cross in the middle of a joint */
const ROUND = /Spring|Universal Joint .*Cent(re|er)/;
export function importLdr(text: string, lib: PartNames): ImportResult {
  const files = new Map<string, string[]>();
  let cur: string[] = [],
    first = '';
  let name = '';
  for (const raw of text.split(/\r?\n/)) {
    const l = raw.trim();
    const f = /^0\s+FILE\s+(.+)$/i.exec(l);
    if (f) {
      cur = [];
      const k = f[1].trim().toLowerCase();
      files.set(k, cur);
      first ||= k;
      continue;
    }
    if (/^0\s+NOFILE/i.test(l)) {
      cur = [];
      continue;
    }
    if (!name && /^0\s+\S/.test(l) && !/^0\s+(!|Name|Author|BFC|STEP|\/\/)/i.test(l)) name = l.slice(2).trim();
    cur.push(l);
    if (!first) {
      first = '\0main';
      files.set(first, cur);
    }
  }
  const out: Omit<Brick, 'id'>[] = [];
  const unknown = new Map<string, number>();
  const nodes: Node[] = [{ name: '', up: -1, own: 0, all: 0 }];
  const from: number[] = [];
  const refs = new Map<string, { color: string; m: Mat; ref: string; k: string }[]>();
  for (const [key, lines] of files)
    refs.set(
      key,
      lines.flatMap(l => {
        const t = l.split(/\s+/);
        if (t[0] !== '1' || t.length < 15) return [];
        const m = t.slice(2, 14).map(Number);
        const ref = t.slice(14).join(' ');
        return m.every(Number.isFinite) ? [{ color: t[1], m, ref, k: ref.toLowerCase() }] : [];
      }),
    );
  /** A part that is written into the file itself, because it was not official then. The database has it now, or it is one unknown part. */
  const inFile = (k: string): string | 1 | undefined => {
    if (!k.endsWith('.dat')) return undefined;
    const own = k.replace(/^.*[\\/]/, '').replace(/^\d+(-\d+)? - /, '');
    const drawn = () =>
      files.get(k)!.some(l => /^[34]\s/.test(l)) || refs.get(k)!.some(r => !files.has(r.k) && !lib.resolve(r.k.replace(/^.*[\\/]/, '')));
    return lib.resolve(own) ?? (drawn() ? 1 : undefined);
  };
  let left = MAX_LINES,
    cut = false;
  const walk = (key: string, m: Mat, color: number, depth: number, node: number) => {
    if (depth > 30) return;
    let drawn = false;
    for (const { color: given, m: v, ref, k } of refs.get(key) ?? []) {
      if (!left-- || out.length >= MAX_PARTS) cut = true;
      if (cut) return;
      const c = colorOf(given, color);
      const M = mul(m, v);
      const written = files.has(k) ? inFile(k) : undefined;
      if (files.has(k) && !written) {
        nodes.push({ name: ref, up: node, own: 0, all: 0 });
        walk(k, M, c, depth + 1, nodes.length - 1);
        continue;
      }
      const id = written === 1 ? undefined : (written ?? lib.resolve(k.replace(/\\/g, '/').replace(/^.*\//, '')));
      if (id) {
        out.push({ part: id, color: c, m: clean(M) });
        from.push(node);
        nodes[node].own++;
        continue;
      }
      // a drawn hose counts once, not once for every cylinder in it
      const shape = SHAPE.test(k);
      const what = shape && nodes[node].name ? nodes[node].name : ref;
      if (!shape || !drawn) unknown.set(what, (unknown.get(what) ?? 0) + 1);
      drawn ||= shape;
    }
  };
  walk(first, [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1], 7, 0, 0);
  const groups = assemblies(nodes, from, out);
  const bricks = lib.wholes ? combine(out, lib.wholes, p => ROUND.test(lib.byId?.get(p)?.name ?? '')).bricks : out;
  return { bricks, groups, unknown, name: name || 'Imported model', cut };
}

/** one use of a submodel: what it is in, and its parts without and with those of the submodels in it */
interface Node {
  name: string;
  up: number;
  own: number;
  all: number;
}
const MOST = 24;
/**
 * Makes groups of the submodels of a file. Files are nested in any way their authors liked, so the largest submodel is taken apart
 * until none holds a third of the model or there are enough of them; submodels of a few parts stay with what they are in.
 */
function assemblies(nodes: Node[], from: number[], bricks: Omit<Brick, 'id'>[]): Group[] {
  const below: number[][] = nodes.map(() => []);
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i];
    n.all += n.own;
    if (n.up < 0) continue;
    nodes[n.up].all += n.all;
    if (n.all > 3) below[n.up].unshift(i);
  }
  const on = new Set(below[0]);
  for (;;) {
    const big = [...on].filter(i => below[i].some(j => !on.has(j))).sort((a, b) => nodes[b].all - nodes[a].all)[0];
    if (big === undefined || on.size + below[big].length > MOST || nodes[big].all < bricks.length / 3) break;
    for (const j of below[big]) on.add(j);
    // what is left in it are its own parts; as good as none need no group
    if (nodes[big].own < 4) on.delete(big);
    else below[big] = [];
  }
  if (on.size < 2) return [];
  const id = new Map([...on].map((i, k) => [i, k + 1]));
  bricks.forEach((b, k) => {
    for (let i = from[k]; i >= 0; i = nodes[i].up)
      if (id.has(i)) {
        b.g = id.get(i);
        break;
      }
  });
  const used = new Set(bricks.map(b => b.g));
  const title = (n: string) =>
    n
      .replace(/^\d{3,}(-\d+)? ?- ?/, '')
      .replace(/\.(ldr|mpd|dat|lcd)$/i, '')
      .replace(/_/g, ' ')
      .trim()
      .slice(0, 60);
  return [...id].filter(([, g]) => used.has(g)).map(([i, g]) => ({ id: g, name: title(nodes[i].name) || `Assembly ${g}` }));
}
