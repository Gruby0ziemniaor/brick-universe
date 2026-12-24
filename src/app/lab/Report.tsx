/** The report of a laboratory test: what was set, what was measured, charts, comparison with another test. */
import { useState } from 'react';
import { CircleCheck, CircleX, Crosshair, Download, TriangleAlert } from 'lucide-react';
import { lib } from '../studio.ts';
import { allParams, testDef, type LabReport, type Series } from '../../core/lab/lab.ts';
import type { Brick } from '../../core/model/model.ts';
import { Btn, IB } from '../ui/kit.tsx';
import { Curve } from '../ui/Curve.tsx';
import { count } from '../../core/text.ts';

export const partName = (id: number, s: Pick<Brick, 'id' | 'part'>[]) => {
  const b = s.find(x => x.id === id);
  return b ? (lib.get(b.part)?.name ?? b.part) : 'part';
};
const X: Record<string, string> = { s: 'Time (s)', kg: 'Load (kg)', '°': 'Angle (°)', loads: 'Loads' };
/** a joint holds a short blow above its strength when the blow has too little energy to pull it apart */
const jointLoad = (r: LabReport) =>
  r.peakUse < 1
    ? `${(r.peakUse * 100).toFixed(0)}% of its strength`
    : r.broken
      ? 'more than it can hold'
      : `${(Math.min(9.99, r.peakUse) * 100).toFixed(0)}%, too short to open it`;
