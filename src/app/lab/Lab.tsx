/** The Test lab screen. */
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Activity,
  CircleCheck,
  CircleX,
  CloudLightning,
  Crosshair,
  Download,
  Gauge,
  Hammer,
  LoaderCircle,
  MoveDown,
  Orbit,
  Play as PlayIcon,
  Repeat,
  Scale,
  Square,
  TriangleAlert,
  Waves,
  Wind,
  Zap,
  Construction,
  Mountain,
  Rocket,
  FlaskConical,
} from 'lucide-react';
import { requests, type LabRequest } from '../requests.ts';
import { app, lib, model, refs, say, touched } from '../studio.ts';
import { useStore } from '../store.ts';
import { Arena } from '../../world/arena.ts';
import { LabRoom } from '../../world/labroom.ts';
import { LabRun, TESTS, testDef, type LabReport, type TestId } from '../../core/lab/lab.ts';
import { findConnections, type Connection } from '../../core/connect/connect.ts';
import { builder } from '../core.ts';
import { planOffline } from '../../core/ai/plan.ts';
import type { Brick, ControlBinding } from '../../core/model/model.ts';
import { placed } from '../../core/model/model.ts';
import { suggestControls } from '../../core/control/control.ts';
import { motorsOf } from '../panels/ControlsPanel.tsx';
import { useWorkerStrength } from '../play/session.ts';
import { knock } from '../editor/sound.ts';
import { saveFile } from '../storage.ts';
import { Bar, Btn, IB, Range, Seg } from '../ui/kit.tsx';
import { Curve } from '../ui/Curve.tsx';
import { count } from '../../core/text.ts';

const ICON: Record<TestId, typeof Wind> = {
  drop: MoveDown,
  crash: Zap,
  load: Scale,
  bridge: Construction,
  quake: Activity,
  wind: Wind,
  wave: Waves,
  storm: CloudLightning,
  rough: Mountain,
  jump: Rocket,
  ball: Orbit,
  tilt: Gauge,
  endurance: Repeat,
};
interface Subject {
  name: string;
  bricks: Pick<Brick, 'id' | 'part' | 'color' | 'm'>[];
  controls: ControlBinding[];
}
const EXAMPLES: [string, string][] = [
  ['house', 'House'],
  ['tower with 6 floors', 'Tower'],
  ['bridge', 'Bridge'],
  ['red supercar', 'Supercar'],
];
const made = new Map<string, Subject>();
const FUN: { text: string; subject: string; test: TestId; params: Record<string, number> }[] = [
  { text: 'A giant wave hits a house', subject: 'house', test: 'wave', params: { height: 45, speed: 260 } },
  { text: 'A tower in an earthquake', subject: 'tower with 6 floors', test: 'quake', params: { strength: 9 } },
  { text: 'A supercar off a huge ramp', subject: 'red supercar', test: 'jump', params: { speed: 4, angle: 25 } },
  { text: 'A bridge with far too much on it', subject: 'bridge', test: 'bridge', params: { max: 200 } },
  { text: 'A supercar into a wall', subject: 'red supercar', test: 'crash', params: { speed: 4 } },
];
export const partName = (id: number, s: Pick<Brick, 'id' | 'part'>[]) => {
  const b = s.find(x => x.id === id);
  return b ? (lib.get(b.part)?.name ?? b.part) : 'part';
};
export function reportText(r: LabReport, name: string, s: Pick<Brick, 'id' | 'part'>[] = []): string {
  const t = testDef(r.test);
  const l = [
    `${name}: ${t.name.toLowerCase()} test`,
    r.headline,
    '',
    ...t.params.map(p => `${p.name}: ${p.options ? p.options.find(o => o[0] === r.params[p.id])?.[1] : `${r.params[p.id]} ${p.unit}`}`),
    '',
    ...r.rows.map(x => x.join(': ')),
    `Connections opened: ${r.broken}`,
    `Parts that came off: ${r.off} of ${r.parts}`,
    `Highest force: ${r.peakForce.toFixed(1)} N`,
    `Highest joint load: ${(r.peakUse * 100).toFixed(0)}% of its estimated strength`,
  ];
  if (r.weak.length && s.length)
    l.push(
      '',
      'Weakest points:',
      ...r.weak.map(
        w =>
          `- ${partName(w.a, s)} (${w.a}) and ${partName(w.b, s)} (${w.b}): ${w.broke ? `${count(w.broke, 'connection')} opened` : `${(w.use * 100).toFixed(0)}% of its strength`}`,
      ),
    );
  l.push(
    '',
    `Simulated time: ${r.simTime.toFixed(1)} s, computed in ${(r.wallMs / 1000).toFixed(1)} s, ${r.stepMs.toFixed(2)} ms per step`,
    '',
    'Joint strengths are engineering estimates, so real models may behave differently.',
    '',
    `${r.curve.x === 's' ? 'Time (s)' : r.curve.x === 'kg' ? 'Load (kg)' : 'Angle (°)'}\t${r.curve.name} (${r.curve.unit})`,
    ...r.curve.pts.map(p => `${p[0].toFixed(3)}\t${p[1].toFixed(3)}`),
  );
  return l.join('\n');
}
export const VERDICT = {
  held: { icon: <CircleCheck size={19} color="var(--ok)" />, text: 'Passed' },
  damaged: { icon: <TriangleAlert size={19} color="var(--warn)" />, text: 'Damaged' },
  unsure: { icon: <TriangleAlert size={19} color="var(--warn)" />, text: 'Not certain' },
  failed: { icon: <CircleX size={19} color="var(--bad)" />, text: 'Failed' },
};

