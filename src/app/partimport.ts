/** Adds an LDraw part file (.dat) chosen by the user to "My parts". */
import { gunzipSync } from 'fflate';
import { compilePart, titleOf } from '../core/parts/compile.ts';
import type { PartDef } from '../core/parts/library.ts';
import { addCustomPart } from './customparts.ts';
import { lib } from './studio.ts';
let prims: Promise<{ files: Record<string, string>; shadow: Record<string, string> }> | null = null;
const primitives = () =>
  (prims ??= fetch(new URL('parts/prims.bin', document.baseURI))
    .then(async r => {
      if (!r.ok) throw new Error('The primitive shapes could not be read.');
      const b = new Uint8Array(await r.arrayBuffer());
      return JSON.parse(new TextDecoder().decode(b[0] === 0x1f && b[1] === 0x8b ? gunzipSync(b) : b));
    })
    .catch(e => {
      prims = null;
      throw e;
    }));
const base = (n: string) => n.toLowerCase().replace(/\\/g, '/').split('/').pop()!;
/** the file no other chosen file refers to is the part; the rest are its pieces */
export function mainFile(f: { name: string; text: string }[]): number {
  const used = new Set(f.flatMap(x => [...x.text.matchAll(/^\s*1\s+(?:\S+\s+){13}(.+?)\s*$/gm)].map(m => base(m[1]))));
  const l = f.map((x, i) => ({ x, i })).filter(({ x }) => !used.has(base(x.name)));
  if (l.length !== 1)
    throw new Error(
      l.length ? 'The files hold several separate parts. Choose one part at a time.' : 'The files refer to each other in a circle.',
    );
  return l[0].i;
}
export async function importPartFile(files: { name: string; data: Uint8Array }[]): Promise<PartDef> {
  const f = files.map(x => ({
    name: x.name,
    text: new TextDecoder()
      .decode(x.data)
      .replace(/^\uFEFF/, '')
      .replace(/\r/g, ''),
  }));
  const main = f[mainFile(f)];
  const P = await primitives();
  const own = new Map(f.map(x => [base(x.name), x.text]));
  let id =
    'my-' +
    base(main.name)
      .replace(/\.dat$/, '')
      .replace(/[^a-z0-9_-]+/g, '-');
  const root = id;
  for (let i = 2; lib.has(id); i++) id = `${root}-${i}`;
  const d = compilePart(
    id,
    main.text,
    n => P.files[n] ?? own.get(base(n)),
    n => P.shadow[n],
  );
  d.name = titleOf(main.text) || base(main.name);
  await addCustomPart(d);
  return d;
}
