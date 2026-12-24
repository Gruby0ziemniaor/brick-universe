/** Runs AI construction for the open project: progress, previews, cancelling, continuing later. */
import { STAGES, type BuildChecks } from '../core/ai/build.ts';
import { modifyPlan, planOffline, type BuildPlan } from '../core/ai/plan.ts';
import { questionsFor, withAnswers, type Question } from '../core/ai/questions.ts';
import { addNeeds, readNeeds } from '../core/manager/needs.ts';
import { fingerprint } from '../core/analysis/improve.ts';
import type { Item } from '../core/ai/kit.ts';
import { app, create, lib, model, refs, save, say, settle, store } from './studio.ts';
import { builder, Stopped } from './core.ts';
import { claudePlan } from './claude.ts';
import { Store } from './store.ts';
import { count } from '../core/text.ts';
import { tr } from './i18n/i18n.ts';

export interface JobState {
  state: 'idle' | 'asking' | 'planning' | 'running' | 'done' | 'failed';
  project: string;
  prompt: string;
  plan: BuildPlan | null;
  stage: number;
  note: string;
  progress: number;
  log: string[];
  started: number;
  checks: BuildChecks | null;
  notes: string[];
  changes: string[];
  error: string;
  laid: number;
  /** what has to be answered first, while the state is 'asking' */ questions: Question[];
}
const IDLE: JobState = {
  state: 'idle',
  project: '',
  prompt: '',
  plan: null,
  stage: 0,
  note: '',
  progress: 0,
  log: [],
  started: 0,
  checks: null,
  notes: [],
  changes: [],
  error: '',
  laid: 0,
  questions: [],
};
export const job = new Store<JobState>(IDLE);
export { STAGES };
let run = 0;
const mine = (n: number) => n === run;
const persist = (p: {
  prompt: string;
  plan: BuildPlan;
  stage: number;
  state: 'running' | 'paused' | 'done' | 'failed';
  log: string[];
  made?: string;
}) => {
  const q = app.state.project;
  if (q) q.job = { ...p, seed: p.plan.seed, updated: Date.now() };
};

/** The questions a description leaves open. The panel shows them, and `answer` goes on with the building. */
export function clarify(prompt: string): Question[] {
  const project = app.state.project;
  const text = prompt.trim();
  const questions = project && text && app.state.settings.ask ? questionsFor(text, model.technic) : [];
  if (questions.length) {
    stop(false);
    run++;
    job.set({ ...IDLE, state: 'asking', project: project!.id, prompt: text, questions });
  }
  return questions;
}
/** a new project from a description */
export async function startNew(text: string, technic = app.state.settings.technic, more?: Parameters<typeof create>[3]) {
  if (!text.trim()) return;
  await create('New project', '', technic ? { technic } : undefined, more);
  app.set({ tab: 'ai' });
  if (!clarify(text).length) void construct(text);
}
export function answer(picked: Record<string, number>) {
  const { state, prompt, questions } = job.state;
  if (state === 'asking') return construct(prompt, false, withAnswers(prompt, questions, picked));
}
/** start from words: a new design, or a change to the design this project was made from; `full` has the answers to the questions added */
export async function construct(prompt: string, change = false, full = prompt) {
  const text = prompt.trim();
  const project = app.state.project;
  if (!text || !project) return;
  const wish = full.trim() || text;
  stop(false);
  const n = ++run;
  job.set({ ...IDLE, state: 'planning', project: project.id, prompt: text, started: Date.now(), note: 'Reading your request' });
  try {
    const old = change ? (project.job?.plan as BuildPlan | undefined) : undefined;
    let plan: BuildPlan,
      changes: string[] = [];
    const viaClaude = app.state.settings.useClaude
      ? await claudePlan(wish, old, model.technic, t => mine(n) && job.set({ note: t }))
      : null;
    if (!mine(n)) return;
    if (viaClaude) plan = viaClaude;
    else if (old) {
      const r = modifyPlan(old, text);
      plan = r.plan;
      changes = r.changes;
      if (!changes.length) {
        job.set({
          ...IDLE,
          state: 'failed',
          project: project.id,
          prompt: text,
          error:
            r.plan.limits.find(l => !old.limits.includes(l)) ??
            'I could not tell what to change. Try naming a colour, a size (bigger, longer, more floors), a wheel type, or ask for a new design instead.',
        });
        return;
      }
    } else plan = planOffline(wish, 1 + Math.floor(Math.random() * 9999), model.technic);
    // nothing is laid when the subject cannot be made under the rules of this model
    if (plan.refused) throw new Error(plan.refused);
    const needs = readNeeds(text);
    if (needs.length) project.needs = addNeeds(project.needs ?? [], needs);
    job.set({ changes });
    await perform(n, text, plan);
  } catch (e) {
    fail(n, e);
  }
}
/** continue or repeat a stored plan; the same plan and seed always give the same model */
export async function resume() {
  const p = app.state.project;
  const j = p?.job;
  if (!p || !j?.plan) return;
  stop(false);
  const n = ++run;
  job.set({ ...IDLE, project: p.id, prompt: j.prompt, started: Date.now() });
  try {
    await perform(n, j.prompt, j.plan as BuildPlan);
  } catch (e) {
    fail(n, e);
  }
}
export async function another() {
  const p = app.state.project;
  const j = p?.job;
  if (!p || !j?.plan) return;
  stop(false);
  const n = ++run;
  const plan = { ...(j.plan as BuildPlan), seed: 1 + Math.floor(Math.random() * 9999) };
  job.set({ ...IDLE, project: p.id, prompt: j.prompt, started: Date.now() });
  try {
    await perform(n, j.prompt, plan);
  } catch (e) {
    fail(n, e);
  }
}

