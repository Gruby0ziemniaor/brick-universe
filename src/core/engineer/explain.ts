/**
 * ENGINEERING EXPLANATION: why a construction is the way it is, once in plain words and once with numbers. It is read off the parts
 * that are really there, so it holds for models that were built or changed by hand as well. What the team decided and tried out is
 * added when the model was designed here and has not been changed since.
 */
import type { Placed } from '../connect/connect.ts';
import { breakdown } from '../analysis/assemblies.ts';
import { hasPower } from '../analysis/report.ts';
import { partOf, shockParts } from '../sim/assemble.ts';
import { efficiency, LOSS } from './agents.ts';
import { survey, type Facts, type Path } from './facts.ts';
import { text, TRIALS, type Study } from './team.ts';

const { one, whole, pct } = text;
export interface Line {
  text: string;
  /** what it speaks of, to be shown in the model */ parts?: number[];
  /** the note of the knowledge base */ note?: string;
}
export interface Chapter {
  id: 'what' | 'why' | 'force' | 'gearbox' | 'arms' | 'suspension' | 'steering' | 'key' | 'tried' | 'better' | 'limits';
  title: string;
  lines: Line[];
}
export interface Explanation {
  simple: Chapter[];
  advanced: Chapter[];
}
export const TITLES: Record<Chapter['id'], string> = {
  what: 'What it is',
  why: 'Why it has these parts',
  force: 'How the motor drives it',
  gearbox: 'How the gears change',
  arms: 'How the arms move',
  suspension: 'How the suspension works',
  steering: 'How it steers',
  key: 'The most important parts',
  tried: 'What was tried out',
  better: 'What could be better',
  limits: 'What to keep in mind',
};
const STEP_LOSS = (k: Path['steps'][number]['kind']) => 1 - LOSS[k];

