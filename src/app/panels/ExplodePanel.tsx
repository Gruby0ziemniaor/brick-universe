/** The model taken apart: the button that starts it, the list of assemblies, and their names in the 3D view. */
import { useEffect, useMemo, useRef } from 'react';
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
  Settings2,
  Spline,
  Tag,
  Zap,
} from 'lucide-react';
import type { Editor } from '../editor/editor.ts';
import { SYSTEMS } from '../editor/explode.ts';
import { say } from '../studio.ts';
import { useStore } from '../store.ts';
import { Btn, IB, Range } from '../ui/kit.tsx';
import { PURPOSE, type Assembly, type System } from '../../core/analysis/assemblies.ts';

export const TAKE_APART = 'ROZŁÓŻ KONSTRUKCJĘ',
  PUT_TOGETHER = 'ZŁÓŻ KONSTRUKCJĘ';
const ICONS: Record<System, typeof Car> = {
  cabin: Car,
  body: Car,
  chassis: Blocks,
  engine: Zap,
  electrics: Battery,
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
  return (
    <div className="pane" style={{ padding: 0 }} data-testid="explode-panel">
      <div className="sec col" style={{ gap: 11 }}>
        <span className="soft small">
          {s.list.length} assemblies, {parts.toLocaleString('en')} parts. Your model is not changed.
        </span>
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
      {chosen && (
        <div className="sec col" style={{ gap: 4 }} data-testid="assembly-info">
          <b>{chosen.name}</b>
          <span className="soft small">{PURPOSE[chosen.system]}</span>
        </div>
      )}
      <ul className="asm" aria-label="Assemblies">
        {s.list.map(a => (
          <Row key={a.key} a={a} editor={editor} on={s.focus.has(a.key)} hidden={s.hidden.has(a.key)} fixed={s.fixed.has(a.key)} />
        ))}
      </ul>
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
    labels = useStore(x.st, s => s.labels);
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
