/** Application state shared by every screen, and the operations on projects. */
import type { Mode } from '../core/ai/design.ts';
import { PartsLibrary } from '../core/parts/library.ts';
import { Model } from '../core/model/model.ts';
import { createProject, parseProject, ProjectStore, type Project, type ProjectMeta } from '../core/project/project.ts';
import { exportLdr } from '../core/model/ldraw-io.ts';
import { importModel } from '../core/model/studio-io.ts';
import { modelBounds, placed, type Brick } from '../core/model/model.ts';
import type { Engine, Quality } from '../render/engine.ts';
import { offscreen, Thumbs } from '../render/offscreen.ts';
import type { Editor } from './editor/editor.ts';
import { followTheme, inClaude } from './claudepage.ts';
import { partsSource } from './partsource.ts';
import { tr, type Lang } from './i18n/i18n.ts';
import { kv, onProblem, openFiles, saveFile } from './storage.ts';
import { Store } from './store.ts';
import { isTechnic } from '../core/parts/technic.ts';
import type { Currency } from '../core/pricing/estimate.ts';
import { count } from '../core/text.ts';

export const APP = 'Brick Universe';
export type Screen = 'home' | 'build' | 'world' | 'lab' | 'manual';
export type RightTab = 'inspect' | 'ai' | 'controls' | 'check' | 'manager';
export interface Settings {
  theme: 'dark' | 'light';
  quality: 'auto' | Quality;
  edges: boolean;
  autosave: boolean;
  leftWidth: number;
  rightWidth: number;
  left: boolean;
  right: boolean;
  favourites: string[];
  recent: string[];
  aiModel: string;
  aiEffort: 'low' | 'medium' | 'high';
  useClaude: boolean;
  bindings: Record<string, string>;
  padMap: Record<string, number>;
  seenTour: boolean;
  motion: boolean;
  sound: boolean;
  currency: Currency;
  language: 'auto' | Lang;
  /** ask before building when a description is vague */ ask: boolean;
  /** new designs from the start screen: LEGO Technic only */ technic: boolean;
  /** how the AI designs machines of LEGO Technic */ mode: Mode;
  /** it tries out its designs in the simulation */ tryOut: boolean;
  /** it keeps the version before as a project of its own */ keep: boolean;
}
export const DEFAULTS: Settings = {
  theme: 'dark',
  quality: 'auto',
  edges: true,
  autosave: true,
  leftWidth: 296,
  rightWidth: 340,
  left: true,
  right: true,
  favourites: [],
  recent: [],
  aiModel: 'claude-opus-5-6',
  aiEffort: 'medium',
  useClaude: false,
  bindings: {},
  padMap: {},
  seenTour: false,
  motion: true,
  sound: true,
  currency: 'EUR',
  language: 'auto',
  ask: true,
  technic: false,
  mode: 'engineering',
  tryOut: true,
  keep: true,
};
export interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'warn' | 'error';
}
export interface AppState {
  ready: boolean;
  loading: number;
  fatal: string;
  screen: Screen;
  project: Project | null;
  dirty: boolean;
  saving: '' | 'saving' | 'error';
  tab: RightTab;
  toasts: Toast[];
  dialog: null | { kind: string; data?: any };
  settings: Settings;
  projects: ProjectMeta[];
  gpuLost: boolean;
  /** the open model may hold LEGO Technic only */ technic: boolean;
}

