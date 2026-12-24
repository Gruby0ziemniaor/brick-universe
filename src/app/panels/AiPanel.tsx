/** Describe a model, watch it being built, change or continue it. */
import { useEffect, useState } from 'react';
import { Check, CircleStop, Dices, Pencil, Play, Sparkles, TriangleAlert } from 'lucide-react';
import { another, answer, clarify, construct, job, resume, STAGES, stop, syncJob } from '../ai.ts';
import { app, dialog, model, patchSettings } from '../studio.ts';
import { useStore } from '../store.ts';
import { Bar, Btn, Seg } from '../ui/kit.tsx';
import { TECHNIC_IDEAS, TechnicMode } from '../ui/Technic.tsx';
import { Swatch } from './Inspector.tsx';
import { OriginBox, RemakeBox } from './Remake.tsx';
import type { Editor } from '../editor/editor.ts';
import { Requirements } from './Requirements.tsx';
import { notesOfPlan } from '../../core/brain/brain.ts';
import { count } from '../../core/text.ts';

export const IDEAS = [
  'Red supercar with a spoiler',
  'Mobile crane with a rotating tower',
  'Yellow excavator',
  'Off-road truck',
  'Robot with moving arms',
  'Red and gold armoured suit',
  'Modern house with three floors',
  'Battle tank',
  'Two-speed gearbox demo',
  'Windmill',
  'Race car',
  'Castle with towers',
  'Suspension bridge',
  'Propeller plane',
];
const time = (s: number) => (s < 60 ? `${Math.round(s)} s` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`);
function Stages() {
  const j = useStore(job, s => s);
  const [, tick] = useState(0);
  const live = j.state === 'running' || j.state === 'planning';
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => tick(n => n + 1), 500);
    return () => clearInterval(t);
  }, [live]);
  return (
    <div className="col" data-testid="ai-progress">
      <div className="row between">
        <b>{j.plan?.title ?? 'Reading your request'}</b>
        {live && <span className="muted small num">{time((Date.now() - j.started) / 1000)}</span>}
      </div>
      <Bar v={j.state === 'done' ? 1 : (j.stage + j.progress) / STAGES.length} kind={j.state === 'done' ? 'ok' : ''} />
      <div className="steps">
        {STAGES.map((n, i) => {
          const st = j.state === 'done' || i < j.stage ? 'done' : i === j.stage && live ? 'on' : '';
          return (
            <div key={n} className={'step ' + st}>
              <span className="dot">{st === 'done' && <Check size={11} strokeWidth={3.5} />}</span>
              <span>{n}</span>
              {st === 'on' && <span className="muted small num">{j.laid ? count(j.laid, 'part') : ''}</span>}
            </div>
          );
        })}
      </div>
      {live && (
        <p className="muted small" aria-live="polite">
          {j.note}
        </p>
      )}
    </div>
  );
}
/** a few questions before building, with the usual answer already chosen */
function Ask() {
  const j = useStore(job, s => s);
  const [picked, pick] = useState<Record<string, number>>({});
  return (
    <div className="sec col" data-testid="ai-questions">
      <h3>Before I build</h3>
      <p className="muted small" style={{ margin: 0 }}>
        “<span translate="no">{j.prompt}</span>” leaves some things open. The usual answers are chosen already.
      </p>
      {j.questions.map(q => (
        <div key={q.id} className="col" style={{ gap: 6 }} role="radiogroup" aria-label={q.text}>
          <b className="small">{q.text}</b>
          <div className="row wrap" style={{ gap: 6 }}>
            {q.options.map((o, i) => {
              const on = (picked[q.id] ?? 0) === i;
              return (
                <button
                  key={o.label}
                  role="radio"
                  aria-checked={on}
                  className={'chip' + (on ? ' on' : '')}
                  onClick={() => pick(p => ({ ...p, [q.id]: i }))}
                >
                  {o.label}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <Btn v="pri full" icon={<Sparkles size={15} />} onClick={() => void answer(picked)}>
        Build with these answers
      </Btn>
      <button
        className="link small"
        onClick={() => {
          patchSettings({ ask: false });
          void answer(picked);
        }}
      >
        Build, and do not ask again
      </button>
    </div>
  );
}
/** the notes of the knowledge base that this design follows */
function Follows({ plan }: { plan: { kind: string; features: string[]; technic?: boolean } }) {
  if (!plan.technic) return null;
  return (
    <div className="col" style={{ gap: 5 }} data-testid="follows">
      <b className="small">Why it is built this way</b>
      <div className="row wrap" style={{ gap: 6 }}>
        {notesOfPlan(plan).map(n => (
          <button key={n.id} className="chip" onClick={() => dialog('find', { tab: 'knowledge', pick: n.id })}>
            {n.title}
          </button>
        ))}
      </div>
    </div>
  );
}
export function AiPanel({ editor }: { editor: Editor }) {
  const j = useStore(job, s => s),
    project = useStore(app, s => s.project),
    claude = useStore(app, s => s.settings.useClaude),
    technic = useStore(app, s => s.technic);
  const [text, setText] = useState('');
  const plan = project?.job?.plan as { title: string } | undefined;
  const [mode, setMode] = useState<'new' | 'change' | 'copy'>('new');
  const some = useStore(editor.st, () => model.bricks.size > 0);
  const live = j.state === 'running' || j.state === 'planning';
  useEffect(() => {
    syncJob();
  }, [project?.id]);
  const change = mode === 'change' && !!plan,
    copy = mode === 'copy' && some;
  const go = () => {
    if (!text.trim() || live) return;
    if (change || !clarify(text).length) void construct(text, change);
    setText('');
  };
  const c = j.checks;
  return (
    <div className="pane" style={{ padding: 0 }}>
      <div className="sec col">
        {!live && <TechnicMode />}
        {some && !live && (
          <Seg
            value={copy || change ? mode : 'new'}
            options={[
              ['new', 'New design'],
              ...(plan ? [['change', 'Change this one'] as ['change', string]] : []),
              ['copy', 'Changed version'],
            ]}
            onChange={setMode}
          />
        )}
        {copy && !live ? (
          <RemakeBox />
        ) : (
          <>
            <textarea
              className="in"
              rows={3}
              aria-label="Describe the model"
              placeholder={change ? 'For example: make it blue and add a spoiler' : 'For example: a red supercar with a spoiler'}
              value={text}
              disabled={live}
              onChange={e => setText(e.target.value)}
              onKeyDown={e => {
                e.stopPropagation();
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  go();
                }
              }}
            />
            {live ? (
              <Btn v="full" icon={<CircleStop size={15} />} onClick={() => stop()}>
                Stop building
              </Btn>
            ) : (
              <Btn v="pri full" icon={change ? <Pencil size={15} /> : <Sparkles size={15} />} disabled={!text.trim()} onClick={go}>
                {change ? 'Change the model' : 'Build it'}
              </Btn>
            )}
            {!live && !change && model.bricks.size > 0 && <p className="muted small">This replaces the current model. You can undo it.</p>}
            {window.desktop && (
              <label className="row small" style={{ cursor: 'pointer' }}>
                <input type="checkbox" checked={claude} onChange={e => patchSettings({ useClaude: e.target.checked })} />
                Let Claude plan the model (needs an API key)
              </label>
            )}
          </>
        )}
      </div>
      {!live && <OriginBox />}
      {j.state === 'asking' && <Ask key={j.prompt} />}
      {(live || j.state === 'done') && (
        <div className="sec">
          <Stages />
        </div>
      )}
      {j.state === 'failed' && (
        <div className="sec">
          <div className="note bad">{j.error}</div>
        </div>
      )}
      {j.state === 'idle' && (project?.job?.state === 'paused' || project?.job?.state === 'running') && (
        <div className="sec col">
          <div className="note">
            “{project.job.prompt}” is not finished. It stopped at step {project.job.stage + 1} of {STAGES.length}.
          </div>
          <Btn v="pri" icon={<Play size={14} />} onClick={() => void resume()}>
            Continue building
          </Btn>
        </div>
      )}
      {j.state === 'done' && c && (
        <div className="sec col">
          <h3>Result</h3>
          <div className="kv">
            <span>Parts</span>
            <span>{c.parts.toLocaleString('en')}</span>
            <span>Weight</span>
            <span>{(c.mass / 1000).toFixed(2)} kg</span>
            <span>Overlapping parts</span>
            <span>{c.clashes}</span>
            <span>Separate pieces</span>
            <span>{c.pieces}</span>
            {c.motors > 0 && (
              <>
                <span>Motors</span>
                <span>{c.motors}</span>
              </>
            )}
            <span>Highest joint load at rest</span>
            <span>{Math.round(c.worstUse * 100)}% of its limit</span>
          </div>
          {c.gearsLocked > 0 && (
            <div className="note bad">
              {c.gearsLocked} gear train{c.gearsLocked > 1 ? 's are' : ' is'} locked and cannot turn.
            </div>
          )}
          <div className="row">
            <Btn v="sm" icon={<Play size={13} />} onClick={() => app.set({ screen: 'world' })}>
              Try it in the world
            </Btn>
            <Btn v="sm" icon={<Dices size={13} />} onClick={() => void another()}>
              Another version
            </Btn>
          </div>
        </div>
      )}
      {j.state === 'done' && !!project?.needs?.length && <Requirements />}
      {j.plan && (live || j.state === 'done') && (
        <div className="sec col">
          <h3>Plan</h3>
          <ul style={{ margin: 0, paddingLeft: 17 }} className="small">
            {j.plan.understood.map((u, i) => (
              <li key={i}>{u}</li>
            ))}
            {j.changes
              .filter(x => !j.plan!.understood.includes(x))
              .map((u, i) => (
                <li key={'c' + i}>{u}</li>
              ))}
          </ul>
          <div className="row wrap small">
            <Swatch code={j.plan.colors.main} />
            <Swatch code={j.plan.colors.second} />
          </div>
          {j.state === 'done' && <Follows plan={j.plan} />}
          {[...j.plan.limits, ...j.notes].map((n, i) => (
            <div key={i} className="note row small" style={{ alignItems: 'flex-start' }}>
              <TriangleAlert size={14} style={{ flex: 'none', marginTop: 2 }} />
              <span>{n}</span>
            </div>
          ))}
        </div>
      )}
      {!live && !change && !copy && j.state !== 'asking' && (
        <div className="sec col">
          <h3>Ideas</h3>
          <div className="row wrap" style={{ gap: 6 }}>
            {(technic ? TECHNIC_IDEAS : IDEAS).map(i => (
              <button key={i} className="chip" onClick={() => setText(i)}>
                {i}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
