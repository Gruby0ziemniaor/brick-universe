import type { PartsLibrary } from '../parts/library.ts';
import type { Placed } from '../connect/connect.ts';
import { aabb, clean, type Mat } from '../math.ts';

export interface Brick {
  id: number;
  part: string;
  color: number;
  m: Mat;
  /** user group / assembly id */
  g?: number;
  /** editor-only: hidden or locked */
  hide?: boolean;
  lock?: boolean;
}
export interface Group {
  id: number;
  name: string;
}
export interface ControlBinding {
  brick: number;
  name: string;
  /** key codes and optional gamepad axis/button */
  pos?: string;
  neg?: string;
  axis?: number;
  btnPos?: number;
  btnNeg?: number;
  mode: 'speed' | 'servo';
  speed: number;
  invert?: boolean;
}
export interface ModelData {
  bricks: Brick[];
  groups: Group[];
  controls: ControlBinding[];
  nextId: number;
}

export type Change = {
  added?: Brick[];
  removed?: Brick[];
  changed?: { before: Brick; after: Brick }[];
  groups?: { before: Group[]; after: Group[] };
  controls?: { before: ControlBinding[]; after: ControlBinding[] };
  label: string;
};

/** The editable document: bricks, groups and motor controls, with undo and redo. */
export class Model {
  bricks = new Map<number, Brick>();
  groups: Group[] = [];
  controls: ControlBinding[] = [];
  nextId = 1;
  version = 0;
  undoStack: Change[] = [];
  redoStack: Change[] = [];
  private listeners = new Set<(c: Change, dir: 1 | -1) => void>();

  static from(d: Partial<ModelData>): Model {
    const m = new Model();
    m.load(d);
    return m;
  }
  load(d: Partial<ModelData>) {
    this.bricks.clear();
    let max = 0;
    for (const b of d.bricks ?? []) {
      if (!b || typeof b.part !== 'string' || !Array.isArray(b.m) || b.m.length !== 12 || !b.m.every(Number.isFinite)) continue;
      this.bricks.set(b.id, { ...b, m: [...b.m] });
      max = Math.max(max, b.id);
    }
    this.groups = [...(d.groups ?? [])];
    this.controls = [...(d.controls ?? [])];
    this.nextId = Math.max(d.nextId ?? 1, max + 1);
    this.undoStack = [];
    this.redoStack = [];
    this.version++;
  }
  toJSON(): ModelData {
    return { bricks: [...this.bricks.values()], groups: this.groups, controls: this.controls, nextId: this.nextId };
  }
  on(f: (c: Change, dir: 1 | -1) => void) {
    this.listeners.add(f);
    return () => {
      this.listeners.delete(f);
    };
  }

  private apply(c: Change, dir: 1 | -1) {
    const add = dir > 0 ? c.added : c.removed,
      del = dir > 0 ? c.removed : c.added;
    for (const b of del ?? []) this.bricks.delete(b.id);
    for (const b of add ?? []) this.bricks.set(b.id, { ...b });
    for (const x of c.changed ?? []) {
      const v = dir > 0 ? x.after : x.before;
      this.bricks.set(v.id, { ...v });
    }
    if (c.groups) this.groups = dir > 0 ? c.groups.after : c.groups.before;
    if (c.controls) this.controls = dir > 0 ? c.controls.after : c.controls.before;
    this.version++;
    for (const l of this.listeners) l(c, dir);
  }
  commit(c: Change) {
    if (!c.added?.length && !c.removed?.length && !c.changed?.length && !c.groups && !c.controls) return;
    this.undoStack.push(c);
    if (this.undoStack.length > 500) this.undoStack.shift();
    this.redoStack = [];
    this.apply(c, 1);
  }
  undo() {
    const c = this.undoStack.pop();
    if (c) {
      this.redoStack.push(c);
      this.apply(c, -1);
    }
    return c?.label;
  }
  redo() {
    const c = this.redoStack.pop();
    if (c) {
      this.undoStack.push(c);
      this.apply(c, 1);
    }
    return c?.label;
  }

