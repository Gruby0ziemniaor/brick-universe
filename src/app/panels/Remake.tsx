/** Changing the open model from words, and the comparison of a changed version with its original. */
import { useState } from 'react';
import { Check, CircleStop, FolderOpen, Scan, TriangleAlert, Wrench } from 'lucide-react';
import { count } from '../../core/text.ts';
import type { Metrics } from '../../core/analysis/improve.ts';
import type { Origin } from '../../core/project/project.ts';
import { openOriginal, remake, REMAKES, remaking, showChanged, showOriginal, stopRemaking } from '../remake.ts';
import { app, lib } from '../studio.ts';
import { useStore } from '../store.ts';
import { tr } from '../i18n/i18n.ts';
import { Bar, Btn, Seg } from '../ui/kit.tsx';
import { CompareTable, ROWS, type Row } from './Better.tsx';

export function RemakeBox() {
  const s = useStore(remaking, x => x);
  const [text, setText] = useState('');
  const go = () => {
    if (text.trim() && !s.running) void remake(text).then(o => o && setText(''));
  };
  return (
    <div className="col" style={{ gap: 10 }} data-testid="remake">
      <p className="soft small" style={{ margin: 0 }}>
        The change is made on a copy. Your model stays as it is, and both versions are compared.
      </p>
      <textarea
        className="in"
        rows={3}
        aria-label="Describe the change"
        placeholder="For example: make the wheelbase longer and fit off-road wheels"
        value={text}
        disabled={s.running}
        onChange={e => setText(e.target.value)}
        onKeyDown={e => {
          e.stopPropagation();
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            go();
          }
        }}
      />
      {s.running ? (
        <>
          <b className="small">{s.note}</b>
          <Bar v={s.progress} />
          <Btn v="full" icon={<CircleStop size={15} />} onClick={stopRemaking}>
            Stop
          </Btn>
        </>
      ) : (
        <Btn v="pri full" icon={<Wrench size={15} />} disabled={!text.trim()} onClick={go}>
          Make a changed version
        </Btn>
      )}
      {s.error && (
        <div className="note" style={{ whiteSpace: 'pre-line' }}>
          {s.error}
        </div>
      )}
      {!s.running && (
        <div className="row wrap" style={{ gap: 6 }}>
          {REMAKES.map(i => (
            <button key={i} className="chip" onClick={() => setText(tr(i))}>
              {i}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
const cm = (v: number) => v.toLocaleString('en', { maximumFractionDigits: 1 }) + ' cm';
const LEVEL = { ok: 'in order', info: 'for information', warn: 'attention', bad: 'fault' };
function Lots({ title, l }: { title: string; l: Origin['added'] }) {
  if (!l.length) return null;
  return (
    <div className="col small" style={{ gap: 3 }}>
      <b>{title}</b>
      {l.slice(0, 8).map(x => (
        <span key={x.part + x.color}>
          {x.qty}× <span>{lib.byId.get(x.part)?.name.replace(/\s+/g, ' ') ?? x.part}</span>
        </span>
      ))}
      {l.length > 8 && <span className="muted">and {count(l.length - 8, 'more kind')}</span>}
    </div>
  );
}
/** what this version was made from, what was done, and the numbers of both */
export function OriginBox() {
  const o = useStore(app, s => s.project?.origin),
    original = useStore(remaking, s => s.original);
  if (!o) return null;
  const extra: Row[] = [
    { k: 'wheelbase', name: 'Wheelbase', f: cm, good: 0, a: o.wheelbase[0], b: o.wheelbase[1] },
    { k: 'clearance', name: 'Ground clearance', f: cm, good: 1, a: o.clearance[0], b: o.clearance[1] },
  ];
  const rows: Row[] = [
    ...ROWS.map(([k, name, f, good]) => ({ k, name, f, good, a: o.before[k as keyof Metrics], b: o.after[k as keyof Metrics] })),
    ...extra,
  ];
  return (
    <div className="sec col" style={{ gap: 12 }} data-testid="origin">
      <h3>Changed version</h3>
      <p className="small" style={{ margin: 0 }}>
        <span>Made from</span> <b translate="no">{o.name}</b>: “<span translate="no">{o.wish}</span>”
      </p>
      {o.steps.map((s, i) => (
        <div key={i} className="row" style={{ alignItems: 'flex-start', gap: 9 }} data-done={s.done}>
          {s.done ? (
            <Check size={16} style={{ color: 'var(--ok)', flex: 'none', marginTop: 2 }} />
          ) : (
            <TriangleAlert size={16} style={{ color: 'var(--warn)', flex: 'none', marginTop: 2 }} />
          )}
          <div className="grow">
            <b>{s.title}</b>
            {s.text && <div className="soft small">{s.text}</div>}
          </div>
        </div>
      ))}
      <Seg
        value={original ? 'old' : 'new'}
        options={[
          ['old', 'Original'],
          ['new', 'Changed'],
        ]}
        onChange={v => void showOriginal(v === 'old')}
      />
      <CompareTable rows={rows} now="Changed" />
      {o.checks.length > 0 && (
        <div className="col small" style={{ gap: 3 }}>
          <b>Checks that read differently now</b>
          {o.checks.map(c => (
            <span key={c.title}>
              <span>{c.title}</span>: <span>{c.from ? LEVEL[c.from] : 'not there'}</span> → <span>{c.to ? LEVEL[c.to] : 'not there'}</span>
            </span>
          ))}
        </div>
      )}
      <Lots title="Parts added" l={o.added} />
      <Lots title="Parts taken out" l={o.removed} />
      <div className="row wrap" style={{ gap: 8 }}>
        {o.changed.length > 0 && (
          <Btn v="sm" icon={<Scan size={13} />} onClick={showChanged}>
            Show the changed parts
          </Btn>
        )}
        <Btn v="sm" icon={<FolderOpen size={13} />} onClick={() => void openOriginal()}>
          Open the original
        </Btn>
      </div>
    </div>
  );
}
