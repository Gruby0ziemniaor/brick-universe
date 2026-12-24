/** The building screen around the 3D view: tools, contextual actions, status, side panels. */
import { useEffect, useRef, type ReactNode } from 'react';
import {
  BookmarkPlus,
  Box,
  Brush,
  Copy,
  Eraser,
  EyeOff,
  FlipHorizontal2,
  Focus,
  Gamepad2,
  Group,
  Magnet,
  MousePointer2,
  PanelLeft,
  PanelRight,
  Pipette,
  Redo2,
  RotateCw,
  Ruler,
  ShieldCheck,
  Sparkles,
  MessageCircle,
  Trash2,
  Undo2,
  Ungroup,
  X,
} from 'lucide-react';
import type { Editor, Tool } from './editor/editor.ts';
import { app, patchSettings, type RightTab } from './studio.ts';
import { useStore } from './store.ts';
import { tr } from './i18n/i18n.ts';
import { Parts } from './panels/Parts.tsx';
import { Inspector } from './panels/Inspector.tsx';
import { AiPanel } from './panels/AiPanel.tsx';
import { ControlsPanel } from './panels/ControlsPanel.tsx';
import { CheckPanel } from './panels/CheckPanel.tsx';
import { ManagerPanel } from './panels/ManagerPanel.tsx';
import { ExplodeButton, ExplodeLabels, ExplodePanel } from './panels/ExplodePanel.tsx';
import { Btn, IB, MenuButton, tip } from './ui/kit.tsx';
import { MODE } from './ui/Technic.tsx';
import { keepSelection } from './library.ts';
import { norm, sub } from '../core/math.ts';

export function Side({ side, children, label }: { side: 'l' | 'r'; children: ReactNode; label: string }) {
  const key = side === 'l' ? 'leftWidth' : 'rightWidth';
  const w = useStore(app, s => s.settings[key]);
  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    const x0 = e.clientX,
      w0 = w,
      t = e.currentTarget;
    t.setPointerCapture(e.pointerId);
    t.classList.add('on');
    const mv = (q: PointerEvent) =>
      app.set(s => ({ settings: { ...s.settings, [key]: Math.max(230, Math.min(560, w0 + (side === 'l' ? 1 : -1) * (q.clientX - x0))) } }));
    const up = () => {
      t.classList.remove('on');
      t.removeEventListener('pointermove', mv);
      t.removeEventListener('pointerup', up);
      patchSettings({});
    };
    t.addEventListener('pointermove', mv);
    t.addEventListener('pointerup', up);
  };
  return (
    <aside className={'side ' + side} style={{ width: w }} aria-label={label}>
      {children}
      <div className="grip" onPointerDown={drag} onDoubleClick={() => patchSettings({ [key]: side === 'l' ? 296 : 340 })} />
    </aside>
  );
}
export const LeftPanel = ({ editor }: { editor: Editor | null }) =>
  useStore(app, s => s.settings.left) ? (
    <Side side="l" label="Parts library">
      <Parts editor={editor} />
    </Side>
  ) : null;
