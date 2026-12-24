/** Start page: describe a model, open or organise projects. */
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  Blocks,
  CarFront,
  Copy,
  Download,
  FolderInput,
  FolderOpen,
  History,
  MonitorDown,
  MoreVertical,
  PackageSearch,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { app, ask, askText, create, dialog, exportProject, importFiles, open, refresh, say, store } from './studio.ts';
import { resume, startNew } from './ai.ts';
import { install, installOffer } from './claudepage.ts';
import { IDEAS } from './panels/AiPanel.tsx';
import { useStore } from './store.ts';
import { sets } from './sets.ts';
import { namedVehicle } from '../core/ai/vehicles.ts';
import type { ProjectMeta } from '../core/project/project.ts';
import { Btn, MenuButton } from './ui/kit.tsx';
import { TECHNIC_IDEAS, TechnicNext } from './ui/Technic.tsx';
import { count } from '../core/text.ts';
import { locale } from './i18n/i18n.ts';

export const ago = (t: number) => {
  const s = (Date.now() - t) / 1000;
  return s < 60
    ? 'just now'
    : s < 3600
      ? `${Math.floor(s / 60)} min ago`
      : s < 86400
        ? `${Math.floor(s / 3600)} h ago`
        : s < 86400 * 7
          ? `${Math.floor(s / 86400)} days ago`
          : new Date(t).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' });
};
async function renameP(m: ProjectMeta) {
  const n = await askText('Rename project', m.name, 'Rename');
  if (n?.trim()) {
    await store.patch(m.id, p => {
      p.name = n.trim();
    });
    await refresh();
  }
}
async function move(m: ProjectMeta) {
  const n = await askText('Move to folder', m.folder, 'Move');
  if (n !== null) {
    await store.patch(m.id, p => {
      p.folder = n.trim().slice(0, 60);
    });
    await refresh();
  }
}
async function del(m: ProjectMeta) {
  if (await ask('Delete project?', `“${m.name}” and its history will be deleted. This cannot be undone.`, 'Delete', true)) {
    await store.remove(m.id);
    if (app.state.project?.id === m.id) app.set({ project: null, dirty: false });
    await refresh();
    say('Project deleted');
  }
}
/** in Claude's desktop app the web edition can become a program with its own window and icon */
function InstallOffer() {
  const [offer, setOffer] = useState<'install' | 'open' | null>(null);
  useEffect(() => void installOffer().then(setOffer), []);
  if (!offer) return null;
  return (
    <div className="row" style={{ marginTop: 14 }}>
      <Btn
        v="sm"
        icon={<MonitorDown size={15} />}
        onClick={() =>
          void install(offer)
            .then(installOffer)
            .then(setOffer)
            .catch(() => say('The program could not be installed', 'error'))
        }
      >
        {offer === 'open' ? 'Open the installed program' : 'Install as a program'}
      </Btn>
    </div>
  );
}
/** sets and vehicles that the typed words name */
function Known({ text }: { text: string }) {
  const q = useDeferredValue(text.trim());
  const [ready, setReady] = useState(sets.rows.length > 0);
  const asked = q.length > 2;
  useEffect(() => {
    if (asked && !ready)
      void sets.open().then(
        () => setReady(true),
        () => {},
      );
  }, [asked, ready]);
  const car = asked ? namedVehicle(q) : undefined;
  const found = useMemo(
    () => (asked && ready && q.split(/\s+/).length < 6 ? sets.search(q, 40).filter(s => s.listed && s.parts > 20) : []),
    [q, asked, ready],
  );
  if (!car && !found.length) return null;
  return (
    <div className="row wrap" style={{ gap: 6, marginBottom: 8 }} data-testid="known">
      {car && (
        <button className="chip" onClick={() => dialog('find', { tab: 'vehicles', pick: car.id })}>
          <CarFront size={12} style={{ verticalAlign: -2, marginRight: 5 }} />
          {`Dimensions of the ${car.name}`}
        </button>
      )}
      {found.slice(0, 3).map(s => (
        <button key={s.num} className="chip" onClick={() => dialog('find', { tab: 'sets', q, pick: s.num })}>
          <PackageSearch size={12} style={{ verticalAlign: -2, marginRight: 5 }} />
          {'Set '}
          <span translate="no">
            {s.num.replace(/-1$/, '')} {s.name}
          </span>
        </button>
      ))}
    </div>
  );
}
function Card({ m }: { m: ProjectMeta }) {
  const fail = (f: () => Promise<unknown>) => () => void f().catch(e => say((e as Error).message, 'error'));
  return (
    <div
      className="card"
      role="button"
      tabIndex={0}
      aria-label={`Open ${m.name}`}
      data-testid="project-card"
      onClick={() => void open(m.id)}
      onKeyDown={e => {
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          void open(m.id);
        }
      }}
    >
      <div className="pic">
        {m.thumb ? <img src={m.thumb} alt="" draggable={false} /> : <span className="small">{m.bricks ? 'No preview' : 'Empty'}</span>}
      </div>
      <div className="tx">
        <b translate="no">{m.name}</b>
        <span className="muted small">
          {count(m.bricks, 'part')} · {ago(m.modified)}
        </span>
        {m.job && (
          <Btn
            v="sm full"
            style={{ marginTop: 9 }}
            icon={<Sparkles size={13} />}
            onClick={e => {
              e.stopPropagation();
              void open(m.id).then(() => {
                app.set({ tab: 'ai' });
                void resume();
              });
            }}
          >
            Continue building
          </Btn>
        )}
      </div>
      <MenuButton
        t="Project actions"
        className="ib sm more"
        items={() => [
          { label: 'Rename', icon: <Pencil size={15} />, run: fail(() => renameP(m)) },
          {
            label: 'Duplicate',
            icon: <Copy size={15} />,
            run: fail(async () => {
              await store.duplicate(m.id);
              await refresh();
            }),
          },
          { label: 'Move to folder', icon: <FolderInput size={15} />, run: fail(() => move(m)) },
          { label: 'Earlier versions', icon: <History size={15} />, run: () => dialog('history', m.id) },
          { label: 'Export', icon: <Download size={15} />, run: fail(() => exportProject(m.id)) },
          null,
          { label: 'Delete', icon: <Trash2 size={15} />, bad: true, run: fail(() => del(m)) },
        ]}
      >
        <MoreVertical size={16} />
      </MenuButton>
    </div>
  );
}
export function Home() {
  const projects = useStore(app, s => s.projects),
    technic = useStore(app, s => s.settings.technic);
  const [q, setQ] = useState(''),
    [text, setText] = useState(''),
    [folder, setFolder] = useState<string | null>(null),
    [sort, setSort] = useState('recent');
  const folders = useMemo(() => [...new Set(projects.map(p => p.folder).filter(Boolean))].sort(), [projects]);
  const cur = folder && folders.includes(folder) ? folder : null;
  const list = projects
    .filter(p => (!cur || p.folder === cur) && p.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : sort === 'size' ? b.bricks - a.bricks : b.modified - a.modified));
  return (
    <main className="home">
      <div className="in-w">
        <section className="hero">
          <h1>What do you want to build?</h1>
          <form
            className="ask"
            onSubmit={e => {
              e.preventDefault();
              void startNew(text);
            }}
          >
            <input
              aria-label="Describe a model"
              placeholder="A red supercar with a spoiler"
              value={text}
              onChange={e => setText(e.target.value)}
            />
            <Btn
              v="pri"
              type="submit"
              style={{ height: 40, padding: '0 18px', borderRadius: 9 }}
              icon={<Sparkles size={16} />}
              disabled={!text.trim()}
            >
              Build it
            </Btn>
          </form>
          <TechnicNext />
          <Known text={text} />
          <div className="row wrap" style={{ gap: 6 }}>
            {(technic ? TECHNIC_IDEAS : IDEAS).slice(0, 8).map(i => (
              <button key={i} className="chip" onClick={() => void startNew(i)}>
                {i}
              </button>
            ))}
          </div>
          <div className="row wrap" style={{ gap: 8, marginTop: 14 }}>
            <Btn icon={<PackageSearch size={15} />} onClick={() => dialog('find')}>
              Official sets
            </Btn>
            <Btn icon={<CarFront size={15} />} onClick={() => dialog('find', { tab: 'vehicles' })}>
              Real vehicles
            </Btn>
            <Btn icon={<Blocks size={15} />} onClick={() => dialog('find', { tab: 'constructions' })}>
              Constructions
            </Btn>
          </div>
          <InstallOffer />
        </section>
        <div className="row wrap" style={{ margin: '6px 0 16px' }}>
          <h2 style={{ marginRight: 6 }}>Projects</h2>
          {folders.length > 0 && (
            <>
              <button className={'chip' + (cur === null ? ' on' : '')} onClick={() => setFolder(null)}>
                All
              </button>
              {folders.map(f => (
                <button key={f} className={'chip' + (cur === f ? ' on' : '')} onClick={() => setFolder(f)}>
                  <FolderOpen size={12} style={{ verticalAlign: -2, marginRight: 5 }} />
                  {f}
                </button>
              ))}
            </>
          )}
          <span className="grow" />
          {projects.length > 4 && (
            <>
              <div className="search" style={{ width: 200 }}>
                <Search size={15} />
                <input
                  className="in"
                  aria-label="Search projects"
                  placeholder="Search projects"
                  value={q}
                  onChange={e => setQ(e.target.value)}
                />
              </div>
              <select className="in" style={{ width: 128 }} aria-label="Sort projects" value={sort} onChange={e => setSort(e.target.value)}>
                <option value="recent">Newest first</option>
                <option value="name">By name</option>
                <option value="size">Largest first</option>
              </select>
            </>
          )}
          <Btn icon={<Upload size={15} />} onClick={() => void importFiles()}>
            Import
          </Btn>
          <Btn v="pri" icon={<Plus size={16} />} onClick={() => void create('New project', cur ?? '')}>
            New project
          </Btn>
        </div>
        {list.length ? (
          <div className="cards">
            {list.map(m => (
              <Card key={m.id} m={m} />
            ))}
          </div>
        ) : (
          <div className="note" style={{ padding: 26, textAlign: 'center' }}>
            {projects.length
              ? 'No project matches.'
              : 'No projects yet. Describe a model above, start with an empty one, or import a .brick, .ldr or .mpd file.'}
          </div>
        )}
      </div>
    </main>
  );
}
