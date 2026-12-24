/**
 * Official sets and their parts lists, offline. The data is a dated copy of Rebrickable's public tables, made by
 * scripts/build-sets.ts. It holds which parts a set contains, not how they are put together: nobody publishes that as data.
 */
import { gunzipSync } from 'fflate';
import type { PartsLibrary } from '../parts/library.ts';
import { toEnglish } from '../parts/polish.ts';
import { fold } from '../text.ts';
import { isKind, type SetKind } from './kinds.ts';

export interface SetInfo {
  num: string;
  name: string;
  year: number;
  /** "Technic", "Speed Champions" … */ theme: string;
  /** with the themes above it: "Technic / Model / Supercar" */ path: string;
  parts: number;
  /** a parts list is there */ listed: boolean;
  /** not from the offline list */ online?: boolean;
}
/** a set as Rebrickable's service describes it */
export interface OnlineSet {
  num: string;
  name: string;
  year: number;
  theme: string;
  parts: number;
}
export interface OnlineLot {
  num: string;
  name: string;
  /** LDraw numbers and the plain part of a printed one, as Rebrickable lists them */ ldraw: string[];
  printOf?: string;
  color: number;
  colorName: string;
  colorLdraw: number[];
  qty: number;
  spare: boolean;
}
/** the same part, the same shape without its print, another mould of it, or not in the parts database */
export type Match = 0 | 1 | 2 | 3;
export interface Lot {
  /** Rebrickable's number and, where this program has no such part, its name */ num: string;
  name: string;
  /** the part in this program; empty when there is none */ part: string;
  how: Match;
  /** LDraw colour, and whether it is that very colour or only the closest */ color: number;
  exact: boolean;
  colorName: string;
  qty: number;
  spare: boolean;
}
export interface Element {
  element: number;
  num: string;
  part: string;
  how: Match;
  color: number;
  exact: boolean;
  colorName: string;
}
/** narrows a search down; what is left out does not matter */
export interface SetFilter {
  /** only sets with these numbers */ only?: (num: string) => boolean;
  /** beginning of the product line, such as "Technic" */ line?: string;
  kind?: SetKind;
  from?: number;
  to?: number;
}
/** one colour in which a part was made, with its element number */
export interface Made {
  element: number;
  color: number;
  exact: boolean;
  colorName: string;
  how: Match;
}
interface Row extends SetInfo {
  shard: number;
  words: string[];
  all: string;
}
type Head = { source: string; date: string; themes: [number, string, number][]; colours: [number, number, 0 | 1, string][] };
type Shard = { parts: [string, string, string, Match][]; sets: Record<string, number[]> };

const text = (b: Uint8Array) => new TextDecoder().decode(b[0] === 0x1f && b[1] === 0x8b ? gunzipSync(b) : b);
const split = (s: string) =>
  fold(s)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/** Polish subjects of sets; words for parts come from the parts library's own list */
