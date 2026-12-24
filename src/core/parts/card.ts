/** What the program knows about one part, gathered for its card. Every value says where it comes from; what is not known is left out. */
import { COMMON, joins, pointKind, type PointKind } from '../connect/suggest.ts';
import type { PartDef, PartsLibrary } from './library.ts';
import { isTechnic, TECHNIC_KINDS, technicKind } from './technic.ts';

export const POINTS: Partial<Record<PointKind, string>> = {
  stud: 'Studs',
  tube: 'Sockets underneath',
  pin: 'Pins',
  pinHole: 'Pin holes',
  axle: 'Shafts',
  axleHole: 'Axle holes',
  motor: 'Motor output',
  ball: 'Balls',
  socket: 'Ball sockets',
  bar: 'Bars',
  clip: 'Clips',
  hinge: 'Hinge fingers',
};
export function points(def: PartDef): [PointKind, number][] {
  const m = new Map<PointKind, number>();
  for (const c of def.con) {
    const k = pointKind(c, def);
    if (POINTS[k]) m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m];
}
const GEARS = {
  spur: 'Straight teeth',
  bevel: 'Bevel teeth',
  double: 'Bevel teeth on both sides',
  crown: 'Crown teeth',
  worm: 'Worm',
  turntable: 'Ring of a turntable',
};
const round = (v: number, d = 1) => String(+v.toFixed(d));
/** what the part does in a machine: name and value, both English; the approximate ones say so */
export function mechanics(def: PartDef): [string, string][] {
  const r = def.role,
    out: [string, string][] = [];
  if (r.gear) {
    out.push(['Teeth', GEARS[r.gear.kind]]);
    if (r.gear.kind === 'worm') out.push(['One turn moves a gear by', '1 tooth']);
    else {
      out.push(['Number of teeth', String(r.gear.teeth)]);
      // nearly all gears have the same size of teeth: one with 16 teeth has a radius of one beam hole
      if (r.gear.kind !== 'turntable')
        out.push(['Distance from shaft to teeth', `${round((r.gear.teeth * (r.gear.module ?? 1)) / 16, 3)} modules`]);
    }
  }
  if (r.clutch) out.push(['On a shaft', 'Turns freely until a driving ring takes hold']);
  if (r.ring) out.push(['In a gearbox', 'Driving ring: locks the gear beside it to the shaft']);
  if (r.differential) out.push(['Between two wheels', 'Lets them turn at different speeds']);
  if (r.cardan) out.push(['Between two shafts', 'Hands on rotation at an angle']);
  if (r.axle) out.push(['Length of the shaft', `${round(r.axle)} modules`]);
  if (r.pin) out.push(['In a hole', r.pin === 'friction' ? 'Holds with friction' : 'Turns freely']);
  if (r.bush) out.push(['On a shaft', 'Holds it in place']);
  if (r.motor) out.push(['Motor, about', `${r.motor.stall} N·cm, ${r.motor.rpm} rpm`]);
  if (r.battery) out.push(['In a machine', 'Gives power to motors']);
  if (r.spring) {
    out.push(['Spring, about', `${round(r.spring.k)} N/cm`]);
    out.push(['Travel', `${round(r.spring.travel * 0.04)} cm`]);
  }
  if (r.ram) {
    out.push(['Gets longer by', `${round(r.ram.stroke * 0.04)} cm`]);
    out.push(['Pushes with up to', `about ${Math.round(r.ram.force)} N`]);
    out.push(['Driven by', r.ram.air ? 'Air' : 'A shaft']);
  }
  if (r.pump) out.push(['Air', 'Pump for pneumatic cylinders']);
  if (r.tread) out.push(['From link to link', `${round(r.tread.pitch * 0.04, 2)} cm`]);
  if (r.sprocket) out.push(['Links once around', String(r.sprocket)]);
  if (r.wheel) out.push(['Wheel', { tyre: 'Tyre', rim: 'Rim', complete: 'Wheel with tyre' }[r.wheel]]);
  if (r.wheel) out.push(['Diameter', `${round(Math.max(def.bd[4] - def.bd[1], def.bd[5] - def.bd[2]) * 0.04, 2)} cm`]);
  return out;
}
export const kindOf = (lib: Pick<PartsLibrary, 'byId'>, id: string): string => {
  const r = lib.byId.get(id);
  const k = r && technicKind(r);
  return k ? TECHNIC_KINDS[k] : (r?.cat ?? '');
};
export interface Mate {
  part: string;
  why: string;
  at: PointKind;
}
/** Common parts with a point that joins one of this part, by the same rules that hold a model together. Their files have to be there already. */
export function mates(def: PartDef, lib: Pick<PartsLibrary, 'get' | 'byId' | 'resolve'>, limit = 14): Mate[] {
  const only = isTechnic(lib.byId.get(def.id));
  const out: Mate[] = [];
  for (const [part, , why] of COMMON) {
    const id = lib.resolve(part);
    const o = id && id !== def.id && (!only || isTechnic(lib.byId.get(id))) ? lib.get(id) : undefined;
    if (!o) continue;
    const c = def.con.find(a => POINTS[pointKind(a, def)] && o.con.some(b => joins(a, def, b, o)));
    if (c) out.push({ part: o.id, why, at: pointKind(c, def) });
  }
  // something for every kind of point before a second thing for the same one
  const seen = new Map<PointKind, number>();
  return out
    .map(m => {
      const n = seen.get(m.at) ?? 0;
      seen.set(m.at, n + 1);
      return { m, n };
    })
    .sort((a, b) => a.n - b.n)
    .slice(0, limit)
    .map(x => x.m);
}
