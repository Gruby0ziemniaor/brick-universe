/** Ready constructions, suggestions, replacements and the list of sets, checked without looking at how the program does it. */
import { readFile } from 'node:fs/promises';
import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import type { PartsLibrary } from '../../../src/core/parts/library.ts';
import { findConnections, type Placed } from '../../../src/core/connect/connect.ts';
import { suggest, taken } from '../../../src/core/connect/suggest.ts';
import { family, swaps } from '../../../src/core/connect/swap.ts';
import { SceneIndex } from '../../../src/core/connect/snap.ts';
import { makeTemplate, TEMPLATES } from '../../../src/core/library/constructions.ts';
import { SetList } from '../../../src/core/sets/sets.ts';
import { G, Simulation, SURFACES, type Construct } from '../../../src/core/sim/simulation.ts';
import { qrot } from '../../../src/core/sim/simulation.ts';
import { clashes, floor, library, MODELS, put, random, run, saved, standing } from './help.ts';

let L: PartsLibrary;
beforeAll(async () => {
  L = await library();
});
/** everything that can be built from ready pieces, by name */
const machines = async (): Promise<[string, Placed[]][]> => {
  const out: [string, Placed[]][] = [];
  for (const t of TEMPLATES) out.push([t.id, await put(L, (await makeTemplate(t.id, L))!.bricks)]);
  for (const n of [...MODELS, 'offroad']) out.push([n, await put(L, saved(n).items)]);
  return out;
};
const height = (c: Construct) => {
  const m = c.bodies.reduce((s, b) => s + b.mass, 0);
  return c.bodies.reduce((s, b) => s + b.rb.translation().y * b.mass, 0) / m;
};

describe('ready constructions', () => {
  it('[PHY-12] every construction and example model falls when it is let go', async () => {
    const bad: string[] = [];
    for (const [n, ps] of await machines()) {
      const s = new Simulation();
      const c = s.addConstruct(ps, findConnections(ps), [0, 500, 0], { assumePower: true });
      const y = height(c);
      run(s, 0.2);
      const fell = y - height(c),
        due = (G * 0.2 ** 2) / 2;
      s.free();
      if (!(Math.abs(fell / due - 1) < 0.05)) bad.push(`${n}: fell ${fell.toFixed(1)} cm instead of ${due.toFixed(1)}`);
    }
    expect(bad).toEqual([]);
  }, 120_000);

  it('[MEC-09] every chassis drives forwards at the speed its gears give, and backwards as fast', async () => {
    const got: Record<string, number> = {};
    for (const t of TEMPLATES.filter(t => t.kind === 'chassis' && t.id !== 'skid')) {
      const m = (await makeTemplate(t.id, L))!;
      const ps = await put(L, m.bricks);
      const s = new Simulation();
      floor(s);
      const c = s.addConstruct(ps, findConnections(ps), [0, standing(ps) + 0.05, 0], { assumePower: true });
      const x = () => s.main(c).rb.translation().z;
      const go = (v: number) => {
        for (const q of m.controls) s.setInput(c, q.index, /^drive\b/.test(q.pos ?? '') ? v * (q.invert ? -1 : 1) : 0, q.mode, q.speed);
      };
      run(s, 1);
      const rate = (v: number) => {
        go(v);
        run(s, 1.5);
        const a = x();
        run(s, 0.5);
        const r = (x() - a) / 0.5;
        go(0);
        run(s, 1);
        return r;
      };
      const f = rate(1),
        b = rate(-1);
      expect(f, t.id + ' forwards').toBeGreaterThan(20);
      expect(-b / f, t.id + ' backwards against forwards').toBeCloseTo(1, 1);
      expect(c.broken.length, t.id).toBe(0);
      got[t.id] = f;
      s.free();
    }
    // the same motor, the same gears, the same wheels: whichever wheels are driven, the speed is one
    const l = ['trail-4x4', 'trail-rear', 'trail-front', 'trail-solid'].map(k => got[k]);
    expect(Math.max(...l) / Math.min(...l), JSON.stringify(got)).toBeLessThan(1.1);
  }, 240_000);

  it('[SUS-06] a truck chassis stands on all four tyres when one of them is in a hole', async () => {
    const m = (await makeTemplate('trail-solid', L))!;
    const ps = await put(L, m.bricks);
    const tyres = ps.filter(p => p.def.role.wheel === 'tyre');
    expect(tyres.length).toBe(4);
    for (const deep of [0.8, 1.6])
      for (const t of tyres) {
        const s = new Simulation(),
          at = t.m;
        // a floor in blocks, each under one tyre; one of them is lower
        for (const q of tyres) {
          const low = q === t ? deep : 0;
          s.addStatic(RAPIER.ColliderDesc.cuboid(7.5, 5, 9), SURFACES.asphalt, [
            Math.sign(q.m[0]) * 7.6 + 0,
            -5 - low,
            -Math.sign(q.m[2]) * 9.1,
          ]);
        }
        const c = s.addConstruct(ps, findConnections(ps), [0, standing(ps) + 0.05, 0], { assumePower: true });
        run(s, 2);
        for (const q of tyres) {
          const w = s.pose(c, q)!,
            b = q.def.bb;
          const r = (Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 2) * 0.04;
          const gap = w.p[1] - r + (q === t ? deep : 0);
          expect(gap, `hole of ${deep} cm at ${at.slice(0, 3)}, tyre at ${q.m.slice(0, 3)}`).toBeLessThan(0.25);
        }
        s.free();
      }
  }, 240_000);
});