const SUBJECTS: [RegExp, string][] = [
  [/^kopark\w*$/, 'excavator'],
  [/^(dzwig\w*|zuraw\w*)$/, 'crane'],
  [/^(ladowar\w*)$/, 'loader'],
  [/^(spychacz\w*|spychark\w*|buldozer\w*)$/, 'bulldozer'],
  [/^(ciezarow\w*|tir|tiry)$/, 'truck'],
  [/^wywrotk\w*$/, 'dump'],
  [/^(smieciark\w*)$/, 'garbage'],
  [/^(traktor\w*|ciagnik\w*)$/, 'tractor'],
  [/^(kombajn\w*)$/, 'harvester'],
  [/^(samochod\w*|auto|auta|autko)$/, 'car'],
  [/^(terenow\w*)$/, 'off'],
  [/^(wyscig\w*|rajdow\w*)$/, 'race'],
  [/^(motocykl\w*|motor|motory)$/, 'motorcycle'],
  [/^(rower\w*)$/, 'bike'],
  [/^(samolot\w*)$/, 'plane'],
  [/^(smiglow\w*|helikopter\w*)$/, 'helicopter'],
  [/^(statek|statk\w*)$/, 'ship'],
  [/^(lodz|lodk\w*|lodzi\w*)$/, 'boat'],
  [/^(pociag\w*)$/, 'train'],
  [/^(lokomotyw\w*)$/, 'locomotive'],
  [/^(tramwaj\w*)$/, 'tram'],
  [/^(autobus\w*)$/, 'bus'],
  [/^(rakiet\w*)$/, 'rocket'],
  [/^(wahadlow\w*|prom)$/, 'shuttle'],
  [/^(kosmi\w*|kosmos)$/, 'space'],
  [/^(ksiezyc\w*)$/, 'lunar'],
  [/^(policj\w*|policyj\w*|radiowoz\w*)$/, 'police'],
  [/^(straz|strazack\w*|strazy|pozarn\w*)$/, 'fire'],
  [/^(karetk\w*|ambulans\w*)$/, 'ambulance'],
  [/^(szpital\w*)$/, 'hospital'],
  [/^(zamek|zamk\w*)$/, 'castle'],
  [/^(rycer\w*)$/, 'knight'],
  [/^(pirat\w*|pirack\w*)$/, 'pirate'],
  [/^(smok\w*)$/, 'dragon'],
  [/^(dinozaur\w*)$/, 'dinosaur'],
  [/^(dom|domek|domu|domy)$/, 'house'],
  [/^(wiez\w*)$/, 'tower'],
  [/^(most|mostu|mosty)$/, 'bridge'],
  [/^(sklep\w*)$/, 'shop'],
  [/^(szkol\w*)$/, 'school'],
  [/^(farm\w*|gospodarstw\w*)$/, 'farm'],
  [/^(lotnisk\w*)$/, 'airport'],
  [/^(dworzec|dworc\w*|stacj\w*)$/, 'station'],
  [/^(zoo|zwierz\w*)$/, 'animal'],
  [/^(kon|konie|konik\w*)$/, 'horse'],
  [/^(swiat\w*|swieta|bozonarodz\w*)$/, 'christmas'],
  [/^(robot\w*)$/, 'robot'],
  [/^(gwiezdn\w*)$/, 'star'],
  [/^(wojn\w*)$/, 'wars'],
  [/^(kwiat\w*|bukiet\w*)$/, 'flower'],
  [/^(gitar\w*)$/, 'guitar'],
  [/^(silnik\w*)$/, 'motor'],
  [/^(duz\w*|wielk\w*)$/, 'large'],
  [/^(czerwon\w*)$/, 'red'],
  [/^(niebiesk\w*)$/, 'blue'],
  [/^(zolt\w*)$/, 'yellow'],
  [/^(zielon\w*)$/, 'green'],
  [/^(czarn\w*)$/, 'black'],
  [/^(bial\w*)$/, 'white'],
];
/** words that say nothing about which set is meant */
const IDLE = /^(lego|zestaw\w*|set|sets|nr|numer|number|the|a|an|of|z|ze|w|do|dla|i|and|with|for|klock\w*|model\w*)$/;

