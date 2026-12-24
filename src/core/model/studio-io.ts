/**
 * Models saved by BrickLink Studio (.io). Such a file is a ZIP archive with LDraw files in it. Older versions of Studio locked the
 * archive with a password; those are not opened here, and the person is told how to save the model in a way that can be read.
 */
import { unzipSync } from 'fflate';
import type { PartsLibrary } from '../parts/library.ts';
import { importLdr, type ImportResult } from './ldraw-io.ts';

const LIMIT = 80_000_000;
export const isZip = (d: Uint8Array) => d[0] === 0x50 && d[1] === 0x4b && (d[2] === 3 || d[2] === 5);
/** an entry of the archive is locked when the lowest bit of its flags is set */
function locked(d: Uint8Array): boolean {
  for (let i = 0; i + 30 < d.length; i++)
    if (d[i] === 0x50 && d[i + 1] === 0x4b && d[i + 2] === 3 && d[i + 3] === 4) return (d[i + 6] & 1) === 1;
  return false;
}
export function importStudio(data: Uint8Array, lib: Pick<PartsLibrary, 'resolve'>): ImportResult {
  if (!isZip(data)) throw new Error('This is not a file saved by BrickLink Studio.');
  if (locked(data))
    throw new Error(
      'This file is locked with a password by an older Studio. Open it in Studio and save it again, or export it as LDraw (.ldr).',
    );
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(data, { filter: f => /(^|\/)model\w*\.ldr$/i.test(f.name) && f.originalSize < LIMIT });
  } catch {
    throw new Error('The file is damaged.');
  }
  // an archive can hold the model twice, once in Studio's own part numbers and once in LDraw's: the one that is understood better counts
  const all = Object.values(files).map(b => importLdr(new TextDecoder().decode(b), lib));
  const best = all.sort((a, b) => b.bricks.length - a.bricks.length)[0];
  if (!best) throw new Error('There is no model in this file.');
  return best;
}
/** whichever format a file is in */
export function importModel(name: string, data: Uint8Array, lib: Pick<PartsLibrary, 'resolve'>): ImportResult {
  return /\.io$/i.test(name) || isZip(data) ? importStudio(data, lib) : importLdr(new TextDecoder().decode(data), lib);
}