export default function Lab() {
  const theme = useStore(app, s => s.settings.theme),
    project = useStore(app, s => s.project);
  const [id, setId] = useState<TestId>('drop');
  const [params, setParams] = useState<Record<string, Record<string, number>>>({});
  const [who, setWho] = useState<string>(model.bricks.size ? 'mine' : 'house');
  const [state, setState] = useState<'idle' | 'prep' | 'run' | 'done'>('idle');
  const [live, setLive] = useState({ note: '', progress: 0, broken: 0, frozen: false, label: '' });
  const [report, setReport] = useState<{ r: LabReport; name: string; subject: Subject } | null>(null);
  const [slow, setSlow] = useState(false);
  const [err, setErr] = useState('');
  const arena = useRef<Arena | null>(null),
    room = useRef<LabRoom | null>(null),
    run = useRef<LabRun | null>(null),
    wanted = useRef<LabRequest | null>(null),
    token = useRef(0),
    conns = useRef(new WeakMap<object, Connection[]>());
  const test = testDef(id);
  const values = { ...Object.fromEntries(test.params.map(p => [p.id, p.def])), ...params[id] };
  const past = project?.lab ?? [];
  const mine = useMemo<Subject>(
    () => ({
      name: project?.name ?? 'Model',
      bricks: [...model.bricks.values()].filter(b => !b.hide),
      controls: model.controls.length ? model.controls : suggestControls(motorsOf(), []),
    }),
    [project],
  );
  const wall = useRef<THREE.Texture | null>(null);
  const light = (dark: boolean) => {
    const c = document.createElement('canvas');
    c.width = 2;
    c.height = 256;
    const g = c.getContext('2d')!;
    const q = g.createLinearGradient(0, 0, 0, 256);
    q.addColorStop(0, dark ? '#39434f' : '#f3f6f9');
    q.addColorStop(1, dark ? '#171c22' : '#c6d0da');
    g.fillStyle = q;
    g.fillRect(0, 0, 2, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const e = refs.engine!;
    wall.current?.dispose();
    wall.current = t;
    e.scene.background = t;
    e.invalidate();
  };
  const teardown = () => {
    run.current?.stop();
    run.current = null;
    room.current?.clear();
    arena.current?.dispose();
    arena.current = null;
    room.current = null;
    (window as any).__app.lab = null;
  };
  useEffect(() => {
    const e = refs.engine!;
    const keep = { p: e.camera.position.clone(), t: e.controls.target.clone() };
    e.scene.background = null;
    light(app.state.settings.theme === 'dark');
    e.scene.fog = null;
    e.scene.environmentIntensity = 0.55;
    e.hemi.intensity = 0.7;
    e.sun.intensity = 2.6;
    if (!requests.state.lab) void show(who);
    return () => {
      wanted.current?.done(null);
      wanted.current = null;
      token.current++;
      builder.busy && state === 'prep' && builder.stop();
      teardown();
      if (e.scene.background === wall.current) e.scene.background = null;
      wall.current?.dispose();
      wall.current = null;
      e.camera.position.copy(keep.p);
      e.controls.target.copy(keep.t);
    };
  }, []);
  useEffect(() => {
    light(theme === 'dark');
  }, [theme]);
  async function subject(w: string): Promise<Subject> {
    if (w === 'mine') return mine;
    const have = made.get(w);
    if (have) return have;
    setLive(l => ({ ...l, note: `Building the ${EXAMPLES.find(e => e[0] === w)?.[1].toLowerCase() ?? w}` }));
    const r = await builder.call('build', { plan: planOffline(w, 1) });
    const s: Subject = {
      name: EXAMPLES.find(e => e[0] === w)?.[1] ?? w,
      bricks: r.items.map((b, i) => ({ id: i + 1, part: b.part, color: b.color, m: b.m })),
      controls: r.controls.map(({ index, ...c }) => ({ ...c, brick: index + 1 })),
    };
    made.set(w, s);
    return s;
  }
  /** set up the rig; with go the test runs, otherwise it only shows the model on the table */
  async function show(w: string, t: TestId = id, p: Record<string, number> = values, go = false) {
    const me = ++token.current;
    setErr('');
    setState('prep');
    setReport(null);
    try {
      await Arena.ready();
      const s = await subject(w);
      if (me !== token.current) return;
      if (!s.bricks.length) {
        teardown();
        setState('idle');
        return;
      }
      setLive({ note: 'Setting up', progress: 0, broken: 0, frozen: false, label: '' });
      await lib.ensure(s.bricks.map(b => b.part));
      await new Promise(r => setTimeout(r, 20));
      if (me !== token.current) return;
      teardown();
      const e = refs.engine!;
      const a = new Arena(e, lib);
      arena.current = a;
      useWorkerStrength(a.sim);
      const rm = (room.current = new LabRoom(a));
      const ps = placed(s.bricks as Brick[], lib);
      let cs = conns.current.get(s.bricks);
      if (!cs) conns.current.set(s.bricks, (cs = findConnections(ps)));
      const q = new LabRun(a.sim, ps, cs, s.controls, go ? t : 'drop', go ? p : { height: 5 }, rm.add);
      if (!go) {
        a.sim.beforeStep = undefined;
        q.done = true;
        a.sim.move(q.c, [0, 0, 0], { x: 0, y: 0, z: 0, w: 1 }, [0, -5, 0]);
      }
      run.current = go ? q : null;
      if (go) rm.start(q);
      a.shadowRadius = Math.max(40, Math.max(...q.size) * 1.6);
      a.adopt(q.c, s.bricks as Brick[], []);
      a.setCamera('orbit', true);
      const S = Math.max(...q.size),
        far = go && (t === 'jump' || t === 'rough' || t === 'wave') ? 1.5 : 1;
      const tall = go && t === 'drop' ? p.height * 0.5 : 0;
      const y = q.size[1] * 0.45 + tall * 0.6;
      a.engine.controls.target.set(0, y, 0);
      a.engine.camera.position.set(
        (S * 1.5 + tall) * far,
        y + (S * 0.7 + tall * 0.2) * far,
        (go && t === 'crash' ? -0.9 : 1.25) * (S * 1.4 + tall) * far,
      );
      a.followModel = !go || t !== 'drop';
      a.hold = () => a.sim.checking;
      a.paused = !go;
      a.speed = slow ? 0.25 : 1;
      let lastKnock = 0;
      a.sim.onBreak = () => {
        const n = performance.now();
        if (app.state.settings.sound && n - lastKnock > 120) {
          lastKnock = n;
          knock(0.9);
        }
      };
      let ui = 0;
      a.onUpdate = dt => {
        rm.update(a.hold?.() || a.paused ? 0 : dt * a.speed);
        const n = performance.now();
        if (go && n - ui > 90) {
          ui = n;
          const weight = q.props.find(x => x.label && x.mass);
          setLive({
            note: q.note,
            progress: q.progress,
            broken: q.c.broken.length,
            frozen: a.sim.checking && n - frozen > 400,
            label: weight?.label ?? '',
          });
        }
        if (!a.sim.checking) frozen = n;
        if (go && q.done && q.report && run.current === q) {
          const r = q.report;
          run.current = null;
          setState('done');
          setReport({ r, name: s.name, subject: s });
          const ask = wanted.current;
          wanted.current = null;
          if (ask) setTimeout(() => ask.done(r), 0);
          if (w === 'mine' && app.state.project) {
            const P = app.state.project;
            P.lab = [
              {
                time: Date.now(),
                model: s.name,
                bricks: s.bricks.length,
                report: { ...r, curve: { ...r.curve, pts: r.curve.pts.filter((_, i) => i % 2 === 0) } },
              },
              ...(P.lab ?? []),
            ].slice(0, 20);
            touched();
          }
        }
      };
      let frozen = performance.now();
      a.start();
      a.setCamera('orbit', true);
      (window as any).__app.lab = { arena: a, run: q };
      setState(go ? 'run' : 'idle');
    } catch (x) {
      if (me === token.current) {
        setErr((x as Error).message);
        setState('idle');
        wanted.current?.done(null);
        wanted.current = null;
      }
    }
  }
  const start = (t = id, w = who, p = values) => void show(w, t, p, true);
  const stop = () => {
    const q = run.current;
    if (q) q.finish();
  };
  useEffect(() => {
    if (arena.current) arena.current.speed = slow ? 0.25 : 1;
  }, [slow]);
  const asked = useStore(requests, s => s.lab);
  useEffect(() => {
    if (!asked) return;
    requests.set({ lab: null });
    wanted.current?.done(null);
    wanted.current = asked;
    setWho('mine');
    setId(asked.test);
    setParams(o => ({ ...o, [asked.test]: asked.params }));
    start(asked.test, 'mine', asked.params);
  }, [asked]);
  const save = async () => {
    if (!report) return;
    if (
      await saveFile(
        `${report.name} ${test.name}.txt`.replace(/[^\w .-]+/g, ''),
        reportText(report.r, report.name, report.subject.bricks),
        [{ name: 'Text', extensions: ['txt'] }],
      )
    )
      say('Report saved');
  };
  const locate = (ids: number[]) => {
    app.set({ screen: 'build' });
    setTimeout(() => {
      const ed = refs.editor;
      if (!ed) return;
      ed.showErrors(ids);
      ed.engine.frame(ed.worldBox(ids));
    }, 60);
  };
  const busy = state === 'run' || state === 'prep';
  return (
    <>
      <section className="float labl" aria-label="Tests">
        <div className="sec col" style={{ gap: 7 }}>
          <h3>What to test</h3>
          <select
            className="in"
            aria-label="What to test"
            value={who}
            disabled={busy}
            onChange={e => {
              setWho(e.target.value);
              void show(e.target.value);
            }}
          >
            {model.bricks.size > 0 && (
              <option value="mine">
                {project?.name} ({count(model.bricks.size, 'part')})
              </option>
            )}
            {EXAMPLES.map(([v, n]) => (
              <option key={v} value={v}>
                Example: {n}
              </option>
            ))}
          </select>
        </div>
        <div className="labtests" role="radiogroup" aria-label="Test">
          {TESTS.map(t => {
            const I = ICON[t.id];
            return (
              <button
                key={t.id}
                role="radio"
                aria-checked={t.id === id}
                className={t.id === id ? 'on' : ''}
                disabled={busy}
                onClick={() => setId(t.id)}
              >
                <I size={17} />
                <span>{t.name}</span>
              </button>
            );
          })}
        </div>
        <div className="sec col" style={{ gap: 9 }}>
          <p className="soft small">{test.text}</p>
          {test.params.map(p =>
            p.options ? (
              <div key={p.id} className="col" style={{ gap: 4 }}>
                <span className="soft small">{p.name}</span>
                <Seg value={values[p.id]} options={p.options} onChange={v => setParams({ ...params, [id]: { ...values, [p.id]: v } })} />
              </div>
            ) : (
              <div key={p.id}>
                <Range
                  label={p.name}
                  value={values[p.id]}
                  min={p.min}
                  max={p.max}
                  step={p.step}
                  onChange={v => setParams({ ...params, [id]: { ...values, [p.id]: v } })}
                  fmt={v => `${v}${p.unit === '°' || p.unit.startsWith('%') ? '' : ' '}${p.unit}`}
                />
                {p.note && <div className="muted small">{p.note}</div>}
              </div>
            ),
          )}
          {state === 'run' ? (
            <Btn v="bad full" icon={<Square size={14} />} onClick={stop}>
              Stop the test
            </Btn>
          ) : (
            <Btn
              v="pri full"
              disabled={state === 'prep'}
              icon={state === 'prep' ? <LoaderCircle size={15} className="spin" /> : <PlayIcon size={15} />}
              onClick={() => start()}
            >
              {state === 'prep' ? live.note || 'Setting up' : 'Run the test'}
            </Btn>
          )}
        </div>
        <div className="sec col" style={{ gap: 5 }}>
          <h3>Just for fun</h3>
          {FUN.map(f => (
            <button
              key={f.text}
              className="link"
              disabled={busy}
              onClick={() => {
                setWho(f.subject);
                setId(f.test);
                const p = { ...Object.fromEntries(testDef(f.test).params.map(q => [q.id, q.def])), ...f.params };
                setParams(o => ({ ...o, [f.test]: p }));
                start(f.test, f.subject, p);
              }}
            >
              {f.text}
            </button>
          ))}
        </div>
      </section>
      {state === 'run' && (
        <div
          className="hud col"
          style={{ left: '50%', top: 14, transform: 'translateX(-50%)', padding: '10px 14px', width: 340, gap: 7 }}
          role="status"
        >
          <div className="row between">
            <b>{live.frozen ? 'Working out what breaks' : live.note || test.name}</b>
            <label className="row small soft" style={{ gap: 5 }}>
              <input type="checkbox" checked={slow} onChange={e => setSlow(e.target.checked)} />
              Slow motion
            </label>
          </div>
          <Bar v={live.progress} kind={live.broken ? 'bad' : ''} />
          {live.broken > 0 && (
            <span className="small" style={{ color: '#ff9a8f' }}>
              {count(live.broken, 'connection')} opened
            </span>
          )}
        </div>
      )}
      {err && (
        <div className="float note bad" style={{ left: '50%', top: 20, transform: 'translateX(-50%)' }}>
          {err}
        </div>
      )}
      <section className="float labr" aria-label="Results">
        {report ? (
          <div data-testid="report">
            <div className="sec col" style={{ gap: 6 }}>
              <div className="row between">
                <span className="row">
                  {VERDICT[report.r.verdict].icon}
                  <b>{VERDICT[report.r.verdict].text}</b>
                </span>
                <IB sm t="Save the report" onClick={() => void save()}>
                  <Download size={15} />
                </IB>
              </div>
              <h2>{report.r.headline}</h2>
            </div>
            <div className="sec">
              <div className="kv">
                {report.r.rows.map(([a, b], i) => [<span key={i + 'a'}>{a}</span>, <span key={i + 'b'}>{b}</span>])}
                <span>Connections opened</span>
                <span>{report.r.broken.toLocaleString('en')}</span>
                <span>Parts that came off</span>
                <span>
                  {report.r.off} of {report.r.parts}
                </span>
                {report.r.peakForce > 0.5 && (
                  <>
                    <span>Highest force</span>
                    <span>{report.r.peakForce.toFixed(1)} N</span>
                  </>
                )}
                <span>Highest joint load</span>
                <span>{(Math.min(99, report.r.peakUse) * 100).toFixed(0)}%</span>
              </div>
            </div>
            <div className="sec">
              <Curve
                name={report.r.curve.name}
                unit={report.r.curve.unit}
                xUnit={report.r.curve.x}
                pts={report.r.curve.pts}
                marks={report.r.curve.x === 's' ? report.r.breaks : []}
              />
            </div>
            {report.r.weak.length > 0 && (
              <div className="sec col" style={{ gap: 7 }}>
                <div className="row between">
                  <h3>Weakest points</h3>
                  {who === 'mine' && (
                    <Btn v="sm" icon={<Crosshair size={13} />} onClick={() => locate(report.r.weak.flatMap(w => [w.a, w.b]))}>
                      Show in Build
                    </Btn>
                  )}
                </div>
                {report.r.weak.slice(0, 5).map(w => (
                  <div key={`${w.a}-${w.b}`} className="small">
                    <div>
                      {partName(w.a, report.subject.bricks)} <span className="muted">and</span> {partName(w.b, report.subject.bricks)}
                    </div>
                    <div className="muted">
                      {w.broke
                        ? `${w.broke} connection${w.broke > 1 ? 's' : ''} opened`
                        : `${(w.use * 100).toFixed(0)}% of its strength used`}
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="sec small muted">
              {report.r.simTime.toFixed(1)} s simulated in {(report.r.wallMs / 1000).toFixed(1)} s, {report.r.stepMs.toFixed(1)} ms per step
              {report.r.unsolved ? `, ${report.r.unsolved} ${report.r.unsolved === 1 ? 'check' : 'checks'} did not settle` : ''}. Joint
              strengths are engineering estimates.
            </div>
          </div>
        ) : (
          <div className="sec col" style={{ alignItems: 'flex-start' }}>
            <h2 className="row">
              <FlaskConical size={17} />
              Results
            </h2>
            <p className="soft small">
              {state === 'run'
                ? 'The report appears here when the test ends.'
                : 'Choose a test and run it. You get what broke, where the weak points are and how much force there was.'}
            </p>
          </div>
        )}
        {past.length > 0 && who === 'mine' && (
          <div className="sec col" style={{ gap: 6 }}>
            <h3>Earlier tests of this model</h3>
            {past.slice(report ? 1 : 0, 9).map(l => (
              <button
                key={l.time}
                className="row between small"
                style={{ textAlign: 'left' }}
                onClick={() => {
                  setId(l.report.test);
                  setReport({ r: l.report, name: l.model, subject: mine });
                }}
              >
                <span>
                  <b>{testDef(l.report.test).name}</b>
                  <span className="soft" style={{ display: 'block' }}>
                    {l.report.headline}
                  </span>
                </span>
                {VERDICT[l.report.verdict].icon}
              </button>
            ))}
          </div>
        )}
        {who === 'mine' && !model.bricks.size && (
          <div className="sec">
            <Btn icon={<Hammer size={14} />} onClick={() => app.set({ screen: 'build' })}>
              Go to Build
            </Btn>
          </div>
        )}
      </section>
    </>
  );
}
