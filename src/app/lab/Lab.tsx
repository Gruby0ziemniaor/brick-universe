/** The Test lab screen. */
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Activity,
  CloudLightning,
  Gauge,
  Hammer,
  LoaderCircle,
  MoveDown,
  Orbit,
  Play as PlayIcon,
  Repeat,
  Scale,
  Square,
  Waves,
  Wind,
  Zap,
  Construction,
  Mountain,
  Rocket,
  FlaskConical,
  Pause,
  RotateCcw,
  Merge,
  Droplets,
  Weight,
} from 'lucide-react';
import { requests, type LabRequest } from '../requests.ts';
import { app, lib, model, refs, say, touched } from '../studio.ts';
import { useStore } from '../store.ts';
import { Arena } from '../../world/arena.ts';
import { LabRoom } from '../../world/labroom.ts';
import { LabCamera, VIEWS, type LabView } from '../../world/labcam.ts';
import { Tape } from '../../world/tape.ts';
import { allParams, COMMON, LabRun, TESTS, testDef, type LabReport, type Param, type TestId } from '../../core/lab/lab.ts';
import { findConnections, type Connection } from '../../core/connect/connect.ts';
import { builder } from '../core.ts';
import { planOffline } from '../../core/ai/plan.ts';
import type { Brick, ControlBinding } from '../../core/model/model.ts';
import { placed } from '../../core/model/model.ts';
import { suggestControls } from '../../core/control/control.ts';
import { motorsOf } from '../panels/ControlsPanel.tsx';
import { joinsOf, useWorkerStrength } from '../play/session.ts';
import { knock } from '../editor/sound.ts';
import { saveFile } from '../storage.ts';
import { tr } from '../i18n/i18n.ts';
import { Bar, Btn, IB, Range, Seg } from '../ui/kit.tsx';
import { Report, reportText, VERDICT, type Earlier } from './Report.tsx';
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
  collision: Merge,
  flood: Droplets,
  durability: Weight,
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
  { text: 'Two supercars head-on', subject: 'red supercar', test: 'collision', params: { speed: 3 } },
  { text: 'A flood around a house', subject: 'house', test: 'flood', params: { kind: 1, depth: 35, current: 120 } },
];
/** tests of the examples, kept while the program runs; tests of the project are saved with it */
const session = new Map<string, Earlier[]>();
const defaults = (t: TestId) => Object.fromEntries(allParams(t).map(p => [p.id, p.def]));
const RATES: [number, string][] = [
  [0.1, '0.1×'],
  [0.25, '0.25×'],
  [0.5, '0.5×'],
  [1, '1×'],
  [2, '2×'],
];
interface Player {
  t: number;
  playing: boolean;
  rate: number;
}

