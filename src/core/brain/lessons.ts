/**
 * What the engineers of the AI learn from their own work: combinations of systems that held in the simulation become proven
 * patterns, those nobody tried out stay hypotheses, and what broke becomes a lesson that the next design starts from.
 */
import { BASE_NAMES, nameOf, settle, signature, type Design } from '../ai/design.ts';
import type { Study } from '../engineer/team.ts';
import type { Area, Note } from './brain.ts';

const areaOf = (d: Design): Area =>
  d.bench === 'engine'
    ? 'engine'
    : d.bench === 'gearbox' || d.bench === 'sixspeed'
      ? 'gearbox'
      : d.base === 'tracks'
        ? 'tracks'
        : 'chassis';
/** notes from one piece of work; the same combination always gets the same number, so a later trial replaces the earlier one */
export function lessonsOf(d: Design, s: Study): Note[] {
  const sig = signature(d);
  const out: Note[] = [];
  const good = s.trials.filter(t => t.verdict === 'passed').length;
  const tried = s.trials.length > 1;
  const proven = tried && good === s.trials.length;
  out.push({
    id: `own-team-${sig.replace(/\W+/g, '-')}`,
    area: areaOf(d),
    kind: proven ? 'pattern' : 'principle',
    title: `${proven ? 'Proven' : tried ? 'With weak points' : 'Idea'}: ${nameOf(d)}`,
    text: [
      BASE_NAMES[d.base] + '.',
      ...systems(d).map(x => x + '.'),
      ...(tried ? s.trials.map(t => t.text) : ['It was only calculated. Nobody has tried it out in the simulation yet.']),
      ...(s.untested && tried ? [s.untested] : []),
    ].join('\n'),
    own: true,
    team: true,
    proof: proven ? 'verified' : 'hypothesis',
    design: sig,
  });
  for (const r of s.rounds)
    if (r.kept && r.from && r.change)
      out.push({
        id: `own-team-lesson-${signature(r.from).replace(/\W+/g, '-')}`,
        area: areaOf(d),
        kind: 'mistake',
        title: `Lesson: ${nameOf(r.from)}`,
        text: [...systems(r.from).map(x => x + '.'), `What helped: ${r.text}.`].join('\n'),
        own: true,
        team: true,
        proof: 'verified',
        design: signature(r.from),
        cure: r.change as Record<string, unknown>,
      });
  return out;
}
/** the systems of a design in words */
export function systems(d: Design): string[] {
  const l: string[] = [];
  if (d.base === 'wheels') {
    l.push(d.drive === 'all' ? 'All wheels driven' : d.drive === 'front' ? 'Front wheels driven' : 'Rear wheels driven');
    l.push(d.rear === 'pendulum' ? 'Double wishbones in front, swinging solid axle behind' : 'Double wishbones on every wheel');
    l.push(d.spring === 'hard' ? 'Hard springs' : 'Soft springs');
    if (d.crab) l.push('All four wheels steer');
    if (d.tandem) l.push('Three axles');
    l.push(
      d.speeds
        ? `Gearbox with ${d.speeds} speeds`
        : d.pair === 'fast'
          ? 'Fast fixed gear'
          : d.pair === 'middle'
            ? 'Middle fixed gear'
            : 'Slow fixed gear',
    );
  }
  if (d.storeys) l.push(`Tower of ${d.storeys} storeys`);
  if (d.bays) l.push(`Bridge of ${d.bays} bays`);
  if (d.stations) l.push(`Stations: ${d.stations}`);
  return l;
}
/** what an earlier trial says about a design: the change that helped then, without what the request laid down */
export function recall(notes: Note[], d: Design, fixed: Set<string>): { change: Partial<Design>; title: string } | null {
  const sig = signature(d);
  const x = notes.find(n => n.team && n.cure && n.design === sig);
  if (!x?.cure) return null;
  const change = Object.fromEntries(Object.entries(x.cure).filter(([k]) => !fixed.has(k))) as Partial<Design>;
  if (!Object.keys(change).length) return null;
  const next = settle({ ...d, ...change }).design;
  return signature(next) === sig ? null : { change, title: x.title };
}
/** combinations that are known already, for a wish for something new */
export const knownOf = (notes: Note[]): string[] => notes.flatMap(n => (n.team && n.design ? [n.design] : []));
