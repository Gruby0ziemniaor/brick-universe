/** Assigns the motors of the model to control channels. */
import { useMemo } from 'react';
import { Crosshair, Gamepad2, Keyboard, Wand2 } from 'lucide-react';
import type { Editor } from '../editor/editor.ts';
import {
  channel,
  channelsOf,
  followers,
  keymap,
  keyName,
  OPERATED,
  operated,
  SOURCES,
  suggestControls,
} from '../../core/control/control.ts';
import { app, dialog, lib, model } from '../studio.ts';
import { useStore } from '../store.ts';
import { tr } from '../i18n/i18n.ts';
import type { ControlBinding } from '../../core/model/model.ts';
import type { PartRole } from '../../core/parts/roles.ts';
import { count } from '../../core/text.ts';
import { Btn, Check, IB, Num, Seg } from '../ui/kit.tsx';

export const motorsOf = () => {
  const led = followers(model.controls);
  return [...model.bricks.values()].flatMap(b => {
    const d = lib.get(b.part);
    const kind = operated(d?.role);
    return kind && !led.has(b.id) ? [{ id: b.id, kind, name: d!.name.replace(/^Electric\s+/, ''), servo: !!d!.role.motor?.servo }] : [];
  });
};
export function ControlsPanel({ editor }: { editor: Editor }) {
  const version = useStore(editor.st, s => s.version),
    custom = useStore(app, s => s.settings.bindings);
  const motors = useMemo(motorsOf, [version, editor]);
  const keys = keymap(custom);
  const [power, pump] = useMemo(() => {
    const has = (f: (r: PartRole) => unknown) => [...model.bricks.values()].some(b => f(lib.get(b.part)?.role ?? {}));
    return [has(r => r.battery), has(r => r.pump)];
  }, [version]);
  const set = (id: number, p: Partial<ControlBinding>) => {
    const l = model.controls;
    const old = l.find(c => c.brick === id);
    const m = motors.find(x => x.id === id)!;
    const base: ControlBinding = old ?? {
      brick: id,
      name: m.servo ? 'Steering' : OPERATED[m.kind],
      mode: m.servo ? 'servo' : 'speed',
      speed: 1,
    };
    const n = { ...base, ...p };
    model.setControls(old ? l.map(c => (c === old ? n : c)) : [...l, n]);
  };
  if (!motors.length)
    return (
      <div className="pane col">
        <div className="note">
          This model has no motors. Add one from Motors in the parts library, connect an axle to it and add a battery box. Then you can
          choose here how it is controlled.
        </div>
      </div>
    );
  const free = motors.filter(m => !model.controls.some(c => c.brick === m.id));
  return (
    <div className="pane" style={{ padding: 0 }}>
      {!power && motors.some(m => m.kind === 'motor') && (
        <div className="sec">
          <div className="note warn">The motors have no power. Add a battery box or a hub to the model.</div>
        </div>
      )}
      {!pump && motors.some(m => m.kind === 'cylinder') && (
        <div className="sec">
          <div className="note warn">The pneumatic cylinders have no air. Add a pump to the model.</div>
        </div>
      )}
      {free.length > 0 && (
        <div className="sec">
          <Btn v="pri full" icon={<Wand2 size={14} />} onClick={() => model.setControls(suggestControls(motors, model.controls))}>
            {free.every(m => m.kind === 'motor')
              ? `Set up ${count(free.length, 'motor')} for me`
              : `Set up ${count(free.length, 'control')} for me`}
          </Btn>
        </div>
      )}
      {motors.map(m => {
        const c = model.controls.find(x => x.brick === m.id);
        const ch = channelsOf(c?.pos);
        return (
          <div key={m.id} className="sec col" data-testid="motor-row">
            <div className="row between">
              <input
                className="pname"
                style={{ margin: '-5px 0 -5px -9px', flex: 1, maxWidth: 'none' }}
                aria-label="Motor name"
                key={c?.name}
                defaultValue={tr(c?.name ?? (m.servo ? 'Steering' : OPERATED[m.kind]))}
                onKeyDown={e => {
                  e.stopPropagation();
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
                onBlur={e => {
                  const v = e.target.value.trim();
                  if (v && v !== tr(c?.name ?? '')) set(m.id, { name: v });
                }}
              />
              <IB
                sm
                t="Show in the model"
                onClick={() => {
                  editor.select([m.id]);
                  editor.frame();
                }}
              >
                <Crosshair size={15} />
              </IB>
            </div>
            <div className="muted small">{m.name}</div>
            <label className="row between">
              <span className="soft">Controlled by</span>
              <select
                className="in sm"
                aria-label="Controlled by"
                style={{ width: 178 }}
                value={c?.pos ?? ''}
                onChange={e => set(m.id, { pos: e.target.value })}
              >
                {SOURCES.map(([v, n]) => (
                  <option key={v} value={v}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            {ch.length > 0 && !c?.auto && (
              <div className="row wrap small muted">
                {ch.map(k => {
                  const q = channel(k)!;
                  return (
                    <span key={k} className="row" style={{ gap: 4 }}>
                      <kbd>{keyName(keys[k + '+'])}</kbd>
                      {q.plus.toLowerCase()}
                      <kbd>{keyName(keys[k + '-'])}</kbd>
                      {q.minus.toLowerCase()}
                    </span>
                  );
                })}
              </div>
            )}
            {m.kind === 'lever' && !c?.gears && (
              <p className="muted small" style={{ margin: 0 }}>
                Each press moves the driving ring one place: one gear, neutral, the other gear.
              </p>
            )}
            {c?.gears && (
              <>
                <p className="muted small" style={{ margin: 0 }}>
                  {`One lever for ${c.gears.length} speeds: each press takes the next one, and it moves all driving rings together.`}
                </p>
                <Check
                  label="Change gears by itself"
                  hint="The program does it from the turning of the motor, like a hub would. Nothing in the gearbox itself feels the load."
                  value={!!c.auto}
                  onChange={auto => set(m.id, { auto })}
                />
              </>
            )}
            <div className="row between wrap" hidden={m.kind !== 'motor'}>
              <Seg
                value={c?.mode ?? (m.servo ? 'servo' : 'speed')}
                options={[
                  ['speed', 'Turns freely'],
                  ['servo', 'Holds an angle'],
                ]}
                onChange={mode => set(m.id, { mode })}
              />
              <Num
                label="Power"
                unit="%"
                value={Math.round((c?.speed ?? 1) * 100)}
                min={5}
                max={100}
                step={10}
                style={{ width: 112 }}
                onCommit={v => set(m.id, { speed: v / 100 })}
              />
            </div>
            <Check label="Reverse direction" value={!!c?.invert} onChange={invert => set(m.id, { invert })} />
          </div>
        );
      })}
      <div className="sec row">
        <Btn v="sm" icon={<Keyboard size={14} />} onClick={() => dialog('settings', 'keys')}>
          Change keys
        </Btn>
        <Btn v="sm" icon={<Gamepad2 size={14} />} onClick={() => dialog('settings', 'pad')}>
          Gamepad
        </Btn>
      </div>
    </div>
  );
}
