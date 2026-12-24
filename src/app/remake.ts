/** Changing a finished model from words: the original stays as it is, the changed version becomes a project of its own. */
import { modifyPlan, type BuildPlan } from '../core/ai/plan.ts';
import { designOf, nextBody } from '../core/ai/technicplan.ts';
import { fingerprint, type Item } from '../core/analysis/improve.ts';
import { lessonsOf } from '../core/brain/lessons.ts';
import { fromFile, type Origin } from '../core/project/project.ts';
import { readChanges, type Change } from '../core/rebuild/changes.ts';
import { stagesOf } from './ai.ts';
import { adviser, Stopped } from './core.ts';
import { tr } from './i18n/i18n.ts';
import { learn, openNotes, teamNotes } from './notes.ts';
import { Store } from './store.ts';
import { app, create, model, open, refs, save, say, settle, store } from './studio.ts';

export interface RemakeState {
  running: boolean;
  progress: number;
  note: string;
  error: string;
  /** the original is shown in place of the changed version */ original: boolean;
}
export const remaking = new Store<RemakeState>({ running: false, progress: 0, note: '', error: '', original: false });
export const REMAKES = [
  'Make the wheelbase 2 modules longer',
  'Turn it into an off-road vehicle',
  'Add four-wheel drive',
  'More ground clearance',
  'Harder suspension',
  'A stronger motor',
  'Reinforce the frame',
  'Another body',
];
export const UNREAD =
  'I could not tell what to change. I can change the wheelbase, the wheels, the ground clearance, the springs, the motor, the gears and the strength of the frame. In models designed here also the drive, the suspension, the body and the colours.';

