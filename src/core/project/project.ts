/** Project documents and the store that keeps them safe: validated loading, atomic saving, history. */
import { gearsOf, type ModelData } from '../model/model.ts';
import type { LabReport } from '../lab/lab.ts';
import type { Contrast, Step } from '../rebuild/rebuild.ts';
import type { Need } from '../manager/needs.ts';
import { isStudy, type Study } from '../engineer/team.ts';

/** the official set a project belongs to, and what it is of it: never more than that */
export interface SetRef {
  num: string;
  name: string;
  year: number;
  /** opened from a file, a digital model of the program's own library, being built from its parts by hand, its parts laid out, or designed by the program after its name */
  how: 'file' | 'model' | 'parts' | 'laid' | 'design';
  /** the file it was opened from */ file?: string;
  /** who built the digital model, and under what licence it is passed on */ by?: string;
}
export const FORMAT = 'brick-universe-project';
export interface ProjectMeta {
  id: string;
  name: string;
  folder: string;
  created: number;
  modified: number;
  bricks: number;
  thumb?: string;
  job?: 'running' | 'paused';
}
export interface AiJob {
  prompt: string;
  seed: number;
  stage: number;
  plan?: unknown;
  state: 'running' | 'paused' | 'done' | 'failed';
  log: string[];
  updated: number;
  /** what the parts looked like when the construction was finished, to tell changes made by hand */ made?: string;
  /** what the engineers decided and what the trials showed */ study?: Study;
}
export interface Project {
  format: typeof FORMAT;
  version: 1;
  id: string;
  name: string;
  folder: string;
  created: number;
  modified: number;
  model: ModelData;
  notes: string;
  job?: AiJob;
  chat?: {
    role: 'user' | 'manager';
    text: string;
    used?: string[];
    actions?: { label: string; tool: string; input: Record<string, unknown> }[];
  }[];
  /** what the model has to meet, as its owner said it */ needs?: Need[];
  /** the project this one is a changed version of */ origin?: Origin;
  /** the official set it is about */ set?: SetRef;
  /** its parts were taken from a file, so what its author joined to nothing rides along in the simulation */ file?: boolean;
  custom?: unknown[];
  /** latest test lab reports, newest first */ lab?: LabEntry[];
}
/** where a changed version comes from, what was done to it, and both versions in numbers */
export interface Origin extends Contrast {
  id: string;
  name: string;
  wish: string;
  steps: Step[];
}
export interface LabEntry {
  time: number;
  model: string;
  bricks: number;
  report: LabReport;
}
/** Minimal key-value storage; the desktop app maps it to files, the web build to IndexedDB. set() must be atomic. */
export interface KV {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  del(key: string): Promise<void>;
  list(prefix: string): Promise<string[]>;
}
export class MemoryKV implements KV {
  m = new Map<string, string>();
  async get(k: string) {
    return this.m.get(k) ?? null;
  }
  async set(k: string, v: string) {
    this.m.set(k, v);
  }
  async del(k: string) {
    this.m.delete(k);
  }
  async list(p: string) {
    return [...this.m.keys()].filter(k => k.startsWith(p)).sort();
  }
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const emptyModel = (): ModelData => ({ bricks: [], groups: [], controls: [], nextId: 1 });
export function createProject(name: string, folder = '', model = emptyModel()): Project {
  const t = Date.now();
  return { format: FORMAT, version: 1, id: newId(), name: name.trim() || 'Untitled', folder, created: t, modified: t, model, notes: '' };
}

/** Accepts only well-formed data and repairs what it can; throws a readable error otherwise. */
export function parseProject(text: string): Project {
  let j: any;
  try {
    j = JSON.parse(text);
  } catch {
    throw new Error('This file is damaged: it is not valid project data.');
  }
  if (!j || j.format !== FORMAT) throw new Error('This is not a Brick Universe project.');
  if (!(j.version <= 1)) throw new Error('This project was made with a newer version of Brick Universe.');
  if (!j.model || !Array.isArray(j.model.bricks)) throw new Error('This project has no model data.');
  const ids = new Set<number>();
  const bricks = j.model.bricks.filter(
    (b: any) =>
      b &&
      typeof b.part === 'string' &&
      Number.isInteger(b.id) &&
      !ids.has(b.id) &&
      Array.isArray(b.m) &&
      b.m.length === 12 &&
      b.m.every(Number.isFinite) &&
      Number.isFinite(b.color) &&
      (ids.add(b.id), true),
  );
  const groups = (Array.isArray(j.model.groups) ? j.model.groups : [])
    .filter((g: any) => g && Number.isInteger(g.id))
    .map((g: any) => ({ id: g.id, name: String(g.name ?? 'Group') }));
  const controls = (Array.isArray(j.model.controls) ? j.model.controls : [])
    .filter((c: any) => c && ids.has(c.brick))
    .map(({ gears, ...c }: any) => ({
      ...c,
      ...gearsOf(gears, n => ids.has(n)),
      name: String(c.name ?? 'Motor'),
      mode: c.mode === 'servo' ? 'servo' : 'speed',
      speed: Number.isFinite(c.speed) ? c.speed : 1,
    }));
  if (j.job && typeof j.job === 'object' && j.job.study !== undefined && !isStudy(j.job.study)) delete j.job.study;
  const t = Date.now();
  return {
    ...j,
    id: typeof j.id === 'string' && /^[\w-]{1,64}$/.test(j.id) ? j.id : newId(),
    name: String(j.name ?? 'Untitled').slice(0, 200),
    folder: String(j.folder ?? ''),
    created: +j.created || t,
    modified: +j.modified || t,
    notes: String(j.notes ?? ''),
    model: {
      bricks,
      groups,
      controls,
      nextId: Math.max(+j.model.nextId || 1, ...bricks.slice(-1).map((b: any) => b.id + 1)),
      ...(j.model.technic === true ? { technic: true } : {}),
    },
  };
}

export class ProjectStore {
  kv: KV;
  keep = 40;
  every = 120000;
  private queue = new Map<string, Promise<unknown>>();
  constructor(kv: KV) {
    this.kv = kv;
  }
  private lock<T>(id: string, f: () => Promise<T>): Promise<T> {
    const p = (this.queue.get(id) ?? Promise.resolve()).catch(() => {}).then(f);
    this.queue.set(id, p);
    return p;
  }
  async list(): Promise<ProjectMeta[]> {
    const out: ProjectMeta[] = [];
    for (const k of await this.kv.list('p/'))
      if (k.endsWith('/meta')) {
        try {
          const m = JSON.parse((await this.kv.get(k)) ?? '');
          if (m?.id) out.push(m);
        } catch {
          /* the project itself is still listed by repair() */
        }
      }
    return out.sort((a, b) => b.modified - a.modified);
  }
  /** rebuild list entries whose summary was lost or damaged */
  async repair(): Promise<number> {
    let n = 0;
    const known = new Set((await this.list()).map(m => m.id));
    for (const k of await this.kv.list('p/')) {
      const m = /^p\/([^/]+)\/project$/.exec(k);
      if (!m || known.has(m[1])) continue;
      try {
        const p = parseProject((await this.kv.get(k))!);
        await this.kv.set(`p/${m[1]}/meta`, JSON.stringify(meta({ ...p, id: m[1] })));
        n++;
      } catch {
        /* leave damaged data untouched */
      }
    }
    return n;
  }
  /** Loads a project; if the current file is damaged the newest good snapshot is returned instead. */
  async load(id: string): Promise<{ project: Project; recovered: boolean }> {
    const raw = await this.kv.get(`p/${id}/project`);
    let err: Error = new Error('Project not found.');
    if (raw !== null)
      try {
        return { project: { ...parseProject(raw), id }, recovered: false };
      } catch (e) {
        err = e as Error;
      }
    for (const h of await this.history(id))
      try {
        return { project: { ...parseProject((await this.kv.get(h.key))!), id }, recovered: true };
      } catch {
        /* try the next older one */
      }
    throw err;
  }
  save(p: Project, thumb?: string, snapshot = false): Promise<ProjectMeta> {
    return this.lock(p.id, async () => {
      p.modified = Date.now();
      const text = JSON.stringify(p);
      parseProject(text);
      const old = await this.kv.get(`p/${p.id}/project`);
      const hs = await this.history(p.id);
      if (old && old.length > 2 && (snapshot || !hs.length || Date.now() - hs[0].time > this.every)) {
        let ok = true;
        try {
          parseProject(old);
        } catch {
          ok = false;
        }
        if (ok) {
          await this.kv.set(`p/${p.id}/h/${String(Date.now()).padStart(15, '0')}`, old);
          for (const h of hs.slice(this.keep - 1)) await this.kv.del(h.key);
        }
      }
      await this.kv.set(`p/${p.id}/project`, text);
      let prev: ProjectMeta | null = null;
      try {
        prev = JSON.parse((await this.kv.get(`p/${p.id}/meta`)) ?? 'null');
      } catch {
        /* rewritten below */
      }
      const m = meta(p, thumb ?? prev?.thumb);
      await this.kv.set(`p/${p.id}/meta`, JSON.stringify(m));
      return m;
    });
  }
  async history(id: string): Promise<{ key: string; time: number }[]> {
    return (await this.kv.list(`p/${id}/h/`)).map(key => ({ key, time: +key.split('/').pop()! })).sort((a, b) => b.time - a.time);
  }
  async restore(id: string, key: string): Promise<Project> {
    const p = { ...parseProject((await this.kv.get(key))!), id };
    await this.save(p, undefined, true);
    return p;
  }
  async patch(id: string, f: (p: Project) => void) {
    const { project } = await this.load(id);
    f(project);
    return this.save(project);
  }
  async duplicate(id: string): Promise<ProjectMeta> {
    const { project } = await this.load(id);
    const old = (await this.list()).find(m => m.id === id);
    const p = { ...structuredClone(project), id: newId(), name: project.name + ' copy', created: Date.now() };
    return this.save(p, old?.thumb);
  }
  remove(id: string): Promise<void> {
    return this.lock(id, async () => {
      for (const k of await this.kv.list(`p/${id}/`)) await this.kv.del(k);
    });
  }
}
const meta = (p: Project, thumb?: string): ProjectMeta => ({
  id: p.id,
  name: p.name,
  folder: p.folder,
  created: p.created,
  modified: p.modified,
  bricks: p.model.bricks.length,
  thumb,
  job: p.job && (p.job.state === 'running' || p.job.state === 'paused') ? p.job.state : undefined,
});
/** was the model drawn by somebody in a file, or made from one that was? */
export const fromFile = (p: Pick<Project, 'file' | 'set'> | null | undefined): boolean =>
  !!p && (p.file === true || p.set?.how === 'model' || p.set?.how === 'file');
