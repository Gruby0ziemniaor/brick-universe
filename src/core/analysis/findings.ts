/** Turns a report into plain statements, worst first. Used by the check panel, the manager and the manual. */
import type { Report } from './report.ts';
export interface Finding {
  level: 'bad' | 'warn' | 'info' | 'ok';
  title: string;
  text: string;
  ids?: number[];
  fix?: string;
}
const n = (k: number, one: string, many = one + 's') => `${k.toLocaleString('en')} ${k === 1 ? one : many}`;
/** `file`: somebody drew the model in a file, so parts can stand a little beside their place */
export function findings(r: Report, file = false): Finding[] {
  const f: Finding[] = [];
  if (!r.parts) return f;
  if (r.clashes.length)
    f.push({
      level: file ? 'warn' : 'bad',
      title: `${n(r.clashes.length, 'overlap')} between parts`,
      text: file
        ? 'These parts occupy the same space. In a model that somebody drew by hand, parts often stand a little beside their place.'
        : 'These parts occupy the same space, so the model cannot be built like this.',
      ids: [...new Set(r.clashes.slice(0, 200).flatMap(c => [c.a, c.b]))],
      fix: 'Move or remove one part of each pair.',
    });
  else
    f.push({
      level: 'ok',
      title: 'No overlaps',
      text: r.uncertain
        ? `Checked every pair of parts. ${n(r.uncertain, 'part')} had an uncertified shape, where small overlaps can be missed.`
        : 'Checked every pair of parts.',
    });
  if (r.pieces.length > 1)
    f.push({
      level: r.loose.length > r.parts * 0.3 ? 'info' : 'warn',
      title: `${n(r.pieces.length, 'separate piece')}`,
      text: `${n(r.loose.length, 'part')} not connected to the main piece.`,
      ids: r.loose.slice(0, 400),
      fix: 'Connect the loose parts or delete them.',
    });
  else
    f.push({
      level: 'ok',
      title: 'Everything is connected',
      text: `${n(r.connections, 'connection')} hold ${n(r.parts, 'part')} together.`,
    });
  if (r.stability)
    f.push(
      r.stability.stable
        ? {
            level: r.stability.tip < 8 ? 'warn' : 'ok',
            title: r.stability.tip < 8 ? 'Stands, but tips easily' : 'Stands on its own',
            text:
              `It falls over when tilted by more than ${r.stability.tip.toFixed(0)}°.` +
              (r.stability.lean > 0.7
                ? ` It leans by ${r.stability.lean.toFixed(1)}°, because not everything it stands on ends at the same height.`
                : ''),
            fix: r.stability.tip < 8 ? 'Widen the base or lower heavy parts.' : undefined,
          }
        : {
            level: 'bad',
            title: 'Falls over',
            text: 'The centre of mass is outside the area it stands on.',
            fix: 'Widen the base or move weight above it.',
          },
    );
  if (r.strength) {
    const w = r.strength.worst;
    const ids = r.strength.weak.flatMap(x => [x.a, x.b]);
    f.push(
      w >= 1
        ? {
            level: 'bad',
            title: 'A joint is too weak',
            text: `Under its own weight the weakest joint carries ${Math.round(w * 100)}% of what it can hold.`,
            ids,
            fix: 'Add a plate or beam that overlaps the joint.',
          }
        : w > 0.6
          ? {
              level: 'warn',
              title: 'A joint is heavily loaded',
              text: `The weakest joint already uses ${Math.round(w * 100)}% of its strength at rest.`,
              ids,
              fix: 'Add a plate or beam that overlaps the joint.',
            }
          : {
              level: 'ok',
              title: 'Carries its own weight',
              text: `The most loaded joint uses ${Math.round(w * 100)}% of its strength at rest.`,
            },
    );
  }
  if (r.motors.length) {
    if (!r.powered)
      f.push({
        level: 'bad',
        title: 'Motors have no power',
        text: 'A motor needs a battery box or a hub in the model.',
        ids: r.motors.map(m => m.brick),
        fix: 'Add a battery box.',
      });
    const locked = r.motors.filter(m => m.locked);
    if (locked.length)
      f.push({
        level: 'bad',
        title: `${n(locked.length, 'gear train')} locked`,
        text: 'The gears drive each other in opposite directions, so nothing can turn.',
        ids: locked.map(m => m.brick),
        fix: 'Remove one gear from the loop.',
      });
    const idle = r.motors.filter(m => !m.locked && !m.outputs.length);
    if (idle.length)
      f.push({
        level: 'warn',
        title: `${n(idle.length, 'motor')} not driving anything`,
        text: 'Nothing is attached that could turn.',
        ids: idle.map(m => m.brick),
        fix: 'Put an axle into the motor.',
      });
    if (r.powered && !locked.length && !idle.length)
      f.push({ level: 'ok', title: `${n(r.motors.length, 'motor')} free to turn`, text: 'Each motor drives at least one shaft.' });
  }
  if (r.openMeshes.length)
    f.push({
      level: 'info',
      title: `${n(r.openMeshes.length, 'gear pair')} nearly touching`,
      text: 'These gears are close but not at the right distance to mesh.',
      ids: r.openMeshes.flat(),
    });
  const o = { bad: 0, warn: 1, info: 2, ok: 3 };
  return f.sort((a, b) => o[a.level] - o[b.level]);
}
