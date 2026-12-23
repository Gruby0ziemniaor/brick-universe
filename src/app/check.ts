/** Runs the full model check in the background and keeps the last report. */
import type { Report } from '../core/analysis/report.ts';
import { app, model, onModelChange } from './studio.ts';
import type { Insight } from '../core/analysis/insight.ts';
import { checker, Stopped } from './core.ts';
import { Store } from './store.ts';
export interface CheckState {
  report: Report | null;
  /** what else is worth knowing; follows the report */ insight: Insight | null;
  version: number;
  project: string;
  running: boolean;
  progress: number;
  note: string;
  error: string;
}
export const check = new Store<CheckState>({
  report: null,
  insight: null,
  version: -1,
  project: '',
  running: false,
  progress: 0,
  note: '',
  error: '',
});
let n = 0;
export async function runCheck(): Promise<Report | null> {
  const m = model;
  const version = m.version,
    project = app.state.project?.id ?? '';
  if (check.state.report && check.state.version === version && check.state.project === project && !check.state.running)
    return check.state.report;
  const me = ++n;
  checker.stop();
  check.set({ running: true, progress: 0, note: 'Starting', error: '' });
  try {
    const report = await checker.call(
      'analyse',
      { bricks: [...m.bricks.values()].map(({ id, part, m: q }) => ({ id, part, m: q })) },
      e => me === n && check.set({ progress: e.progress, note: e.note }),
    );
    if (me !== n) return null;
    check.set({ report, insight: null, version, project, running: false });
    void more(me);
    return report;
  } catch (e) {
    if (me === n && !(e instanceof Stopped)) check.set({ running: false, error: (e as Error).message });
    else if (me === n) check.set({ running: false });
    return null;
  }
}
const tinted = () => [...model.bricks.values()].map(({ id, part, color, m, g }) => ({ id, part, color, m, g }));
let working: Promise<Insight | null> = Promise.resolve(null);
function more(me: number) {
  working = checker
    .call('insight', { bricks: tinted(), groups: model.groups })
    .then(insight => {
      if (me !== n) return null;
      check.set({ insight });
      return insight;
    })
    .catch(() => null);
  return working;
}
/** the report with everything else that can be told about the model */
export async function runInsight(): Promise<{ report: Report; insight: Insight | null } | null> {
  const report = await runCheck();
  return report && { report, insight: check.state.insight ?? (await working) };
}
onModelChange(() => {
  if (check.state.project && check.state.project !== (app.state.project?.id ?? '')) check.set({ report: null, insight: null, project: '' });
});
