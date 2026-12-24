/**
 * The manager: a set of tools that read and change the open project, and two ways to use them.
 * Without a network a sentence is matched to tools by rules; with a Claude key, Claude chooses them.
 */
import { app, dialog, lib, model, refs, technicPart, touched, type Screen } from './studio.ts';
import { Store } from './store.ts';
import { check, runCheck, runInsight } from './check.ts';
import { checker } from './core.ts';
import { clarify, construct, job, stagesOf, stop } from './ai.ts';
import { explainModel } from './explaining.ts';
import { claudeAvailable, claudeRequest, problem, textOf, type Turn } from './claude.ts';
import { requests } from './requests.ts';
import { loadPrices, prices } from './prices.ts';
import { VERDICT, verdict } from '../core/analysis/engineer.ts';
import { findings } from '../core/analysis/findings.ts';
import { fromFile } from '../core/project/project.ts';
import { answer, gearPair, mechanics } from '../core/manager/mechanics.ts';
import { TOPICS } from '../core/manager/topics.ts';
import { understand, type Call } from '../core/manager/intent.ts';
import { TESTS, testDef, type LabReport } from '../core/lab/lab.ts';
import { costs, partsList } from '../core/pricing/bom.ts';
import { money } from '../core/pricing/estimate.ts';
import { channelsOf, channel, followers, keymap, keyName, OPERATED, operated, SOURCES } from '../core/control/control.ts';
import { planOffline } from '../core/ai/plan.ts';
import { placed } from '../core/model/model.ts';
import { colorInfo } from '../render/colors.ts';
import { better, findImprovements, look, accept } from './better.ts';
import { forgetNeeds, needStates, remember } from './needs.ts';
import { duration } from './panels/Better.tsx';
import { SYSTEMS } from './editor/explode.ts';
import { tr } from './i18n/i18n.ts';
import { remarks } from '../core/analysis/insight.ts';
import { PURPOSE } from '../core/analysis/assemblies.ts';
import { toEnglish } from '../core/parts/polish.ts';
import { fold } from '../core/text.ts';
import type { NeedState } from '../core/manager/needs.ts';
import { COMMON, suggest, taken } from '../core/connect/suggest.ts';
import { findConstructions, insert, openShelf } from './library.ts';
import { openOriginal, remake, remaking, UNREAD } from './remake.ts';
import { engineering, runEngineering } from './engineering.ts';
import { lookUp, openNotes } from './notes.ts';
import { buildFromParts, layOutSet, models, openBuilt, sets } from './sets.ts';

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
  const words = fold(q)
    .split(/[\s,]+/)
    .filter(Boolean);
  const find = (l: string[]) => {
    const w = l
      .map(x => (x.length > 3 ? x.replace(/s$/, '') : x))
      .filter(x => x && !['part', 'brick', 'the', 'all', 'any', 'czesc', 'czesci', 'wszystkie'].includes(x));
    if (!w.length) return [];
    return bricks().filter(b => {
      const d = lib.get(b.part);
      const t = fold(
        `${b.part} ${nameOf(b.part)} ${d?.cat ?? ''} ${colorInfo(b.color).name} ${tr(colorInfo(b.color).name)} ${Object.keys(d?.role ?? {}).join(' ')}`,
      );
      return w.every(k => t.includes(k));
    });
  };
  const r = find(words);
  // parts have English names, so Polish words are looked up as well
  return r.length ? r : find(toEnglish(words).join(' ').split(' '));
};
/** a changed copy of the open model, with the comparison in words */
async function changed(wish: string): Promise<Out> {
  if (!model.bricks.size) return EMPTY;
  const o = await remake(wish);
  if (!o) return { text: remaking.state.error || UNREAD };
  const show = (name: string, l: [number | null, number | null], unit: string, d = 1) =>
    l[0] === null || l[1] === null || l[0].toFixed(d) === l[1].toFixed(d)
      ? []
      : [`- ${name}: ${l[0].toFixed(d)} → ${l[1].toFixed(d)} ${unit}`];
  return {
    text: [
      'The changed version is a project of its own. The original stays as it was.',
      ...o.steps.map(s => `- ${s.done ? '' : '(!) '}${s.title}${s.text ? '. ' + s.text : ''}`),
      ...show('Wheelbase', o.wheelbase, 'cm'),
      ...show('Ground clearance', o.clearance, 'cm'),
      ...show('Weight', [o.before.mass, o.after.mass], 'g', 0),
      ...show('Top speed', [o.before.speed, o.after.speed], 'cm/s', 0),
    ].join('\n'),
    actions: [act('Compare both', 'open_comparison'), act('Open the original', 'open_original')],
    data: { steps: o.steps, before: o.before, after: o.after, checks: o.checks },
  };
}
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
      const f = findings(r, fromFile(app.state.project));
      const bad = f.filter(x => x.level === 'bad'),
        warn = f.filter(x => x.level === 'warn');
      const s = r.size;
      const tests = P.lab ?? [];
      const j = job.state;
      const lines = [
        `${P.name} has ${n(l.length, 'part')}, weighs ${r.mass < 1000 ? `${r.mass.toFixed(0)} g` : `${(r.mass / 1000).toFixed(2)} kg`} and measures ${s.map(v => v.toFixed(1)).join(' × ')} cm.`,
      ];
      if (j.state === 'running') lines.push(`The AI builder is at “${stagesOf(j.plan)[j.stage]}”.`);
      else if (P.job && P.job.state !== 'done') lines.push(`An AI build of “${P.job.prompt}” is not finished.`);
      lines.push(
        bad.length
          ? `${n(bad.length, 'serious problem')}: ${bad.map(b => b.title.toLowerCase()).join(', ')}.`
          : warn.length
            ? `No serious problem. Worth a look: ${warn.map(b => b.title.toLowerCase()).join(', ')}.`
            : 'The check found no problems.',
      );
      const needs = await needStates();
      if (needs.length) {
        const miss = needs.filter(x => x.state.state === 'bad');
        if (miss.length) lines.push('Not met yet:', ...miss.map(x => `- ${x.state.title}`));
        else lines.push('It meets what you asked for, as far as that can be measured.');
      }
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
      const f = findings(r, fromFile(app.state.project));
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
    name: 'engineering_report',
    label: 'Made the engineering report',
    description:
      'The detailed engineering report: parts exist, only LEGO Technic, joints possible, bracing, axle lengths, bearings, gears, springs pressed down in the simulation, steering angles, room for the wheels, weight distribution, motors and gearing. Slower than check_model.',
    properties: {},
    run: async () => {
      if (!model.bricks.size) return EMPTY;
      const e = await runEngineering();
      if (!e) return { text: 'The report could not be made: ' + (engineering.state.error || 'it was stopped.') };
      const p = e.checks.filter(c => c.level === 'bad' || c.level === 'warn');
      const why = p.find(c => c.note);
      return {
        text: [
          `${VERDICT[verdict(e)]}. ${e.checks.filter(c => c.level === 'ok').length} of ${e.checks.length} checks are fine.`,
          ...(p.length ? p : e.checks.filter(c => c.level === 'ok')).map(c => `- ${c.title}. ${c.text}`),
        ].join('\n'),
        actions: [
          act('Open the report', 'open_report'),
          ...(why ? [act('Why does it matter?', 'open_find', { tab: 'knowledge', pick: why.note })] : []),
        ],
        data: { checks: e.checks.map(({ id, level, title, text }) => ({ id, level, title, text })), figures: e.figures },
      };
    },
  },
  {
    name: 'open_report',
    label: 'Opened the report',
    description: 'Opens the check panel with the engineering report.',
    properties: {},
    run: async () => {
      app.set({ screen: 'build', tab: 'check' });
      return { text: 'The report is under Check, on the right.' };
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
    name: 'improve',
    label: 'Looked for improvements',
    description:
      'Tries changes on a copy of the model (reinforcing the weakest joint, other gears, other shock absorbers, longer bricks, removing double or loose parts) and reports the numbers before and after. show = kind of a proposal to display it beside the original. apply = kind makes that change; only when the user asked for this very change.',
    properties: { show: { type: 'string' }, apply: { type: 'string' } },
    run: async i => {
      if (!model.bricks.size) return EMPTY;
      const r = await findImprovements();
      if (!r) return { text: better.state.error || 'The check was stopped.' };
      const at = r.list.findIndex(x => x.kind === (i.apply ?? i.show));
      const p = r.list[at];
      if ((i.apply || i.show) && !p) return { text: 'That proposal no longer fits the model. Ask for improvements again.' };
      if (i.apply)
        return (await accept(p))
          ? { text: `${p.title}: done. Undo brings the original back.`, actions: [act('Undo', 'undo'), act('Check again', 'check_model')] }
          : { text: 'The model has changed in the meantime, so I left it alone.' };
      if (i.show) {
        await toBuild();
        app.set({ tab: 'check' });
        await new Promise(r => setTimeout(r, 60));
        look(at);
        return {
          text: 'The improved version is on show. Switch between the two in the Check panel; nothing is changed until you accept it.',
        };
      }
      if (!r.list.length)
        return {
          text: ['No change was found that makes this model measurably better.', ...r.advice.map(a => `- ${a.title}. ${a.text}`)].join(
            '\n',
          ),
          actions: [act('Load it until it breaks', 'run_test', { test: 'load', params: {} })],
        };
      return {
        text: [
          ...r.list.map(x => `- ${x.title}. ${x.text}`),
          ...r.advice.map(a => `- ${a.title}. ${a.text}`),
          'Your model has not been changed. Choose one to see it beside the original.',
        ].join('\n'),
        actions: r.list.slice(0, 3).map(x => act(x.title, 'improve', { show: x.kind })),
        data: r.list.map(({ kind, title, before, after }) => ({ kind, title, before, after })),
      };
    },
  },
  {
    name: 'about_model',
    label: 'Looked closely at the model',
    description:
      'What else is known about the model: weight on front, rear, left and right wheels, symmetry, reach of moving arms, difficulty, estimated building time, weight of each assembly.',
    properties: {},
    run: async () => {
      if (!model.bricks.size) return EMPTY;
      const r = await runInsight();
      if (!r?.insight) return { text: check.state.error || 'The check was stopped.' };
      const x = r.insight;
      const kg = (g: number) => (g < 1000 ? `${Math.round(g)} g` : `${(g / 1000).toFixed(2)} kg`);
      return {
        text: [
          ...remarks(x).map(f => `- ${f.title}. ${f.text}`),
          `- Building time: ${duration(x.build.minutes)}, as a rough estimate.`,
          ...(x.systems.length > 1
            ? [
                'Heaviest assemblies:',
                ...[...x.systems]
                  .sort((a, b) => b.mass - a.mass)
                  .slice(0, 5)
                  .map(s => `- ${s.name}: ${kg(s.mass)}`),
              ]
            : []),
        ].join('\n'),
        actions: [act('Take it apart', 'take_apart'), act('Suggest improvements', 'improve')],
        data: { build: x.build, balance: x.balance, symmetry: x.symmetry?.share, systems: x.systems },
      };
    },
  },
  {
    name: 'take_apart',
    label: 'Took the model apart',
    description:
      'Shows the model taken apart into its assemblies in the 3D view (a picture only, the model is not changed). system shows one of them alone; together=true closes the view; steps=true takes one assembly off after another.',
    properties: { system: { type: 'string', enum: SYSTEMS.map(s => s[0]) }, together: { type: 'boolean' }, steps: { type: 'boolean' } },
    run: async i => {
      if (!model.bricks.size) return EMPTY;
      await toBuild();
      const x = refs.editor?.exploded;
      if (!x) return { text: 'The 3D view is not open.' };
      if (i.together) {
        if (!x.open) return { text: 'The model is in one piece already.' };
        x.stop();
        return { text: 'The model is back together. Nothing in it was changed.' };
      }
      if (!x.start()) return { text: 'This model is a single piece, there is nothing to take apart' };
      const l = x.st.state.list;
      const wanted = SYSTEMS.find(s => s[0] === i.system);
      const keys = wanted ? x.system(wanted[1]) : [];
      if (wanted && !keys.length)
        return { text: 'This model has no assembly of that kind. These are the ones it has: ' + l.map(a => a.name).join(', ') };
      x.showAll();
      if (i.steps) x.stepwise(true);
      if (wanted) x.focus(keys);
      const shown = wanted ? l.filter(a => keys.includes(a.key)) : l;
      const done = new Set<string>();
      return {
        text: [
          wanted
            ? 'The rest of the model is only shown faintly.'
            : i.steps
              ? 'Press “Take off” to remove one assembly after another, “Put back” to return it. Nothing in the model is changed.'
              : `The model has ${n(l.length, 'assembly').replace('assemblys', 'assemblies')}. It is only a view, nothing is changed.`,
          ...shown.slice(0, wanted ? 8 : 14).map(a => {
            const why = done.has(a.system) || a.system === 'level' || a.system === 'module' ? '' : ' ' + PURPOSE[a.system];
            done.add(a.system);
            return `- ${a.name}: ${n(a.parts.length, 'part')}, ${Math.round(a.mass)} g.${wanted ? why : ''}`;
          }),
        ].join('\n'),
        actions: [act('Put it together', 'take_apart', { together: true }), ...(wanted ? [act('Show all assemblies', 'take_apart')] : [])],
      };
    },
  },
  {
    name: 'remember',
    label: 'Noted a requirement',
    description:
      'Remembers what the project has to meet, in the words of the user: limits on parts, weight, price, length, width, height or speed are measured from then on; anything else is kept as a note.',
    properties: { text: { type: 'string' } },
    required: ['text'],
    run: async i => {
      remember(String(i.text));
      const l = await needStates();
      return {
        text: ['Noted. This project now has to meet:', ...l.map(line)].join('\n'),
        actions: [act('Forget all of them', 'requirements', { clear: true })],
      };
    },
  },
  {
    name: 'requirements',
    label: 'Read the requirements',
    description: 'What this project has to meet and whether it does. clear=true forgets all of it.',
    properties: { clear: { type: 'boolean' } },
    run: async i => {
      if (i.clear) {
        const k = forgetNeeds();
        return { text: k ? 'Forgotten. The project has no requirements any more.' : 'There was nothing to forget.' };
      }
      const l = await needStates();
      if (!l.length) return { text: 'Nothing is noted yet. Say for example: remember, at most 1000 parts and no heavier than 1 kg.' };
      const over = l.some(x => x.state.state === 'bad');
      return { text: l.map(line).join('\n'), actions: over ? [act('Suggest improvements', 'improve')] : [] };
    },
  },
  {
    name: 'diagnose',
    label: 'Looked for the cause',
    description:
      'Finds out why a machine does not move, drive or steer: missing motor, power, locked gears, motors that drive nothing, motors without controls.',
    properties: {},
    run: async () => {
      if (!model.bricks.size) return EMPTY;
      const r = await report();
      const m = mechanics(placed(bricks(), lib), r);
      const why: string[] = [];
      const a: Action[] = [];
      if (!r.motors.length) {
        why.push('There is no motor in the model, so nothing can move by itself.');
        a.push(act('Find motors', 'find_library_parts', { query: 'technic motor' }));
      } else {
        if (!r.powered) {
          why.push('The motors have no power: a battery box or a hub is missing.');
          a.push(act('Find a battery box', 'find_library_parts', { query: 'battery box' }));
        }
        const locked = r.motors.filter(x => x.locked);
        if (locked.length)
          why.push(
            'The gears after a motor block each other. Two gears in a loop want to turn in opposite directions, so the whole train stands still. Take one gear out of the loop.',
          );
        const idle = r.motors.filter(x => !x.locked && !x.outputs.length);
        if (idle.length) why.push(`${n(idle.length, 'motor')} not driving anything: no axle is in it.`);
        const free = r.motors.filter(x => !model.controls.some(c => c.brick === x.brick && c.pos));
        if (free.length) {
          why.push(`${n(free.length, 'motor')} without a control, so no key moves it.`);
          a.push(act('Open Controls', 'open_screen', { screen: 'controls' }));
        }
        if (!m.drive && !locked.length)
          why.push('No motor turns a wheel. Follow the axle from the motor: somewhere a gear or a connector is missing.');
        if (m.drive && m.slope && m.slope.deg < 6)
          why.push('The motors are hardly strong enough for this weight. A lower gear or a second motor would help.');
      }
      if (r.openMeshes.length) {
        why.push('Two gears stand close to each other but do not mesh. Their axles must be the right distance apart.');
        a.push(act('Show the problems', 'check_model', { show: true }));
      }
      if (r.clashes.length) why.push('Parts overlap. What overlaps can jam in reality.');
      if (!why.length)
        return {
          text: 'I found no reason: the motors have power, the gears turn freely and the controls are set. Open the world and press the drive key; if it still stands, tell me what happens.',
          actions: [act('Drive it', 'open_screen', { screen: 'world' }), act('Open Controls', 'open_screen', { screen: 'controls' })],
        };
      return { text: why.map(x => '- ' + x).join('\n'), actions: a.slice(0, 3) };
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
    name: 'find_set',
    label: 'Looked through the official sets',
    description:
      'Searches the offline list of official LEGO sets by number, name, theme or year. Only sets returned here may be named; a set that is not listed is unknown, not made up.',
    properties: { query: { type: 'string' } },
    required: ['query'],
    run: async i => {
      const q = String(i.query);
      await Promise.all([sets.open(), models.open()]);
      const l = sets.search(q, 6);
      const open = act('Search in the Find window', 'open_find', { tab: 'sets', query: q });
      if (!l.length)
        return {
          text: `No official set in the list matches “${q}”. The list ends in ${sets.date.slice(0, 4)}, so a newer set can be missing.`,
          actions: [open],
        };
      const best = l.find(s => s.listed);
      return {
        text: `Official sets in the list:\n${l.map(s => `- ${s.num.replace(/-1$/, '')} ${s.name}, ${s.year}, ${s.theme}. ${n(s.parts, 'part')}.${s.listed ? '' : ' No parts list.'}${models.has(s.num) ? ' Finished model in the program.' : ''}`).join('\n')}`,
        actions: [
          ...l
            .filter(s => models.has(s.num))
            .slice(0, 2)
            .map(s => act(`Open the model of ${s.num.replace(/-1$/, '')}`, 'open_set_model', { number: s.num })),
          ...(best
            ? [
                act(`Build ${best.num.replace(/-1$/, '')} from its parts`, 'build_set', { number: best.num }),
                act(`Lay out the parts of ${best.num.replace(/-1$/, '')}`, 'lay_out_set', { number: best.num }),
              ]
            : []),
          open,
        ],
        data: l,
      };
    },
  },
  {
    name: 'open_set_model',
    label: 'Opened the model of a set',
    description:
      'Opens the finished digital model of an official Technic set as a new project, when the program has one (about 180 sets, from the LDraw Official Model Repository, made by builders after the instructions, not by LEGO). Says how many parts of the set are in it. For other sets it opens an empty project with the parts list beside it, and says that there is no model.',
    properties: {
      number: { type: 'string' },
      title: { type: 'string', description: 'which of the models of the set, when it has several' },
    },
    required: ['number'],
    run: async i => {
      await Promise.all([sets.open(), models.open()]);
      const s = sets.get(String(i.number));
      if (!s) return { text: `There is no set ${i.number} in the list.` };
      const name = `${s.num.replace(/-1$/, '')} ${s.name}`;
      const l = models.of(s.num);
      if (!l.length) {
        if (!s.listed) return { text: `The program has neither a finished model nor a parts list of ${name}.` };
        await buildFromParts(s);
        return {
          text: `The program has no finished model of ${name}, so its parts are on the left. The list says which parts there are, not where they go: follow the building instructions, and the program counts what is already in the model. If you have a model file from Studio (.io, .ldr, .mpd), open it and I will compare it with the list.`,
        };
      }
      const m = l.find(x => i.title && x.title.toLowerCase() === String(i.title).toLowerCase()) ?? l.find(x => !x.title) ?? l[0];
      await openBuilt(s, m);
      return {
        text: `The model of ${name} is open. It has ${n(m.used, 'part')} of the ${m.total.toLocaleString('en')} in the set. Builders made it after the instructions; it is not a file of the LEGO Group.`,
        actions: l
          .filter(x => x !== m)
          .slice(0, 4)
          .map(x => act(x.title || 'Main model', 'open_set_model', { number: s.num, title: x.title })),
      };
    },
  },
  {
    name: 'lay_out_set',
    label: 'Laid out a set',
    description:
      'Opens a new project with every part of an official set lying sorted on the ground. It is the parts list, not the built model.',
    properties: { number: { type: 'string' } },
    required: ['number'],
    run: async i => {
      await sets.open();
      const s = sets.get(String(i.number));
      if (!s) return { text: `There is no set ${i.number} in the list.` };
      if (!s.listed) return { text: `There is no parts list for ${s.num.replace(/-1$/, '')} ${s.name}.` };
      await layOutSet(s);
      return {
        text: `The parts of ${s.num.replace(/-1$/, '')} ${s.name} lie sorted in a new project. The building steps of official sets are not included.`,
      };
    },
  },
  {
    name: 'build_set',
    label: 'Opened the parts of a set',
    description:
      'Opens an empty project with the parts list of an official set beside it, to put the model together by hand after its instructions. Where the program has a finished model, open_set_model opens it; otherwise it never claims to rebuild a set by itself.',
    properties: { number: { type: 'string' } },
    required: ['number'],
    run: async i => {
      await sets.open();
      const s = sets.get(String(i.number));
      if (!s) return { text: `There is no set ${i.number} in the list.` };
      if (!s.listed) return { text: `There is no parts list for ${s.num.replace(/-1$/, '')} ${s.name}.` };
      await buildFromParts(s);
      return {
        text: `The parts of ${s.num.replace(/-1$/, '')} ${s.name} are on the left. The list says which parts there are, not where they go: follow the building instructions, and the program counts what is already in the model. If you have a model file from Studio (.io, .ldr, .mpd), open it and I will compare it with the list.`,
      };
    },
  },
  {
    name: 'about_part',
    label: 'Looked at a part',
    description:
      'Opens the card of one part: numbers, colours it was made in, size, weight, connections, what it does and the sets it is in.',
    properties: { id: { type: 'string', description: 'part number; empty for the selected part' } },
    run: async i => {
      const one = [...(refs.editor?.st.state.selection ?? [])];
      const id = lib.resolve(String(i.id ?? '')) ?? (one.length === 1 ? lib.resolve(model.bricks.get(one[0])!.part) : undefined);
      if (!id)
        return { text: i.id ? `Part ${i.id} is not in the parts database.` : 'Select one part in the 3D view first, then ask again.' };
      app.set({ dialog: { kind: 'part', data: { id } } });
      const u = lib.byId.get(id)?.uses;
      return {
        text: `${nameOf(id)} (${id}).${u ? ` In ${n(u.sets, 'official set')}, ${u.first}–${u.last}.` : ''} Its card is open.`,
      };
    },
  },
  {
    name: 'find_construction',
    label: 'Looked through the constructions',
    description: 'Lists ready constructions (own ones and tested Technic templates: chassis, suspension, gearboxes, turntables) by words.',
    properties: { query: { type: 'string' } },
    run: async i => {
      await openShelf();
      const q = String(i.query ?? '');
      const l = findConstructions(q);
      const open = act('Open the constructions', 'open_find', { tab: 'constructions', query: l.length ? q : '' });
      if (!l.length) return { text: `No construction matches “${q}”.`, actions: [open] };
      return {
        text: `Ready constructions:\n${l
          .slice(0, 8)
          .map(e => `- ${e.name}. ${e.about}`)
          .join('\n')}`,
        actions: [...l.slice(0, 2).map(e => act(`Take: ${e.name}`, 'insert_construction', { id: e.id })), open],
        data: l.map(e => ({ id: e.id, name: e.name, about: e.about, kind: e.kind })),
      };
    },
  },
  {
    name: 'insert_construction',
    label: 'Took a construction',
    description: 'Puts a construction found with find_construction in the user’s hand, to be placed with the mouse.',
    properties: { id: { type: 'string' } },
    required: ['id'],
    run: async i => {
      await openShelf();
      const e = findConstructions('').find(x => x.id === i.id);
      if (!e) return { text: `There is no construction ${i.id}.` };
      await toBuild();
      await insert(await e.parts());
      return { text: `${e.name} is in your hand. Click in the 3D view to place it, Esc to put it away.` };
    },
  },
  {
    name: 'open_find',
    label: 'Opened the Find window',
    description: 'Opens the window with official sets, real vehicles, constructions and the knowledge base.',
    properties: {
      tab: { type: 'string', enum: ['sets', 'vehicles', 'constructions', 'knowledge'] },
      query: { type: 'string' },
      pick: { type: 'string' },
    },
    required: ['tab'],
    run: async i => {
      app.set({ dialog: { kind: 'find', data: { tab: i.tab, q: i.query ?? '', pick: i.pick } } });
      return { text: 'The Find window is open.' };
    },
  },
  {
    name: 'what_fits',
    label: 'Tried parts on the selected one',
    description: 'For the one selected part: which common parts can be connected to it now. Each was tried and holds without overlapping.',
    properties: {},
    run: async () => {
      const ed = refs.editor,
        ids = [...(ed?.st.state.selection ?? [])];
      if (!ed || ids.length !== 1) return { text: 'Select one part in the 3D view first, then ask again.' };
      const p = ed.index.parts.get(ids[0]);
      if (!p) return { text: 'Select one part in the 3D view first, then ask again.' };
      await lib.ensure(COMMON.map(c => c[0]));
      const { fits } = await suggest(ed.index, lib, p.id, taken(ed.index.connections(p)), {
        limit: 8,
        from: model.technic ? COMMON.filter(c => technicPart(c[0])) : COMMON,
      });
      return fits.length
        ? {
            text: `These parts can be connected to ${nameOf(p.def.id)} now:\n${fits.map(f => `- ${nameOf(f.part)} (${f.part})${f.why ? `. ${f.why}` : ''}`).join('\n')}`,
            actions: fits.slice(0, 2).map(f => act(`Place ${f.part}`, 'take_part', { id: f.part })),
          }
        : { text: `Nothing from the common parts can be connected to ${nameOf(p.def.id)}: its points are taken or there is no room.` };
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
    name: 'explain_model',
    label: 'Explained the model',
    description:
      'Engineering explanation of the open model: why it has these parts, how the torque reaches the wheels, how suspension, steering, gearbox and arms work, what matters most, what could be better and its limits. Opens the window with both versions.',
    properties: { depth: { type: 'string', enum: ['simple', 'advanced'] } },
    run: async i => {
      if (!model.bricks.size) return { text: 'The model is empty, so there is nothing to explain yet.' };
      const e = await explainModel();
      if (!e) return { text: 'The model could not be read.' };
      dialog('explain');
      const l = e[i.depth === 'advanced' ? 'advanced' : 'simple'].filter(c => ['force', 'suspension', 'steering', 'arms'].includes(c.id));
      return {
        text: l.length
          ? l.map(c => `${c.title}: ${c.lines[0].text}`).join('\n')
          : 'It has no moving mechanism. The window shows what holds it together.',
        data: e,
      };
    },
  },
  {
    name: 'look_up',
    label: 'Looked in the knowledge base',
    description:
      'Searches the engineering knowledge base for LEGO Technic (chassis, strength, suspension, steering, gears, gearboxes, differentials, axles, motors, actuators, linkages, tracks, balance; principles, proven patterns, common mistakes, and the notes of the user). Use it for every question about how to design or improve a mechanism.',
    properties: { question: { type: 'string' }, topic: { type: 'string' } },
    required: ['question'],
    run: async i => {
      await openNotes();
      const l = lookUp(String(i.question)).slice(0, 3);
      const t = TOPICS.find(x => x.id === i.topic);
      if (!l.length) return { text: t?.text ?? 'I have no notes on that.' };
      const show = t ? l.slice(0, 2) : l;
      return {
        text: [...(t ? [t.text] : []), ...show.flatMap(x => [`${x.title}:`, x.text])].join('\n'),
        actions: [
          act('Open it in the knowledge base', 'open_find', { tab: 'knowledge', pick: l[0].id }),
          ...(l[0].modules ? [act('Take a ready construction', 'insert_construction', { id: l[0].modules[0] })] : []),
        ],
        data: l.map(({ title, text, kind, modules }) => ({ title, text, kind, modules })),
      };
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
      const p = planOffline(d, 1, model.technic);
      if (p.refused) return { text: p.refused };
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
      const open = clarify(d);
      if (open.length)
        return {
          text: `Before I build, please answer ${n(open.length, 'question')} in the AI panel: ${open.map(q => q.text).join(' ')}`,
        };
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
      if (!app.state.project?.job?.plan) return changed(String(i.change));
      await toBuild();
      app.set({ tab: 'ai' });
      void construct(String(i.change), true);
      return { text: 'Building the changed version. Undo brings the old one back.', actions: [act('Stop', 'jobs', { cancel: true })] };
    },
  },
  {
    name: 'changed_version',
    label: 'Made a changed version',
    description:
      'Changes any model, also an imported one, on a copy that becomes its own project; the original stays. Wheelbase (in modules), wheels, ground clearance, springs, motor, gears, stronger frame; for models designed here also drive, suspension, body. Compares both versions.',
    properties: { change: { type: 'string' } },
    required: ['change'],
    run: i => changed(String(i.change)),
  },
  {
    name: 'open_comparison',
    label: 'Opened the comparison',
    description: 'Shows the changed version beside its original, in the AI panel.',
    properties: {},
    run: async () => {
      app.set({ screen: 'build', tab: 'ai' });
      return {
        text: app.state.project?.origin ? 'The comparison is in the AI panel.' : 'This project is not a changed version of another one.',
      };
    },
  },
  {
    name: 'open_original',
    label: 'Opened the original',
    description: 'Opens the project a changed version was made from.',
    properties: {},
    run: async () => {
      if (!app.state.project?.origin) return { text: 'This project is not a changed version of another one.' };
      await openOriginal();
      return { text: 'The original is open.' };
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
      if (!ids.length)
        return {
          text: 'There is no test with weak points for this model.',
          actions: [act('Load it until it breaks', 'run_test', { test: 'load' }), act('Check it', 'check_model')],
        };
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
      const led = followers(model.controls);
      const motors = bricks().filter(b => operated(lib.get(b.part)?.role) && !led.has(b.id));
      if (!motors.length)
        return {
          text: 'There is no motor in the model yet. Add one from the library, with a battery box or hub.',
          actions: [act('Find motors', 'find_library_parts', { query: 'technic motor' })],
        };
      if (i.motor && i.source) {
        const b = motors[i.motor - 1];
        if (!b) return { text: `There is no motor ${i.motor}.` };
        if (!SOURCES.some(s => s[0] === i.source)) return { text: 'That control does not exist.' };
        const role = lib.get(b.part)!.role;
        const old = model.controls.find(c => c.brick === b.id);
        model.setControls([
          ...model.controls.filter(c => c.brick !== b.id),
          {
            name: `${OPERATED[operated(role)!]} ${i.motor}`,
            mode: role.motor?.servo ? ('servo' as const) : ('speed' as const),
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
        l.push(
          `AI builder: ${j.plan?.title ?? j.prompt}, ${j.state === 'planning' ? 'planning' : stagesOf(j.plan)[j.stage].toLowerCase()}`,
        );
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
      text: 'I can work on the open project:\n- report its state and what to do next\n- check it and repair overlaps or loose parts\n- suggest improvements and compare them with the original\n- take it apart into assemblies and show one system\n- find out why something does not move\n- remember what the project has to meet\n- build or change a model from words\n- run any lab test and explain the result\n- calculate speed, pull, climbing and gears\n- find parts, in the model or in the library\n- find official sets and ready constructions\n- tell what fits on the selected part\n- add up the cost and find savings\n- make the building manual',
      actions: [
        act('How is the project?', 'project_status'),
        act('Check it', 'check_model'),
        act('Can it fly?', 'mechanics', { question: 'fly' }),
      ],
    }),
  },
];
function line(x: { state: NeedState }) {
  const mark = { ok: 'Met', bad: 'Not met', unknown: 'Cannot be measured' }[x.state.state];
  return `- ${x.state.title}. ${mark}. ${x.state.text}`;
}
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
  let calls = understand(t, { parts: model.bricks.size, plan: !!app.state.project?.job?.plan });
  // questions about building go to the knowledge base, which knows more than the short explanations
  const general = !calls.length || (calls.length === 1 && calls[0].tool === 'explain' && !calls[0].input.teeth);
  if (general) {
    await openNotes().catch(() => {});
    if (lookUp(t).length) calls = [{ tool: 'look_up', input: { question: t, ...calls[0]?.input } }];
  }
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
