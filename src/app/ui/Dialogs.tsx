/** Every modal window of the program. */
import { useEffect, useState } from 'react';
import { KeyRound, RotateCcw } from 'lucide-react';
import { app, APP, closeDialog, DEFAULTS, lib, open, patchSettings, say, store, refs, refresh } from '../studio.ts';
import { useStore } from '../store.ts';
import { ago } from '../Home.tsx';
import { Btn, Check, Modal, Seg } from './kit.tsx';
import { Explain } from './Explain.tsx';
import { Find } from './Find.tsx';
import { PartCard } from './PartCard.tsx';
import { CHANNELS, DEFAULT_PAD, keymap, keyName, rebind } from '../../core/control/control.ts';
import { openFiles } from '../storage.ts';
import { locale } from '../i18n/i18n.ts';

function Confirm({ d }: { d: any }) {
  return (
    <Modal
      title={d.title}
      onClose={() => d.done(false)}
      footer={
        <>
          <Btn v="ghost" onClick={() => d.done(false)}>
            Cancel
          </Btn>
          <Btn data-autofocus v={d.danger ? 'bad' : 'pri'} onClick={() => d.done(true)}>
            {d.ok}
          </Btn>
        </>
      }
    >
      <p className="soft">{d.text}</p>
    </Modal>
  );
}
function Prompt({ d }: { d: any }) {
  const [v, set] = useState(d.value);
  return (
    <Modal
      title={d.title}
      onClose={() => d.done(null)}
      footer={
        <>
          <Btn v="ghost" onClick={() => d.done(null)}>
            Cancel
          </Btn>
          <Btn v="pri" onClick={() => d.done(v)}>
            {d.ok}
          </Btn>
        </>
      }
    >
      <input
        className="in"
        data-autofocus
        aria-label={d.title}
        value={v}
        onFocus={e => e.target.select()}
        onChange={e => set(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter') d.done(v);
        }}
      />
    </Modal>
  );
}
const KEYS: [string, [string, string][]][] = [
  [
    'Building',
    [
      ['V', 'Select and move'],
      ['P', 'Paint'],
      ['E', 'Erase'],
      ['I', 'Pick up a copy of a part'],
      ['M', 'Measure'],
      ['R / T / Y', 'Turn, tip, roll (Shift reverses)'],
      ['Arrows', 'Move the selection'],
      ['Page Up / Down', 'Up or down one plate (Shift: one brick)'],
      ['Alt + click', 'Place although it overlaps, or select inside a group'],
      ['Shift + drag', 'Select an area'],
      ['Ctrl + drag', 'Drag a copy'],
      ['L', 'Select everything connected'],
      ['H / Alt H', 'Hide, show all'],
      ['Delete', 'Delete'],
    ],
  ],
  [
    'Editing',
    [
      ['Ctrl Z / Ctrl Y', 'Undo, redo'],
      ['Ctrl C / X / V', 'Copy, cut, paste'],
      ['Ctrl D', 'Duplicate'],
      ['Ctrl G / Ctrl Shift G', 'Group, ungroup'],
      ['Ctrl A', 'Select all'],
      ['Ctrl S', 'Save'],
    ],
  ],
  [
    'View',
    [
      ['Right-drag', 'Orbit'],
      ['Middle-drag', 'Pan'],
      ['Mouse wheel', 'Zoom to the pointer'],
      ['F', 'Fit the selection or model'],
      ['1 – 6', 'Front, side, top, 3D, back, other side'],
    ],
  ],
];
function Shortcuts() {
  return (
    <Modal title="Keyboard and mouse" wide={720} onClose={closeDialog}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: '8px 30px' }}>
        {KEYS.map(([t, l]) => (
          <div key={t} className="col" style={{ gap: 6 }}>
            <h3 style={{ marginTop: 8 }}>{t}</h3>
            {l.map(([k, n]) => (
              <div key={k} className="row between">
                <span>{n}</span>
                <kbd style={{ whiteSpace: 'nowrap' }}>{k}</kbd>
              </div>
            ))}
          </div>
        ))}
      </div>
    </Modal>
  );
}
function HistoryBox({ id }: { id: string }) {
  const [l, set] = useState<{ key: string; time: number }[] | null>(null);
  useEffect(() => {
    void store.history(id).then(set);
  }, [id]);
  const restore = async (key: string) => {
    try {
      const p = await store.restore(id, key);
      closeDialog();
      await refresh();
      if (app.state.project?.id === id) {
        app.set({ dirty: false });
        await open(id, app.state.screen);
      }
      say(`Restored “${p.name}”. The version you had is kept in the list.`);
    } catch (e) {
      say(`This version cannot be restored: ${(e as Error).message}`, 'error');
    }
  };
  return (
    <Modal title="Earlier versions" onClose={closeDialog}>
      {l === null ? (
        <p className="muted">Loading</p>
      ) : l.length ? (
        <div className="col">
          {l.map(h => (
            <div key={h.key} className="row between">
              <span>
                {new Date(h.time).toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short' })}{' '}
                <span className="muted small">{ago(h.time)}</span>
              </span>
              <Btn v="sm" icon={<RotateCcw size={13} />} onClick={() => void restore(h.key)}>
                Restore
              </Btn>
            </div>
          ))}
        </div>
      ) : (
        <div className="note">There are no earlier versions yet. One is kept every few minutes while you work.</div>
      )}
    </Modal>
  );
}
function KeyEditor() {
  const custom = useStore(app, s => s.settings.bindings);
  const [wait, setWait] = useState('');
  const m = keymap(custom);
  useEffect(() => {
    if (!wait) return;
    const f = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code !== 'Escape') patchSettings({ bindings: rebind(app.state.settings.bindings, wait, e.code) });
      setWait('');
    };
    window.addEventListener('keydown', f, true);
    return () => window.removeEventListener('keydown', f, true);
  }, [wait]);
  const K = ({ slot, label }: { slot: string; label: string }) => (
    <button
      className={'btn sm' + (wait === slot ? ' pri' : '')}
      style={{ minWidth: 86 }}
      aria-label={`${label}, key ${keyName(m[slot])}`}
      onClick={() => setWait(slot)}
    >
      {wait === slot ? 'Press a key' : keyName(m[slot])}
    </button>
  );
  return (
    <div className="col">
      <table className="tbl">
        <thead>
          <tr>
            <th>Control</th>
            <th>+</th>
            <th>−</th>
          </tr>
        </thead>
        <tbody>
          {CHANNELS.map(c => (
            <tr key={c.id}>
              <td>
                {c.name}{' '}
                <span className="muted small">
                  {c.plus.toLowerCase()} / {c.minus.toLowerCase()}
                </span>
              </td>
              <td>
                <K slot={c.id + '+'} label={c.name + ' ' + c.plus} />
              </td>
              <td>
                <K slot={c.id + '-'} label={c.name + ' ' + c.minus} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Btn v="sm" onClick={() => patchSettings({ bindings: {} })}>
        Restore default keys
      </Btn>
    </div>
  );
}
function PadEditor() {
  const custom = useStore(app, s => s.settings.padMap);
  const [pads, setPads] = useState<{ id: string; axes: number[]; buttons: number[] }[]>([]);
  const [wait, setWait] = useState('');
  const map: Record<string, number> = { ...DEFAULT_PAD, ...custom };
  useEffect(() => {
    let base: number[] | null = null;
    const t = setInterval(() => {
      const l = [...(navigator.getGamepads?.() ?? [])].filter(Boolean) as Gamepad[];
      setPads(l.map(p => ({ id: p.id, axes: [...p.axes], buttons: p.buttons.map(b => b.value) })));
      const p = l[0];
      if (wait && p) {
        base ??= [...p.axes];
        const full = !/[+-]$/.test(wait);
        const b = p.buttons.findIndex(x => x.value > 0.6);
        const a = p.axes.findIndex((x, i) => Math.abs(x - base![i]) > 0.6);
        if (!full && b >= 0) {
          patchSettings({ padMap: { ...app.state.settings.padMap, [wait]: b } });
          setWait('');
        } else if (a >= 0) {
          patchSettings({ padMap: { ...app.state.settings.padMap, [wait]: full ? a : 100 + a } });
          setWait('');
        }
      }
    }, 60);
    return () => clearInterval(t);
  }, [wait]);
  const S = ({ slot, label }: { slot: string; label: string }) => {
    const v = map[slot];
    return (
      <button className={'btn sm' + (wait === slot ? ' pri' : '')} disabled={!pads.length} aria-label={label} onClick={() => setWait(slot)}>
        {wait === slot
          ? 'Move it'
          : v === undefined || v < 0
            ? 'none'
            : /[+-]$/.test(slot)
              ? v >= 100
                ? `Axis ${v - 100}`
                : `Button ${v}`
              : `Axis ${v}`}
      </button>
    );
  };
  return (
    <div className="col">
      {pads.length ? (
        pads.map((p, i) => (
          <div key={i} className="note">
            <b>{p.id}</b>
            <div className="row wrap small num">
              {p.axes.map((a, k) => (
                <span key={k}>
                  axis {k}: {a.toFixed(2)}
                </span>
              ))}
            </div>
          </div>
        ))
      ) : (
        <div className="note">
          No gamepad or steering wheel found. Connect one and press any button on it. Devices that Windows shows as game controllers are
          read here; force feedback is not supported.
        </div>
      )}
      <table className="tbl">
        <thead>
          <tr>
            <th>Control</th>
            <th>Joystick</th>
            <th>+</th>
            <th>−</th>
            <th>Reverse</th>
          </tr>
        </thead>
        <tbody>
          {CHANNELS.map(c => (
            <tr key={c.id}>
              <td>{c.name}</td>
              <td>
                <S slot={c.id} label={c.name + ' stick'} />
              </td>
              <td>
                <S slot={c.id + '+'} label={c.name + ' plus'} />
              </td>
              <td>
                <S slot={c.id + '-'} label={c.name + ' minus'} />
              </td>
              <td>
                <input
                  type="checkbox"
                  aria-label={`Reverse ${c.name}`}
                  checked={!!map[c.id + '!']}
                  onChange={e => patchSettings({ padMap: { ...custom, [c.id + '!']: e.target.checked ? 1 : 0 } })}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Btn v="sm" onClick={() => patchSettings({ padMap: {} })}>
        Restore defaults
      </Btn>
    </div>
  );
}
function Secret({ name, label, hint }: { name: string; label: string; hint: string }) {
  const [has, set] = useState<boolean | null>(null);
  const [v, setV] = useState('');
  useEffect(() => {
    void window.desktop?.secret.has(name).then(set);
  }, [name]);
  const save = async () => {
    const ok = await window.desktop!.secret.set(name, v.trim());
    setV('');
    set(ok);
    say(ok ? `${label} saved` : 'Windows could not encrypt the key, so it was not saved.', ok ? 'info' : 'error');
  };
  return (
    <div className="col" style={{ gap: 5 }}>
      <span className="row between">
        <b>{label}</b>
        <span className="muted small">{has === null ? '' : has ? 'Stored, encrypted' : 'Not set'}</span>
      </span>
      <div className="row">
        <input
          className="in"
          type="password"
          autoComplete="off"
          aria-label={label}
          placeholder={has ? 'Enter a new key to replace it' : 'Paste the key'}
          value={v}
          onChange={e => setV(e.target.value)}
        />
        <Btn icon={<KeyRound size={14} />} disabled={!v.trim()} onClick={() => void save()}>
          Save
        </Btn>
        {has && (
          <Btn v="ghost" onClick={() => void window.desktop!.secret.del(name).then(() => set(false))}>
            Remove
          </Btn>
        )}
      </div>
      <span className="muted small">{hint}</span>
    </div>
  );
}
type Tab = 'general' | 'keys' | 'pad' | 'online' | 'about';
function SettingsBox({ start }: { start?: Tab }) {
  const [tab, setTab] = useState<Tab>(start ?? 'general');
  const s = useStore(app, x => x.settings);
  const [upd, setUpd] = useState('');
  return (
    <Modal title="Settings" wide={660} onClose={closeDialog}>
      <div className="col" style={{ gap: 16, minHeight: 380 }}>
        <Seg
          value={tab}
          options={[
            ['general', 'General'],
            ['keys', 'Keys'],
            ['pad', 'Gamepad'],
            ['online', 'Online services'],
            ['about', 'About'],
          ]}
          onChange={setTab}
        />
        {tab === 'general' && (
          <>
            <div className="row between">
              <span>Theme</span>
              <Seg
                value={s.theme}
                options={[
                  ['dark', 'Dark'],
                  ['light', 'Light'],
                ]}
                onChange={theme => patchSettings({ theme })}
              />
            </div>
            <div className="row between">
              <span>Language</span>
              <Seg
                value={s.language}
                options={[
                  ['auto', 'Same as the computer'],
                  ['pl', 'Polski'],
                  ['en', 'English'],
                ]}
                onChange={language => patchSettings({ language })}
              />
            </div>
            <div className="row between">
              <span>
                3D quality
                <span className="muted small" style={{ display: 'block' }}>
                  Automatic picks a level that suits the graphics card{refs.engine ? ` (${refs.engine.quality} now)` : ''}.
                </span>
              </span>
              <Seg
                value={s.quality}
                options={[
                  ['auto', 'Automatic'],
                  ['low', 'Low'],
                  ['medium', 'Medium'],
                  ['high', 'High'],
                ]}
                onChange={quality => patchSettings({ quality })}
              />
            </div>
            <Check
              label="Save automatically"
              hint="Changes are saved a moment after you make them. Earlier versions are kept."
              value={s.autosave}
              onChange={autosave => patchSettings({ autosave })}
            />
            <Check
              label="Ask before building"
              hint="When a description leaves the main choice open, the AI asks a few short questions first."
              value={s.ask}
              onChange={ask => patchSettings({ ask })}
            />
            <Check
              label="Animations"
              hint="Parts drop into place and finished models build themselves."
              value={s.motion}
              onChange={motion => patchSettings({ motion })}
            />
            <Check label="Sounds" value={s.sound} onChange={sound => patchSettings({ sound })} />
            <div>
              <Btn
                v="sm"
                onClick={() => patchSettings({ leftWidth: DEFAULTS.leftWidth, rightWidth: DEFAULTS.rightWidth, left: true, right: true })}
              >
                Reset panel layout
              </Btn>
            </div>
          </>
        )}
        {tab === 'keys' && <KeyEditor />}
        {tab === 'pad' && <PadEditor />}
        {tab === 'online' &&
          (window.desktop ? (
            <>
              <Secret
                name="anthropic"
                label="Anthropic API key"
                hint="Lets Claude plan models and answer in the Manager. Your description and a summary of the model are sent to Anthropic and billed to your account; with the default model Anthropic keeps requests for 30 days."
              />
              <div className="row between">
                <label className="row grow">
                  Model
                  <input
                    className="in"
                    aria-label="Claude model"
                    value={s.aiModel}
                    onChange={e => patchSettings({ aiModel: e.target.value.trim() })}
                  />
                </label>
                <Seg
                  value={s.aiEffort}
                  options={[
                    ['low', 'Quick'],
                    ['medium', 'Normal'],
                    ['high', 'Thorough'],
                  ]}
                  onChange={aiEffort => patchSettings({ aiEffort })}
                />
              </div>
              <Check label="Use Claude when a key is stored" value={s.useClaude} onChange={useClaude => patchSettings({ useClaude })} />
              <Secret
                name="rebrickable"
                label="Rebrickable API key"
                hint="Confirms part numbers, shows which colours a part was made in and finds sets newer than the list in the program."
              />
              <Secret
                name="bricklink"
                label="BrickLink API access"
                hint="Four values separated by spaces: consumer key, consumer secret, token, token secret. Used for current shop offers."
              />
            </>
          ) : (
            <div className="note">
              Online services need the desktop program, where keys are stored encrypted. Everything else works without them.
            </div>
          ))}
        {tab === 'about' && (
          <>
            <div>
              <b>{APP}</b> {window.desktop?.version ?? 'browser version'}
              <p className="soft" style={{ marginTop: 6 }}>
                {lib.rows.filter(r => !r.custom).length.toLocaleString('en')} parts from {lib.source || 'the LDraw parts library'}.
              </p>
            </div>
            <div className="note">
              Part shapes and names come from the LDraw Parts Library (ldraw.org), redistributable under the CC Attribution License 2.0.
              Connection data comes from the LDCad Shadow Library by Roland Melkert, licensed under CC BY-SA 4.0. LEGO® is a trademark of
              the LEGO Group, which does not sponsor, authorise or endorse this program.
            </div>
            <div className="note">
              Official sets and their parts lists come from the catalogue files of Rebrickable (rebrickable.com). Dimensions of real
              vehicles come from the pages named beside each vehicle.
            </div>
            {window.desktop && (
              <div className="row">
                <Btn
                  v="sm"
                  onClick={() => {
                    setUpd('Looking for updates');
                    void window
                      .desktop!.checkUpdate()
                      .then(r =>
                        setUpd(
                          r.state === 'available'
                            ? `Version ${r.version} is available and will be installed when you close the program.`
                            : r.state === 'current'
                              ? 'You have the newest version.'
                              : r.state === 'error'
                                ? `The update could not be read: ${r.error}`
                                : 'This copy has no update address. To update, run a newer installer; your projects stay.',
                        ),
                      );
                  }}
                >
                  Check for updates
                </Btn>
                <span className="soft small">{upd}</span>
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
function AddPart() {
  const [busy, setBusy] = useState(false);
  const pickFile = async () => {
    const f = await openFiles(['dat']);
    if (!f.length) return;
    setBusy(true);
    try {
      const { importPartFile } = await import('../partimport.ts');
      const d = await importPartFile(f);
      say(`Added ${d.name}. You find it under My parts.`);
      closeDialog();
    } catch (e) {
      say(`This part file cannot be used: ${(e as Error).message}`, 'error');
    }
    setBusy(false);
  };
  return (
    <Modal
      title="Add your own part"
      onClose={closeDialog}
      footer={
        <Btn v="pri" disabled={busy} onClick={() => void pickFile()}>
          {busy ? 'Reading' : 'Choose files'}
        </Btn>
      }
    >
      <div className="col soft">
        <p>Choose an LDraw part file (.dat). If it uses other files that are not included in it, select those at the same time.</p>
        <p>
          Studs and stud holes are recognised from the standard shapes. The part is marked as your own and is never counted as a verified
          part.
        </p>
      </div>
    </Modal>
  );
}
export function Dialogs() {
  const d = useStore(app, s => s.dialog);
  if (!d) return null;
  switch (d.kind) {
    case 'confirm':
      return <Confirm d={d.data} />;
    case 'prompt':
      return <Prompt d={d.data} />;
    case 'shortcuts':
      return <Shortcuts />;
    case 'history':
      return <HistoryBox key={d.data} id={d.data} />;
    case 'settings':
      return <SettingsBox start={d.data} />;
    case 'addpart':
      return <AddPart />;
    case 'part':
      return <PartCard key={d.data.id} id={d.data.id} color={d.data.color} />;
    case 'find':
      return <Find start={d.data} />;
    case 'explain':
      return <Explain />;
    default:
      return null;
  }
}
