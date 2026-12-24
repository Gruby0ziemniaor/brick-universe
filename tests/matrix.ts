/**
 * Draws designs of the grammar and checks every one the hard way. The whole matrix is split over three test files, which run at
 * the same time; together they cover every combination of base, tool, body, drive, steering, axles and gearbox, and every size.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { lib } from './lib.ts';
import type { PartsLibrary } from '../src/core/parts/library.ts';
import { notTechnic } from '../src/core/parts/technic.ts';
import { draw, everyDesign, LIMITS, settle, signature, type Design } from '../src/core/ai/design.ts';
import { finishTechnic } from '../src/core/ai/machinery.ts';
import { findConnections } from '../src/core/connect/connect.ts';
import { findClashes, pairCounts } from '../src/core/analysis/collide.ts';
import { assemble } from '../src/core/sim/assemble.ts';
import { buildTrains } from '../src/core/sim/drivetrain.ts';

const range = ([a, b]: readonly [number, number]) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
/** sizes and gear pairs the plain list of combinations does not vary */
export const sizes = (): Design[] =>
  [
    ...range(LIMITS.bays).map(bays => ({ base: 'bridge', bays })),
    ...range(LIMITS.storeys).flatMap(storeys => (['lookout', 'crane', 'gripper'] as const).map(rig => ({ base: 'tower', rig, storeys }))),
    ...range(LIMITS.stations).flatMap(stations => [
      { base: 'line', stations },
      { base: 'line', rig: 'gripper', stations },
    ]),
    ...(['slow', 'middle', 'fast'] as const).flatMap(pair =>
      (['super', 'suv', 'truck'] as const).map(body => ({ base: 'wheels', body, drive: 'all', pair, spring: 'hard' })),
    ),
  ].map(d => settle(d as Design).design);

/** What is wrong with a design, in words; nothing when it is sound. */
export async function faults(L: PartsLibrary, d: Design): Promise<string[]> {
  const k = await finishTechnic(draw(d, { main: 14, frame: 0, accent: 71 }), L);
  const ps = k.items.map((b, id) => ({ id, def: L.must(b.part), m: b.m }));
  const cs = findConnections(ps),
    m = assemble(ps, cs);
  const out: string[] = [];
  const bricks = [
    ...notTechnic(
      k.items.map(b => b.part),
      L,
    ).keys(),
  ];
  if (bricks.length) out.push(`not Technic: ${bricks.join(', ')}`);
  const clashes = findClashes(ps, pairCounts(cs));
  if (clashes.length) out.push(`${clashes.length} overlaps, first ${ps[clashes[0].a].def.id} in ${ps[clashes[0].b].def.id}`);
  if (m.components.length !== 1) out.push(`${m.components.length} separate pieces`);
  if (buildTrains(m).some(t => t.locked)) out.push('seized gears');
  // the frame of each unit has to be one stiff piece; a wheel on its pin may turn
  const frames = new Map<string, Map<number, number>>();
  for (const [part, island] of m.islandOf) {
    const tag = k.tags[part];
    if (!tag || tag.startsWith('~') || /shaft|belt|actuator|pump rod/.test(tag)) continue;
    const e = frames.get(tag) ?? frames.set(tag, new Map()).get(tag)!;
    e.set(island, (e.get(island) ?? 0) + 1);
  }
  // (the arms of a production line have the same units, one for each station)
  for (const [tag, e] of frames)
    if ([...e.values()].filter(n => n > 2).length > (d.stations ?? 1)) out.push(`${tag} is not one stiff piece`);
  return out;
}

/** one third of all designs */
export function matrix(part: number, of = 3) {
  describe(`every combination of systems, part ${part + 1} of ${of}`, () => {
    let L: PartsLibrary;
    beforeAll(async () => {
      L = await lib();
    });
    const all = [...new Map([...everyDesign(), ...sizes()].map(d => [signature(d), d])).values()];
    it.each(all.filter((_, i) => i % of === part).map(d => [signature(d), d] as const))(
      '%s is sound',
      async (_, d) => expect(await faults(L, d)).toEqual([]),
      30000,
    );
    if (!part)
      it('covers more than two hundred designs, each of them different', () => {
        expect(all.length).toBeGreaterThan(200);
        expect(new Set(all.map(signature)).size).toBe(all.length);
      });
  });
}