export class SetList {
  source = '';
  date = '';
  rows: SetInfo[] = [];
  private list: Row[] = [];
  private byNum = new Map<string, Row>();
  private byCode = new Map<string, Row>();
  private colours = new Map<number, [code: number, exact: boolean, name: string]>();
  private shards = new Map<number, Promise<Shard>>();
  private elements?: Promise<Map<number, [string, number, string, Match]>>;
  private opening?: Promise<void>;
  private read: (file: string) => Promise<Uint8Array>;
  constructor(read: (file: string) => Promise<Uint8Array>) {
    this.read = read;
  }
  /** loads the list once; a failed attempt can be repeated */
  private related?: Promise<Kin>;
  open(): Promise<void> {
    return (this.opening ??= this.read('sets.bin')
      .then(b => this.parse(text(b)))
      .catch(e => {
        this.opening = undefined;
        throw e;
      }));
  }
  private parse(t: string) {
    const cut = t.indexOf('\n');
    const head: Head = JSON.parse(t.slice(0, cut));
    this.source = head.source;
    this.date = head.date;
    for (const [id, code, exact, name] of head.colours) this.colours.set(id, [code, !!exact, name]);
    const themes = new Map(head.themes.map(([id, name, up]) => [id, { name, up }]));
    const path = (id: number): string => {
      const h = themes.get(id);
      return !h ? '' : h.up && h.up !== id ? `${path(h.up)} / ${h.name}` : h.name;
    };
    const paths = new Map(head.themes.map(([id]) => [id, path(id)]));
    this.list = t
      .slice(cut + 1)
      .split('\n')
      .map(l => {
        const [num, name, year, theme, parts, shard] = l.split('\t');
        const p = paths.get(+theme) ?? '';
        const words = split(name);
        return {
          num,
          name,
          year: +year,
          theme: themes.get(+theme)?.name ?? '',
          path: p,
          parts: +parts,
          listed: +shard >= 0,
          shard: +shard,
          words,
          all: ' ' + [...words, ...split(p), year].join(' ') + ' ',
        };
      });
    this.rows = this.list;
    this.byNum = new Map(this.list.map(r => [r.num, r]));
    this.byCode = new Map(this.list.map(r => [r.num.toLowerCase(), r]));
  }
  /** a set by its number, with or without the version: "42115" or "42115-1" */
  get(num: string): SetInfo | undefined {
    return this.byNum.get(num) ?? this.byNum.get(num + '-1');
  }
  /** Sets for a number, a name in English or Polish, a theme, a year or a mix of them; the most likely first. */
  search(q: string, limit = 200, f: SetFilter = {}): SetInfo[] {
    const some = f.line || f.kind || f.from || f.to || f.only;
    const from = some
      ? this.list.filter(
          r =>
            (!f.line || r.path === f.line || r.path.startsWith(f.line + ' /')) &&
            r.year >= (f.from || 0) &&
            r.year <= (f.to || 9999) &&
            (!f.only || f.only(r.num)) &&
            (!f.kind || isKind(r, f.kind)),
        )
      : this.list;
    // everything of that kind, the newest and largest first
    if (some && !split(q).some(w => !IDLE.test(w))) return [...from].sort((a, b) => b.year - a.year || b.parts - a.parts).slice(0, limit);
    const l = this.match(q, limit, 0, from) ?? this.match(q, limit, 1, from) ?? [];
    if (some) return l;
    // numbers with letters or points in them, such as K8672 or 700.1-1
    const code = q
      .replace(/\b(lego|zestaw|set|nr|no\.?|numer|number)\b/gi, ' ')
      .trim()
      .toLowerCase();
    const one =
      this.byCode.get(q.trim().toLowerCase()) ??
      this.byCode.get(code) ??
      (/\d/.test(code) || !l.length ? this.byCode.get(code + '-1') : undefined);
    return one ? [one, ...l.filter(r => r !== one)].slice(0, limit) : l;
  }
  /** with at most `spare` of the words missing; nothing at all is undefined */
  private match(q: string, limit: number, spare: number, rows: Row[]): SetInfo[] | undefined {
    const n = /^\s*(\d{3,7})(-\d+)?\s*$/.exec(q);
    const typed = split(q).filter(w => !IDLE.test(w));
    if (!typed.length || (spare && typed.length <= spare + 1 && typed.length < 3)) return undefined;
    // every word may stand for itself or for its English meaning
    const terms = typed.map(w => {
      const s = SUBJECTS.find(x => x[0].test(w));
      const e = s ? [s[1]] : toEnglish([w]).filter(x => x !== w && x !== 'with' && x !== 'without');
      return [w, ...(e.length ? [e[e.length - 1]] : [])];
    });
    const out: [number, Row][] = [];
    for (const r of rows) {
      let s = 0;
      const id = r.num.replace(/-\d+$/, '');
      const direct = n ? r.num === n[1] + (n[2] ?? '-1') : typed.length === 1 && r.num === typed[0];
      if (direct) s -= 1000;
      else if (n && id === n[1]) s -= 800;
      else if (n && id.startsWith(n[1])) s -= 300;
      else {
        let miss = 0;
        for (const alt of terms) {
          const at = alt.map(w =>
            r.words.includes(w) ? 0 : id === w ? 0 : r.all.includes(' ' + w + ' ') ? 6 : w.length > 2 && r.all.includes(' ' + w) ? 14 : 99,
          );
          const best = Math.min(...at);
          if (best === 99 && ++miss > spare) break;
          // another year than the one typed is further off than a missing colour
          s += best < 99 ? best : /^(19|20)\d\d$/.test(alt[0]) ? 60 : 30;
        }
        if (miss > spare) continue;
        s += Math.max(0, r.words.length - terms.length) * 2;
      }
      // among equals: sets with a parts list, large ones, newer ones
      if (!r.listed) s += 40;
      s -= Math.min(20, Math.log2(1 + r.parts) * 1.6);
      s -= Math.max(0, r.year - 1990) / 8;
      out.push([s, r]);
    }
    if (!out.length) return undefined;
    return out
      .sort((a, b) => a[0] - b[0] || b[1].year - a[1].year)
      .slice(0, limit)
      .map(o => o[1]);
  }
  /** the parts list of a set; empty when the source has none */
  async inventory(num: string): Promise<Lot[]> {
    await this.open();
    const r = this.byNum.get(num) ?? this.byNum.get(num + '-1');
    if (!r?.listed) return [];
    const s = await this.shard(r.shard);
    const l = s.sets[r.num] ?? [];
    const out: Lot[] = [];
    for (let i = 0; i < l.length; i += 3) {
      const [num, name, id, how] = s.parts[l[i]];
      const [color, exact, colorName] = this.colour(l[i + 1]);
      out.push({ num, name, part: how === 3 ? '' : id || num, how, color, exact, colorName, qty: Math.abs(l[i + 2]), spare: l[i + 2] < 0 });
    }
    return out;
  }
  /** which parts count as one another; asked for when a model is compared with a parts list */
  kin(): Promise<Kin> {
    return (this.related ??= this.read('kin.bin')
      .then(b => new Kin(JSON.parse(text(b))))
      .catch(e => {
        this.related = undefined;
        throw e;
      }));
  }
  private shard(i: number): Promise<Shard> {
    let p = this.shards.get(i);
    if (!p) {
      p = this.read(`i${i}.bin`).then(b => JSON.parse(text(b)) as Shard);
      p.catch(() => this.shards.delete(i));
      this.shards.set(i, p);
    }
    return p;
  }
  /** The sets that contain a part, by its number here or at Rebrickable, or one element of it; the newest first. Reads every parts list. */
  async setsWith(
    want: { part?: string; num?: string; colorName?: string },
    progress?: (share: number) => void,
  ): Promise<{ set: SetInfo; qty: number }[]> {
    await this.open();
    const all = [...new Set(this.list.filter(r => r.listed).map(r => r.shard))];
    const out: { set: SetInfo; qty: number }[] = [];
    let done = 0;
    const one = async (i: number) => {
      const kept = this.shards.has(i);
      const s = await this.shard(i);
      // the whole list at once would take a lot of memory
      if (!kept) this.shards.delete(i);
      const hits = new Set(
        s.parts.flatMap((p, k) => ((want.num ? p[0] === want.num : (p[2] || p[0]) === want.part && p[3] < 3) ? [k] : [])),
      );
      if (hits.size)
        for (const [num, l] of Object.entries(s.sets)) {
          let qty = 0;
          for (let k = 0; k < l.length; k += 3)
            if (hits.has(l[k]) && l[k + 2] > 0 && (!want.colorName || this.colour(l[k + 1])[2] === want.colorName)) qty += l[k + 2];
          const set = qty && this.byNum.get(num);
          if (set) out.push({ set, qty });
        }
      progress?.(++done / all.length);
    };
    const work = [...all];
    await Promise.all(
      [1, 2, 3, 4].map(async () => {
        for (let i = work.shift(); i !== undefined; i = work.shift()) await one(i);
      }),
    );
    return out.sort((a, b) => b.set.year - a.set.year || b.qty - a.qty);
  }
  /** the LDraw colour for one of Rebrickable's */
  colour(id: number): [number, boolean, string] {
    return this.colours.get(id) ?? [7, false, ''];
  }
  /** the part and colour behind an element number, as printed in instructions and on the bags of spare parts */
  async element(n: number): Promise<Element | undefined> {
    const e = (await this.everyElement()).get(n);
    if (!e) return undefined;
    const [color, exact, colorName] = this.colour(e[1]);
    return { element: n, num: e[0], part: e[3] === 3 ? '' : e[2] || e[0], how: e[3], color, exact, colorName };
  }
  /** every colour in which this part was made, with the numbers LEGO gives to a part in one colour */
  async made(part: string): Promise<Made[]> {
    const out: Made[] = [];
    for (const [element, [num, c, id, how]] of await this.everyElement()) {
      if (how > 2 || (id || num) !== part) continue;
      const [color, exact, colorName] = this.colour(c);
      out.push({ element, color, exact, colorName, how });
    }
    return out.sort((a, b) => a.how - b.how || a.colorName.localeCompare(b.colorName, 'en') || a.element - b.element);
  }
  private async everyElement() {
    await this.open();
    return (this.elements ??= this.read('elements.bin')
      .then(b => {
        const m = new Map<number, [string, number, string, Match]>();
        let at = 0;
        for (const l of text(b).split('\n')) {
          const [step, num, colour, id, how] = l.split('\t');
          m.set((at += +step), [num, +colour, id, +how as Match]);
        }
        return m;
      })
      .catch(e => {
        this.elements = undefined;
        throw e;
      }));
  }
}

