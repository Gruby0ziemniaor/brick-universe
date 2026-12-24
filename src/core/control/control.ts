/**
 * Control channels sit between input devices and motors. A motor listens to an expression of channels
 * ("drive+turn"); keys, gamepads, steering wheels and on-screen levers all write to the same channels,
 * so a new device, including real hardware later, only has to produce channel values.
 */
import type { ControlBinding } from '../model/model.ts';
import type { PartRole } from '../parts/roles.ts';
export interface Channel {
  id: string;
  name: string;
  plus: string;
  minus: string;
  keys: [string, string];
}
export const CHANNELS: Channel[] = [
  { id: 'drive', name: 'Drive', plus: 'Forward', minus: 'Backward', keys: ['KeyW', 'KeyS'] },
  { id: 'turn', name: 'Steer', plus: 'Right', minus: 'Left', keys: ['KeyD', 'KeyA'] },
  { id: 'slew', name: 'Slew', plus: 'Turn right', minus: 'Turn left', keys: ['KeyE', 'KeyQ'] },
  { id: 'boom', name: 'Boom', plus: 'Up', minus: 'Down', keys: ['KeyR', 'KeyF'] },
  { id: 'stick', name: 'Stick', plus: 'Up', minus: 'Down', keys: ['KeyT', 'KeyG'] },
  { id: 'spin', name: 'Spin', plus: 'Forward', minus: 'Backward', keys: ['KeyX', 'KeyZ'] },
  { id: 'aux1', name: 'Extra 1', plus: '+', minus: '−', keys: ['KeyU', 'KeyJ'] },
  { id: 'aux2', name: 'Extra 2', plus: '+', minus: '−', keys: ['KeyI', 'KeyK'] },
  { id: 'aux3', name: 'Extra 3', plus: '+', minus: '−', keys: ['KeyO', 'KeyL'] },
];
export const channel = (id: string) => CHANNELS.find(c => c.id === id);
/** what a motor can listen to */
export const SOURCES: [string, string][] = [
  ['', 'Nothing'],
  ['drive', 'Drive'],
  ['turn', 'Steer'],
  ['drive+turn', 'Left track (drive + steer)'],
  ['drive-turn', 'Right track (drive − steer)'],
  // heavy machines need the whole motor to push their wheels sideways, but should not drive that fast
  ['0.5*drive+0.75*turn', 'Left track of a heavy machine'],
  ['0.5*drive-0.75*turn', 'Right track of a heavy machine'],
  ...CHANNELS.slice(2).map(c => [c.id, c.name] as [string, string]),
];
export const channelsOf = (expr: string | undefined): string[] =>
  expr
    ? [
        ...new Set(
          expr
            .split(/[+-]/)
            .map(s => s.replace(/^.*\*/, '').trim())
            .filter(s => channel(s)),
        ),
      ]
    : [];
/** value of an expression such as "drive-turn" or "0.5*drive+turn", limited to −1…1 */
export function mix(expr: string | undefined, v: Record<string, number>): number {
  if (!expr) return 0;
  let s = 0;
  for (const m of expr.matchAll(/([+-]?)\s*(?:([\d.]+)\s*\*\s*)?([a-z]\w*)/g))
    s += (m[1] === '-' ? -1 : 1) * (m[2] ? Number(m[2]) || 0 : 1) * (v[m[3]] ?? 0);
  return Math.max(-1, Math.min(1, s)) + 0;
}
export const motorValue = (c: ControlBinding, v: Record<string, number>) => mix(c.pos, v) * (c.invert ? -1 : 1) + 0;

