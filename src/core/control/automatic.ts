/**
 * Changes the speeds of a gearbox by itself, the way the program of a hub does it: it watches how fast the motor turns, goes up
 * when the motor runs freely and down when the load holds it back. Nothing in the bricks does this, and the program says so.
 */
import type { ControlBinding, Gears } from '../model/model.ts';
import type { Construct, Simulation } from '../sim/simulation.ts';

/** share of the free speed of the motor above which the next speed is taken, and below which the one before it */
export const UP = 0.8,
  DOWN = 0.45;
/** seconds that must pass between two changes, so that the motor can settle, and that a motor may stay below DOWN */
const REST = 0.7,
  PATIENCE = 0.25;

/** the motor whose turning tells when to change: the one that drives, or the only other one */
export const motorFor = (all: ControlBinding[]) => {
  const run = all.filter(k => !k.gears && k.mode !== 'servo');
  return (run.find(k => k.pos?.includes('drive')) ?? run[0])?.brick;
};
export class Automatic {
  private since = 0;
  private weak = 0;
  /** `motor` is the brick of the motor that drives the gearbox. Returns the number of the speed that is engaged now. */
  step(sim: Simulation, c: Construct, gears: Gears, motor: number, dt: number): number {
    const now = sim.speedOf(c, gears);
    this.since += dt;
    const m = sim.motors(c).find(x => x.brick === motor);
    if (!m) return now;
    const input = Math.abs(c.inputs.get(motor)?.value ?? 0);
    if (input < 0.05) {
      // standing still, so the next start is in the lowest speed
      this.weak = 0;
      if (now !== 0 && this.since > REST && Math.abs(m.rpm) < 20 && sim.setSpeed(c, gears, 0)) this.since = 0;
      return sim.speedOf(c, gears);
    }
    const use = Math.abs(m.rpm) / (m.free * input);
    this.weak = use < DOWN ? this.weak + dt : 0;
    if (this.since < REST) return now;
    const to = use > UP ? now + 1 : this.weak > PATIENCE ? now - 1 : now;
    if (to !== now && to >= 0 && to < gears.length && sim.setSpeed(c, gears, to)) {
      this.since = this.weak = 0;
      return to;
    }
    return now;
  }
}
