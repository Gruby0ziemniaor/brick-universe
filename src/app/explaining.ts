/** ENGINEERING EXPLANATION of the open model, read off its parts in the background. */
import { fingerprint } from '../core/analysis/improve.ts';
import type { BuildPlan } from '../core/ai/plan.ts';
import type { Explanation } from '../core/engineer/explain.ts';
import { adviser, Stopped } from './core.ts';
import { app, model } from './studio.ts';
import { Store } from './store.ts';

export const explaining = new Store<{ version: number; result: Explanation | null; error: string }>({
  version: -1,
  result: null,
  error: '',
});
/** the study belongs to the model only as long as nobody has moved a part */
export const untouched = () => {
  const j = app.state.project?.job;
  return !!j?.made && j.made === fingerprint([...model.bricks.values()]);
};
export async function explainModel(): Promise<Explanation | null> {
  const version = model.version;
  if (explaining.state.version === version && explaining.state.result) return explaining.state.result;
  explaining.set({ version, result: null, error: '' });
  const j = app.state.project?.job,
    same = untouched();
  try {
    const result = await adviser.call('explain', {
      bricks: [...model.bricks.values()]
        .filter(b => !b.hide)
        .map(({ id, part, color, m, g }) => ({ id, part, color, m, ...(g === undefined ? {} : { g }) })),
      groups: structuredClone(model.groups),
      controls: structuredClone(model.controls),
      ...(same && j?.study ? { study: j.study } : {}),
      ...(same && j?.plan ? { limits: (j.plan as BuildPlan).limits } : {}),
    });
    if (explaining.state.version === version) explaining.set({ result });
    return result;
  } catch (e) {
    if (!(e instanceof Stopped) && explaining.state.version === version) explaining.set({ error: (e as Error).message });
    return null;
  }
}
