/** Find: official sets with their parts lists, real vehicles with their dimensions, and constructions to use again. */
import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Boxes,
  CircleCheck,
  CircleX,
  Download,
  ExternalLink,
  FolderOpen,
  FolderPlus,
  Globe,
  Hammer,
  Info,
  Pencil,
  Plus,
  Save,
  Scale,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { compare, mid, scaled, searchVehicles, span, vehicle, type Vehicle } from '../../core/ai/vehicles.ts';
import { planOffline } from '../../core/ai/plan.ts';
import { findNotes } from '../../core/brain/brain.ts';
import { compatibility, type Compat } from '../../core/library/compat.ts';
import type { Parts } from '../../core/library/constructions.ts';
import { placed } from '../../core/model/model.ts';
import { coverage, type Lot, type SetFilter, type SetInfo } from '../../core/sets/sets.ts';
import { count } from '../../core/text.ts';
import { colorInfo } from '../../render/colors.ts';
import { startNew } from '../ai.ts';
import { app, ask, askText, closeDialog, lib, model, refs, say } from '../studio.ts';
import {
  discard,
  exportConstructions,
  findConstructions,
  importConstructions,
  insert,
  keepSelection,
  openAsProject,
  openShelf,
  rename,
  shelf,
  templatePicture,
  type Entry,
} from '../library.ts';
import { allNotes } from '../notes.ts';
import { buildFromParts, compareSet, designLike, fetchLots, layOutSet, lookOnline, models, openBuilt, openSetFile, sets } from '../sets.ts';
import { isKind, SET_KINDS, type SetKind } from '../../core/sets/kinds.ts';
import { instructions } from '../panels/Kit.tsx';
import { useStore } from '../store.ts';
import { locale, tr } from '../i18n/i18n.ts';
import { Btn, Modal, Seg } from './kit.tsx';
import { Knowledge } from './Knowledge.tsx';

export type FindTab = 'sets' | 'vehicles' | 'constructions' | 'knowledge';
export interface FindStart {
  tab?: FindTab;
  q?: string;
  /** opens straight on this one */ pick?: string;
  /** only sets that have this part */ part?: { part: string; name: string };
  /** what is chosen takes the place of these parts of the open model */ instead?: { name: string; parts: number[] };
}
const n = (v: number) => v.toLocaleString('en');
const short = (num: string) => num.replace(/-1$/, '');
const fail = (e: unknown) => say((e as Error).message, 'error');

export function Find({ start }: { start?: FindStart }) {
  const [tab, setTab] = useState<FindTab>(start?.tab ?? 'sets');
  const [q, setQ] = useState(start?.q ?? '');
  const late = useDeferredValue(q);
  const project = useStore(app, s => s.project);
  return (
    <Modal title="Find" wide={980} onClose={closeDialog}>
      <div className="row wrap" style={{ gap: 10, marginBottom: 12 }}>
        <Seg
          value={tab}
          options={[
            ['sets', 'Official sets'],
            ['vehicles', 'Real vehicles'],
            ['constructions', 'Constructions'],
            ['knowledge', 'Knowledge'],
          ]}
          onChange={setTab}
        />
        <div className="search grow" style={{ minWidth: 220 }}>
          <Search size={15} />
          <input
            className="in"
            data-autofocus
            aria-label="Search"
            placeholder={
              tab === 'sets'
                ? 'Set number, name, subject, year or element number'
                : tab === 'vehicles'
                  ? 'Make, model or year'
                  : tab === 'knowledge'
                    ? 'Differential, worm gear, wheel, balance'
                    : 'Suspension, chassis, gears or your own'
            }
            value={q}
            onChange={e => setQ(e.target.value)}
          />
        </div>
      </div>
      {tab === 'sets' ? (
        <Sets
          q={late}
          setQ={setQ}
          part={start?.part}
          pick={start?.tab === 'sets' ? start.pick : undefined}
          project={!!project}
          go={setTab}
        />
      ) : tab === 'vehicles' ? (
        <Vehicles
          q={late}
          pick={start?.tab === 'vehicles' ? start.pick : undefined}
          go={setTab}
          toSet={s => {
            setTab('sets');
            setQ(short(s.num));
          }}
        />
      ) : tab === 'knowledge' ? (
        <Knowledge q={late} pick={start?.tab === 'knowledge' ? start.pick : undefined} />
      ) : (
        <Constructions q={late} pick={start?.pick} instead={start?.instead} project={!!project} go={setTab} />
      )}
    </Modal>
  );
}
function Row({ on, onClick, children, id }: { on: boolean; onClick: () => void; children: ReactNode; id?: string }) {
  return (
    <button className={'hit' + (on ? ' on' : '')} aria-pressed={on} onClick={onClick} data-id={id}>
      {children}
    </button>
  );
}
/** when nothing fits here: how much there is on the other tabs, one click away */
function Elsewhere({ q, here, go }: { q: string; here: FindTab; go: (t: FindTab) => void }) {
  const [ready, setReady] = useState(sets.rows.length > 0);
  useEffect(() => {
    if (!ready) void sets.open().then(() => setReady(true), fail);
  }, [ready]);
  const all: [FindTab, string, number][] = [
    ['sets', 'Official sets', ready ? sets.search(q).length : 0],
    ['vehicles', 'Real vehicles', searchVehicles(q).length],
    ['constructions', 'Constructions', findConstructions(q).length],
    ['knowledge', 'Knowledge', findNotes(q, allNotes(), tr).length],
  ];
  const l = all.filter(([t, , k]) => t !== here && k);
  if (!q.trim() || !l.length) return null;
  return (
    <div className="row wrap" style={{ gap: 8, marginTop: 10 }} data-testid="elsewhere">
      <span className="soft small">It is found here:</span>
      {l.map(([t, name, k]) => (
        <Btn key={t} v="sm" onClick={() => go(t)}>
          <span>{name}</span> <span className="muted num">{k}</span>
        </Btn>
      ))}
    </div>
  );
}
/** runs one thing at a time and says when it went wrong */
function useBusy() {
  const [busy, set] = useState('');
  const run = (name: string, f: () => Promise<unknown>) => () => {
    if (busy) return;
    set(name);
    void f()
      .catch(fail)
      .finally(() => set(''));
  };
  return [busy, run] as const;
}

