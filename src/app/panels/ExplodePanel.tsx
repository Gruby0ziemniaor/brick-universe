/** The model taken apart: the button that starts it, the list of assemblies, and their names in the 3D view. */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Battery,
  Blocks,
  Car,
  CircleDot,
  Cog,
  Eye,
  EyeOff,
  Layers,
  LifeBuoy,
  MoveDiagonal,
  PackageOpen,
  Pause,
  Pencil,
  Play,
  Replace,
  Save,
  Settings2,
  StepBack,
  StepForward,
  Undo2,
  Spline,
  Tag,
  Zap,
} from 'lucide-react';
import type { Editor } from '../editor/editor.ts';
import { SYSTEMS } from '../editor/explode.ts';
import { tr } from '../i18n/i18n.ts';
import { keepSelection } from '../library.ts';
import { app, say, thumbs } from '../studio.ts';
import { useStore } from '../store.ts';
import { Btn, IB, Range, Seg } from '../ui/kit.tsx';
import { count } from '../../core/text.ts';
import type { Removal } from '../../core/analysis/dismantle.ts';
import { PURPOSE, type Assembly, type System } from '../../core/analysis/assemblies.ts';

export const TAKE_APART = 'DISASSEMBLE INTO COMPONENTS',
  PUT_TOGETHER = 'REASSEMBLE';
