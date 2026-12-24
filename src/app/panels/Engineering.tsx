/** The engineering report in the check panel: every question of a careful builder, with the answer and the reason. */
import { BookOpen, ClipboardCheck, FileDown } from 'lucide-react';
import { SECTIONS, VERDICT, verdict, type Check } from '../../core/analysis/engineer.ts';
import { note } from '../../core/brain/brain.ts';
import { engineering, runEngineering, saveEngineering, stopEngineering } from '../engineering.ts';
import type { Editor } from '../editor/editor.ts';
import { dialog } from '../studio.ts';
import { useStore } from '../store.ts';
import { Bar, Btn } from '../ui/kit.tsx';
import { FindingRow } from './CheckPanel.tsx';

export function EngineeringReport({ editor, show }: { editor: Editor; show: (f: Check) => void }) {
  const s = useStore(engineering, x => x),
    version = useStore(editor.st, x => x.version);
  const e = s.result,
    stale = !!e && s.version !== version;
  return (
    <div className="sec col" style={{ gap: 12 }} data-testid="engineering">
      <h3>Engineering report</h3>
      {!e && !s.running && (
        <p className="soft small" style={{ margin: 0 }}>
          Follows every shaft and gear, presses the suspension down, turns the steering and looks whether the wheels have room.
        </p>
      )}
      {s.running ? (
        <>
          <b>{s.note}</b>
          <Bar v={s.progress} />
          <Btn onClick={stopEngineering}>Stop</Btn>
        </>
      ) : (
        <Btn v={!e || stale ? 'pri full' : 'full'} icon={<ClipboardCheck size={14} />} onClick={() => void runEngineering()}>
          {e ? (stale ? 'Make it again, the model has changed' : 'Make it again') : 'Make the engineering report'}
        </Btn>
      )}
      {s.error && <div className="note bad">{s.error}</div>}
      {e && (
        <div className="col" style={{ gap: 12, opacity: stale || s.running ? 0.6 : 1 }}>
          <div className={'note' + (verdict(e) === 'bad' ? ' bad' : '')} data-verdict={verdict(e)}>
            {VERDICT[verdict(e)]}
          </div>
          {SECTIONS.map(([k, title]) => {
            const l = e.checks.filter(c => c.section === k);
            return (
              l.length > 0 && (
                <div key={k} className="col" style={{ gap: 10 }}>
                  <b className="small muted">{title}</b>
                  {l.map(c => (
                    <div key={c.id} data-check={c.id} data-level={c.level}>
                      <FindingRow f={c} show={() => show(c)} />
                      {c.level !== 'ok' && c.note && (
                        <button
                          className="chip"
                          style={{ margin: '6px 0 0 29px' }}
                          onClick={() => dialog('find', { tab: 'knowledge', pick: c.note })}
                        >
                          <BookOpen size={13} /> <span>{note(c.note)!.title}</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )
            );
          })}
          <div className="kv">{e.figures.flatMap(([k, v]) => [<span key={k}>{k}</span>, <span key={k + '='}>{v}</span>])}</div>
          <Btn icon={<FileDown size={14} />} onClick={() => void saveEngineering()}>
            Save the report
          </Btn>
        </div>
      )}
    </div>
  );
}
