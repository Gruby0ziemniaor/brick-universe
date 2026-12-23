/**
 * The manager: a set of tools that read and change the open project, and two ways to use them.
 * Without a network a sentence is matched to tools by rules; with a Claude key, Claude chooses them.
 */
import { app, lib, model, refs, touched, type Screen } from './studio.ts';
import { Store } from './store.ts';
import { check, runCheck } from './check.ts';
import { checker } from './core.ts';
import { construct, job, STAGES, stop } from './ai.ts';
import { claudeAvailable, claudeRequest, problem, textOf, type Turn } from './claude.ts';
import { requests } from './requests.ts';
import { loadPrices, prices } from './prices.ts';
import { findings } from '../core/analysis/findings.ts';
import { answer, gearPair, mechanics } from '../core/manager/mechanics.ts';
import { TOPICS } from '../core/manager/topics.ts';
import { understand, type Call } from '../core/manager/intent.ts';
import { TESTS, testDef, type LabReport } from '../core/lab/lab.ts';
import { costs, partsList } from '../core/pricing/bom.ts';
import { money } from '../core/pricing/estimate.ts';
import { channelsOf, channel, keymap, keyName, SOURCES } from '../core/control/control.ts';
import { planOffline } from '../core/ai/plan.ts';
import { placed } from '../core/model/model.ts';
import { colorInfo } from '../render/colors.ts';

export interface Action {
  label: string;
  tool: string;
  input: Record<string, any>;
}
export interface Message {
  role: 'user' | 'manager';
  text: string;
  used?: string[];
  actions?: Action[];
}
interface Out {
  text: string;
  actions?: Action[];
  /** extra facts for Claude only */ data?: unknown;
}
interface Tool {
  name: string;
  label: string;
  description: string;
  properties: Record<string, any>;
  required?: string[];
  run: (i: any) => Promise<Out>;
}
export const chat = new Store<{ project: string; log: Message[]; busy: string; stream: string }>({
  project: '',
  log: [],
  busy: '',
  stream: '',
});

const n = (k: number, w: string) => `${k.toLocaleString('en')} ${k === 1 ? w : w + 's'}`;
const bricks = () => [...model.bricks.values()].filter(b => !b.hide);
const nameOf = (id: string) => lib.get(id)?.name ?? lib.byId.get(id)?.name ?? id;
const EMPTY: Out = {
  text: 'The model has no parts yet. Describe something to build, or place the first brick yourself.',
  actions: [{ label: 'Build a small car', tool: 'build_model', input: { description: 'small red car' } }],
};
const act = (label: string, tool: string, input: Record<string, any> = {}): Action => ({ label, tool, input });
async function toBuild() {
  if (app.state.screen !== 'build') {
    app.set({ screen: 'build' });
    await new Promise(r => setTimeout(r, 80));
  }
}
async function mark(ids: number[]) {
  await toBuild();
  const ed = refs.editor;
  if (!ed || !ids.length) return;
  ed.setTool('select');
  ed.select([]);
  ed.showErrors(ids);
  ed.engine.frame(ed.worldBox(ids));
}
const report = async () => {
  const r = await runCheck();
  if (!r) throw new Error(check.state.error || 'The check was stopped.');
  return r;
};
const lots = async () => {
  await loadPrices();
  return partsList(bricks(), id => lib.get(id), {
    currency: app.state.settings.currency,
    known: prices.state.known,
    facts: prices.state.facts,
  });
};
const matching = (q: string) => {
  const w = q
    .toLowerCase()
    .split(/[\s,]+/)
    .map(x => (x.length > 3 ? x.replace(/s$/, '') : x))
    .filter(x => x && !['part', 'brick', 'the', 'all', 'any'].includes(x));
  const r = bricks().filter(b => {
    const d = lib.get(b.part);
    const role = d?.role ?? {};
    const t = `${b.part} ${nameOf(b.part)} ${d?.cat ?? ''} ${colorInfo(b.color).name} ${Object.keys(role).join(' ')}`.toLowerCase();
    return w.every(k => t.includes(k));
  });
  return w.length ? r : [];
};
export const summarise = (r: LabReport) =>
  `${testDef(r.test).name}: ${r.headline.replace(/([^.!?])$/, '$1.')} ${r.off ? `${n(r.off, 'part')} of ${r.parts.toLocaleString('en')} came off.` : 'No part came off.'}${r.weak[0] ? ` Weakest point: ${nameOf(model.bricks.get(r.weak[0].a)?.part ?? '')} and ${nameOf(model.bricks.get(r.weak[0].b)?.part ?? '')}.` : ''}`;