async function perform(n: number, prompt: string, plan: BuildPlan) {
  const pid = app.state.project!.id;
  job.set({ state: 'running', plan, stage: 0, log: [] });
  persist({ prompt, plan, stage: 0, state: 'running', log: [] });
  void save();
  let shown = 0;
  const r = await builder.call('build', { plan }, e => {
    if (!mine(n)) return;
    if (e.stage !== undefined) {
      const log = [...job.state.log, `${STAGES[e.stage]}: ${e.note}`];
      job.set({ stage: e.stage, note: e.note, progress: 0, log });
      persist({ prompt, plan, stage: e.stage, state: 'running', log });
    } else if (e.progress !== undefined) job.set({ progress: e.progress, note: e.note ?? job.state.note });
    if (e.preview) {
      job.set({ laid: e.preview.length });
      const t = performance.now();
      if (t - shown > 350 && app.state.screen === 'build' && app.state.project?.id === pid) {
        shown = t;
        void lib.ensure(e.preview.map((b: { part: string }) => b.part)).then(() => {
          if (mine(n) && job.state.state === 'running') refs.editor?.preview(e.preview);
        });
      }
    }
  });
  if (!mine(n)) return;
  await lib.ensure(r.items.map(i => i.part));
  if (!mine(n)) return;
  const items = settle(r.items as Item[]);
  const log = job.state.log;
  if (app.state.project?.id === pid) {
    refs.editor?.preview(null);
    model.replaceAll(items, r.groups, r.controls, `Build ${plan.title.toLowerCase()}`, !!plan.technic);
    persist({ prompt, plan, stage: 9, state: 'done', log, made: fingerprint(items) });
    if (['New project', 'Untitled'].some(x => [x, tr(x)].some(y => app.state.project!.name.startsWith(y))))
      app.set({ project: Object.assign(app.state.project, { name: tr(plan.title) }) });
    app.set(s => ({ project: s.project }));
    if (app.state.screen === 'build') refs.editor?.assemble();
    await save(true);
  } else
    await store.patch(pid, p => {
      let id = 1;
      const bricks = items.map(b => ({ ...b, id: id++ }));
      p.model = {
        bricks,
        groups: r.groups,
        controls: r.controls.map(({ index, ...c }) => ({ ...c, brick: bricks[index].id })),
        nextId: id,
        ...(plan.technic ? { technic: true } : {}),
      };
      p.job = { prompt, plan, seed: plan.seed, stage: 9, state: 'done', log, updated: Date.now(), made: fingerprint(items) };
    });
  job.set({ state: 'done', stage: 9, progress: 1, checks: r.checks, notes: r.notes, log });
  say(`${plan.title} is ready: ${count(r.checks.parts, 'part')}`);
}
function fail(n: number, e: unknown) {
  if (!mine(n)) return;
  refs.editor?.preview(null);
  if (e instanceof Stopped) return;
  const error = (e as Error).message || String(e);
  job.set({ state: 'failed', error });
  const p = app.state.project;
  if (p?.job) p.job = { ...p.job, state: 'failed', updated: Date.now() };
}
/** cancel; the plan stays with the project so the work can be continued */
export function stop(note = true) {
  if (job.state.state !== 'running' && job.state.state !== 'planning') return;
  run++;
  builder.stop();
  refs.editor?.preview(null);
  const p = app.state.project;
  if (p?.job && p.id === job.state.project) {
    p.job = { ...p.job, state: 'paused', updated: Date.now() };
    void save();
  }
  job.set({ state: 'idle' });
  if (note) say('Construction stopped. You can continue it later from the AI panel.');
}
/** the panel shows the job of the open project only */
export function syncJob() {
  const p = app.state.project;
  if (!p) return;
  const s = job.state;
  if (s.project === p.id && s.state !== 'idle') return;
  if (s.state === 'running' || s.state === 'planning') return;
  job.set({
    ...IDLE,
    project: p.id,
    prompt: p.job?.prompt ?? '',
    plan: (p.job?.plan as BuildPlan) ?? null,
    stage: p.job?.stage ?? 0,
    log: p.job?.log ?? [],
  });
}
