/** Everything the program knows about one part: numbers, colours, size, connections, what it does, what it works with and where it was used. */
import { useEffect, useMemo, useReducer, useState } from 'react';
import { ExternalLink, Hand, PackageSearch } from 'lucide-react';
import { family } from '../../core/connect/swap.ts';
import { COMMON } from '../../core/connect/suggest.ts';
import { kindOf, mates, mechanics, points, POINTS } from '../../core/parts/card.ts';
import type { PartDef } from '../../core/parts/library.ts';
import type { Made } from '../../core/sets/sets.ts';
import { count } from '../../core/text.ts';
import { colorInfo } from '../../render/colors.ts';
import { grams } from '../panels/Inspector.tsx';
import { sets } from '../sets.ts';
import { app, closeDialog, dialog, lib, patchSettings, refs, technicPart, thumbs } from '../studio.ts';
import { useStore } from '../store.ts';
import { Btn, Modal } from './kit.tsx';

const cm = (l: number) => (l * 0.04).toFixed(1);
const clean = (n: string) => n.replace(/\s+/g, ' ').trim();

export function hold(part: string, color?: number) {
  if (color !== undefined) refs.editor?.paint(color);
  void refs.editor?.hold(part);
  const s = app.state.settings;
  patchSettings({ recent: [part, ...s.recent.filter(i => i !== part)].slice(0, 60) });
}
export function PartCard({ id, color }: { id: string; color?: number }) {
  const [def, setDef] = useState<PartDef | null>(null),
    [made, setMade] = useState<Made[] | null>(null),
    [tint, setTint] = useState(color ?? 71),
    [all, setAll] = useState(false);
  const [, tick] = useReducer((n: number) => n + 1, 0);
  const inside = useStore(app, s => s.project && s.screen === 'build');
  const row = lib.byId.get(id);
  useEffect(() => {
    let on = true;
    void lib.ensure([id, ...COMMON.map(c => c[0])]).then(() => on && setDef(lib.get(id) ?? null));
    sets.made(id).then(
      l => {
        if (!on) return;
        setMade(l);
        // a colour in which it really exists
        if (color === undefined && l[0]) setTint(l[0].color);
      },
      () => on && setMade([]),
    );
    return () => {
      on = false;
    };
  }, [id]);
  const kin = useMemo(() => family(lib, id, 12), [id]);
  const goes = useMemo(() => (def ? mates(def, lib) : []), [def]);
  if (!row)
    return (
      <Modal title="Part" onClose={closeDialog}>
        <div className="note">This part is not in the parts database.</div>
      </Modal>
    );
  const u = row.uses;
  const pic = (part: string, c: number) => {
    const url = thumbs.get(part, c);
    if (!url) thumbs.request(part, c, tick);
    return url;
  };
  const allowed = !app.state.technic || technicPart(id);
  const [w, h, l] = row.size;
  const own = made?.filter(m => m.how === 0) ?? [];
  const near = made?.filter(m => m.how > 0) ?? [];
  const shown = all ? [...own, ...near] : (own.length ? own : near).slice(0, 24);
  const facts = def ? mechanics(def) : [];
  return (
    <Modal title={clean(row.name)} wide={860} onClose={closeDialog}>
      <div className="card2" data-testid="part-card">
        <div className="col" style={{ gap: 12 }}>
          <div className="shot">{pic(id, tint) ? <img src={pic(id, tint)} alt="" /> : <span className="ph" />}</div>
          {inside && (
            <Btn
              v="pri"
              icon={<Hand size={15} />}
              disabled={!allowed}
              onClick={() => {
                closeDialog();
                hold(id, tint);
              }}
            >
              Use this part
            </Btn>
          )}
          {!allowed && <div className="note small">This model is LEGO Technic only, and this part is not Technic.</div>}
          {!!u && (
            <Btn
              icon={<PackageSearch size={15} />}
              onClick={() => dialog('find', { tab: 'sets', part: { part: id, name: clean(row.name) } })}
            >
              Sets with this part
            </Btn>
          )}
          <a className="btn" href={`https://rebrickable.com/search/?q=${encodeURIComponent(id)}`} target="_blank" rel="noreferrer">
            <ExternalLink size={14} />
            Look it up at Rebrickable
          </a>
          <a className="btn" href={`https://www.bricklink.com/v2/search.page?q=${encodeURIComponent(id)}`} target="_blank" rel="noreferrer">
            <ExternalLink size={14} />
            Look it up at BrickLink
          </a>
        </div>
        <div className="col" style={{ gap: 14, minWidth: 0 }}>
          <div className="kv">
            <span>Design number</span>
            <span className="sel" translate="no">
              {id}
            </span>
            <span>Kind</span>
            <span>{kindOf(lib, id)}</span>
            <span>Size</span>
            <span>
              {cm(w)} × {cm(l)} × {cm(h)} cm
            </span>
            {row.mass > 0 && (
              <>
                <span>{def?.role.motor ? 'Weight, published' : 'Weight, worked out from the shape'}</span>
                <span>{grams(def?.mass ?? row.mass)}</span>
              </>
            )}
            {u && (
              <>
                <span>In official sets</span>
                <span translate="no">{u.first === u.last ? u.first : `${u.first}–${u.last}`}</span>
                <span>Number of sets</span>
                <span>{u.sets.toLocaleString('en')}</span>
                <span>Of these, Technic</span>
                <span>{u.technic.toLocaleString('en')}</span>
              </>
            )}
            <span>3D shape</span>
            <span>{row.custom ? 'Your own file' : def && !def.certified ? 'LDraw, not fully certified' : 'LDraw, certified'}</span>
          </div>
          {u?.mould && <p className="muted small">The years and sets are known for another version of this part.</p>}
          {!u && !row.custom && <p className="muted small">No official set in the list has this very part number.</p>}
          {row.custom && <p className="muted small">This is a part of your own. It is never counted as an official one.</p>}
          {facts.length > 0 && (
            <div>
              <h4>What it does</h4>
              <div className="kv">{facts.map(([k, v]) => [<span key={k + 'k'}>{k}</span>, <span key={k + 'v'}>{v}</span>])}</div>
            </div>
          )}
          {def && points(def).length > 0 && (
            <div>
              <h4>Where it connects</h4>
              <div className="kv">
                {points(def).map(([k, n]) => [<span key={k + 'k'}>{POINTS[k]}</span>, <span key={k + 'v'}>{n}</span>])}
              </div>
            </div>
          )}
          <div>
            <h4>Colours and element numbers</h4>
            {!made ? (
              <p className="muted small">Reading the list</p>
            ) : !made.length ? (
              <p className="muted small">No element numbers are known for this part.</p>
            ) : (
              <>
                <div className="chips">
                  {shown.map(m => (
                    <button
                      key={m.element}
                      className={'chip' + (m.color === tint && m.exact ? ' on' : '')}
                      onClick={() => setTint(m.color)}
                      title={m.exact ? undefined : 'Shown in the closest colour'}
                    >
                      <i className="dotc" style={{ background: colorInfo(m.color).hex }} />
                      <span>{m.colorName}</span>
                      <span className="muted num" translate="no">
                        {m.element}
                      </span>
                    </button>
                  ))}
                </div>
                {!all && own.length + near.length > shown.length && (
                  <Btn v="sm" onClick={() => setAll(true)}>
                    Show all {own.length + near.length}
                  </Btn>
                )}
                {all && near.length > 0 && (
                  <p className="muted small">{count(near.length, 'number')} of these belong to a printed or another version of the part.</p>
                )}
              </>
            )}
          </div>
          {goes.length > 0 && (
            <div>
              <h4>Goes together with</h4>
              <div className="mini">
                {goes.map(m => (
                  <button key={m.part} onClick={() => dialog('part', { id: m.part })}>
                    {pic(m.part, 71) ? <img src={pic(m.part, 71)} alt="" /> : <span className="ph" />}
                    <span>{m.why || clean(lib.byId.get(m.part)?.name ?? m.part)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {kin.length > 0 && (
            <div>
              <h4>Same family</h4>
              <div className="mini">
                {kin.map(r => (
                  <button key={r.id} onClick={() => dialog('part', { id: r.id })}>
                    {pic(r.id, 71) ? <img src={pic(r.id, 71)} alt="" /> : <span className="ph" />}
                    <span>{clean(r.name)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <p className="muted small">
            Shape, name and design number from LDraw; element numbers, colours, years and sets from Rebrickable. Figures marked “about” were
            measured by builders, not given by LEGO.
          </p>
        </div>
      </div>
    </Modal>
  );
}
