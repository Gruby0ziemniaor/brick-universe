/** Conversation with the manager: in the Build sidebar, and floating on the other screens. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowUp, CircleStop, LoaderCircle, MessageCircle, Trash2, Wrench, X } from 'lucide-react';
import { app, dialog, patchSettings } from '../studio.ts';
import { useStore } from '../store.ts';
import { chat, clearChat, doAction, halt, send, syncChat, type Message } from '../manager.ts';
import { requests } from '../requests.ts';
import { IB } from '../ui/kit.tsx';

const START = [
  'How is the project?',
  'Is anything wrong with it?',
  'What happens if I drop it from 1 m?',
  'How much does it cost?',
  'How fast is it?',
  'Explain gear ratios',
];
function Text({ t }: { t: string }) {
  const out: ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length)
      out.push(
        <ul key={out.length}>
          {list.map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ul>,
      );
    list = [];
  };
  for (const l of t.split('\n')) {
    if (/^\s*[-•] /.test(l)) list.push(l.replace(/^\s*[-•] /, ''));
    else {
      flush();
      if (l.trim()) out.push(<p key={out.length}>{l.replace(/\*\*/g, '')}</p>);
    }
  }
  flush();
  return <>{out}</>;
}
function Bubble({ m, last }: { m: Message; last: boolean }) {
  const busy = useStore(chat, s => s.busy);
  if (m.role === 'user')
    return (
      <div className="msg me sel" translate="no">
        {m.text}
      </div>
    );
  return (
    <div className="msg">
      <div className="sel">
        <Text t={m.text} />
      </div>
      {m.used?.length ? (
        <div className="used">
          <Wrench size={11} />
          {[...new Set(m.used)].join(', ')}
        </div>
      ) : null}
      {last && !busy && m.actions?.length ? (
        <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
          {m.actions.map(a => (
            <button key={a.label} className="chip" onClick={() => void doAction(a)}>
              {a.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
export function ManagerPanel({ focus }: { focus?: boolean }) {
  const s = useStore(chat, x => x),
    pid = useStore(app, x => x.project?.id),
    claude = useStore(app, x => x.settings.useClaude);
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null),
    box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    syncChat();
  }, [pid]);
  useEffect(() => {
    end.current?.scrollTo({ top: end.current.scrollHeight });
  }, [s.log.length, s.stream, s.busy]);
  useEffect(() => {
    if (focus) box.current?.focus();
  }, []);
  const go = () => {
    if (!text.trim() || s.busy) return;
    void send(text);
    setText('');
  };
  return (
    <div className="chat">
      <div className="log" ref={end} role="log" aria-label="Conversation with the manager">
        {!s.log.length && (
          <div className="col" style={{ gap: 10 }}>
            <p className="soft">
              Ask about this project or say what to do. The manager checks, tests, calculates and changes the model for you.
            </p>
            <div className="row wrap" style={{ gap: 6 }}>
              {START.map(q => (
                <button key={q} className="chip" onClick={() => void send(q)}>
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}
        {s.log.map((m, i) => (
          <Bubble key={i} m={m} last={i === s.log.length - 1} />
        ))}
        {s.busy && (
          <div className="msg">
            {s.stream ? <Text t={s.stream} /> : null}
            <span className="row soft small">
              <LoaderCircle size={14} className="spin" />
              {s.busy}
            </span>
          </div>
        )}
      </div>
      <div className="askbar">
        <textarea
          ref={box}
          className="in"
          rows={2}
          aria-label="Message to the manager"
          placeholder="Ask or tell the manager"
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => {
            e.stopPropagation();
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              go();
            }
          }}
        />
        {s.busy ? (
          <IB t="Stop" onClick={halt}>
            <CircleStop size={18} />
          </IB>
        ) : (
          <button className="btn pri send" aria-label="Send" disabled={!text.trim()} onClick={go}>
            <ArrowUp size={17} />
          </button>
        )}
      </div>
      <div className="row between small muted" style={{ padding: '0 12px 9px' }}>
        {window.desktop ? (
          <label className="row" style={{ gap: 5, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={claude}
              onChange={e => {
                patchSettings({ useClaude: e.target.checked });
                if (e.target.checked)
                  void window.desktop!.secret.has('anthropic').then(h => {
                    if (!h) dialog('settings', 'online');
                  });
              }}
            />
            Answer with Claude
          </label>
        ) : (
          <span>Works without a network connection</span>
        )}
        {s.log.length > 0 && (
          <button className="row" style={{ gap: 4 }} onClick={clearChat}>
            <Trash2 size={12} />
            Clear
          </button>
        )}
      </div>
    </div>
  );
}
export function FloatingManager() {
  const open = useStore(requests, s => s.chat);
  if (!open) return null;
  return (
    <section className="float fchat" aria-label="Manager">
      <div className="row between" style={{ padding: '8px 8px 0 14px' }}>
        <b className="row" style={{ gap: 7 }}>
          <MessageCircle size={15} />
          Manager
        </b>
        <IB sm t="Close" onClick={() => requests.set({ chat: false })}>
          <X size={15} />
        </IB>
      </div>
      <ManagerPanel focus />
    </section>
  );
}
