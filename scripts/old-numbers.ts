/**
 * Numbers that the LDraw library keeps only for old files: obsolete parts, and parts "in one colour" with their element number.
 * Each leads to the part that took its place, when that part is drawn in the same place, so that files with these numbers open whole.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { LDrawFlattener } from '../src/core/parts/ldraw-geometry.ts';

const ONE = /^\s*1\s+\S+\s+0 0 0 1 0 0 0 1 0 0 0 1 (\S+)\.dat\s*$/gm;
export function oldNumbers(
  ldraw: string,
  resolve: (id: string) => string | undefined,
  bounds: (id: string) => number[],
): Record<string, string> {
  const out: Record<string, string> = {};
  const F = new LDrawFlattener((n: string) => {
    const f = [`${ldraw}/parts/${n}`, `${ldraw}/p/${n}`].find(x => existsSync(x));
    return f && readFileSync(f, 'utf8');
  });
  const box = (id: string) => {
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    const { tri } = F.part(id + '.dat');
    for (let i = 0; i < tri.length; i++) {
      b[i % 3] = Math.min(b[i % 3], tri[i]);
      b[(i % 3) + 3] = Math.max(b[(i % 3) + 3], tri[i]);
    }
    return b;
  };
  for (const f of readdirSync(`${ldraw}/parts`)) {
    if (!f.endsWith('.dat')) continue;
    const id = f.slice(0, -4).toLowerCase();
    const text = readFileSync(`${ldraw}/parts/${f}`, 'utf8');
    const title = text.slice(2, text.search(/\r?\n/));
    if (!/\(Obsolete\)|^~?_/.test(title) || /^~Moved/i.test(title) || resolve(id)) continue;
    const drawn = /^\s*[345]\s/m.test(text) || (text.match(/^\s*1\s/gm) ?? []).length !== 1;
    const only = drawn ? undefined : [...text.matchAll(ONE)][0]?.[1].toLowerCase();
    if (only && resolve(only)) {
      out[id] = resolve(only)!;
      continue;
    }
    // named by the library itself, or the first of the kinds into which the number was split
    const named = /^0 !HELP .*use (\S+?)(?:\.dat)? instead/im.exec(text)?.[1].toLowerCase();
    const to = [named, id + 'a', id + 'b'].map(x => x && resolve(x)).find(Boolean);
    if (!to) continue;
    const a = box(id),
      b = bounds(to);
    if (a.every((v, i) => Math.abs(v - b[i]) < 2)) out[id] = to;
  }
  return out;
}
