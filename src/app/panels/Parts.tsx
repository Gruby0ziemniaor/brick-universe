/** Searchable library: categories, favourites, recently used parts, colours. */
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Info, Search, Star, X, Clock, Upload } from 'lucide-react';
import type { CatalogRow } from '../../core/parts/library.ts';
import { PALETTE, colorInfo, type ColorInfo } from '../../render/colors.ts';
import { app, dialog, lib, patchSettings, refs, thumbs } from '../studio.ts';
import { useStore } from '../store.ts';
import type { Editor } from '../editor/editor.ts';
import { Btn, IB, Seg, tip } from '../ui/kit.tsx';
import { Kit } from './Kit.tsx';
import { TECHNIC_KINDS, technicKind, type TechnicKind } from '../../core/parts/technic.ts';
import { TechnicMode } from '../ui/Technic.tsx';
import { sets } from '../sets.ts';
import type { Element } from '../../core/sets/sets.ts';

/** short list shown before any search, by use */
const QUICK: [string, string[]][] = [
  [
    'Bricks',
    [
      '3001',
      '3002',
      '3003',
      '3004',
      '3005',
      '3006',
      '3007',
      '3008',
      '3009',
      '3010',
      '3622',
      '6111',
      '6112',
      '2456',
      '2357',
      '2465',
      '30136',
      '2877',
      '87087',
      '3062b',
      '3941',
    ],
  ],
  [
    'Plates',
    [
      '3020',
      '3021',
      '3022',
      '3023',
      '3024',
      '3031',
      '3032',
      '3034',
      '3035',
      '3036',
      '3028',
      '3030',
      '3033',
      '3027',
      '3666',
      '3460',
      '4477',
      '60479',
      '3623',
      '3710',
      '3795',
      '3958',
      '41539',
      '91405',
      '4073',
      '4032b',
      '2420',
      '3811',
      '3867',
    ],
  ],
  ['Tiles', ['3070b', '3069b', '63864', '2431', '6636', '4162', '3068b', '87079', '69729', '26603', '98138', '14769', '2412b', '27263']],
  [
    'Slopes',
    [
      '3040b',
      '3039',
      '3038',
      '3037',
      '4286',
      '3298',
      '3297',
      '54200',
      '85984',
      '3665',
      '3660',
      '15068',
      '11477',
      '93273',
      '50950',
      '61678',
      '3747b',
      '3676',
      '60477',
      '3045',
      '3046a',
    ],
  ],
  [
    'Beams',
    [
      '43857',
      '32523',
      '32316',
      '32524',
      '40490',
      '32525',
      '41239',
      '32278',
      '32140',
      '32526',
      '60484',
      '32056',
      '32348',
      '32271',
      '32009',
      '6629',
      '64178',
      '64179',
      '3700',
      '3701',
      '3702',
      '2730',
      '3895',
      '3703',
      '32000',
    ],
  ],
  [
    'Pins & axles',
    [
      '2780',
      '3673',
      '6558',
      '32556',
      '43093',
      '3749',
      '32054',
      '4274',
      '15100',
      '32062',
      '4519',
      '3705',
      '32073',
      '3706',
      '44294',
      '3707',
      '60485',
      '3737',
      '3708',
      '50451',
      '3713',
      '32123b',
      '6590',
      '59443',
      '6538c',
      '32039',
      '32184',
      '6536',
      '32013',
      '32034',
      '32016',
      '42003',
      '32291',
      '60483',
      '87082',
    ],
  ],
  [
    'Gears',
    [
      '3647',
      '6589',
      '32270',
      '94925',
      '18946',
      '32269',
      '32198',
      '3648b',
      '3650b',
      '32498',
      '3649',
      '4716',
      '18938',
      '18939',
      '6573',
      '62821',
      '32072',
      '3743',
    ],
  ],
  ['Motors', ['58120', '58121', '99499', '99498', '84599', '58123', '58124', '58122', '62854', '87513', '64228', '87574', '95658']],
  [
    'Wheels',
    [
      '55981',
      '56145',
      '56908',
      '56904',
      '55982',
      '30648',
      '56891',
      '44309',
      '92402',
      '56898',
      '3482',
      '3483',
      '6014b',
      '6015',
      '4185',
      '2815',
      '3873',
      '57518',
      '57519',
      '42529',
      '42531',
    ],
  ],
  [
    'Steering',
    ['6571', '6572', '6540b', '41894', '98585', '2790', '2791', '2792', '32005b', '32293', '731c06', '95292c01', '76138', '76537', '11954'],
  ],
  ['Pneumatics', ['2793c01', '2797c02', '4694c01', '99798', '19475', '19478', '5102c05', '75974']],
  [
    'Panels',
    [
      '64782',
      '64393',
      '64681',
      '87080',
      '87086',
      '15458',
      '18945',
      '71709',
      '62531',
      '11946',
      '11947',
      '24116',
      '24119',
      '4865b',
      '60581',
      '87552',
    ],
  ],
  [
    'Windows & doors',
    [
      '60592',
      '60593',
      '60594',
      '60596',
      '60616a',
      '60601',
      '60602',
      '60603',
      '4035',
      '4132',
      '60599',
      '57895',
      '3853',
      '3854',
      '4176',
      '3823',
      '60806',
      '3010',
    ],
  ],
  [
    'Hinges',
    [
      '3937',
      '3938',
      '30383',
      '30364',
      '30365',
      '44301',
      '44302',
      '44567',
      '44570',
      '60471',
      '63868',
      '4275b',
      '4276b',
      '2429',
      '2430',
      '3679',
      '3680',
      '61409',
    ],
  ],
  ['Baseplates', ['3811', '3867', '3497', '3645', '2748', '3334', '4186', '80']],
  [
    'Decoration',
    [
      '3741',
      '3742',
      '4589',
      '3470',
      '3471',
      '2417',
      '2423',
      '30176',
      '6141',
      '4070',
      '2555',
      '6019',
      '3024',
      '30374',
      '2476',
      '33291',
      '32474',
      '32607',
      '98138',
      '4740',
      '3062b',
      '4495b',
      '2343',
    ],
  ],
];
const W = 78,
  H = 84;
