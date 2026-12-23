/** Lays the building manual out as a PDF: cover, facts, parts list, steps and costs. */
import { jsPDF } from 'jspdf';
import { offscreen, type Shot } from '../../render/offscreen.ts';
import { colorInfo } from '../../render/colors.ts';
import { visible, type Manual } from '../../core/instructions/steps.ts';
import { costs, SOURCE, type Lot, type Price } from '../../core/pricing/bom.ts';
import { money, type Currency } from '../../core/pricing/estimate.ts';
import { FRONT, side, type Item } from './side.ts';
import { count } from '../../core/text.ts';
import { tr } from '../i18n/i18n.ts';
export interface PdfInput {
  name: string;
  app: string;
  items: Item[];
  manual: Manual;
  lots: Lot[];
  currency: Currency;
  size: number[];
  mass: number;
  notes: string[];
  perPage?: number;
  progress?: (f: number, note: string) => void;
  stopped?: () => boolean;
}
const W = 297,
  H = 210,
  M = 12;
const INK = '#17202a',
  SOFT = '#5b6875',
  LINE = '#d6dde4',
  TINT = '#e9eff5',
  GOLD = '#ffc83d';
const base64 = (b: Uint8Array) => {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
};

export async function makePdf(o: PdfInput): Promise<Uint8Array | null> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
  for (const [f, w] of [
    ['regular', 'normal'],
    ['semibold', 'bold'],
  ]) {
    const r = await fetch(new URL(`fonts/${f}.ttf`, document.baseURI));
    if (!r.ok) throw new Error('The manual font could not be read.');
    doc.addFileToVFS(f + '.ttf', base64(new Uint8Array(await r.arrayBuffer())));
    doc.addFont(f + '.ttf', 'Inter', w);
  }
  /** as it is, for names the user gave and lines that are already in the right language */
  const raw = (t: string, x: number, y: number, size: number, c = INK, bold = false, extra: object = {}) => {
    doc.setFont('Inter', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(c);
    doc.text(t, x, y, extra);
  };
  const text: typeof raw = (t, ...a) => raw(tr(t), ...a);
  const clip = (t: string, w: number, size: number, lines = 1, bold = false): string[] => {
    doc.setFont('Inter', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    const l = doc.splitTextToSize(t, w) as string[];
    if (l.length <= lines) return l;
    const c = l.slice(0, lines);
    let e = c[lines - 1];
    while (e.length > 1 && doc.getTextWidth(e + '…') > w) e = e.slice(0, -1);
    c[lines - 1] = e.trimEnd() + '…';
    return c;
  };
  const by = new Map(o.items.map(i => [i.id, i]));
  const shot = (l: Item[], fresh?: Set<number>): Shot[] => l.map(i => ({ def: i.def, color: i.color, m: i.m, hot: fresh?.has(i.id) }));
  const px = (mm: number) => Math.round(mm * 7);
  const picture = (
    l: Shot[],
    x: number,
    y: number,
    w: number,
    h: number,
    v: { dir?: [number, number, number]; pad?: number; scale?: number } = {},
  ) => {
    const k = v.scale ?? 1;
    doc.addImage(
      offscreen().url(l, px(w * k), px(h * k), { dir: v.dir, bg: '#ffffff', pad: v.pad ?? 0.05, type: 'image/jpeg', q: 0.86 }),
      'JPEG',
      x,
      y,
      w,
      h,
    );
  };
  const thumbs = new Set<string>();
  const thumb = (l: Lot, x: number, y: number, s: number) => {
    const def = by.get(l.ids[0])!.def;
    const flat = def.bb[4] - def.bb[1] < 0.4 * Math.max(def.bb[3] - def.bb[0], def.bb[5] - def.bb[2]);
    const url = thumbs.has(l.key)
      ? ''
      : offscreen().url([{ def, color: l.color, m: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1] }], 150, 150, {
          dir: flat ? [0.6, 0.95, 1] : FRONT,
          bg: TINT,
          type: 'image/jpeg',
          q: 0.85,
        });
    if (url) {
      thumbs.add(l.key);
      seen.set(l.key, url);
    }
    doc.addImage(seen.get(l.key)!, 'JPEG', x, y, s, s, l.key, 'FAST');
  };
  const seen = new Map<string, string>();
  let page = 1;
  const foot = () => {
    raw(o.name, M, H - 6, 7.5, SOFT);
    text(String(page), W - M, H - 6, 7.5, SOFT, false, { align: 'right' });
  };
  const next = () => {
    foot();
    doc.addPage();
    page++;
  };
  let last = performance.now();
  const breathe = async (f: number, note: string) => {
    if (performance.now() - last > 40) {
      o.progress?.(f, note);
      await new Promise(r => setTimeout(r, 0));
      last = performance.now();
    }
    return !o.stopped?.();
  };
  const cm = (v: number) => (v < 10 ? v.toFixed(1) : v.toFixed(0));
  const cost = costs(o.lots, o.currency);
  const steps = o.manual.steps;
  // cover
  doc.setFillColor(GOLD);
  doc.rect(0, 0, 7, H, 'F');
  picture(shot(o.items), 20, 34, W - 34, H - 62, { scale: 1.25 });
  clip(o.name, W - 60, 30, 1, true).forEach(t => raw(t, 20, 25, 30, INK, true));
  text(
    `${count(o.items.length, 'part')}   ·   ${count(steps.length, 'step')}   ·   ${cm(o.size[0])} × ${cm(o.size[2])} × ${cm(o.size[1])} cm   ·   ${o.mass < 1000 ? `${o.mass.toFixed(0)} g` : `${(o.mass / 1000).toFixed(2)} kg`}`,
    20,
    H - 17,
    12,
    SOFT,
  );
  if (!(await breathe(0.02, 'Cover'))) return null;
  // facts
  next();
  text('Overview', M, 20, 18, INK, true);
  const vs: [string, [number, number, number], string][] = [
    ['Front', [0, 0.02, 1], `${cm(o.size[0])} cm wide, ${cm(o.size[1])} cm high`],
    ['Side', [1, 0.02, 0], `${cm(o.size[2])} cm long`],
    ['Top', [0, 1, 0.001], ''],
    ['Back', [0, 0.02, -1], ''],
  ];
  const bw = (W - 2 * M - 8) / 2,
    bh = 62;
  vs.forEach(([n, d, t], i) => {
    const x = M + (i % 2) * (bw * 0.62 + 6),
      y = 28 + Math.floor(i / 2) * (bh + 18);
    doc.setDrawColor(LINE);
    doc.roundedRect(x, y, bw * 0.62, bh + 11, 2, 2, 'S');
    picture(shot(o.items), x + 2, y + 2, bw * 0.62 - 4, bh - 2, { dir: d });
    text(n, x + 4, y + bh + 7, 9, INK, true);
    if (t) text(t, x + bw * 0.62 - 4, y + bh + 7, 8, SOFT, false, { align: 'right' });
  });
  {
    const x = M + bw * 1.24 + 18;
    let y = 34;
    const w = W - M - x;
    const row = (a: string, b: string) => {
      text(a, x, y, 9.5, SOFT);
      text(b, x + w, y, 9.5, INK, true, { align: 'right' });
      y += 7;
    };
    row('Parts', o.items.length.toLocaleString('en'));
    row('Different parts and colours', o.lots.length.toLocaleString('en'));
    row('Weight', `${o.mass.toFixed(0)} g`);
    row('Size (W × L × H)', `${cm(o.size[0])} × ${cm(o.size[2])} × ${cm(o.size[1])} cm`);
    if (o.manual.sections.length > 1) row('Sections', String(o.manual.sections.length));
    row(cost.bySource.estimate.lots === o.lots.length ? 'Estimated cost' : 'Cost', money(cost.total, o.currency));
    y += 3;
    doc.setDrawColor(LINE);
    doc.line(x, y - 4, x + w, y - 4);
    for (const n of o.notes) {
      doc.setFont('Inter', 'normal');
      doc.setFontSize(9);
      for (const l of doc.splitTextToSize(tr(n), w) as string[]) {
        raw(l, x, y + 2, 9, SOFT);
        y += 4.6;
      }
      y += 2.5;
    }
  }
  // parts
  const cols = 6,
    cw = (W - 2 * M) / cols,
    ch = 29,
    rows = 6;
  for (let i = 0; i < o.lots.length; i++) {
    const k = i % (cols * rows);
    if (k === 0) {
      next();
      text(i ? 'Parts, continued' : 'Parts', M, 18, 16, INK, true);
    }
    const l = o.lots[i];
    const x = M + (k % cols) * cw,
      y = 23 + Math.floor(k / cols) * ch;
    doc.setFillColor(TINT);
    doc.setDrawColor(LINE);
    doc.roundedRect(x, y, cw - 2.5, ch - 2.5, 1.5, 1.5, 'F');
    thumb(l, x + 1.5, y + 1.5, 16);
    text(`${l.qty}×`, x + 19, y + 7.5, 13, INK, true);
    const c = colorInfo(l.color);
    doc.setFillColor(c.hex);
    doc.setDrawColor('#9aa6b2');
    doc.circle(x + 20.4, y + 12.4, 1.3, 'FD');
    clip(tr(l.colorName), cw - 27, 6.6, 2).forEach((t, q) => raw(t, x + 23, y + 13.2 + q * 2.8, 6.6, SOFT));
    clip(tr(l.name), cw - 6, 6.4, 2).forEach((t, q) => raw(t, x + 2, y + 20.2 + q * 2.7, 6.4, INK));
    text(l.part, x + cw - 4.5, y + 4.6, 6.4, SOFT, false, { align: 'right' });
    if (!(await breathe(0.03 + (0.17 * i) / o.lots.length, 'Parts list'))) return null;
  }
  // steps
  const lot = new Map<number, Lot>();
  for (const l of o.lots) for (const i of l.ids) lot.set(i, l);
  const per = o.perPage ?? (steps.length <= 24 ? 2 : steps.length <= 120 ? 4 : 6);
  const gc = per === 1 ? 1 : per === 6 ? 3 : 2,
    gr = per <= 2 ? 1 : 2;
  const sw = (W - 2 * M - (gc - 1) * 5) / gc,
    sh = (H - 2 * M - 4 - (gr - 1) * 5) / gr;
  let was = FRONT,
    sec = -1;
  for (let i = 0; i < steps.length; i++) {
    const k = i % per;
    if (k === 0) next();
    const s = steps[i];
    const x = M + (k % gc) * (sw + 5),
      y = M - 1 + Math.floor(k / gc) * (sh + 5);
    const v = visible(o.manual, i);
    const l = v.ids.map(q => by.get(q)!);
    doc.setDrawColor(LINE);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, y, sw, sh, 2, 2, 'S');
    const need = new Map<Lot, number>();
    for (const q of s.add) {
      const a = lot.get(q)!;
      need.set(a, (need.get(a) ?? 0) + 1);
    }
    const ts = per <= 2 ? 15 : per === 4 ? 11.5 : 9.5;
    const n = [...need];
    const line = Math.max(1, Math.floor((sw - 26) / (ts + 2)));
    const nr = Math.ceil(n.length / line);
    const bh2 = nr ? nr * (ts + 5) + 2 : 0;
    if (nr) {
      doc.setFillColor(TINT);
      doc.roundedRect(x + 22, y + 2, Math.min(n.length, line) * (ts + 2) + 2, bh2, 1.5, 1.5, 'F');
    }
    const dir = side(l, v.fresh);
    const top = y + Math.max(bh2 + 3, 13);
    picture(shot(l, s.join ? undefined : v.fresh), x + 1.5, top, sw - 3, y + sh - top - 1.5, { dir });
    n.forEach(([a, c], q) => {
      const tx = x + 23 + (q % line) * (ts + 2),
        ty = y + 3 + Math.floor(q / line) * (ts + 5);
      thumb(a, tx, ty, ts);
      text(`${c}×`, tx + 0.5, ty + ts + 3, 8, INK, true);
    });
    text(String(i + 1), x + 4, y + 11, per <= 2 ? 26 : 21, INK, true);
    const note: string[] = [];
    if (s.section !== sec) {
      sec = s.section;
      if (o.manual.sections.length > 1) note.push(o.manual.sections[sec].name);
    }
    if (s.join) note.push('Join to the rest');
    if (s.loose) note.push('Not attached yet');
    if (dir !== was && i) note.push('Turn the model around');
    was = dir;
    note.forEach((t, q) => text(t, x + 4, y + sh - 4 - (note.length - 1 - q) * 4, 8, '#8a5c00', true));
    if (!(await breathe(0.2 + (0.72 * i) / steps.length, `Step ${i + 1} of ${steps.length}`))) return null;
  }
  // costs
  next();
  text('Cost', M, 20, 18, INK, true);
  text(money(cost.total, o.currency), M, 33, 24, INK, true);
  let y = 42;
  for (const s of ['bricklink', 'yours', 'estimate'] as Price['source'][]) {
    const b = cost.bySource[s];
    if (!b.lots) continue;
    text(`${SOURCE[s]}: ${money(b.total, o.currency)} for ${count(b.pieces, 'part')}`, M, y, 10, SOFT);
    y += 6;
  }
  text('Estimates come from weight, kind and colour. They are not offers. Postage is not included.', M, y + 1, 9, SOFT);
  y += 10;
  text('Most expensive lots', M, y, 11, INK, true);
  y += 6;
  for (const l of [...o.lots].sort((a, b) => b.price.unit * b.qty - a.price.unit * a.qty).slice(0, 18)) {
    text(`${l.qty}×`, M, y, 9, INK, true);
    raw(clip(`${tr(l.name)}, ${tr(l.colorName)}`, 120, 9)[0], M + 12, y, 9, INK);
    text(l.part, M + 138, y, 9, SOFT);
    text(SOURCE[l.price.source], M + 165, y, 9, SOFT);
    text(money(l.price.unit * l.qty, o.currency), M + 215, y, 9, INK, true, { align: 'right' });
    y += 5.8;
  }
  text(
    `Made with ${o.app}. This is an unofficial manual. LEGO® is a trademark of the LEGO Group, which does not sponsor, authorise or endorse it.`,
    M,
    H - 17,
    7.5,
    SOFT,
  );
  text('Part shapes: LDraw Parts Library, ldraw.org, CC BY 2.0 and CC BY 4.0.', M, H - 13, 7.5, SOFT);
  foot();
  o.progress?.(0.97, 'Writing the file');
  await new Promise(r => setTimeout(r, 0));
  doc.setProperties({ title: o.name, creator: o.app });
  return new Uint8Array(doc.output('arraybuffer'));
}
