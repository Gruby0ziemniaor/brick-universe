import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Download,
  FileDown,
  FlaskConical,
  Globe2,
  Hammer,
  History,
  Info,
  Keyboard,
  Moon,
  MoreVertical,
  PackageSearch,
  Save,
  Settings as Cog,
  Sun,
  TriangleAlert,
  Upload,
  MessageCircle,
} from 'lucide-react';
import {
  app,
  APP,
  dialog,
  exportLdraw,
  exportProject,
  flush,
  goHome,
  importFiles,
  model,
  patchSettings,
  refs,
  rename,
  save,
  say,
  lib,
  type Screen,
} from './studio.ts';
import { useStore } from './store.ts';
import { Engine } from '../render/engine.ts';
import { Editor } from './editor/editor.ts';
import { Home } from './Home.tsx';
import { BuildOverlay, LeftPanel, RightPanel } from './Build.tsx';
import { FloatingManager } from './panels/ManagerPanel.tsx';
import { requests } from './requests.ts';
import { Dialogs } from './ui/Dialogs.tsx';
import { Btn, IB, MenuButton, TipHost } from './ui/kit.tsx';
const Play = lazy(() => import('./play/Play.tsx')),
  Lab = lazy(() => import('./lab/Lab.tsx')),
  Manual = lazy(() => import('./manual/Manual.tsx'));

