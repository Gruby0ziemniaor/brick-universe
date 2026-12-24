/** The engineering report of the open model, made in the background on request. */
import { SECTIONS, VERDICT, verdict, type Engineering } from '../core/analysis/engineer.ts';
import { note } from '../core/brain/brain.ts';
import { fromFile } from '../core/project/project.ts';
import { adviser, Stopped } from './core.ts';
import { tr } from './i18n/i18n.ts';
import { saveFile } from './storage.ts';
import { Store } from './store.ts';
import { app, model, onModelChange, say } from './studio.ts';

export interface ReportState {
  result: Engineering | null;
  version: number;
  project: string;
  running: boolean;
  progress: number;
  note: string;
  error: string;
}
export const engineering = new Store<ReportState>({
  result: null,
  version: -1,
  project: '',
  running: false,
  progress: 0,
  note: '',
  error: '',
});
let n = 0;
export async function runEngineering(): Promise<Engineering | null> {
  const version = model.version,
    project = app.state.project?.id ?? '';
  const s = engineering.state;
  if (s.result && s.version === version && s.project === project && !s.running) return s.result;
  const me = ++n;
  adviser.stop();
  engineering.set({ running: true, progress: 0, note: 'Starting', error: '' });
  try {
    const result = await adviser.call(
      'engineer',
      {
        bricks: [...model.bricks.values()].map(({ id, part, m }) => ({ id, part, m })),
        technic: model.technic,
        servos: model.controls.filter(c => c.mode === 'servo').map(c => [c.brick, c.speed] as [number, number]),
        file: fromFile(app.state.project),
      },
      e => me === n && engineering.set({ progress: e.progress, note: e.note }),
    );
    if (me !== n) return null;
    engineering.set({ result, version, project, running: false });
    return result;
  } catch (e) {
    if (me === n) engineering.set({ running: false, error: e instanceof Stopped ? '' : (e as Error).message });
    return null;
  }
}
export function stopEngineering() {
  n++;
  adviser.stop();
  engineering.set({ running: false });
}
const MARK = { ok: '[OK]', info: '[i]', warn: '[!]', bad: '[X]' };
/** the report as plain text, in the language of the program */
export function reportOf(e: Engineering, name: string): string {
  const out = [`${tr('Engineering report')}: ${name}`, tr(VERDICT[verdict(e)]), ''];
  for (const [k, v] of e.figures) out.push(`${tr(k)}: ${tr(v)}`);
  for (const [s, title] of SECTIONS) {
    const l = e.checks.filter(c => c.section === s);
    if (!l.length) continue;
    out.push('', tr(title).toUpperCase());
    for (const c of l) {
      out.push(`${MARK[c.level]} ${tr(c.title)}. ${tr(c.text)}`);
      const k = c.level !== 'ok' && c.note ? note(c.note) : undefined;
      if (k) out.push(`    ${tr(k.title)}: ${tr(k.text)}`);
    }
  }
  out.push(
    '',
    tr(
      'Made by calculation and simulation. Strength of joints, motors and springs are published measurements of builders or estimates, not LEGO specifications.',
    ),
  );
  return out.join('\r\n');
}
export async function saveEngineering() {
  const e = engineering.state.result;
  if (!e) return;
  const name = app.state.project?.name ?? 'model';
  if (
    await saveFile(`${name} ${tr('Engineering report')}.txt`.replace(/[^\p{L}\p{N} ._-]+/gu, ''), reportOf(e, name), [
      { name: 'Text', extensions: ['txt'] },
    ])
  )
    say('Report saved');
}
onModelChange(() => {
  const s = engineering.state;
  if (s.project && s.project !== (app.state.project?.id ?? '')) {
    if (s.running) stopEngineering();
    engineering.set({ result: null, project: '' });
  }
});
