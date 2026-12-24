/** The window ENGINEERING EXPLANATION: the same machine in plain words and with numbers. */
import { useEffect, useState } from 'react';
import { BookOpen, Eye } from 'lucide-react';
import { note } from '../../core/brain/brain.ts';
import { explaining, explainModel } from '../explaining.ts';
import { app, closeDialog, dialog, refs } from '../studio.ts';
import { useStore } from '../store.ts';
import { Btn, Modal, Seg } from './kit.tsx';

export function Explain() {
  const s = useStore(explaining, x => x);
  const [depth, setDepth] = useState<'simple' | 'advanced'>('simple');
  useEffect(() => void explainModel(), []);
  const show = (parts: number[]) => {
    closeDialog();
    app.set({ screen: 'build' });
    refs.editor?.select(parts);
    refs.editor?.frame();
  };
  return (
    <Modal title="ENGINEERING EXPLANATION" onClose={closeDialog} wide={760}>
      <div className="col" style={{ gap: 16 }} data-testid="explanation" data-depth={depth}>
        <Seg
          value={depth}
          options={[
            ['simple', 'In plain words'],
            ['advanced', 'With numbers'],
          ]}
          onChange={setDepth}
        />
        {!s.result && !s.error && <p className="soft">Reading the model</p>}
        {s.error && <div className="note bad">{s.error}</div>}
        {s.result?.[depth].map(c => (
          <section key={c.id} className="col" style={{ gap: 8 }} data-chapter={c.id}>
            <h3 style={{ margin: 0 }}>{c.title}</h3>
            {c.lines.map((l, i) => (
              <div key={i} className="row" style={{ alignItems: 'flex-start', gap: 10 }}>
                <p className="grow" style={{ margin: 0, lineHeight: 1.6 }}>
                  {l.text}
                </p>
                <span className="row" style={{ gap: 4, flex: 'none' }}>
                  {l.note && note(l.note) && (
                    <button
                      className="ib"
                      aria-label={`Read more: ${note(l.note)!.title}`}
                      title={note(l.note)!.title}
                      onClick={() => dialog('find', { tab: 'knowledge', pick: l.note })}
                    >
                      <BookOpen size={15} />
                    </button>
                  )}
                  {l.parts && (
                    <Btn v="sm" icon={<Eye size={14} />} onClick={() => show(l.parts!)}>
                      Show
                    </Btn>
                  )}
                </span>
              </div>
            ))}
          </section>
        ))}
      </div>
    </Modal>
  );
}