/** Lots from the online service, matched with this program's parts by the same rules as the offline list. */
export function ownLots(lots: OnlineLot[], lib: Pick<PartsLibrary, 'resolve' | 'byId'>, list: Pick<SetList, 'colour'>): Lot[] {
  const shape = (n?: string) => {
    const k = n ? lib.resolve(n) : undefined;
    return k && !/^~/.test(lib.byId.get(k)!.name) ? k : undefined;
  };
  const mould = (n?: string) => {
    const b = /^(\d+)[a-z]?$/.exec(n ?? '')?.[1];
    if (!b) return undefined;
    for (const x of ['', 'd', 'c', 'b', 'a']) if (shape(b + x)) return shape(b + x);
    return undefined;
  };
  return lots.map(l => {
    const same = shape(l.num) ?? l.ldraw.map(shape).find(Boolean);
    const bare = l.printOf ?? /^(\d+[a-z]?)(?:pr|pat|p)\w+$/.exec(l.num)?.[1];
    const plain = same ? undefined : shape(bare);
    const other = same || plain ? undefined : (mould(l.num) ?? mould(bare));
    const how: Match = same ? 0 : plain ? 1 : other ? (bare ? 1 : 2) : 3;
    const [color, exact] = list.colour(l.color);
    const direct = l.colorLdraw[0];
    return {
      num: l.num,
      name: l.name,
      part: same ?? plain ?? other ?? '',
      how,
      color: direct ?? color,
      exact: direct !== undefined || exact,
      colorName: l.colorName,
      qty: l.qty,
      spare: l.spare,
    };
  });
}

