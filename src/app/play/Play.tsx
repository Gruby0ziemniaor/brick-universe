/** The World screen: the open project's model, driven through the virtual world. */
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Anchor,
  Camera,
  ChevronDown,
  Cog,
  Gamepad2,
  Hammer,
  Pause,
  Play as PlayIcon,
  RotateCcw,
  Settings2,
  Snail,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { app, dialog, lib, model, patchSettings, refs, say } from '../studio.ts';
import { useStore } from '../store.ts';
import { Arena, type CameraMode } from '../../world/arena.ts';
import { World } from '../../world/world.ts';
import { PLACES, surfaceAt, WATER, waterAt, HALF, type TerrainData } from '../../core/world/terrain.ts';
import type { Connection } from '../../core/connect/connect.ts';
import { placed } from '../../core/model/model.ts';
import { suggestControls } from '../../core/control/control.ts';
import { motorsOf } from '../panels/ControlsPanel.tsx';
import { Bar, Btn, IB, MenuButton, Seg } from '../ui/kit.tsx';
import { getTerrain, Input, joinsOf, useWorkerStrength } from './session.ts';
import { Levers } from './Levers.tsx';
import { gauges, Springs, type Gauge } from './Springs.tsx';
import { breakdown } from '../../core/analysis/assemblies.ts';
import { Hum, knock } from '../editor/sound.ts';
import { count } from '../../core/text.ts';

interface Hud {
  speed: number;
  surface: string;
  broken: number;
  loose: number;
  pace: number;
  power: boolean;
  motors: { name: string; rpm: number; load: number; stopped?: string }[];
  lap: { on: boolean; time: number; last: number; best: number } | null;
  hook: number;
  carrying: number;
  hasHook: boolean;
  fps: number;
  pad: string | null;
  p: [number, number];
  yaw: number;
  tilt: boolean;
  springs: Gauge[];
  /** the engaged speed of the gearbox, from 1; 0 without one */ gear: number;
}
const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
let mapUrl = '';
function paintMap(t: TerrainData): string {
  if (mapUrl) return mapUrl;
  const N = 200,
    c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!,
    d = g.createImageData(N, N);
  const s = t.m / N;
  const mix = (a: number[], b: number[], k: number) => a.map((v, i) => v + (b[i] - v) * k);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const k = (Math.floor((j + 0.5) * s) * t.m + Math.floor((i + 0.5) * s)) * 4;
      const x = -HALF + ((i + 0.5) * 2 * HALF) / N,
        z = -HALF + ((j + 0.5) * 2 * HALF) / N;
      const q = Math.round((t.n * (j + 0.5)) / N) * (t.n + 1) + Math.round((t.n * (i + 0.5)) / N);
      const h = t.heights[q];
      const light = 1 + Math.max(-0.35, Math.min(0.35, (h - (t.heights[q + t.n + 2] ?? h)) / 9));
      let v = [98, 146, 72];
      v = mix(v, [139, 104, 68], t.b[k + 1] / 255);
      v = mix(v, [222, 203, 150], t.b[k] / 255);
      v = mix(v, [244, 247, 250], t.b[k + 2] / 255);
      v = mix(v, [176, 180, 180], t.a[k + 3]);
      if (Math.abs(t.a[k]) < (t.a[k + 2] ? 37 : 28) && t.a[k + 3] < 0.5) v = [66, 70, 77];
      v = mix(v, [188, 226, 242], t.b[k + 3] / 255).map(e => e * light);
      if (h < WATER && waterAt(x, z) !== null) v = [52, 122, 178];
      d.data.set([...v, 255], (j * N + i) * 4);
    }
  g.putImageData(d, 0, 0);
  return (mapUrl = c.toDataURL());
}
function MiniMap({ t, hud, go }: { t: TerrainData; hud: Hud; go: (x: number, z: number) => void }) {
  const u = useMemo(() => paintMap(t), [t]);
  const S = 168,
    f = (v: number) => ((v + HALF) / (2 * HALF)) * S;
  return (
    <button
      className="hud map"
      aria-label="Map: click to move the model there"
      title="Click to move the model there"
      style={{ width: S, height: S, backgroundImage: `url(${u})` }}
      onClick={e => {
        const b = e.currentTarget.getBoundingClientRect();
        go(((e.clientX - b.left) / b.width) * 2 * HALF - HALF, ((e.clientY - b.top) / b.height) * 2 * HALF - HALF);
      }}
    >
      <i style={{ left: f(hud.p[0]), top: f(hud.p[1]), transform: `rotate(${180 - (hud.yaw * 180) / Math.PI}deg)` }} />
    </button>
  );
}