  /** Adds parts, with the groups and controls they bring along, as one step to undo. Group numbers are given anew. */
  add(
    items: Omit<Brick, 'id'>[],
    label = 'Add',
    more: { groups?: Group[]; controls?: (Omit<ControlBinding, 'brick'> & { index: number })[] } = {},
  ): number[] {
    let next = Math.max(0, ...this.groups.map(g => g.id));
    const used = new Set(items.map(b => b.g));
    const map = new Map((more.groups ?? []).filter(g => used.has(g.id)).map(g => [g.id, { id: ++next, name: g.name }]));
    const added = items.map(b => {
      const { g, ...rest } = b;
      const to = more.groups ? map.get(g!)?.id : g;
      return { ...rest, ...(to === undefined ? {} : { g: to }), m: clean(b.m), id: this.nextId++ };
    });
    const controls = (more.controls ?? []).filter(c => added[c.index]).map(({ index, ...c }) => ({ ...c, brick: added[index].id }));
    this.commit({
      added,
      label,
      ...(map.size ? { groups: { before: this.groups, after: [...this.groups, ...map.values()] } } : {}),
      ...(controls.length ? { controls: { before: this.controls, after: [...this.controls, ...controls] } } : {}),
    });
    return added.map(b => b.id);
  }
  remove(ids: Iterable<number>, label = 'Delete') {
    const set = new Set(ids);
    const removed = [...set].map(i => this.bricks.get(i)!).filter(Boolean);
    const ctl = this.controls.some(c => set.has(c.brick))
      ? { before: this.controls, after: this.controls.filter(c => !set.has(c.brick)) }
      : undefined;
    this.commit({ removed, controls: ctl, label });
  }
  update(patch: Map<number, Partial<Brick>>, label = 'Edit') {
    const changed = [...patch].flatMap(([id, p]) => {
      const b = this.bricks.get(id);
      return b ? [{ before: { ...b }, after: { ...b, ...p, id, ...(p.m ? { m: clean(p.m) } : {}) } }] : [];
    });
    this.commit({ changed, label });
  }
  replaceAll(items: Omit<Brick, 'id'>[], groups: Group[], controls: (Omit<ControlBinding, 'brick'> & { index: number })[], label: string) {
    const added = items.map(b => ({ ...b, m: clean(b.m), id: this.nextId++ }));
    const cs = controls.map(({ index, ...c }) => ({ ...c, brick: added[index].id }));
    this.commit({
      removed: [...this.bricks.values()],
      added,
      groups: { before: this.groups, after: groups },
      controls: { before: this.controls, after: cs },
      label,
    });
  }
  group(ids: number[], name: string) {
    const id = Math.max(0, ...this.groups.map(g => g.id)) + 1;
    const after = [...this.groups, { id, name }];
    this.commit({
      groups: { before: this.groups, after },
      changed: ids
        .map(i => this.bricks.get(i)!)
        .filter(Boolean)
        .map(b => ({ before: { ...b }, after: { ...b, g: id } })),
      label: 'Group',
    });
    return id;
  }
  renameGroup(id: number, name: string) {
    const n = name.trim().slice(0, 80);
    if (!n || !this.groups.some(g => g.id === id && g.name !== n)) return;
    this.commit({
      label: 'Rename group',
      groups: { before: this.groups, after: this.groups.map(g => (g.id === id ? { ...g, name: n } : g)) },
    });
  }
  ungroup(ids: number[]) {
    const gs = new Set(ids.map(i => this.bricks.get(i)?.g).filter(g => g !== undefined));
    const mem = [...this.bricks.values()].filter(b => b.g !== undefined && gs.has(b.g));
    this.commit({
      groups: { before: this.groups, after: this.groups.filter(g => !gs.has(g.id)) },
      changed: mem.map(b => ({ before: { ...b }, after: { ...b, g: undefined } })),
      label: 'Ungroup',
    });
  }
  setControls(after: ControlBinding[]) {
    this.commit({ controls: { before: this.controls, after }, label: 'Edit controls' });
  }
}

export function placed(bricks: Iterable<Brick>, lib: PartsLibrary): Placed[] {
  const out: Placed[] = [];
  for (const b of bricks) {
    const def = lib.get(b.part);
    if (def) out.push({ id: b.id, def, m: b.m });
  }
  return out;
}
export function modelBounds(ps: Placed[]): number[] {
  const r = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const p of ps) {
    const b = aabb(p.m, p.def.bb);
    for (let a = 0; a < 3; a++) {
      r[a] = Math.min(r[a], b[a]);
      r[a + 3] = Math.max(r[a + 3], b[a + 3]);
    }
  }
  return ps.length ? r : [0, 0, 0, 0, 0, 0];
}
