import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
let show: ((t: { x: number; y: number; text: string; k?: string } | null) => void) | null = null;
let tipTimer = 0;
export function TipHost() {
  const [t, set] = useState<{ x: number; y: number; text: string; k?: string } | null>(null);
  const r = useRef<HTMLDivElement>(null);
  useEffect(() => {
    show = set;
    return () => {
      show = null;
    };
  }, []);
  useLayoutEffect(() => {
    const e = r.current;
    if (!e || !t) return;
    const b = e.getBoundingClientRect();
    e.style.left = Math.max(6, Math.min(window.innerWidth - b.width - 6, t.x - b.width / 2)) + 'px';
    e.style.top = (t.y + b.height + 10 > window.innerHeight ? t.y - b.height - 46 : t.y) + 'px';
  });
  return t ? (
    <div className="tip" ref={r}>
      {t.text}
      {t.k && <kbd>{t.k}</kbd>}
    </div>
  ) : null;
}
export const tip = (text: string, k?: string) => ({
  onPointerEnter: (e: React.PointerEvent) => {
    if (e.pointerType === 'touch') return;
    const b = e.currentTarget.getBoundingClientRect();
    clearTimeout(tipTimer);
    tipTimer = window.setTimeout(() => show?.({ x: b.left + b.width / 2, y: b.bottom + 8, text, k }), 380);
  },
  onPointerLeave: () => {
    clearTimeout(tipTimer);
    show?.(null);
  },
  onPointerDown: () => {
    clearTimeout(tipTimer);
    show?.(null);
  },
});
export function IB({
  t,
  k,
  on,
  sm,
  children,
  ...p
}: { t: string; k?: string; on?: boolean; sm?: boolean; children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      aria-label={t}
      aria-pressed={on}
      {...tip(t, k)}
      {...p}
      className={'ib' + (on ? ' on' : '') + (sm ? ' sm' : '') + (p.className ? ' ' + p.className : '')}
    >
      {children}
    </button>
  );
}
export function Btn({ v = '', icon, children, ...p }: { v?: string; icon?: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...p} className={'btn ' + v}>
      {icon}
      {children}
    </button>
  );
}
export function Seg<T extends string | number>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
}) {
  return (
    <div className="seg" role="radiogroup">
      {options.map(([v, l]) => (
        <button key={v} role="radio" aria-checked={v === value} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>
          {l}
        </button>
      ))}
    </div>
  );
}
export function Num({
  value,
  onCommit,
  step = 1,
  unit,
  label,
  min,
  max,
  style,
}: {
  value: number;
  onCommit: (v: number) => void;
  step?: number;
  unit?: string;
  label?: string;
  min?: number;
  max?: number;
  style?: CSSProperties;
}) {
  const [t, set] = useState<string | null>(null);
  const f = (v: number) => String(+v.toFixed(3));
  const done = () => {
    if (t !== null) {
      const v = parseFloat(t.replace(',', '.'));
      if (Number.isFinite(v) && v !== value) onCommit(Math.max(min ?? -Infinity, Math.min(max ?? Infinity, v)));
      set(null);
    }
  };
  return (
    <label className="row" style={{ gap: 5, ...style }}>
      {label && <span className="muted small">{label}</span>}
      <input
        aria-label={label}
        className="in sm num"
        value={t ?? f(value)}
        onChange={e => set(e.target.value)}
        onFocus={e => e.target.select()}
        onBlur={done}
        onKeyDown={e => {
          e.stopPropagation();
          if (e.key === 'Enter') {
            done();
            (e.target as HTMLElement).blur();
          } else if (e.key === 'Escape') {
            set(null);
            (e.target as HTMLElement).blur();
          } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            onCommit(value + (e.key === 'ArrowUp' ? step : -step));
            set(null);
          }
        }}
      />
      {unit && <span className="muted small">{unit}</span>}
    </label>
  );
}
export function Range({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  fmt,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  fmt?: (v: number) => string;
}) {
  return (
    <label style={{ display: 'block' }}>
      <span className="row between small">
        <span className="soft">{label}</span>
        <b className="num">{fmt ? fmt(value) : value}</b>
      </span>
      <input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={e => onChange(+e.target.value)} />
    </label>
  );
}
export function Check({ label, value, onChange, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="row" style={{ cursor: 'pointer', alignItems: hint ? 'flex-start' : 'center' }}>
      <input type="checkbox" checked={value} onChange={e => onChange(e.target.checked)} style={hint ? { marginTop: 2 } : undefined} />
      <span>
        {label}
        {hint && (
          <span className="muted small" style={{ display: 'block' }}>
            {hint}
          </span>
        )}
      </span>
    </label>
  );
}
export function Modal({
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: number;
}) {
  const r = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const e = r.current;
    (e?.querySelector<HTMLElement>('[data-autofocus],input,textarea') ?? e)?.focus();
    return () => prev?.focus?.();
  }, []);
  return (
    <div
      className="veil"
      onPointerDown={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={r}
        tabIndex={-1}
        role="dialog"
        aria-modal
        aria-label={title}
        className="modal"
        style={wide ? { width: `min(${wide}px,calc(100vw - 32px))` } : undefined}
        onKeyDown={e => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            onClose();
          }
        }}
      >
        <header>
          <h2>{title}</h2>
          <IB t="Close" onClick={onClose}>
            <X size={17} />
          </IB>
        </header>
        <div>{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    </div>
  );
}
export interface MenuItem {
  label: string;
  icon?: ReactNode;
  k?: string;
  bad?: boolean;
  off?: boolean;
  run?: () => void;
}
export function MenuButton({
  items,
  children,
  t,
  className = 'ib',
}: {
  items: () => (MenuItem | null)[];
  children: ReactNode;
  t: string;
  className?: string;
}) {
  const [at, set] = useState<{ x: number; y: number } | null>(null);
  const r = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!at) return;
    const f = (e: Event) => {
      // a second click on the button closes the menu by itself
      if (!r.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) set(null);
    };
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        set(null);
        e.stopPropagation();
      }
    };
    window.addEventListener('pointerdown', f, true);
    window.addEventListener('keydown', k, true);
    return () => {
      window.removeEventListener('pointerdown', f, true);
      window.removeEventListener('keydown', k, true);
    };
  }, [at]);
  useLayoutEffect(() => {
    const e = r.current;
    if (!e || !at) return;
    const b = e.getBoundingClientRect();
    e.style.left = Math.max(6, Math.min(at.x, window.innerWidth - b.width - 6)) + 'px';
    e.style.top = Math.max(6, Math.min(at.y, window.innerHeight - b.height - 6)) + 'px';
  });
  return (
    <>
      <button
        ref={button}
        aria-label={t}
        aria-haspopup="menu"
        className={className}
        {...tip(t)}
        onClick={e => {
          e.stopPropagation();
          const b = e.currentTarget.getBoundingClientRect();
          set(at ? null : { x: b.left, y: b.bottom + 4 });
        }}
      >
        {children}
      </button>
      {/* in the body: a floating bar with a transform would shift anything placed relative to the window */}
      {at &&
        createPortal(
          <div className="menu" role="menu" ref={r} onClick={e => e.stopPropagation()}>
            {items().map((i, n) =>
              i ? (
                <button
                  role="menuitem"
                  key={n}
                  disabled={i.off}
                  className={i.bad ? 'bad' : ''}
                  onClick={() => {
                    set(null);
                    i.run?.();
                  }}
                >
                  {i.icon}
                  {i.label}
                  {i.k && <kbd>{i.k}</kbd>}
                </button>
              ) : (
                <hr key={n} />
              ),
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
export const Bar = ({ v, kind = '' }: { v: number; kind?: string }) => (
  <div className={'bar ' + kind}>
    <i style={{ width: `${Math.max(0, Math.min(1, v)) * 100}%` }} />
  </div>
);