export const TOOLS: Tool[] = [
  {
    name: 'project_status',
    label: 'Read the project',
    description: 'Size, weight, part count, known problems, motors, tests done and what to do next.',
    properties: {},
    run: async () => {
      if (!model.bricks.size) return EMPTY;
      const r = await report();
      const l = bricks();
      const P = app.state.project!;
      const f = findings(r);
      const bad = f.filter(x => x.level === 'bad'),
        warn = f.filter(x => x.level === 'warn');
      const s = r.size;
      const tests = P.lab ?? [];
      const j = job.state;
      const lines = [
        `${P.name} has ${n(l.length, 'part')}, weighs ${r.mass < 1000 ? `${r.mass.toFixed(0)} g` : `${(r.mass / 1000).toFixed(2)} kg`} and measures ${s.map(v => v.toFixed(1)).join(' × ')} cm.`,
      ];
      if (j.state === 'running') lines.push(`The AI builder is at “${STAGES[j.stage]}”.`);
      else if (P.job && P.job.state !== 'done') lines.push(`An AI build of “${P.job.prompt}” is not finished.`);
      lines.push(
        bad.length
          ? `${n(bad.length, 'serious problem')}: ${bad.map(b => b.title.toLowerCase()).join(', ')}.`
          : warn.length
            ? `No serious problem. Worth a look: ${warn.map(b => b.title.toLowerCase()).join(', ')}.`
            : 'The check found no problems.',
      );
      if (r.motors.length) lines.push(`${n(r.motors.length, 'motor')}, ${model.controls.filter(c => c.pos).length} assigned to controls.`);
      lines.push(
        tests.length
          ? `Last test, ${testDef(tests[0].report.test).name.toLowerCase()}: ${tests[0].report.headline}`
          : 'It has not been in the test lab yet.',
      );
      const a: Action[] = [];
      if (bad.length || warn.length) a.push(act('Show the problems', 'check_model', { show: true }));
      const moves = r.motors.length > 0;
      if (!bad.length && !tests.length) a.push(act('Drop it from 50 cm', 'run_test', { test: 'drop', params: { height: 50 } }));
      if (moves && !bad.length) a.push(act('Drive it', 'open_screen', { screen: 'world' }));
      a.push(act('What does it cost?', 'cost'));
      return {
        text: lines.join('\n'),
        actions: a.slice(0, 3),
        data: {
          parts: l.length,
          grams: r.mass,
          cm: s,
          problems: f.filter(x => x.level !== 'ok').map(x => x.title),
          motors: r.motors.length,
        },
      };
    },
  },
  {
    name: 'check_model',
    label: 'Checked the model',
    description:
      'Full check: overlaps, loose parts, stability, strength under own weight, gears and motors. Each finding has a suggested fix. show=true marks the affected parts in the 3D view.',
    properties: { show: { type: 'boolean' } },
    run: async i => {
      if (!model.bricks.size) return EMPTY;
      const r = await report();
      const f = findings(r);
      const p = f.filter(x => x.level === 'bad' || x.level === 'warn');
      if (i.show && p[0]?.ids) await mark(p.flatMap(x => x.ids ?? []).slice(0, 400));
      const a: Action[] = [];
      if (p.length && !i.show && p.some(x => x.ids?.length)) a.push(act('Show them', 'check_model', { show: true }));
      if (r.clashes.length) a.push(act('Remove overlapping parts', 'fix', { what: 'overlaps' }));
      if (r.pieces.length > 1) a.push(act('Remove loose parts', 'fix', { what: 'loose' }));
      const tips = p.length ? [] : ['Nothing needs fixing. To find the limits, test it in the lab.'];
      if (!p.length) a.push(act('Load it until it breaks', 'run_test', { test: 'load', params: {} }));
      return {
        text: (p.length
          ? p.map(x => `- ${x.title}. ${x.text}${x.fix ? ' ' + x.fix : ''}`)
          : f.filter(x => x.level === 'ok').map(x => `- ${x.title}. ${x.text}`)
        )
          .concat(tips)
          .join('\n'),
        actions: a.slice(0, 3),
        data: { findings: f.map(({ level, title, text, fix }) => ({ level, title, text, fix })) },
      };
    },
  },
  {
    name: 'fix',
    label: 'Looked for repairs',
    description:
      'Repairs the model: "loose" deletes parts not connected to the main piece, "overlaps" deletes the smaller part of each overlapping pair. Can be undone.',
    properties: { what: { type: 'string', enum: ['loose', 'overlaps'] } },
    required: ['what'],
    run: async i => {
      const r = await report();
      let ids: number[];
      if (i.what === 'loose') {
        ids = r.loose;
        if (ids.length > r.parts * 0.4)
          return {
            text: `${n(ids.length, 'part')} of ${r.parts} are separate from the largest piece. That is a large share of the model, so I left it alone. Look at them first.`,
            actions: [act('Show them', 'check_model', { show: true })],
          };
      } else {
        const vol = (id: number) => lib.get(model.bricks.get(id)?.part ?? '')?.mass ?? 0;
        const gone = new Set<number>();
        for (const c of [...r.clashes].sort((a, b) => a.a - b.a))
          if (!gone.has(c.a) && !gone.has(c.b)) gone.add(vol(c.a) < vol(c.b) ? c.a : c.b);
        ids = [...gone];
        if (ids.length > r.parts * 0.25)
          return {
            text: `${n(ids.length, 'part')} would have to go, which is too much to remove without looking. Move the two halves apart instead.`,
            actions: [act('Show them', 'check_model', { show: true })],
          };
      }
      if (!ids.length) return { text: i.what === 'loose' ? 'No loose parts.' : 'No parts overlap.' };
      model.remove(ids);
      return {
        text: `Removed ${n(ids.length, i.what === 'loose' ? 'loose part' : 'overlapping part')}.`,
        actions: [act('Undo', 'undo'), act('Check again', 'check_model')],
      };
    },
  },
  {
    name: 'list_parts',
    label: 'Read the parts list',
    description: 'The parts list with quantities, part numbers and colours, largest quantities first. query filters it.',
    properties: { query: { type: 'string' }, limit: { type: 'integer' } },
    run: async i => {
      if (!model.bricks.size) return EMPTY;
      const all = await lots();
      const q = String(i.query ?? '').toLowerCase();
      const l = all.filter(x => !q || `${x.part} ${x.name} ${x.colorName}`.toLowerCase().includes(q)).sort((a, b) => b.qty - a.qty);
      const k = Math.max(1, Math.min(200, i.limit ?? 8));
      return {
        text:
          `${n(
            l.reduce((s, x) => s + x.qty, 0),
            'part',
          )} in ${n(l.length, 'lot')}. Most used:\n` +
          l
            .slice(0, k)
            .map(x => `- ${x.qty}× ${x.name}, ${x.colorName} (${x.part})`)
            .join('\n'),
        actions: [act('Open the full list', 'open_screen', { screen: 'manual' })],
      };
    },
  },
  {
    name: 'show_parts',
    label: 'Marked parts',
    description:
      'Marks parts of the model in the 3D view, by words from name, colour, part number or role such as motor, gear, wheel, battery.',
    properties: { query: { type: 'string' } },
    required: ['query'],
    run: async i => {
      const l = matching(String(i.query));
      if (!l.length)
        return {
          text: `The model has no part that matches “${i.query}”.`,
          actions: [act('Search the library', 'find_library_parts', { query: i.query })],
        };
      await mark(l.map(b => b.id).slice(0, 600));
      const m = new Map<string, number>();
      for (const b of l) m.set(b.part, (m.get(b.part) ?? 0) + 1);
      return {
        text:
          `Marked ${n(l.length, 'part')}:\n` +
          [...m]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 6)
            .map(([p, k]) => `- ${k}× ${nameOf(p)} (${p})`)
            .join('\n'),
      };
    },
  },
  {
    name: 'find_library_parts',
    label: 'Searched the library',
    description: 'Searches the verified parts library. Only parts returned here exist; never name a part number from memory.',
    properties: { query: { type: 'string' } },
    required: ['query'],
    run: async i => {
      const q = String(i.query)
        .toLowerCase()
        .replace(/(\d+)\s*(?:x|×|by|na)\s*(\d+)/g, '$1 x $2')
        .replace(/s\b/g, '');
      const l = lib
        .search(q)
        .filter(r => !r.hidden)
        .slice(0, 8);
      return l.length
        ? {
            text: `Found in the library:\n${l.map(r => `- ${r.name} (${r.id})`).join('\n')}`,
            actions: l.slice(0, 2).map(r => act(`Place ${r.id}`, 'take_part', { id: r.id })),
          }
        : { text: `No part in the library matches “${i.query}”. Try fewer words.` };
    },
  },
  {
    name: 'take_part',
    label: 'Took a part',
    description: 'Puts a library part in the user’s hand so they can place it with the mouse.',
    properties: { id: { type: 'string' } },
    required: ['id'],
    run: async i => {
      const id = String(i.id);
      if (!lib.byId.has(id)) return { text: `Part ${id} is not in the library.` };
      await lib.ensure([id]);
      await toBuild();
      await refs.editor!.hold(id);
      return { text: `${nameOf(id)} is in your hand. Click in the 3D view to place it, Esc to put it away.` };
    },
  },
  {
    name: 'mechanics',
    label: 'Worked out the mechanics',
    description:
      'Calculates from the real motors, gears, wheels and weight: speed, pull, slope it can climb, fly (thrust against weight), gears (ratio, rpm and torque of every driven shaft).',
    properties: { question: { type: 'string', enum: ['speed', 'pull', 'slope', 'fly', 'gears'] } },
    required: ['question'],
    run: async i => {
      if (!model.bricks.size) return EMPTY;
      const r = await report();
      const m = mechanics(placed(bricks(), lib), r);
      return {
        text: answer(i.question, m),
        actions: i.question === 'fly' || !m.drive ? [] : [act('Try it on the track', 'open_screen', { screen: 'world' })],
        data: m,
      };
    },
  },
  {
    name: 'explain',
    label: 'Looked it up',
    description: `Explains a topic: ${TOPICS.map(t => t.id).join(', ')}. For ratio, teeth gives the tooth counts from motor to output.`,
    properties: { topic: { type: 'string', enum: TOPICS.map(t => t.id) }, teeth: { type: 'array', items: { type: 'number' } } },
    required: ['topic'],
    run: async i => {
      const t = TOPICS.find(x => x.id === i.topic);
      if (!t) return { text: 'I have no notes on that.' };
      const g = Array.isArray(i.teeth) && i.teeth.length > 1 && i.teeth.every((x: number) => x > 0 && x < 500);
      const a: Action[] =
        i.topic === 'ratio' || i.topic === 'torque'
          ? [act('Gears in this model', 'mechanics', { question: 'gears' })]
          : i.topic === 'stability' || i.topic === 'bracing'
            ? [act('Check this model', 'check_model')]
            : i.topic === 'suspension'
              ? [act('Rough road test', 'run_test', { test: 'rough', params: {} })]
              : [];
      return { text: g ? `${gearPair(i.teeth)}` : t.text, actions: model.bricks.size ? a : [] };
    },
  },
  {
    name: 'build_model',
    label: 'Started the AI builder',
    description:
      'Builds a new model from a description and replaces the current one (can be undone). Runs in the background with previews.',
    properties: { description: { type: 'string' } },
    required: ['description'],
    run: async i => {
      const d = String(i.description);
      const p = planOffline(d);
      if (p.kind === 'sculpture' && !app.state.settings.useClaude)
        return {
          text: p.limits[0],
          actions: [
            act('A supercar', 'build_model', { description: 'red supercar' }),
            act('A crane', 'build_model', { description: 'mobile crane' }),
            act('A house', 'build_model', { description: 'modern house' }),
          ],
        };
      await toBuild();
      app.set({ tab: 'ai' });
      void construct(d);
      return {
        text: `Building: ${p.title.toLowerCase()}. You can watch it grow and stop it at any time.${p.limits.length ? '\n' + p.limits.join(' ') : ''}`,
        actions: [act('Stop', 'jobs', { cancel: true })],
      };
    },
  },
  {
    name: 'change_model',
    label: 'Changed the design',
    description:
      'Changes the model the AI builder made, for example colour, size, floors, features, and builds it again. Manual edits are replaced; can be undone.',
    properties: { change: { type: 'string' } },
    required: ['change'],
    run: async i => {
      if (!app.state.project?.job?.plan)
        return {
          text: 'This model was not made by the AI builder, so it has no plan to change. I can recolour it, repair it, or build something new.',
        };
      await toBuild();
      app.set({ tab: 'ai' });
      void construct(String(i.change), true);
      return { text: 'Building the changed version. Undo brings the old one back.', actions: [act('Stop', 'jobs', { cancel: true })] };
    },
  },
  {
    name: 'recolour',
    label: 'Recoloured',
    description:
      'Recolours the selected parts, or the whole model when nothing is selected. "to" is a colour name; "from" limits it to parts of that colour.',
    properties: { to: { type: 'string' }, from: { type: 'string' } },
    required: ['to'],
    run: async i => {
      const code = (s: string) => {
        const p = planOffline(s);
        return p.understood.some(u => u.startsWith('Colours')) ? p.colors.main : null;
      };
      const to = code(String(i.to));
      if (to === null)
        return {
          text: 'I can recolour, repair and test this model. Bigger changes to a hand-built model are yours to make, or describe a new model to build.',
          actions: [act('Check the model', 'check_model')],
        };
      const from = i.from ? code(String(i.from)) : null;
      const sel = refs.editor?.st.state.selection;
      const l = (sel?.size ? bricks().filter(b => sel.has(b.id)) : bricks()).filter(b => {
        const role = lib.get(b.part)?.role;
        return (
          (from === null || b.color === from) &&
          b.color !== to &&
          (sel?.size || (role?.wheel !== 'tyre' && !role?.motor && !colorInfo(b.color).alpha))
        );
      });
      if (!l.length) return { text: 'Nothing to recolour.' };
      model.update(new Map(l.map(b => [b.id, { color: to }])), 'Recolour');
      return {
        text: `${n(l.length, 'part')} now in ${colorInfo(to).name}.${sel?.size ? '' : ' Tyres, motors and clear parts keep their colour.'}`,
        actions: [act('Undo', 'undo')],
      };
    },
  },
  {
    name: 'run_test',
    label: 'Ran a lab test',
    description: `Runs a physical test on the model in the test lab and waits for the report. Tests and parameters: ${TESTS.map(t => `${t.id} (${t.params.map(p => `${p.id} ${p.min}-${p.max}${p.unit && ' ' + p.unit}`).join(', ')})`).join('; ')}.`,
    properties: { test: { type: 'string', enum: TESTS.map(t => t.id) }, params: { type: 'object' } },
    required: ['test'],
    run: async i => {
      if (!model.bricks.size) return EMPTY;
      const d = testDef(i.test);
      const params = Object.fromEntries(
        d.params.map(p => [p.id, Number.isFinite(+(i.params?.[p.id] ?? NaN)) ? Math.max(p.min, Math.min(p.max, +i.params[p.id])) : p.def]),
      );
      const r = await new Promise<LabReport | null>(done => {
        requests.set({ lab: { test: i.test, params, done }, chat: true });
        app.set({ screen: 'lab' });
      });
      if (!r) return { text: 'The test did not finish.' };
      const a: Action[] = [];
      if (r.weak.length && r.verdict !== 'held') a.push(act('Show the weak points', 'show_weak'));
      a.push(
        act(
          r.verdict === 'held' ? 'Test it harder' : 'How do I make it stronger?',
          r.verdict === 'held' ? 'run_test' : 'explain',
          r.verdict === 'held'
            ? {
                test: i.test,
                params: Object.fromEntries(
                  d.params.map((p, k) => [p.id, k === 0 && !p.options ? Math.min(p.max, params[p.id] * 2) : params[p.id]]),
                ),
              }
            : { topic: 'bracing' },
        ),
      );
      return {
        text: `${summarise(r)}${
          r.rows.length
            ? '\n' +
              r.rows
                .slice(0, 5)
                .map(([x, y]) => `- ${x}: ${y}`)
                .join('\n')
            : ''
        }`,
        actions: a,
        data: { verdict: r.verdict, broken: r.broken, peakForce: r.peakForce, peakUse: r.peakUse, params },
      };
    },
  },
  {
    name: 'show_weak',
    label: 'Marked weak points',
    description: 'Marks the weakest joints of the last lab test in the 3D view.',
    properties: {},
    run: async () => {
      const l = app.state.project?.lab?.[0];
      const ids = (l?.report.weak ?? []).flatMap(w => [w.a, w.b]).filter(x => model.bricks.has(x));
      if (!ids.length) return { text: 'There is no test with weak points for this model.' };
      await mark(ids);
      return {
        text: `Marked the parts at the weakest joints of the last ${testDef(l!.report.test).name.toLowerCase()} test. Add parts that overlap those joints.`,
      };
    },
  },
  {
    name: 'cost',
    label: 'Added up the cost',
    description: 'What the parts cost. Says which prices are estimates, the user’s own or current offers.',
    properties: {},
    run: async () => {
      if (!model.bricks.size) return EMPTY;
      const l = await lots();
      const cur = app.state.settings.currency;
      const c = costs(l, cur);
      const top = [...l].sort((a, b) => b.price.unit * b.qty - a.price.unit * a.qty).slice(0, 4);
      const real = l.length - c.bySource.estimate.lots;
      return {
        text: `${real ? 'About' : 'Estimated at'} ${money(c.total, cur)} for ${n(bricks().length, 'part')}. ${real ? `${n(real, 'lot')} use your own prices or offers that were read; the rest are estimates.` : 'This is an estimate from weight, kind and colour, not a shop offer.'} Postage is not included.\nMost expensive:\n${top.map(x => `- ${x.qty}× ${x.name}, ${x.colorName}: ${money(x.price.unit * x.qty, cur)}`).join('\n')}`,
        actions: [act('Find savings', 'save_money'), act('Open the parts list', 'open_screen', { screen: 'manual' })],
      };
    },
  },
  {
    name: 'save_money',
    label: 'Looked for savings',
    description:
      'Finds colour changes that make the model cheaper: hidden parts in dear colours and rare colours with a close common one. apply=true makes the changes to hidden parts.',
    properties: { apply: { type: 'boolean' } },
    run: async i => {
      if (!model.bricks.size) return EMPTY;
      const l = await checker.call('savings', { bricks: bricks().map(({ id, part, m, color }) => ({ id, part, m, color })) });
      const hidden = l.filter(s => s.kind === 'hidden');
      const cn = (c: number) => colorInfo(c).name;
      if (i.apply) {
        const m = new Map<number, { color: number }>();
        for (const s of hidden) for (const id of s.ids) m.set(id, { color: s.to });
        if (!m.size) return { text: 'No hidden part is in a dear colour.' };
        model.update(m, 'Cheaper colours');
        return {
          text: `${n(m.size, 'hidden part')} now in cheaper colours. The look has not changed.`,
          actions: [act('New cost', 'cost'), act('Undo', 'undo')],
        };
      }
      if (!l.length)
        return {
          text: 'All colours are common ones already. Shops differ a lot, so a BrickLink wanted list is the next best way to save; you can save one on the Manual screen.',
          actions: [act('Open the parts list', 'open_screen', { screen: 'manual' })],
        };
      return {
        text: l
          .map(
            s =>
              `- ${n(s.ids.length, s.kind === 'hidden' ? 'hidden part' : 'visible part')}: ${cn(s.from)} to ${cn(s.to)}${s.kind === 'hidden' ? '' : ' (changes the look)'}`,
          )
          .join('\n'),
        actions: hidden.length
          ? [act('Change the hidden parts', 'save_money', { apply: true })]
          : [act('Choose on the Cost tab', 'open_screen', { screen: 'manual' })],
      };
    },
  },
  {
    name: 'controls',
    label: 'Read the controls',
    description: 'Lists the motors with what moves them, and the keys. To assign, give motor (number from the list) and source.',
    properties: { motor: { type: 'integer' }, source: { type: 'string', enum: SOURCES.map(s => s[0]).filter(Boolean) } },
    run: async i => {
      const motors = bricks().filter(b => lib.get(b.part)?.role.motor);
      if (!motors.length)
        return {
          text: 'There is no motor in the model yet. Add one from the library, with a battery box or hub.',
          actions: [act('Find motors', 'find_library_parts', { query: 'technic motor' })],
        };
      if (i.motor && i.source) {
        const b = motors[i.motor - 1];
        if (!b) return { text: `There is no motor ${i.motor}.` };
        if (!SOURCES.some(s => s[0] === i.source)) return { text: 'That control does not exist.' };
        const role = lib.get(b.part)!.role.motor!;
        const old = model.controls.find(c => c.brick === b.id);
        model.setControls([
          ...model.controls.filter(c => c.brick !== b.id),
          {
            name: `Motor ${i.motor}`,
            mode: role.servo ? ('servo' as const) : ('speed' as const),
            speed: 1,
            ...old,
            brick: b.id,
            pos: i.source,
          },
        ]);
      }
      const km = keymap(app.state.settings.bindings);
      return {
        text: motors
          .map((b, k) => {
            const c = model.controls.find(x => x.brick === b.id);
            const ch = channelsOf(c?.pos);
            return `- ${k + 1}. ${c?.name ?? nameOf(b.part)}: ${ch.length ? ch.map(x => `${channel(x)!.name.toLowerCase()} (${keyName(km[x + '+'])} / ${keyName(km[x + '-'])})`).join(' and ') : 'not assigned'}`;
          })
          .join('\n'),
        actions: [act('Open Controls', 'open_screen', { screen: 'controls' }), act('Drive it', 'open_screen', { screen: 'world' })],
      };
    },
  },
  {
    name: 'make_manual',
    label: 'Started the manual',
    description: 'Makes the step-by-step PDF manual with parts list and cost and asks where to save it.',
    properties: {},
    run: async () => {
      if (!model.bricks.size) return EMPTY;
      requests.set({ pdf: true, chat: true });
      app.set({ screen: 'manual' });
      return { text: 'The manual is being made. You are asked where to save it when it is ready.' };
    },
  },
  {
    name: 'open_screen',
    label: 'Changed screen',
    description: 'Opens a screen: build, world (drive and operate), lab, manual (steps, parts list, cost), controls, ai.',
    properties: { screen: { type: 'string', enum: ['build', 'world', 'lab', 'manual', 'controls', 'ai'] } },
    required: ['screen'],
    run: async i => {
      const s = String(i.screen);
      if (s === 'controls' || s === 'ai') {
        await toBuild();
        app.set({ tab: s });
      } else if (['build', 'world', 'lab', 'manual'].includes(s)) app.set({ screen: s as Screen });
      else return { text: 'There is no such screen.' };
      return {
        text: `Opened ${({ build: 'Build', world: 'the world', lab: 'the test lab', manual: 'the manual', controls: 'Controls', ai: 'AI build' } as Record<string, string>)[s]}.`,
      };
    },
  },
  {
    name: 'jobs',
    label: 'Looked at running work',
    description: 'Shows background work (AI build, model check) and cancels it with cancel=true.',
    properties: { cancel: { type: 'boolean' } },
    run: async i => {
      const l: string[] = [];
      const j = job.state;
      if (j.state === 'running' || j.state === 'planning')
        l.push(`AI builder: ${j.plan?.title ?? j.prompt}, ${j.state === 'planning' ? 'planning' : STAGES[j.stage].toLowerCase()}`);
      if (check.state.running) l.push(`Model check: ${check.state.note.toLowerCase()}`);
      if (!l.length) return { text: 'Nothing is running.' };
      if (i.cancel) {
        stop();
        if (check.state.running) {
          checker.stop();
          check.set({ running: false });
        }
        return { text: `Stopped. ${l.join('. ')}. The AI build can be continued from its panel.` };
      }
      return { text: l.map(x => '- ' + x).join('\n'), actions: [act('Stop', 'jobs', { cancel: true })] };
    },
  },
  {
    name: 'undo',
    label: 'Undid the last change',
    description: 'Undoes the last change to the model.',
    properties: {},
    run: async () => {
      const u = model.undoStack[model.undoStack.length - 1];
      if (!u) return { text: 'There is nothing to undo.' };
      model.undo();
      return { text: `Undone: ${u.label.toLowerCase()}.` };
    },
  },
  {
    name: 'help',
    label: 'Listed abilities',
    description: 'Lists what the manager can do.',
    properties: {},
    run: async () => ({
      text: 'I can work on the open project:\n- report its state and what to do next\n- check it and repair overlaps or loose parts\n- build or change a model from words\n- run any lab test and explain the result\n- calculate speed, pull, climbing and gears\n- find parts, in the model or in the library\n- add up the cost and find savings\n- make the building manual',
      actions: [
        act('How is the project?', 'project_status'),
        act('Check it', 'check_model'),
        act('Can it fly?', 'mechanics', { question: 'fly' }),
      ],
    }),
  },
];
const tool = (name: string) => TOOLS.find(t => t.name === name);
/** checks tool input from outside against the small schemas above */
export function inputError(t: Tool, input: any): string | null {
  if (typeof input !== 'object' || !input || Array.isArray(input)) return 'The input must be an object.';
  for (const r of t.required ?? []) if (input[r] === undefined) return `${r} is missing.`;
  for (const [k, v] of Object.entries(input)) {
    const p = t.properties[k];
    if (!p) return `${k} is not a parameter.`;
    const ok =
      p.type === 'integer'
        ? Number.isInteger(v)
        : p.type === 'number'
          ? Number.isFinite(v)
          : p.type === 'array'
            ? Array.isArray(v)
            : p.type === 'object'
              ? typeof v === 'object' && !!v
              : typeof v === p.type;
    if (!ok) return `${k} must be ${p.type}.`;
    if (p.enum && !p.enum.includes(v)) return `${k} must be one of ${p.enum.join(', ')}.`;
  }
  return null;
}

