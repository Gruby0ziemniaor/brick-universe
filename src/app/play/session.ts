/** Shared by the world and the test lab: input devices, strength checks in a worker, the terrain. */
import { combine, fromKeys, fromPad, keymap, CHANNELS, type PadLike } from '../../core/control/control.ts';
import type { TerrainData } from '../../core/world/terrain.ts';
import type { Construct, Simulation } from '../../core/sim/simulation.ts';
import { findConnections, type Connection, type Placed } from '../../core/connect/connect.ts';
import { carry } from '../../core/connect/carry.ts';
import { fromFile } from '../../core/project/project.ts';
import { count } from '../../core/text.ts';
import { app, say } from '../studio.ts';
import { checker, strength } from '../core.ts';

let terrain: Promise<TerrainData> | null = null;
export const getTerrain = () =>
  (terrain ??= checker.call('terrain', {}).catch(e => {
    terrain = null;
    throw e;
  }));

/** How the open project's parts hold together. In a set opened from a file, what its author joined to nothing rides along. */
export function joinsOf(ps: Placed[]): Connection[] {
  const cs = findConnections(ps);
  if (!fromFile(app.state.project)) return cs;
  const k = carry(ps, cs);
  if (k.parts) say(`${count(k.parts, 'part')} joined to nothing in the file, held in place here`);
  return k.conns.length ? [...cs, ...k.conns] : cs;
}

/** Large models have their strength checked in a worker so that a crash never freezes the picture. */
export function useWorkerStrength(sim: Simulation) {
  const keys = new WeakMap<Connection[], string>();
  let n = 0;
  const tag = Math.random().toString(36).slice(2, 8);
  const last = new Map<number, string>();
  sim.offload = async (c: Construct, loads, gentle, standing) => {
    let key = keys.get(c.conns);
    if (!key) {
      key = `${tag}-${++n}`;
      keys.set(c.conns, key);
      const old = last.get(c.id);
      if (old) void strength.call('forget', { key: old }).catch(() => {});
      last.set(c.id, key);
      void strength
        .call('joints', { key, bricks: c.parts.map(p => ({ id: p.id, part: p.def.id, m: p.m })), conns: c.conns })
        .catch(() => {});
    }
    return strength.call('fracture', { key, loads, gentle, strength: c.strength, standing }).catch(e => {
      keys.delete(c.conns);
      throw e;
    });
  };
}

/** Collects keys, gamepads or wheels, and on-screen levers into channel values. */
export class Input {
  down = new Set<string>();
  levers: Record<string, number> = {};
  /** channels that stay where they are put */ held: Record<string, number> = {};
  pad: string | null = null;
  action?: (code: string) => boolean;
  private off: (() => void)[] = [];
  on = true;
  constructor() {
    const free = (e: Event) => {
      const t = e.target as HTMLElement | null;
      return (
        !app.state.dialog && !t?.closest?.('input:not([type=range]):not([type=checkbox]),textarea,select,[contenteditable],[role=menu]')
      );
    };
    const kd = (e: KeyboardEvent) => {
      if (!this.on || !free(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^(Space|Enter)$/.test(e.code) && (e.target as HTMLElement).closest?.('button')) return;
      if (!e.repeat && this.action?.(e.code)) {
        e.preventDefault();
        return;
      }
      const map = keymap(app.state.settings.bindings);
      if (Object.values(map).includes(e.code) || /^Arrow/.test(e.code)) {
        this.down.add(e.code);
        e.preventDefault();
      }
    };
    const ku = (e: KeyboardEvent) => this.down.delete(e.code),
      clear = () => this.down.clear();
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('blur', clear);
    this.off.push(() => {
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('blur', clear);
    });
  }
  private turn = 0;
  /** A key is either up or down, so the wheels go over in a quarter of a second: a short tap is a small correction. */
  private ease(v: Record<string, number>, dt: number) {
    const step = dt * (v.turn ? 4 : 8);
    this.turn += Math.max(-step, Math.min(step, (v.turn ?? 0) - this.turn));
    return { ...v, turn: this.turn };
  }
  /** dt: time of the simulation since the last call, so that a slow computer steers in the same way */
  read(dt: number): Record<string, number> {
    if (app.state.dialog) this.down.clear();
    const s = app.state.settings;
    const pads = [...(navigator.getGamepads?.() ?? [])].filter(p => p?.connected) as unknown as PadLike[];
    this.pad = pads[0]?.id ?? null;
    const v = combine(
      this.ease(fromKeys(this.down, keymap(s.bindings)), dt),
      this.levers,
      ...pads.slice(0, 1).map(p => fromPad(p, s.padMap)),
    );
    for (const c of CHANNELS) if (!v[c.id] && this.held[c.id]) v[c.id] = this.held[c.id];
    return v;
  }
  dispose() {
    for (const f of this.off) f();
    this.off = [];
  }
}