// ---- sets ---------------------------------------------------------------------
function Sets({
  q,
  setQ,
  pick,
  part,
  project,
  go,
}: {
  q: string;
  setQ: (q: string) => void;
  pick?: string;
  part?: { part: string; name: string };
  project: boolean;
  go: (t: FindTab) => void;
}) {
  const [ready, setReady] = useState(sets.rows.length > 0),
    [error, setError] = useState(''),
    [cur, setCur] = useState<string | undefined>(pick),
    [far, setFar] = useState<{ q: string; sets: SetInfo[]; error?: string } | null>(null),
    [key, setKey] = useState<boolean | null>(null);
  const [f, setF] = useState<{ line: string; kind: string; built: boolean; from: string; to: string }>(() => ({
    line: app.state.settings.technic || app.state.technic ? 'Technic' : '',
    built: false,
    kind: '',
    from: '',
    to: '',
  }));
  const [of, setOf] = useState<Of | null>(part ? { ...part, code: part.part } : null),
    [have, setHave] = useState<{ of: Of; sets: { set: SetInfo; qty: number }[] } | null>(null),
    [far2, setFar2] = useState(0);
  const [built, setBuilt] = useState(models.count);
  const [busy, run] = useBusy();
  useEffect(() => {
    void sets.open().then(
      () => setReady(true),
      e => setError((e as Error).message),
    );
    void models.open().then(() => setBuilt(models.count), fail);
    void window.desktop?.secret.has('rebrickable').then(setKey);
  }, []);
  // six or seven digits can be the number of one part in one colour, as it stands in instructions
  useEffect(() => {
    const m = /^\s*(\d{6,7})\s*$/.exec(q);
    if (!m) return;
    let on = true;
    sets.element(+m[1]).then(
      e => {
        if (!on || !e) return;
        const name = lib.byId.get(e.part)?.name.replace(/\s+/g, ' ');
        setOf({ num: e.num, part: e.part, name: name ?? e.num, colorName: e.colorName, color: e.color, code: m[1] });
      },
      () => {},
    );
    return () => {
      on = false;
      setOf(null);
    };
  }, [q]);
  useEffect(() => {
    if (!of) return;
    let on = true;
    setFar2(0);
    sets.setsWith(of, v => on && setFar2(v)).then(l => on && setHave({ of, sets: l }), fail);
    return () => {
      on = false;
    };
  }, [of]);
  const filter = useMemo(
    () => ({
      line: f.line || undefined,
      kind: (f.kind || undefined) as SetKind | undefined,
      from: +f.from || undefined,
      to: +f.to || undefined,
      only: f.built ? (num: string) => models.has(num) : undefined,
    }),
    [f],
  );
  const typed = !!q.trim() || !!f.kind || !!f.from || !!f.to || f.built;
  const qty = useMemo(() => new Map(of && have?.of === of ? have.sets.map(h => [h.set.num, h.qty]) : []), [of, have]);
  const near = useMemo(() => {
    if (!ready || (!typed && !of)) return [];
    if (!of) return sets.search(q, 200, filter);
    // a part was asked for: the sets that hold it, and a set that goes by the same number
    const l = (have?.of === of ? have.sets : []).map(h => h.set).filter(s => inside(s, filter));
    const typedCode = of.code === q.trim();
    if (!typedCode && q.trim()) {
      const some = new Set(sets.search(q, 1e6, filter));
      return l.filter(s => some.has(s));
    }
    const named = typedCode ? sets.search(q).filter(s => s.num.replace(/-\d+$/, '') === q.trim()) : [];
    return [...named, ...l.filter(s => !named.includes(s))];
  }, [q, ready, filter, typed, of, have]);
  const list = far && far.q === q ? [...far.sets.filter(s => !sets.get(s.num)), ...near] : near;
  const shown = list.find(s => s.num === cur) ?? list[0];
  if (error) return <div className="note bad">{error}</div>;
  if (!ready) return <div className="note">Opening the list of sets</div>;
  const date = new Date(sets.date).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' });
  const later = window.desktop ? (
    key ? (
      <Btn
        v="sm"
        icon={<Globe size={14} />}
        disabled={!!busy || !q.trim()}
        onClick={run('online', async () => {
          const r = await lookOnline(q);
          setFar({ q, ...r });
          if (r.error) throw new Error(r.error);
          if (!r.sets.length) say('Rebrickable knows no such set', 'warn');
        })}
      >
        {busy ? 'Looking' : 'Look at Rebrickable'}
      </Btn>
    ) : (
      <span className="muted small">Newer sets: save a Rebrickable key in Settings, Online services.</span>
    )
  ) : (
    <span className="muted small">Newer sets can be looked up in the Windows program with a Rebrickable key.</span>
  );
  const filters = (
    <div className="filters" data-testid="set-filters">
      <select className="in sm" aria-label="Product line" value={f.line} onChange={e => setF({ ...f, line: e.target.value })}>
        <option value="">All product lines</option>
        <option value="Technic">LEGO Technic</option>
      </select>
      <select className="in sm" aria-label="Kind of set" value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}>
        <option value="">Every kind</option>
        {SET_KINDS.map(([k, name]) => (
          <option key={k} value={k}>
            {name}
          </option>
        ))}
      </select>
      {(['from', 'to'] as const).map(k => (
        <input
          key={k}
          className="in sm num"
          style={{ width: 92 }}
          inputMode="numeric"
          aria-label={k === 'from' ? 'From the year' : 'To the year'}
          placeholder={k === 'from' ? 'From year' : 'To year'}
          value={f[k]}
          onChange={e => setF({ ...f, [k]: e.target.value.replace(/\D/g, '').slice(0, 4) })}
        />
      ))}
      {built > 0 && (
        <label className="row small" style={{ gap: 6 }}>
          <input type="checkbox" checked={f.built} onChange={e => setF({ ...f, built: e.target.checked })} />
          <span>{`With a finished model (${n(built)})`}</span>
        </label>
      )}
      {of && (
        <span className="chip on" data-testid="with-part">
          {of.color !== undefined && <i className="dotc" style={{ background: colorInfo(of.color).hex }} />}
          <span>With the part:</span> <span>{of.name}</span>
          {of.colorName && <span>{of.colorName}</span>}
          <button aria-label="Show all sets again" className="x" onClick={() => (setOf(null), of.code === q.trim() && setQ(''))}>
            <X size={13} />
          </button>
        </span>
      )}
    </div>
  );
  if (!typed && !of)
    return (
      <div className="col" style={{ gap: 12, minHeight: 300 }}>
        {filters}
        <p className="soft">
          {n(sets.rows.length)} sets with the parts they contain, as listed by Rebrickable on {date}.
        </p>
        <div className="row wrap" style={{ gap: 6 }}>
          {['42115', 'Bugatti Chiron', 'Technic excavator', 'Porsche 911', 'Millennium Falcon', 'Fire station', 'Mobile crane 2020'].map(
            x => (
              <button key={x} className="chip" onClick={() => setQ(tr(x))}>
                {x}
              </button>
            ),
          )}
        </div>
        <div>{later}</div>
      </div>
    );
  if (of && have?.of !== of)
    return (
      <div className="col" style={{ gap: 12, minHeight: 300 }}>
        {filters}
        <div className="note">{`Looking through the parts lists: ${Math.round(far2 * 100)}%`}</div>
      </div>
    );
  if (!list.length)
    return (
      <div className="col" style={{ gap: 12, minHeight: 300 }}>
        {filters}
        <div className="note">
          No set in the list matches. The list ends on {date}, so a newer set is not in it. A number that is not listed is not made up here.
        </div>
        <Elsewhere q={q} here="sets" go={go} />
        <div>{later}</div>
      </div>
    );
  return (
    <>
      <div style={{ marginBottom: 10 }}>{filters}</div>
      <div className="find">
        <div className="hits" role="group" aria-label="Sets found">
          {list.map(s => (
            <Row key={s.num} id={s.num} on={s === shown} onClick={() => setCur(s.num)}>
              <b translate="no">{s.name}</b>
              <span className="muted small">
                <span className="num" translate="no">
                  {short(s.num)}
                </span>
                {' · '}
                <span translate="no">{s.year}</span>
                {' · '}
                <span translate="no">{s.theme}</span>
                {' · '}
                {s.parts ? count(s.parts, 'part') : 'several sets in one'}
                {built > 0 && models.has(s.num) && (
                  <>
                    {' · '}
                    <span>finished model</span>
                  </>
                )}
                {qty.has(s.num) && (
                  <>
                    {' · '}
                    <span>{`${n(qty.get(s.num)!)} of this part`}</span>
                  </>
                )}
              </span>
            </Row>
          ))}
          <div style={{ padding: 10 }}>{later}</div>
        </div>
        {shown && <SetBox key={shown.num} s={shown} project={project} date={date} />}
      </div>
    </>
  );
}
/** the part whose sets are listed */
interface Of {
  part?: string;
  num?: string;
  name: string;
  colorName?: string;
  color?: number;
  /** what was typed to get here */ code: string;
}
const inside = (s: SetInfo, f: SetFilter) =>
  (!f.only || f.only(s.num)) &&
  (!f.line || s.path.startsWith(f.line)) &&
  s.year >= (f.from ?? 0) &&
  s.year <= (f.to ?? 9999) &&
  (!f.kind || isKind(s, f.kind));
