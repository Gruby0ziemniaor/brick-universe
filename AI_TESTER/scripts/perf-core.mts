/**
 * Speed of the physics alone, without drawing: how many seconds are simulated per real second. Prints JSON.
 * As in the program (src/app/play/session.ts), strength checks do not run inside a step but beside it; their time is counted apart.
 */
import { floor, library, put, run, saved, standing } from '../tests/core/help.ts';
import { findFracture } from '../../src/core/analysis/fracture.ts';
import { Simulation } from '../../src/core/sim/simulation.ts';
import { findConnections } from '../../src/core/connect/connect.ts';

const L = await library();
const out: Record<
  string,
  {
    parts: number;
    bodies: number;
    realTime: number;
    meanStepMs: number;
    p99StepMs: number;
    worstStepMs: number;
    prepareMs: number;
    checks: number;
    checkMs: number;
  }
> = {};
for (const n of ['red_supercar', 'tank', 'excavator', 'crane', 'robot', 'house', 'offroad']) {
  const m = saved(n);
  const ps = await put(L, m.items);
  const t0 = performance.now();
  const s = new Simulation();
  floor(s);
  const c = s.addConstruct(ps, findConnections(ps), [0, standing(ps) + 0.1, 0], { breakable: true });
  const prepareMs = Math.round(performance.now() - t0);
  run(s, 0.5); // settle; also warms up the compiler
  for (const k of m.controls) if (k.mode === 'speed') s.setInput(c, k.index, 0.6, k.mode, k.speed);
  const steps: number[] = [];
  const seconds = 4;
  let checks = 0,
    checkMs = 0;
  const cache = new Map();
  s.offload = async (c, loads, gentle, o) => {
    await null; // after the step, as in the other thread
    const t = performance.now();
    const f = findFracture(c.parts, c.conns, loads, { strength: c.strength, gentle, cache, ...o });
    checks++;
    checkMs += performance.now() - t;
    return f;
  };
  for (let i = 0; i < seconds / s.dt; i++) {
    const t = performance.now();
    s.step();
    steps.push(performance.now() - t);
    if (i % 4 === 3) await new Promise(r => setImmediate(r)); // a picture is drawn: answers may arrive
  }
  const all = steps.reduce((a, b) => a + b, 0);
  steps.sort((x, y) => x - y);
  const r = (v: number) => Math.round(v * 1000) / 1000;
  out[n] = {
    parts: ps.length,
    bodies: c.bodies.length,
    realTime: r((seconds * 1000) / all),
    meanStepMs: r(all / steps.length),
    p99StepMs: r(steps[Math.floor(steps.length * 0.99)]),
    worstStepMs: r(steps.at(-1)!),
    prepareMs,
    checks: r(checks / seconds),
    checkMs: Math.round(checkMs / seconds),
  };
  s.free();
}
console.log(JSON.stringify(out));