/** what is done by a new design and what by exchanging parts */
export function route(
  text: string,
  plan: BuildPlan | undefined,
): { plan: BuildPlan | null; words: string[]; limits: string[]; changes: Change[] } {
  const changes = readChanges(text);
  if (!plan) return { plan: null, words: [], limits: [], changes };
  const m = modifyPlan(plan, text);
  const body = changes.some(c => c.kind === 'design' && c.what === 'body');
  if (body && !m.changes.some(c => c.startsWith('Style'))) {
    const s = nextBody(m.plan);
    m.changes.push(s);
  }
  const parts = /shock absorbers|^(Drive|Suspension|Steering|Motor):|^With (offroad|torque|fast)$/;
  const design = changes.some(c => c.kind === 'design') || m.changes.some(c => !parts.test(c));
  if (!design || !m.changes.length) return { plan: null, words: [], limits: [], changes };
  const style = m.plan.style !== plan.style || m.plan.wheels !== plan.wheels;
  const spring = (p: BuildPlan) => p.features.filter(f => f === 'soft' || f === 'hard').join();
  return {
    plan: m.plan,
    // a stronger motor or another gear is an exchange of parts, and it reports for itself
    words: m.changes.filter(c => !/^With (torque|fast)$/.test(c) || !changes.some(x => x.kind === 'motor' || x.kind === 'gears')),
    limits: m.plan.limits.filter(
      l => !plan.limits.includes(l) && !(changes.some(c => c.kind === 'wheelbase') && l.startsWith('The size of this kind')),
    ),
    changes: changes.filter(c =>
      c.kind === 'design' ? false : c.kind === 'wheels' ? !style : c.kind === 'springs' ? spring(m.plan) === spring(plan) : true,
    ),
  };
}
let n = 0;
export async function remake(text: string): Promise<Origin | null> {
  const wish = text.trim(),
    project = app.state.project;
  if (!wish || !project || !model.bricks.size) return null;
  showOriginal(false);
  const job = project.job;
  const r = route(wish, job?.state === 'done' ? (job.plan as BuildPlan) : undefined);
  if (!r.plan && !r.changes.length) {
    remaking.set({ error: UNREAD });
    return null;
  }
  const me = ++n;
  adviser.stop();
  remaking.set({ running: true, progress: 0, note: 'Starting', error: '' });
  try {
    await openNotes().catch(() => {});
    const bricks = [...model.bricks.values()].map(({ id, part, color, m, g }) => ({
      id,
      part,
      color,
      m,
      ...(g === undefined ? {} : { g }),
    }));
    const groups = structuredClone(model.groups),
      controls = structuredClone(model.controls),
      technic = model.technic;
    // parts moved by hand are not in the plan the new design starts from
    const edited = !!r.plan && !!job?.made && job.made !== fingerprint(bricks);
    const x = await adviser.call(
      'remake',
      {
        bricks,
        technic,
        servos: controls.filter(c => c.mode === 'servo').map(c => [c.brick, c.speed] as [number, number]),
        changes: r.changes,
        plan: r.plan,
        words: r.words,
        file: fromFile(project),
        trials: app.state.settings.tryOut,
        notes: teamNotes(),
      },
      e => me === n && remaking.set({ progress: e.progress, note: e.note }),
    );
    if (me !== n) return null;
    const { items, steps, built, plan, study, ...rest } = x;
    for (const l of r.limits) steps.push({ title: 'Not possible', done: false, text: l });
    if (edited)
      steps.push({
        title: 'Changes made by hand',
        done: false,
        text: 'This version was designed again from its description, so parts you had changed by hand are not in it. The original keeps them.',
      });
    remaking.set({ running: false });
    const origin: Origin = { id: project.id, name: project.name, wish, steps, ...rest };
    if (!steps.some(s => s.done)) {
      // nothing changed, so there is no second version to keep
      remaking.set({ error: steps.map(s => `${tr(s.title)}: ${tr(s.text)}`).join('\n') });
      return null;
    }
    const l = settle(items as Item[]);
    const p = await create(`${project.name} ${tr('(changed)')}`, project.folder, {
      bricks: l,
      groups: built?.groups ?? groups,
      controls: built?.controls ?? controls,
      nextId: Math.max(0, ...l.map(b => b.id)) + 1,
      ...(technic || r.plan?.technic ? { technic: true } : {}),
    });
    p.origin = origin;
    // a design from a plan has no loose pieces of somebody else's file
    if (!r.plan && fromFile(project)) p.file = true;
    if (plan && study) void learn(lessonsOf(designOf(plan), study)).catch(() => {});
    if (plan && !r.changes.length)
      p.job = {
        prompt: job!.prompt,
        plan,
        seed: plan.seed,
        stage: stagesOf(plan).length - 1,
        state: 'done',
        log: [],
        updated: Date.now(),
        made: fingerprint(l),
        study,
      };
    app.set({ project: p, tab: 'ai' });
    await save(true);
    say('The changed version is a project of its own. The original stays as it was.');
    return origin;
  } catch (e) {
    if (me === n) remaking.set({ running: false, error: e instanceof Stopped ? '' : (e as Error).message });
    return null;
  }
}
export function stopRemaking() {
  n++;
  adviser.stop();
  remaking.set({ running: false });
}
/** the original in the same view, without opening it */
export async function showOriginal(on: boolean) {
  const o = app.state.project?.origin;
  if (!on || !o) {
    if (remaking.state.original) refs.editor?.preview(null);
    remaking.set({ original: false });
    return;
  }
  try {
    const { project } = await store.load(o.id);
    const { lib } = await import('./studio.ts');
    await lib.ensure(project.model.bricks.map(b => b.part));
    if (app.state.project?.origin !== o) return;
    refs.editor?.preview(project.model.bricks);
    remaking.set({ original: true });
  } catch {
    say('The original is no longer there.', 'warn');
  }
}
export async function openOriginal() {
  const o = app.state.project?.origin;
  await showOriginal(false);
  if (o) await open(o.id);
}
/** points at the parts that are new or exchanged */
export function showChanged() {
  const o = app.state.project?.origin,
    ed = refs.editor;
  const ids = (o?.changed ?? []).filter(i => model.bricks.has(i));
  if (!ids.length || !ed) return;
  void showOriginal(false);
  ed.showErrors(ids);
  ed.engine.frame(ed.worldBox(ids));
}
