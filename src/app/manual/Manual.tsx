/** Manual screen: step-by-step building in 3D, the parts list, what it costs, and exports. */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  FileSpreadsheet,
  FileText,
  Hammer,
  LoaderCircle,
  Pause,
  Play as PlayIcon,
  RefreshCw,
  Search,
  ShoppingCart,
  Sparkles,
  SkipBack,
  Table2,
} from 'lucide-react';
import { app, APP, dialog, lib, model, onModelChange, patchSettings, refs, say, thumbs } from '../studio.ts';
import { useStore } from '../store.ts';
import { CoreClient } from '../core.ts';
import { requests } from '../requests.ts';
import { fetchOffers, loadPrices, prices, setOwn, stopOffers } from '../prices.ts';
import { check, runCheck } from '../check.ts';
import { saveFile } from '../storage.ts';
import { tr } from '../i18n/i18n.ts';
import { click } from '../editor/sound.ts';
import { Bar, Btn, IB, Seg, tip } from '../ui/kit.tsx';
import { colorInfo } from '../../render/colors.ts';
import { autoStep, visible, type Manual as Plan } from '../../core/instructions/steps.ts';
import { costs, csv, partsList, SOURCE, table, type Lot } from '../../core/pricing/bom.ts';
import { estimate, money, RATE, type Currency } from '../../core/pricing/estimate.ts';
import { wantedList } from '../../core/pricing/bricklink.ts';
import { xlsx } from '../../core/pricing/xlsx.ts';
import type { Saving } from '../../core/pricing/savings.ts';
import { modelBounds, placed } from '../../core/model/model.ts';
import type { Item } from './side.ts';
import { StepView } from './view.ts';
import { count } from '../../core/text.ts';

const planner = new CoreClient();
const fileName = () => (app.state.project?.name ?? 'model').replace(/[^\p{L}\p{N}\-_ ]+/gu, '').trim() || 'model';
/** a table in the chosen language; numbers stay numbers, and a name the user gave stays as it is */
const local = (rows: (string | number)[][]) =>
  rows.map(r => r.map((c, i) => (typeof c === 'string' && !(i === 1 && r[0] === 'Model') ? tr(c) : c)));
export const Swatch = ({ code }: { code: number }) => {
  const c = colorInfo(code);
  return (
    <i
      style={{
        display: 'inline-block',
        width: 11,
        height: 11,
        borderRadius: 3,
        background: c.hex,
        border: '1px solid var(--line2)',
        flex: 'none',
        opacity: c.alpha ? 0.7 : 1,
      }}
    />
  );
};
function Thumb({ part, color, size = 44 }: { part: string; color: number; size?: number }) {
  const [, t] = useState(0);
  useEffect(() => thumbs.request(part, color, () => t(n => n + 1)), [part, color]);
  const u = thumbs.get(part, color);
  return u ? (
    <img src={u} width={size} height={size} alt="" />
  ) : (
    <span className="ph" style={{ width: size, height: size, margin: 0, flex: 'none' }} />
  );
}
/** the parts list of the open model with the prices known now */
export function currentLots(): Lot[] {
  const p = prices.state;
  return partsList(
    [...model.bricks.values()].filter(b => !b.hide),
    id => lib.get(id),
    { currency: app.state.settings.currency, known: p.known, facts: p.facts },
  );
}