export const app = new Store<AppState>({
  ready: false,
  loading: 0,
  fatal: '',
  screen: 'home',
  project: null,
  dirty: false,
  saving: '',
  tab: 'inspect',
  toasts: [],
  dialog: null,
  settings: DEFAULTS,
  projects: [],
  gpuLost: false,
  technic: false,
});
export const lib = new PartsLibrary(partsSource(document.baseURI));
export const store = new ProjectStore(kv);
export const thumbs = new Thumbs(lib);
export let model = new Model();
export const refs: { engine: Engine | null; editor: Editor | null } = { engine: null, editor: null };
let toastId = 1;
export function say(text: string, kind: Toast['kind'] = 'info') {
  const t = { id: toastId++, text, kind };
  app.set(s => ({ toasts: [...s.toasts.filter(x => x.text !== text).slice(-3), t] }));
  setTimeout(
    () => app.set(s => ({ toasts: s.toasts.filter(x => x.id !== t.id) })),
    kind === 'error' ? 9000 : kind === 'warn' ? 5000 : 2800,
  );
}
export function patchSettings(p: Partial<Settings>) {
  const settings = { ...app.state.settings, ...p };
  app.set({ settings });
  void kv.set('settings', JSON.stringify(settings)).catch(() => {});
  if (p.theme) document.documentElement.dataset.theme = p.theme;
}
export const dialog = (kind: string, data?: any) => app.set({ dialog: { kind, data } });
export const closeDialog = () => app.set({ dialog: null });
/** a yes/no question; resolves false when dismissed */
export const ask = (title: string, text: string, ok = 'OK', danger = false) =>
  new Promise<boolean>(r =>
    dialog('confirm', {
      title,
      text,
      ok,
      danger,
      done: (v: boolean) => {
        closeDialog();
        r(v);
      },
    }),
  );
export const askText = (title: string, value: string, ok = 'Save') =>
  new Promise<string | null>(r =>
    dialog('prompt', {
      title,
      value,
      ok,
      done: (v: string | null) => {
        closeDialog();
        r(v);
      },
    }),
  );

/** what the user chose, before anything is drawn */
export async function readSettings() {
  onProblem(t => say(t, 'error'));
  followTheme(() => app.state.settings.theme);
  try {
    const s = await kv.get('settings');
    if (s) app.set({ settings: { ...DEFAULTS, ...JSON.parse(s) } });
  } catch {
    /* defaults */
  }
  document.documentElement.dataset.theme = app.state.settings.theme;
}
export async function boot() {
  try {
    await lib.init(f => app.set({ loading: f }));
    try {
      const c = await kv.get('custom-parts');
      if (c) (await import('./customparts.ts')).restore(JSON.parse(c));
    } catch (e) {
      console.warn('custom parts', e);
    }
    await store.repair();
    await refresh();
    app.set({ ready: true });
  } catch (e) {
    app.set({ fatal: String((e as Error).message || e) });
  }
}
export async function refresh() {
  app.set({ projects: await store.list() });
}

