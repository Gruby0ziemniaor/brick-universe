/** The knowledge base: principles, proven patterns and common mistakes of building with LEGO Technic, and one's own notes. */
import { useEffect, useMemo, useState } from 'react';
import { BookOpen, CircleCheck, Download, Pencil, Plus, Trash2, TriangleAlert, Upload } from 'lucide-react';
import { AREAS, findNotes, NOTE_KINDS, PROOFS, proofOf, type Area, type Note, type NoteKind } from '../../core/brain/brain.ts';
import { TEMPLATES } from '../../core/library/constructions.ts';
import { tr } from '../i18n/i18n.ts';
import { allNotes, dropNote, exportNotes, importNotes, keepNote, notebook, openNotes } from '../notes.ts';
import { app, ask, say } from '../studio.ts';
import { useStore } from '../store.ts';
import { Btn } from './kit.tsx';

const fail = (e: unknown) => say((e as Error).message, 'error');
const Icon = ({ k }: { k: NoteKind }) =>
  k === 'mistake' ? <TriangleAlert size={14} /> : k === 'pattern' ? <CircleCheck size={14} /> : <BookOpen size={14} />;

function Editor({ n, done }: { n?: Note; done: (id?: string) => void }) {
  const [title, setTitle] = useState(n?.title ?? ''),
    [text, setText] = useState(n?.text ?? ''),
    [area, setArea] = useState<Area>(n?.area ?? 'chassis'),
    [kind, setKind] = useState<NoteKind>(n?.kind ?? 'pattern');
  return (
    <form
      className="detail col"
      data-testid="note-editor"
      onSubmit={e => {
        e.preventDefault();
        void keepNote({ id: n?.id, title, text, area, kind }).then(x => done(x.id), fail);
      }}
    >
      <h3>{n ? 'Change the note' : 'New note'}</h3>
      <input className="in" aria-label="Title" placeholder="Title" maxLength={120} value={title} onChange={e => setTitle(e.target.value)} />
      <div className="row" style={{ gap: 8 }}>
        <select className="in" aria-label="Subject" value={area} onChange={e => setArea(e.target.value as Area)}>
          {AREAS.map(([k, name]) => (
            <option key={k} value={k}>
              {name}
            </option>
          ))}
        </select>
        <select className="in" aria-label="Kind of note" value={kind} onChange={e => setKind(e.target.value as NoteKind)}>
          {Object.entries(NOTE_KINDS).map(([k, name]) => (
            <option key={k} value={k}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <textarea
        className="in"
        rows={7}
        aria-label="Text"
        placeholder="What works, with which parts, and why"
        maxLength={4000}
        value={text}
        onChange={e => setText(e.target.value)}
      />
      <div className="row" style={{ gap: 8 }}>
        <Btn v="pri" type="submit" disabled={!title.trim() || !text.trim()}>
          Save
        </Btn>
        <Btn type="button" onClick={() => done()}>
          Cancel
        </Btn>
      </div>
    </form>
  );
}
export function Knowledge({ q, pick }: { q: string; pick?: string }) {
  const own = useStore(notebook, s => s.list);
  const [cur, setCur] = useState(pick ?? ''),
    [edit, setEdit] = useState<Note | 'new' | null>(null);
  useEffect(() => void openNotes().catch(fail), []);
  // one's own notes are read inside, so their list is what the result depends on
  const list = useMemo(() => findNotes(q, allNotes(), tr), [q, own]);
  const shown = list.find(n => n.id === cur) ?? list[0];
  const groups = AREAS.map(([a, name]) => [name, list.filter(n => n.area === a)] as const).filter(g => g[1].length);
  const done = (id?: string) => {
    setEdit(null);
    if (id) setCur(id);
  };
  return (
    <>
      <div className="row wrap" style={{ gap: 8, marginBottom: 12 }}>
        <Btn v="sm" icon={<Plus size={14} />} onClick={() => setEdit('new')}>
          Add my own note
        </Btn>
        <Btn v="sm" icon={<Upload size={14} />} onClick={() => void importNotes().catch(fail)}>
          Import
        </Btn>
        {own.length > 0 && (
          <Btn v="sm" icon={<Download size={14} />} onClick={() => void exportNotes().catch(fail)}>
            Export mine
          </Btn>
        )}
      </div>
      <div className="find">
        <div className="hits" role="group" aria-label="Notes found">
          {groups.map(([name, l]) => (
            <div key={name}>
              <div className="muted small head">{name}</div>
              {l.map(n => (
                <button
                  key={n.id}
                  className={'hit' + (n === shown && !edit ? ' on' : '')}
                  aria-pressed={n === shown}
                  data-id={n.id}
                  onClick={() => {
                    setEdit(null);
                    setCur(n.id);
                  }}
                >
                  <span className="row" style={{ gap: 7 }}>
                    <Icon k={n.kind} />
                    {n.own && !n.team ? <b translate="no">{n.title}</b> : <b>{n.title}</b>}
                  </span>
                </button>
              ))}
            </div>
          ))}
          {!list.length && <div className="note">No note matches.</div>}
        </div>
        {edit ? (
          <Editor key={edit === 'new' ? 'new' : edit.id} n={edit === 'new' ? undefined : edit} done={done} />
        ) : (
          shown && <One key={shown.id} n={shown} edit={() => setEdit(shown)} />
        )}
      </div>
    </>
  );
}
function One({ n, edit }: { n: Note; edit: () => void }) {
  return (
    <div className="detail" data-testid="note">
      {n.own && !n.team ? <h3 translate="no">{n.title}</h3> : <h3>{n.title}</h3>}
      <div className="row small muted" style={{ gap: 7 }}>
        <Icon k={n.kind} />
        <span>{n.team ? 'Written down by the AI after its own work' : n.own ? 'My note' : NOTE_KINDS[n.kind]}</span>
        {proofOf(n) && (
          <span className={'proof ' + proofOf(n)} data-proof={proofOf(n)}>
            {PROOFS[proofOf(n)!]}
          </span>
        )}
      </div>
      <p style={{ lineHeight: 1.6, whiteSpace: 'pre-wrap' }} translate={n.own && !n.team ? 'no' : undefined}>
        {n.text}
      </p>
      {n.modules && (
        <div className="col" style={{ gap: 6 }}>
          <span className="muted small">Ready constructions that show it</span>
          <div className="row wrap" style={{ gap: 6 }}>
            {n.modules.map(m => (
              <button
                key={m}
                className="chip"
                onClick={() => app.set({ dialog: { kind: 'find', data: { tab: 'constructions', pick: m } } })}
              >
                {TEMPLATES.find(t => t.id === m)!.name}
              </button>
            ))}
          </div>
        </div>
      )}
      {n.own && (
        <div className="row" style={{ gap: 8 }}>
          {!n.team && (
            <Btn icon={<Pencil size={14} />} onClick={edit}>
              Change
            </Btn>
          )}
          <Btn
            icon={<Trash2 size={14} />}
            onClick={() =>
              void ask('Delete note?', `“${n.title}” will be deleted.`, 'Delete', true)
                .then(ok => (ok ? dropNote(n.id) : undefined))
                .then(() => app.set({ dialog: { kind: 'find', data: { tab: 'knowledge' } } }))
                .catch(fail)
            }
          >
            Delete
          </Btn>
        </div>
      )}
    </div>
  );
}
