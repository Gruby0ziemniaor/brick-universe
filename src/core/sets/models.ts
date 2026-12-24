/**
 * Digital models of official Technic sets that come with the program. Builders of the LDraw community made them after the building
 * instructions and gave them to the LDraw Official Model Repository under a licence that allows passing them on with their names.
 * They are not files of the LEGO Group. How complete each one is was counted against the parts list of its set by
 * scripts/build-models.ts, and the counts are kept beside it.
 */
import { gunzipSync } from 'fflate';
import type { Group } from '../model/model.ts';
import type { Mat } from '../math.ts';

export interface SetModel {
  num: string;
  /** the names of its builders, as the file gives them */ by: string[];
  licence: string;
  /** what this model shows, when the set can be built in more than one way or has several models in one box */ title: string;
  parts: number;
  /** of the pieces of the set: how many are in the model, how many the set has, and how many of these the parts database lacks */
  used: number;
  /** of those in the model: how many are another mould of the part, or have no print */ other: number;
  total: number;
  missing: number;
  /** pieces in the model that the set does not have */ extra: number;
  /** pieces of the file that are not in the parts database and were left out, with their names */ left: number;
  leftNames: string[];
  /** short pieces with which the file draws hoses, cables and chains; the program does not lay these, so they were left out */ soft: number;
  file: string;
}
export interface OpenedModel {
  bricks: { part: string; color: number; m: Mat; g?: number }[];
  groups: Group[];
}
interface Packed {
  parts: string[];
  /** different rotations, nine numbers each */ turns: number[];
  /** part, colour, rotation, group, x, y, z */ bricks: number[];
  groups: string[];
}

const plain = (b: Uint8Array) => new TextDecoder().decode(b[0] === 0x1f && b[1] === 0x8b ? gunzipSync(b) : b);
const r3 = (v: number) => Math.round(v * 1000) / 1000 + 0;

/** the positions to a thousandth of a unit, that is 0.4 micrometres */
export function packModel(o: OpenedModel): string {
  const parts = new Map<string, number>(),
    turns = new Map<string, number>();
  const at = (m: Map<string, number>, k: string) => m.get(k) ?? (m.set(k, m.size), m.size - 1);
  const ids = o.groups.map(g => g.id);
  const bricks = o.bricks.flatMap(b => [
    at(parts, b.part),
    b.color,
    at(
      turns,
      b.m
        .slice(3)
        .map(v => Math.round(v * 1e6) / 1e6 + 0)
        .join(' '),
    ),
    b.g === undefined ? 0 : ids.indexOf(b.g) + 1,
    ...b.m.slice(0, 3).map(r3),
  ]);
  const p: Packed = {
    parts: [...parts.keys()],
    turns: [...turns.keys()].flatMap(k => k.split(' ').map(Number)),
    bricks,
    groups: o.groups.map(g => g.name),
  };
  return JSON.stringify(p);
}
export function unpackModel(data: Uint8Array): OpenedModel {
  const p = JSON.parse(plain(data)) as Packed;
  const bricks: OpenedModel['bricks'] = [];
  for (let i = 0; i < p.bricks.length; i += 7) {
    const [part, color, turn, g, x, y, z] = p.bricks.slice(i, i + 7);
    bricks.push({ part: p.parts[part], color, m: [x, y, z, ...p.turns.slice(turn * 9, turn * 9 + 9)], ...(g ? { g } : {}) });
  }
  return { bricks, groups: p.groups.map((name, i) => ({ id: i + 1, name })) };
}

/** the list of these models, read once when it is needed */
export class ModelList {
  source = '';
  date = '';
  private list = new Map<string, SetModel[]>();
  private opened?: Promise<void>;
  private read: (file: string) => Promise<Uint8Array>;
  constructor(read: (file: string) => Promise<Uint8Array>) {
    this.read = read;
  }
  open(): Promise<void> {
    return (this.opened ??= this.read('models.bin')
      .then(b => {
        const o = JSON.parse(plain(b)) as { source: string; date: string; models: SetModel[] };
        this.source = o.source;
        this.date = o.date;
        for (const m of o.models) this.list.set(m.num, [...(this.list.get(m.num) ?? []), m]);
      })
      .catch(e => {
        this.opened = undefined;
        throw e;
      }));
  }
  get count() {
    return this.list.size;
  }
  has(num: string) {
    return this.list.has(num);
  }
  of(num: string): SetModel[] {
    return this.list.get(num) ?? [];
  }
  all(): SetModel[] {
    return [...this.list.values()].flat();
  }
  async load(m: SetModel): Promise<OpenedModel> {
    return unpackModel(await this.read(m.file));
  }
}
