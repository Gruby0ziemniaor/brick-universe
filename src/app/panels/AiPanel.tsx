/** Describe a model, watch it being built, change or continue it. */
import { useEffect, useState } from 'react';
import { Check as Tick, CircleStop, Dices, GraduationCap, Pencil, Play, Sparkles, TriangleAlert } from 'lucide-react';
import { another, answer, clarify, construct, follows, job, resume, rework, stagesOf, stop, syncJob } from '../ai.ts';
import { app, dialog, model, patchSettings } from '../studio.ts';
import { useStore } from '../store.ts';
import { Bar, Btn, Check, Seg } from '../ui/kit.tsx';
import { TECHNIC_IDEAS, TechnicMode } from '../ui/Technic.tsx';
import { Swatch } from './Inspector.tsx';
import { OriginBox, RemakeBox } from './Remake.tsx';
import type { Editor } from '../editor/editor.ts';
import { Requirements } from './Requirements.tsx';
import { Team } from './Team.tsx';
import { untouched } from '../explaining.ts';
import { MODES, type Mode } from '../../core/ai/design.ts';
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
  const stages = stagesOf(j.plan);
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
      <Bar v={j.state === 'done' ? 1 : (j.stage + j.progress) / stages.length} kind={j.state === 'done' ? 'ok' : ''} />
      <div className="steps">
        {stages.map((n, i) => {
          const st = j.state === 'done' || i < j.stage ? 'done' : i === j.stage && live ? 'on' : '';
          return (
            <div key={n} className={'step ' + st}>
              <span className="dot">{st === 'done' && <Tick size={11} strokeWidth={3.5} />}</span>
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
const MODE_NAMES: Record<Mode, string> = { engineering: 'Engineering', creative: 'Creative', extreme: 'Extreme detail' };
const MODE_TEXT: Record<Mode, string> = {
  engineering: 'Function, stability and precision first. Every design is compared and tried out.',
  creative: 'Unusual mechanics and colours first. Only short trials.',
  extreme: 'As many working mechanisms as fit together, and more designs compared. Takes longest.',
};
/** how the machine is designed; switching changes nothing in the open project */
function Modes({ plan }: { plan?: { technic?: boolean; mode?: Mode } }) {
  const mode = useStore(app, s => s.settings.mode),
    tryOut = useStore(app, s => s.settings.tryOut);
  return (
    <div className="col" style={{ gap: 8 }} data-testid="modes">
      <Seg value={mode} options={MODES.map(m => [m, MODE_NAMES[m]] as [Mode, string])} onChange={mode => patchSettings({ mode })} />
      <p className="muted small" style={{ margin: 0 }}>
        {MODE_TEXT[mode]}
      </p>
      <Check label="Try the design out in the simulation" value={tryOut} onChange={tryOut => patchSettings({ tryOut })} />
      {plan?.technic && (plan.mode ?? 'engineering') !== mode && (
        <Btn v="full" onClick={() => void rework()}>
          Design the open machine again in this mode
        </Btn>
      )}
    </div>
  );
}
export function AiPanel({ editor }: { editor: Editor }) {
  const j = useStore(job, s => s),
    project = useStore(app, s => s.project),
    claude = useStore(app, s => s.settings.useClaude),
    technic = useStore(app, s => s.technic);
  const [text, setText] = useState('');
  const plan = project?.job?.plan as { title: string; technic?: boolean; mode?: Mode } | undefined;
  const set = useStore(app, s => s.settings);
  /** words that go on with the open machine change it, unless a new one is asked for */
  const [anew, setAnew] = useState(false);
  const [mode, setMode] = useState<'new' | 'change' | 'copy'>('new');
  const some = useStore(editor.st, () => model.bricks.size > 0);
  const live = j.state === 'running' || j.state === 'planning';
  useEffect(() => {
    syncJob();
  }, [project?.id]);
  const copy = mode === 'copy' && some,
    goesOn = mode === 'new' && !live && follows(text),
    change = (mode === 'change' && !!plan) || (goesOn && !anew);
  const go = () => {
    if (!text.trim() || live) return;
    if (change || !clarify(text).length) void construct(text, change);
    setText('');
    setAnew(false);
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
              ['copy', 'Changed copy'],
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
            {goesOn && (
              <p className="muted small" style={{ margin: 0 }} data-testid="goes-on">
                <span>
                  {anew ? 'This starts a new design.' : 'This sounds like a change to the open machine, so everything else stays.'}
                </span>{' '}
                <button className="link small" onClick={() => setAnew(!anew)}>
                  {anew ? 'Change the open one instead' : 'Start a new design instead'}
                </button>
              </p>
            )}
            {!live && !change && model.bricks.size > 0 && <p className="muted small">This replaces the current model. You can undo it.</p>}
            {!live && technic && <Modes plan={plan} />}
            {!live && some && (
              <Check label="Keep the version before as its own project" value={set.keep} onChange={keep => patchSettings({ keep })} />
            )}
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
            “{project.job.prompt}” is not finished. It stopped at step {project.job.stage + 1} of {stagesOf(plan).length}.
          </div>
          <Btn v="pri" icon={<Play size={14} />} onClick={() => void resume()}>
            Continue building
          </Btn>
        </div>
      )}
      {j.state === 'done' && j.kept && (
        <div className="sec">
          <div className="note small" data-testid="kept">
            <span>The version before is kept as a project of its own:</span> <b translate="no">{j.kept}</b>
          </div>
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
          <div className="row wrap">
            <Btn v="sm" icon={<Play size={13} />} onClick={() => app.set({ screen: 'world' })}>
              Try it in the world
            </Btn>
            <Btn v="sm" icon={<GraduationCap size={13} />} onClick={() => dialog('explain')}>
              How it works
            </Btn>
            <Btn v="sm" icon={<Dices size={13} />} onClick={() => void another()}>
              Another version
            </Btn>
          </div>
        </div>
      )}
      {!live && j.state !== 'asking' && project?.job?.study && (
        <Team key={project.job.updated} s={project.job.study} changed={!untouched()} />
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
