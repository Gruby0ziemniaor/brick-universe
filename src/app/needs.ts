/** What the open project has to meet: kept with it, and measured against the model. */
import { app, lib, model, touched } from './studio.ts';
import { runCheck } from './check.ts';
import { Store } from './store.ts';
import { loadPrices, prices } from './prices.ts';
import { addNeeds, checkNeed, readNeeds, type Facts, type Need, type NeedState } from '../core/manager/needs.ts';
import { mechanics } from '../core/manager/mechanics.ts';
import { planOffline } from '../core/ai/plan.ts';
import { costs, partsList } from '../core/pricing/bom.ts';
import { placed } from '../core/model/model.ts';
import { fold } from '../core/text.ts';
import { colorInfo } from '../render/colors.ts';

/** counts changes, for the panels that show them */
export const noted = new Store({ n: 0 });
const set = (l: Need[]) => {
  const p = app.state.project;
  if (!p) return;
  p.needs = l;
  noted.set({ n: noted.state.n + 1 });
  touched();
};
/** limits are taken from the words; a sentence without one is kept as a note */
export function remember(text: string) {
  const t = text.trim().replace(/[.!]+$/, '');
  if (!t) return;
  const found = readNeeds(t);
  if (/\b(kolor\w*|colou?rs?)\b/.test(fold(t))) {
    const p = planOffline(t);
    if (p.understood.some(u => u.startsWith('Colours'))) found.push({ kind: 'colour', colour: p.colors.main, text: t });
  }
  set(addNeeds(app.state.project?.needs ?? [], found.length ? found : [{ kind: 'note', text: t }]));
}
export function forgetNeeds(id?: number): number {
  const l = app.state.project?.needs ?? [];
  if (l.length) set(id === undefined ? [] : l.filter(n => n.id !== id));
  return l.length;
}
export async function needStates(): Promise<{ need: Need; state: NeedState }[]> {
  const l = app.state.project?.needs ?? [];
  if (!l.length) return [];
  const bricks = [...model.bricks.values()].filter(b => !b.hide);
  const r = bricks.length ? await runCheck() : null;
  const f: Facts = { parts: bricks.length, mass: r?.mass ?? 0, size: { length: 0, width: 0, height: 0 } };
  if (r) {
    const [width, height, length] = r.size;
    f.size = { length, width, height };
    if (l.some(n => n.kind === 'speed')) {
      const d = mechanics(placed(bricks, lib), r).drive;
      f.speed = d ? d.speed / 100 : 0;
    }
    const money = l.find(n => n.kind === 'price');
    if (money?.currency) {
      await loadPrices();
      const lots = partsList(bricks, id => lib.get(id), {
        currency: money.currency as typeof app.state.settings.currency,
        known: prices.state.known,
        facts: prices.state.facts,
      });
      f.price = { value: costs(lots, money.currency as typeof app.state.settings.currency).total, currency: money.currency };
    }
    // the colour that covers most of the model by weight
    const by = new Map<number, number>();
    for (const b of bricks) by.set(b.color, (by.get(b.color) ?? 0) + (lib.get(b.part)?.mass ?? 0));
    f.colour = [...by].sort((a, b) => b[1] - a[1])[0]?.[0];
  }
  return l.map(need => ({ need, state: checkNeed(need, f, c => colorInfo(c).name) }));
}
