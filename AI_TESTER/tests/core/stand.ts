import { findConnections } from '../../../src/core/connect/connect.ts';
import { qrot, Simulation } from '../../../src/core/sim/simulation.ts';
import { floor, library, put, run, saved, standing, type Control } from './help.ts';

/** a finished model on the floor, with its controls */
export const stand = async (n: string) => {
  const m = saved(n);
  const ps = await put(await library(), m.items);
  const s = new Simulation();
  floor(s);
  const c = s.addConstruct(ps, findConnections(ps), [0, standing(ps) + 0.1, 0], { breakable: true });
  run(s, 1);
  const set = (o: Record<string, number>) => {
    for (const q of m.controls) s.setInput(c, q.index, value(q, o) * (q.invert ? -1 : 1), q.mode, q.speed);
  };
  const yaw = () => {
    const f = qrot(s.main(c).rb.rotation(), [0, 0, 1]);
    return Math.atan2(f[0], f[2]);
  };
  const up = () => qrot(s.main(c).rb.rotation(), [0, 1, 0])[1];
  return { m, ps, s, c, set, yaw, up };
};
const value = (q: Control, o: Record<string, number>) => {
  let v = 0;
  for (const [, sign, share, ch] of (q.pos ?? '').matchAll(/([+-]?)(?:([\d.]+)\*)?([a-z]\w*)/gi))
    v += (sign === '-' ? -1 : 1) * Number(share ?? 1) * (o[ch] ?? 0);
  return Math.max(-1, Math.min(1, v));
};
export const turned = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