describe('parts between two moving bodies', () => {
  it('[SUS-07] shock absorbers and drive shafts are drawn where their two ends are, also in a hard landing', async () => {
    const m = saved('offroad');
    const ps = await put(L, m.items);
    const s = new Simulation();
    floor(s);
    const cs = findConnections(ps);
    const c = s.addConstruct(ps, cs, [0, standing(ps) + 12, 0], { breakable: true });
    expect(c.links.length, 'shock absorbers and shafts of a car with wishbones').toBeGreaterThan(7);
    const by = new Map(ps.map(p => [p.id, p]));
    const m4 = (m: number[], p: number[]) => [0, 1, 2].map(i => m[i] + m[3 + 3 * i] * p[0] + m[4 + 3 * i] * p[1] + m[5 + 3 * i] * p[2]);
    let worst = 0,
      where = '',
      shaft = 0,
      travel = 0,
      seen = 0;
    const measure = () => {
      for (const k of c.links) {
        const now = s.linkShape(k);
        const own = new Set(k.t.parts.map(q => q.id));
        for (const j of cs) {
          const mine = own.has(j.a) ? j.a : own.has(j.b) ? j.b : undefined;
          const other = mine === j.a ? j.b : j.a;
          const e = c.partBody.get(other);
          if (mine === undefined || own.has(other) || !e || (e.body !== k.a && e.body !== k.b)) continue;
          const at = (p: number[], b: Construct['bodies'][number]) => {
            const l = qrot(b.rb.rotation(), [p[0] * 0.04 - b.com[0], -p[1] * 0.04 - b.com[1], -p[2] * 0.04 - b.com[2]]);
            const t = b.rb.translation();
            return [t.x + l[0], t.y + l[1], t.z + l[2]];
          };
          const want = at(j.p, e.body);
          // the point of the joint, carried along by each drawn piece of this part
          const d = Math.min(
            ...now.map(q => {
              const old = k.t.parts.find(o => o.id === q.id)!.m;
              const r = [0, 1, 2].map(i => j.p[i] - old[i]);
              const det = (a: number[]) =>
                a[3] * (a[7] * a[11] - a[8] * a[10]) - a[4] * (a[6] * a[11] - a[8] * a[9]) + a[5] * (a[6] * a[10] - a[7] * a[9]);
              const swap = (i: number) => old.map((v, n) => (n >= 3 && (n - 3) % 3 === i ? r[Math.floor((n - 3) / 3)] : v));
              const loc = [0, 1, 2].map(i => det(swap(i)) / det(old));
              const got = at(m4(q.m, loc), k.a);
              return Math.hypot(got[0] - want[0], got[1] - want[1], got[2] - want[2]);
            }),
          );
          seen++;
          // an axle may slide a little in its hole, the ball or eye of a shock absorber may not
          if (k.t.spring === undefined) shaft = Math.max(shaft, d);
          else if (d > worst) [worst, where] = [d, `${by.get(mine)!.def.name} at ${by.get(other)!.def.name}`];
        }
      }
    };
    const len = () => c.links.map(k => s.linkShape(k).map(q => q.m[1]));
    const first = len();
    run(s, 1.5, t => {
      if (Math.round(t * 240) % 12) return;
      measure();
      len().forEach((l, i) => l.forEach((y, j) => (travel = Math.max(travel, Math.abs(y - (first[i]?.[j] ?? y))))));
    });
    expect(seen).toBeGreaterThan(300);
    expect(travel, 'LDU the drawn pieces moved against the body').toBeGreaterThan(4);
    expect(worst, `cm between a drawn end and its joint: ${where}`).toBeLessThan(0.1);
    expect(shaft, 'cm between the end of a drive shaft and its hole').toBeLessThan(0.25);
    // after a break nothing stays behind in the air without a place of its own
    s.launch(c, [0, -900, 300]);
    run(s, 1);
    expect(c.parts.filter(p => !s.pose(c, p)).map(p => p.def.name)).toEqual([]);
    s.free();
  }, 120_000);
});

