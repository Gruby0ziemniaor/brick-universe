/** On-screen joystick and levers for the channels a model uses. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pin } from 'lucide-react';
import { channel, channelsOf, keymap, keyName } from '../../core/control/control.ts';
import type { ControlBinding } from '../../core/model/model.ts';
import { app } from '../studio.ts';
import { useStore } from '../store.ts';
import { tip } from '../ui/kit.tsx';
import type { Input } from './session.ts';

function Stick({ input, value }: { input: Input; value: () => Record<string, number> }) {
  const r = useRef<HTMLDivElement>(null),
    k = useRef<HTMLElement>(null);
  const R = 58;
  useEffect(() => {
    let id = 0;
    const f = () => {
      const v = value();
      if (k.current) k.current.style.transform = `translate(${(v.turn ?? 0) * R * 0.72}px,${-(v.drive ?? 0) * R * 0.72}px)`;
      id = requestAnimationFrame(f);
    };
    f();
    return () => cancelAnimationFrame(id);
  }, []);
  const at = (e: React.PointerEvent) => {
    const b = r.current!.getBoundingClientRect();
    let x = (e.clientX - b.left - b.width / 2) / (R * 0.8),
      y = (e.clientY - b.top - b.height / 2) / (R * 0.8);
    const n = Math.hypot(x, y);
    if (n > 1) {
      x /= n;
      y /= n;
    }
    input.levers.turn = Math.abs(x) < 0.12 ? 0 : x;
    input.levers.drive = Math.abs(y) < 0.12 ? 0 : -y;
  };
  const end = () => {
    input.levers.turn = input.levers.drive = 0;
  };
  return (
    <div
      ref={r}
      className="stick"
      role="slider"
      aria-label="Drive and steer"
      aria-valuenow={0}
      style={{ width: R * 2, height: R * 2 }}
      onPointerDown={e => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        at(e);
      }}
      onPointerMove={e => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) at(e);
      }}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <i ref={k} />
    </div>
  );
}
function Lever({ id, name, input, value }: { id: string; name: string; input: Input; value: () => Record<string, number> }) {
  const r = useRef<HTMLDivElement>(null),
    k = useRef<HTMLElement>(null);
  const [pin, setPin] = useState(false);
  const keys = keymap(useStore(app, s => s.settings.bindings));
  const H = 92;
  useEffect(() => {
    let n = 0;
    const f = () => {
      if (k.current) k.current.style.transform = `translateY(${-(value()[id] ?? 0) * (H / 2 - 11)}px)`;
      n = requestAnimationFrame(f);
    };
    f();
    return () => {
      cancelAnimationFrame(n);
      delete input.held[id];
    };
  }, []);
  const at = (e: React.PointerEvent) => {
    const b = r.current!.getBoundingClientRect();
    const y = Math.max(-1, Math.min(1, -(e.clientY - b.top - b.height / 2) / (H / 2 - 11)));
    const v = Math.abs(y) < 0.1 ? 0 : y;
    input.levers[id] = v;
    if (pin) input.held[id] = v;
  };
  const end = () => {
    input.levers[id] = 0;
  };
  return (
    <div className="lever">
      <div
        ref={r}
        className="slot"
        style={{ height: H }}
        role="slider"
        aria-label={name}
        aria-valuenow={0}
        onPointerDown={e => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          at(e);
        }}
        onPointerMove={e => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) at(e);
        }}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <i ref={k} />
      </div>
      <b>{name}</b>
      <span className="muted">
        {keyName(keys[id + '+'])} {keyName(keys[id + '-'])}
      </span>
      <button
        aria-label={`Keep ${name} where I leave it`}
        aria-pressed={pin}
        className={'pin' + (pin ? ' on' : '')}
        {...tip('Keep it where I leave it')}
        onClick={() => {
          if (pin) delete input.held[id];
          else if (Math.abs(value()[id] ?? 0) < 0.01) {
            /* nothing to hold yet */
          }
          setPin(!pin);
        }}
      >
        <Pin size={12} />
      </button>
    </div>
  );
}
export function Levers({ controls, input, value }: { controls: ControlBinding[]; input: Input; value: () => Record<string, number> }) {
  const used = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of controls)
      for (const k of channelsOf(c.pos))
        if (!m.has(k))
          m.set(
            k,
            channelsOf(c.pos).length === 1 && controls.filter(x => channelsOf(x.pos).includes(k)).length === 1 && c.name
              ? c.name
              : channel(k)!.name,
          );
    return m;
  }, [controls]);
  if (!used.size) return null;
  const stick = used.has('turn');
  return (
    <div className="hud levers">
      {stick && <Stick input={input} value={value} />}
      {[...used]
        .filter(([k]) => !(stick && (k === 'drive' || k === 'turn')))
        .map(([k, n]) => (
          <Lever key={k} id={k} name={n} input={input} value={value} />
        ))}
    </div>
  );
}
