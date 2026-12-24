/** Two sections of the check panel: what is worth knowing about the model, and what could be better, shown beside the original. */
import { useEffect } from 'react';
import { Check, Lightbulb, X } from 'lucide-react';
import { accept, better, findImprovements, look, stopImproving } from '../better.ts';
import { check } from '../check.ts';
import type { Editor } from '../editor/editor.ts';
import { useStore } from '../store.ts';
import { Bar, Btn, Seg } from '../ui/kit.tsx';
import type { Improvement, Metrics } from '../../core/analysis/improve.ts';
import { remarks } from '../../core/analysis/insight.ts';
import type { Finding } from '../../core/analysis/findings.ts';
import { FindingRow } from './CheckPanel.tsx';

const grams = (g: number) => (g < 1000 ? `${Math.round(g)} g` : `${(g / 1000).toFixed(2)} kg`);
const LEVEL = { easy: 'Easy', medium: 'Medium', hard: 'Demanding' };
export const duration = (min: number) => {
  const m = Math.max(5, Math.round(min / 5) * 5);
  return m < 60 ? `about ${m} min` : `about ${Math.floor(m / 60)} h ${m % 60} min`;
};
export function About({ editor, show }: { editor: Editor; show: (f: Finding) => void }) {
  const x = useStore(check, s => s.insight);
  if (!x) return null;
  const all = x.systems.reduce((n, s) => n + s.mass, 0);
  return (
    <div className="sec col" style={{ gap: 12 }} data-testid="insight">
      <h3>About this model</h3>
      {remarks(x).map(f => (
        <FindingRow key={f.title} f={f} show={show} />
      ))}
      <div className="kv">
        <span>Different parts</span>
        <span>{x.kinds}</span>
        <span>Parts and colours</span>
        <span>{x.lots}</span>
        <span>Technic parts</span>
        <span>{x.build.technic.toLocaleString('en')}</span>
        <span>Difficulty</span>
        <span>{LEVEL[x.build.level]}</span>
        <span>Building time, estimate</span>
        <span>{duration(x.build.minutes)}</span>
      </div>
      {x.systems.length > 1 && (
        <details>
          <summary className="small">Weight of the assemblies</summary>
          <div className="kv" style={{ marginTop: 8 }}>
            {[...x.systems]
              .sort((a, b) => b.mass - a.mass)
              .flatMap(s => [
                <span key={s.key}>{s.name}</span>,
                <span key={s.key + '='}>
                  {grams(s.mass)}, {Math.round((s.mass / all) * 100)}%
                </span>,
              ])}
          </div>
        </details>
      )}
      <Btn onClick={() => editor.exploded.start()}>Look at the assemblies</Btn>
    </div>
  );
}

/** the numbers that differ, and which way is better: 1 more, -1 less, 0 a matter of taste */
export const ROWS: [keyof Metrics, string, (v: number) => string, 1 | -1 | 0][] = [
  ['parts', 'Parts', v => v.toLocaleString('en'), -1],
  ['mass', 'Weight', grams, -1],
  ['use', 'Load on the weakest joint', v => Math.round(v * 100) + '%', -1],
  ['tip', 'Falls over beyond', v => v.toFixed(0) + '°', 1],
  ['speed', 'Top speed', v => (v / 100).toFixed(2) + ' m/s', 1],
  ['pull', 'Pulling force', v => v.toFixed(1) + ' N', 1],
  ['slope', 'Steepest climb', v => v.toFixed(0) + '°', 1],
  ['press', 'Springs pressed in at rest', v => Math.round(v * 100) + '%', 0],
];
export interface Row {
  k: string;
  name: string;
  f: (v: number) => string;
  good: 1 | -1 | 0;
  a: number | null;
  b: number | null;
}
export function CompareTable({ rows, now }: { rows: Row[]; now: string }) {
  return (
    <table className="compare" data-testid="compare">
      <thead>
        <tr>
          <th />
          <th>Original</th>
          <th>{now}</th>
        </tr>
      </thead>
      <tbody>
        {rows.flatMap(r => {
          if (r.a === null || r.b === null) return [];
          const same = r.f(r.a) === r.f(r.b);
          const mark = same || !r.good ? '' : (r.b - r.a) * r.good > 0 ? 'var(--ok)' : 'var(--warn)';
          return [
            <tr key={r.k} className={same ? 'soft' : ''}>
              <td>{r.name}</td>
              <td>{r.f(r.a)}</td>
              <td style={mark ? { color: mark, fontWeight: 650 } : undefined}>{r.f(r.b)}</td>
            </tr>,
          ];
        })}
      </tbody>
    </table>
  );
}
const Compare = ({ p }: { p: Improvement }) => (
  <CompareTable now="Improved" rows={ROWS.map(([k, name, f, good]) => ({ k, name, f, good, a: p.before[k], b: p.after[k] }))} />
);
export function Better({ editor }: { editor: Editor }) {
  const s = useStore(better, x => x),
    version = useStore(editor.st, x => x.version);
  useEffect(() => () => look(-1), []);
  const r = s.result && s.version === version ? s.result : null;
  return (
    <div className="sec col" style={{ gap: 12 }} data-testid="improve">
      <h3>Could it be better?</h3>
      {s.running ? (
        <>
          <b>{s.note}</b>
          <Bar v={s.progress} />
          <Btn onClick={stopImproving}>Stop</Btn>
        </>
      ) : r ? null : (
        <>
          <span className="soft small">
            The program tries changes on a copy, checks each one and shows the numbers before and after. Your model stays as it is until you
            accept one.
          </span>
          <Btn v="full" icon={<Lightbulb size={15} />} onClick={() => void findImprovements()}>
            Suggest improvements
          </Btn>
        </>
      )}
      {s.error && <div className="note bad">{s.error}</div>}
      {r && !r.list.length && <div className="note ok">No change was found that makes this model measurably better.</div>}
      {r?.list.map((p, i) => {
        const on = s.open === i;
        return (
          <div key={p.kind} className={'better' + (on ? ' on' : '')}>
            <button className="head" aria-expanded={on} onClick={() => look(on ? -1 : i)}>
              <b>{p.title}</b>
              <span className="soft small">{p.text}</span>
            </button>
            {on && (
              <>
                <Seg
                  value={s.side}
                  options={[
                    ['now', 'Original'],
                    ['new', 'Improved'],
                  ]}
                  onChange={v => look(i, v)}
                />
                <Compare p={p} />
                <div className="row" style={{ gap: 8 }}>
                  <Btn v="pri" icon={<Check size={14} />} onClick={() => void accept(p)}>
                    Use this change
                  </Btn>
                  <Btn icon={<X size={14} />} onClick={() => look(-1)}>
                    Keep the original
                  </Btn>
                </div>
              </>
            )}
          </div>
        );
      })}
      {r?.advice.map(a => (
        <div key={a.title} className="note">
          <b>{a.title}</b>
          <br />
          {a.text}
        </div>
      ))}
    </div>
  );
}