export interface Coverage {
  total: number;
  /** pieces by how well they are matched */ same: number;
  plain: number;
  mould: number;
  missing: number;
  /** pieces shown in the closest colour only */ tinted: number;
}
export function coverage(lots: Lot[]): Coverage {
  const c: Coverage = { total: 0, same: 0, plain: 0, mould: 0, missing: 0, tinted: 0 };
  for (const l of lots) {
    if (l.spare) continue;
    c.total += l.qty;
    c[(['same', 'plain', 'mould', 'missing'] as const)[l.how]] += l.qty;
    if (l.how < 3 && !l.exact) c.tinted += l.qty;
  }
  return c;
}
type Piece = { part: string; color: number };
/** How far the parts of a set go for a model: in the right colours, and in any colour. */
export function enough(model: Piece[], lots: Lot[], lib: Pick<PartsLibrary, 'resolve'>) {
  const same = new Map<string, number>(),
    any = new Map<string, number>();
  const id = (p: string) => lib.resolve(p) ?? p;
  for (const l of lots) {
    if (!l.part) continue;
    const p = id(l.part);
    any.set(p, (any.get(p) ?? 0) + l.qty);
    same.set(`${p}|${l.color}`, (same.get(`${p}|${l.color}`) ?? 0) + l.qty);
  }
  const take = (m: Map<string, number>, k: string) => {
    const n = m.get(k) ?? 0;
    if (n) m.set(k, n - 1);
    return n > 0;
  };
  let exact = 0,
    shape = 0;
  const lack = new Map<string, number>();
  for (const b of model) {
    if (take(same, `${id(b.part)}|${b.color}`)) exact++;
    if (take(any, id(b.part))) shape++;
    else lack.set(id(b.part), (lack.get(id(b.part)) ?? 0) + 1);
  }
  return { total: model.length, exact, shape, lack: [...lack].sort((a, b) => b[1] - a[1]) };
}

