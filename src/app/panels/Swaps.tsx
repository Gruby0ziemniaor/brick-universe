/** Similar parts that can take the place of the selected one while everything stays joined. */
import { useEffect, useReducer, useState } from 'react';
import type { Editor } from '../editor/editor.ts';
import { family, swaps, type Swap } from '../../core/connect/swap.ts';
import { lib, model, technicPart, thumbs } from '../studio.ts';
import { useStore } from '../store.ts';
import { tr } from '../i18n/i18n.ts';

export function Swaps({ editor, id }: { editor: Editor; id: number }) {
  const version = useStore(editor.st, s => s.version);
  const [open, setOpen] = useState(false);
  const [l, setL] = useState<Swap[] | null>(null);
  const [, tick] = useReducer((n: number) => n + 1, 0);
  const b = model.bricks.get(id);
  useEffect(() => {
    if (!open || !b) return;
    let dead = false;
    setL(null);
    const t = setTimeout(async () => {
      const from = family(lib, b.part)
        .map(r => r.id)
        .filter(p => !model.technic || technicPart(p));
      try {
        await lib.ensure(from);
      } catch {
        /* those that could be read are tried */
      }
      if (dead) return;
      const r = await swaps(editor.index, lib, id, from, {
        limit: 12,
        turn: async () => {
          await new Promise(r => setTimeout(r, 0));
          return !dead;
        },
      });
      if (!dead) setL(r);
    }, 120);
    return () => {
      dead = true;
      clearTimeout(t);
      editor.tryOut(null);
    };
  }, [id, version, open]);
  if (!b) return null;
  return (
    <div className="sec col" data-testid="swaps">
      <h3>Replace with a similar part</h3>
      {!open ? (
        <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setOpen(true)}>
          Look for replacements
        </button>
      ) : !l ? (
        <p className="muted small">Trying parts in its place…</p>
      ) : !l.length ? (
        <p className="muted small">No similar part keeps all its connections here.</p>
      ) : (
        <>
          <div className="fits">
            {l.map(s => {
              const img = thumbs.get(s.part, b.color),
                name = lib.byId.get(s.part)?.name.replace(/\s+/g, ' ') ?? s.part;
              if (!img) thumbs.request(s.part, b.color, tick);
              const show = () => editor.tryOut({ part: s.part, color: b.color, m: s.m, instead: id });
              return (
                <button
                  key={s.part}
                  data-part={s.part}
                  title={s.teeth ? `${tr(name)}. ${tr('Another number of teeth, so it may no longer mesh.')}` : tr(name)}
                  aria-label={name}
                  onPointerEnter={show}
                  onPointerLeave={() => editor.tryOut(null)}
                  onFocus={show}
                  onBlur={() => editor.tryOut(null)}
                  onClick={() => {
                    editor.tryOut(null);
                    model.update(new Map([[id, { part: s.part, m: s.m.slice() }]]), 'Replace part');
                  }}
                >
                  {img ? <img src={img} alt="" /> : <span className="ph" />}
                </button>
              );
            })}
          </div>
          <p className="muted small">All of them stay joined to the same neighbours and overlap nothing.</p>
        </>
      )}
    </div>
  );
}
