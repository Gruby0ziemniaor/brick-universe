/** Constructions a person keeps for other projects, and the built-in ones. Each is stored on its own. */
import { bindControl, looseControl, moveControl } from '../core/model/model.ts';
import {
  allTechnic,
  fromFile,
  isConstructions,
  KINDS,
  makeTemplate,
  TEMPLATES,
  toFile,
  type Construction,
  type Parts,
} from '../core/library/constructions.ts';
import { importModel } from '../core/model/studio-io.ts';
import { parseProject } from '../core/project/project.ts';
import { count, rankTexts } from '../core/text.ts';
import { tr } from './i18n/i18n.ts';
import { inClaude } from './claudepage.ts';
import { offscreen } from '../render/offscreen.ts';
import { app, askText, create, lib, model, refs, say, settle } from './studio.ts';
import { kv, openFiles, saveFile } from './storage.ts';
import { Store } from './store.ts';

const KEY = 'construction-';
export const shelf = new Store<{ list: Construction[]; ready: boolean }>({ list: [], ready: false });
let opening: Promise<void> | null = null;
export const openShelf = () =>
  (opening ??= (async () => {
    const list: Construction[] = [];
    for (const k of await kv.list(KEY)) {
      const t = await kv.get(k).catch(() => null);
      try {
        if (t) list.push(...fromFile(t));
      } catch {
        /* a damaged one is skipped, the others stay usable */
      }
    }
    shelf.set({ list: list.sort((a, b) => b.made - a.made), ready: true });
  })().catch(e => {
    opening = null;
    throw e;
  }));

const picture = async (p: Parts): Promise<string | undefined> => {
  await lib.ensure(p.bricks.map(b => b.part));
  const items = p.bricks.flatMap(b => {
    const def = lib.get(b.part);
    return def ? [{ def, color: b.color, m: b.m }] : [];
  });
  if (!items.length || items.length > 12000) return undefined;
  try {
    return offscreen().url(items, 480, 320, { type: 'image/webp', q: 0.82, dir: [0.8, 0.5, 1] });
  } catch {
    return undefined;
  }
};
const drawn = new Map<string, Promise<string | undefined>>();
/** the picture of a built-in construction, drawn when it is first looked at */
export const templatePicture = (id: string) => {
  let p = drawn.get(id);
  if (!p) drawn.set(id, (p = makeTemplate(id, lib).then(p => picture(p!))));
  return p;
};

const store = async (c: Construction) => {
  await kv.set(KEY + c.id, toFile([c]));
  shelf.set({ list: [c, ...shelf.state.list.filter(x => x.id !== c.id)].sort((a, b) => b.made - a.made) });
};
export async function keep(name: string, parts: Parts, about = ''): Promise<Construction> {
  await openShelf();
  const c: Construction = {
    id: crypto.randomUUID(),
    name: name.trim().slice(0, 80) || 'Construction',
    about,
    made: Date.now(),
    ...parts,
    thumb: await picture(parts),
  };
  await store(c);
  return c;
}
/** asks for a name and keeps the selected parts, or the whole model */
export async function keepSelection(all = false): Promise<Construction | undefined> {
  const parts = refs.editor?.take(all);
  if (!parts?.bricks.length) return undefined;
  const name = await askText('Name of the construction', all ? (app.state.project?.name ?? '') : (parts.groups[0]?.name ?? ''), 'Save');
  if (!name?.trim()) return undefined;
  try {
    const c = await keep(name, parts);
    say('Construction saved. You find it in every project, under Find.');
    return c;
  } catch (e) {
    say(`The construction could not be saved: ${(e as Error).message}`, 'error');
    return undefined;
  }
}
export const rename = (c: Construction, name: string) => store({ ...c, name: name.trim().slice(0, 80) || c.name });
export async function discard(c: Construction) {
  await kv.del(KEY + c.id);
  shelf.set({ list: shelf.state.list.filter(x => x.id !== c.id) });
}