export interface ExplainOptions {
  groups?: Map<number, string>;
  /** controls by the part they move */ controls?: { name: string; brick: number; pos?: string; auto?: unknown; gears?: unknown[] }[];
  /** only when the model is still the one that was studied */ study?: Study;
  limits?: string[];
}
export function explain(ps: Placed[], o: ExplainOptions = {}): Explanation {
  const f = survey(ps);
  const simple = new Map<Chapter['id'], Line[]>(),
    advanced = new Map<Chapter['id'], Line[]>();
  const put = (to: Map<Chapter['id'], Line[]>) => (id: Chapter['id'], words: string, parts?: number[], note?: string) => {
    const l = to.get(id) ?? to.set(id, []).get(id)!;
    if (words && !l.some(x => x.text === words))
      l.push({ text: words, ...(parts?.length ? { parts: [...new Set(parts)] } : {}), ...(note ? { note } : {}) });
  };
  const S = put(simple),
    A = put(advanced);
  const both = (id: Chapter['id'], words: string, parts?: number[], note?: string) => {
    S(id, words, parts, note);
    A(id, words, parts, note);
  };
  const ids = (t: (p: Placed) => unknown) => ps.filter(t).map(p => p.id);
  const r = f.report,
    m = f.m;
  const b = breakdown(ps, f.cs, o.groups ?? new Map(), m);
  const part = new Map(ps.map(p => [p.id, p]));
  /** a track has many links; a chain between two gears drives a wheel */
  const tracked = m.belts.some(x => x.wheels.some(w => part.get(partOf(w.part))?.def.role.sprocket));
  const system = (s: string) => b.assemblies.filter(a => a.system === s).flatMap(a => a.parts);

  // ---- what it is ----------------------------------------------------------------------------------
  both(
    'what',
    `${whole(ps.length)} parts, ${whole(r.mass)} g. It is ${one(r.size[0])} cm wide, ${one(r.size[1])} cm high and ${one(r.size[2])} cm long.`,
  );
  A(
    'what',
    `Joints: ${whole(f.cs.length)}. Places where something can turn: ${whole(m.hinges.length)}. Pairs of gears: ${whole(m.meshes.length)}.`,
  );
  if (r.stability?.stable) {
    S(
      'what',
      r.stability.tip > 35
        ? 'It stands very steadily, because its weight lies low between its wheels or feet.'
        : r.stability.tip > 18
          ? 'It stands steadily on level ground.'
          : 'It is top-heavy: a push can tip it over.',
    );
    A(
      'what',
      `Its centre of mass lies ${one(r.stability.height)} cm above the ground, and it tips over beyond ${whole(r.stability.tip)}°.`,
    );
  }

  // ---- why these parts -------------------------------------------------------------------------------
  const frames = ids(p => /Open Center|Beam .* H-Shape|Frame/i.test(p.def.name));
  if (frames.length) {
    S(
      'why',
      'The closed frames are the skeleton. A ring of beams cannot be pushed crooked, so everything else is fixed to them.',
      frames,
      'frame-core',
    );
    A(
      'why',
      `Closed frames in the skeleton: ${whole(frames.length)}. A ring takes up shear in its own corners, where single beams on pins would fold like a pair of scissors.`,
      frames,
      'frame-core',
    );
  }
  const pins = ids(p => p.def.role.pin === 'friction'),
    free = ids(p => p.def.role.pin === 'free');
  if (pins.length) {
    S('why', 'Pins with small ridges hold beams firmly together. Smooth pins sit wherever something has to turn.', pins, 'pin-kinds');
    A(
      'why',
      `Pins with friction, for what stays put: ${whole(pins.length)}. Smooth pins, for what turns: ${whole(free.length)}.`,
      [...pins, ...free],
      'pin-kinds',
    );
  }
  const diffs = ids(p => p.def.role.differential);
  if (diffs.length) {
    S(
      'why',
      'In a bend the outer wheel has a longer way to go. The differential lets it turn faster than the inner one, and still drives both.',
      diffs,
      'diff-frame',
    );
    A(
      'why',
      diffs.length === 1
        ? 'The differential shares the torque equally between left and right. If one wheel hangs in the air, the other one gets no force either.'
        : `Differentials: ${diffs.length}. Each one shares the torque equally between left and right. If one wheel hangs in the air, the other one gets no force either.`,
      diffs,
      'diff-frame',
    );
  }
  const cardans = ids(p => p.def.role.cardan);
  if (cardans.length)
    both(
      'why',
      f.axles.some(a => a.springs)
        ? 'Universal joints let a shaft turn although it is bent, so a wheel can move up and down and still be driven.'
        : 'Universal joints let a shaft turn although it is bent, so a motor can stand where there is room for it.',
      cardans,
      'universal-joint',
    );
  const battery = ids(p => p.def.role.battery);
  if (battery.length)
    both(
      'why',
      'The battery box is the heaviest part. It sits where its weight helps: low down, or as a counterweight to an arm.',
      battery,
      'counterweight',
    );
  const panels = system('body').filter(i => /Panel|Fairing|Mudguard/i.test(part.get(i)!.def.name));
  if (panels.length)
    both('why', 'Panels give it its shape. They carry nothing, so they can be left off without harm.', panels, 'body-hang');

  // ---- how the motor drives it --------------------------------------------------------------------------
  const rolling = f.paths.filter(p => p.wheels.length);
  for (const p of rolling) {
    const parts = [p.motor, ...p.steps.flatMap(s => [s.from, s.to]), ...p.wheels];
    if (p.steps.length || !m.belts.length) S('force', way(p), parts, 'ratio');
    if (m.shifts.length) S('force', 'This holds for the gear that is engaged now. Another one gives more speed or more force.', parts);
    if (m.shifts.length) A('force', 'These numbers hold for the gear that is engaged now.', parts);
    if (p.differentials)
      S('force', 'Then the force goes through the differential into both half shafts, and from there to the wheels.', [
        ...diffs,
        ...cardans,
      ]);
    numbers(p, parts);
  }
  if (m.belts.length) {
    const parts = m.belts.flatMap(x => [...x.links.flat().map(p => p.id), ...x.wheels.map(w => w.part)]).map(partOf);
    both(
      'force',
      tracked
        ? 'A motor turns the toothed wheel of each track. The track lays itself down in front and is picked up behind, so its weight rests on a large area.'
        : 'A chain carries the rotation over a long way without a row of gears.',
      parts,
      tracked ? 'track-motors' : 'ratio',
    );
  }
  if (m.pistons.length)
    both(
      'force',
      'The crankshaft has a throw for every piston. While it turns, the throws push the pistons up and down, some up while the others go down.',
      ids(p => /Crank|Piston/i.test(p.def.name)),
      'crankshaft',
    );
  for (const p of f.paths)
    if (!p.wheels.length && p.steps.length && !part.get(p.motor)?.def.role.motor?.servo)
      numbers(p, [p.motor, ...p.steps.flatMap(s => [s.from, s.to])]);
  if (r.motors.length && !hasPower(ps))
    both(
      'force',
      'There is no battery box, so its motors cannot turn yet.',
      r.motors.map(x => x.brick),
    );
  if (!r.motors.length && m.meshes.length) both('force', 'It has gears but no motor. It is moved by hand.');

  function way(p: Path): string {
    const s = p.steps[0];
    if (!s) return 'The motor sits directly on the shaft of the wheels, so they turn as fast as it does.';
    if (p.steps.length > 1) {
      const all = p.steps.reduce((a, x) => (a * x.teeth[1]) / x.teeth[0], 1),
        n = p.steps.length;
      return all > 1.05
        ? `On its way to the wheels the rotation passes ${n} pairs of gears. Together they make the wheels turn ${one(all)} times slower than the motor, but with about ${one(all)} times the force. It works like a low gear on a bicycle.`
        : all < 0.95
          ? `On its way to the wheels the rotation passes ${n} pairs of gears. Together they make the wheels turn ${one(1 / all)} times faster than the motor, but with less force.`
          : `On its way to the wheels the rotation passes ${n} pairs of gears. Together they change nothing, so the wheels turn as fast as the motor: quick, but not strong.`;
    }
    const slower = s.teeth[1] / s.teeth[0];
    return Math.abs(slower - 1) < 0.05
      ? `The motor turns two gears of equal size, with ${s.teeth[0]} teeth each. Nothing is slowed down here: that makes it fast, but not strong.`
      : slower > 1
        ? `The motor turns a gear with ${s.teeth[0]} teeth, and that one turns a gear with ${s.teeth[1]} teeth. The next shaft turns ${one(slower)} times slower, but with ${one(slower)} times the force. It works like a low gear on a bicycle.`
        : `The motor turns a gear with ${s.teeth[0]} teeth, and that one turns a gear with ${s.teeth[1]} teeth. The next shaft turns ${one(1 / slower)} times faster, but with less force.`;
  }
  function numbers(p: Path, parts: number[]) {
    let torque = p.stall,
      rpm = p.rpm;
    A('force', `Motor: ${whole(p.rpm)} turns a minute without load, ${one(p.stall)} N·cm at standstill.`, [p.motor], 'ratio');
    for (const s of p.steps) {
      const k = s.teeth[1] / s.teeth[0];
      torque *= k * STEP_LOSS(s.kind);
      rpm /= k;
      A(
        'force',
        s.kind === 'worm'
          ? `Worm gear on ${s.teeth[1]} teeth: ${one(k)} to 1. It cannot be turned back from the other side, so it holds a load by itself.`
          : s.kind === 'bevel'
            ? `${s.teeth[0]} to ${s.teeth[1]} teeth at a right angle: then ${whole(rpm)} turns a minute and up to ${whole(torque)} N·cm.`
            : `${s.teeth[0]} to ${s.teeth[1]} teeth: then ${whole(rpm)} turns a minute and up to ${whole(torque)} N·cm.`,
        [s.from, s.to],
      );
    }
    if (p.wheels.length) {
      const R = f.axles.find(a => a.driven)?.r ?? 0;
      if (R)
        A(
          'force',
          `At a wheel radius of ${one(R)} cm this gives ${whole((rpm / 60) * 2 * Math.PI * R)} cm/s and up to ${one(torque / R)} N of push.`,
          parts,
        );
    }
    A('force', `By estimate ${pct(1 - efficiency(p))} of the power is lost in gears and joints.`, parts);
  }

  // ---- gearbox ----------------------------------------------------------------------------------------------
  if (m.shifts.length) {
    const rings = m.shifts.map(s => s.ring.id);
    const lever = o.controls?.find(c => c.gears?.length);
    S(
      'gearbox',
      'All gears touch each other all the time. Some of them run loose on their shaft. A driving ring slides over and locks one of them, and only this one passes on the force.',
      rings,
      'ring-gearbox',
    );
    A(
      'gearbox',
      `${whole(rings.length)} driving rings lock one loose gear each to its shaft. No teeth have to slide into each other, so it can change under way.`,
      rings,
      'ring-gearbox',
    );
    if (lever)
      both(
        'gearbox',
        `One lever moves all rings together through ${lever.gears!.length} speeds, so two of them can never be engaged at once.`,
        rings,
      );
    if (lever?.auto || o.controls?.some(c => c.auto))
      both('gearbox', 'It can change by itself: the program watches how fast the motor turns. No mechanism in the model does this.', rings);
  }

  // ---- arms ----------------------------------------------------------------------------------------------------
  if (m.rams.length) {
    const rams = m.rams.map(x => partOf(x.part));
    S(
      'arms',
      'A linear actuator is a screw in a tube. A motor turns the screw, and the rod slowly pushes out. The arm stays where it is when the motor stops.',
      rams,
      'actuator',
    );
    A(
      'arms',
      `${whole(m.rams.length)} linear actuators. Their thread locks itself, so the weight of the arm cannot push them back. Close to the pivot a small movement of the rod makes a large one at the tip, but needs more force.`,
      rams,
      'actuator',
    );
  }
  const table = ids(p => /Turntable/i.test(p.def.name));
  if (table.length) {
    S('arms', 'The turntable carries the whole upper part and lets it turn all the way round.', table, 'turntable-load');
    A(
      'arms',
      'The turntable takes up the weight on a wide ring. A motor with a small gear turns its outer teeth, which gears it down strongly.',
      table,
      'turntable-load',
    );
  }

  // ---- suspension -------------------------------------------------------------------------------------------------
  if (m.springs.length) {
    const shocks = m.springs.flatMap(shockParts);
    const sus = system('suspension');
    S(
      'suspension',
      'Each wheel can move up on its own when it meets a bump. The shock absorber is pressed in and pushes the wheel back down, so the body stays calm.',
      sus.length ? sus : shocks,
      'double-wishbone',
    );
    const s = part.get(m.springs[0].part)?.def.role.spring;
    if (s) {
      A(
        'suspension',
        `${whole(m.springs.length)} shock absorbers of ${one(s.k)} N/cm. They are pressed in a little even without a load, so the model does not sag at once.`,
        shocks,
        'spring-choice',
      );
      for (const a of f.axles)
        if (a.springs) {
          const each = a.load / a.springs;
          A('suspension', `This axle carries ${one(a.load)} N on ${a.springs} shock absorbers, about ${one(each)} N on each.`, a.wheels);
        }
    }
    A(
      'suspension',
      'The arms above and below the hub form a parallelogram, so a wheel stays upright while it moves.',
      sus,
      'double-wishbone',
    );
    if (f.clearance > 0) A('suspension', `The lowest point between the wheels is ${one(f.clearance)} cm above the ground.`);
  } else if (f.axles.length > 1)
    both('suspension', 'It has no springs. That is stiff and simple, but on rough ground a wheel can lift off.');

  // ---- steering ------------------------------------------------------------------------------------------------------
  const servos = ids(p => p.def.role.motor?.servo);
  const steering = system('steering');
  if (steering.length && f.axles.length > 1) {
    const rack = ids(p => /^Technic (Gear|Steering) Rack/.test(p.def.name)).length > 0;
    S(
      'steering',
      rack
        ? servos.length
          ? 'A servo motor turns a small gear. It pushes a toothed rack to the left or to the right, and two rods pull the wheels with it.'
          : 'A small gear on the steering shaft pushes a toothed rack to the left or to the right, and two rods pull the wheels with it.'
        : servos.length
          ? 'A servo motor turns a small gear. Its rotation becomes a push to the left or to the right, and two rods pull the wheels with it.'
          : 'The rotation of the steering shaft becomes a push to the left or to the right, and two rods pull the wheels with it.',
      [...servos, ...steering],
      'servo-gear',
    );
    A(
      'steering',
      rack
        ? 'The rack turns the rotation into a straight movement. The levers on the hubs point inwards, so the inner wheel turns farther than the outer one, as it has to on its smaller circle.'
        : 'The levers on the hubs point inwards, so the inner wheel turns farther than the outer one, as it has to on its smaller circle.',
      steering,
      'ackermann',
    );
    if (f.wheelbase)
      A(
        'steering',
        `With its wheelbase of ${one(f.wheelbase)} cm, wheels turned by 20° give a circle with a radius of about ${whole(f.wheelbase / Math.tan(Math.PI / 9))} cm, and by 30° one of ${whole(f.wheelbase / Math.tan(Math.PI / 6))} cm.`,
      );
    if (servos.length > 1)
      both('steering', 'The rear wheels steer too, against the front ones. That makes the circle smaller.', servos, 'four-wheel-steer');
  } else if (tracked && r.motors.length > 1)
    both(
      'steering',
      'It steers with its tracks. If one runs slower it drives a bend, and if they run against each other it turns on the spot.',
      r.motors.map(x => x.brick),
      'track-steer',
    );

  // ---- the most important parts ------------------------------------------------------------------------------------------
  const weak = r.strength?.weak?.[0];
  if (weak) {
    S('key', 'This joint carries the most at rest. If anything gives way first, it is here.', [partOf(weak.a), partOf(weak.b)], 'two-pins');
    A('key', `The most loaded joint uses ${pct(weak.use)} of its strength at rest.`, [partOf(weak.a), partOf(weak.b)], 'two-pins');
  }
  const core = b.assemblies.filter(a => a.system === 'chassis').sort((x, y) => y.mass - x.mass)[0];
  if (core) both('key', 'The chassis. Every force from the wheels, the motors and the body runs through it.', core.parts, 'rails-two');
  if (diffs.length)
    both(
      'key',
      diffs.length > 1
        ? 'The differentials. Without them the wheels would rub in every bend.'
        : 'The differential. Without it the wheels would rub in every bend.',
      diffs,
    );
  if (m.shifts.length)
    both(
      'key',
      'The driving rings. They decide which gear passes on the force.',
      m.shifts.map(s => s.ring.id),
    );
  if (table.length) both('key', 'The turntable. It joins the lower and the upper part, and nothing else does.', table);

  // ---- what was tried out ----------------------------------------------------------------------------------------------------
  if (o.study?.trials.length) {
    for (const t of o.study.trials) {
      S('tried', `${TRIALS[t.id]}: ${VERDICTS[t.verdict]}`);
      A('tried', `${TRIALS[t.id]}: ${t.text}`);
    }
    if (o.study.untested) both('tried', o.study.untested);
  } else both('tried', o.study?.untested ?? 'Nothing yet, at least not as it is now. The test lab and the world show how it behaves.');

  // ---- what could be better, and its limits ----------------------------------------------------------------------------------------
  better(f, S, A);
  for (const t of o.study?.trials ?? []) if (t.verdict !== 'passed') both('better', t.text);
  if (!simple.get('better')) both('better', 'The calculation finds no weak point. Trials in the test lab can still show one.');
  for (const l of o.limits ?? []) both('limits', l);
  both('limits', 'Hoses and cables are not laid, so leave room for them when you build it.');
  A('limits', 'The strength of joints and the losses in gears are estimates from builders’ measurements, not data from LEGO.');
  S('limits', 'The program calculates with careful estimates. Real parts can be a little stronger or weaker.');

  const out = (to: Map<Chapter['id'], Line[]>): Chapter[] =>
    (Object.keys(TITLES) as Chapter['id'][]).flatMap(id => (to.get(id)?.length ? [{ id, title: TITLES[id], lines: to.get(id)! }] : []));
  return { simple: out(simple), advanced: out(advanced) };
}
const VERDICTS = { passed: 'went well', weak: 'with weak points', failed: 'went wrong' };

