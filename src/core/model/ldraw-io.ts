/** Read and write LDraw model files (.ldr, .mpd), the common exchange format of brick CAD tools. */
import type { Brick } from './model.ts';
import { mul, clean, type Mat } from '../math.ts';
import type { PartsLibrary } from '../parts/library.ts';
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
  unknown: Map<string, number>;
  name: string;
  /** the file asks for more than the limits allow, so only its beginning was read */ cut: boolean;
}
export function importLdr(text: string, lib: Pick<PartsLibrary, 'resolve'>): ImportResult {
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
  let left = MAX_LINES,
    cut = false;
  const walk = (key: string, m: Mat, color: number, depth: number) => {
    if (depth > 30) return;
    for (const { color: given, m: v, ref, k } of refs.get(key) ?? []) {
      if (!left-- || out.length >= MAX_PARTS) cut = true;
      if (cut) return;
      const c = colorOf(given, color);
      const M = mul(m, v);
      if (files.has(k)) {
        walk(k, M, c, depth + 1);
        continue;
      }
      const id = lib.resolve(k.replace(/\\/g, '/').replace(/^.*\//, ''));
      if (id) out.push({ part: id, color: c, m: clean(M) });
      else unknown.set(ref, (unknown.get(ref) ?? 0) + 1);
    }
  };
  walk(first, [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1], 7, 0);
  return { bricks: out, unknown, name: name || 'Imported model', cut };
}