let turn = 0;
const push = (m: Message) => {
  const log = [...chat.state.log, m].slice(-80);
  chat.set({ log });
  const p = app.state.project;
  if (p && p.id === chat.state.project) {
    p.chat = log;
    touched();
  }
};
export function syncChat() {
  const p = app.state.project;
  if (!p || chat.state.project === p.id) return;
  turn++;
  history = [];
  chat.set({ project: p.id, log: (p.chat as Message[] | undefined) ?? [], busy: '', stream: '' });
}
export function clearChat() {
  turn++;
  history = [];
  chat.set({ log: [], busy: '', stream: '' });
  const p = app.state.project;
  if (p) {
    p.chat = [];
    touched();
  }
}
async function run(c: Call): Promise<Out> {
  const t = tool(c.tool);
  if (!t) return { text: 'That is not something I can do.' };
  const bad = inputError(t, c.input);
  if (bad) return { text: bad };
  return t.run(c.input);
}
/** a button under an answer */
export async function doAction(a: Action) {
  if (chat.state.busy) return;
  const me = ++turn;
  push({ role: 'user', text: a.label });
  chat.set({ busy: tool(a.tool)?.label ?? 'Working' });
  await settle(me, async () => {
    const o = await run(a);
    return { text: o.text, used: [tool(a.tool)?.label ?? a.tool], actions: o.actions };
  });
}
async function settle(me: number, f: () => Promise<Omit<Message, 'role'>>) {
  try {
    const r = await f();
    if (me === turn) push({ role: 'manager', ...r });
  } catch (e) {
    if (me === turn) push({ role: 'manager', text: `That did not work: ${(e as Error).message}` });
  }
  if (me === turn) chat.set({ busy: '', stream: '' });
}
export async function send(text: string) {
  const t = text.trim();
  if (!t || chat.state.busy) return;
  const me = ++turn;
  push({ role: 'user', text: t });
  chat.set({ busy: 'Thinking', stream: '' });
  const online = app.state.settings.useClaude && (await claudeAvailable());
  if (me !== turn) return;
  await settle(me, () => (online ? viaClaude(t, me) : viaRules(t)));
}
export function halt() {
  if (!chat.state.busy) return;
  turn++;
  if (requestId) void window.desktop?.ai.cancel(requestId);
  chat.set({ busy: '', stream: '' });
  push({ role: 'manager', text: 'Stopped.' });
}
async function viaRules(t: string): Promise<Omit<Message, 'role'>> {
  const calls = understand(t, { parts: model.bricks.size, plan: !!app.state.project?.job?.plan });
  if (!calls.length)
    return {
      text: 'I did not understand that. Ask about the state of the project, a problem, a test, the cost, a part or a mechanism.',
      actions: [act('What can you do?', 'help'), act('How is the project?', 'project_status')],
    };
  const out: Out[] = [];
  for (const c of calls) {
    chat.set({ busy: tool(c.tool)?.label ?? 'Working' });
    out.push(await run(c));
  }
  return {
    text: out.map(o => o.text).join('\n'),
    used: calls.map(c => tool(c.tool)?.label ?? c.tool),
    actions: out.flatMap(o => o.actions ?? []).slice(0, 3),
  };
}