const ICONS: Record<System, typeof Car> = {
  cabin: Car,
  body: Car,
  chassis: Blocks,
  engine: Zap,
  electrics: Battery,
  pistons: Zap,
  gearbox: Settings2,
  drive: Cog,
  differential: Settings2,
  steering: LifeBuoy,
  suspension: Spline,
  wheels: CircleDot,
  module: MoveDiagonal,
  level: Layers,
};
export function takeApart(editor: Editor) {
  if (!editor.exploded.start()) say('This model is a single piece, there is nothing to take apart', 'warn');
}
export function ExplodeButton({ editor }: { editor: Editor }) {
  const open = useStore(editor.exploded.st, s => s.open && s.goal > 0),
    count = useStore(editor.st, s => s.count);
  if (count < 2) return null;
  return (
    <button
      className={'float apart' + (open ? ' on' : '')}
      data-testid="explode"
      onClick={() => (open ? editor.exploded.stop() : takeApart(editor))}
    >
      <PackageOpen size={17} />
      {open ? PUT_TOGETHER : TAKE_APART}
    </button>
  );
}
const grams = (g: number) => (g < 1 ? '<1 g' : g < 1000 ? `${Math.round(g)} g` : `${(g / 1000).toFixed(2)} kg`);
export function ExplodePanel({ editor }: { editor: Editor }) {
  const x = editor.exploded,
    s = useStore(x.st, v => v);
  const parts = s.list.reduce((n, a) => n + a.parts.length, 0);
  const chosen = s.focus.size === 1 ? s.list.find(a => s.focus.has(a.key)) : undefined;
  if (s.bench) return <Bench editor={editor} />;
  return (
    <div className="pane" style={{ padding: 0 }} data-testid="explode-panel">
      <div className="sec col" style={{ gap: 11 }}>
        <span className="soft small">
          {s.list.length} assemblies, {parts.toLocaleString('en')} parts. Your model is not changed.
        </span>
        <Seg
          value={s.step === null ? 'all' : 'step'}
          options={[
            ['all', 'All at once'],
            ['step', 'Step by step'],
          ]}
          onChange={v => x.stepwise(v === 'step')}
        />
        {s.step !== null && <Steps editor={editor} />}
      </div>
      <div className="sec col" style={{ gap: 11 }} hidden={s.step !== null}>
        <Range label="Taken apart" min={0} max={100} value={Math.round(s.t * 100)} onChange={v => x.set(v / 100)} fmt={v => v + '%'} />
        <Range
          label="Space between the parts inside"
          min={0}
          max={100}
          value={Math.round(s.spread * 100)}
          onChange={v => x.spread(v / 100)}
          fmt={v => v + '%'}
        />
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <Btn v="sm" onClick={() => x.all()}>
            Take all off
          </Btn>
          <Btn v="sm" disabled={!s.focus.size} onClick={() => x.only([...s.focus])}>
            Only the chosen
          </Btn>
          <span className="grow" />
          <IB t={s.labels ? 'Hide names' : 'Show names'} on={s.labels} onClick={() => x.st.set({ labels: !s.labels })}>
            <Tag size={16} />
          </IB>
        </div>
      </div>
      <div className="sec">
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }} role="group" aria-label="Show a system">
          {SYSTEMS.map(([n, l]) => {
            const k = x.system(l);
            const on = k.length > 0 && s.focus.size === k.length && k.every(i => s.focus.has(i));
            return s.list.some(a => a.system === l[0]) ? (
              <button key={n} className={'chip' + (on ? ' on' : '')} aria-pressed={on} onClick={() => x.focus(k)}>
                {n}
              </button>
            ) : null;
          })}
          {(s.focus.size > 0 || s.hidden.size > 0) && (
            <button className="chip" onClick={() => x.showAll()}>
              Show all
            </button>
          )}
        </div>
      </div>
      {chosen && <Chosen a={chosen} editor={editor} />}
      <ul className="asm" aria-label="Assemblies">
        {s.list.map(a => (
          <Row key={a.key} a={a} editor={editor} on={s.focus.has(a.key)} hidden={s.hidden.has(a.key)} fixed={s.fixed.has(a.key)} />
        ))}
      </ul>
    </div>
  );
}
/** where to look for another one of the same kind */
const OTHERS: Partial<Record<System, string>> = {
  chassis: 'Chassis',
  suspension: 'Suspension',
  steering: 'Steering',
  differential: 'Differentials',
  gearbox: 'Gears',
  drive: 'Gears',
  engine: 'Motor mounts',
  pistons: 'Engines',
  module: 'Mechanical arms',
};
function Chosen({ a, editor }: { a: Assembly; editor: Editor }) {
  const x = editor.exploded,
    s = useStore(x.st, v => v);
  const hold = s.steps.find(r => r.key === a.key);
  const edit = () => {
    x.stop(true);
    editor.select(a.parts);
    editor.frame(true);
    app.set({ tab: 'inspect' });
  };
  const save = async () => {
    editor.select(a.parts);
    await keepSelection().finally(() => editor.select([]));
  };
  return (
    <div className="sec col" style={{ gap: 6 }} data-testid="assembly-info">
      <b>{a.name}</b>
      <span className="soft small">{PURPOSE[a.system]}</span>
      {hold && <span className="soft small">{holds(hold)}</span>}
      <div className="row wrap" style={{ gap: 6 }}>
        {a.parts.length > 1 && (
          <Btn v="sm" icon={<PackageOpen size={14} />} onClick={() => x.bench(a.key)}>
            Take it apart
          </Btn>
        )}
        <Btn v="sm" icon={<Pencil size={14} />} onClick={edit}>
          Edit its parts
        </Btn>
        {OTHERS[a.system] && (
          <Btn
            v="sm"
            icon={<Replace size={14} />}
            onClick={() => {
              x.stop(true);
              app.set({
                dialog: {
                  kind: 'find',
                  data: { tab: 'constructions', q: tr(OTHERS[a.system]!), instead: { name: tr(a.name), parts: a.parts } },
                },
              });
            }}
          >
            Exchange it
          </Btn>
        )}
        <Btn v="sm" icon={<Save size={14} />} onClick={() => void save().catch(e => say((e as Error).message, 'error'))}>
          Save for other models
        </Btn>
      </div>
    </div>
  );
}
/** what has to be pulled to get it off */
export function holds(r: Removal): string {
  const l = [
    r.pins ? count(r.pins, 'pin') : '',
    r.axles ? count(r.axles, 'axle') : '',
    r.studs ? count(r.studs, 'stud') : '',
    r.other ? count(r.other, 'other joint') : '',
  ].filter(Boolean);
  if (!l.length) return 'Nothing holds it: it can be lifted off.';
  return `Held by ${l.join(', ')}`;
}
function Transport({
  n,
  all,
  playing,
  go,
  play,
}: {
  n: number;
  all: number;
  playing: number;
  go: (n: number) => void;
  play: (w: -1 | 0 | 1) => void;
}) {
  return (
    <div className="row wrap" style={{ gap: 6 }}>
      <Btn
        v="sm"
        icon={<StepBack size={14} />}
        disabled={n === 0}
        onClick={() => {
          play(0);
          go(n - 1);
        }}
      >
        Put back
      </Btn>
      <Btn
        v="sm"
        icon={<StepForward size={14} />}
        disabled={n === all}
        onClick={() => {
          play(0);
          go(n + 1);
        }}
      >
        Take off
      </Btn>
      <Btn
        v="sm"
        icon={playing ? <Pause size={14} /> : <Play size={14} />}
        disabled={!all}
        onClick={() => play(playing ? 0 : n === all ? -1 : 1)}
      >
        {playing ? 'Stop' : n === all ? 'Put it all together' : 'Take it all apart'}
      </Btn>
    </div>
  );
}
function Steps({ editor }: { editor: Editor }) {
  const x = editor.exploded,
    s = useStore(x.st, v => v);
  const n = s.step ?? 0,
    next = s.steps[n];
  const name = (k: string) => s.list.find(a => a.key === k)?.name ?? '';
  const left = s.list.filter(a => !s.steps.some(r => r.key === a.key || r.with.includes(a.key)));
  return (
    <div className="col" style={{ gap: 8 }} data-testid="steps">
      <span className="soft small">
        Step {n} of {s.steps.length}
      </span>
      {next ? (
        <>
          <b>
            Next: <span>{name(next.key)}</span>
          </b>
          <span className="soft small">{holds(next)}</span>
          {next.to.length > 0 && (
            <span className="soft small">
              Fixed to: <span>{next.to.map(t => tr(t)).join(', ')}</span>
            </span>
          )}
          {next.with.length > 0 && (
            <span className="soft small">
              Comes off with it: <span>{next.with.map(k => tr(name(k))).join(', ')}</span>
            </span>
          )}
        </>
      ) : (
        <b>
          What stays: <span>{left.map(a => tr(a.name)).join(', ')}</span>
        </b>
      )}
      <Transport n={n} all={s.steps.length} playing={s.playing} go={v => x.toStep(v)} play={w => x.play(w)} />
    </div>
  );
}
/** one assembly alone, taken apart lot by lot */
function Bench({ editor }: { editor: Editor }) {
  const x = editor.exploded,
    s = useStore(x.st, v => v),
    b = s.bench!;
  const a = s.list.find(q => q.key === b.key)!;
  const next = b.lots[b.n] ?? [];
  const rows = useMemo(() => x.lot(next), [b.key, b.n]);
  return (
    <div className="pane" style={{ padding: 0 }} data-testid="bench">
      <div className="sec col" style={{ gap: 8 }}>
        <Btn v="sm" icon={<Undo2 size={14} />} onClick={() => x.bench(null)}>
          Back to the whole model
        </Btn>
        <b>{a.name}</b>
        <span className="soft small">
          {a.parts.length} {a.parts.length === 1 ? 'part' : 'parts'} · {grams(a.mass)}
        </span>
        <span className="soft small">
          Step {b.n} of {b.lots.length}
        </span>
        <Transport n={b.n} all={b.lots.length} playing={s.playing} go={v => x.toLot(v)} play={w => x.play(w)} />
      </div>
      <div className="sec col" style={{ gap: 6 }}>
        <h3>{next.length ? 'Comes off next' : 'All parts are off'}</h3>
        {rows.map(r => (
          <Piece key={r.part + r.color} {...r} />
        ))}
      </div>
    </div>
  );
}
function Piece({ part, name, color, n }: { part: string; name: string; color: number; n: number }) {
  const [, tick] = useState(0);
  const src = thumbs.get(part, color);
  useEffect(() => {
    if (!src) thumbs.request(part, color, () => tick(v => v + 1));
  }, [part, color]);
  return (
    <div className="row" style={{ gap: 9 }}>
      {src ? <img src={src} width={34} height={34} alt="" /> : <span style={{ width: 34, height: 34 }} />}
      <span className="small">
        <b>{n}×</b> <span>{name}</span>
      </span>
    </div>
  );
}
function Row({ a, editor, on, hidden, fixed }: { a: Assembly; editor: Editor; on: boolean; hidden: boolean; fixed: boolean }) {
  const x = editor.exploded,
    I = ICONS[a.system];
  const still = !a.move.some(v => v !== 0);
  return (
    <li className={(on ? 'on' : '') + (hidden ? ' off' : '')}>
      <button className="nm" aria-pressed={on} onClick={() => x.focus([a.key])}>
        <I size={16} />
        <span>
          {a.name}
          <small>
            {a.parts.length} {a.parts.length === 1 ? 'part' : 'parts'} · {grams(a.mass)}
          </small>
        </span>
      </button>
      {!still && (
        <IB sm t={fixed ? 'Take it off' : 'Put it back on'} on={!fixed} onClick={() => x.toggle(a.key)}>
          <PackageOpen size={15} />
        </IB>
      )}
      <IB sm t={hidden ? 'Show' : 'Hide'} onClick={() => x.hide(a.key)}>
        {hidden ? <EyeOff size={15} /> : <Eye size={15} />}
      </IB>
    </li>
  );
}
/** names beside the assemblies, kept apart from each other, with a thin line to what they name */
export function ExplodeLabels({ editor }: { editor: Editor }) {
  const x = editor.exploded,
    list = useStore(x.st, s => s.list),
    hidden = useStore(x.st, s => s.hidden),
    focus = useStore(x.st, s => s.focus),
    labels = useStore(x.st, s => s.labels && !s.bench);
  const box = useRef<HTMLDivElement>(null),
    svg = useRef<SVGSVGElement>(null);
  const shown = useMemo(
    () => (labels ? list.filter(a => !hidden.has(a.key) && (!focus.size || focus.has(a.key))) : []),
    [list, hidden, focus, labels],
  );
  useEffect(() => {
    const f = () => {
      const host = box.current,
        lines = svg.current;
      if (!host || !lines) return;
      const t = x.st.state.t;
      const W = editor.engine.width,
        H = editor.engine.height;
      const l = shown.flatMap((a, i) => {
        const e = host.children[i] as HTMLElement | undefined,
          line = lines.children[i] as SVGLineElement | undefined,
          c = x.centre(a.key);
        if (!e || !line) return [];
        const p = c && editor.project(c);
        const show = !!p && p.front && t > 0.35 && p.x > 0 && p.y > 0 && p.x < W && p.y < H;
        e.style.opacity = line.style.opacity = show ? String(Math.min(1, (t - 0.35) * 3)) : '0';
        if (!show) return [];
        const w = e.offsetWidth,
          left = p.x < W / 2;
        return [
          { e, line, p, w, h: e.offsetHeight, x: left ? Math.max(6, p.x - w - 46) : Math.min(W - w - 6, p.x + 46), y: p.y - 12, left },
        ];
      });
      // from top to bottom, each label moves down until it is clear of the ones before it
      l.sort((a, b) => a.y - b.y);
      l.forEach((a, i) => {
        for (let k = 0; k < i; k++) {
          const b = l[k];
          if (a.x < b.x + b.w + 6 && a.x + a.w + 6 > b.x && a.y < b.y + b.h + 4 && a.y + a.h + 4 > b.y) {
            a.y = b.y + b.h + 4;
            k = -1;
          }
        }
        a.y = Math.min(a.y, H - 60);
        a.e.style.transform = `translate(${a.x}px,${a.y}px)`;
        a.line.setAttribute('x1', String(a.p.x));
        a.line.setAttribute('y1', String(a.p.y));
        a.line.setAttribute('x2', String(a.left ? a.x + a.w : a.x));
        a.line.setAttribute('y2', String(a.y + a.h / 2));
      });
    };
    f();
    editor.engine.onFrame.add(f);
    return () => {
      editor.engine.onFrame.delete(f);
    };
  }, [shown, editor]);
  return (
    <>
      <svg className="asm-lines" ref={svg} aria-hidden>
        {shown.map(a => (
          <line key={a.key} />
        ))}
      </svg>
      <div className="asm-labels" ref={box} aria-hidden>
        {shown.map(a => (
          <span key={a.key}>{a.name}</span>
        ))}
      </div>
    </>
  );
}
