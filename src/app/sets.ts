/** Official sets in the program: the offline list, newer ones from Rebrickable with the person's own key, and what can be done with them. */
import { importModel } from '../core/model/studio-io.ts';
import type { ImportResult } from '../core/model/ldraw-io.ts';
import type { SetRef } from '../core/project/project.ts';
import { coverage, enough, layOut, ownLots, SetList, supply, type Lot, type OnlineSet, type SetInfo } from '../core/sets/sets.ts';
import { count } from '../core/text.ts';
import { ModelList, type SetModel } from '../core/sets/models.ts';
import { partsSource } from './partsource.ts';
import { openFiles } from './storage.ts';
import { create, lib, model, patchSettings, say, settle } from './studio.ts';
import { startNew } from './ai.ts';

const refOf = (s: SetInfo, how: SetRef['how'], file?: string): SetRef => ({
  num: s.num,
  name: s.name,
  year: s.year,
  how,
  ...(file ? { file } : {}),
});
const short = (s: SetInfo) => s.num.replace(/-1$/, '');

export const sets = new SetList(partsSource(document.baseURI, 'sets'));
/** finished digital models of Technic sets that come with the program */
export const models = new ModelList(partsSource(document.baseURI, 'models'));
const online = new Map<string, Lot[]>();
export const lotsOf = async (s: SetInfo): Promise<Lot[]> => online.get(s.num) ?? sets.inventory(s.num);

/** sets that are newer than the list, by number or name; needs the desktop program and a key */
export async function lookOnline(q: string): Promise<{ sets: SetInfo[]; error?: string }> {
  if (!window.desktop?.sets) return { sets: [], error: 'Looking online works in the Windows program.' };
  const r = await window.desktop.sets(q);
  if (!r.ok) return { sets: [], error: r.error };
  return { sets: r.sets.map(info) };
}
const info = (s: Omit<OnlineSet, 'lots'>): SetInfo => ({ ...s, path: s.theme, listed: true, online: true });
export async function fetchLots(s: SetInfo): Promise<Lot[]> {
  if (!s.online || online.has(s.num)) return lotsOf(s);
  const r = await window.desktop!.setParts(s.num);
  if (!r.ok) throw new Error(r.error);
  const lots = ownLots(r.lots, lib, sets);
  online.set(s.num, lots);
  return lots;
}

/** every part of the set in a new project, sorted on the ground */
export async function layOutSet(s: SetInfo) {
  const lots = await fetchLots(s);
  await lib.ensure(lots.filter(l => l.part).map(l => l.part));
  const o = layOut(lots, lib);
  if (!o.items.length) throw new Error('None of the parts of this set is in the database.');
  const c = coverage(lots);
  await create(
    `Parts of ${short(s)} ${s.name}`,
    '',
    { bricks: settle(o.items).map((b, i) => ({ ...b, id: i + 1 })), groups: o.groups },
    { set: refOf(s, 'laid') },
  );
  say(
    c.missing
      ? `Laid out ${count(o.items.length, 'part')}. ${count(c.missing, 'part')} not in the database.`
      : `Laid out ${count(o.items.length, 'part')}`,
  );
}
/** an empty project with the parts of the set beside it, to put the model together after its instructions */
export async function buildFromParts(s: SetInfo) {
  await fetchLots(s);
  await create(`${short(s)} ${s.name}`, '', undefined, { set: refOf(s, 'parts') });
  patchSettings({ left: true });
}
/** a design of the program's own after the name of the set */
export const designLike = (s: SetInfo, text: string) => startNew(text, undefined, { set: refOf(s, 'design') });

/** The set a file is about, when its name or the name of the model begins with the number of one, as in "42115-1 - Lamborghini.mpd". */
export async function setNamed(...names: string[]): Promise<SetInfo | undefined> {
  const n = names.map(x => /^\W*(?:lego\W+)?(?:technic\W+)?(\d{3,7}(?:-\d+)?)(?!\d)/i.exec(x)?.[1]).find(Boolean);
  if (!n) return undefined;
  try {
    await sets.open();
    return sets.get(n);
  } catch {
    return undefined;
  }
}
/** a model that was read from a file, as a project; when it is of an official set, compared with the parts list */
export async function openModel(r: ImportResult, file: string, s?: SetInfo) {
  const about = s ?? (await setNamed(file, r.name));
  await create(
    about ? `${short(about)} ${about.name}` : r.name && r.name !== 'Imported model' ? r.name : file.replace(/\.\w+$/, ''),
    '',
    { bricks: settle(r.bricks).map((b, i) => ({ ...b, id: i + 1 })), groups: r.groups },
    { file: true, ...(about ? { set: refOf(about, 'file', file) } : {}) },
  );
  if (!about) return null;
  patchSettings({ left: true });
  const c = supply([...model.bricks.values()], await fetchLots(about), lib, await sets.kin());
  return { set: about, ...c };
}
/** Opens a digital model from the program's own library as a project. Its assemblies become groups. */
export async function openBuilt(s: SetInfo, m: SetModel) {
  const o = await models.load(m);
  await lib.ensure(o.bricks.map(b => b.part));
  await create(
    `${short(s)} ${s.name}${m.title ? ` (${m.title})` : ''}`,
    '',
    { bricks: settle(o.bricks).map((b, i) => ({ ...b, id: i + 1 })), groups: o.groups },
    { set: { ...refOf(s, 'model'), by: `${m.by.join(', ')}, ${m.licence}` } },
  );
  patchSettings({ left: true });
  say(`Opened with ${count(m.parts, 'part')}`);
}
/** asks for the file of a digital model of this set and opens it */
export async function openSetFile(s: SetInfo): Promise<boolean> {
  const [f] = await openFiles(['io', 'ldr', 'mpd']);
  if (!f) return false;
  const r = importModel(f.name, f.data, lib);
  if (!r.bricks.length) throw new Error('No usable parts were found in this file.');
  await lib.ensure(r.bricks.map(b => b.part));
  const c = (await openModel(r, f.name, s))!;
  say(found(c), c.used < c.total + c.missing ? 'warn' : 'info');
  return true;
}
export const found = (c: { used: number; total: number; missing: number; extra: number }) =>
  `The file has ${c.used.toLocaleString('en')} of the ${count(c.total + c.missing, 'part')} of the set${c.extra ? `, and ${count(c.extra, 'part')} that the set does not have` : ''}.`;
/** what the open model would need beyond the parts of the set */
export async function compareSet(s: SetInfo) {
  const lots = await fetchLots(s);
  return enough([...model.bricks.values()], lots, lib);
}
