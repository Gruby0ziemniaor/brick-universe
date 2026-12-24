/** The shock absorbers of the machine that is being driven, corner by corner, as they are at this moment. */
import { useMemo } from 'react';
import type { Placed } from '../../core/connect/connect.ts';
import { cornerOf } from '../../core/analysis/insight.ts';
import { modelBounds } from '../../core/model/model.ts';
import type { SpringState } from '../../core/sim/simulation.ts';

export interface Gauge {
  key: string;
  name: string;
  row: number;
  col: number;
  use: number;
  mm: number;
  stroke: number;
  force: number;
}
const NAMES: Record<string, string> = {
  'front-left': 'Front left',
  'front-right': 'Front right',
  'front-middle': 'Front',
  'rear-left': 'Rear left',
  'rear-right': 'Rear right',
  'rear-middle': 'Rear',
};
/** one gauge for every corner; several shock absorbers at one wheel share their load */
export function gauges(l: SpringState[], parts: Placed[], front: 1 | -1): Gauge[] {
  if (!l.length) return [];
  // the corners are those of the machine on the springs; a file can hold a second one beside it
  const m0 = modelBounds(parts);
  const mid = (i: 0 | 2) => (Math.min(...l.map(s => s.at[i])) + Math.max(...l.map(s => s.at[i]))) / 2;
  const wide = (i: 0 | 2) => Math.max(...l.map(s => s.at[i])) - Math.min(...l.map(s => s.at[i]));
  const b = [...m0];
  for (const i of [0, 2] as const)
    // one shock absorber alone, or all on one line: there the middle of the model decides
    if (wide(i) > 60) [b[i], b[i + 3]] = [mid(i) - (m0[i + 3] - m0[i]) / 2, mid(i) + (m0[i + 3] - m0[i]) / 2];
  const m = new Map<string, Gauge & { n: number }>();
  for (const s of l) {
    const c = cornerOf(s.at, b, front),
      key = `${c.front ? 'front' : 'rear'}-${c.side}`;
    const g = m.get(key) ?? {
      key,
      name: NAMES[key],
      row: c.front ? 1 : 2,
      col: c.side === 'left' ? 1 : c.side === 'middle' ? 2 : 3,
      use: 0,
      mm: 0,
      stroke: 0,
      force: 0,
      n: 0,
    };
    g.use = Math.max(g.use, s.use);
    g.mm = Math.max(g.mm, s.mm);
    g.stroke = Math.max(g.stroke, s.stroke);
    g.force += s.force;
    g.n++;
    m.set(key, g);
  }
  return [...m.values()].sort((a, b) => a.row - b.row || a.col - b.col);
}
export function Springs({ l }: { l: Gauge[] }) {
  const kind = useMemo(() => l.map(g => (g.use > 0.95 ? 'bad' : g.use > 0.8 ? 'warn' : g.use < 0.02 ? 'free' : '')), [l]);
  return (
    <div className="springs" data-testid="springs">
      {l.map((g, i) => (
        <div
          key={g.key}
          className="corner"
          style={{ gridRow: g.row, gridColumn: g.col === 2 ? '1 / 3' : g.col === 1 ? 1 : 2 }}
          data-corner={g.key}
        >
          <i
            className={'gauge ' + kind[i]}
            role="meter"
            aria-label={g.name}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(Math.max(0, Math.min(1, g.use)) * 100)}
          >
            <i style={{ height: `${Math.max(0, Math.min(1, g.use)) * 100}%` }} />
          </i>
          <span className="small">
            <span className="muted">{g.name}</span>
            <b className="num">{Math.max(0, g.mm).toFixed(1)} mm</b>
            <span className="num muted">{g.force.toFixed(1)} N</span>
          </span>
        </div>
      ))}
    </div>
  );
}