// ---- keys -------------------------------------------------------------------
export type Keymap = Record<string, string>; // "drive+" -> key code
export const DEFAULT_KEYS: Keymap = Object.fromEntries(
  CHANNELS.flatMap(c => [
    [c.id + '+', c.keys[0]],
    [c.id + '-', c.keys[1]],
  ]),
);
export const keymap = (custom: Keymap): Keymap => ({ ...DEFAULT_KEYS, ...custom });
/** binding a key that is already used moves it: two directions never share one key */
export function rebind(custom: Keymap, slot: string, code: string): Keymap {
  const all = keymap(custom);
  const out = { ...custom };
  for (const k of Object.keys(all)) if (k !== slot && all[k] === code) out[k] = '';
  out[slot] = code;
  return out;
}
export const keyName = (code: string) =>
  !code
    ? 'none'
    : ((
        {
          ArrowUp: '↑',
          ArrowDown: '↓',
          ArrowLeft: '←',
          ArrowRight: '→',
          Space: 'Space',
          ShiftLeft: 'Left Shift',
          ControlLeft: 'Left Ctrl',
        } as Record<string, string>
      )[code] ?? code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num '));
/** channel values from the pressed keys; the arrow keys always double as drive and steer */
export function fromKeys(down: ReadonlySet<string>, map: Keymap): Record<string, number> {
  const v: Record<string, number> = {};
  const used = new Set(Object.values(map));
  for (const c of CHANNELS)
    v[c.id] = (map[c.id + '+'] && down.has(map[c.id + '+']) ? 1 : 0) - (map[c.id + '-'] && down.has(map[c.id + '-']) ? 1 : 0);
  const arrow = (k: string) => (!used.has(k) && down.has(k) ? 1 : 0);
  v.drive = clamp(v.drive + arrow('ArrowUp') - arrow('ArrowDown'));
  v.turn = clamp(v.turn + arrow('ArrowRight') - arrow('ArrowLeft'));
  return v;
}
const clamp = (v: number) => Math.max(-1, Math.min(1, v));

// ---- gamepads and wheels ------------------------------------------------------
export interface PadLike {
  id: string;
  axes: readonly number[];
  buttons: readonly { value: number; pressed: boolean }[];
  mapping?: string;
}
export type PadMap = Record<string, number>; // "turn" -> axis; "drive+" / "drive-" -> button index, or 100 + axis for a pedal reported as an axis; "turn!" = 1 inverts
export const DEFAULT_PAD: PadMap = {
  turn: 0,
  'drive+': 7,
  'drive-': 6,
  slew: 2,
  boom: 3,
  'boom!': 1,
  'stick+': 12,
  'stick-': 13,
  'spin+': 5,
  'spin-': 4,
  'aux1+': 3,
  'aux1-': 0,
  'aux2+': 1,
  'aux2-': 2,
};
const dead = (v: number, d = 0.12) => (Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d));
export function fromPad(p: PadLike, custom: PadMap): Record<string, number> {
  const m = { ...DEFAULT_PAD, ...custom };
  const v: Record<string, number> = {};
  const read = (i: number | undefined) =>
    i === undefined || i < 0 ? 0 : i >= 100 ? Math.max(0, (1 - (p.axes[i - 100] ?? 1)) / 2) : (p.buttons[i]?.value ?? 0);
  for (const c of CHANNELS) {
    const a = m[c.id];
    let x = a !== undefined && a >= 0 ? dead(p.axes[a] ?? 0) : 0;
    if (m[c.id + '!']) x = -x;
    const b = read(m[c.id + '+']) - read(m[c.id + '-']);
    v[c.id] = clamp(x + b);
  }
  return v;
}
export function combine(...l: Record<string, number>[]): Record<string, number> {
  const o: Record<string, number> = {};
  for (const v of l) for (const k in v) if (Math.abs(v[k]) > Math.abs(o[k] ?? 0)) o[k] = v[k];
  for (const c of CHANNELS) o[c.id] ??= 0;
  return o;
}
/** sensible first bindings for motors nobody has set up yet */
/** what a part is that a player can operate: a motor, the driving ring of a gearbox or a pneumatic cylinder */
export type Operated = 'motor' | 'lever' | 'cylinder';
export const operated = (role: PartRole | undefined): Operated | undefined =>
  role?.motor ? 'motor' : role?.ring ? 'lever' : role?.ram?.air ? 'cylinder' : undefined;
export const OPERATED: Record<Operated, string> = { motor: 'Motor', lever: 'Gear lever', cylinder: 'Cylinder' };

/** rings that move with the lever of another one, so they need no control of their own */
export const followers = (l: ControlBinding[]) =>
  new Set(l.flatMap(c => (c.gears ?? []).flatMap(s => s.map(([r]) => r)).filter(r => r !== c.brick)));
export function suggestControls(
  motors: { id: number; servo: boolean; name: string; kind?: Operated }[],
  have: ControlBinding[],
): ControlBinding[] {
  const free = ['drive', 'slew', 'boom', 'stick', 'spin', 'aux1', 'aux2', 'aux3'];
  const taken = new Set(have.flatMap(c => channelsOf(c.pos)));
  const out = [...have];
  for (const m of motors) {
    if (have.some(c => c.brick === m.id)) continue;
    // levers and cylinders leave the driving keys to the motors
    const l = (m.kind ?? 'motor') === 'motor' ? free : ['aux1', 'aux2', 'aux3', 'boom', 'stick', 'spin'];
    const ch = m.servo && !taken.has('turn') ? 'turn' : (l.find(f => !taken.has(f)) ?? 'drive');
    taken.add(ch);
    out.push({
      brick: m.id,
      name: m.servo ? 'Steering' : `${OPERATED[m.kind ?? 'motor']} ${out.length + 1}`,
      pos: ch,
      mode: m.servo ? 'servo' : 'speed',
      speed: 1,
    });
  }
  return out;
}