const TABS: [RightTab, string, typeof Box][] = [
  ['inspect', 'Details', Box],
  ['ai', 'AI build', Sparkles],
  ['controls', 'Controls', Gamepad2],
  ['check', 'Check', ShieldCheck],
  ['manager', 'Manager', MessageCircle],
];
export function RightPanel({ editor }: { editor: Editor | null }) {
  return editor ? <Right editor={editor} /> : <Tabs editor={null} />;
}
function Right({ editor }: { editor: Editor }) {
  return useStore(editor.exploded.st, s => s.open) ? (
    <Side side="r" label="Assemblies">
      <ExplodePanel editor={editor} />
    </Side>
  ) : (
    <Tabs editor={editor} />
  );
}
function Tabs({ editor }: { editor: Editor | null }) {
  const open = useStore(app, s => s.settings.right),
    tab = useStore(app, s => s.tab);
  if (!open) return null;
  return (
    <Side side="r" label="Details">
      <div className="tabs" role="tablist">
        {TABS.map(([t, n, I]) => (
          <button key={t} role="tab" aria-selected={t === tab} className={t === tab ? 'on' : ''} onClick={() => app.set({ tab: t })}>
            <I size={17} />
            {n}
          </button>
        ))}
      </div>
      {editor &&
        (tab === 'inspect' ? (
          <Inspector editor={editor} />
        ) : tab === 'ai' ? (
          <AiPanel editor={editor} />
        ) : tab === 'controls' ? (
          <ControlsPanel editor={editor} />
        ) : tab === 'check' ? (
          <CheckPanel editor={editor} />
        ) : (
          <ManagerPanel />
        ))}
    </Side>
  );
}
const GRID: [number, string][] = [
  [20, '1 stud'],
  [10, '½ stud'],
  [5, '¼ stud'],
  [1, 'Fine'],
];
export function BuildOverlay({ editor }: { editor: Editor }) {
  const s = useStore(editor.st, x => x),
    left = useStore(app, x => x.settings.left),
    right = useStore(app, x => x.settings.right),
    apart = useStore(editor.exploded.st, x => x.open);
  const dist = s.measure?.b ? norm(sub(s.measure.b, s.measure.a)) : 0;
  const label = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!s.measure?.b) return;
    const f = () => {
      const e = label.current,
        m = s.measure;
      if (!e || !m?.b) return;
      const v = editor.project(m.a.map((q, i) => (q + m.b![i]) / 2) as [number, number, number]);
      e.style.left = v.x + 'px';
      e.style.top = v.y + 'px';
      e.style.display = v.front ? '' : 'none';
    };
    f();
    editor.engine.onFrame.add(f);
    return () => {
      editor.engine.onFrame.delete(f);
    };
  }, [s.measure]);
  const T = ({ t, n, k, children }: { t: Tool; n: string; k: string; children: ReactNode }) => (
    <IB t={n} k={k} on={s.tool === t} onClick={() => editor.setTool(t)}>
      {children}
    </IB>
  );
  const holding = s.held,
    n = s.selection.size;
  return (
    <>
      <ExplodeButton editor={editor} />
      {apart && <ExplodeLabels editor={editor} />}
      <div className="float tools" role="toolbar" aria-label="Building tools" hidden={apart}>
        <IB t={left ? 'Hide parts' : 'Show parts'} on={left} onClick={() => patchSettings({ left: !left })}>
          <PanelLeft size={17} />
        </IB>
        <i className="sep" />
        <T t="select" n="Select and move" k="V">
          <MousePointer2 size={17} />
        </T>
        <T t="paint" n="Paint" k="P">
          <Brush size={17} />
        </T>
        <T t="erase" n="Erase" k="E">
          <Eraser size={17} />
        </T>
        <T t="pick" n="Pick up a copy" k="I">
          <Pipette size={17} />
        </T>
        <T t="measure" n="Measure" k="M">
          <Ruler size={17} />
        </T>
        <i className="sep" />
        <IB t={s.canUndo ? `Undo ${s.canUndo.toLowerCase()}` : 'Undo'} k="Ctrl Z" disabled={!s.canUndo} onClick={() => editor.undo()}>
          <Undo2 size={17} />
        </IB>
        <IB t={s.canRedo ? `Redo ${s.canRedo.toLowerCase()}` : 'Redo'} k="Ctrl Y" disabled={!s.canRedo} onClick={() => editor.redo()}>
          <Redo2 size={17} />
        </IB>
        <i className="sep" />
        <MenuButton
          t="Snap distance"
          className="btn ghost sm"
          items={() => GRID.map(([g, l]) => ({ label: l, k: g === s.grid ? '✓' : undefined, run: () => editor.st.set({ grid: g }) }))}
        >
          <Magnet size={15} />
          {GRID.find(g => g[0] === s.grid)?.[1]}
        </MenuButton>
        <MenuButton
          t="Turning step"
          className="btn ghost sm"
          items={() =>
            [90, 45, 22.5, 15, 5].map(g => ({ label: g + '°', k: g === s.rot ? '✓' : undefined, run: () => editor.st.set({ rot: g }) }))
          }
        >
          <RotateCw size={14} />
          {s.rot}°
        </MenuButton>
        <MenuButton
          t="Build symmetrically"
          className={'ib' + (s.mirror ? ' on' : '')}
          items={() =>
            (
              [
                ['', 'No symmetry'],
                ['x', 'Mirror left and right'],
                ['z', 'Mirror front and back'],
              ] as const
            ).map(([m, l]) => ({ label: l, k: m === s.mirror ? '✓' : undefined, run: () => editor.st.set({ mirror: m }) }))
          }
        >
          <FlipHorizontal2 size={17} />
        </MenuButton>
        <IB
          t="Outlines"
          on={s.edges}
          onClick={() => {
            editor.setEdges(!s.edges);
            patchSettings({ edges: !s.edges });
          }}
        >
          <Box size={17} />
        </IB>
        <IB t="Show everything" k="F" onClick={() => editor.frame()}>
          <Focus size={17} />
        </IB>
        <i className="sep" />
        <IB t={right ? 'Hide details' : 'Show details'} on={right} onClick={() => patchSettings({ right: !right })}>
          <PanelRight size={17} />
        </IB>
      </div>
      {holding ? (
        <div className="float ctx" role="status">
          <span className="row" style={{ padding: '0 8px' }}>
            <i
              className="dotc"
              style={{
                borderRadius: 9,
                background: holding.clash ? 'var(--bad)' : holding.kind === 'connector' ? 'var(--ok)' : 'var(--warn)',
              }}
            />
            {holding.clash
              ? 'Overlaps another part'
              : holding.kind === 'connector'
                ? `Connects at ${holding.connections} point${holding.connections > 1 ? 's' : ''}`
                : !s.count
                  ? 'On the ground'
                  : s.places === null
                    ? 'Not connected'
                    : s.places
                      ? 'Not connected. Green dots show where it fits.'
                      : 'Nothing in the model takes this part'}
          </span>
          <i className="sepv" />
          <IB t="Turn" k="R" onClick={() => editor.rotate(1)}>
            <RotateCw size={16} />
          </IB>
          <Btn v="ghost sm" onClick={() => editor.rotate(0)}>
            Tip
          </Btn>
          <Btn v="ghost sm" onClick={() => editor.rotate(2)}>
            Roll
          </Btn>
          <IB
            t="Put away"
            k="Esc"
            onClick={() => {
              editor.cancel();
              editor.setTool('select');
            }}
          >
            <X size={16} />
          </IB>
        </div>
      ) : n > 0 && s.tool === 'select' ? (
        <div className="float ctx" role="toolbar" aria-label="Selection">
          <span className="num" style={{ padding: '0 8px' }}>
            <b>{n.toLocaleString('en')}</b> selected
          </span>
          <i className="sepv" />
          <IB t="Turn" k="R" onClick={() => editor.rotate(1)}>
            <RotateCw size={16} />
          </IB>
          <IB t="Duplicate" k="Ctrl D" onClick={() => editor.duplicate()}>
            <Copy size={16} />
          </IB>
          <IB t="Mirror a copy" onClick={() => editor.mirrorSelection('x')}>
            <FlipHorizontal2 size={16} />
          </IB>
          <IB t="Group" k="Ctrl G" disabled={n < 2} onClick={() => editor.group_()}>
            <Group size={16} />
          </IB>
          <IB t="Ungroup" k="Ctrl Shift G" onClick={() => editor.ungroup()}>
            <Ungroup size={16} />
          </IB>
          <IB t="Keep as a construction" onClick={() => void keepSelection()}>
            <BookmarkPlus size={16} />
          </IB>
          <IB t="Hide" k="H" onClick={() => editor.hide()}>
            <EyeOff size={16} />
          </IB>
          <IB t="Delete" k="Del" onClick={() => editor.remove()}>
            <Trash2 size={16} />
          </IB>
        </div>
      ) : s.tool === 'measure' ? (
        <div className="float ctx" role="status">
          <span style={{ padding: '3px 9px' }}>
            {s.measure?.b ? (
              <>
                <b className="num">{(dist * 0.04).toFixed(2)} cm</b> · {(dist / 20).toFixed(2)} studs · across{' '}
                {(Math.abs(s.measure.b[0] - s.measure.a[0]) / 20).toFixed(1)}, along{' '}
                {(Math.abs(s.measure.b[2] - s.measure.a[2]) / 20).toFixed(1)}, up{' '}
                {(Math.abs(s.measure.b[1] - s.measure.a[1]) / 8).toFixed(1)} plates
              </>
            ) : s.measure ? (
              'Click the second point'
            ) : (
              'Click the first point'
            )}
          </span>
        </div>
      ) : s.tool === 'paint' ? (
        <div className="float ctx" role="status">
          <span style={{ padding: '3px 9px' }}>Click parts to paint them. Hold Shift to paint a whole group.</span>
        </div>
      ) : null}
      {s.measure?.b && (
        <div className="lbl num" ref={label}>
          {(dist * 0.04).toFixed(2)} cm
        </div>
      )}
      <div className="float views" aria-label="Views">
        {(
          [
            ['iso', '3D', '4'],
            ['front', 'Front', '1'],
            ['left', 'Side', '2'],
            ['top', 'Top', '3'],
          ] as const
        ).map(([v, l, k]) => (
          <button key={v} aria-label={l + ' view'} style={{ width: 40 }} {...tip(l + ' view', k)} onClick={() => editor.view(v)}>
            {l}
          </button>
        ))}
      </div>
      {s.box && (
        <div
          className="box-sel"
          style={{
            left: Math.min(s.box.x0, s.box.x1),
            top: Math.min(s.box.y0, s.box.y1),
            width: Math.abs(s.box.x1 - s.box.x0),
            height: Math.abs(s.box.y1 - s.box.y0),
          }}
        />
      )}
      <Status editor={editor} />
    </>
  );
}
function Status({ editor }: { editor: Editor }) {
  const count = useStore(editor.st, s => s.count),
    hidden = useStore(editor.st, s => s.hidden),
    tool = useStore(editor.st, s => s.tool),
    technic = useStore(app, s => s.technic);
  const r = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const t = setInterval(() => {
      if (r.current) {
        const e = editor.engine;
        const l = editor.layer.stats();
        r.current.textContent = tr(`${Math.round(e.fps)} fps · ${(l.triangles / 1e6).toFixed(2)} M triangles`);
      }
    }, 700);
    return () => clearInterval(t);
  }, [editor]);
  const apart = useStore(editor.exploded.st, s => s.open);
  const hint = apart
    ? 'Click an assembly to look at it alone · drag to turn the view · Esc puts everything back'
    : tool === 'place'
      ? 'Click to place · R, T, Y turn · Alt ignores overlaps · Esc puts it away'
      : tool === 'select'
        ? 'Drag a part to move it · Shift-drag selects an area · right-drag orbits · wheel zooms'
        : tool === 'erase'
          ? 'Click parts to remove them'
          : '';
  return (
    <div className="status">
      <span>
        <b>{count.toLocaleString('en')}</b> {count === 1 ? 'part' : 'parts'}
      </span>
      {technic && (
        <span className="badge" data-testid="technic-badge">
          {MODE}
        </span>
      )}
      {hidden > 0 && (
        <button onClick={() => editor.unhide()}>
          <b>{hidden}</b> hidden, show all
        </button>
      )}
      <span className="muted hint">{hint}</span>
      <span className="grow" />
      <span className="muted num" ref={r} data-testid="fps" />
    </div>
  );
}
