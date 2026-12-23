import { describe, expect, it } from 'vitest';
import {
  channelsOf,
  combine,
  fromKeys,
  fromPad,
  keymap,
  mix,
  motorValue,
  rebind,
  suggestControls,
} from '../../src/core/control/control.ts';
describe('control channels', () => {
  it('mixes channels for tracked vehicles', () => {
    expect(mix('drive+turn', { drive: 0.5, turn: 0.25 })).toBe(0.75);
    expect(mix('drive-turn', { drive: 0.5, turn: 0.25 })).toBe(0.25);
    expect(mix('drive+turn', { drive: 1, turn: 1 })).toBe(1);
    expect(mix('0.5*drive-0.75*turn', { drive: 1, turn: 1 })).toBe(-0.25);
    expect(mix('0.5*drive+0.75*turn', { drive: 1, turn: 1 })).toBe(1);
    expect(channelsOf('0.5*drive-0.75*turn')).toEqual(['drive', 'turn']);
    expect(mix('', { drive: 1 })).toBe(0);
    expect(mix(undefined, {})).toBe(0);
  });
  it('inverts a motor', () =>
    expect(motorValue({ brick: 1, name: 'm', pos: 'drive', mode: 'speed', speed: 1, invert: true }, { drive: 1 })).toBe(-1));
  it('reads keys, with arrows as a second set', () => {
    const m = keymap({});
    expect(fromKeys(new Set(['KeyW', 'ArrowLeft']), m)).toMatchObject({ drive: 1, turn: -1 });
    expect(fromKeys(new Set(['KeyW', 'KeyS']), m).drive).toBe(0);
  });
  it('moves a key that is bound twice', () => {
    const c = rebind({}, 'boom+', 'KeyW');
    const m = keymap(c);
    expect(m['boom+']).toBe('KeyW');
    expect(m['drive+']).toBe('');
    expect(fromKeys(new Set(['KeyW']), m)).toMatchObject({ boom: 1, drive: 0 });
  });
  it('arrow keys bound to something else stop driving', () => {
    const m = keymap(rebind({}, 'boom+', 'ArrowUp'));
    expect(fromKeys(new Set(['ArrowUp']), m)).toMatchObject({ boom: 1, drive: 0 });
  });
  it('reads a gamepad with a dead zone and triggers', () => {
    const b = Array.from({ length: 17 }, () => ({ value: 0, pressed: false }));
    b[7] = { value: 0.6, pressed: true };
    const v = fromPad({ id: 'x', axes: [0.05, 0, 0, -1], buttons: b }, {});
    expect(v.turn).toBe(0);
    expect(v.drive).toBeCloseTo(0.6);
    expect(v.boom).toBeCloseTo(1);
  });
  it('reads pedals that report as axes', () => {
    const v = fromPad({ id: 'wheel', axes: [0.5, -1, 1], buttons: [] }, { 'drive+': 101, 'drive-': 102 });
    expect(v.drive).toBe(1);
    expect(v.turn).toBeGreaterThan(0.4);
  });
  it('the strongest device wins', () => expect(combine({ drive: 0.2 }, { drive: -0.9 }).drive).toBe(-0.9));
  it('suggests distinct channels', () => {
    const c = suggestControls(
      [
        { id: 1, servo: true, name: '' },
        { id: 2, servo: false, name: '' },
        { id: 3, servo: false, name: '' },
      ],
      [],
    );
    expect(c.map(x => x.pos)).toEqual(['turn', 'drive', 'slew']);
  });
});
