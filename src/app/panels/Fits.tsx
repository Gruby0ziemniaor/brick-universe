/** "What fits here": free points of the selected part, and parts that were tried on it and really hold. */
import { useEffect, useReducer, useState } from 'react';
import type { Editor } from '../editor/editor.ts';
import { COMMON, suggest, taken, type Fit, type PointKind } from '../../core/connect/suggest.ts';
import { lib, model, technicPart, thumbs } from '../studio.ts';
import { useStore } from '../store.ts';
import { tr } from '../i18n/i18n.ts';

const NAMES: Partial<Record<PointKind, string>> = {
  stud: 'Studs',
  tube: 'Sockets underneath',
  pin: 'Pins',
  pinHole: 'Pin holes',
  axle: 'Shafts',
  axleHole: 'Axle holes',
  motor: 'Motor output',
  ball: 'Balls',
  socket: 'Ball sockets',
  bar: 'Bars',
  clip: 'Clips',
  hinge: 'Hinge fingers',
};
/** functional parts come in the colour they usually have; the rest take the colour in use */
const TINT: Record<string, number> = {
  2780: 0,
  6558: 1,
  3673: 71,
  43093: 1,
  6628: 0,
  4519: 71,
  3705: 0,
  32073: 71,
  '32123b': 71,
  3713: 71,
  3647: 72,
  '3648b': 72,
  3649: 71,
  32270: 0,
  32269: 0,
  4716: 71,
  59443: 0,
  61903: 72,
  62520: 72,
  56908: 71,
  32005: 0,
};
const later = () => new Promise<void>(r => setTimeout(r, 0));

export function Fits({ editor, id }: { editor: Editor; id: number }) {
  const version = useStore(editor.st, s => s.version),
    color = useStore(editor.st, s => s.color);
  const [r, setR] = useState<{ free: Map<PointKind, number>; fits: Fit[] } | null>(null);
  const [, tick] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    let dead = false;
    setR(null);
    const t = setTimeout(async () => {
      try {
        await lib.ensure(COMMON.map(c => c[0]));
        const p = editor.index.parts.get(id);
        if (dead || !p) return;
        const l = await suggest(editor.index, lib, id, taken(editor.index.connections(p)), {
          limit: 18,
          from: model.technic ? COMMON.filter(c => technicPart(c[0])) : COMMON,
          turn: async () => {
            await later();
            return !dead;
          },
        });
        if (!dead) setR(l);
      } catch {
        /* without the files of the common parts there is nothing to suggest */
      }
    }, 160);
    return () => {
      dead = true;
      clearTimeout(t);
      editor.tryOut(null);
    };
  }, [id, version]);
  const kinds = r ? [...r.free].filter(k => NAMES[k[0]]) : [];
  const paint = (f: Fit) => TINT[f.part] ?? color;
  return (
    <div className="sec col" data-testid="fits">
      <h3>What fits here</h3>
      {!r ? (
        <p className="muted small">Trying parts on it…</p>
      ) : (
        <>
          {kinds.length > 0 ? (
            <div className="row wrap small" style={{ gap: '3px 12px' }}>
              {kinds.map(([k, n]) => (
                <span key={k} className="soft">
                  {NAMES[k]} <b className="num">{n}</b>
                </span>
              ))}
            </div>
          ) : (
            <p className="muted small">All its connection points are taken.</p>
          )}
          {r.fits.length > 0 && (
            <div className="fits">
              {r.fits.map(f => {
                const c = paint(f),
                  img = thumbs.get(f.part, c),
                  name = lib.byId.get(f.part)?.name.replace(/\s+/g, ' ') ?? f.part;
                if (!img) thumbs.request(f.part, c, tick);
                const show = () => editor.tryOut({ part: f.part, color: c, m: f.m });
                return (
                  <button
                    key={f.part}
                    data-part={f.part}
                    title={f.why ? `${tr(name)}. ${tr(f.why)}` : tr(name)}
                    aria-label={name}
                    onPointerEnter={show}
                    onPointerLeave={() => editor.tryOut(null)}
                    onFocus={show}
                    onBlur={() => editor.tryOut(null)}
                    onClick={() => {
                      editor.tryOut(null);
                      editor.select(model.add([{ part: f.part, color: c, m: f.m.slice() }], 'Add brick'));
                    }}
                  >
                    {img ? <img src={img} alt="" /> : <span className="ph" />}
                  </button>
                );
              })}
            </div>
          )}
          {r.fits.length > 0 && <p className="muted small">Point at a part to see where it goes. Click to add it there.</p>}
          {r.fits.length === 0 && kinds.length > 0 && <p className="muted small">There is no room for the common parts here.</p>}
        </>
      )}
    </div>
  );
}
