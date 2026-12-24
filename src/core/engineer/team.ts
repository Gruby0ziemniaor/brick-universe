/**
 * The team that designs a construction of LEGO Technic: what each engineer decides, on what it rests, and what the trials showed.
 * These are plain data, so a project can keep them and the panel can show them later.
 */
import type { Design, Mode } from '../ai/design.ts';

/** the steps of the work, in the order a constructor takes them */
export const STEPS = [
  'Understand the idea',
  'Type of construction',
  'Size and proportions',
  'Mechanical systems',
  'Choose Technic parts',
  'Plan the inner structure',
  'Design the chassis and frame',
  'Design the joints',
  'Calculate the gears',
  'Design suspension and steering',
  'Check the stability',
  'Build the model',
  'Try it out in the simulation',
  'Improve weak points',
  'Present the result',
] as const;
export const AGENTS = {
  chief: 'Coordinator',
  chassis: 'Chassis designer',
  suspension: 'Suspension engineer',
  drivetrain: 'Drivetrain engineer',
  gearbox: 'Gearbox engineer',
  structure: 'Structural engineer',
  parts: 'Parts compatibility checker',
  physics: 'Physics verification',
  optimizer: 'Design optimizer',
} as const;
export type Agent = keyof typeof AGENTS;
/** what a statement rests on; nothing is called simulated unless the simulation ran */
export const BASES_OF = {
  rule: 'Rule of construction',
  calculated: 'Calculated',
  checked: 'Checked on the model',
  simulated: 'Tried out in the simulation',
} as const;
export type Basis = keyof typeof BASES_OF;

export interface Option {
  name: string;
  /** 0 to 100, how well it suits this task */ score?: number;
  figures: string[];
  chosen?: true;
  /** known, but not among the tested assemblies, so it cannot be chosen */ unbuilt?: true;
}
export interface Decision {
  agent: Agent;
  topic: string;
  choice: string;
  why: string[];
  basis: Basis;
  options?: Option[];
  /** the note of the knowledge base it follows */ note?: string;
}
export type TrialId = 'stand' | 'drive' | 'steer' | 'gears' | 'arms' | 'rough' | 'climb' | 'tilt' | 'span' | 'quake' | 'run';
export const TRIALS: Record<TrialId, string> = {
  stand: 'Standing on its own',
  drive: 'Driving straight ahead',
  steer: 'Steering',
  gears: 'Changing gears',
  arms: 'Moving every arm and platform',
  rough: 'Uneven track',
  climb: 'Climbing a slope',
  tilt: 'Tilting table',
  span: 'Load in the middle of the bridge',
  quake: 'Earthquake',
  run: 'Running the mechanism',
};
export interface Trial {
  id: TrialId;
  verdict: 'passed' | 'weak' | 'failed';
  text: string;
  /** measured values, for comparing */ figures: Record<string, number>;
  /** simulated seconds */ time: number;
}
export interface Variant {
  design: Design;
  name: string;
  figures: string[];
  score: number;
  chosen?: true;
}
export interface Answer {
  question: string;
  /** null: could not be told */ ok: boolean | null;
  text: string;
}
export interface Round {
  text: string;
  kept: boolean;
  /** the design that did not do well, and what was changed about it */ from?: Design;
  change?: Partial<Design>;
}
export interface Study {
  mode: Mode;
  decisions: Decision[];
  trials: Trial[];
  /** why there were no trials, or fewer */ untested?: string;
  variants: Variant[];
  /** what the variants were compared by */ compared?: Basis;
  /** repairs after a trial that did not go well */ rounds: Round[];
  /** what the design asks itself at the end */ review: Answer[];
  /** what earlier trials already told the team */ recalled?: string;
  ms: number;
}

/** a study from a file that somebody else may have written: only one with everything the panel shows is taken over */
export function isStudy(v: any): v is Study {
  const list = (l: unknown, ok: (x: any) => boolean) =>
    Array.isArray(l) && l.length < 200 && l.every(x => !!x && typeof x === 'object' && ok(x));
  const str = (x: unknown) => typeof x === 'string';
  const strs = (l: unknown) => Array.isArray(l) && l.every(str);
  return (
    !!v &&
    typeof v === 'object' &&
    list(
      v.decisions,
      d =>
        Object.hasOwn(AGENTS, d.agent) &&
        Object.hasOwn(BASES_OF, d.basis) &&
        str(d.topic) &&
        str(d.choice) &&
        strs(d.why) &&
        (d.options === undefined || list(d.options, o => str(o.name) && strs(o.figures))),
    ) &&
    list(v.trials, t => Object.hasOwn(TRIALS, t.id) && ['passed', 'weak', 'failed'].includes(t.verdict) && str(t.text)) &&
    list(v.variants, x => str(x.name) && strs(x.figures)) &&
    list(v.rounds, r => str(r.text)) &&
    list(v.review, a => str(a.question) && str(a.text)) &&
    (v.untested === undefined || str(v.untested))
  );
}

/** what the machine is mainly for: 0 not at all, 1 much, above that it was asked for */
export interface Aims {
  rough: number;
  speed: number;
  load: number;
}
const one = (v: number) => v.toLocaleString('en', { maximumFractionDigits: 1 });
export const text = { one, whole: (v: number) => Math.round(v).toLocaleString('en'), pct: (v: number) => Math.round(v * 100) + '%' };

export function aimsOf(d: Design, words: string[] = []): Aims {
  const a: Aims =
    d.base !== 'wheels'
      ? { rough: 0.3, speed: 0, load: 1 }
      : d.rig
        ? { rough: 0.4, speed: 0.1, load: 1 }
        : d.body === 'suv' || d.body === 'pickup'
          ? { rough: 1, speed: 0.2, load: 0.4 }
          : d.body === 'truck' || d.body === 'tractor'
            ? { rough: 0.6, speed: 0.1, load: 1 }
            : d.body === 'bus'
              ? { rough: 0.2, speed: 0.3, load: 0.6 }
              : { rough: 0.1, speed: 1, load: 0.1 };
  if (words.includes('fast')) a.speed = 1.4;
  if (words.includes('strong')) a.load = 1;
  if (words.includes('rough')) a.rough = 1;
  return a;
}
