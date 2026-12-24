/**
 * Optional use of Claude for planning and conversation. The request is sent by the desktop process, which
 * holds the user's API key; the window never sees it. Without a key everything falls back to local code.
 */
import { checkPlan, PLAN_SCHEMA, type BuildPlan } from '../core/ai/plan.ts';
import type { Setting } from '../core/ai/technicplan.ts';
import { COLORS, colorByCode } from '../render/colors.ts';
import { app, say } from './studio.ts';

export const claudeAvailable = async () => !!window.desktop && (await window.desktop.secret.has('anthropic').catch(() => false));
const colours = () =>
  COLORS.filter(c => c.lego && !c.finish && c.code < 400)
    .slice(0, 60)
    .map(c => `${c.code} ${c.name.replace(/_/g, ' ')}`)
    .join(', ');
let n = 1;
export interface Turn {
  role: 'user' | 'assistant';
  content: any;
}
/** one request; resolves with the finished message, or throws a readable error */
export async function claudeRequest(
  body: Record<string, unknown>,
  onText?: (t: string) => void,
  onId?: (id: string) => void,
): Promise<any> {
  const d = window.desktop;
  if (!d) throw new Error('Claude is available in the desktop app only.');
  const id = 'r' + n++;
  onId?.(id);
  const s = app.state.settings;
  const off = onText ? d.ai.onText((i, t) => i === id && onText(t)) : undefined;
  try {
    const r = await d.ai.start(id, {
      model: s.aiModel,
      max_tokens: 16000,
      ...body,
      output_config: { effort: s.aiEffort, ...((body.output_config as object) ?? {}) },
    });
    if (!r.ok) throw new Error(r.error || 'Claude did not answer.');
    return r.message;
  } finally {
    off?.();
  }
}
const textOf = (m: any) =>
  (m.content as any[])
    .filter(b => b.type === 'text')
    .map(b => b.text)
    .join('');
/** why an answer cannot be used, or null */
export function problem(m: any): string | null {
  switch (m.stop_reason) {
    case 'refusal':
      return 'Claude declined this request.';
    case 'max_tokens':
      return 'The answer was cut off because it was too long.';
    case 'schema_enforcement_failed':
      return 'Claude could not produce a valid plan this time.';
    default:
      return null;
  }
}
const SYSTEM = `You plan brick models for a construction program. The program turns your plan into real parts, checks connections, collisions, strength and mechanics, and simulates the result with real physics.
Choose the kind that fits; kinds other than sculpture have proven mechanics (motors, gears, steering, slewing, boom). Use sculpture with shapes only for subjects no other kind covers.
Never promise what bricks and motors cannot do: nothing flies without enough thrust, armour gives no powers. State such limits briefly in "limits". Take real vehicles or characters only as inspiration.`;
const MODE = {
  engineering: 'The person wants a machine that works well and is no more complicated than it has to be.',
  creative: 'The person wants an unusual machine: combine assemblies in a way that is rarely seen.',
  extreme: 'The person wants the most detailed machine: use as many working mechanisms as go together.',
};
/** asks Claude for a plan; returns null and tells the user when it is not possible, so local planning takes over */
export async function claudePlan(
  text: string,
  old: BuildPlan | undefined,
  technic: boolean,
  note: (t: string) => void,
  setting: Setting = {},
): Promise<BuildPlan | null> {
  if (!(await claudeAvailable())) {
    say('No Claude API key is stored, so the built-in planner is used.', 'warn');
    return null;
  }
  note('Claude is planning the model');
  try {
    const { source: _s, seed: _e, ...was } = old ?? ({} as BuildPlan);
    const ask = old ? `Current plan:\n${JSON.stringify(was)}\n\nChange it as follows, keeping everything else:\n${text}` : text;
    const m = await claudeRequest({
      system: `${SYSTEM}\nLDraw colour codes: ${colours()}.`,
      messages: [
        {
          role: 'user',
          content: technic
            ? `${ask}\n\nOnly LEGO Technic parts are allowed: set "technic" to true and choose one of the kinds available for it. In design, set only what the request says or clearly needs; the engineers of the program choose the rest by calculation and trial. ${MODE[setting.mode ?? 'engineering']}`
            : ask,
        },
      ],
      output_config: { format: { type: 'json_schema', schema: PLAN_SCHEMA } },
    });
    const p = problem(m);
    if (p) throw new Error(p);
    let j: unknown;
    try {
      j = JSON.parse(textOf(m));
    } catch {
      throw new Error('The plan was not readable.');
    }
    return checkPlan(j, c => colorByCode.has(c), old?.seed ?? 1 + Math.floor(Math.random() * 9999), technic, setting);
  } catch (e) {
    say(`${(e as Error).message} The built-in planner is used instead.`, 'warn');
    return null;
  }
}
export { textOf };