export default function Lab() {
  const project = useStore(app, s => s.project);
  const [id, setId] = useState<TestId>('crash');
  const [params, setParams] = useState<Record<string, Record<string, number>>>({});
  const [who, setWho] = useState<string>(model.bricks.size ? 'mine' : 'house');
  const [state, setState] = useState<'idle' | 'prep' | 'run' | 'done'>('idle');
  const [live, setLive] = useState({ note: '', progress: 0, broken: 0, frozen: false, rows: [] as [string, string][] });
  const [report, setReport] = useState<{ r: LabReport; name: string; subject: Subject; time: number } | null>(null);
  const [slow, setSlow] = useState(false);
  const [view, setView] = useState<LabView>('auto');
  const [play, setPlay] = useState<{ t: number; playing: boolean; rate: number; length: number; moment: number | null } | null>(null);
  const [err, setErr] = useState('');
  const arena = useRef<Arena | null>(null),
    room = useRef<LabRoom | null>(null),
    cam = useRef<LabCamera | null>(null),
    tape = useRef<Tape | null>(null),
    player = useRef<Player | null>(null),
    run = useRef<LabRun | null>(null),
    ready = useRef<{ key: string; go: () => void } | null>(null),
    wanted = useRef<LabRequest | null>(null),
    token = useRef(0),
    looks = useRef({ view, slow }),
    conns = useRef(new WeakMap<object, Connection[]>());
  looks.current = { view, slow };
  const test = testDef(id);
  const values: Record<string, number> = { ...defaults(id), ...params[id] };
  const past = project?.lab ?? [];
  const mine = useMemo<Subject>(
    () => ({
      name: project?.name ?? 'Model',
      bricks: [...model.bricks.values()].filter(b => !b.hide),
      controls: model.controls.length ? model.controls : suggestControls(motorsOf(), []),
    }),
    [project],
  );
  const teardown = () => {
    ready.current = null;
    run.current?.stop();
    run.current = null;
    player.current = null;
    tape.current = null;
    room.current?.clear();
    arena.current?.dispose();
    arena.current = null;
    room.current = null;
    cam.current = null;
    (window as any).__app.lab = null;
  };
  const look = (v: LabView) => {
    looks.current.view = v;
    setView(v);
    cam.current?.set(v);
  };
  useEffect(() => {
    const e = refs.engine!;
    const c = e.camera;
    const keep = {
      p: c.position.clone(),
      t: e.controls.target.clone(),
      near: c.near,
      far: c.far,
      left: e.controls.mouseButtons.LEFT,
      bg: e.scene.background,
    };
    e.scene.environmentIntensity = 0.55;
    e.hemi.intensity = 0.75;
    e.sun.intensity = 2.5;
    e.controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
    // whoever takes hold of the picture wants to look around
    const el = e.renderer.domElement;
    const take = () => {
      if (looks.current.view !== 'free') look('free');
    };
    el.addEventListener('pointerdown', take, true);
    el.addEventListener('wheel', take, { capture: true, passive: true });
    if (!requests.state.lab) void setup(who, id, values, false);
    return () => {
      el.removeEventListener('pointerdown', take, true);
      el.removeEventListener('wheel', take, true);
      wanted.current?.done(null);
      wanted.current = null;
      token.current++;
      builder.busy && state === 'prep' && builder.stop();
      teardown();
      e.scene.fog = null;
      e.scene.background = null;
      c.near = keep.near;
      c.far = keep.far;
      c.updateProjectionMatrix();
      e.controls.mouseButtons.LEFT = keep.left;
      c.position.copy(keep.p);
      e.controls.target.copy(keep.t);
    };
  }, []);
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
  const keyOf = (w: string, t: TestId, p: Record<string, number>) => JSON.stringify([w, t, allParams(t).map(q => p[q.id] ?? q.def)]);
  /** Set up the room and the rig. With go the test starts at once, otherwise everything stands ready and can be looked at. */
  async function setup(w: string, t: TestId, p: Record<string, number>, go: boolean) {
    const me = ++token.current;
    setErr('');
    if (go || !made.has(w)) setState(w === 'mine' && !go ? 'idle' : 'prep');
    if (go) setReport(null);
    try {
      await Arena.ready();
      const s = await subject(w);
      if (me !== token.current) return;
      if (!s.bricks.length) {
        teardown();
        setPlay(null);
        setState('idle');
        return;
      }
      if (go) setLive({ note: 'Setting up', progress: 0, broken: 0, frozen: false, rows: [] });
      await lib.ensure(s.bricks.map(b => b.part));
      await new Promise(r => setTimeout(r, 20));
      if (me !== token.current) return;
      teardown();
      setPlay(null);
      const e = refs.engine!;
      const a = new Arena(e, lib);
      arena.current = a;
      useWorkerStrength(a.sim);
      const rm = (room.current = new LabRoom(a));
      const ps = placed(s.bricks as Brick[], lib);
      let cs = conns.current.get(s.bricks);
      if (!cs) conns.current.set(s.bricks, (cs = w === 'mine' ? joinsOf(ps) : findConnections(ps)));
      const q = new LabRun(a.sim, ps, cs, s.controls, t, p, rm.add);
      run.current = q;
      rm.start(q, e.quality === 'low');
      e.scene.background = rm.hall!.background;
      e.scene.fog = rm.hall!.fog;
      a.shadowRadius = Math.max(60, Math.max(...q.size) * 1.9);
      a.adopt(q.c, s.bricks as Brick[], []);
      for (const o of q.others) a.join(o, s.bricks, 1_000_000);
      const eye = (cam.current = new LabCamera(a));
      eye.room = rm.hall!.room;
      eye.begin(q);
      a.rig = eye.update;
      const S = Math.max(...q.size);
      const out = eye.room.top === null;
      e.camera.near = out ? 4 : 1.5;
      e.camera.far = out ? 60000 : Math.max(4000, (eye.room.z1 - eye.room.z0) * 1.3);
      e.camera.updateProjectionMatrix();
      a.minCamera = () => eye.room.floor;
      a.engine.controls.maxDistance = out ? 9000 : 1500;
      eye.set('auto');
      eye.update(0, true);
      if (looks.current.view !== 'auto') eye.set(looks.current.view);
      a.followModel = t !== 'drop';
      a.hold = () => a.sim.checking;
      a.paused = true;
      const film = (tape.current = new Tape());
      let lastKnock = 0;
      const sound = () => {
        const n = performance.now();
        if (app.state.settings.sound && n - lastKnock > 120) {
          lastKnock = n;
          knock(0.9);
        }
      };
      a.sim.onBreak = (_c, ev) => {
        film.knock([ev.point[0], ev.point[1], ev.point[2]], ev.peak);
        rm.hit([ev.point[0], ev.point[1], ev.point[2]], ev.peak);
        sound();
      };
      a.sim.afterStep = () => film.take(q, a);
      let ui = 0,
        frozen = performance.now(),
        shown = -1;
      a.onUpdate = dt => {
        const n = performance.now();
        const pl = player.current;
        if (pl) {
          // replay
          const near = film.moment !== null && looks.current.view === 'auto' && pl.t > film.moment - 0.25 && pl.t < film.moment + 0.7;
          const d = pl.playing ? dt * pl.rate * (near && pl.rate >= 1 ? 0.2 : 1) : 0;
          const was = pl.t;
          pl.t = Math.min(film.length, pl.t + d);
          if (pl.playing && pl.t >= film.length) pl.playing = false;
          if (pl.t !== shown) {
            const f = film.show(pl.t, a, rm.put);
            if (f) rm.recall(f.f, f.next, f.k);
            if (d > 0)
              for (let i = film.index(was) + 1; i <= film.index(pl.t); i++)
                for (const h of film.frames[i].hits) {
                  rm.hit(h.p, h.peak);
                  sound();
                }
            shown = pl.t;
          }
          eye.time = pl.t;
          eye.panels = 640;
          rm.update(d, false);
          if (n - ui > 70) {
            ui = n;
            const f = film.frames[film.index(pl.t)];
            setPlay({ t: pl.t, playing: pl.playing, rate: pl.rate, length: film.length, moment: film.moment });
            if (f) setLive(l => ({ ...l, broken: f.broken, rows: f.live }));
          }
        } else {
          a.speed = (looks.current.slow ? 0.25 : 1) * (looks.current.view === 'auto' && q.action ? 0.3 : 1);
          eye.time = q.time;
          eye.panels = 420;
          if (q.moment) eye.mark(q.moment.t, q.moment.p);
          rm.update(a.paused || a.hold?.() ? 0 : dt * a.speed, true);
          if (!a.paused && n - ui > 90) {
            ui = n;
            setLive({
              note: q.note,
              progress: q.progress,
              broken: q.c.broken.length,
              frozen: a.sim.checking && n - frozen > 400,
              rows: q.live,
            });
          }
          if (!a.sim.checking) frozen = n;
          if (!a.paused && q.done && q.report) over(q.report);
        }
        if (looks.current.view === 'free') eye.keep(e.camera.position, 6);
      };
      const over = (r: LabReport) => {
        const time = Date.now();
        a.paused = true;
        film.moment = q.moment?.t ?? null;
        film.take(q, a);
        player.current = { t: film.length, playing: false, rate: 1 };
        setPlay({ t: film.length, playing: false, rate: 1, length: film.length, moment: film.moment });
        setState('done');
        setReport({ r, name: s.name, subject: s, time });
        const ask = wanted.current;
        wanted.current = null;
        if (ask) setTimeout(() => ask.done(r), 0);
        const half = (l: [number, number][]) => (l.length > 120 ? l.filter((_, i) => i % 2 === 0) : l);
        const small = { ...r, curve: { ...r.curve, pts: half(r.curve.pts) }, more: r.more?.map(m => ({ ...m, pts: half(m.pts) })) };
        if (w === 'mine' && app.state.project) {
          const P = app.state.project;
          P.lab = [{ time, model: s.name, bricks: s.bricks.length, report: small }, ...(P.lab ?? [])].slice(0, 20);
          touched();
        } else session.set(w, [{ time, report: small }, ...(session.get(w) ?? [])].slice(0, 12));
      };
      ready.current = {
        key: keyOf(w, t, p),
        go: () => {
          ready.current = null;
          a.paused = false;
          setReport(null);
          setLive({ note: '', progress: 0, broken: 0, frozen: false, rows: [] });
          setState('run');
        },
      };
      a.start();
      a.setCamera(looks.current.view === 'free' ? 'orbit' : 'rig', true);
      (window as any).__app.lab = { arena: a, run: q, tape: film, camera: eye, room: rm, size: S };
      if (go) ready.current.go();
      else setState('idle');
    } catch (x) {
      if (me === token.current) {
        setErr((x as Error).message);
        setState('idle');
        wanted.current?.done(null);
        wanted.current = null;
      }
    }
  }
  const timer = useRef(0);
  /** show the room as it is set now, a moment after the last change */
  const preview = (w: string, t: TestId, p: Record<string, number>, wait = 350) => {
    clearTimeout(timer.current);
    ready.current = null;
    timer.current = window.setTimeout(() => void setup(w, t, p, false), wait);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  const start = (t = id, w = who, p = values) => {
    clearTimeout(timer.current);
    if (ready.current?.key === keyOf(w, t, p)) ready.current.go();
    else void setup(w, t, p, true);
  };
  const change = (k: string, v: number) => {
    const p = { ...values, [k]: v };
    setParams({ ...params, [id]: p });
    preview(who, id, p);
  };
  const choose = (t: TestId) => {
    setId(t);
    preview(who, t, { ...defaults(t), ...params[t] }, 60);
  };
  const stop = () => {
    const q = run.current;
    if (q && !q.done) q.finish();
  };
  const asked = useStore(requests, s => s.lab);
  useEffect(() => {
    if (!asked) return;
    requests.set({ lab: null });
    wanted.current?.done(null);
    wanted.current = asked;
    setWho('mine');
    setId(asked.test);
    const p = { ...defaults(asked.test), ...asked.params };
    setParams(o => ({ ...o, [asked.test]: p }));
    start(asked.test, 'mine', p);
  }, [asked]);
  const save = async () => {
    if (!report) return;
    if (
      await saveFile(
        `${report.name} ${tr(testDef(report.r.test).name)}.txt`.replace(/[^\p{L}\p{N} ._-]+/gu, ''),
        reportText(report.r, report.name, report.subject.bricks).split('\n').map(tr).join('\n'),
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
  const control = (f: (p: Player) => void) => {
    const p = player.current;
    if (!p) return;
    f(p);
    setPlay(l => l && { ...l, t: p.t, playing: p.playing, rate: p.rate });
  };
  const toggle = () =>
    control(p => {
      if (!p.playing && p.t >= (tape.current?.length ?? 0) - 0.01) p.t = 0;
      p.playing = !p.playing;
    });
  const busy = state === 'run' || state === 'prep';
  const earlier: Earlier[] = report
    ? (who === 'mine' ? past.map(l => ({ time: l.time, report: l.report })) : (session.get(who) ?? [])).filter(
        e => e.report.test === report.r.test && e.time !== report.time,
      )
    : [];
  const field = (p: Param) =>
    p.options ? (
      <div key={p.id} className="col" style={{ gap: 4 }}>
        <span className="soft small">{p.name}</span>
        {p.options.length > 3 ? (
          <select className="in" aria-label={p.name} value={values[p.id]} disabled={busy} onChange={e => change(p.id, +e.target.value)}>
            {p.options.map(([v, n]) => (
              <option key={v} value={v}>
                {n}
              </option>
            ))}
          </select>
        ) : (
          <Seg value={values[p.id]} options={p.options} onChange={v => !busy && change(p.id, v)} />
        )}
        {p.note && <div className="muted small">{p.note}</div>}
      </div>
    ) : (
      <div key={p.id}>
        <Range
          label={p.name}
          value={values[p.id]}
          min={p.min}
          max={p.max}
          step={p.step}
          onChange={v => !busy && change(p.id, v)}
          fmt={v => `${v}${p.unit === '°' || p.unit.startsWith('%') ? '' : ' '}${p.unit}`}
        />
        {p.note && <div className="muted small">{p.note}</div>}
      </div>
    );
  const some = who !== 'mine' || model.bricks.size > 0;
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
              setReport(null);
              preview(e.target.value, id, values, 0);
            }}
          >
            {model.bricks.size > 0 && (
              <option value="mine">
                {project?.name} ({tr(count(model.bricks.size, 'part'))})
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
                onClick={() => choose(t.id)}
              >
                <I size={17} />
                <span>{t.name}</span>
              </button>
            );
          })}
        </div>
        <div className="sec col" style={{ gap: 9 }}>
          <p className="soft small">{test.text}</p>
          {test.params.map(field)}
          <details>
            <summary>Place and simulation</summary>
            <div className="col" style={{ gap: 9, marginTop: 9 }}>
              {COMMON.map(field)}
            </div>
          </details>
          {state === 'run' ? (
            <Btn v="bad full" icon={<Square size={14} />} onClick={stop}>
              Stop the test
            </Btn>
          ) : (
            <Btn
              v="pri full"
              disabled={state === 'prep' || !some}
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
                const p = { ...defaults(f.test), ...f.params };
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
          {live.rows.length > 0 && (
            <div className="kv small">{live.rows.map(([a, b]) => [<span key={a}>{a}</span>, <span key={a + 'v'}>{b}</span>])}</div>
          )}
        </div>
      )}
      {some && (
        <div className="hud labcam col" aria-label="Camera and replay">
          {state === 'done' && play && (
            <div className="row" style={{ gap: 7 }} data-testid="replay">
              <IB t={play.playing ? 'Pause' : 'Play the replay'} onClick={toggle}>
                {play.playing ? <Pause size={17} /> : <PlayIcon size={17} />}
              </IB>
              <IB
                t="Replay from the start"
                onClick={() =>
                  control(p => {
                    p.t = 0;
                    p.playing = true;
                  })
                }
              >
                <RotateCcw size={16} />
              </IB>
              <div className="tl">
                <input
                  type="range"
                  aria-label="Moment of the test"
                  min={0}
                  max={play.length}
                  step={0.01}
                  value={play.t}
                  onChange={e =>
                    control(p => {
                      p.t = +e.target.value;
                      p.playing = false;
                    })
                  }
                />
                {play.moment !== null && <i style={{ left: `${(play.moment / Math.max(0.01, play.length)) * 100}%` }} />}
              </div>
              <span className="num small" style={{ minWidth: 86, textAlign: 'right' }}>
                {play.t.toFixed(2)} / {play.length.toFixed(1)} s
              </span>
              <select
                className="in sm"
                aria-label="Speed of the replay"
                value={play.rate}
                onChange={e =>
                  control(p => {
                    p.rate = +e.target.value;
                  })
                }
              >
                {RATES.map(([v, n]) => (
                  <option key={v} value={v}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          )}
          <Seg value={view} options={VIEWS} onChange={look} />
        </div>
      )}
      {err && (
        <div className="float note bad" style={{ left: '50%', top: 20, transform: 'translateX(-50%)' }}>
          {err}
        </div>
      )}
      <section className="float labr" aria-label="Results">
        {report ? (
          <Report
            key={report.time}
            r={report.r}
            bricks={report.subject.bricks}
            earlier={earlier}
            onSave={() => void save()}
            onLocate={who === 'mine' ? locate : undefined}
            at={state === 'done' && play && play.t < play.length ? play.t : undefined}
          />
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
            {past
              .filter(l => l.time !== report?.time)
              .slice(0, 8)
              .map(l => (
                <button
                  key={l.time}
                  className="row between small"
                  style={{ textAlign: 'left' }}
                  disabled={busy}
                  onClick={() => {
                    setId(l.report.test);
                    setReport({ r: l.report, name: l.model, subject: mine, time: l.time });
                    if (state === 'done') preview('mine', l.report.test, { ...defaults(l.report.test), ...l.report.params }, 0);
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
