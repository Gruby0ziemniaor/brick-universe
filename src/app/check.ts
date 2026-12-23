/** Runs the full model check in the background and keeps the last report. */
import type { Report } from '../core/analysis/report.ts';
import { app, model, onModelChange } from './studio.ts';
import { checker, Stopped } from './core.ts';
import { Store } from './store.ts';
export interface CheckState {
  report: Report | null;
  version: number;
  project: string;
  running: boolean;
  progress: number;
  note: string;
  error: string;
}
export const check = new Store<CheckState>({ report: null, version: -1, project: '', running: false, progress: 0, note: '', error: '' });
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
    check.set({ report, version, project, running: false });
    return report;
  } catch (e) {
    if (me === n && !(e instanceof Stopped)) check.set({ running: false, error: (e as Error).message });
    else if (me === n) check.set({ running: false });
    return null;
  }
}
onModelChange(() => {
  if (check.state.project && check.state.project !== (app.state.project?.id ?? '')) check.set({ report: null, project: '' });
});
