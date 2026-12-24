/** The box of an official set: the parts it holds, how many of them the open model has, and what the model is of the set. */
import { useDeferredValue, useEffect, useMemo, useReducer, useState } from 'react';
import { ExternalLink, Info, Search } from 'lucide-react';
import type { SetRef } from '../../core/project/project.ts';
import { supply, type Kin as KinOf, type Lot, type Supply } from '../../core/sets/sets.ts';
import { fold } from '../../core/text.ts';
import { colorInfo } from '../../render/colors.ts';
import type { Editor } from '../editor/editor.ts';
import { tr } from '../i18n/i18n.ts';
import { fetchLots, sets } from '../sets.ts';
import { dialog, lib, model, technicPart, app, thumbs } from '../studio.ts';
import { useStore } from '../store.ts';
import { IB, Seg } from '../ui/kit.tsx';
import { hold } from '../ui/PartCard.tsx';

/** what a project with a set really is: said in the same words wherever it is shown */
export const WHAT: Record<SetRef['how'], string> = {
  file: 'Opened from a model file. Such files are made by builders, not by LEGO. How complete it is was counted against the parts list.',
  model:
    'A digital model from the LDraw Official Model Repository. Builders made it after the instructions; it is not a file of the LEGO Group. Its parts were counted against the parts list.',
  parts:
    'You are building it from its parts list. The list says which parts there are, not where they go, so the order comes from the instructions.',
  laid: 'These are the parts of the set, sorted on the ground. It is not the finished model.',
  design: 'A design of its own, made after the name of the set. It is not a copy of the official model.',
};
export const instructions = (num: string) =>
  `https://www.lego.com/pl-pl/service/building-instructions/${encodeURIComponent(num.replace(/-\d+$/, ''))}`;
const n = (v: number) => v.toLocaleString('en');