type Put = (id: Chapter['id'], words: string, parts?: number[], note?: string) => void;
function better(f: Facts, S: Put, A: Put) {
  const r = f.report;
  const both: Put = (...a) => (S(...a), A(...a));
  if (r.clashes.length)
    both(
      'better',
      'Some parts take up the same space. They have to be moved before it can be built.',
      r.clashes.flatMap(c => [c.a, c.b]).map(partOf),
    );
  if (r.pieces.length > 1)
    both(
      'better',
      'Not everything is joined together. The loose pieces need a pin.',
      r.pieces.slice(1).flatMap(p => p.ids),
    );
  const locked = f.trains.filter(t => t.locked);
  if (locked.length) both('better', 'A row of gears blocks itself and cannot turn.');
  if ((r.strength?.worst ?? 0) > 0.5)
    both('better', 'The most loaded joint has little reserve. A second pin or a beam across it would help.', undefined, 'cross-lock');
  if (r.stability?.stable && r.stability.tip < 18)
    both('better', 'A wider base or more weight low down would keep it from tipping over.', undefined, 'tipping');
  const car = f.axles.length > 1 && f.track > 4;
  const main = f.paths.find(p => p.wheels.length);
  if (main && efficiency(main) < 0.65)
    both('better', 'The way from the motor to the wheels has many gears. Fewer of them would waste less power.');
  if (car && f.clearance > 0 && f.clearance < 1.2)
    both('better', 'It lies close to the ground. Larger wheels would take it over higher obstacles.', undefined, 'clearance');
  const drive = f.axles.filter(a => a.driven).length;
  if (car && drive && drive < f.axles.length)
    both(
      'better',
      'Only some of its wheels are driven. With all wheels driven it would have more grip on slopes.',
      undefined,
      'four-by-four',
    );
}
