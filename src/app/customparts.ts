/** Parts added by the user from their own LDraw files. They are marked as custom and never mixed up with verified parts. */
import type { PartDef } from '../core/parts/library.ts';
import { lib } from './studio.ts';
import { kv } from './storage.ts';
type Stored = Omit<PartDef, 'mesh' | 'lod'> & {
  mesh: { scale: number; pos: number[]; idx: number[]; edge: number[]; groups: [number, number, number][] };
};
const saved: Stored[] = [];
export function restore(l: Stored[]) {
  for (const s of l)
    if (!lib.has(s.id)) {
      saved.push(s);
      lib.addCustom({
        ...s,
        mesh: {
          scale: s.mesh.scale,
          groups: s.mesh.groups,
          pos: Int16Array.from(s.mesh.pos),
          idx: Uint32Array.from(s.mesh.idx),
          edge: Uint32Array.from(s.mesh.edge),
        },
      });
    }
}
export async function addCustomPart(d: PartDef) {
  lib.addCustom(d);
  saved.push({
    ...d,
    lod: undefined,
    mesh: { scale: d.mesh.scale, groups: d.mesh.groups, pos: [...d.mesh.pos], idx: [...d.mesh.idx], edge: [...d.mesh.edge] },
  } as Stored);
  await kv.set('custom-parts', JSON.stringify(saved));
}