describe('help while building', () => {
  it('[SNP-07] whatever is offered as fitting or as a replacement really fits', async () => {
    const r = random(5);
    let offered = 0,
      exchanged = 0;
    for (const n of ['tank', 'crane', 'robot'] as const) {
      const ps = await put(L, saved(n).items);
      const ix = new SceneIndex();
      for (const p of ps) ix.add(p);
      for (let i = 0; i < 6; i++) {
        const p = ps[Math.floor(r() * ps.length)];
        const cs = findConnections(ps);
        const mates = new Set(cs.filter(c => c.a === p.id || c.b === p.id).map(c => (c.a === p.id ? c.b : c.a)));
        const rest = ps.filter(q => q !== p);
        const old = clashes(ps, cs).length;
        for (const f of (await suggest(ix, L, p.id, taken(cs))).fits.slice(0, 4)) {
          const now = [...ps, { id: 1e6, def: L.must(f.part), m: f.m }];
          const c = findConnections(now);
          expect(
            c.some(q => (q.a === p.id && q.b === 1e6) || (q.b === p.id && q.a === 1e6)),
            `${n}: ${f.part} on ${p.def.id}`,
          ).toBe(true);
          expect(clashes(now, c).length, `${n}: ${f.part} on ${p.def.id} overlaps`).toBeLessThanOrEqual(old);
          offered++;
        }
        const similar = family(L, p.def.id, 12).map(f => f.id);
        for (const w of (await swaps(ix, L, p.id, similar)).slice(0, 3)) {
          const now = [...rest, { id: p.id, def: L.must(w.part), m: w.m }];
          const c = findConnections(now);
          const have = new Set(c.filter(q => q.a === p.id || q.b === p.id).map(q => (q.a === p.id ? q.b : q.a)));
          for (const k of mates) expect(have.has(k), `${n}: ${w.part} instead of ${p.def.id} lets go of a neighbour`).toBe(true);
          expect(clashes(now, c).length, `${n}: ${w.part} instead of ${p.def.id} overlaps`).toBeLessThanOrEqual(old);
          exchanged++;
        }
      }
    }
    expect(offered).toBeGreaterThan(5);
    expect(exchanged).toBeGreaterThan(5);
  }, 240_000);
});

describe('official sets', () => {
  it('[SFC-02] the number of pieces of a hundred sets chosen at random agrees with their parts lists', async () => {
    const list = new SetList(async f => new Uint8Array(await readFile(new URL('../../../public/sets/' + f, import.meta.url))));
    await list.open();
    const r = random(42);
    const rows = list.rows.filter(s => s.listed && s.parts > 50);
    const off: string[] = [];
    for (let i = 0; i < 100; i++) {
      const s = rows[Math.floor(r() * rows.length)];
      expect(list.search(s.num)[0]?.num, 'searched for ' + s.num).toBe(s.num);
      const lots = (await list.inventory(s.num)).filter(l => !l.spare);
      const n = lots.reduce((q, l) => q + l.qty, 0);
      if (Math.abs(n / s.parts - 1) > 0.02) off.push(`${s.num}: ${n} in the list, ${s.parts} stated`);
      // nothing is passed off as a part of this program that is not in its database
      for (const l of lots) if (l.part) expect(L.resolve(l.part), `${s.num}: ${l.part}`).toBeTruthy();
    }
    // the source itself has a few sets whose lists are not complete
    expect(off.length, off.join('; ')).toBeLessThanOrEqual(5);
  }, 60_000);
});
