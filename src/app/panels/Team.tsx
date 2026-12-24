/** What the engineers of the AI decided about the open machine, what they compared, and what the simulation showed. */
import { useState } from 'react';
import {
  BookOpen,
  Calculator,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CircleHelp,
  CircleX,
  FlaskConical,
  Ruler,
  ScanSearch,
  TriangleAlert,
} from 'lucide-react';
import { AGENTS, BASES_OF, TRIALS, type Basis, type Decision, type Study } from '../../core/engineer/team.ts';
import { note } from '../../core/brain/brain.ts';
import { dialog } from '../studio.ts';

const BASIS: Record<Basis, typeof Ruler> = { rule: Ruler, calculated: Calculator, checked: ScanSearch, simulated: FlaskConical };
const Mark = ({ v }: { v: 'passed' | 'weak' | 'failed' | 'open' }) => {
  const I = { passed: CircleCheck, weak: TriangleAlert, failed: CircleX, open: CircleHelp }[v];
  const color = { passed: 'var(--ok)', weak: 'var(--warn)', failed: 'var(--bad)', open: 'var(--ink3)' }[v];
  return <I size={15} aria-hidden style={{ flex: 'none', marginTop: 2, color }} />;
};
const WORD = { passed: 'Passed', weak: 'Weak point', failed: 'Failed' };

function One({ d }: { d: Decision }) {
  const [open, set] = useState(false);
  const I = BASIS[d.basis];
  return (
    <div className="col" style={{ gap: 6 }} data-agent={d.agent} data-topic={d.topic}>
      <button className="fold" aria-expanded={open} onClick={() => set(!open)}>
        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <span className="grow">
          <span className="muted small" style={{ display: 'block' }}>
            {AGENTS[d.agent]}
          </span>
          <b>{d.choice}</b>
        </span>
      </button>
      {open && (
        <div className="col small" style={{ gap: 8, paddingLeft: 22 }}>
          <ul style={{ margin: 0, paddingLeft: 16, lineHeight: 1.55 }}>
            {d.why.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
          {d.options && (
            <div className="col" style={{ gap: 5 }}>
              <b className="muted">What was compared</b>
              {d.options.map(o => (
                <div key={o.name} className={'opt' + (o.chosen ? ' on' : '') + (o.unbuilt ? ' off' : '')}>
                  <div className="row between">
                    <span>{o.name}</span>
                    {o.unbuilt ? <span className="muted">Not available here</span> : o.chosen ? <b>Chosen</b> : null}
                  </div>
                  <span className="muted">
                    {o.figures.map((f, i) => (
                      <span key={i} style={{ display: 'block' }}>
                        {f}
                      </span>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          )}
          <div className="row wrap muted" style={{ gap: 8 }}>
            <span className="row" style={{ gap: 5 }}>
              <I size={13} /> <span>{BASES_OF[d.basis]}</span>
            </span>
            {d.note && note(d.note) && (
              <button className="chip" onClick={() => dialog('find', { tab: 'knowledge', pick: d.note })}>
                <BookOpen size={13} /> <span>{note(d.note)!.title}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
export function Team({ s, changed }: { s: Study; changed: boolean }) {
  const [review, setReview] = useState(false);
  return (
    <div className="sec col" style={{ gap: 14 }} data-testid="study">
      {changed && (
        <div className="note small">You have changed the model by hand since then. This is what held for the design as it was built.</div>
      )}
      <div className="col" style={{ gap: 7 }} data-testid="trials">
        <h3>Trials in the simulation</h3>
        {s.trials.map(t => (
          <div key={t.id} className="row small" style={{ alignItems: 'flex-start', gap: 8 }} data-trial={t.id} data-verdict={t.verdict}>
            <Mark v={t.verdict} />
            <span>
              <b>{TRIALS[t.id]}</b>
              <span className="muted"> · </span>
              <span className="muted">{WORD[t.verdict]}</span>
              <span style={{ display: 'block' }}>{t.text}</span>
            </span>
          </div>
        ))}
        {s.untested && <div className="note small">{s.untested}</div>}
        {s.rounds.map((r, i) => (
          <div key={i} className="note small">
            <b>{r.kept ? 'Improved after a trial' : 'Tried and dropped'}</b>
            <span style={{ display: 'block' }}>{r.text}</span>
          </div>
        ))}
        {s.recalled && (
          <div className="note small">An earlier trial of the first choice went wrong, so it started from what helped then.</div>
        )}
      </div>
      {s.variants.length > 1 && (
        <div className="col" style={{ gap: 6 }} data-testid="variants">
          <h3>Designs compared</h3>
          <span className="muted small">
            {s.compared === 'simulated' ? 'Driven over the same bumps in the simulation' : 'Compared by calculation'}
          </span>
          {s.variants.map(v => (
            <div key={v.name} className={'opt small' + (v.chosen ? ' on' : '')}>
              <div className="row between">
                <span>{v.name}</span>
                {v.chosen && <b>Chosen</b>}
              </div>
              <span className="muted">
                {v.figures.map((f, i) => (
                  <span key={i} style={{ display: 'block' }}>
                    {f}
                  </span>
                ))}
              </span>
            </div>
          ))}
        </div>
      )}
      <div className="col" style={{ gap: 8 }}>
        <h3>The engineers</h3>
        {s.decisions.map((d, i) => (
          <One key={i} d={d} />
        ))}
      </div>
      <div className="col" style={{ gap: 8 }}>
        <button className="fold" aria-expanded={review} onClick={() => setReview(!review)}>
          {review ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          <b className="grow">Questions the AI asked itself</b>
        </button>
        {review &&
          s.review.map(a => (
            <div key={a.question} className="row small" style={{ alignItems: 'flex-start', gap: 8, paddingLeft: 22 }}>
              <Mark v={a.ok === null ? 'open' : a.ok ? 'passed' : 'weak'} />
              <span>
                <b>{a.question}</b>
                <span style={{ display: 'block' }}>{a.text}</span>
              </span>
            </div>
          ))}
      </div>
    </div>
  );
}
