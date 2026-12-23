/** What the project has to meet, measured against the model as it is now. */
import { useEffect, useState } from 'react';
import { CircleCheck, CircleX, NotebookPen, Plus, X } from 'lucide-react';
import { check } from '../check.ts';
import { forgetNeeds, needStates, noted, remember } from '../needs.ts';
import { app } from '../studio.ts';
import { useStore } from '../store.ts';
import { Btn, IB } from '../ui/kit.tsx';

const ICON = {
  ok: <CircleCheck size={17} color="var(--ok)" />,
  bad: <CircleX size={17} color="var(--bad)" />,
  unknown: <NotebookPen size={16} color="var(--info)" />,
};
const WORD = { ok: 'Met. ', bad: 'Not met. ', unknown: '' };
export function Requirements() {
  const pid = useStore(app, s => s.project?.id),
    n = useStore(noted, s => s.n),
    version = useStore(check, s => s.version),
    running = useStore(check, s => s.running);
  const [l, setL] = useState<Awaited<ReturnType<typeof needStates>>>([]);
  const [text, setText] = useState('');
  useEffect(() => {
    if (running) return;
    let on = true;
    void needStates().then(v => on && setL(v));
    return () => {
      on = false;
    };
  }, [pid, n, version, running]);
  const add = () => {
    remember(text);
    setText('');
  };
  return (
    <div className="sec col" style={{ gap: 10 }} data-testid="requirements">
      <h3>Requirements</h3>
      {l.map(x => (
        <div key={x.need.id} style={{ display: 'grid', gridTemplateColumns: '20px 1fr auto', gap: 9, alignItems: 'start' }}>
          {ICON[x.state.state]}
          <span>
            {x.need.kind === 'note' ? <b translate="no">{x.state.title}</b> : <b>{x.state.title}</b>}
            <span className="soft small" style={{ display: 'block' }}>
              {WORD[x.state.state]}
              {x.state.text}
            </span>
          </span>
          <IB t="Forget this" onClick={() => forgetNeeds(x.need.id)}>
            <X size={14} />
          </IB>
        </div>
      ))}
      <form
        className="row"
        style={{ gap: 6 }}
        onSubmit={e => {
          e.preventDefault();
          if (text.trim()) add();
        }}
      >
        <input
          className="in grow"
          aria-label="New requirement"
          placeholder="At most 1000 parts"
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => e.stopPropagation()}
        />
        <Btn icon={<Plus size={14} />} disabled={!text.trim()}>
          Remember
        </Btn>
      </form>
    </div>
  );
}