export default function Play() {
  const [w, setW] = useState<World | null>(null);
  const [state, setState] = useState('Shaping the land');
  const [err, setErr] = useState('');
  const [hud, setHud] = useState<Hud | null>(null);
  const [cam, setCam] = useState<CameraMode>('chase');
  const [paused, setPaused] = useState(false);
  const [slow, setSlow] = useState(false);
  const [more, setMore] = useState(true);
  const [bare, setBare] = useState(false);
  const [place, setPlace] = useState('plaza');
  const sound = useStore(app, s => s.settings.sound);
  const project = useStore(app, s => s.project);
  const conns = useRef<Connection[] | undefined>(undefined),
    values = useRef<Record<string, number>>({}),
    input = useMemo(() => new Input(), []),
    hum = useMemo(() => new Hum(), []);
  const controls = useMemo(() => (model.controls.length ? model.controls : suggestControls(motorsOf(), [])).filter(c => c.pos), [project]);
  const byHand = useMemo(() => controls.filter(k => !(k.gears && k.auto)), [controls]);
  const world = useRef<World | null>(null);
  /** which way the machine faces and what covers its mechanics; worked out once for every model */
  const inner = useRef<{ front: 1 | -1; cover: number[] } | null>(null);
  const inside = () => {
    const k = world.current?.arena.construct;
    if (!k) return null;
    if (!inner.current) {
      const names = new Map(model.groups.map(g => [g.id, g.name]));
      const groups = new Map(
        [...model.bricks.values()].flatMap(b => (names.has(b.g!) ? [[b.id, names.get(b.g!)!] as [number, string]] : [])),
      );
      const d = breakdown(k.parts, k.conns, groups, k.mech);
      const cover = d.assemblies.filter(a => a.system === 'body' || a.system === 'cabin').flatMap(a => a.parts);
      inner.current = { front: d.front, cover: cover.length < k.parts.length ? cover : [] };
    }
    return inner.current;
  };
  const bared = useRef(false);
  const strip = (on: boolean) => {
    const cover = inside()?.cover ?? [];
    if (on && !cover.length) return say('This model has no bodywork that could be taken off.', 'warn');
    bared.current = on;
    setBare(on);
    world.current?.arena.veil(on ? cover : []);
  };
  const spawn = (id: string) => {
    const v = world.current;
    if (!v || !model.bricks.size) return;
    setPlace(id);
    const b = refs.editor!.worldBox();
    const size = b.isEmpty() ? 30 : Math.max(12, b.max.x - b.min.x, b.max.z - b.min.z);
    const s = v.spawnAt(id, size, b.isEmpty() ? size : b.min.distanceTo(b.max));
    put(s.p, s.yaw);
  };
  const put = (p: [number, number, number], yaw: number) => {
    const v = world.current!;
    v.unhook();
    v.resetLap();
    conns.current ??= joinsOf(placed(model.bricks.values(), lib));
    const c = v.arena.spawn([...model.bricks.values()], controls, p, yaw, { conns: conns.current });
    conns.current = c.conns.slice();
    if (bared.current) v.arena.veil(inside()?.cover ?? []);
    v.findHooks();
  };
  const here = () => {
    const v = world.current,
      s = v?.arena.state();
    if (!v || !s) return;
    const b = refs.editor!.worldBox();
    const size = Math.max(12, b.max.x - b.min.x, b.max.z - b.min.z);
    const afloat = waterAt(s.p[0], s.p[2]) !== null && v.heightAt(s.p[0], s.p[2]) < WATER - 2;
    put(v.rest(s.p[0], s.p[2], size, afloat), s.yaw);
  };
  const hook = () => {
    const v = world.current;
    if (!v) return;
    if (v.carrying) {
      v.unhook();
      say('Load released');
    } else if (v.hook()) say(`Lifting ${v.carrying} g`);
    else say(v.hasHook ? 'Bring the hook closer to the ring on a crate.' : 'This model has no hook.', 'warn');
  };
  useEffect(() => {
    let dead = false,
      timer = 0;
    const e = refs.engine!;
    const keep = { p: e.camera.position.clone(), t: e.controls.target.clone() };
    void (async () => {
      try {
        await Arena.ready();
        const [t] = await Promise.all([getTerrain(), lib.ensure(['3941', ...[...model.bricks.values()].map(b => b.part)])]);
        if (dead) return;
        setState('Building the town');
        await new Promise(r => setTimeout(r, 30));
        if (dead) return;
        e.scene.background = null;
        e.scene.fog = new THREE.Fog('#c0d3e2', 500, 2500);
        e.scene.environmentIntensity = 0.5;
        e.hemi.intensity = 0.9;
        e.sun.intensity = 3;
        e.camera.near = 0.8;
        e.camera.updateProjectionMatrix();
        const v = new World(e, lib, t);
        world.current = v;
        useWorkerStrength(v.arena.sim);
        (window as any).__app.world = v;
        if (model.bricks.size) {
          setState('Checking how the parts hold together');
          await new Promise(r => setTimeout(r, 30));
          if (dead) {
            v.dispose();
            return;
          }
          conns.current = undefined;
          spawn('plaza');
        } else {
          e.camera.position.set(150, 90, 190);
          e.controls.target.set(0, 5, 0);
        }
        let lastBreak = 0;
        v.arena.sim.onBreak = () => {
          const n = performance.now();
          if (app.state.settings.sound && n - lastBreak > 130) {
            lastBreak = n;
            knock(0.8);
          }
        };
        const up = v.arena.onUpdate;
        v.arena.onUpdate = dt => {
          values.current = v.arena.input = input.read(dt);
          up?.(dt);
        };
        v.arena.start();
        setW(v);
        setState('');
        timer = window.setInterval(() => {
          const a = v.arena,
            s = a.state(),
            c = a.construct;
          if (!s || !c) return;
          const ms = a.sim.motors(c);
          const turning = Math.max(0, ...ms.map(m => Math.min(1.4, Math.abs(m.rpm) / 300)));
          if (app.state.settings.sound && !a.paused) hum.set(turning, Math.max(0, ...ms.map(m => Math.abs(m.load))));
          else hum.set(0, 0);
          const m0 = a.sim.main(c);
          const wet = waterAt(s.p[0], s.p[2]) !== null && s.p[1] < WATER + 4 && v.heightAt(s.p[0], s.p[2]) < WATER;
          setHud({
            speed: Math.hypot(...s.v),
            surface: wet ? 'water' : surfaceAt(s.p[0], s.p[2]),
            broken: c.broken.length,
            loose: c.bodies.reduce(
              (q, b) =>
                q +
                (b !== m0 && !c.joints.some(j => j && (j.a === b || j.b === b)) && !c.balls.some((j: any) => j && (j.a === b || j.b === b))
                  ? b.parts.length
                  : 0),
              0,
            ),
            pace: a.pace,
            power: c.powered,
            motors: ms.map(m => ({
              name: controls.find(k => k.brick === m.brick)?.name ?? m.name,
              rpm: m.rpm,
              load: Math.abs(m.load),
              stopped: m.stopped,
            })),
            lap: v.lap.on || v.lap.best ? { ...v.lap } : null,
            hook: v.hasHook ? v.hookDistance() : 1e9,
            hasHook: v.hasHook,
            carrying: v.carrying,
            fps: e.fps,
            pad: input.pad,
            p: [s.p[0], s.p[2]],
            yaw: s.yaw,
            tilt: s.up < 0.35,
            gear: a.gear(),
            springs: gauges(a.sim.springStates(c), c.parts, c.mech.springs.length ? (inside()?.front ?? -1) : -1),
          });
        }, 140);
      } catch (x) {
        if (!dead) setErr((x as Error).message);
      }
    })();
    return () => {
      dead = true;
      clearInterval(timer);
      hum.stop();
      input.dispose();
      world.current?.dispose();
      world.current = null;
      (window as any).__app.world = null;
      e.scene.fog = null;
      e.camera.position.copy(keep.p);
      e.controls.target.copy(keep.t);
      e.camera.up.set(0, 1, 0);
      e.camera.updateProjectionMatrix();
    };
  }, []);
  const camera = (m: CameraMode) => {
    setCam(m);
    world.current?.arena.setCamera(m);
  };
  useEffect(() => {
    if (w) w.arena.paused = paused;
  }, [w, paused]);
  useEffect(() => {
    if (w) w.arena.speed = slow ? 0.25 : 1;
  }, [w, slow]);
  useEffect(() => {
    if (!sound) hum.set(0, 0);
  }, [sound]);
  input.action = c => {
    if (c === 'KeyC') camera(cam === 'chase' ? 'orbit' : cam === 'orbit' ? 'cab' : 'chase');
    else if (c === 'KeyB') here();
    else if (c === 'KeyH') hook();
    else if (c === 'KeyP') setPaused(!paused);
    else if (c === 'Home') spawn(place);
    else return false;
    return true;
  };
  // mouse: left pulls things, right looks around
  useEffect(() => {
    if (!w) return;
    const el = refs.engine!.renderer.domElement;
    const a = w.arena;
    let look: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => {
      if (e.button === 0 && a.grab(e.clientX, e.clientY)) {
        el.setPointerCapture(e.pointerId);
        a.engine.controls.enabled = false;
      } else if (e.button === 2 && a.camera === 'chase') {
        look = { x: e.clientX, y: e.clientY };
        a.look.held = true;
        el.setPointerCapture(e.pointerId);
      }
    };
    const move = (e: PointerEvent) => {
      if (a.holding) a.drag(e.clientX, e.clientY);
      if (look) {
        a.look.yaw -= (e.clientX - look.x) * 0.006;
        a.look.pitch += (e.clientY - look.y) * 0.004;
        a.look.pitch = Math.max(-0.4, Math.min(1, a.look.pitch));
        look = { x: e.clientX, y: e.clientY };
      }
    };
    const up = () => {
      a.release();
      look = null;
      a.look.held = false;
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      if (a.holding) a.drag(e.clientX, e.clientY, -Math.sign(e.deltaY) * 0.06);
      else if (a.camera === 'chase') a.zoom = Math.max(0.35, Math.min(6, a.zoom * Math.exp(e.deltaY * 0.0011)));
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: false });
    const menu = (e: Event) => e.preventDefault();
    el.addEventListener('contextmenu', menu);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('contextmenu', menu);
    };
  }, [w]);
  if (err)
    return (
      <div className="float" style={{ inset: '35% 25% auto', padding: 20 }}>
        <h2>The world could not be opened</h2>
        <p className="soft">{err}</p>
      </div>
    );
  if (!w)
    return (
      <div className="boot" style={{ position: 'absolute', inset: 0 }}>
        <img src="./icon.svg" alt="" />
        <span className="soft" role="status">
          {state}
        </span>
      </div>
    );
  if (!model.bricks.size)
    return (
      <div
        className="hud"
        style={{ left: '50%', top: '40%', transform: 'translate(-50%,-50%)', padding: 22, textAlign: 'center', width: 360 }}
      >
        <h2>There is nothing to drive yet</h2>
        <p className="soft" style={{ margin: '8px 0 14px' }}>
          Build something or let the AI build it, then bring it here.
        </p>
        <Btn v="pri" icon={<Hammer size={15} />} onClick={() => app.set({ screen: 'build' })}>
          Go to Build
        </Btn>
      </div>
    );
  return (
    <>
      <div className="hud row" style={{ left: 12, top: 12, padding: 5, gap: 3 }} role="toolbar" aria-label="World">
        <MenuButton t="Go to a place" className="btn sm" items={() => PLACES.map(p => ({ label: p.name, run: () => spawn(p.id) }))}>
          <span>{PLACES.find(p => p.id === place)?.name ?? 'Go to'}</span>
          <ChevronDown size={14} />
        </MenuButton>
        <IB t="Start again from here" k="Home" onClick={() => spawn(place)}>
          <RotateCcw size={17} />
        </IB>
        <IB t="Repair and put upright" k="B" onClick={here}>
          <Wrench size={17} />
        </IB>
        <span className="sepv" />
        <Seg
          value={cam}
          options={[
            ['chase', 'Follow'],
            ['orbit', 'Free'],
            ['cab', 'On board'],
          ]}
          onChange={camera}
        />
        <span className="sepv" />
        <IB t={paused ? 'Continue' : 'Pause'} k="P" on={paused} onClick={() => setPaused(!paused)}>
          {paused ? <PlayIcon size={17} /> : <Pause size={17} />}
        </IB>
        <IB t="Slow motion" on={slow} onClick={() => setSlow(!slow)}>
          <Snail size={17} />
        </IB>
        <IB t={bare ? 'Put the bodywork back' : 'Show only the mechanics'} on={bare} onClick={() => strip(!bare)}>
          <Cog size={17} />
        </IB>
        <IB t={sound ? 'Sound off' : 'Sound on'} onClick={() => patchSettings({ sound: !sound })}>
          {sound ? <Volume2 size={17} /> : <VolumeX size={17} />}
        </IB>
        <IB
          t="Put scenery back"
          onClick={() => {
            w.unhook();
            w.arena.resetLoose();
          }}
        >
          <Camera size={0} />
          <Settings2 size={17} />
        </IB>
      </div>
      {hud && (
        <MiniMap
          t={w.data}
          hud={hud}
          go={(x, z) => {
            const v = world.current!;
            const s = v.arena.state();
            put(v.rest(x, z, 40, waterAt(x, z) !== null && v.heightAt(x, z) < WATER - 4), s?.yaw ?? 0);
          }}
        />
      )}
      {hud && (
        <div className="hud col" style={{ right: 12, top: 192, width: 168, padding: '11px 13px', gap: 7 }} data-testid="hud">
          <div className="row between" style={{ alignItems: 'baseline' }}>
            <span className="speedo">{(hud.speed / 100).toFixed(2)}</span>
            <span className="muted small">m/s</span>
          </div>
          <div className="small muted">On {hud.surface}</div>
          {hud.gear > 0 && (
            <div className="row small" style={{ gap: 6 }} data-testid="gear">
              <span className="muted">Gear</span> <b className="num">{hud.gear}</b>
              {controls.some(k => k.gears && k.auto) && <span className="muted">changed by the program</span>}
            </div>
          )}
          {hud.lap && (
            <div className="kv">
              <span>Lap</span>
              <b>{clock(hud.lap.time)}</b>
              {hud.lap.last > 0 && (
                <>
                  <span>Last</span>
                  <span>{clock(hud.lap.last)}</span>
                </>
              )}
              {hud.lap.best > 0 && (
                <>
                  <span>Best</span>
                  <span>{clock(hud.lap.best)}</span>
                </>
              )}
            </div>
          )}
          {hud.motors.length > 0 && (
            <>
              <button className="row between small" onClick={() => setMore(!more)} aria-expanded={more}>
                <h3>Motors</h3>
                <ChevronDown size={13} style={{ transform: more ? 'rotate(180deg)' : '' }} />
              </button>
              {more &&
                hud.motors.slice(0, 8).map((m, i) => (
                  <div key={i}>
                    <div className="row between small">
                      <span className="soft" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {m.name}
                      </span>
                      <span className="num muted">{Math.abs(Math.round(m.rpm))}</span>
                    </div>
                    <Bar v={m.load} kind={m.load > 0.92 ? 'bad' : m.load > 0.7 ? 'warn' : ''} />
                  </div>
                ))}
            </>
          )}
          {hud.springs.length > 0 && (
            <>
              <h3 className="small">Suspension</h3>
              <Springs l={hud.springs} />
            </>
          )}
          {hud.motors
            .filter(m => m.stopped !== undefined)
            .map(m => (
              <div key={m.name} className="small" role="status" style={{ color: '#ffd27a' }}>
                {m.name} is at its stop{m.stopped ? `: ${m.stopped}` : ''}
              </div>
            ))}
          {hud.broken > 0 && (
            <div className="small" style={{ color: '#ff9a8f' }}>
              {count(hud.broken, 'connection')} broken{hud.loose ? `, ${count(hud.loose, 'part')} off` : ''}
            </div>
          )}
          {hud.pace < 0.8 && !slow && !paused && <div className="small muted">Running at {Math.round(hud.pace * 100)}% of real speed</div>}
          {hud.pad && (
            <div className="small muted row" style={{ gap: 5 }}>
              <Gamepad2 size={13} />
              Gamepad connected
            </div>
          )}
        </div>
      )}
      {hud && !hud.power && hud.motors.length > 0 && (
        <div className="hud note" style={{ left: '50%', top: 66, transform: 'translateX(-50%)' }}>
          The motors have no power. Add a battery box in Build.
        </div>
      )}
      {hud && !hud.motors.length && (
        <div className="hud note" style={{ left: '50%', top: 66, transform: 'translateX(-50%)' }}>
          This model has no motors. Pull it with the mouse, or add motors in Build.
        </div>
      )}
      {hud?.tilt && (
        <div className="hud row" style={{ left: '50%', bottom: 150, transform: 'translateX(-50%)', padding: '8px 10px 8px 14px' }}>
          Tipped over
          <Btn v="sm pri" icon={<Wrench size={14} />} onClick={here}>
            Put upright
          </Btn>
        </div>
      )}
      {hud?.hasHook && (hud.carrying > 0 || hud.hook < 25) && (
        <div className="hud row" style={{ left: '50%', bottom: 14, transform: 'translateX(-50%)', padding: '8px 10px 8px 14px' }}>
          <Anchor size={15} />
          {hud.carrying
            ? `Carrying ${hud.carrying} g`
            : hud.hook < 5
              ? 'The hook is close enough'
              : `Ring is ${hud.hook.toFixed(0)} cm away`}
          <Btn v="sm pri" disabled={!hud.carrying && hud.hook >= 5} onClick={hook}>
            {hud.carrying ? 'Release' : 'Attach'}
            <kbd>H</kbd>
          </Btn>
        </div>
      )}
      <Levers controls={byHand} input={input} value={() => values.current} />
      <div className="hud small muted row" style={{ right: 12, bottom: 12, padding: '5px 10px', gap: 12 }}>
        <span>Drag things with the left button, look around with the right</span>
        <button className="soft" onClick={() => dialog('settings', 'keys')}>
          Change keys
        </button>
        <span className="num">{Math.round(hud?.fps ?? 0)} fps</span>
      </div>
    </>
  );
}