/** Which parts stand for each other when the pieces of a model are counted (sets/kin.bin, made by scripts/build-sets.ts). */
export class Kin {
  private group = new Map<string, number>();
  private pieces: Record<string, string[]>;
  constructor(data: { kin: string[][]; made: Record<string, string[]> }) {
    data.kin.forEach((g, i) => g.forEach(id => this.group.set(id, i)));
    this.pieces = data.made;
  }
  /** the same for all moulds and prints of one part */
  family(id: string): string {
    const g = this.group.get(id);
    return g === undefined ? id : '#' + g;
  }
  /** the pieces that a part is made of, when a file can draw it in pieces: the two halves of a hinge, a cylinder and its rod */
  made(id: string): string[] {
    return this.pieces[id] ?? [];
  }
}
export interface Supply {
  /** pieces of the list that this program has, and how many of them the model holds */ total: number;
  used: number;
  /** of these: another mould of the part, with another print or none */ other: number;
  /** pieces in the model that the list does not have */ extra: number;
  /** pieces of the list that are not in the parts database */ missing: number;
  lots: { lot: Lot; used: number }[];
}
/**
 * How much of a parts list is in a model: colours first, then the same shape in another colour, then another mould or print of the
 * part, and last parts that the model has in pieces.
 */
export function supply(model: Piece[], lots: Lot[], lib: Pick<PartsLibrary, 'resolve' | 'byId'>, kin?: Kin): Supply {
  const id = (p: string) => lib.resolve(p) ?? p;
  const left = new Map<string, number>();
  for (const b of model) {
    // the spring of a shock absorber in pieces is no part of its own in a list
    if (/^~?Spring for .*Shock|^Technic Shock Absorber \S+( Damped)? Spring/.test(lib.byId.get(id(b.part))?.name ?? '')) continue;
    const k = `${id(b.part)}|${b.color}`;
    left.set(k, (left.get(k) ?? 0) + 1);
  }
  const rows = lots.filter(l => !l.spare && l.part).map(lot => ({ lot, used: 0 }));
  const take = (r: (typeof rows)[0], k: string) => {
    const n = Math.min(r.lot.qty - r.used, left.get(k) ?? 0);
    r.used += n;
    left.set(k, (left.get(k) ?? 0) - n);
  };
  for (const r of rows) take(r, `${id(r.lot.part)}|${r.lot.color}`);
  const rest = new Map<string, string[]>();
  for (const [k, n] of left) if (n) rest.set(k.split('|')[0], [...(rest.get(k.split('|')[0]) ?? []), k]);
  for (const r of rows) for (const k of rest.get(id(r.lot.part)) ?? []) take(r, k);
  let other = 0;
  if (kin) {
    const spare = new Map<string, number>();
    for (const [k, n] of left) if (n) spare.set(kin.family(k.split('|')[0]), (spare.get(kin.family(k.split('|')[0])) ?? 0) + n);
    left.clear();
    for (const r of rows) {
      const f = kin.family(id(r.lot.part));
      const n = Math.min(r.lot.qty - r.used, spare.get(f) ?? 0);
      if (!n) continue;
      r.used += n;
      other += n;
      spare.set(f, spare.get(f)! - n);
    }
    for (const r of rows) {
      if (r.used >= r.lot.qty) continue;
      const need = new Map<string, number>();
      for (const p of kin.made(id(r.lot.part))) need.set(kin.family(p), (need.get(kin.family(p)) ?? 0) + 1);
      if (!need.size) continue;
      const n = Math.min(r.lot.qty - r.used, ...[...need].map(([f, q]) => Math.floor((spare.get(f) ?? 0) / q)));
      for (const [f, q] of need) spare.set(f, (spare.get(f) ?? 0) - n * q);
      r.used += n;
    }
    for (const [f, n] of spare) left.set(f, n);
  }
  return {
    total: rows.reduce((s, r) => s + r.lot.qty, 0),
    used: rows.reduce((s, r) => s + r.used, 0),
    other,
    extra: [...left.values()].reduce((a, b) => a + b, 0),
    missing: lots.reduce((s, l) => s + (l.spare || l.part ? 0 : l.qty), 0),
    lots: rows,
  };
}