function SetBox({ s, project, date }: { s: SetInfo; project: boolean; date: string }) {
  const [lots, setLots] = useState<Lot[] | null>(null),
    [error, setError] = useState(''),
    [all, setAll] = useState(false),
    [match, setMatch] = useState<Awaited<ReturnType<typeof compareSet>> | null>(null);
  const [busy, run] = useBusy();
  useEffect(() => {
    let on = true;
    fetchLots(s).then(
      l => on && setLots(l),
      e => on && setError((e as Error).message),
    );
    return () => {
      on = false;
    };
  }, [s]);
  const plan = useMemo(() => planOffline(s.name), [s]);
  const kind = plan.real ? 'real' : plan.kind === 'sculpture' ? '' : 'kind';
  const c = lots?.length ? coverage(lots) : null;
  const list = useMemo(() => (lots ?? []).filter(l => !l.spare).sort((a, b) => b.qty - a.qty), [lots]);
  // the model on the box first, then what else can be built from the set
  const built = [...models.of(s.num)].sort((a, b) => +!!a.title - +!!b.title);
  return (
    <div className="detail" data-testid="set">
      <h3 translate="no">{s.name}</h3>
      <div className="kv small">
        <span>Set number</span>
        <span translate="no">{short(s.num)}</span>
        <span>Year</span>
        <span translate="no">{s.year}</span>
        <span>Product line</span>
        <span translate="no">{s.path}</span>
        <span>Parts</span>
        <span>{n(s.parts || (c?.total ?? 0))}</span>
      </div>
      {error ? (
        <div className="note bad">{error}</div>
      ) : !lots ? (
        <div className="note">Reading the parts list</div>
      ) : !c ? (
        <div className="note">Rebrickable had no parts list for this set on {date}.</div>
      ) : (
        <>
          <div className={'note' + (c.missing ? '' : ' ok')}>
            {c.missing
              ? `${n(c.total - c.missing)} of ${n(c.total)} parts are in this program.`
              : `All ${n(c.total)} parts are in this program.`}{' '}
            {c.missing > 0 && `${n(c.missing)} are not in the parts database and are left out.`}{' '}
            {c.plain > 0 && `${n(c.plain)} are shown without their print.`}{' '}
            {c.mould > 0 && `${n(c.mould)} are shown in another version of the same part.`}{' '}
            {c.tinted > 0 && `${n(c.tinted)} are shown in the closest colour.`}
          </div>
          {built.length > 0 && (
            <div className="built" data-testid="built">
              {built.map((m, i) => (
                <div key={m.file} className="row" style={{ gap: 10 }}>
                  <Btn
                    v={i ? 'sm' : 'pri'}
                    icon={<Boxes size={15} />}
                    disabled={!!busy}
                    onClick={run(m.file, async () => {
                      await openBuilt(s, m);
                      closeDialog();
                    })}
                  >
                    {busy === m.file ? 'Opening' : m.title ? 'Open this model' : 'Open the finished model'}
                  </Btn>
                  <span className="small grow">
                    {m.title && (
                      <b translate="no" style={{ marginRight: 6 }}>
                        {m.title}
                      </b>
                    )}
                    <span>{`${n(m.used)} of the ${n(m.total)} parts of the set`}</span>
                    {m.used < m.total && <span>{` (${Math.floor((m.used / m.total) * 100)}%)`}</span>}
                    <br />
                    <span className="muted">
                      <span>Built by:</span>{' '}
                      <span translate="no">
                        {m.by.join(', ')}, {m.licence}
                      </span>
                    </span>
                  </span>
                </div>
              ))}
              <p className="muted small" style={{ margin: 0 }}>
                Digital models from the LDraw Official Model Repository, made by builders after the instructions. They are not files of the
                LEGO Group. Every part stands where the builder put it; hoses, cables and stickers can be missing.
              </p>
            </div>
          )}
          <div className="row wrap" style={{ gap: 8 }}>
            <Btn
              v={built.length ? undefined : 'pri'}
              icon={<Hammer size={15} />}
              disabled={!!busy}
              onClick={run('parts', async () => {
                await buildFromParts(s);
                closeDialog();
              })}
            >
              Build it from its parts
            </Btn>
            <Btn
              icon={<FolderOpen size={15} />}
              disabled={!!busy}
              onClick={run('file', async () => {
                if (await openSetFile(s)) closeDialog();
              })}
            >
              Open a model from a file
            </Btn>
            <Btn
              icon={<Boxes size={15} />}
              disabled={!!busy}
              onClick={run('lay', async () => {
                await layOutSet(s);
                closeDialog();
              })}
            >
              {busy === 'lay' ? 'Laying out' : 'Lay out all parts'}
            </Btn>
            {kind && (
              <Btn
                icon={<Sparkles size={15} />}
                disabled={!!busy}
                onClick={run('ai', async () => {
                  closeDialog();
                  await designLike(s, plan.real?.name ?? s.name);
                })}
              >
                {kind === 'real' ? 'Design a model of this vehicle' : 'Design a model of this kind'}
              </Btn>
            )}
            {project && model.bricks.size > 0 && (
              <Btn icon={<Scale size={15} />} disabled={!!busy} onClick={run('match', async () => setMatch(await compareSet(s)))}>
                Compare with my model
              </Btn>
            )}
          </div>
          {match && (
            <div className={'note' + (match.exact === match.total ? ' ok' : '')} data-testid="match">
              {`Of the ${n(match.total)} parts in your model, this set has ${n(match.exact)} in the right colour and ${n(match.shape)} in any colour.`}{' '}
              {match.lack.length > 0 && 'Missing most:'}{' '}
              {match.lack.slice(0, 4).map(([p, k], i) => (
                <span key={p}>
                  {i > 0 && ', '}
                  {k}× <span>{lib.byId.get(p)?.name.replace(/\s+/g, ' ') ?? p}</span>
                </span>
              ))}
            </div>
          )}
          <p className="muted small">
            <span>{s.online ? 'Parts list from Rebrickable, read just now.' : `Parts list from Rebrickable, as of ${date}.`}</span>{' '}
            <span>{'It says which parts the set holds, not how they go together.'}</span>{' '}
            {!built.length && (
              <span>
                {
                  'The program has no 3D file of the finished set. To get the model, open a file that somebody built in Studio or another LDraw program (.io, .ldr, .mpd) and see how complete it is, or build it here part by part after the instructions.'
                }{' '}
              </span>
            )}
            <span>{'A model of the same kind designed by the program is its own work, not a copy.'}</span>
          </p>
          <div className="row wrap" style={{ gap: 8 }}>
            <a className="btn sm" href={instructions(s.num)} target="_blank" rel="noreferrer">
              <ExternalLink size={13} />
              Building instructions at LEGO
            </a>
            <a className="btn sm" href={`https://rebrickable.com/sets/${encodeURIComponent(s.num)}/`} target="_blank" rel="noreferrer">
              <ExternalLink size={13} />
              Photos at Rebrickable
            </a>
            <a
              className="btn sm"
              href={`https://www.bricklink.com/v2/catalog/catalogitem.page?S=${encodeURIComponent(s.num)}`}
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLink size={13} />
              BrickLink
            </a>
          </div>
          <table className="lots">
            <tbody>
              {(all ? list : list.slice(0, 40)).map((l, i) => (
                <tr key={i} className={l.part ? '' : 'off'}>
                  <td className="num">{n(l.qty)}×</td>
                  <td>
                    <i
                      className="dotc"
                      style={{ background: colorInfo(l.color).hex }}
                      title={(l.exact ? '' : tr('Closest colour to') + ' ') + l.colorName}
                    />
                  </td>
                  <td>
                    {l.part ? (
                      <button className="link" onClick={() => app.set({ dialog: { kind: 'part', data: { id: l.part, color: l.color } } })}>
                        {(lib.byId.get(l.part)?.name || l.name || l.num).replace(/\s+/g, ' ')}
                      </button>
                    ) : (
                      (l.name || l.num).replace(/\s+/g, ' ')
                    )}
                  </td>
                  <td className="muted small">{['', 'without print', 'another version', 'not in the database'][l.how]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!all && list.length > 40 && (
            <Btn v="sm" onClick={() => setAll(true)}>
              {`Show all ${n(list.length)} kinds`}
            </Btn>
          )}
        </>
      )}
    </div>
  );
}

// ---- vehicles -----------------------------------------------------------------
const DRIVE = { rear: 'Rear wheels', front: 'Front wheels', all: 'All four wheels' };
function Vehicles({ q, pick, toSet, go }: { q: string; pick?: string; toSet: (s: SetInfo) => void; go: (t: FindTab) => void }) {
  const [cur, setCur] = useState(pick);
  const list = useMemo(() => {
    const l = searchVehicles(q);
    const p = pick && vehicle(pick);
    return p && !l.includes(p) && !q.trim() ? [p, ...l] : l;
  }, [q, pick]);
  const shown = list.find(v => v.id === cur) ?? list[0];
  if (!list.length)
    return (
      <div className="col" style={{ gap: 12 }}>
        <div className="note" style={{ minHeight: 60 }}>
          No verified dimensions for this vehicle. Only vehicles whose dimensions were read from a named source are listed. You can still
          describe any car on the start page.
        </div>
        <Elsewhere q={q} here="vehicles" go={go} />
      </div>
    );
  return (
    <div className="find">
      <div className="hits" role="group" aria-label="Vehicles found">
        {list.map(v => (
          <Row key={v.id} id={v.id} on={v === shown} onClick={() => setCur(v.id)}>
            <b>{v.name}</b>
            <span className="muted small" translate="no">
              {v.years}
            </span>
          </Row>
        ))}
      </div>
      <VehicleBox key={shown.id} v={shown} toSet={toSet} />
    </div>
  );
}
function VehicleBox({ v, toSet }: { v: Vehicle; toSet: (s: SetInfo) => void }) {
  const usual = planOffline(v.name).features.includes('independent');
  const [high, setHigh] = useState(usual),
    [official, setOfficial] = useState<SetInfo[]>([]);
  useEffect(() => {
    let on = true;
    void sets.open().then(
      () => on && setOfficial(sets.search(v.name.replace(/\(.*?\)/g, ' '), 5)),
      () => {},
    );
    return () => {
      on = false;
    };
  }, [v]);
  const s = scaled(v, high),
    c = compare(v, high);
  const build = async () => {
    closeDialog();
    await startNew(v.name + (high && !usual ? ' with independent suspension and four-wheel drive' : ''));
  };
  return (
    <div className="detail" data-testid="vehicle">
      <h3>{v.name}</h3>
      <div className="kv small">
        <span>Built</span>
        <span translate="no">{v.years}</span>
        <span>Drives</span>
        <span>{DRIVE[v.drive[0]]}</span>
        <span>Wheelbase</span>
        <span>{n(v.wheelbase)} mm</span>
      </div>
      <Seg
        value={high ? 'high' : 'low'}
        options={[
          ['low', 'Low chassis'],
          ['high', 'Suspension on every wheel'],
        ]}
        onChange={x => setHigh(x === 'high')}
      />
      <table className="lots sizes">
        <thead>
          <tr>
            <th />
            <th>Original</th>
            <th>{`At 1:${s.scale.toFixed(1)}`}</th>
            <th>Model</th>
          </tr>
        </thead>
        <tbody>
          {(
            [
              ['Length', v.length, c.real.length, c.model.length],
              ['Width', v.width, c.real.width, c.model.width],
              ['Height', v.height, c.real.height, c.model.height],
            ] as const
          ).map(([t, o, r, m]) => (
            <tr key={t}>
              <td>{t}</td>
              <td className="num" title={span(o)}>
                {n(Math.round(mid(o)))} mm
              </td>
              <td className="num">{r} cm</td>
              <td className={'num' + (Math.abs(m - r) / r > 0.15 ? ' far' : '')}>{m} cm</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small">
        The wheels stand on a tested chassis, which sets the scale and the width. The model is the program’s own design in the proportions
        of the original, without badges, and not an official set.
      </p>
      <div className="row wrap" style={{ gap: 8 }}>
        <Btn v="pri" icon={<Sparkles size={15} />} onClick={() => void build().catch(fail)}>
          Build it
        </Btn>
        <a className="btn" href={v.source} target="_blank" rel="noreferrer">
          <ExternalLink size={14} />
          Source of the dimensions
        </a>
      </div>
      {official.length > 0 && (
        <div className="col" style={{ gap: 6 }}>
          <b className="small">Official sets with this name</b>
          <div className="row wrap" style={{ gap: 6 }}>
            {official.map(o => (
              <button key={o.num} className="chip" onClick={() => toSet(o)}>
                <span translate="no">
                  {short(o.num)} {o.name}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ---- constructions ------------------------------------------------------------
function Constructions({
  q,
  pick,
  instead,
  project,
  go,
}: {
  q: string;
  pick?: string;
  instead?: FindStart['instead'];
  project: boolean;
  go: (t: FindTab) => void;
}) {
  const own = useStore(shelf, s => s.list);
  const [cur, setCur] = useState(pick ?? '');
  const [busy, run] = useBusy();
  useEffect(() => void openShelf().catch(fail), []);
  const picked = refs.editor?.st.state.selection.size ?? 0;
  // the shelf is read inside, so its list is what the result depends on
  const list = useMemo(() => findConstructions(q), [q, own]);
  const shown = list.find(e => e.id === cur) ?? list[0];
  const save = async (all: boolean) => {
    const c = await keepSelection(all);
    app.set({ dialog: { kind: 'find', data: { tab: 'constructions', pick: c?.id } } });
  };
  const kinds = [...new Set(list.map(e => e.kind))];
  return (
    <>
      <div className="row wrap" style={{ gap: 8, marginBottom: 12 }}>
        {project && picked > 0 && (
          <Btn v="sm" icon={<Save size={14} />} onClick={() => void save(false).catch(fail)}>
            {`Save the selection (${count(picked, 'part')})`}
          </Btn>
        )}
        {project && model.bricks.size > 0 && (
          <Btn v="sm" icon={<Save size={14} />} onClick={() => void save(true).catch(fail)}>
            Save the whole model
          </Btn>
        )}
        <Btn v="sm" icon={<Upload size={14} />} onClick={() => void importConstructions()}>
          Import
        </Btn>
        {own.length > 0 && (
          <Btn v="sm" icon={<Download size={14} />} onClick={() => void exportConstructions(own).catch(fail)}>
            Export mine
          </Btn>
        )}
      </div>
      {!list.length ? (
        <>
          <div className="note">No construction matches.</div>
          <Elsewhere q={q} here="constructions" go={go} />
        </>
      ) : (
        <div className="find">
          <div className="hits" role="group" aria-label="Constructions found">
            {kinds.map(k => (
              <div key={k}>
                <div className="muted small head">{k}</div>
                {list
                  .filter(e => e.kind === k)
                  .map(e => (
                    <Row key={e.id} id={e.id} on={e === shown} onClick={() => setCur(e.id)}>
                      {e.own ? <b translate="no">{e.name}</b> : <b>{e.name}</b>}
                    </Row>
                  ))}
              </div>
            ))}
          </div>
          {shown && <ConstructionBox key={shown.id} e={shown} project={project} busy={busy} run={run} instead={instead} />}
        </div>
      )}
    </>
  );
}
function ConstructionBox({
  e,
  project,
  busy,
  run,
  instead,
}: {
  e: Entry;
  instead?: FindStart['instead'];
  project: boolean;
  busy: string;
  run: (name: string, f: () => Promise<unknown>) => () => void;
}) {
  const [pic, setPic] = useState(e.own?.thumb),
    [mass, setMass] = useState(0);
  const [p, setP] = useState<Parts | null>(null),
    [fit, setFit] = useState<Compat[]>([]);
  useEffect(() => {
    let on = true;
    if (!e.own) void templatePicture(e.id).then(u => on && setPic(u));
    void (async () => {
      const p = await e.parts();
      await lib.ensure(p.bricks.map(b => b.part));
      if (!on) return;
      setP(p);
      setMass(p.bricks.reduce((s, b) => s + (lib.get(b.part)?.mass ?? 0), 0));
      if (!project) return;
      const out = new Set(instead?.parts);
      const into = {
        placed: placed(
          [...model.bricks.values()].filter(b => !out.has(b.id)),
          lib,
        ),
        controls: model.controls.filter(c => !out.has(c.brick)),
        technic: model.technic,
      };
      setFit(compatibility(p, into, lib));
    })().catch(fail);
    return () => {
      on = false;
    };
  }, [e]);
  const own = e.own;
  return (
    <div className="detail" data-testid="construction">
      {own ? <h3 translate="no">{e.name}</h3> : <h3>{e.name}</h3>}
      <div className="shot">{pic && <img src={pic} alt="" draggable={false} />}</div>
      {e.about && <p className="soft">{e.about}</p>}
      <div className="kv small">
        <span>Parts</span>
        <span>{p && n(p.bricks.length)}</span>
        <span>Weight</span>
        <span>{mass ? `${n(Math.round(mass))} g` : ''}</span>
        {p && p.controls.length > 0 && (
          <>
            <span>Controls</span>
            <span>{[...new Set(p.controls.map(c => c.name))].join(', ')}</span>
          </>
        )}
      </div>
      {project && fit.length > 0 && (
        <div className="col compat" data-testid="compat">
          <b>Will it work in this model?</b>
          {fit.map(f => (
            <div key={f.id} className={'row small ' + f.verdict} data-check={f.id} style={{ alignItems: 'flex-start' }}>
              {f.verdict === 'ok' ? <CircleCheck size={15} /> : f.verdict === 'note' ? <Info size={15} /> : <CircleX size={15} />}
              <span>{f.text}</span>
            </div>
          ))}
        </div>
      )}
      <div className="row wrap" style={{ gap: 8 }}>
        {project && (
          <Btn
            v="pri"
            icon={<Plus size={15} />}
            disabled={!!busy}
            onClick={run('insert', async () => {
              closeDialog();
              const parts = await e.parts();
              if (instead) model.remove(instead.parts);
              await insert(parts);
            })}
          >
            {instead ? `Put it in place of: ${instead.name}` : 'Add to this model'}
          </Btn>
        )}
        <Btn
          v={project ? '' : 'pri'}
          icon={<FolderPlus size={15} />}
          disabled={!!busy}
          onClick={run('open', async () => {
            await openAsProject(own ? e.name : tr(e.name), await e.parts());
            closeDialog();
          })}
        >
          Open as a new project
        </Btn>
        {own && (
          <>
            <Btn
              icon={<Pencil size={14} />}
              onClick={() =>
                void askText('Rename construction', own.name, 'Rename')
                  .then(x => (x?.trim() ? rename(own, x) : undefined))
                  .then(() => app.set({ dialog: { kind: 'find', data: { tab: 'constructions' } } }))
                  .catch(fail)
              }
            >
              Rename
            </Btn>
            <Btn icon={<Download size={14} />} onClick={() => void exportConstructions([own]).catch(fail)}>
              Export
            </Btn>
            <Btn
              icon={<Trash2 size={14} />}
              onClick={() =>
                void ask('Delete construction?', `“${own.name}” will be deleted. Projects that use it keep their parts.`, 'Delete', true)
                  .then(ok => (ok ? discard(own) : undefined))
                  .then(() => app.set({ dialog: { kind: 'find', data: { tab: 'constructions' } } }))
                  .catch(fail)
              }
            >
              Delete
            </Btn>
          </>
        )}
      </div>
    </div>
  );
}
