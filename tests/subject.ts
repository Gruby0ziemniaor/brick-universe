import type { PartsLibrary } from '../src/core/parts/library.ts';
import { planOffline } from '../src/core/ai/plan.ts';
import { designOf } from '../src/core/ai/technicplan.ts';
import { finishTechnic, technicDesign } from '../src/core/ai/machinery.ts';
import { bindControl } from '../src/core/model/model.ts';
import { findConnections } from '../src/core/connect/connect.ts';
import type { Subject } from '../src/core/engineer/trials.ts';

/** a model from a sentence, ready for the trials of the engineers */
export async function subjectOf(L: PartsLibrary, text: string): Promise<Subject> {
  const p = planOffline(text, 1, true);
  const k = await finishTechnic(technicDesign(p), L);
  const ps = k.items.map((b, id) => ({ id, def: L.must(b.part), m: b.m }));
  const out = new Set(k.groups.filter(g => /Output shaft/.test(g.name)).map(g => g.id));
  return {
    ps,
    cs: findConnections(ps),
    controls: k.controls.map(c => bindControl(c, i => i)),
    design: designOf(p),
    ...(out.size ? { output: new Set(k.items.flatMap((b, i) => (b.g !== undefined && out.has(b.g) ? [i] : []))) } : {}),
  };
}
