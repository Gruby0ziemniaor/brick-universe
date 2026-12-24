/** The switch and the badge of the mode in which nothing but LEGO Technic can get into a model. */
import { Cog } from 'lucide-react';
import { app, patchSettings, setTechnic } from '../studio.ts';
import { useStore } from '../store.ts';

export const MODE = 'LEGO TECHNIC ONLY';
function Switch({ on, hint, set }: { on: boolean; hint: string; set: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={MODE}
      className={'tech' + (on ? ' on' : '')}
      data-testid="technic-only"
      onClick={() => set(!on)}
    >
      <Cog size={17} />
      <span className="grow">
        <b>{MODE}</b>
        <span>{hint}</span>
      </span>
      <i />
    </button>
  );
}
/** for the open model */
export function TechnicMode() {
  const on = useStore(app, s => s.technic);
  return (
    <Switch
      on={on}
      hint={on ? 'No bricks or plates: in the library, by hand and by AI' : 'Leave out bricks, plates and everything else'}
      set={v => void setTechnic(v)}
    />
  );
}
/** for the next design made from the start screen */
export function TechnicNext() {
  const on = useStore(app, s => s.settings.technic);
  return <Switch on={on} hint="Designs made of beams, frames, pins, axles and gears alone" set={v => patchSettings({ technic: v })} />;
}
export const TECHNIC_IDEAS = [
  'Tracked excavator with a working arm',
  'Red supercar with rear-wheel drive',
  'Off-road car with soft suspension',
  'Yellow tracked crane',
  'Bulldozer',
  'Dump truck',
  'Green tractor',
  'Motorcycle',
  'Robot',
  'Mechanical arm with a gripper',
  'Gearbox with three speeds',
  'Piston engine',
  'Pump jack',
  'Battle tank',
];