/** on the cursor of the open project */
export async function insert(p: Parts) {
  const miss = await lib.ensure(p.bricks.map(b => b.part));
  const bricks = p.bricks.map((b, i) => ({ b, i })).filter(x => lib.get(x.b.part));
  if (!bricks.length || !refs.editor) return;
  const at = new Map(bricks.map((x, i) => [x.i, i]));
  app.set({ screen: 'build' });
  refs.editor.holdBricks(
    bricks.map(x => x.b),
    p.controls.filter(c => at.has(c.index)).map(c => moveControl(c, i => at.get(i))),
    false,
    p.groups,
  );
  say(
    miss.length ? `Left out, because not in the database: ${miss.slice(0, 4).join(', ')}` : 'Click where it should stand',
    miss.length ? 'warn' : 'info',
  );
}
export async function openAsProject(name: string, p: Parts) {
  await lib.ensure(p.bricks.map(b => b.part));
  const bricks = settle(p.bricks).map((b, i) => ({ ...b, id: i + 1 }));
  await create(name, '', { bricks, groups: p.groups, controls: p.controls.map(c => bindControl(c, i => i + 1)) });
}
export async function exportConstructions(list: Construction[]) {
  const name = (list.length === 1 ? list[0].name : 'constructions').replace(/[^\p{L}\p{N}\-_ ]+/gu, '').trim() || 'construction';
  if (await saveFile(name + '.json', toFile(list), [{ name: 'Constructions', extensions: ['json'] }])) say('Constructions exported');
}
/** Files of constructions, projects and LDraw models all become constructions. */
export async function importConstructions(files?: { name: string; data: Uint8Array }[]) {
  await openShelf();
  const list = files ?? (await openFiles(['json', 'brick', 'ldr', 'mpd', 'io', ...(inClaude ? ['txt'] : [])]));
  let n = 0;
  for (const f of list)
    try {
      const text = new TextDecoder().decode(f.data);
      if (isConstructions(text)) {
        const all = fromFile(text);
        if (!all.length) throw new Error('No usable construction was found in this file.');
        for (const c of all) await store({ ...c, id: crypto.randomUUID(), made: Date.now() + n++ });
        continue;
      }
      if (/^\s*\{/.test(text)) {
        const p = parseProject(text);
        const at = new Map(p.model.bricks.map((b, i) => [b.id, i]));
        await keep(p.name, {
          bricks: p.model.bricks.map(({ id: _, hide: _h, lock: _l, ...b }) => b),
          groups: p.model.groups,
          controls: p.model.controls.filter(c => at.has(c.brick)).map(c => looseControl(c, i => at.get(i))),
        });
      } else {
        const r = importModel(f.name, f.data, lib);
        if (!r.bricks.length) throw new Error('No usable parts were found in this file.');
        await keep(r.name || f.name.replace(/\.\w+$/, ''), { bricks: r.bricks, groups: r.groups, controls: [] });
      }
      n++;
    } catch (e) {
      say(`Could not import ${f.name}: ${(e as Error).message}`, 'error');
    }
  if (n) say(`Imported ${count(n, 'construction')}`);
}

export interface Entry {
  id: string;
  name: string;
  about: string;
  kind: string;
  own?: Construction;
  parts: () => Promise<Parts>;
}
/** everything on the shelf that has these words, one's own first */
export function findConstructions(q: string): Entry[] {
  const every: Entry[] = [
    ...shelf.state.list.map(c => ({ id: c.id, name: c.name, about: c.about, kind: 'My constructions', own: c, parts: async () => c })),
    ...TEMPLATES.map(t => ({
      id: t.id,
      name: t.name,
      about: t.about,
      kind: KINDS.find(k => k[0] === t.kind)![1],
      parts: async () => (await makeTemplate(t.id, lib))!,
    })),
  ];
  // a model of LEGO Technic only is offered nothing it would refuse
  const all = every.filter(e => !model.technic || (e.own ? allTechnic(e.own, lib) : TEMPLATES.find(t => t.id === e.id)?.technic));
  return rankTexts(all, q, e => [[e.kind, tr(e.kind)].join(' '), [e.name, tr(e.name)].join(' '), [e.about, tr(e.about)].join(' ')]);
}
