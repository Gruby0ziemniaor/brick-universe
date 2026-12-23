/** One measured quantity over a test, with a crosshair readout and marks where joints opened. */
import { useRef, useState } from 'react';
const nice = (v: number) => {
  const p = 10 ** Math.floor(Math.log10(Math.max(v, 1e-9)));
  const m = v / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
};
const f = (v: number) => v.toLocaleString('en', { maximumFractionDigits: v >= 100 ? 0 : v >= 10 ? 1 : 2 });
export function Curve({
  name,
  unit,
  xUnit,
  pts,
  marks = [],
  other,
  at: now,
}: {
  name: string;
  unit: string;
  xUnit: string;
  pts: [number, number][];
  marks?: { t: number; n: number }[];
  /** the same quantity of another test, drawn as a dashed line */ other?: [number, number][];
  /** a moment to mark, for a replay */ at?: number;
}) {
  const r = useRef<SVGSVGElement>(null);
  const [at, setAt] = useState<number | null>(null);
  if (pts.length < 2) return null;
  const W = 280,
    H = 118,
    L = 34,
    R = 8,
    T = 8,
    B = 20;
  const x0 = Math.min(0, pts[0][0]),
    all = other?.length ? [...pts, ...other] : pts,
    x1 = Math.max(...all.map(p => p[0]), 1e-6),
    y1 = nice(Math.max(...all.map(p => p[1]), 1e-6));
  const X = (v: number) => L + ((v - x0) / (x1 - x0 || 1)) * (W - L - R),
    Y = (v: number) => H - B - (v / y1) * (H - T - B);
  const path = (l: [number, number][]) => l.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join('');
  const d = path(pts);
  const move = (e: React.PointerEvent) => {
    const b = r.current!.getBoundingClientRect();
    const v = x0 + ((((e.clientX - b.left) / b.width) * W - L) / (W - L - R)) * (x1 - x0);
    let k = 0;
    pts.forEach((p, i) => {
      if (Math.abs(p[0] - v) < Math.abs(pts[k][0] - v)) k = i;
    });
    setAt(k);
  };
  const p = at === null ? null : pts[Math.min(at, pts.length - 1)];
  const near = p && marks.filter(m => Math.abs(X(m.t) - X(p[0])) < 5).reduce((s, m) => s + m.n, 0);
  return (
    <figure style={{ margin: 0 }}>
      <figcaption className="row between small">
        <span className="soft">
          {name}, {unit}
        </span>
        <span className="num muted">{p ? `${f(p[1])} ${unit} at ${f(p[0])} ${xUnit}${near ? `, ${near} opened` : ''}` : ''}</span>
      </figcaption>
      <svg
        ref={r}
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: '100%', display: 'block', touchAction: 'none' }}
        role="img"
        aria-label={`${name}: highest ${f(Math.max(...pts.map(q => q[1])))} ${unit}`}
        onPointerMove={move}
        onPointerLeave={() => setAt(null)}
      >
        {[0, 0.5, 1].map(k => (
          <g key={k}>
            <line x1={L} x2={W - R} y1={Y(y1 * k)} y2={Y(y1 * k)} stroke="var(--line2)" strokeWidth={k ? 0.5 : 1} />
            <text x={L - 5} y={Y(y1 * k) + 3} textAnchor="end" fontSize="9" fill="var(--ink3)">
              {f(y1 * k)}
            </text>
          </g>
        ))}
        <text x={L} y={H - 7} fontSize="9" fill="var(--ink3)">
          {f(x0)}
        </text>
        <text x={W - R} y={H - 7} textAnchor="end" fontSize="9" fill="var(--ink3)">
          {f(x1)} {xUnit}
        </text>
        {marks
          .filter(m => m.t <= x1)
          .slice(0, 60)
          .map((m, i) => (
            <path key={i} d={`M${X(m.t) - 3.5} ${H - B + 7}h7l-3.5 -6z`} fill="var(--bad)" />
          ))}
        {other && other.length > 1 && <path d={path(other)} fill="none" stroke="var(--ink3)" strokeWidth="1.5" strokeDasharray="4 3" />}
        {now !== undefined && now >= x0 && now <= x1 && (
          <line x1={X(now)} x2={X(now)} y1={T} y2={H - B} stroke="var(--accent)" strokeWidth="1.5" />
        )}
        <path d={d} fill="none" stroke="var(--info)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {p && (
          <>
            <line x1={X(p[0])} x2={X(p[0])} y1={T} y2={H - B} stroke="var(--ink3)" strokeWidth="1" />
            <circle cx={X(p[0])} cy={Y(p[1])} r="4" fill="var(--info)" stroke="var(--panel)" strokeWidth="2" />
          </>
        )}
      </svg>
      {other && other.length > 1 && (
        <div className="small muted row" style={{ gap: 5 }}>
          <svg width="18" height="4" aria-hidden>
            <path d="M0 2h18" stroke="var(--ink3)" strokeWidth="1.5" strokeDasharray="4 3" />
          </svg>
          earlier test
        </div>
      )}
      {marks.length > 0 && (
        <div className="small muted row" style={{ gap: 5 }}>
          <svg width="9" height="8" aria-hidden>
            <path d="M0 7h8l-4-6z" fill="var(--bad)" />
          </svg>
          connections opened
        </div>
      )}
    </figure>
  );
}
