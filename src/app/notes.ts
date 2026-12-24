/** Notes a person adds to the knowledge base. Each is stored on its own and is found together with the built-in ones. */
import { isNotes, NOTES, notesFor, notesFromFile, notesToFile, type Note } from '../core/brain/brain.ts';
import { count } from '../core/text.ts';
import { tr } from './i18n/i18n.ts';
import { kv, openFiles, saveFile } from './storage.ts';
import { Store } from './store.ts';
import { say } from './studio.ts';

const KEY = 'note-';
export const notebook = new Store<{ list: Note[] }>({ list: [] });
let opening: Promise<void> | null = null;
export const openNotes = () =>
  (opening ??= (async () => {
    const list: Note[] = [];
    for (const k of await kv.list(KEY)) {
      const t = await kv.get(k).catch(() => null);
      try {
        if (t) list.push(...notesFromFile(t));
      } catch {
        /* a damaged one is skipped, the others stay usable */
      }
    }
    notebook.set({ list });
  })().catch(e => {
    opening = null;
    throw e;
  }));
export const allNotes = () => [...notebook.state.list, ...NOTES];
export async function keepNote(n: Omit<Note, 'id' | 'own'> & { id?: string }) {
  await openNotes();
  const x: Note = {
    ...n,
    id: n.id ?? `own-${crypto.randomUUID()}`,
    title: n.title.trim().slice(0, 120),
    text: n.text.trim().slice(0, 4000),
    own: true,
  };
  if (!x.title || !x.text) throw new Error('A note needs a title and a text.');
  await kv.set(KEY + x.id, notesToFile([x]));
  notebook.set({ list: [x, ...notebook.state.list.filter(o => o.id !== x.id)] });
  return x;
}
/** what the engineers of the AI learned from a design and its trials */
export async function learn(l: Note[]) {
  await openNotes();
  // a combination that held once is not turned back into an idea because nobody tried it out this time
  for (const n of l)
    if (n.proof === 'verified' || !notebook.state.list.some(o => o.id === n.id && o.proof === 'verified')) await keepNote(n);
}
export const teamNotes = () => notebook.state.list.filter(n => n.team);
export async function dropNote(id: string) {
  await kv.del(KEY + id);
  notebook.set({ list: notebook.state.list.filter(o => o.id !== id) });
}
export async function exportNotes() {
  if (await saveFile('notes.json', notesToFile(notebook.state.list), [{ name: 'Notes', extensions: ['json'] }])) say('Notes exported');
}
export async function importNotes() {
  let k = 0;
  for (const f of await openFiles(['json']))
    try {
      const t = new TextDecoder().decode(f.data);
      if (!isNotes(t)) throw new Error('This is not a file of notes.');
      for (const x of notesFromFile(t)) {
        // whether something was tried out can only be said by the program that did it
        const { title, text, area, kind } = x;
        await keepNote({ title, text, area, kind });
        k++;
      }
    } catch (e) {
      say(`Could not import ${f.name}: ${(e as Error).message}`, 'error');
    }
  if (k) say(`Imported ${count(k, 'note')}`);
}
/** the best notes for a question in either language */
export const lookUp = (q: string) => notesFor(q, allNotes(), tr);
