/**
 * Does the force of the motors arrive at the wheels? The machine drives up a slope at a steady speed. What the motors give and what
 * lifts the weight are measured apart from each other; the simulation has no other losses on asphalt than tyres that slip.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import type { PartsLibrary } from '../../../src/core/parts/library.ts';
import { planOffline } from '../../../src/core/ai/plan.ts';
import { develop } from '../../../src/core/engineer/develop.ts';
import { climb as onRamp } from '../../../src/core/engineer/trials.ts';
import { build } from '../../../src/core/ai/build.ts';
import { bindControl } from '../../../src/core/model/model.ts';
import { findConnections } from '../../../src/core/connect/connect.ts';
import { Simulation, type Construct } from '../../../src/core/sim/simulation.ts';
import { floor, library, put, run, standing } from './help.ts';

const G = 981;
let L: PartsLibrary;
beforeAll(async () => {
  L = await library();
});
/** the floor stays level and gravity leans instead, which is the same slope without an end */
const lean = (s: Simulation, angle: number) => {
  const a = (angle * Math.PI) / 180;
  s.world.gravity = { x: 0, y: -G * Math.cos(a), z: -G * Math.sin(a) };
};
const mass = (c: Construct) => c.bodies.reduce((n, b) => n + b.mass, 0);
/** place of the centre of mass along the slope, cm */
const along = (c: Construct) => c.bodies.reduce((n, b) => n + b.rb.worldCom().z * b.mass, 0) / mass(c);

async function climb(text: string, technic: boolean, angle: number) {
  const r = await build(L, planOffline(text, 1, technic));
  const ps = await put(L, r.items);
  const s = new Simulation();
  floor(s);
  const c = s.addConstruct(ps, findConnections(ps), [0, standing(ps) + 0.1, 0], { breakable: true });
  const controls = r.controls.map(x => bindControl(x, i => i));
  run(s, 0.6);
  lean(s, angle);
  const drives = controls.filter(k => k.pos?.includes('drive'));
  for (const k of controls) if (!k.gears?.length) s.setInput(c, k.brick, drives.includes(k) ? (k.invert ? -1 : 1) : 0, k.mode, k.speed);
  run(s, 3);
  const from = along(c);
  let work = 0;
  run(s, 1, () => {
    for (const k of drives) {
      const m = ps[k.brick].def.role.motor!;
      const share = c.motorTorque.get(k.brick) ?? 0;
      // the speed of the motor under this load, on its straight line between running free and standing still
      work += (share * m.stall * 1e5 * Math.max(0, k.speed - share) * m.rpm * 2 * Math.PI) / 60 / 240;
    }
  });
  const way = along(c) - from;
  return { way, share: (mass(c) * G * Math.sin((angle * Math.PI) / 180) * way) / work };
}

describe('uphill', () => {
  it.each([
    ['supersamochód', true, 20],
    ['terenówka z napędem na cztery koła', true, 20],
    ['terenówka ze skrętną tylną osią', true, 20],
    ['ciężarówka', true, 20],
    ['ciężarówka z napędem na tylne koła', true, 10],
    ['ciężarówka z trzema osiami', true, 20],
    ['wózek widłowy', true, 20],
    ['koparka', true, 15],
    ['czołg', true, 15],
    ['czerwony samochód z silnikiem', false, 15],
  ] as const)(
    '[VEH-09] %s: the work of the motors lifts the machine',
    async (text, technic, angle) => {
      const { way, share } = await climb(text, technic, angle);
      expect(way, 'cm in a second').toBeGreaterThan(8);
      // nothing is lost on the way, and nothing comes from nowhere
      expect(share).toBeGreaterThan(0.75);
      expect(share).toBeLessThan(1.05);
    },
    60000,
  );
});

describe('what the drive engineer says', () => {
  /** how far the machine gets in two seconds on this slope, cm */
  const gets = async (r: Awaited<ReturnType<typeof develop>>, angle: number) => {
    const ps = await put(L, r.result.items);
    const s = new Simulation();
    floor(s);
    const c = s.addConstruct(ps, findConnections(ps), [0, standing(ps) + 0.1, 0], { breakable: true });
    run(s, 0.6);
    for (const x of r.result.controls.map(x => bindControl(x, i => i)))
      if (!x.gears?.length) s.setInput(c, x.brick, x.pos?.includes('drive') ? (x.invert ? -1 : 1) : 0, x.mode, x.speed);
    // it stands on the slope step by step and not at one blow
    for (let i = 1; i <= 8; i++) {
      lean(s, (angle * i) / 8);
      run(s, 0.05);
    }
    const from = along(c);
    run(s, 2);
    return along(c) - from;
  };
  it.each(['supersamochód', 'ciężarówka', 'ciężarówka z napędem na tylne koła', 'ciągnik rolniczy', 'autobus'])(
    '[ENG-15] %s: climbs the slope that the report names, and none that is much steeper',
    async wish => {
      const r = await develop(L, planOffline(wish, 1, true, { mode: 'engineering' }));
      const why = r.study.decisions.map(d => d.why.join('\n')).join('\n');
      const said = +/hold on slopes of up to ([\d.]+)°/.exec(why)![1];
      expect(await gets(r, said - 5), `${said - 5}° of ${said}°`).toBeGreaterThan(3);
      expect(await gets(r, said + 6), `${said + 6}° with ${said}° as the limit`).toBeLessThan(3);
      // the ramp of the lab, five times as long as the machine, comes to the same: it gets up in time and does not leave it sideways
      const ps = await put(L, r.result.items);
      const subject = { ps, cs: findConnections(ps), controls: r.result.controls.map(x => bindControl(x, i => i)), design: r.plan.design! };
      expect((await onRamp(subject, {}, said - 5))!.text).toBe(`It climbs a slope of ${said - 5}°.`);
      expect((await onRamp(subject, {}, said + 6))!.verdict).not.toBe('passed');
    },
    60000,
  );
  it.each([
    'ciężarówka z napędem na tylne koła',
    'ciężarówka z trzema osiami i napędem na tył',
    'ciągnik rolniczy',
    'supersamochód z pięciobiegową skrzynią',
    'terenówka z napędem na przód',
    'koparka',
    'dźwig samojezdny',
    'motocykl',
  ])(
    '[ENG-15] %s: every figure in the report is possible',
    async wish => {
      const r = await develop(L, planOffline(wish, 1, true, { mode: 'engineering' }));
      const text = JSON.stringify(r.study);
      expect(text).not.toMatch(/∞|NaN|Infinity|undefined/);
      expect(text).not.toMatch(/(^|[^\d.,])0 (cm\/s|N |N·cm)/);
      // a wheelbase of nothing, or a motor that needs no turn for one of the wheels
      expect(text).not.toMatch(/(wheelbase|axles) (of|is) 0 cm|takes 0 turns/);
    },
    60000,
  );
});