const SYSTEM = `You are the project manager inside Brick Universe, a program for designing, simulating and documenting brick models. You help with the open project through the tools; they read and change the real project.
Use a tool for every fact about the project. Never state a part number, price, weight, ratio or test result that did not come from a tool. Prices marked as estimates must be called estimates. If something is mechanically impossible, say so and give the numbers.
Answer in the language of the user, in plain short sentences and without headings; use "- " lists when there are several items. Before replacing a model that has parts, make sure the user asked for that.`;
let history: Turn[] = [],
  requestId = '';
/** Claude decides which tools to use; the conversation only ever grows, as its thinking blocks require */
async function viaClaude(text: string, me: number): Promise<Omit<Message, 'role'>> {
  const used: string[] = [];
  let actions: Action[] = [];
  const base = [...history];
  const msgs: Turn[] = [...base, { role: 'user', content: text }];
  const tools = TOOLS.filter(t => t.name !== 'help').map(t => ({
    name: t.name,
    description: t.description,
    eager_input_streaming: true,
    input_schema: { type: 'object', properties: t.properties, required: t.required ?? [], additionalProperties: false },
  }));
  for (let step = 0; step < 12; step++) {
    let live = '';
    chat.set({ stream: '' });
    const m = await claudeRequest(
      { system: SYSTEM, messages: msgs, tools },
      t => {
        if (me === turn) {
          live += t;
          chat.set({ stream: live });
        }
      },
      id => {
        requestId = id;
      },
    );
    requestId = '';
    if (me !== turn) throw new Error('Stopped');
    const p = problem(m);
    if (p) throw new Error(p);
    msgs.push({ role: 'assistant', content: m.content });
    if (m.stop_reason !== 'tool_use') {
      history = msgs;
      return { text: textOf(m).trim() || 'Done.', used, actions: actions.slice(0, 3) };
    }
    const results: any[] = [];
    for (const b of m.content)
      if (b.type === 'tool_use') {
        const t = tool(b.name);
        const bad = t ? inputError(t, b.input) : 'Unknown tool.';
        if (bad) {
          results.push({ type: 'tool_result', tool_use_id: b.id, is_error: true, content: bad });
          continue;
        }
        chat.set({ busy: t!.label });
        used.push(t!.label);
        try {
          const o = await t!.run(b.input);
          actions = o.actions ?? actions;
          results.push({ type: 'tool_result', tool_use_id: b.id, content: JSON.stringify({ text: o.text, data: o.data }).slice(0, 30000) });
        } catch (e) {
          results.push({ type: 'tool_result', tool_use_id: b.id, is_error: true, content: (e as Error).message });
        }
        if (me !== turn) throw new Error('Stopped');
      }
    msgs.push({ role: 'user', content: results });
  }
  throw new Error('It took too many steps. Ask for a smaller part of it.');
}