const newtons = (f: number) => f.toLocaleString('en', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export function reportText(r: LabReport, name: string, s: Pick<Brick, 'id' | 'part'>[] = []): string {
  const t = testDef(r.test);
  const l = [
    `${name}: ${t.name.toLowerCase()} test`,
    r.headline,
    '',
    ...(r.setup ?? []).slice(0, 2).map(x => x.join(': ')),
    ...allParams(r.test).map(
      p =>
        `${p.name}: ${p.options ? (p.options.find(o => o[0] === r.params[p.id])?.[1] ?? p.options.find(o => o[0] === p.def)?.[1]) : `${r.params[p.id] ?? p.def} ${p.unit}`}`,
    ),
    '',
    ...r.rows.map(x => x.join(': ')),
    `Connections opened: ${r.broken}`,
    `Parts that came off: ${r.off} of ${r.parts}`,
    `Highest force: ${newtons(r.peakForce)} N`,
    `Highest joint load: ${jointLoad(r)}`,
  ];
  if (r.weak.length && s.length)
    l.push(
      '',
      'Weakest points:',
      ...r.weak.map(
        w =>
          `- ${partName(w.a, s)} (${w.a}) and ${partName(w.b, s)} (${w.b}): ${w.broke ? `${count(w.broke, 'connection')} opened` : `${(w.use * 100).toFixed(0)}% of its strength`}`,
      ),
    );
  l.push(
    '',
    `Simulated time: ${r.simTime.toFixed(1)} s, computed in ${(r.wallMs / 1000).toFixed(1)} s, ${r.stepMs.toFixed(2)} ms per step`,
    '',
    'Joint strengths are engineering estimates, so real models may behave differently.',
    '',
    ...[r.curve, ...(r.more ?? [])].flatMap(c => [
      `${X[c.x] ?? c.x}\t${c.name} (${c.unit})`,
      ...c.pts.map(p => `${p[0].toFixed(3)}\t${p[1].toFixed(3)}`),
      '',
    ]),
  );
  return l.join('\n');
}
export const VERDICT = {
  held: { icon: <CircleCheck size={19} color="var(--ok)" />, text: 'Passed' },
  damaged: { icon: <TriangleAlert size={19} color="var(--warn)" />, text: 'Damaged' },
  unsure: { icon: <TriangleAlert size={19} color="var(--warn)" />, text: 'Not certain' },
  failed: { icon: <CircleX size={19} color="var(--bad)" />, text: 'Failed' },
};

const same = (r: LabReport, name: string): Series | undefined => [r.curve, ...(r.more ?? [])].find(c => c.name === name);
export interface Earlier {
  time: number;
  report: LabReport;
}
/** the same quantities of two tests side by side */
function Compare({ a, b }: { a: LabReport; b: LabReport }) {
  const setup = (r: LabReport) => new Map(r.setup ?? []);
  const sa = setup(a),
    sb = setup(b);
  const changed = [...sa].filter(([k, v]) => sb.has(k) && sb.get(k) !== v);
  const rows = new Map(b.rows);
  const lines: [string, string, string][] = [
    ...changed.map(([k, v]) => [k, v, sb.get(k)!] as [string, string, string]),
    ...a.rows.filter(([k]) => rows.has(k)).map(([k, v]) => [k, v, rows.get(k)!] as [string, string, string]),
    ['Connections opened', a.broken.toLocaleString('en'), b.broken.toLocaleString('en')],
    ['Parts that came off', a.off.toLocaleString('en'), b.off.toLocaleString('en')],
    ['Highest force', `${newtons(a.peakForce)} N`, `${newtons(b.peakForce)} N`],
  ];
  return (
    <table className="cmp small">
      <thead>
        <tr>
          <th />
          <th>This test</th>
          <th>Earlier</th>
        </tr>
      </thead>
      <tbody>
        {lines.map(([k, x, y], i) => (
          <tr key={k + i}>
            <td>{k}</td>
            <td>{x}</td>
            <td>{y}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
export function Report({
  r,
  bricks,
  earlier,
  onSave,
  onLocate,
  at,
}: {
  r: LabReport;
  bricks: Pick<Brick, 'id' | 'part'>[];
  earlier: Earlier[];
  onSave: () => void;
  onLocate?: (ids: number[]) => void;
  /** moment that the replay shows, s */ at?: number;
}) {
  const [other, setOther] = useState<number | null>(null);
  const b = earlier.find(e => e.time === other)?.report;
  const series = [r.curve, ...(r.more ?? [])].filter(c => c.pts.length > 1);
  return (
    <div data-testid="report">
      <div className="sec col" style={{ gap: 6 }}>
        <div className="row between">
          <span className="row">
            {VERDICT[r.verdict].icon}
            <b>{VERDICT[r.verdict].text}</b>
          </span>
          <IB sm t="Save the report" onClick={onSave}>
            <Download size={15} />
          </IB>
        </div>
        <h2>{r.headline}</h2>
      </div>
      <div className="sec">
        <div className="kv">
          {r.rows.map(([a, v], i) => [<span key={i + 'a'}>{a}</span>, <span key={i + 'b'}>{v}</span>])}
          <span>Connections opened</span>
          <span>{r.broken.toLocaleString('en')}</span>
          {!!r.damaged && (
            <>
              <span>Damaged parts</span>
              <span>{r.damaged.toLocaleString('en')}</span>
            </>
          )}
          <span>Parts that came off</span>
          <span>
            {r.off.toLocaleString('en')} of {r.parts.toLocaleString('en')}
          </span>
          {r.peakForce > 0.5 && (
            <>
              <span>Highest force</span>
              <span>{newtons(r.peakForce)} N</span>
            </>
          )}
          <span>Highest joint load</span>
          <span>{jointLoad(r)}</span>
        </div>
      </div>
      {series.length > 0 && (
        <div className="sec col" style={{ gap: 12 }}>
          {series.map(c => (
            <Curve
              key={c.name}
              name={c.name}
              unit={c.unit}
              xUnit={c.x}
              pts={c.pts}
              marks={c === r.curve && c.x === 's' ? r.breaks : []}
              other={b && same(b, c.name)?.pts}
              at={c.x === 's' ? at : undefined}
            />
          ))}
        </div>
      )}
      {earlier.length > 0 && (
        <div className="sec col" style={{ gap: 7 }}>
          <h3>Compare</h3>
          <select
            className="in"
            aria-label="Compare with"
            value={other ?? ''}
            onChange={e => setOther(e.target.value ? +e.target.value : null)}
          >
            <option value="">With an earlier test</option>
            {earlier.map(e => (
              <option key={e.time} value={e.time}>
                {new Date(e.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}: {e.report.headline}
              </option>
            ))}
          </select>
          {b && <Compare a={r} b={b} />}
        </div>
      )}
      {r.weak.length > 0 && (
        <div className="sec col" style={{ gap: 7 }}>
          <div className="row between">
            <h3>Weakest points</h3>
            {onLocate && (
              <Btn v="sm" icon={<Crosshair size={13} />} onClick={() => onLocate(r.weak.flatMap(w => [w.a, w.b]))}>
                Show in Build
              </Btn>
            )}
          </div>
          {r.weak.slice(0, 5).map(w => (
            <div key={`${w.a}-${w.b}`} className="small">
              <div>
                {partName(w.a, bricks)} <span className="muted">and</span> {partName(w.b, bricks)}
              </div>
              <div className="muted">
                {w.broke ? `${w.broke} connection${w.broke > 1 ? 's' : ''} opened` : `${(w.use * 100).toFixed(0)}% of its strength used`}
              </div>
            </div>
          ))}
        </div>
      )}
      {r.setup && (
        <details className="sec">
          <summary>Settings of this test</summary>
          <div className="kv" style={{ marginTop: 8 }}>
            {r.setup.map(([a, v]) => [<span key={a}>{a}</span>, <span key={a + 'v'}>{v}</span>])}
          </div>
        </details>
      )}
      <div className="sec small muted">
        {r.simTime.toFixed(1)} s simulated in {(r.wallMs / 1000).toFixed(1)} s, {r.stepMs.toFixed(1)} ms per step
        {r.unsolved ? `, ${r.unsolved} ${r.unsolved === 1 ? 'check' : 'checks'} did not settle` : ''}. Measured in the simulation. Strength
        of joints, water and wear are engineering estimates.
      </div>
    </div>
  );
}
