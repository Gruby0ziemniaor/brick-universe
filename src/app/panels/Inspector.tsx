/** Properties of the selection, or of the whole model when nothing is selected. */
import { useMemo, useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronsDown,
  ChevronsUp,
  Eye,
  EyeOff,
  Info,
  Lock,
  LockOpen,
  Paintbrush,
  RotateCw,
  Search,
  Trash2,
} from 'lucide-react';
import type { Editor } from '../editor/editor.ts';
import { dialog, lib, model, thumbs } from '../studio.ts';
import { useStore } from '../store.ts';
import { colorInfo } from '../../render/colors.ts';
import { euler } from '../../core/math.ts';
import { Btn, IB, Num, Range } from '../ui/kit.tsx';
import { Fits } from './Fits.tsx';
import { Groups } from './Groups.tsx';
import { Swaps } from './Swaps.tsx';

const ALIGN = [
  [AlignStartVertical, AlignCenterVertical, AlignEndVertical],
  [AlignStartHorizontal, AlignCenterHorizontal, AlignEndHorizontal],
];

export const cm = (l: number) => (l * 0.04).toFixed(1);
export const grams = (g: number) => (g >= 1000 ? (g / 1000).toFixed(2) + ' kg' : g >= 100 ? Math.round(g) + ' g' : g.toFixed(1) + ' g');
export function Swatch({ code, name = true }: { code: number; name?: boolean }) {
  const c = colorInfo(code);
  return (
    <span className="row" style={{ gap: 6, display: 'inline-flex' }}>
      <i className="dotc" style={{ background: c.hex, opacity: c.alpha ? 0.75 : 1 }} />
      {name && c.name.replace(/_/g, ' ')}
    </span>
  );
}
export function Inspector({ editor }: { editor: Editor }) {
  const sel = useStore(editor.st, s => s.selection),
    version = useStore(editor.st, s => s.version),
    hidden = useStore(editor.st, s => s.hidden),
    missing = useStore(editor.st, s => s.missing);
  const [hinge, setHinge] = useState(0);
  const [, tick] = useState(0);
  const info = useMemo(() => {
    const l = sel.size ? [...sel].map(i => model.bricks.get(i)!).filter(Boolean) : [...model.bricks.values()];
    const b = editor.bounds(l.map(x => x.id));
    const kinds = new Map<string, number>(),
      cols = new Map<number, number>();
    let mass = 0;
    for (const x of l) {
      kinds.set(x.part, (kinds.get(x.part) ?? 0) + 1);
      cols.set(x.color, (cols.get(x.color) ?? 0) + 1);
      mass += lib.get(x.part)?.mass ?? 0;
    }
    return { l, b, mass, kinds: [...kinds].sort((a, b) => b[1] - a[1]), cols: [...cols].sort((a, b) => b[1] - a[1]) };
  }, [sel, version]);
  const joint = useMemo(() => (sel.size ? editor.hinge() : null), [sel, version]);
  const { l, b } = info;
  const one = sel.size === 1 ? l[0] : null;
  const def = one ? lib.get(one.part) : null;
  const size = (
    <div className="kv">
      <span>Width</span>
      <span>{cm(b[3] - b[0])} cm</span>
      <span>Length</span>
      <span>{cm(b[5] - b[2])} cm</span>
      <span>Height</span>
      <span>{cm(b[4] - b[1])} cm</span>
      <span>Weight</span>
      <span>{grams(info.mass)}</span>
    </div>
  );
  if (!model.bricks.size)
    return (
      <div className="pane">
        <div className="note">
          The model is empty. Pick a part on the left and click in the view to place it, or describe a model in the AI tab.
        </div>
      </div>
    );
  if (!sel.size)
    return (
      <div className="pane" style={{ padding: 0 }}>
        <div className="sec col">
          <h3>Model</h3>
          {size}
          <div className="kv">
            <span>Parts</span>
            <span>{l.length.toLocaleString('en')}</span>
            <span>Different parts</span>
            <span>{info.kinds.length}</span>
            <span>Colours</span>
            <span>{info.cols.length}</span>
          </div>
          {hidden > 0 && (
            <Btn v="sm" icon={<Eye size={14} />} onClick={() => editor.unhide()}>
              Show {hidden} hidden
            </Btn>
          )}
          {missing.length > 0 && (
            <div className="note warn">
              {missing.length} part type{missing.length > 1 ? 's are' : ' is'} not in the database and cannot be shown:{' '}
              {missing.slice(0, 6).join(', ')}
            </div>
          )}
        </div>
        <Groups editor={editor} />
        <div className="sec col">
          <h3>Most used</h3>
          {info.kinds.slice(0, 8).map(([id, n]) => (
            <button
              key={id}
              className="row between"
              style={{ textAlign: 'left' }}
              onClick={() => editor.select([...model.bricks.values()].filter(x => x.part === id && !x.hide).map(x => x.id))}
            >
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {lib.byId.get(lib.resolve(id) ?? '')?.name ?? id}
              </span>
              <b className="num">{n}</b>
            </button>
          ))}
        </div>
        <div className="sec col">
          <h3>Colours</h3>
          {info.cols.slice(0, 8).map(([c, n]) => (
            <button
              key={c}
              className="row between"
              onClick={() => editor.select([...model.bricks.values()].filter(x => x.color === c && !x.hide).map(x => x.id))}
            >
              <Swatch code={c} />
              <b className="num">{n}</b>
            </button>
          ))}
        </div>
      </div>
    );
  const move = (d: [number, number, number]) => () => editor.nudge(d);
  const g = editor.st.state.grid;
  const locked = l.every(x => x.lock);
  const e = one ? euler(one.m) : null;
  if (one && !thumbs.get(one.part, one.color)) thumbs.request(one.part, one.color, () => tick(n => n + 1));
  return (
    <div className="pane" style={{ padding: 0 }}>
      <div className="sec">
        {one ? (
          <div className="row" style={{ alignItems: 'flex-start', gap: 12 }}>
            {thumbs.get(one.part, one.color) ? (
              <img src={thumbs.get(one.part, one.color)} width={72} height={72} alt="" />
            ) : (
              <span className="ph" style={{ flex: 'none', width: 72, height: 72, margin: 0 }} />
            )}
            <div style={{ minWidth: 0 }}>
              <b className="sel">{def?.name ?? 'Unknown part'}</b>
              <div className="muted small sel">Part {one.part}</div>
              <div className="small" style={{ marginTop: 3 }}>
                <Swatch code={one.color} />
              </div>
              {def && (
                <Btn
                  v="sm"
                  style={{ marginTop: 6 }}
                  icon={<Info size={13} />}
                  onClick={() => dialog('part', { id: def.id, color: one.color })}
                >
                  About this part
                </Btn>
              )}
            </div>
          </div>
        ) : (
          <div>
            <b>{sel.size.toLocaleString('en')} parts selected</b>
            <div className="muted small">
              {info.kinds.length} different, {info.cols.length} colour{info.cols.length > 1 ? 's' : ''}
            </div>
          </div>
        )}
      </div>
      {one && def && !one.hide && <Fits editor={editor} id={one.id} />}
      {one && def && !one.hide && !one.lock && <Swaps key={one.id} editor={editor} id={one.id} />}
      {!one && !locked && (
        <div className="sec col" data-testid="align">
          <h3>Line up</h3>
          {(
            [
              [0, 'Left to right', ['Left edges', 'Middles, left to right', 'Right edges']],
              [1, 'In height', ['Top edges', 'Middles, top to bottom', 'Bottom edges']],
              [2, 'In depth', ['Front edges', 'Middles, front to back', 'Back edges']],
            ] as const
          ).map(([axis, name, sides]) => (
            <div key={axis} className="row" style={{ gap: 4 }}>
              <span className="small soft" style={{ flex: 1 }}>
                {name}
              </span>
              {sides.map((t, i) => {
                const I = ALIGN[axis === 0 ? 0 : 1][i];
                return (
                  <IB key={t} t={t} onClick={() => editor.align(axis, (['low', 'mid', 'high'] as const)[i])}>
                    <I size={16} />
                  </IB>
                );
              })}
            </div>
          ))}
        </div>
      )}
      {joint && (
        <div className="sec col">
          <h3>Joint ({joint.kind})</h3>
          <Range
            label="Turn"
            min={-180}
            max={180}
            value={hinge}
            fmt={v => v + '°'}
            onChange={v => {
              editor.turnHinge(v - hinge);
              setHinge(v);
            }}
          />
          <p className="muted small">These parts can turn here without coming apart.</p>
        </div>
      )}
      {one && (
        <div className="sec col">
          <h3>Position, in studs and plates</h3>
          <div className="row">
            <Num label="X" value={one.m[0] / 20} step={0.5} onCommit={v => editor.nudge([v * 20 - one.m[0], 0, 0])} />
            <Num label="Y" value={-one.m[1] / 8} step={1} onCommit={v => editor.nudge([0, -v * 8 - one.m[1], 0])} />
            <Num label="Z" value={-one.m[2] / 20} step={0.5} onCommit={v => editor.nudge([0, 0, -v * 20 - one.m[2]])} />
          </div>
          {e && <div className="small muted num">Turned {e.map(v => Math.round(v * 10) / 10 + '°').join(', ')}</div>}
        </div>
      )}
      <div className="sec col">
        <h3>Move by {g ? `${g / 20} stud` : 'fine step'}</h3>
        <div className="row wrap">
          <IB t="Left" onClick={move([-(g || 1), 0, 0])}>
            <ArrowLeft size={16} />
          </IB>
          <IB t="Right" onClick={move([g || 1, 0, 0])}>
            <ArrowRight size={16} />
          </IB>
          <IB t="Back" onClick={move([0, 0, g || 1])}>
            <ArrowUp size={16} />
          </IB>
          <IB t="Front" onClick={move([0, 0, -(g || 1)])}>
            <ArrowDown size={16} />
          </IB>
          <i className="sepv" />
          <IB t="Up one plate" onClick={move([0, -8, 0])}>
            <ChevronsUp size={16} />
          </IB>
          <IB t="Down one plate" onClick={move([0, 8, 0])}>
            <ChevronsDown size={16} />
          </IB>
        </div>
        <div className="row">
          <Btn v="sm" icon={<RotateCw size={13} />} onClick={() => editor.rotate(1)}>
            Turn
          </Btn>
          <Btn v="sm" onClick={() => editor.rotate(0)}>
            Tip
          </Btn>
          <Btn v="sm" onClick={() => editor.rotate(2)}>
            Roll
          </Btn>
        </div>
      </div>
      <div className="sec col">
        <h3>Size and weight</h3>
        {size}
        {def && (
          <div className="kv">
            <span>Connection points</span>
            <span>{def.con.length}</span>
            {def.role.motor && (
              <>
                <span>Motor, about</span>
                <span>
                  {def.role.motor.stall} N·cm, {def.role.motor.rpm} rpm
                </span>
              </>
            )}
            {def.role.gear && (
              <>
                <span>Teeth</span>
                <span>{def.role.gear.teeth}</span>
              </>
            )}
          </div>
        )}
        {def && !def.certified && (
          <div className="note">The shape of this part is not fully certified by LDraw. Weight and overlaps are approximate.</div>
        )}
      </div>
      <div className="sec col">
        <Btn v="sm" icon={<Search size={13} />} onClick={() => editor.selectSame('part')}>
          Select same part
        </Btn>
        <Btn v="sm" icon={<Paintbrush size={13} />} onClick={() => editor.selectSame('color')}>
          Select same colour
        </Btn>
        <Btn v="sm" icon={locked ? <LockOpen size={13} /> : <Lock size={13} />} onClick={() => editor.lock(!locked)}>
          {locked ? 'Unlock' : 'Lock in place'}
        </Btn>
        <Btn v="sm" icon={<EyeOff size={13} />} onClick={() => editor.hide()}>
          Hide
        </Btn>
        <Btn v="sm" icon={<Trash2 size={13} />} onClick={() => editor.remove()}>
          Delete
        </Btn>
      </div>
    </div>
  );
}
