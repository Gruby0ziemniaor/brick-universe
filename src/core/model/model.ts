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
/** the speeds of a gear lever that moves several driving rings, slowest first: for each the place (-1, 0 or 1) of every ring */
export type Gears = [ring: number, at: number][][];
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
  /** a gear lever for several driving rings; the rings are named by the numbers of their bricks */ gears?: Gears;
  /** the program chooses the speeds by itself, from how fast the motor turns */ auto?: boolean;
}
/** a control of parts that are not in a model yet: they are named by their place in the list */
export type LooseControl = Omit<ControlBinding, 'brick'> & { index: number };
/** the same lever for rings with other numbers, or none when a ring is not among them */
function regear<T extends { gears?: Gears }>(c: T, to: (n: number) => number | undefined): T {
  if (!c.gears) return c;
  const { gears, ...rest } = c;
  const g = gears.map(s => s.map(([r, at]) => [to(r), at]));
  return g.some(s => s.some(([r]) => r === undefined)) ? (rest as T) : { ...c, gears: g as Gears };
}
/** the gear lever of a file, if every speed in it is one */
export function gearsOf(v: unknown, known: (n: number) => boolean): { gears?: Gears } {
  const ok =
    Array.isArray(v) &&
    v.length > 1 &&
    v.length <= 24 &&
    v.every(
      s =>
        Array.isArray(s) &&
        s.length > 0 &&
        s.length <= 12 &&
        s.every(q => Array.isArray(q) && q.length === 2 && Number.isInteger(q[0]) && known(q[0]) && [-1, 0, 1].includes(q[1])),
    );
  return ok ? { gears: v as Gears } : {};
}
export const bindControl = ({ index, ...c }: LooseControl, id: (index: number) => number): ControlBinding => ({
  ...regear(c, id),
  brick: id(index),
});
export const looseControl = ({ brick, ...c }: ControlBinding, index: (id: number) => number | undefined): LooseControl => ({
  ...regear(c, index),
  index: index(brick)!,
});
export const moveControl = (c: LooseControl, index: (old: number) => number | undefined): LooseControl => ({
  ...regear(c, index),
  index: index(c.index)!,
});
export interface ModelData {
  bricks: Brick[];
  groups: Group[];
  controls: ControlBinding[];
  nextId: number;
  /** only LEGO Technic parts may be in this model */ technic?: boolean;
}

export type Change = {
  added?: Brick[];
  removed?: Brick[];
  changed?: { before: Brick; after: Brick }[];
  groups?: { before: Group[]; after: Group[] };
  controls?: { before: ControlBinding[]; after: ControlBinding[] };
  technic?: { before: boolean; after: boolean };
  label: string;
};

/** One count for all models: whoever remembers a version never takes another model for the one it has seen. */
let edits = 0;
/** The editable document: bricks, groups and motor controls, with undo and redo. */
export class Model {
  bricks = new Map<number, Brick>();
  groups: Group[] = [];
  controls: ControlBinding[] = [];
  nextId = 1;
  version = 0;
  /** "LEGO Technic only": every change is screened, whoever makes it; see `screen` */
  technic = false;
  /** tells whether a part belongs to LEGO Technic; set by the program, which has the parts database */
  isTechnic?: (part: string) => boolean;
  onRefused?: (parts: string[]) => void;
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
    this.technic = !!d.technic;
    this.undoStack = [];
    this.redoStack = [];
    this.version = ++edits;
  }
  toJSON(): ModelData {
    return {
      bricks: [...this.bricks.values()],
      groups: this.groups,
      controls: this.controls,
      nextId: this.nextId,
      ...(this.technic ? { technic: true } : {}),
    };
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
    if (c.technic) this.technic = dir > 0 ? c.technic.after : c.technic.before;
    this.version = ++edits;
    for (const l of this.listeners) l(c, dir);
  }
  /** In a model made only of Technic, takes out of a change every part that is not Technic. */
  private screen(c: Change): Change {
    const ok = this.isTechnic;
    if (!ok || !(c.technic ? c.technic.after : this.technic)) return c;
    const bad = [
      ...(c.added ?? []).filter(b => !ok(b.part)),
      ...(c.changed ?? []).filter(x => x.after.part !== x.before.part && !ok(x.after.part)).map(x => x.after),
    ];
    if (!bad.length) return c;
    const ids = new Set(bad.map(b => b.id));
    this.onRefused?.(bad.map(b => b.part));
    return {
      ...c,
      added: c.added?.filter(b => !ids.has(b.id)),
      changed: c.changed?.filter(x => !ids.has(x.after.id)),
      ...(c.controls && c.added ? { controls: { ...c.controls, after: c.controls.after.filter(k => !ids.has(k.brick)) } } : {}),
    };
  }
  commit(change: Change) {
    const c = this.screen(change);
    if (!c.added?.length && !c.removed?.length && !c.changed?.length && !c.groups && !c.controls && !c.technic) return;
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
    return added.map(b => b.id).filter(id => this.bricks.has(id));
  }
  /** Switches "LEGO Technic only" on or off, as a step to undo. Switching on takes out the parts that do not belong. */
  setTechnic(on: boolean) {
    if (on === this.technic) return 0;
    const removed = on && this.isTechnic ? [...this.bricks.values()].filter(b => !this.isTechnic!(b.part)) : [];
    const gone = new Set(removed.map(b => b.id));
    this.commit({
      removed,
      technic: { before: this.technic, after: on },
      ...(this.controls.some(c => gone.has(c.brick))
        ? { controls: { before: this.controls, after: this.controls.filter(c => !gone.has(c.brick)) } }
        : {}),
      label: on ? 'LEGO Technic only' : 'All parts allowed',
    });
    return removed.length;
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
  replaceAll(items: Omit<Brick, 'id'>[], groups: Group[], controls: LooseControl[], label: string, technic = this.technic) {
    const added = items.map(b => ({ ...b, m: clean(b.m), id: this.nextId++ }));
    const cs = controls.map(c => bindControl(c, i => added[i].id));
    this.commit({
      removed: [...this.bricks.values()],
      added,
      groups: { before: this.groups, after: groups },
      controls: { before: this.controls, after: cs },
      ...(technic === this.technic ? {} : { technic: { before: this.technic, after: technic } }),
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
