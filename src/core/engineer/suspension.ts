/**
 * The suspension designer. It knows the ways to hang a wheel, which of them exist here as tested assemblies, and works out from the
 * springs that are really used, the levers of the wishbones and the weight on each axle how far the wheels sink in, how much way is
 * left and how stiff the machine rides. From these it chooses, separately for the front and the back.
 */
import { DROOP, SHOCKS, wishboneAt } from '../ai/technic.ts';
import type { Design } from '../ai/design.ts';
import type { PartsLibrary } from '../parts/library.ts';
import { text, type Aims, type Decision, type Option } from './team.ts';

const LDU = 0.04;
export type SpringKind = 'soft' | 'hard';
export interface Spring {
  /** N per cm, preload and stroke in LDU */ k: number;
  preload: number;
  travel: number;
}
/** what is known about hanging wheels; `built` says whether there is a tested assembly of it here */
export const LAYOUTS: { id: string; name: string; built: boolean; text: string; note: string }[] = [
  {
    id: 'wishbone',
    name: 'Double wishbones',
    built: true,
    text: 'Two arms of the same length guide each wheel, so it stays upright over its whole way.',
    note: 'double-wishbone',
  },
  {
    id: 'pendulum',
    name: 'Swinging solid axle',
    built: true,
    text: 'A stiff axle turns around its middle, so both wheels keep touching the ground. It carries a lot and does not spring.',
    note: 'pendular',
  },
  {
    id: 'strut',
    name: 'MacPherson strut',
    built: false,
    text: 'The shock absorber guides the wheel itself. LEGO shock absorbers bend under side forces, and there is no tested assembly.',
    note: 'strut',
  },
  {
    id: 'multilink',
    name: 'Multi-link axle',
    built: false,
    text: 'Several short rods guide each wheel. Each rod adds play, and there is no tested assembly.',
    note: 'multi-link',
  },
  {
    id: 'live',
    name: 'Sprung live axle',
    built: false,
    text: 'A stiff axle on springs, held by long rods. There is no tested assembly yet.',
    note: 'live-axle',
  },
];

export interface Ride {
  /** cm that the wheel sinks in at rest, and what is left until the shock absorber is pressed in fully */ sag: number;
  left: number;
  /** share of the way that is used up at rest, and under three times the weight */ rest: number;
  hard: number;
  /** N per cm at the wheel */ rate: number;
  /** swings per second */ hz: number;
}
/** highest point of the wheel, where the shock absorber has no way left */
const MOST = (travel: number) => {
  let a = 0,
    b = 60;
  for (let i = 0; i < 40; i++) {
    const m = (a + b) / 2;
    if (wishboneAt(m).squeeze < travel) a = m;
    else b = m;
  }
  return a;
};
const push = (s: Spring, rise: number, n = 2) => {
  const w = wishboneAt(rise);
  return n * s.k * (Math.max(0, w.squeeze) + s.preload) * LDU * w.lever;
};
/** how a wheel on wishbones rides under a load in N */
export function ride(s: Spring, load: number, n = 2): Ride {
  const top = MOST(s.travel);
  const at = (f: number) => {
    if (push(s, 0, n) >= f) return 0;
    if (push(s, top, n) <= f) return top;
    let a = 0,
      b = top;
    for (let i = 0; i < 40; i++) {
      const m = (a + b) / 2;
      if (push(s, m, n) < f) a = m;
      else b = m;
    }
    return a;
  };
  const x = at(load),
    rate = (push(s, Math.min(top, x + 1), n) - push(s, Math.max(0, x - 1), n)) / ((Math.min(top, x + 1) - Math.max(0, x - 1)) * LDU);
  return {
    sag: x * LDU,
    left: (top - x) * LDU,
    rest: x / top,
    hard: at(load * 3) / top,
    rate,
    hz: Math.sqrt((rate * 1e5) / ((load / 9.81) * 1000)) / (2 * Math.PI),
  };
}
export async function springsOf(lib: PartsLibrary): Promise<Record<SpringKind, Spring>> {
  await lib.ensure(Object.values(SHOCKS));
  return { soft: lib.must(SHOCKS.soft).role.spring!, hard: lib.must(SHOCKS.hard).role.spring! };
}
/** how much of the way should be used up at rest: a wheel needs way down as well, to follow a hole */
export const target = (a: Aims) => (a.speed >= Math.max(a.rough, a.load) ? 0.2 : a.rough >= a.load ? 0.38 : 0.28);
const rate = (r: Ride, want: number) => Math.max(0, 100 - Math.abs(r.rest - want) * 190 - Math.max(0, r.hard - 0.97) * 700);

