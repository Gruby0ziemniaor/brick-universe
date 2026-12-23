/**
 * Where the files of the parts database come from: one file each in the desktop program,
 * a few large JSON packs in the web edition (made by scripts/build-web.mjs).
 */
type Pack = Record<string, string>;
const bytes = (base64: string) => {
  const s = atob(base64);
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b;
};
export function partsSource(base: string) {
  const read = async (f: string) => {
    const r = await fetch(new URL('parts/' + f, base));
    if (!r.ok) throw new Error(`Could not read the parts database (${f})`);
    return r;
  };
  if (import.meta.env.MODE !== 'web') return async (f: string) => new Uint8Array(await (await read(f)).arrayBuffer());

  const open = new Map<string, Promise<Pack>>();
  const json = (f: string, keep: number) => {
    let p = open.get(f);
    if (!p) {
      p = read(f).then(r => r.json() as Promise<Pack>);
      open.set(f, p);
      // the library keeps what it needs, so a pack is let go after a while; a failed one is asked for again
      p.then(
        () => keep && setTimeout(() => open.delete(f), keep),
        () => open.delete(f),
      );
    }
    return p;
  };
  return async (f: string) => {
    const pack = (await json('packs.json', 0))[f];
    const data = pack && (await json(pack, 30_000))[f];
    if (!data) throw new Error(`Could not read the parts database (${f})`);
    return bytes(data);
  };
}