// ---- project lifecycle --------------------------------------------------------
const changeListeners = new Set<() => void>();
export const onModelChange = (f: () => void) => {
  changeListeners.add(f);
  return () => {
    changeListeners.delete(f);
  };
};
let timer = 0;
export function touched() {
  if (app.state.technic !== model.technic) app.set({ technic: model.technic });
  if (!app.state.dirty) app.set({ dirty: true });
  clearTimeout(timer);
  if (app.state.settings.autosave) timer = window.setTimeout(() => void save(), 1500);
  for (const f of changeListeners) f();
}
/** does this part belong to LEGO Technic? */
export const technicPart = (id: string) => {
  const k = lib.resolve(id);
  return isTechnic(k ? lib.byId.get(k) : undefined);
};
/** Switches the open model to LEGO Technic only, or back. Parts that do not belong are taken out, after a question. */
export async function setTechnic(on: boolean) {
  const odd = on ? [...model.bricks.values()].filter(b => !technicPart(b.part)).length : 0;
  if (
    odd &&
    !(await ask(
      'Use LEGO Technic only?',
      `${count(odd, 'part')} in this model ${odd === 1 ? 'is' : 'are'} not LEGO Technic and will be taken out. You can undo it.`,
      'Take them out',
    ))
  )
    return;
  model.setTechnic(on);
  if (on)
    say(odd ? `LEGO Technic only. Taken out: ${count(odd, 'part')}` : 'LEGO Technic only: bricks and plates cannot get into this model');
  else say('All parts are allowed again');
}
function setModel(m: Model) {
  model = m;
  m.isTechnic = technicPart;
  m.onRefused = l =>
    say(
      `Left out, because this model is LEGO Technic only: ${count(l.length, 'part')} (${[...new Set(l)].slice(0, 3).join(', ')})`,
      'warn',
    );
  // a file from elsewhere can claim to be Technic and hold other parts
  if (m.technic && [...m.bricks.values()].some(b => !technicPart(b.part))) {
    m.technic = false;
    const n = m.setTechnic(true);
    say(`This model is LEGO Technic only. Parts that do not belong were taken out: ${n}`, 'warn');
  }
  app.set({ technic: m.technic });
  m.on(() => touched());
  refs.editor?.setModel(m);
  for (const f of changeListeners) f();
}
export async function openProject(p: Project, screen: Screen = 'build') {
  const miss = await lib.ensure(p.model.bricks.map(b => b.part));
  setModel(Model.from(p.model));
  app.set({ project: p, dirty: false, saving: '', screen });
  if (miss.length)
    say(
      `${miss.length} part type${miss.length > 1 ? 's are' : ' is'} not in the database and cannot be shown: ${miss.slice(0, 4).join(', ')}`,
      'warn',
    );
  requestAnimationFrame(() => {
    refs.editor?.frame(false);
  });
}
export async function open(id: string, screen: Screen = 'build') {
  try {
    await flush();
    const { project, recovered } = await store.load(id);
    await openProject(project, screen);
    if (recovered) {
      say('The latest file was damaged, so the last good version was opened.', 'warn');
      touched();
    }
  } catch (e) {
    say(`Could not open the project. ${(e as Error).message}`, 'error');
  }
}
export async function create(
  name = 'New project',
  folder = '',
  bricks?: Partial<Project['model']>,
  more?: Partial<Pick<Project, 'set' | 'file'>>,
) {
  await flush();
  const p = createProject(tr(name), folder);
  if (bricks) p.model = { ...p.model, ...bricks };
  Object.assign(p, more);
  await store.save(p);
  await refresh();
  await openProject(p);
  return p;
}
export function thumbnail(m = model): string | undefined {
  const ps = placed(
    [...m.bricks.values()].filter(b => !b.hide),
    lib,
  );
  if (!ps.length || ps.length > 12000) return undefined;
  try {
    return offscreen().url(
      ps.map(p => ({ def: p.def, color: m.bricks.get(p.id)!.color, m: p.m })),
      480,
      320,
      { type: 'image/webp', q: 0.82, dir: [0.8, 0.5, 1] },
    );
  } catch {
    return undefined;
  }
}
/** the preview picture is redrawn now and then, not at every automatic save */
let pictureAt = 0,
  pictureOf = '';
const picture = (id: string, want?: boolean) => {
  const key = `${id} ${model.version}`;
  if (want === false || key === pictureOf || (!want && performance.now() - pictureAt < (refs.engine?.software ? 120000 : 20000)))
    return undefined;
  const u = thumbnail();
  pictureAt = performance.now();
  pictureOf = key;
  return u;
};
export async function save(snapshot = false, draw?: boolean): Promise<boolean> {
  const p = app.state.project;
  if (!p) return false;
  clearTimeout(timer);
  app.set({ saving: 'saving' });
  const v = model.version;
  try {
    p.model = structuredClone(model.toJSON());
    await store.save(p, picture(p.id, draw ?? (snapshot || undefined)), snapshot);
    if (app.state.project === p) app.set({ dirty: model.version !== v, saving: '' });
    return true;
  } catch (e) {
    app.set({ saving: 'error' });
    say(`Saving failed: ${(e as Error).message}. Your work is still open; try again or export a copy.`, 'error');
    return false;
  }
}
export async function flush(draw?: boolean) {
  if (app.state.project && app.state.dirty) await save(false, draw);
}
export async function goHome() {
  refs.editor?.cancel();
  const p = app.state.project;
  if (p && !app.state.dirty && pictureOf !== `${p.id} ${model.version}` && model.undoStack.length) app.set({ dirty: true });
  await flush(true);
  app.set({ screen: 'home' });
  await refresh();
}
export function rename(name: string) {
  const p = app.state.project;
  if (!p || !name.trim()) return;
  app.set({ project: Object.assign(p, { name: name.trim() }) });
  touched();
  app.set(s => ({ project: s.project }));
}