const Cell = memo(function Cell({
  row,
  color,
  x,
  y,
  w,
  on,
  fav,
  onPick,
}: {
  row: CatalogRow;
  color: number;
  x: number;
  y: number;
  w: number;
  on: boolean;
  fav: boolean;
  onPick: (id: string) => void;
}) {
  const [, tick] = useState(0);
  useEffect(() => thumbs.request(row.id, color, () => tick(n => n + 1)), [row.id, color]);
  const url = thumbs.get(row.id, color);
  return (
    <button
      className={'cell' + (on ? ' on' : '')}
      style={{ left: x, top: y, width: w - 4, height: H - 4 }}
      aria-label={`${row.name}, part ${row.id}`}
      {...tip(row.name, row.id)}
      onClick={() => onPick(row.id)}
    >
      {url ? <img src={url} alt="" draggable={false} /> : <span className="ph" />}
      <span>{row.id}</span>
      <span
        className={'fav' + (fav ? ' on' : '')}
        role="button"
        aria-label={fav ? 'Remove from favourites' : 'Add to favourites'}
        onClick={e => {
          e.stopPropagation();
          const f = app.state.settings.favourites;
          patchSettings({ favourites: fav ? f.filter(i => i !== row.id) : [row.id, ...f] });
        }}
      >
        <Star size={13} fill={fav ? 'currentColor' : 'none'} />
      </span>
    </button>
  );
});
export function Grid({
  rows,
  color,
  current,
  onPick,
}: {
  rows: CatalogRow[];
  color: number;
  current: string | null;
  onPick: (id: string) => void;
}) {
  const r = useRef<HTMLDivElement>(null);
  const [v, set] = useState({ top: 0, h: 500, w: 280 });
  const favs = useStore(app, s => s.settings.favourites);
  useEffect(() => {
    const e = r.current!;
    const f = () => set({ top: e.scrollTop, h: e.clientHeight, w: e.clientWidth });
    f();
    const o = new ResizeObserver(f);
    o.observe(e);
    e.addEventListener('scroll', f, { passive: true });
    return () => {
      o.disconnect();
      e.removeEventListener('scroll', f);
    };
  }, []);
  useEffect(() => {
    if (r.current) r.current.scrollTop = 0;
  }, [rows]);
  const cols = Math.max(1, Math.floor((v.w - 16) / W)),
    cw = (v.w - 16) / cols;
  const a = Math.max(0, Math.floor(v.top / H) - 1) * cols,
    b = (Math.ceil((v.top + v.h) / H) + 1) * cols;
  return (
    <div className="grid" ref={r} data-testid="part-grid">
      <div style={{ height: Math.ceil(rows.length / cols) * H + 8, position: 'relative' }}>
        {rows.slice(a, b).map((p, i) => (
          <Cell
            key={p.id}
            row={p}
            color={color}
            x={8 + ((a + i) % cols) * cw}
            y={Math.floor((a + i) / cols) * H + 2}
            w={cw}
            on={p.id === current}
            fav={favs.includes(p.id)}
            onPick={onPick}
          />
        ))}
      </div>
    </div>
  );
}
export function Palette({ value, onPick }: { value: number; onPick: (c: number) => void }) {
  const [tab, setTab] = useState(0);
  const c = colorInfo(value);
  const Sw = ({ c: k }: { c: ColorInfo }) => (
    <button
      className={k.code === value ? 'on' : ''}
      aria-label={k.name.replace(/_/g, ' ')}
      {...tip(k.name.replace(/_/g, ' '), String(k.code))}
      style={{
        background: k.alpha
          ? `linear-gradient(135deg,${k.hex}cc,${k.hex}66)`
          : k.finish && k.finish !== 'RUBBER'
            ? `linear-gradient(135deg,#fff8,transparent 45%),${k.hex}`
            : k.hex,
      }}
      onClick={() => onPick(k.code)}
    />
  );
  return (
    <div className="pal">
      <div className="row between wrap" style={{ marginBottom: 7, gap: 6 }}>
        <span className="row" style={{ gap: 7, minWidth: 0, flex: '1 1 52px' }}>
          <i className="dotc" style={{ background: c.hex }} />
          <b style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name.replace(/_/g, ' ')}</b>
        </span>
        <span className="row wrap" style={{ gap: 1 }}>
          {PALETTE.map((p, i) => (
            <button
              key={p.name}
              className={'chip' + (i === tab ? ' on' : '')}
              style={{ height: 21, padding: '0 6px', fontSize: 11 }}
              onClick={() => setTab(i)}
            >
              {['Solid', 'See-through', 'Metal', 'Rubber'][i]}
            </button>
          ))}
        </span>
      </div>
      <div className="sw" style={{ maxHeight: 112, overflow: 'auto', padding: 2 }}>
        {PALETTE[tab].colors.map(k => (
          <Sw key={k.code} c={k} />
        ))}
      </div>
    </div>
  );
}
/** every Technic part by kind, those that appear in most official Technic sets first */
let technic: Map<TechnicKind, CatalogRow[]> | null = null;
function technicParts() {
  if (technic) return technic;
  const out = new Map<TechnicKind, CatalogRow[]>((Object.keys(TECHNIC_KINDS) as TechnicKind[]).map(k => [k, []]));
  for (const r of lib.rows) {
    const k = r.hidden ? undefined : technicKind(r);
    if (k) out.get(k)!.push(r);
  }
  for (const l of out.values()) l.sort((a, b) => (b.uses?.technic ?? 0) - (a.uses?.technic ?? 0) || (a.id < b.id ? -1 : 1));
  return (technic = out);
}
export function Parts({ editor }: { editor: Editor | null }) {
  const set = useStore(app, s => s.project?.set);
  const [box, setBox] = useState(true);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('Bricks');
  const [all, setAll] = useState(false);
  const color = useStore(editor?.st ?? EMPTY, s => s.color ?? 4),
    part = useStore(editor?.st ?? EMPTY, s => (s.tool === 'place' ? s.part : null) ?? null);
  const fav = useStore(app, s => s.settings.favourites),
    recent = useStore(app, s => s.settings.recent),
    ready = useStore(app, s => s.ready),
    only = useStore(app, s => s.technic);
  // the two libraries have different categories
  useEffect(() => {
    setAll(false);
    setCat(only ? 'beam' : 'Bricks');
  }, [only]);
  const cats = useMemo(() => {
    if (ready && only) return [...technicParts()].map(([k, l]) => [k, l.length] as [string, number]);
    const n = new Map<string, number>();
    if (ready) for (const r of lib.rows) if (!r.hidden) n.set(r.cat, (n.get(r.cat) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1]);
  }, [ready, only]);
  const rows = useMemo(() => {
    const own = (r: CatalogRow) => !only || technicKind(r) !== undefined;
    const of = (l: string[]) => [...new Set(l.map(i => lib.resolve(i)).filter(Boolean) as string[])].map(i => lib.byId.get(i)!).filter(own);
    if (only && ready) {
      if (q.trim()) return lib.search(q, undefined, 20000).filter(r => own(r) && (!all || technicKind(r) === cat));
      const l = technicParts().get(cat as TechnicKind);
      if (l) return all ? l : l.slice(0, 48);
    }
    if (q.trim())
      return lib.search(q, all && !QUICK.some(c => c[0] === cat) && !['Favourites', 'Recent'].includes(cat) ? cat : undefined, 3000);
    if (all) return lib.search('', cat, 20000);
    if (cat === 'Favourites') return of(fav);
    if (cat === 'Recent') return of(recent);
    return of(QUICK.find(c => c[0] === cat)?.[1] ?? []);
  }, [q, cat, all, fav, recent, ready, only]);
  const [element, setElement] = useState<Element | null>(null);
  useEffect(() => {
    setElement(null);
    const m = /^\s*(\d{6,7})\s*$/.exec(q);
    if (!m) return;
    let on = true;
    sets.element(+m[1]).then(
      e => on && setElement(e ?? null),
      () => {},
    );
    return () => {
      on = false;
    };
  }, [q]);
  const pick = (id: string) => {
    void refs.editor?.hold(id);
    const s = app.state.settings;
    patchSettings({ recent: [id, ...s.recent.filter(i => i !== id)].slice(0, 60) });
  };
  const chips: [string, string][] = only
    ? (Object.entries(TECHNIC_KINDS) as [string, string][]).filter(([k]) => k !== 'studded' && k !== 'other')
    : QUICK.map(([n]) => [n, n]);
  const which = set && editor && (
    <div style={{ padding: '12px 12px 0' }}>
      <Seg
        value={box ? 1 : 0}
        options={[
          [1, 'Parts of the set'],
          [0, 'All parts'],
        ]}
        onChange={v => setBox(!!v)}
      />
    </div>
  );
  if (which && box)
    return (
      <>
        {which}
        <Kit key={set.num} of={set} editor={editor} />
      </>
    );
  return (
    <>
      {which}
      <div style={{ padding: '12px 12px 0' }} className="col">
        <TechnicMode />
        <div className="search">
          <Search size={15} />
          <input
            className="in"
            placeholder={`Search ${(only && ready ? cats.reduce((n, c) => n + c[1], 0) : lib.rows.length).toLocaleString('en')} parts`}
            aria-label="Search parts"
            value={q}
            onChange={e => setQ(e.target.value)}
            onKeyDown={e => {
              e.stopPropagation();
              if (e.key === 'Escape') {
                setQ('');
                (e.target as HTMLElement).blur();
              }
              if (e.key === 'Enter' && rows[0]) pick(rows[0].id);
            }}
          />
          {q && (
            <IB sm t="Clear search" className="x" onClick={() => setQ('')}>
              <X size={14} />
            </IB>
          )}
        </div>
      </div>
      {element && (
        <div style={{ padding: '10px 12px 0' }} data-testid="element">
          <button
            className="btn full"
            disabled={!element.part}
            onClick={() => {
              refs.editor?.paint(element.color);
              pick(element.part);
            }}
          >
            <i className="dotc" style={{ background: colorInfo(element.color).hex }} />
            <span className="grow" style={{ textAlign: 'left' }}>
              {element.part
                ? (lib.byId.get(element.part)?.name.replace(/\s+/g, ' ') ?? element.part)
                : 'This element is not in the parts database.'}
            </span>
          </button>
        </div>
      )}
      {part && lib.byId.has(part) && (
        <div className="row small" style={{ padding: '8px 12px 0', gap: 8 }} data-testid="in-hand">
          <span className="clip grow">{lib.byId.get(part)!.name.replace(/\s+/g, ' ')}</span>
          <Btn v="sm" icon={<Info size={13} />} onClick={() => dialog('part', { id: part, color })}>
            About this part
          </Btn>
        </div>
      )}
      <div
        className="cats"
        onWheel={e => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY;
        }}
      >
        <button
          className={'chip' + (cat === 'Favourites' && !all ? ' on' : '')}
          aria-label="Favourites"
          onClick={() => {
            setAll(false);
            setCat('Favourites');
            setQ('');
          }}
        >
          <Star size={13} />
        </button>
        <button
          className={'chip' + (cat === 'Recent' && !all ? ' on' : '')}
          aria-label="Recently used"
          onClick={() => {
            setAll(false);
            setCat('Recent');
            setQ('');
          }}
        >
          <Clock size={13} />
        </button>
        {chips.map(([n, label]) => (
          <button
            key={n}
            className={'chip' + (n === cat && !all && !q ? ' on' : '')}
            onClick={() => {
              setAll(false);
              setCat(n);
              setQ('');
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="row between small" style={{ padding: '0 12px 6px' }}>
        <select
          className="in sm"
          aria-label="Library category"
          style={{ width: 172 }}
          value={all ? cat : ''}
          onChange={e => {
            if (e.target.value) {
              setAll(true);
              setCat(e.target.value);
            } else {
              setAll(false);
              setCat(only ? 'beam' : 'Bricks');
            }
          }}
        >
          <option value="">Common parts</option>
          {cats.map(([c, n]) => (
            <option key={c} value={c}>
              {(only && TECHNIC_KINDS[c as TechnicKind]) || c} ({n})
            </option>
          ))}
        </select>
        <span className="muted num">{rows.length.toLocaleString('en')} shown</span>
      </div>
      {rows.length ? (
        <Grid rows={rows} color={color} current={part} onPick={pick} />
      ) : (
        <div className="pane">
          <div className="note">
            {cat === 'Favourites' && !q ? (
              'No favourites yet. Point at a part and click its star to keep it here.'
            ) : cat === 'Recent' && !q ? (
              'Parts you place will appear here.'
            ) : (
              <>
                Nothing matches “{q}”. Every part listed here comes from the LDraw library, so a part that is missing has not been verified.
                You can add your own LDraw part file.
                <button className="btn sm" style={{ marginTop: 9 }} onClick={() => app.set({ dialog: { kind: 'addpart' } })}>
                  <Upload size={13} />
                  Add part file
                </button>
              </>
            )}
          </div>
        </div>
      )}
      <Palette value={color} onPick={c => refs.editor?.paint(c)} />
    </>
  );
}
import { Store } from '../store.ts';
const EMPTY = new Store<any>({ color: 4, part: null, tool: 'select' });
