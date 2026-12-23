import { describe, expect, it } from 'vitest';
import { checkPlan, modifyPlan, planOffline } from '../../src/core/ai/plan.ts';
describe('offline planner', () => {
  it.each([
    ['Build me a red supercar', 'car', 'super', 4],
    ['something like a Bugatti', 'car', 'hyper', 1],
    ['a yellow excavator with a big bucket', 'excavator', 'standard', 14],
    ['Zbuduj niebieską koparkę', 'excavator', 'standard', 1],
    ['mobile crane', 'crane', 'standard', 14],
    ['a friendly robot', 'robot', 'standard', 71],
    ['Iron Man inspired armour', 'armour', 'standard', 320],
    ['mech suit I can drive', 'mech', 'standard', 72],
    ['three storey house with a chimney', 'house', 'gable', 19],
    ['czarny czołg', 'tank', 'standard', 0],
    ['two speed gearbox', 'gearbox', 'standard', 71],
    ['dump truck in green', 'truck', 'dump', 2],
    ['biały samochód terenowy', 'car', 'suv', 15],
    ['medieval castle', 'castle', 'standard', 71],
    ['suspension bridge', 'bridge', 'standard', 71],
    ['propeller plane', 'plane', 'standard', 15],
    ['pirate ship', 'ship', 'sail', 4],
    ['old windmill', 'windmill', 'standard', 15],
    ['wieżowiec', 'skyscraper', 'standard', 71],
  ])('%s', (text, kind, style, color) => {
    const p = planOffline(text);
    expect([p.kind, p.style, p.colors.main]).toEqual([kind, style, color]);
  });
  it('reads floors, size and features', () => {
    const p = planOffline('huge 5 floor house with a garden');
    expect(p).toMatchObject({ floors: 5, size: 1.45 });
    expect(p.features).toContain('garden');
    expect(planOffline('three storey house').floors).toBe(3);
  });
  it('says so when it does not understand', () => {
    const p = planOffline('a philosophical concept');
    expect(p.kind).toBe('sculpture');
    expect(p.limits[0]).toMatch(/did not recognise/);
  });
  it('is honest about physics', () => {
    expect(planOffline('flying robot').limits.join()).toMatch(/cannot fly/);
  });
  it('applies changes to an existing plan', () => {
    const a = planOffline('red supercar');
    const b = modifyPlan(a, 'make it blue with a spoiler');
    expect(b.plan.kind).toBe('car');
    expect(b.plan.style).toBe('super');
    expect(b.plan.colors.main).toBe(1);
    expect(b.plan.features).toContain('spoiler');
    expect(modifyPlan(planOffline('house'), 'one more floor please').plan.floors).toBe(3);
    expect(modifyPlan(a, 'turn it into a tank').plan.kind).toBe('tank');
    expect(modifyPlan(b.plan, 'remove the spoiler').plan.features).not.toContain('spoiler');
  });
  it('rejects or repairs outside plans', () => {
    const ok = (c: number) => c < 500;
    expect(() => checkPlan({ kind: 'dragon' }, ok)).toThrow();
    expect(() => checkPlan({ kind: 'sculpture', shapes: [{ op: 'box', at: [0, 0], size: [1, 1, 1] }] }, ok)).toThrow(/no usable shapes/);
    const p = checkPlan(
      {
        kind: 'sculpture',
        size: 99,
        colors: { main: 99999 },
        shapes: [
          { op: 'box', at: [0, 0, 0], size: [4, 4, 4], color: 4 },
          { op: 'box', at: [0, NaN, 0], size: [4, 4, 4], color: 4 },
        ],
      },
      ok,
    );
    expect(p.size).toBe(1.8);
    expect(p.colors.main).toBe(1);
    expect(p.shapes!.length).toBe(1);
  });
});