// ---- import and export --------------------------------------------------------
const base = (n = app.state.project?.name) => (n ?? 'model').replace(/[^\p{L}\p{N}\-_ ]+/gu, '').trim() || 'model';
export async function exportProject(id?: string) {
  const p = id ? (await store.load(id)).project : (await save(), app.state.project!);
  if (await saveFile(`${base(p.name)}.brick`, JSON.stringify(p), [{ name: 'Brick Universe project', extensions: ['brick'] }]))
    say('Project exported');
}
export async function exportLdraw() {
  if (await saveFile(base() + '.ldr', exportLdr(model.bricks.values(), base()), [{ name: 'LDraw model', extensions: ['ldr'] }]))
    say('LDraw model exported');
}
/** rest a model on the ground plane, keeping it on the stud grid */
export function settle<T extends Omit<Brick, 'id'>>(bricks: T[]): T[] {
  const b = modelBounds(
    bricks.flatMap((x, i) => {
      const def = lib.get(x.part);
      return def ? [{ id: i, def, m: x.m }] : [];
    }),
  );
  const dx = Math.round((b[0] + b[3]) / 40) * 20,
    dz = Math.round((b[2] + b[5]) / 40) * 20;
  return bricks.map(x => ({ ...x, m: [x.m[0] - dx, x.m[1] - b[4], x.m[2] - dz, ...x.m.slice(3)] }));
}
export async function importFiles(files?: { name: string; data: Uint8Array }[], into = false) {
  const list = files ?? (await openFiles(['brick', 'json', 'ldr', 'mpd', 'io', 'dat', ...(inClaude ? ['txt'] : [])]));
  for (const f of list)
    try {
      if (/\.(brick|json)$/i.test(f.name)) {
        const p = parseProject(new TextDecoder().decode(f.data));
        if ((await store.list()).some(m => m.id === p.id)) p.id = createProject('x').id;
        p.modified = Date.now();
        await store.save(p);
        await refresh();
        if (list.length === 1) await open(p.id);
        say(`Imported ${p.name}`);
        continue;
      }
      const r = importModel(f.name, f.data, lib);
      if (!r.bricks.length) throw new Error('No usable parts were found in this file.');
      await lib.ensure(r.bricks.map(b => b.part));
      const unknown = [...r.unknown.values()].reduce((a, b) => a + b, 0);
      if (into && app.state.project && refs.editor) refs.editor.holdBricks(r.bricks);
      else {
        const s = await import('./sets.ts');
        const c = await s.openModel(r, f.name);
        if (c && !unknown && !r.cut) {
          say(s.found(c), c.used < c.total + c.missing ? 'warn' : 'info');
          continue;
        }
      }
      if (r.cut) say(`${f.name} is larger than the program can read. Only the first ${r.bricks.length} parts were imported.`, 'warn');
      else
        say(
          unknown
            ? `Imported ${count(r.bricks.length, 'part')}. Left out, because not in the database: ${count(unknown, 'part')} (${[...r.unknown.keys()].slice(0, 3).join(', ')}).`
            : `Imported ${count(r.bricks.length, 'part')}`,
          unknown ? 'warn' : 'info',
        );
    } catch (e) {
      say(`Could not import ${f.name}: ${(e as Error).message}`, 'error');
    }
}
window.addEventListener('beforeunload', e => {
  if (app.state.dirty) {
    void save();
    e.preventDefault();
  }
});