/** Lays the parts of a set out on the ground, sorted by kind and size, every lot in its own field. */
export function layOut(
  lots: Lot[],
  lib: Pick<PartsLibrary, 'get'>,
): { items: { part: string; color: number; m: number[]; g: number }[]; groups: { id: number; name: string }[] } {
  const fields = lots
    .filter(l => l.part && !l.spare)
    .flatMap(l => {
      const def = lib.get(l.part);
      if (!def) return [];
      const [x0, , z0, x1, y1, z1] = def.bb;
      const w = Math.ceil((x1 - x0) / 20) + 1,
        d = Math.ceil((z1 - z0) / 20) + 1;
      // rows are filled across; a field is about as deep as it is wide
      const per = Math.max(1, Math.min(l.qty, Math.ceil(Math.sqrt((l.qty * d) / w))));
      return [{ l, def, w, d, per, cols: per * w, rows: Math.ceil(l.qty / per) * d, off: [(x0 + x1) / 2, y1, (z0 + z1) / 2] }];
    });
  fields.sort((a, b) => (a.def.cat < b.def.cat ? -1 : a.def.cat > b.def.cat ? 1 : 0) || b.rows - a.rows || (a.def.id < b.def.id ? -1 : 1));
  const area = fields.reduce((s, f) => s + (f.cols + 1) * (f.rows + 1), 0);
  const width = Math.max(24, ...fields.map(f => f.cols), Math.ceil(Math.sqrt(area) * 1.25));
  const items: { part: string; color: number; m: number[]; g: number }[] = [],
    groups: { id: number; name: string }[] = [];
  let x = 0,
    z = 0,
    deep = 0;
  for (const f of fields) {
    if (x && x + f.cols > width) {
      x = 0;
      z += deep + 1;
      deep = 0;
    }
    const g = groups.length + 1;
    groups.push({ id: g, name: `${f.l.qty}× ${f.def.name.replace(/\s+/g, ' ')}` });
    for (let i = 0; i < f.l.qty; i++) {
      const cx = (x + (i % f.per) * f.w + (f.w - 1) / 2) * 20,
        cz = (z + Math.floor(i / f.per) * f.d + (f.d - 1) / 2) * 20;
      items.push({ part: f.def.id, color: f.l.color, m: [cx - f.off[0], -f.off[1], cz - f.off[2], 1, 0, 0, 0, 1, 0, 0, 0, 1], g });
    }
    x += f.cols + 1;
    deep = Math.max(deep, f.rows);
  }
  return { items, groups };
}
