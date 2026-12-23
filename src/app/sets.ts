/** Official sets in the program: the offline list, newer ones from Rebrickable with the person's own key, and what can be done with them. */
import { coverage, enough, layOut, ownLots, SetList, type Lot, type OnlineSet, type SetInfo } from '../core/sets/sets.ts';
import { count } from '../core/text.ts';
import { partsSource } from './partsource.ts';
import { create, lib, model, say, settle } from './studio.ts';

export const sets = new SetList(partsSource(document.baseURI, 'sets'));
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
  await create(`Parts of ${s.num.replace(/-1$/, '')} ${s.name}`, '', {
    bricks: settle(o.items).map((b, i) => ({ ...b, id: i + 1 })),
    groups: o.groups,
  });
  say(
    c.missing
      ? `Laid out ${count(o.items.length, 'part')}. ${count(c.missing, 'part')} not in the database.`
      : `Laid out ${count(o.items.length, 'part')}`,
  );
}
/** what the open model would need beyond the parts of the set */
export async function compareSet(s: SetInfo) {
  const lots = await fetchLots(s);
  return enough([...model.bricks.values()], lots, lib);
}
