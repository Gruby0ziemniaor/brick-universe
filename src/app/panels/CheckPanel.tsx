/** The model check: overlaps, loose parts, stability, strength, gears. */
import { useEffect } from 'react';
import { CircleCheck, CircleX, RefreshCw, TriangleAlert, Info } from 'lucide-react';
import type { Editor } from '../editor/editor.ts';
import { app, model } from '../studio.ts';
import { useStore } from '../store.ts';
import { look } from '../better.ts';
import { check, runCheck } from '../check.ts';
import { Bar, Btn } from '../ui/kit.tsx';
import { About, Better } from './Better.tsx';
import { EngineeringReport } from './Engineering.tsx';
import { Requirements } from './Requirements.tsx';
import { findings, type Finding } from '../../core/analysis/findings.ts';
import { fromFile } from '../../core/project/project.ts';

const ICON = {
  ok: <CircleCheck size={17} color="var(--ok)" />,
  bad: <CircleX size={17} color="var(--bad)" />,
  warn: <TriangleAlert size={17} color="var(--warn)" />,
  info: <Info size={17} color="var(--info)" />,
};
export const FindingRow = ({ f, show }: { f: Finding; show: (f: Finding) => void }) => (
  <button
    disabled={!f.ids?.length}
    style={{ opacity: 1, textAlign: 'left', display: 'grid', gridTemplateColumns: '20px 1fr', gap: 9 }}
    onClick={() => show(f)}
  >
    {ICON[f.level]}
    <span>
      <b>{f.title}</b>
      <span className="soft small" style={{ display: 'block' }}>
        {f.text}
      </span>
      {f.ids?.length ? (
        <span className="small" style={{ color: 'var(--accent-text)' }}>
          Show in the model
        </span>
      ) : null}
    </span>
  </button>
);
export function CheckPanel({ editor }: { editor: Editor }) {
  const c = useStore(check, s => s),
    version = useStore(editor.st, s => s.version);
  const stale = !!c.report && c.version !== version;
  useEffect(() => {
    if (model.bricks.size && !check.state.running && check.state.version !== version) void runCheck();
  }, []);
  const r = c.report;
  const show = (f: Finding) => {
    if (!f.ids?.length) return;
    look(-1);
    editor.setTool('select');
    editor.select([]);
    editor.showErrors(f.ids);
    editor.engine.frame(editor.worldBox(f.ids));
  };
  if (!model.bricks.size)
    return (
      <div className="pane">
        <div className="note">There is nothing to check yet.</div>
      </div>
    );
  return (
    <div className="pane" style={{ padding: 0 }}>
      <div className="sec col">
        {c.running ? (
          <>
            <b>{c.note}</b>
            <Bar v={c.progress} />
          </>
        ) : (
          <Btn v={stale || !r ? 'pri full' : 'full'} icon={<RefreshCw size={14} />} onClick={() => void runCheck()}>
            {r ? (stale ? 'Check again, the model has changed' : 'Check again') : 'Check the model'}
          </Btn>
        )}
        {c.error && <div className="note bad">{c.error}</div>}
      </div>
      {r && (
        <div className="sec col" style={{ gap: 12, opacity: stale ? 0.6 : 1 }} data-testid="findings">
          {findings(r, fromFile(app.state.project)).map(f => (
            <FindingRow key={f.title} f={f} show={show} />
          ))}
        </div>
      )}
      <EngineeringReport editor={editor} show={show} />
      <Requirements />
      {r && !stale && <About editor={editor} show={show} />}
      <Better editor={editor} />
      {r && (
        <div className="sec">
          <div className="kv">
            <span>Connections</span>
            <span>{r.connections.toLocaleString('en')}</span>
            <span>Moving joints</span>
            <span>{r.moving}</span>
            <span>Gear contacts</span>
            <span>{r.gears}</span>
            {r.stability && (
              <>
                <span>Falls over beyond</span>
                <span>{r.stability.tip.toFixed(0)}° tilt</span>
                <span>Centre of mass</span>
                <span>{r.stability.height.toFixed(1)} cm up</span>
              </>
            )}
            <span>Checked in</span>
            <span>{(r.ms / 1000).toFixed(1)} s</span>
          </div>
        </div>
      )}
    </div>
  );
}