function PriceCell({ l }: { l: Lot }) {
  const [edit, set] = useState(false);
  if (edit)
    return (
      <input
        className="in sm num"
        autoFocus
        aria-label={`Price of ${l.name}`}
        defaultValue={l.price.unit}
        style={{ width: 74, textAlign: 'right' }}
        onKeyDown={e => {
          e.stopPropagation();
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') set(false);
        }}
        onBlur={e => {
          const t = e.target.value.trim().replace(',', '.');
          if (!t) setOwn(l.key, null, l.price.currency);
          else if (Number.isFinite(+t) && +t !== l.price.unit) setOwn(l.key, +t, l.price.currency);
          set(false);
        }}
      />
    );
  return (
    <button className="num price" {...tip('Click to enter your own price. Clear it to go back to the estimate.')} onClick={() => set(true)}>
      <b>{money(l.price.unit * l.qty, l.price.currency)}</b>
      <span className="muted small">
        {l.price.source === 'estimate' ? '≈ ' : ''}
        {money(l.price.unit, l.price.currency)} each
      </span>
    </button>
  );
}
function PartsTab({ lots, onPick }: { lots: Lot[]; onPick: (ids: number[]) => void }) {
  const [q, setQ] = useState(''),
    [sort, setSort] = useState<'kind' | 'qty' | 'cost'>('kind');
  const [n, setN] = useState(80);
  const l = useMemo(() => {
    const w = q.toLowerCase().split(/\s+/).filter(Boolean);
    const f = lots.filter(x => {
      const t = `${x.part} ${x.name} ${x.colorName} ${x.cat}`.toLowerCase();
      return w.every(k => t.includes(k));
    });
    return sort === 'kind' ? f : [...f].sort((a, b) => (sort === 'qty' ? b.qty - a.qty : b.price.unit * b.qty - a.price.unit * a.qty));
  }, [lots, q, sort]);
  return (
    <>
      <div className="sec col" style={{ gap: 8 }}>
        <div className="search">
          <Search size={15} />
          <input
            className="in"
            placeholder="Search this parts list"
            aria-label="Search this parts list"
            value={q}
            onChange={e => setQ(e.target.value)}
            onKeyDown={e => e.stopPropagation()}
          />
        </div>
        <Seg
          value={sort}
          options={[
            ['kind', 'By kind'],
            ['qty', 'By number'],
            ['cost', 'By cost'],
          ]}
          onChange={setSort}
        />
      </div>
      <div
        className="lots"
        data-testid="lots"
        onScroll={e => {
          const t = e.currentTarget;
          if (t.scrollTop + t.clientHeight > t.scrollHeight - 300) setN(k => Math.min(l.length, k + 80));
        }}
      >
        {l.slice(0, n).map(x => (
          <div key={x.key} className="lot">
            <button aria-label={`Show ${x.name} in the model`} onClick={() => onPick(x.ids)}>
              <Thumb part={x.part} color={x.color} />
            </button>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="row" style={{ gap: 6 }}>
                <b className="num">{x.qty}×</b>
                <span className="sel clip">{x.name}</span>
              </div>
              <div className="row small soft" style={{ gap: 6 }}>
                <Swatch code={x.color} />
                <span className="clip">{x.colorName}</span>
                <span className="muted sel">{x.part}</span>
                {x.fact?.exists === false && <span style={{ color: 'var(--warn)' }}>not made in this colour</span>}
              </div>
            </div>
            <PriceCell l={x} />
          </div>
        ))}
        {!l.length && (
          <p className="muted" style={{ padding: 14 }}>
            Nothing matches.
          </p>
        )}
      </div>
    </>
  );
}
function CostTab({ lots, items }: { lots: Lot[]; items: Item[] }) {
  const cur = useStore(app, s => s.settings.currency),
    p = useStore(prices, s => s);
  const c = costs(lots, cur);
  const [save, setSave] = useState<Saving[] | null>(null),
    [busy, setBusy] = useState(false);
  const [keys, setKeys] = useState<{ bl: boolean; rb: boolean } | null>(null);
  useEffect(() => {
    const d = window.desktop;
    if (d) void Promise.all([d.secret.has('bricklink'), d.secret.has('rebrickable')]).then(([bl, rb]) => setKeys({ bl, rb }));
  }, []);
  useEffect(() => setSave(null), [items]);
  const cost = (ids: number[], color?: number) =>
    ids.reduce((s, i) => {
      const b = model.bricks.get(i);
      const d = b && lib.get(b.part);
      return s + (d ? estimate(d, color ?? b.color) * RATE[cur] : 0);
    }, 0);
  const rare = lots.filter(l => l.rarity === 'rare');
  const find = async () => {
    setBusy(true);
    try {
      setSave(await planner.call('savings', { bricks: items.map(i => ({ id: i.id, part: i.def.id, m: i.m, color: i.color })) }));
    } catch (e) {
      say((e as Error).message, 'error');
    }
    setBusy(false);
  };
  const apply = (s: Saving) => {
    model.update(new Map(s.ids.map(i => [i, { color: s.to }])), 'Cheaper colours');
    say(`${s.ids.length} part${s.ids.length > 1 ? 's' : ''} now in ${colorInfo(s.to).name}. Undo in Build brings them back.`);
  };
  return (
    <div className="scroll">
      <div className="sec col" style={{ gap: 4 }}>
        <div className="row between">
          <span className="soft">{c.bySource.estimate.lots === lots.length ? 'Estimated cost' : 'Cost'}</span>
          <select
            className="in sm"
            aria-label="Currency"
            style={{ width: 78 }}
            value={cur}
            onChange={e => patchSettings({ currency: e.target.value as Currency })}
          >
            {Object.keys(RATE).map(k => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </div>
        <div className="total num">{money(c.total, cur)}</div>
        {(['bricklink', 'yours', 'estimate'] as const).map(
          s =>
            c.bySource[s].lots > 0 && (
              <div key={s} className="row between small">
                <span className="soft">
                  {SOURCE[s]}, {count(c.bySource[s].pieces, 'part')}
                </span>
                <span className="num">{money(c.bySource[s].total, cur)}</span>
              </div>
            ),
        )}
        <p className="muted small" style={{ marginTop: 5 }}>
          Estimates come from each part’s weight, kind and colour. They are not shop offers. Postage is not included.
        </p>
      </div>
      <div className="sec col" style={{ gap: 8 }}>
        <h3>Current offers</h3>
        {!window.desktop ? (
          <p className="soft small">Reading shop offers needs the desktop program.</p>
        ) : keys && !keys.bl && !keys.rb ? (
          <>
            <p className="soft small">
              Add your own BrickLink or Rebrickable key to read current offers and check part numbers and colours.
            </p>
            <Btn v="sm" onClick={() => dialog('settings', 'online')}>
              Add a key
            </Btn>
          </>
        ) : p.busy ? (
          <>
            <Bar v={p.done / p.busy} />
            <div className="row between small">
              <span className="soft">
                {p.done} of {p.busy} lots read
              </span>
              <Btn v="sm" onClick={stopOffers}>
                Stop
              </Btn>
            </div>
          </>
        ) : (
          <Btn icon={<RefreshCw size={14} />} onClick={() => void fetchOffers(lots, cur)}>
            {keys?.bl ? 'Read offers' : 'Check parts and colours'}
          </Btn>
        )}
        {p.error && <div className="note warn small">{p.error}</div>}
        {c.short.length > 0 && (
          <p className="small" style={{ color: 'var(--warn)' }}>
            {count(c.short.length, 'lot has', 'lots have')} fewer pieces on offer than you need.
          </p>
        )}
      </div>
      <div className="sec col" style={{ gap: 8 }}>
        <h3>Spend less</h3>
        {!save ? (
          <>
            <p className="soft small">Finds parts that nobody can see in dear colours, and rare colours with a close common one.</p>
            <Btn
              disabled={busy}
              icon={busy ? <LoaderCircle size={14} className="spin" /> : <Sparkles size={14} />}
              onClick={() => void find()}
            >
              {busy ? 'Looking' : 'Find savings'}
            </Btn>
          </>
        ) : save.length ? (
          save.map((s, i) => {
            const d = cost(s.ids) - cost(s.ids, s.to);
            return (
              <div key={i} className="row between" style={{ alignItems: 'flex-start' }}>
                <div className="small">
                  <div>
                    {s.ids.length} {s.kind === 'hidden' ? 'hidden parts' : 'visible parts'}
                  </div>
                  <div className="row soft" style={{ gap: 5 }}>
                    <Swatch code={s.from} />
                    {colorInfo(s.from).name} to <Swatch code={s.to} />
                    {colorInfo(s.to).name}
                  </div>
                  {s.kind === 'colour' && <div className="muted">Changes how the model looks</div>}
                </div>
                <div className="col" style={{ gap: 3, alignItems: 'flex-end' }}>
                  <span className="num small">about {money(Math.max(0, d), cur)} less</span>
                  <Btn
                    v="sm"
                    onClick={() => {
                      apply(s);
                      setSave(save.filter(x => x !== s));
                    }}
                  >
                    Use it
                  </Btn>
                </div>
              </div>
            );
          })
        ) : (
          <p className="soft small">Nothing to change: all colours are common ones, or no close match exists.</p>
        )}
      </div>
      {rare.length > 0 && (
        <div className="sec col" style={{ gap: 6 }}>
          <h3>Hard to find</h3>
          <p className="muted small">Judged by colour. Check them in a shop before you order.</p>
          {rare.slice(0, 14).map(l => (
            <div key={l.key} className="row small" style={{ gap: 7 }}>
              <Thumb part={l.part} color={l.color} size={28} />
              <span className="clip grow">
                {l.qty}× {l.name}
              </span>
              <Swatch code={l.color} />
              <span className="soft">{l.colorName}</span>
            </div>
          ))}
          {rare.length > 14 && <span className="muted small">and {rare.length - 14} more</span>}
        </div>
      )}
    </div>
  );
}
function ExportTab({
  plan,
  lots,
  items,
  size,
  mass,
  per,
  setPer,
}: {
  plan: Plan;
  lots: Lot[];
  items: Item[];
  size: number[];
  mass: number;
  per: number;
  setPer: (n: number) => void;
}) {
  const [job, setJob] = useState<{ f: number; note: string } | null>(null);
  const stop = useRef(false);
  useEffect(
    () => () => {
      stop.current = true;
    },
    [],
  );
  const cur = useStore(app, s => s.settings.currency);
  const rep = useStore(check, s => s);
  const pdf = async () => {
    stop.current = false;
    setJob({ f: 0, note: 'Checking the model' });
    try {
      const r = rep.report ?? (await runCheck());
      const { makePdf } = await import('./pdf.ts');
      const notes = ['Build from the bottom up. New parts are outlined in orange.'];
      if (r) {
        if (r.pieces.length > 1)
          notes.push(`${count(r.loose.length, 'part is', 'parts are')} not attached to the main build. The steps say so.`);
        if (r.clashes.length)
          notes.push(
            `${count(r.clashes.length, 'pair of parts overlaps', 'pairs of parts overlap')} in this design and may not fit in reality.`,
          );
        if (r.motors.length)
          notes.push(
            r.powered
              ? `${r.motors.length} motor${r.motors.length > 1 ? 's' : ''}. A battery box or hub is included.`
              : 'The motors have no battery box or hub in this design.',
          );
        if (r.stability)
          notes.push(
            r.stability.stable ? `Stands on its own up to a tilt of about ${r.stability.tip.toFixed(0)}°.` : 'Does not stand on its own.',
          );
        if (r.uncertain) notes.push(`${count(r.uncertain, 'part comes', 'parts come')} from unofficial part files.`);
      }
      if (plan.tight) notes.push(`${count(plan.tight, 'part has', 'parts have')} to be pushed in between others.`);
      const b = await makePdf({
        name: app.state.project?.name ?? 'Model',
        app: APP,
        items,
        manual: plan,
        lots,
        currency: cur,
        size,
        mass,
        notes,
        progress: (f, note) => setJob({ f, note }),
        stopped: () => stop.current,
      });
      if (b && (await saveFile(tr(`${fileName()} manual.pdf`), b, [{ name: 'PDF', extensions: ['pdf'] }]))) say('Manual saved');
    } catch (e) {
      say(`The manual could not be made: ${(e as Error).message}`, 'error');
    }
    setJob(null);
  };
  useEffect(() => {
    if (requests.state.pdf) {
      requests.set({ pdf: false });
      void pdf();
    }
  }, []);
  const c = costs(lots, cur);
  const sheet = async () => {
    const b = xlsx([
      {
        name: tr('Parts'),
        rows: local(table(lots)),
        widths: [12, 38, 18, 20, 11, 11, 14, 9, 13, 10, 10, 9, 18, 20, 24],
        sum: [7, 10],
        money: [10],
      },
      {
        name: tr('Summary'),
        rows: local([
          ['Model', app.state.project?.name ?? ''],
          ['Parts', items.length],
          ['Different parts and colours', lots.length],
          ['Weight (g)', Math.round(mass * 10) / 10],
          ['Size W × L × H (cm)', `${size[0].toFixed(1)} × ${size[2].toFixed(1)} × ${size[1].toFixed(1)}`],
          [`Cost (${cur})`, Math.round(c.total * 100) / 100],
          [`of which estimated (${cur})`, Math.round(c.bySource.estimate.total * 100) / 100],
          ['Note', 'Estimated prices come from weight, kind and colour. They are not shop offers.'],
        ]),
        widths: [30, 60],
      },
    ]);
    if (await saveFile(tr(`${fileName()} parts.xlsx`), b, [{ name: 'Excel', extensions: ['xlsx'] }])) say('Parts list saved');
  };
  const list = async () => {
    const w = wantedList(lots);
    if (await saveFile(tr(`${fileName()} wanted list.xml`), w.xml, [{ name: 'BrickLink wanted list', extensions: ['xml'] }]))
      say(
        w.skipped.length
          ? `Wanted list saved. ${count(w.skipped.length, 'lot has', 'lots have')} no BrickLink colour and cannot be listed.`
          : 'Wanted list saved. Upload it on BrickLink under Want, Upload.',
        w.skipped.length ? 'warn' : 'info',
      );
  };
  return (
    <div className="scroll">
      <div className="sec col" style={{ gap: 9 }}>
        <h3>Building manual</h3>
        <p className="soft small">Cover, parts with pictures, {count(plan.steps.length, 'step')} and the cost, on A4.</p>
        <div className="row between small">
          <span className="soft">Parts per step, at most</span>
          <select className="in sm" style={{ width: 110 }} aria-label="Parts per step" value={per} onChange={e => setPer(+e.target.value)}>
            <option value={0}>Automatic ({autoStep(items.length)})</option>
            {[1, 2, 3, 5, 8, 12, 20, 40].map(n => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
        {job ? (
          <div className="col" style={{ gap: 6 }}>
            <Bar v={job.f} />
            <div className="row between small">
              <span className="soft">{job.note}</span>
              <Btn
                v="sm"
                onClick={() => {
                  stop.current = true;
                }}
              >
                Stop
              </Btn>
            </div>
          </div>
        ) : (
          <Btn v="pri" icon={<FileText size={15} />} onClick={() => void pdf()}>
            Save manual as PDF
          </Btn>
        )}
      </div>
      <div className="sec col" style={{ gap: 8 }}>
        <h3>Parts list</h3>
        <Btn icon={<FileSpreadsheet size={15} />} onClick={() => void sheet()}>
          Save for Excel
        </Btn>
        <Btn
          icon={<Table2 size={15} />}
          onClick={() =>
            void saveFile(tr(`${fileName()} parts.csv`), csv(local(table(lots))), [{ name: 'CSV', extensions: ['csv'] }]).then(
              ok => ok && say('Parts list saved'),
            )
          }
        >
          Save as CSV
        </Btn>
        <Btn icon={<ShoppingCart size={15} />} onClick={() => void list()}>
          Save BrickLink wanted list
        </Btn>
        <p className="muted small">BrickLink finds the cheapest shops that have the whole wanted list.</p>
      </div>
    </div>
  );
}

export default function Manual() {
  const theme = useStore(app, s => s.settings.theme),
    motion = useStore(app, s => s.settings.motion),
    cur = useStore(app, s => s.settings.currency),
    p = useStore(prices, s => s);
  const [ver, bump] = useState(0);
  const [plan, setPlan] = useState<Plan | null>(null),
    [err, setErr] = useState('');
  const [at, setAt] = useState(0),
    [play, setPlay] = useState(false),
    [tab, setTab] = useState<'parts' | 'cost' | 'export'>(requests.state.pdf ? 'export' : 'parts'),
    [per, setPer] = useState(0);
  const view = useRef<StepView | null>(null),
    prev = useRef(-1);
  useEffect(() => onModelChange(() => bump(n => n + 1)), []);
  useEffect(() => {
    void loadPrices();
  }, []);
  const items = useMemo<Item[]>(
    () =>
      [...model.bricks.values()]
        .filter(b => !b.hide)
        .flatMap(b => {
          const def = lib.get(b.part);
          return def ? [{ id: b.id, def, color: b.color, m: b.m }] : [];
        }),
    [ver, model],
  );
  const by = useMemo(() => new Map(items.map(i => [i.id, i])), [items]);
  const lots = useMemo(() => currentLots(), [items, cur, p.known, p.facts]);
  const dims = useMemo(() => {
    const b = modelBounds(placed(model.bricks.values(), lib));
    return { size: [0, 1, 2].map(k => (b[k + 3] - b[k]) * 0.04), mass: items.reduce((s, i) => s + i.def.mass, 0) };
  }, [items]);
  // the order only depends on shapes and places, so a colour change keeps the plan
  const shape = useMemo(() => items.map(i => `${i.id}${i.def.id}${i.m.join()}`).join('|'), [items]);
  useEffect(() => {
    let live = true;
    setPlan(null);
    setErr('');
    setPlay(false);
    if (!items.length) return;
    planner.call('manual', { bricks: items.map(i => ({ id: i.id, part: i.def.id, m: i.m })), perStep: per || undefined }).then(
      m => {
        if (live) {
          setPlan(m);
          setAt(m.steps.length - 1);
          prev.current = m.steps.length - 1;
        }
      },
      e => live && setErr((e as Error).message),
    );
    return () => {
      live = false;
    };
  }, [shape, per]);
  useEffect(() => {
    const v = new StepView(refs.engine!);
    view.current = v;
    v.theme(app.state.settings.theme === 'dark');
    v.onLand = () => {
      if (app.state.settings.sound) click(0.6);
    };
    return () => {
      v.dispose();
      view.current = null;
    };
  }, []);
  useEffect(() => {
    view.current?.theme(theme === 'dark');
  }, [theme]);
  useEffect(() => {
    if (view.current) view.current.motion = motion && !matchMedia('(prefers-reduced-motion:reduce)').matches;
  }, [motion]);
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    if (!plan) {
      v.show(items, new Set(), 'all', false);
      return;
    }
    const s = visible(plan, at);
    const last = at === plan.steps.length - 1;
    v.show(
      s.ids.flatMap(i => by.get(i) ?? []),
      last && prev.current === at ? new Set() : s.fresh,
      plan.steps[at]?.join ? 'all' + plan.steps[at].section : 's' + plan.steps[at]?.section,
      at === prev.current + 1,
    );
    prev.current = at;
  }, [plan, at, by]);
  const total = plan?.steps.length ?? 0;
  const go = (n: number) => {
    if (plan) setAt(Math.max(0, Math.min(total - 1, n)));
  };
  useEffect(() => {
    if (!play || !plan) return;
    if (at >= total - 1) {
      setPlay(false);
      return;
    }
    const t = setTimeout(() => go(at + 1), total > 80 ? 650 : 1100);
    return () => clearTimeout(t);
  }, [play, at, plan]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (app.state.dialog || (e.target as HTMLElement).closest('input,textarea,select')) return;
      if (e.key === 'ArrowRight') {
        setPlay(false);
        go(at + 1);
      } else if (e.key === 'ArrowLeft') {
        setPlay(false);
        go(at - 1);
      } else if (e.key === 'Home') go(0);
      else if (e.key === 'End') go(total - 1);
      else if (e.key === ' ') {
        e.preventDefault();
        setPlay(x => !x);
      } else return;
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
  const step = plan?.steps[at];
  const need = useMemo(() => {
    if (!step) return [];
    const m = new Map<string, { part: string; color: number; n: number }>();
    for (const i of step.add) {
      const b = by.get(i);
      if (!b) continue;
      const k = b.def.id + '|' + b.color;
      const e = m.get(k);
      if (e) e.n++;
      else m.set(k, { part: b.def.id, color: b.color, n: 1 });
    }
    return [...m.values()];
  }, [step, by]);
  const pick = (ids: number[]) => {
    app.set({ screen: 'build' });
    setTimeout(() => {
      const ed = refs.editor;
      if (ed) {
        ed.select(ids);
        ed.engine.frame(ed.worldBox(ids));
      }
    }, 60);
  };
  if (!model.bricks.size)
    return (
      <div className="float" style={{ left: '50%', top: '38%', transform: 'translate(-50%,-50%)', padding: 24, width: 330 }}>
        <div className="col" style={{ alignItems: 'flex-start' }}>
          <h2 className="row">
            <BookOpen size={18} />
            No parts yet
          </h2>
          <p className="soft">Build something first. The manual, parts list and cost follow from the model.</p>
          <Btn v="pri" icon={<Hammer size={15} />} onClick={() => app.set({ screen: 'build' })}>
            Go to Build
          </Btn>
        </div>
      </div>
    );
  return (
    <>
      {plan && step && (
        <section className="float callout" aria-label="Parts for this step">
          <div className="row between">
            <b style={{ fontSize: 22 }}>{at + 1}</b>
            <span className="soft small">{plan.sections.length > 1 ? plan.sections[step.section].name : ''}</span>
          </div>
          {step.join ? (
            <p className="soft small">Join this section to the rest.</p>
          ) : (
            <div className="need">
              {need.map(n => (
                <div key={n.part + n.color} {...tip(`${lib.get(n.part)?.name}, ${colorInfo(n.color).name}, ${n.part}`)}>
                  <Thumb part={n.part} color={n.color} size={54} />
                  <b className="num">{n.n}×</b>
                </div>
              ))}
            </div>
          )}
          {step.loose && (
            <p className="small row" style={{ color: 'var(--warn)' }}>
              <CircleAlert size={14} />
              Not attached to anything yet
            </p>
          )}
        </section>
      )}
      <div className="float stepbar" role="group" aria-label="Steps">
        {err ? (
          <span className="small" style={{ color: 'var(--bad)' }}>
            {err}
          </span>
        ) : !plan ? (
          <span className="row soft">
            <LoaderCircle size={16} className="spin" />
            Working out the building order
          </span>
        ) : (
          <>
            <IB
              t="First step"
              k="Home"
              onClick={() => {
                setPlay(false);
                go(0);
              }}
            >
              <SkipBack size={16} />
            </IB>
            <IB
              t="Previous step"
              k="←"
              disabled={at <= 0}
              onClick={() => {
                setPlay(false);
                go(at - 1);
              }}
            >
              <ChevronLeft size={19} />
            </IB>
            <IB
              t={play ? 'Pause' : 'Play all steps'}
              k="Space"
              on={play}
              onClick={() => {
                if (!play && at >= total - 1) go(0);
                setPlay(!play);
              }}
            >
              {play ? <Pause size={17} /> : <PlayIcon size={17} />}
            </IB>
            <IB
              t="Next step"
              k="→"
              disabled={at >= total - 1}
              onClick={() => {
                setPlay(false);
                go(at + 1);
              }}
            >
              <ChevronRight size={19} />
            </IB>
            <input
              type="range"
              aria-label="Step"
              min={0}
              max={Math.max(0, total - 1)}
              value={at}
              onChange={e => {
                setPlay(false);
                go(+e.target.value);
              }}
            />
            <span className="num small soft" style={{ whiteSpace: 'nowrap' }}>
              Step {at + 1} of {total}
            </span>
          </>
        )}
      </div>
      <section className="float manr" aria-label="Parts and cost">
        <div className="sec col" style={{ gap: 9 }}>
          <div className="row between">
            <span>
              <b>{items.length.toLocaleString('en')}</b> <span className="soft">parts,</span> <b>{lots.length}</b>{' '}
              <span className="soft">lots</span>
            </span>
            <span className="soft small num">
              {dims.size[0].toFixed(1)} × {dims.size[2].toFixed(1)} × {dims.size[1].toFixed(1)} cm,{' '}
              {dims.mass < 1000 ? `${dims.mass.toFixed(0)} g` : `${(dims.mass / 1000).toFixed(2)} kg`}
            </span>
          </div>
          <Seg
            value={tab}
            options={[
              ['parts', 'Parts'],
              ['cost', 'Cost'],
              ['export', 'Save'],
            ]}
            onChange={setTab}
          />
        </div>
        {tab === 'parts' ? (
          <PartsTab lots={lots} onPick={pick} />
        ) : tab === 'cost' ? (
          <CostTab lots={lots} items={items} />
        ) : plan ? (
          <ExportTab {...{ plan, lots, items, per, setPer }} size={dims.size} mass={dims.mass} />
        ) : (
          <p className="soft" style={{ padding: 14 }}>
            Working out the building order
          </p>
        )}
      </section>
    </>
  );
}