export function Kit({ of, editor }: { of: SetRef; editor: Editor }) {
  const version = useStore(editor.st, s => s.version),
    held = useStore(editor.st, s => (s.tool === 'place' ? s.part : null)),
    paint = useStore(editor.st, s => s.color);
  const only = useStore(app, s => s.technic);
  const [lots, setLots] = useState<Lot[] | null>(null),
    [error, setError] = useState(''),
    [kin, setKin] = useState<KinOf>(),
    [q, setQ] = useState(''),
    [show, setShow] = useState<'left' | 'all'>('left'),
    [many, setMany] = useState(120);
  const [, tick] = useReducer((k: number) => k + 1, 0);
  const late = useDeferredValue(q);
  useEffect(() => {
    let on = true;
    void sets.kin().then(
      k => on && setKin(k),
      () => {},
    );
    void sets
      .open()
      .then(() => {
        const s = sets.get(of.num);
        if (!s) throw new Error('This set is not in the list.');
        return fetchLots(s);
      })
      .then(
        l => on && setLots(l),
        e => on && setError((e as Error).message),
      );
    return () => {
      on = false;
    };
  }, [of.num]);
  const s: Supply | null = useMemo(() => (lots ? supply([...model.bricks.values()], lots, lib, kin) : null), [lots, kin, version]);
  const rows = useMemo(() => {
    const w = fold(late).split(/\s+/).filter(Boolean);
    return (s?.lots ?? [])
      .filter(r => show === 'all' || r.used < r.lot.qty)
      .filter(r => {
        if (!w.length) return true;
        const name = lib.byId.get(r.lot.part)?.name ?? r.lot.name;
        const t = fold(`${r.lot.num} ${name} ${tr(name)} ${r.lot.colorName} ${tr(r.lot.colorName)}`);
        return w.every(x => t.includes(x));
      })
      .sort((a, b) => b.lot.qty - a.lot.qty || (a.lot.num < b.lot.num ? -1 : 1));
  }, [s, show, late]);
  const share = s?.total ? s.used / (s.total + s.missing) : 0;
  return (
    <div className="pane kit" data-testid="kit">
      <div className="col" style={{ gap: 8 }}>
        <div>
          <b translate="no">{of.name}</b>
          <div className="muted small">
            <span translate="no">
              {of.num.replace(/-1$/, '')} · {of.year}
            </span>
          </div>
        </div>
        <p className="soft small" style={{ margin: 0 }}>
          {WHAT[of.how]}
        </p>
        {of.by && (
          <p className="muted small" style={{ margin: 0 }}>
            <span>Built by:</span> <span translate="no">{of.by}</span>
          </p>
        )}
        {error && <div className="note bad">{error}</div>}
        {s && (
          <>
            <div className={'bar' + (share === 1 ? ' ok' : '')}>
              <i style={{ width: share * 100 + '%' }} />
            </div>
            <div className="small" data-testid="kit-count">
              {`In the model: ${n(s.used)} of ${n(s.total + s.missing)} parts of the set`}
            </div>
            {s.other > 0 && (
              <p className="muted small" style={{ margin: 0 }}>
                {`${n(s.other)} of these are another version of the same part, or have another print or none.`}
              </p>
            )}
            {s.missing > 0 && (
              <p className="muted small" style={{ margin: 0 }}>
                {`${n(s.missing)} parts of the set are not in the parts database, so the model cannot be complete here.`}
              </p>
            )}
            {s.extra > 0 && <p className="muted small" style={{ margin: 0 }}>{`${n(s.extra)} parts in the model are not from the set.`}</p>}
          </>
        )}
        <a className="btn sm" href={instructions(of.num)} target="_blank" rel="noreferrer">
          <ExternalLink size={13} />
          Building instructions at LEGO
        </a>
        <Seg
          value={show}
          options={[
            ['left', 'Still to use'],
            ['all', 'All parts'],
          ]}
          onChange={setShow}
        />
        <div className="search">
          <Search size={15} />
          <input
            className="in"
            placeholder="Part or colour"
            aria-label="Search the parts of the set"
            value={q}
            onChange={e => setQ(e.target.value)}
            onKeyDown={e => e.stopPropagation()}
          />
        </div>
      </div>
      {!lots && !error && <p className="muted small">Reading the parts list</p>}
      {s && !rows.length && (
        <div className="note">{show === 'left' && !q ? 'Every part of the set is in the model.' : 'Nothing matches.'}</div>
      )}
      <div className="kitlist">
        {rows.slice(0, many).map(({ lot, used }) => {
          const url = thumbs.get(lot.part, lot.color);
          if (!url) thumbs.request(lot.part, lot.color, tick);
          const no = only && !technicPart(lot.part);
          const name = (lib.byId.get(lot.part)?.name ?? lot.name).replace(/\s+/g, ' ');
          return (
            <div key={lot.num + '|' + lot.colorName} className={'kitlot' + (used >= lot.qty ? ' off' : '')}>
              <button
                className={held === lot.part && paint === lot.color ? 'on' : ''}
                disabled={no}
                aria-label={`${name}, ${lot.colorName}`}
                onClick={() => hold(lot.part, lot.color)}
              >
                {url ? <img src={url} alt="" draggable={false} /> : <span className="ph" />}
                <span className="grow">
                  <span className="name">{name}</span>
                  <span className="muted small row" style={{ gap: 5 }}>
                    <i className="dotc" style={{ background: colorInfo(lot.color).hex }} />
                    <span>{lot.colorName}</span>
                  </span>
                </span>
                <b className="num">
                  {n(used)}/{n(lot.qty)}
                </b>
              </button>
              <IB sm t="About this part" onClick={() => dialog('part', { id: lot.part, color: lot.color })}>
                <Info size={14} />
              </IB>
            </div>
          );
        })}
      </div>
      {rows.length > many && (
        <button className="btn sm" onClick={() => setMany(many + 200)}>
          {`Show more of ${n(rows.length)}`}
        </button>
      )}
    </div>
  );
}
