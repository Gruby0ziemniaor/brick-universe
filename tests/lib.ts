import { readFile } from 'node:fs/promises';
import { PartsLibrary } from '../src/core/parts/library.ts';
let p: Promise<PartsLibrary> | undefined;
/** the real parts database, loaded from disk */
export const lib = () =>
  (p ??= (async () => {
    const l = new PartsLibrary(f => readFile(new URL('../public/parts/' + f, import.meta.url)).then(b => new Uint8Array(b)));
    await l.init();
    return l;
  })());