export interface SpringChoice {
  front: SpringKind;
  rear: SpringKind;
  f: Ride;
  r: Ride | null;
  score: number;
}
export const SPRING_NAMES: Record<string, string> = {
  'soft soft': 'Soft springs on every axle',
  'hard hard': 'Hard springs on every axle',
  'soft hard': 'Soft springs in front and hard ones at the back',
  'hard soft': 'Hard springs in front and soft ones at the back',
};
/** every set of springs for this load per wheel, best first; behind a swinging axle there are none */
export function springSets(springs: Record<SpringKind, Spring>, front: number, rear: number | null, aims: Aims): SpringChoice[] {
  const want = target(aims);
  const out: SpringChoice[] = [];
  for (const f of ['soft', 'hard'] as const)
    for (const r of rear === null ? [f] : (['soft', 'hard'] as const)) {
      const a = ride(springs[f], front),
        b = rear === null ? null : ride(springs[r], rear);
      // springs that differ are one more thing to get right, and front and back should sink in alike
      const level = b ? Math.abs(a.sag - b.sag) * 30 : 0;
      out.push({
        front: f,
        rear: r,
        f: a,
        r: b,
        score: (rate(a, want) + (b ? rate(b, want) : rate(a, want))) / 2 - level - (f === r ? 0 : 3),
      });
    }
  return out.sort((a, b) => b.score - a.score);
}
const cm = (v: number) => `${text.one(v)} cm`;
export const rideText = (r: Ride) => `${cm(r.sag)} down at rest, ${cm(r.left)} left, ${text.one(r.rate)} N/cm`;

/** The decision with its reasons. `load` is the weight on one wheel of each axle in N; `fixed` says what the request laid down. */
export function designSuspension(
  d: Design,
  o: { springs: Record<SpringKind, Spring>; front: number; rear: number; aims: Aims; fixed: Set<string>; clearance: number },
): { decision: Decision; best: Partial<Design>; sets: SpringChoice[] } | null {
  if (d.base !== 'wheels') return null;
  const swing = d.rear === 'pendulum';
  const sets = springSets(o.springs, o.front, swing ? null : o.rear, o.aims);
  const asked = o.fixed.has('spring') || o.fixed.has('rearSpring');
  const pick = asked ? (sets.find(s => s.front === d.spring && (swing || s.rear === (d.rearSpring ?? d.spring))) ?? sets[0]) : sets[0];
  const options: Option[] = sets.map(s => ({
    name: swing ? (s.front === 'soft' ? 'Soft springs in front' : 'Hard springs in front') : SPRING_NAMES[`${s.front} ${s.rear}`],
    score: Math.max(0, Math.round(s.score)),
    figures: [`Front: ${rideText(s.f)}`, ...(s.r ? [`Rear: ${rideText(s.r)}`] : [])],
    ...(s === pick ? { chosen: true as const } : {}),
  }));
  for (const l of LAYOUTS)
    if (!l.built) options.push({ name: l.name, figures: [l.text], unbuilt: true });
    else if (l.id !== (swing ? 'pendulum' : 'wishbone') && (l.id === 'wishbone' || d.body === 'truck'))
      options.push({ name: l.name, figures: [l.text] });
  const way = pick.f.sag + pick.f.left;
  const why = [
    swing
      ? 'In front each wheel moves on its own. The rear axle is stiff and swings around its middle: it carries the load without sinking in, and both wheels stay on the ground.'
      : 'Each wheel moves on its own. Two arms of equal length above each other keep the tyre upright, however far it is pressed in.',
    asked
      ? 'You chose the springs, so they stay as you want them.'
      : o.aims.speed >= Math.max(o.aims.rough, o.aims.load)
        ? 'A fast car should lie firmly, so only about a fifth of the way of the springs is used up at rest.'
        : o.aims.rough >= o.aims.load
          ? 'On rough ground a wheel must also be able to drop into a hole, so more than a third of the way is used up at rest.'
          : 'Under a load the springs need a reserve, so less than a third of their way is used up at rest.',
    `The wheels move ${cm(way)} in all, and ${text.pct(pick.f.hard)} of the way is used under three times the weight.`,
    `The lowest point between the wheels is ${cm(o.clearance)} above the ground.`,
    `The shock absorbers stand at 80% of the length of the arms. A wheel moves sideways by ${text.one(Math.abs(wishboneAt(20).scrub) * 0.4)} mm on its way, so the tyres hardly rub.`,
  ];
  void DROOP;
  return {
    decision: {
      agent: 'suspension',
      topic: 'Suspension',
      choice: swing ? 'Double wishbones in front, swinging solid axle behind' : options.find(x => x.chosen)!.name + ', double wishbones',
      why,
      basis: 'calculated',
      options,
      note: swing ? 'pendular' : 'double-wishbone',
    },
    best: asked
      ? {}
      : { spring: pick.front, ...(swing || pick.rear === pick.front ? { rearSpring: undefined } : { rearSpring: pick.rear }) },
    sets,
  };
}
