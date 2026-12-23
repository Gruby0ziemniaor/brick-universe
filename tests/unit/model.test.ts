import { beforeAll, describe, expect, it } from 'vitest';
import { lib } from '../lib.ts';
import type { PartsLibrary } from '../../src/core/parts/library.ts';
import { Model } from '../../src/core/model/model.ts';
import { exportLdr, importLdr } from '../../src/core/model/ldraw-io.ts';
import { at, RY } from '../../src/core/math.ts';
let L: PartsLibrary;
beforeAll(async () => {
  L = await lib();
});
const brick = (x: number, color = 4) => ({ part: '3001', color, m: at(x, 0, 0) });

describe('model document', () => {
  it('undoes and redoes every kind of edit back to the same state', () => {
    const m = new Model();
    const states: string[] = [JSON.stringify(m.toJSON().bricks)];
    const snap = () => states.push(JSON.stringify([...m.bricks.values()].sort((a, b) => a.id - b.id)));
    const [a, b] = m.add([brick(0), brick(80)]);
    snap();
    m.update(
      new Map([
        [a, { color: 1 }],
        [b, { m: at(80, -24, 0, RY(1)) }],
      ]),
    );
    snap();
    m.group([a, b], 'pair');
    snap();
    m.ungroup([a]);
    snap();
    m.remove([b]);
    snap();
    const S = () => JSON.stringify([...m.bricks.values()].sort((x, y) => x.id - y.id));
    for (let i = states.length - 2; i >= 0; i--) {
      m.undo();
      expect(S()).toBe(states[i]);
    }
    for (let i = 1; i < states.length; i++) {
      m.redo();
      expect(S()).toBe(states[i]);
    }
    expect(m.undoStack.length).toBe(5);
  });
  it('drops controls with their motor and restores them on undo', () => {
    const m = new Model();
    const [a] = m.add([{ part: '99499', color: 7, m: at(0, 0, 0) }]);
    m.setControls([{ brick: a, name: 'M', mode: 'speed', speed: 1 }]);
    m.remove([a]);
    expect(m.controls.length).toBe(0);
    m.undo();
    expect(m.controls.length).toBe(1);
  });
  it('ignores damaged entries when loading', () => {
    const m = Model.from({
      bricks: [
        { id: 1, ...brick(0) },
        { id: 2, part: '3001', color: 1, m: [1, 2] },
        null as any,
        { id: 3, part: 5 as any, color: 1, m: at(0, 0, 0) },
        { id: 9, part: '3001', color: 1, m: [NaN, ...at(0, 0, 0).slice(1)] },
      ],
    });
    expect(m.bricks.size).toBe(1);
    expect(m.nextId).toBeGreaterThan(1);
  });
  it('survives an LDraw round trip', () => {
    const m = new Model();
    m.add([brick(0), { part: '3002', color: 14, m: at(20, -24, 0, RY(1)) }]);
    const r = importLdr(exportLdr(m.bricks.values(), 'Test'), L);
    expect(r.unknown.size).toBe(0);
    expect(r.bricks.map(b => [b.part, b.color, b.m])).toEqual([...m.bricks.values()].map(b => [b.part, b.color, b.m]));
  });
  it('reports unknown parts instead of guessing', () => {
    const r = importLdr('0 x\n1 4 0 0 0 1 0 0 0 1 0 0 0 1 nosuchpart.dat\n1 4 0 0 0 1 0 0 0 1 0 0 0 1 3001.dat\n', L);
    expect(r.bricks.length).toBe(1);
    expect([...r.unknown.keys()]).toEqual(['nosuchpart.dat']);
  });
});