const MODES: [Screen, string, typeof Hammer][] = [
  ['build', 'Build', Hammer],
  ['world', 'World', Globe2],
  ['lab', 'Test lab', FlaskConical],
  ['manual', 'Manual', BookOpen],
];
function Top() {
  const s = useStore(app, x => x),
    open = useStore(requests, x => x.chat);
  const p = s.project;
  const inside = s.screen !== 'home' && p;
  return (
    <header className="top">
      <button className="brand" aria-label="All projects" onClick={() => void goHome()}>
        <img src="./icon.svg" alt="" />
        <span>{APP}</span>
      </button>
      {inside && (
        <>
          <input
            className="pname"
            aria-label="Project name"
            key={p.id + p.name}
            defaultValue={p.name}
            size={Math.max(6, Math.min(26, p.name.length))}
            onKeyDown={e => {
              e.stopPropagation();
              if (e.key === 'Enter') e.currentTarget.blur();
              if (e.key === 'Escape') {
                e.currentTarget.value = p.name;
                e.currentTarget.blur();
              }
            }}
            onBlur={e => {
              if (e.target.value.trim() && e.target.value !== p.name) rename(e.target.value);
              else e.target.value = p.name;
            }}
          />
          <span className={'save' + (s.saving === 'error' ? ' error' : '')} role="status">
            {s.saving === 'error' ? 'Not saved' : s.saving === 'saving' ? 'Saving' : s.dirty ? 'Unsaved' : 'Saved'}
          </span>
          <nav className="modes" aria-label="Screens">
            {MODES.map(([m, n, I]) => (
              <button
                key={m}
                aria-label={n}
                aria-current={m === s.screen}
                className={m === s.screen ? 'on' : ''}
                onClick={() => app.set({ screen: m })}
              >
                <I size={16} />
                <span>{n}</span>
              </button>
            ))}
          </nav>
        </>
      )}
      <span className="grow" />
      <IB t="Find sets, vehicles and constructions" onClick={() => dialog('find', inside ? { tab: 'constructions' } : undefined)}>
        <PackageSearch size={17} />
      </IB>
      {inside && (
        <IB
          t="Manager"
          on={s.screen === 'build' ? s.settings.right && s.tab === 'manager' : open}
          onClick={() => {
            if (s.screen !== 'build') requests.set({ chat: !open });
            else if (s.settings.right && s.tab === 'manager') app.set({ tab: 'inspect' });
            else {
              patchSettings({ right: true });
              app.set({ tab: 'manager' });
            }
          }}
        >
          <MessageCircle size={17} />
        </IB>
      )}
      {inside && (
        <IB t="Save" k="Ctrl S" onClick={() => void save(true).then(ok => ok && say('Saved'))}>
          <Save size={17} />
        </IB>
      )}
      <IB
        t={s.settings.theme === 'dark' ? 'Light theme' : 'Dark theme'}
        onClick={() => patchSettings({ theme: s.settings.theme === 'dark' ? 'light' : 'dark' })}
      >
        {s.settings.theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
      </IB>
      <IB t="Settings" onClick={() => dialog('settings')}>
        <Cog size={17} />
      </IB>
      <MenuButton
        t="More"
        items={() => [
          ...(inside
            ? [
                { label: 'Export project', icon: <Download size={15} />, run: () => void exportProject() },
                { label: 'Export for other brick programs (.ldr)', icon: <FileDown size={15} />, run: () => void exportLdraw() },
                {
                  label: 'Add a model from a file',
                  icon: <Upload size={15} />,
                  run: () => {
                    app.set({ screen: 'build' });
                    void importFiles(undefined, true);
                  },
                },
                { label: 'Earlier versions', icon: <History size={15} />, run: () => dialog('history', p.id) },
                null,
              ]
            : []),
          { label: 'Keyboard and mouse', icon: <Keyboard size={15} />, k: '?', run: () => dialog('shortcuts') },
          { label: 'About', icon: <Info size={15} />, run: () => dialog('settings', 'about') },
        ]}
      >
        <MoreVertical size={17} />
      </MenuButton>
    </header>
  );
}
function Toasts() {
  const l = useStore(app, s => s.toasts);
  return (
    <div className="toasts" aria-live="polite">
      {l.map(t => (
        <div key={t.id} className={'toast ' + t.kind}>
          {t.kind !== 'info' && <TriangleAlert size={16} />}
          {t.text}
        </div>
      ))}
    </div>
  );
}
/** The 3D view stays alive while screens change; each screen puts its own scene into it. */
function Stage() {
  const host = useRef<HTMLDivElement>(null);
  const [ed, setEd] = useState<Editor | null>(null);
  const [err, setErr] = useState('');
  const screen = useStore(app, s => s.screen),
    theme = useStore(app, s => s.settings.theme),
    quality = useStore(app, s => s.settings.quality),
    lost = useStore(app, s => s.gpuLost);
  useEffect(() => {
    let e: Engine;
    try {
      e = new Engine(host.current!, app.state.settings.quality === 'auto' ? undefined : app.state.settings.quality);
    } catch (x) {
      setErr((x as Error).message);
      return;
    }
    e.onLost = v => app.set({ gpuLost: v });
    const d = new Editor(e, lib, model);
    d.say = say;
    d.setEdges(app.state.settings.edges);
    refs.engine = e;
    refs.editor = d;
    setEd(d);
    d.frame(false);
    (window as any).__app = {
      app,
      engine: e,
      editor: d,
      lib,
      get model() {
        return model;
      },
    };
    return () => {
      d.dispose();
      e.dispose();
      refs.engine = refs.editor = null;
    };
  }, []);
  useEffect(() => {
    if (!ed) return;
    if (screen === 'build') ed.activate(app.state.settings.theme === 'dark');
    else ed.deactivate();
  }, [ed, screen]);
  useEffect(() => {
    ed?.theme(theme === 'dark');
  }, [ed, theme]);
  useEffect(() => {
    const e = refs.engine;
    if (e) {
      e.auto = quality === 'auto';
      e.setQuality(quality === 'auto' ? (e.software ? 'low' : 'high') : quality);
    }
  }, [ed, quality]);
  const motion = useStore(app, s => s.settings.motion),
    sound = useStore(app, s => s.settings.sound);
  useEffect(() => {
    if (ed) {
      ed.fx.on = motion && !matchMedia('(prefers-reduced-motion:reduce)').matches;
      ed.fx.sound = sound;
    }
  }, [ed, motion, sound]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (app.state.dialog || t.closest('input,textarea,select,[contenteditable]')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void save(true).then(ok => ok && say('Saved'));
        return;
      }
      if (e.key === '?') {
        dialog('shortcuts');
        return;
      }
      if (t.closest('button,[role=dialog],[role=menu]') && /^(Enter| |Arrow.*)$/.test(e.key)) return;
      if (refs.editor?.key(e)) e.preventDefault();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  const show = screen === 'build' || screen === 'world' || screen === 'lab' || screen === 'manual';
  return (
    <div className="body" style={show ? undefined : { display: 'none' }}>
      {screen === 'build' && <LeftPanel editor={ed} />}
      <div
        className="view"
        onDragOver={e => e.preventDefault()}
        onDrop={e => {
          e.preventDefault();
          void Promise.all([...e.dataTransfer.files].map(async f => ({ name: f.name, data: new Uint8Array(await f.arrayBuffer()) }))).then(
            async l => {
              if (l.length) await importFiles(l, true);
            },
          );
        }}
      >
        <div className="gl" ref={host} />
        {ed && screen === 'build' && <BuildOverlay editor={ed} />}
        <Suspense fallback={null}>
          {ed && screen === 'world' && <Play />}
          {ed && screen === 'lab' && <Lab />}
          {ed && screen === 'manual' && <Manual />}
        </Suspense>
        {ed && show && screen !== 'build' && <FloatingManager />}
        {err && (
          <div className="note bad" style={{ position: 'absolute', inset: '30% 20% auto' }}>
            <b>3D graphics could not start on this computer.</b>
            <p style={{ margin: '6px 0' }}>
              Building needs a graphics card with WebGL 2. Update the graphics driver, restart the program and try again. Your projects are
              safe and can still be opened, exported and renamed.
            </p>
            <span className="small muted">{err}</span>
          </div>
        )}
        {lost && (
          <div className="float" style={{ inset: '40% 25% auto', padding: 18, textAlign: 'center' }}>
            <b>The graphics card was reset.</b>
            <p className="soft">Your model is safe. The view comes back on its own; if it does not, restart the program.</p>
            <Btn v="sm" onClick={() => location.reload()}>
              Reload the window
            </Btn>
          </div>
        )}
      </div>
      {screen === 'build' && <RightPanel editor={ed} />}
    </div>
  );
}
export function App() {
  const ready = useStore(app, s => s.ready),
    fatal = useStore(app, s => s.fatal),
    loading = useStore(app, s => s.loading),
    screen = useStore(app, s => s.screen),
    motion = useStore(app, s => s.settings.motion);
  useEffect(() => {
    document.documentElement.dataset.motion = motion ? 'on' : 'off';
  }, [motion]);
  useEffect(
    () =>
      window.desktop?.onMenu(c => {
        if (c === 'close') void flush(false).finally(() => window.desktop!.bye());
      }),
    [],
  );
  useEffect(() => {
    if (ready) return window.desktop?.onOpenProject?.((name, data) => void importFiles([{ name, data }]));
  }, [ready]);
  if (fatal)
    return (
      <div className="boot">
        <img src="./icon.svg" alt="" style={{ animation: 'none' }} />
        <h2>The program could not start</h2>
        <p className="soft">{fatal}</p>
        <Btn v="pri" onClick={() => location.reload()}>
          Try again
        </Btn>
      </div>
    );
  if (!ready)
    return (
      <div className="boot">
        <img src="./icon.svg" alt="" />
        <div className="bar">
          <i style={{ width: `${loading * 100}%` }} />
        </div>
        <span className="soft">Loading the parts library</span>
      </div>
    );
  return (
    <div className="app">
      <Top />
      <div style={{ minHeight: 0, display: 'grid' }}>
        {screen === 'home' && <Home />}
        <Stage />
      </div>
      <Dialogs />
      <Toasts />
      <TipHost />
    </div>
  );
}
