import { beforeAll, describe, expect, it } from 'vitest';
import { findConnections, type Placed } from '../../src/core/connect/connect.ts';
import { compatibility } from '../../src/core/library/compat.ts';
import { makeTemplate } from '../../src/core/library/constructions.ts';
import type { PartsLibrary } from '../../src/core/parts/library.ts';
import { initPhysics } from '../../src/core/sim/simulation.ts';
import { drive } from '../drive.ts';
import { lib } from '../lib.ts';

let L: PartsLibrary;
beforeAll(async () => {
  L = await lib();
  await initPhysics();
});
const get = async (id: string) => (await makeTemplate(id, L))!;
/** speed of every hinge with the motor on, in units of the motor's own */
const speeds = async (id: string, channel: string) => {
  const p = await get(id);
  const { c, go, set } = drive(L, { items: p.bricks, controls: p.controls }, true);
  go(0.3);
  set({ [channel]: 1 });
  go(0.4);
  const a = [...c.hingeAngle];
  go(0.4);
  const w = a.map((v, i) => (c.hingeAngle[i] - v) / 0.4);
  set({ [channel]: 0 });
  go(0.4);
  const b = [...c.hingeAngle];
  go(0.5);
  const m = w[c.mech.hinges.findIndex(h => h.motor)];
  expect(c.broken.length).toBe(0);
  return { all: w.map(x => Math.abs(x / m)), motor: m, drift: Math.max(...b.map((v, i) => Math.abs(v - c.hingeAngle[i]))) };
};

describe('assemblies of the library in motion', () => {
  it('the worm gear turns its output 24 times slower and stays put with the motor off', async () => {
    const s = await speeds('tech-worm', 'boom');
    expect(Math.abs(s.motor)).toBeGreaterThan(5);
    expect(Math.min(...s.all)).toBeCloseTo(1 / 24, 3);
    expect(s.drift).toBeLessThan(0.01);
  });
  it('the reduction makes a third of the speed', async () =>
    expect(Math.min(...(await speeds('tech-reduction', 'drive')).all)).toBeCloseTo(1 / 3, 3));
  it('the cage of the differential turns at 20 to 28 of the motor, and both shafts with it', async () => {
    const s = await speeds('tech-diff', 'drive');
    expect(s.all.filter(x => Math.abs(x - 20 / 28) < 0.003).length).toBe(3);
  });
  it('the turntable turns, slower than its motor', async () => {
    const s = await speeds('tech-turntable', 'slew');
    expect(Math.min(...s.all)).toBeGreaterThan(0.2);
    expect(Math.min(...s.all)).toBeLessThan(0.5);
  });
  it('the cylinder lifts its lever only when there is a pump', async () => {
    const angle = async (pump: boolean) => {
      const p = await get('tech-air');
      const keep = p.bricks.map((b, i) => ({ b, i })).filter(x => pump || !L.must(x.b.part).role.pump);
      const at = new Map(keep.map((x, i) => [x.i, i]));
      const { c, go, set } = drive(L, {
        items: keep.map(x => x.b),
        controls: p.controls.flatMap(q => (at.has(q.index) ? [{ ...q, index: at.get(q.index)! }] : [])),
      });
      go(0.3);
      const a = [...c.hingeAngle];
      set({ boom: 1 });
      go(2);
      return (Math.max(...a.map((v, i) => Math.abs(c.hingeAngle[i] - v))) * 180) / Math.PI;
    };
    await L.ensure((await get('tech-air')).bricks.map(b => b.part));
    expect(await angle(true)).toBeGreaterThan(45);
    expect(await angle(false)).toBeLessThan(5);
  });
});

describe('does an assembly fit this model', () => {
  const put = (l: { part: string; m: number[] }[]): Placed[] => l.map((b, i) => ({ id: i, def: L.must(b.part), m: b.m as Placed['m'] }));
  const say = async (id: string, into: Partial<Parameters<typeof compatibility>[1]>) => {
    const p = await get(id);
    await L.ensure(p.bricks.map(b => b.part));
    return new Map(compatibility(p, { placed: [], controls: [], technic: false, ...into }, L).map(c => [c.id, c]));
  };
  it('a chassis with bricks is no part of a Technic model, a Technic one is', async () => {
    expect((await say('road', { technic: true })).get('technic')!.verdict).toBe('bad');
    expect((await say('tech-4x4', { technic: true })).get('technic')!.verdict).toBe('ok');
    expect((await say('road', {})).has('technic')).toBe(false);
  });
  it('controls that are already taken are named', async () => {
    const own = (await get('tech-worm')).controls.map(c => ({ ...c, brick: 1 }));
    expect((await say('tech-worm', { controls: own })).get('controls')).toMatchObject({ verdict: 'note' });
    expect((await say('tech-worm', {})).get('controls')).toMatchObject({ verdict: 'ok' });
  });
  it('looks for free points that join: pins for holes, and none for a smooth ball', async () => {
    await L.ensure(['32524', '2780']);
    const at = [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1];
    const pin = put([{ part: '2780', m: at }]);
    expect(findConnections(pin)).toEqual([]);
    expect((await say('tech-worm', { placed: pin })).get('joints')!.verdict).toBe('ok');
    expect((await say('tech-worm', { placed: put([{ part: '32524', m: at }]) })).get('joints')!.verdict).not.toBe('bad');
  });
  it('says what is missing: a battery for motors', async () => expect((await say('tech-worm', {})).get('power')!.verdict).toBe('note'));
  it('a part that is not in the database is a fault', async () => {
    const p = await get('tech-worm');
    const bad = { ...p, bricks: [...p.bricks, { part: '99999999', color: 0, m: p.bricks[0].m }] };
    const c = compatibility(bad, { placed: [], controls: [], technic: true }, L).find(x => x.id === 'parts')!;
    expect([c.verdict, c.text]).toEqual(['bad', '1 part of it is not in the parts database and will be left out.']);
  });
});
