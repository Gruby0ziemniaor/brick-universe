/** Improvements the program proposes. They are tried on a copy; the model itself changes only when a person says so. */
import type { Improvement, Improvements } from '../core/analysis/improve.ts';
import { adviser, Stopped } from './core.ts';
import { app, lib, model, onModelChange, refs, say, technicPart } from './studio.ts';
import { Store } from './store.ts';

export interface BetterState {
  result: Improvements | null;
  version: number;
  project: string;
  running: boolean;
  progress: number;
  note: string;
  error: string;
  /** the proposal on show in the 3D view, and which of the two versions is seen */
  open: number;
  side: 'now' | 'new';
}
export const better = new Store<BetterState>({
  result: null,
  version: -1,
  project: '',
  running: false,
  progress: 0,
  note: '',
  error: '',
  open: -1,
  side: 'now',
});
let n = 0;
export async function findImprovements(): Promise<Improvements | null> {
  const version = model.version,
    project = app.state.project?.id ?? '';
  const s = better.state;
  if (s.result && s.version === version && s.project === project && !s.running) return s.result;
  const me = ++n;
  look(-1);
  adviser.stop();
  better.set({ running: true, progress: 0, note: 'Starting', error: '', result: null });
  try {
    const bricks = [...model.bricks.values()].map(({ id, part, color, m, g }) => ({ id, part, color, m, g }));
    const result = await adviser.call('improve', { bricks }, e => me === n && better.set({ progress: e.progress, note: e.note }));
    if (me !== n) return null;
    // proposals that would bring in other parts have no place in a model of LEGO Technic only
    if (model.technic) result.list = result.list.filter(p => p.add.every(b => technicPart(b.part)));
    better.set({ result, version, project, running: false });
    return result;
  } catch (e) {
    if (me === n) better.set({ running: false, error: e instanceof Stopped ? '' : (e as Error).message });
    return null;
  }
}
export function stopImproving() {
  n++;
  adviser.stop();
  better.set({ running: false });
}
/** shows a proposal beside the original: the same view, one version or the other */
export function look(i: number, side: BetterState['side'] = 'new') {
  const was = better.state.open;
  const p = better.state.result?.list[i];
  if (!p || better.state.version !== model.version) {
    if (was >= 0) {
      refs.editor?.preview(null);
      refs.editor?.clearErrors();
    }
    better.set({ open: -1, side: 'now' });
    return;
  }
  better.set({ open: i, side });
  if (side === 'now') {
    refs.editor?.preview(null);
    refs.editor?.showErrors(p.ids);
    return;
  }
  const gone = new Set(p.remove);
  void lib.ensure(p.add.map(b => b.part)).then(() => {
    if (better.state.open === i && better.state.side === 'new')
      refs.editor?.preview([...[...model.bricks.values()].filter(b => !gone.has(b.id)), ...p.add], p.add);
  });
}
/** the one place where a proposal changes the model: one step that can be undone */
export async function accept(p: Improvement) {
  if (better.state.version !== model.version) return false;
  await lib.ensure(p.add.map(b => b.part));
  look(-1);
  let id = model.nextId;
  const added = p.add.map(b => ({ ...b, m: [...b.m], id: id++ }));
  model.nextId = id;
  model.commit({ removed: p.remove.flatMap(i => model.bricks.get(i) ?? []), added, label: p.title });
  say(`${p.title}: done. Undo brings the original back.`);
  return true;
}
onModelChange(() => {
  const s = better.state;
  if (s.open >= 0 && s.version !== model.version) look(-1);
  if (s.project && s.project !== (app.state.project?.id ?? '')) {
    stopImproving();
    better.set({ result: null, project: '', open: -1 });
  }
});
