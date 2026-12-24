/**
 * Questions asked before building when a description leaves the main choice open. An answer is a few words that are
 * added to the description, so both planners read it the way they read everything else.
 */
import { fold } from '../text.ts';
import { planOffline, type BuildPlan } from './plan.ts';
import { WHEELED } from './technicplan.ts';
import { readWishes } from './wishes.ts';

export interface Question {
  id: string;
  text: string;
  /** the first one is chosen until the user picks another */ options: { label: string; add: string }[];
}
const ANY = { label: 'You choose', add: '' };
const COLOUR: Question = {
  id: 'colour',
  text: 'Which colour?',
  options: [
    ANY,
    { label: 'Red', add: 'red' },
    { label: 'Blue', add: 'blue' },
    { label: 'Green', add: 'green' },
    { label: 'Yellow', add: 'yellow' },
    { label: 'Black', add: 'black' },
    { label: 'White', add: 'white' },
  ],
};
const DRIVE: Question = {
  id: 'drive',
  text: 'Which wheels should be driven?',
  options: [
    { label: 'All four', add: '4x4' },
    { label: 'Rear', add: 'rear-wheel drive' },
    { label: 'Front', add: 'front-wheel drive' },
  ],
};
const SPRING: Question = {
  id: 'spring',
  text: 'How should the suspension be?',
  options: [
    { label: 'Hard, for a heavy body', add: '' },
    { label: 'Soft, for rough ground', add: 'soft suspension' },
  ],
};
const SIZE: Question = {
  id: 'size',
  text: 'How big?',
  options: [
    { label: 'Usual', add: '' },
    { label: 'Small', add: 'small' },
    { label: 'Large', add: 'large' },
  ],
};

const TECHNIC: Question = {
  id: 'subject',
  text: 'I did not recognise the subject. What should it be?',
  options: [
    { label: 'A supercar', add: 'supercar' },
    { label: 'An off-road car', add: 'off-road 4x4' },
    { label: 'A truck', add: 'truck' },
    { label: 'An excavator', add: 'excavator' },
    { label: 'A crane', add: 'crane' },
    { label: 'A bulldozer', add: 'bulldozer' },
    { label: 'A tractor', add: 'tractor' },
    { label: 'A motorcycle', add: 'motorcycle' },
    { label: 'A robot', add: 'robot' },
    { label: 'A robot arm', add: 'robot arm' },
    { label: 'A gearbox', add: 'gearbox' },
    { label: 'A piston engine', add: 'piston engine' },
    { label: 'A pump jack', add: 'pump jack' },
  ],
};

export function questionsFor(text: string, technic = false): Question[] {
  const p: BuildPlan = planOffline(text, 1, technic);
  const t = fold(text);
  const w = readWishes(t);
  const coloured = p.understood.some(u => u.startsWith('Colours'));
  const words = t.split(/[^\p{L}\p{N}]+/u).filter(x => x.length > 2).length;
  const out: Question[] = [];
  if (p.technic) {
    if (p.kind === 'sculpture') return [TECHNIC];
    if (p.refused) return [];
    const plain = p.kind === 'car' && !/super|sport|race|racing|wyscig|rajd|suv|teren|off-?road|pick-?up|4 ?x ?4|formul|jeep|lazik/.test(t);
    if (plain)
      out.push({
        id: 'style',
        text: 'What kind of car?',
        options: [
          { label: 'Supercar', add: 'supercar' },
          { label: 'Off-road car', add: 'off-road 4x4' },
          { label: 'Race car', add: 'race car' },
          { label: 'Pickup', add: 'pickup' },
        ],
      });
    if (WHEELED.includes(p.kind) && !w.drive && words < 5) out.push(DRIVE);
    if (!coloured && words < 5 && !['engine', 'gearbox', 'machine'].includes(p.kind)) out.push(COLOUR);
    return out;
  }
  if (p.kind === 'sculpture')
    return [
      {
        id: 'subject',
        text: 'I did not recognise the subject. What should it be?',
        options: [
          { label: 'A car', add: 'car' },
          { label: 'A truck', add: 'truck' },
          { label: 'An excavator', add: 'excavator' },
          { label: 'A crane', add: 'crane' },
          { label: 'A house', add: 'house' },
          { label: 'A castle', add: 'castle' },
          { label: 'A ship', add: 'ship' },
          { label: 'A plane', add: 'propeller plane' },
          { label: 'A robot', add: 'robot' },
          { label: 'A shape, as it is', add: '' },
        ],
      },
    ];
  if (p.kind === 'car') {
    const plain = p.title === 'Car';
    const mechanical = Object.keys(w).some(k => ['drive', 'suspension', 'differential'].includes(k));
    if (plain && !mechanical)
      out.push({
        id: 'style',
        text: 'What kind of car?',
        options: [
          { label: 'Family car', add: 'family car' },
          { label: 'Off-road car with suspension', add: 'off-road 4x4' },
          { label: 'Supercar', add: 'supercar' },
          { label: 'Race car', add: 'race car' },
          { label: 'Pickup', add: 'pickup' },
          { label: 'Classic car', add: 'classic car' },
        ],
      });
    // the running gear was mentioned, but not the part that decides how it drives
    if (p.features.includes('independent') && w.suspension && !w.drive && words < 6) out.push(DRIVE);
    if (p.features.includes('independent') && w.suspension && !w.spring && words < 5) out.push(SPRING);
  }
  if (p.kind === 'truck' && p.style === 'box' && words < 4)
    out.push({
      id: 'style',
      text: 'What kind of truck?',
      options: [
        { label: 'Box truck', add: 'box truck' },
        { label: 'Dump truck', add: 'dump truck' },
        { label: 'Flatbed truck', add: 'flatbed truck' },
        { label: 'Van', add: 'van' },
        { label: 'Bus', add: 'bus' },
      ],
    });
  if (p.kind === 'house' && p.style === 'gable' && !p.floors && words < 4) {
    out.push({
      id: 'style',
      text: 'What kind of house?',
      options: [
        { label: 'With a pitched roof', add: '' },
        { label: 'Modern, with a flat roof', add: 'modern' },
        { label: 'Garage', add: 'only a garage' },
      ],
    });
    out.push({
      id: 'floors',
      text: 'How many floors?',
      options: [
        { label: 'Two', add: '2 floors' },
        { label: 'One', add: '1 floor' },
        { label: 'Three', add: '3 floors' },
      ],
    });
  }
  if (p.kind === 'ship' && p.style === 'cargo' && words < 3)
    out.push({
      id: 'style',
      text: 'What kind of ship?',
      options: [
        { label: 'Cargo ship', add: 'cargo ship' },
        { label: 'Sailing ship', add: 'sailing ship' },
        { label: 'Warship', add: 'warship' },
      ],
    });
  if (p.kind === 'robot' && p.style === 'standard' && words < 3 && p.size === 1 && !/small|mal/.test(t))
    out.push({
      id: 'style',
      text: 'What kind of robot?',
      options: [
        { label: 'Walking figure on wheels', add: '' },
        { label: 'Robot arm', add: 'robot arm' },
      ],
    });
  if (['castle', 'skyscraper', 'plane', 'ship'].includes(p.kind) && words < 3 && p.size === 1 && !p.floors && !p.length && !coloured)
    out.push(SIZE);
  if (out.length && !coloured && words < 6) out.push(COLOUR);
  return out;
}
/** the description with the answers added; `picked` holds the index of the chosen option */
export const withAnswers = (text: string, qs: Question[], picked: Record<string, number>) =>
  [text.trim(), ...qs.map(q => q.options[picked[q.id] ?? 0]?.add).filter(Boolean)].join(', ');
