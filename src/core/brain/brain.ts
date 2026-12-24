/**
 * What an experienced builder of LEGO Technic knows, in short notes: principles, proven patterns and common mistakes. The AI builder
 * names the notes a design follows, the report of a check says which note a finding comes from, and the manager answers from them.
 * People add their own notes; those are kept beside these and found in the same way.
 */
import { fold, rankTexts } from '../text.ts';

export type Area =
  | 'chassis'
  | 'strength'
  | 'suspension'
  | 'steering'
  | 'gears'
  | 'gearbox'
  | 'differential'
  | 'drive'
  | 'axles'
  | 'motors'
  | 'engine'
  | 'air'
  | 'linkage'
  | 'tracks'
  | 'weight'
  | 'body';
export const AREAS: [Area, string][] = [
  ['chassis', 'Chassis'],
  ['strength', 'Strength and stiffness'],
  ['suspension', 'Suspension'],
  ['steering', 'Steering'],
  ['gears', 'Gears'],
  ['gearbox', 'Gearboxes'],
  ['differential', 'Differentials'],
  ['drive', 'Drive'],
  ['axles', 'Axles and shafts'],
  ['motors', 'Motors'],
  ['engine', 'Engines'],
  ['air', 'Pneumatics and actuators'],
  ['linkage', 'Linkages'],
  ['tracks', 'Tracks'],
  ['weight', 'Weight and balance'],
  ['body', 'Bodywork'],
];
export type NoteKind = 'principle' | 'pattern' | 'mistake';
export const NOTE_KINDS: Record<NoteKind, string> = { principle: 'Principle', pattern: 'Proven pattern', mistake: 'Common mistake' };
export interface Note {
  id: string;
  area: Area;
  kind: NoteKind;
  title: string;
  text: string;
  /** ready constructions that show it */ modules?: string[];
  /** kept by the person who uses the program, and theirs to change and delete */ own?: true;
  /** what it rests on, see `proofOf` */ proof?: Proof;
  /** found by the engineers of the AI, not written by a person */ team?: true;
  /** the combination of systems it is about */ design?: string;
  /** what to do otherwise next time: parts of a design that replace those of `design` */ cure?: Record<string, unknown>;
}
/** how sure a piece of knowledge is; an idea of the AI is never shown as a fact */
export type Proof = 'verified' | 'documented' | 'hypothesis';
export const PROOFS: Record<Proof, string> = {
  verified: 'Tried out in this program',
  documented: 'Known from building practice',
  hypothesis: 'Hypothesis, not tried out',
};
/** a construction that shows it is taken through the simulation by the tests of this program */
export const proofOf = (x: Note): Proof | null => x.proof ?? (x.own ? null : x.modules ? 'verified' : 'documented');
const n = (area: Area, kind: NoteKind, id: string, title: string, text: string, modules?: string[], proof?: Proof): Note => ({
  id,
  area,
  kind,
  title,
  text,
  ...(modules ? { modules } : {}),
  ...(proof ? { proof } : {}),
});
const P = 'principle',
  T = 'pattern',
  X = 'mistake';

export const NOTES: Note[] = [
  // chassis
  n(
    'chassis',
    T,
    'frame-core',
    'Start from closed frames',
    'A closed frame of 5 x 7, 7 x 11 or 11 x 15 holes cannot be pushed out of square. Put frames where the axles are and join them with long beams; everything else hangs on that core.',
    ['tech-4x4', 'tech-tracks'],
  ),
  n(
    'chassis',
    P,
    'rails-two',
    'Two rails, two levels',
    'A chassis twists like a sheet of card when its beams all lie at one height. Two rails side by side with cross members, or beams at two heights tied by uprights, make a box that resists twisting.',
    ['tech-4x4', 'tech-truck'],
  ),
  n(
    'chassis',
    P,
    'wheelbase',
    'What the wheelbase does',
    'A long wheelbase runs straight and steady but needs more room to turn: the turning radius is about the wheelbase divided by the sine of the steering angle. A short one turns tightly and climbs steps better.',
  ),
  n(
    'chassis',
    P,
    'clearance',
    'Ground clearance',
    'Three things raise the belly: larger wheels, axles that hang lower on their arms, and a flat floor without gears below it. Larger wheels also need a slower gear, because the longer lever costs pulling force.',
  ),
  n(
    'chassis',
    X,
    'belly-gear',
    'Gears under the floor',
    'A gear or a shaft that hangs below the frame is the first thing to touch the ground. Keep the drive shaft at the height of the axles or above, between the rails.',
  ),
  // strength
  n(
    'strength',
    P,
    'two-pins',
    'One pin turns, two pins hold',
    'Two beams joined by a single pin turn against each other like a hinge. Two pins, as far apart as there is room, make the joint stiff. Count two pins for every beam that has to carry something.',
  ),
  n(
    'strength',
    T,
    'triangle',
    'Triangles do not give way',
    'A rectangle of beams with one pin in each corner folds up. A diagonal turns it into triangles. In whole modules 3, 4 and 5 fit exactly, so a leg of 3 and one of 4 take a diagonal with holes 5 modules apart.',
  ),
  n(
    'strength',
    T,
    'pin-kinds',
    'The right pin in the right place',
    'Pins with friction ridges are for joints that stay put. Smooth pins are for joints that move, such as links and arms. Long pins hold three beams in one line and are stiffer than two short ones.',
  ),
  n(
    'strength',
    T,
    'lock-ends',
    'Hold a beam at both ends',
    'A beam held at one end bends at the pin with the full length as a lever. Held at both ends it carries many times more. Arms that cannot be held at the tip need two beams side by side with spacers between them.',
  ),
  n(
    'strength',
    T,
    'cross-lock',
    'Lock across the joint',
    'Pins pull out along their own axis but hardly ever break across it. Put a beam or a connector at right angles over a joint, so that the pull runs across a pin and not along it.',
  ),
  n(
    'strength',
    X,
    'long-chain',
    'A chain of single joints',
    'Every joint has a little play, and the play adds up. A long arm of many short pieces hangs down at its tip even when no pin slips. Use the longest beam that fits, and let joints of neighbouring beams lie at different places.',
  ),
  // suspension
  n(
    'suspension',
    T,
    'double-wishbone',
    'Double wishbones',
    'Two arms of equal length above each other keep the wheel upright while it moves. Each wheel goes over a bump by itself. The price is width: the arms, the joints and the shock absorber all need room beside the frame.',
    ['tech-axle-rear', 'tech-axle-steer', 'tech-4x4'],
  ),
  n(
    'suspension',
    P,
    'motion-ratio',
    'Where the shock absorber sits',
    'The nearer it stands to the wheel, the harder the suspension: halfway along the arm it holds only a quarter of what it holds right at the wheel. Moving its lower eye by one hole changes more than swapping the spring.',
  ),
  n(
    'suspension',
    P,
    'spring-choice',
    'Choosing the springs',
    'A good start is a spring that is pressed in by a quarter to a third of its travel when the model stands still. Less and it hops over bumps; more and it hits the end stop at the first one.',
    ['tech-axle-soft'],
  ),
  n(
    'suspension',
    T,
    'pendular',
    'Swinging solid axle',
    'One stiff axle on a hinge in the middle keeps both wheels on the ground with no springs at all. It is strong and simple, which is why trucks and tractors use it. With two such axles the body needs something that stops it from leaning over.',
    ['tech-axle-solid', 'tech-truck'],
  ),
  n(
    'suspension',
    X,
    'bump-steer',
    'Bump steer',
    'When a tie rod is not as long as the arms, or not parallel to them, the wheel turns a little every time it goes up. Put the tie rod between the two arms, with its balls in line with their pivots.',
  ),
  n(
    'suspension',
    X,
    'no-room',
    'No room for the wheel to rise',
    'A wheel needs free space above it for the whole travel of its spring, and more when it is steered at the same time. Check it pressed in and turned to the stop, not only standing still.',
  ),
  // steering
  n(
    'steering',
    P,
    'ackermann',
    'Steering angles',
    'In a bend the inner wheel runs on a smaller circle and has to turn further than the outer one. Levers that point from the pivots towards the middle of the rear axle do this by themselves.',
    ['tech-axle-steer'],
  ),
  n(
    'steering',
    T,
    'servo-gear',
    'Servo with a small gear',
    'A servo gives the angle but little force at the wheels. A 12-tooth gear on the servo and 20 teeth on the lever give it five thirds of its strength, at the cost of some angle.',
    ['tech-axle-steer'],
  ),
  n(
    'steering',
    P,
    'pivot-close',
    'Pivot close to the tyre',
    'The distance between the steering pivot and the middle of the tyre is a lever: every bump pulls on the steering through it. Wheels whose rim reaches over the joint keep it short.',
  ),
  n(
    'steering',
    T,
    'four-wheel-steer',
    'Steering with all wheels',
    'When the rear wheels turn the opposite way by the same angle, the turning circle halves. It makes the model nervous at speed, so slow machines use it and fast cars do not.',
  ),
  n(
    'steering',
    X,
    'steer-play',
    'Play in the steering',
    'Each gear pair and each loose joint between the servo and the wheel adds play. The model then wanders to both sides. Use few parts, short ones, and pull the link from the middle.',
  ),
  // gears
  n(
    'gears',
    P,
    'ratio',
    'Ratio, speed and force',
    'The ratio is the teeth of the driven gear divided by those of the driving one. 8 to 24 teeth gives a third of the speed and three times the turning force. Speed times force stays the same, less what friction takes.',
    ['tech-reduction'],
  ),
  n(
    'gears',
    P,
    'spacing',
    'Distance between gears',
    'Two gears mesh when their shafts are as many modules apart as their teeth together divided by 16: 8 with 24 is 2 modules, 8 with 40 is 3, 12 with 20 is 2, 20 with 28 is 3. A result of half a module needs a connector with an offset hole.',
    ['tech-reduction'],
  ),
  n(
    'gears',
    T,
    'worm',
    'Worm gear',
    'One turn of the worm moves the gear by one tooth, so 24 teeth give 24 to 1 in a single step. The gear cannot push the worm back, which holds a load without power. The worm pushes along its own shaft, so that shaft needs a stop at both ends.',
    ['tech-worm'],
  ),
  n(
    'gears',
    T,
    'bevel',
    'Round the corner',
    'Bevel gears take the rotation round a right angle. They push each other apart, so both shafts must be held within one module of the gear, best inside a closed frame.',
    ['tech-diff'],
  ),
  n(
    'gears',
    X,
    'gear-support',
    'Gear on a free end',
    'A gear at the free end of a shaft leans away under load and jumps teeth. Hold the shaft on both sides of every gear that carries force.',
  ),
  n(
    'gears',
    X,
    'gear-ring',
    'Three gears in a ring',
    'Neighbouring gears always turn opposite ways. Three gears that all touch each other therefore block, and so does any ring with an odd number of them.',
  ),
  n(
    'gears',
    P,
    'backlash',
    'Every pair adds play',
    'Teeth need a little room, and that room adds up through a long train. Use few steps with large ratios where the position matters, as in steering and turntables.',
  ),
  // gearboxes
  n(
    'gearbox',
    T,
    'ring-gearbox',
    'Gearbox with driving rings',
    'All gear pairs mesh all the time, and the gears on one shaft turn loosely. A driving ring slides along the shaft and takes hold of one of them. Changing gear moves the ring and never pulls teeth apart.',
    ['tech-gearbox'],
  ),
  n(
    'gearbox',
    X,
    'two-gears',
    'Two speeds at once',
    'When two rings on the same pair of shafts hold two different gears, the ratios contradict each other and everything blocks. One lever for both, or a rest position between them, makes this impossible.',
    ['tech-gearbox'],
  ),
  n(
    'gearbox',
    P,
    'gearbox-place',
    'Where the gearbox belongs',
    'Put it early in the train, where the shafts turn fast and carry little force. The strong reduction comes last, close to the wheels. Then the rings and clutch teeth do not slip.',
  ),
  n(
    'gearbox',
    P,
    'gear-steps',
    'Choosing the steps',
    'A step of 1.4 to 1.8 between two speeds is comfortable. With 12 to 20, 16 to 16 and 20 to 12 teeth you get 0.6, 1 and 1.67, all on shafts 2 modules apart.',
    ['tech-gearbox'],
  ),
  // differentials
  n(
    'differential',
    P,
    'why-diff',
    'Why a differential',
    'In a bend the outer wheel travels further than the inner one. On one stiff shaft one of them has to slip, which costs force and strains the axle. A differential shares the turning between both.',
    ['tech-diff', 'tech-axle-rear'],
  ),
  n(
    'differential',
    P,
    'diff-weakness',
    'Its weakness',
    'A differential gives both wheels the same force, so the wheel with less grip decides. With one wheel in the air nothing moves. Off-road models lock it, drive a second axle, or leave it out.',
  ),
  n(
    'differential',
    T,
    'diff-frame',
    'Differential in a frame',
    'The 28-tooth differential fits inside a 5 x 7 frame with its three bevel gears and the pinion. The frame takes up the force that pushes the pinion away, so the teeth do not jump.',
    ['tech-diff', 'tech-axle-rear'],
  ),
  n(
    'differential',
    T,
    'reduce-after',
    'Reduce after the differential',
    'Its small bevel gears are the weakest part of the drive. Let it turn fast with little force and put the last reduction at the wheels, when the model is heavy.',
  ),
  // drive
  n(
    'drive',
    T,
    'four-by-four',
    'Four-wheel drive',
    'One shaft along the middle turns a differential in each axle. All the weight then helps to pull. Both axles need the same ratio and the same size of wheel, otherwise they work against each other.',
    ['tech-4x4', 'tech-truck'],
  ),
  n(
    'drive',
    P,
    'centre-diff',
    'Centre differential',
    'In a bend the front wheels travel further than the rear ones. On sand a stiff shaft does not matter, the wheels slip a little. On a floor with good grip it twists the shaft, and a third differential between the axles helps.',
  ),
  n(
    'drive',
    P,
    'rear-drive',
    'Rear-wheel drive',
    'When a car speeds up or climbs, its weight moves to the back, onto the driven wheels. The front wheels only steer, so their axle stays light and simple. That suits supercars.',
    ['tech-rear'],
  ),
  n(
    'drive',
    P,
    'speed-formula',
    'How fast will it go',
    'Speed is the wheel’s circumference times its turns per second. A motor pulls hardest when it stands still and has its greatest power at half of its free speed. Choose the ratio so that it runs a little faster than that on the flat.',
  ),
  n(
    'drive',
    T,
    'universal-joint',
    'Shafts that bend',
    'A universal joint carries rotation through an angle, but unevenly: at 30 degrees the speed already swings by about a seventh. Two joints with equal angles and their forks in line cancel this out. Beyond 45 degrees a joint blocks.',
    ['tech-axle-rear'],
  ),
  n(
    'drive',
    X,
    'wheel-ratio',
    'Big wheels on an old ratio',
    'A wheel twice as large doubles the speed and halves the pull. When the wheels grow, the reduction has to grow with them, or the motor stalls on the first slope.',
  ),
  // axles
  n(
    'axles',
    P,
    'axle-support',
    'Two bearings for every axle',
    'An axle needs at least two holes that carry it, as far apart as possible. Held in a single beam it wobbles, and the wheel or gear on it leans.',
  ),
  n(
    'axles',
    T,
    'axle-stop',
    'Stops on the axle',
    'Without a bush, an axle wanders out of its hole. Put bushes, gears or axles with a stop on both sides, and leave a hair of play: pressed against the beam a bush works like a brake.',
  ),
  n(
    'axles',
    P,
    'axle-twist',
    'Axles twist',
    'An axle is a plastic spring. Under high force a long one twists visibly and then jerks. Send the rotation far at high speed with little force, and gear it down at the end.',
  ),
  n(
    'axles',
    T,
    'axle-length',
    'Choosing the length',
    'Count the modules that the axle passes, every beam, gear and bush, and take exactly that length. One module too long and it catches on its neighbour; too short and the last gear sits on half its hole.',
  ),
  n(
    'axles',
    X,
    'axle-join',
    'Joiner under load',
    'Two axles in a joiner have play and can pull apart. Place the joiner between two bearings that stand close together, never in the middle of a free span.',
  ),
  // motors
  n(
    'motors',
    T,
    'motor-mount',
    'Holding a motor',
    'The motor pushes back on its mount as hard as it turns the shaft. Two pins at the front are the least. A beam that also holds its far end stops it from working loose.',
    ['tech-reduction', 'tech-tracks'],
  ),
  n(
    'motors',
    P,
    'motor-choice',
    'Which motor for what',
    'Medium motors are small and fast and suit gearboxes, turntables and actuators. Large ones drive cars. XL motors are slow and strong, for tracks and heavy axles. A servo turns to an angle and holds it, so it steers.',
  ),
  n(
    'motors',
    P,
    'two-motors',
    'Two motors on one shaft',
    'Two equal motors on the same shaft give twice the force at the same speed. Motors of different types work against each other, unless a differential adds their speeds.',
  ),
  n(
    'motors',
    X,
    'motor-stall',
    'Motor against a stop',
    'A motor that is held still draws its highest current and heats up. Where a movement has an end, use an actuator or a clutch gear that slips, or stop the motor in time.',
  ),
  n(
    'motors',
    T,
    'motor-low',
    'Heavy parts low and central',
    'Motors and the battery are the heaviest parts of most models. Between the axles and below the height of the wheels they make it steady. As a counterweight behind a crane they work for free.',
    ['tech-digger'],
  ),
  // engines
  n(
    'engine',
    T,
    'crankshaft',
    'Crankshaft from webs',
    'Each web moves the pin half a stroke away from the middle line. Turn neighbouring webs by 180 degrees in a four-cylinder engine in line, and the pistons balance each other: two go up while two go down.',
    ['tech-engine'],
  ),
  n(
    'engine',
    P,
    'engine-drive',
    'What a piston engine does here',
    'In a model the pistons are moved by the crankshaft, not the other way round. Join the shaft to the wheels before the gearbox, so that it turns faster than the wheels and shows the movement well.',
    ['tech-engine'],
  ),
  n(
    'engine',
    P,
    'firing-angles',
    'Throws of other engines',
    'In a V6 with six throws the webs stand 120 degrees apart, in a V8 90 degrees. Two pistons on one throw do not move together there: they are apart by the angle of the V.',
  ),
  // pneumatics and actuators
  n(
    'air',
    P,
    'air-force',
    'Force of a cylinder',
    'The force is the pressure times the area of the piston. Drawing in is a little weaker than pushing out, because the rod takes some of the area. Two cylinders side by side give twice the force and use twice the air.',
    ['tech-air'],
  ),
  n(
    'air',
    T,
    'air-lever',
    'Cylinder on a lever',
    'A cylinder has a short, strong stroke. Attached near the hinge it moves the tip far with little force; attached further out it moves less and lifts more. It is strongest when it stands at a right angle to the lever.',
    ['tech-air'],
  ),
  n(
    'air',
    P,
    'air-soft',
    'Air gives way',
    'Air can be pressed together, so a held cylinder is springy and sinks a little under load. For a boom that must stay exactly in place, use a linear actuator with its screw.',
  ),
  n(
    'air',
    T,
    'actuator',
    'Linear actuator',
    'A screw inside turns rotation into a push. It holds its load without power, moves slowly and stops by a clutch at both ends. Let it swing freely on both pivots, and bring the drive in through a joint in the lower pivot.',
    ['tech-digger', 'tech-gripper'],
  ),
  n(
    'air',
    X,
    'actuator-side',
    'Pushing an actuator sideways',
    'The rod only takes force along its length. If the pivots are not in line or the arm twists, the rod bends and jams. Guide the arm with two beams and leave the actuator in the middle between them.',
  ),
  // linkages
  n(
    'linkage',
    T,
    'parallelogram',
    'Parallelogram',
    'Two equal arms one above the other keep what they carry at the same angle. Loaders keep the bucket level with it, and wishbones the wheel upright.',
    ['tech-axle-rear'],
  ),
  n(
    'linkage',
    P,
    'grashof',
    'Will the crank go all the way round',
    'In a linkage of four bars one of them can turn fully only when the shortest and the longest together are no longer than the other two together. Otherwise it only swings to and fro.',
    ['tech-pump'],
  ),
  n(
    'linkage',
    X,
    'dead-point',
    'Dead points',
    'When crank and rod lie in one line, the linkage can go either way or get stuck. A flywheel, a second crank at 90 degrees, or a stop before that point avoids it.',
    ['tech-pump'],
  ),
  n(
    'linkage',
    T,
    'crank-rocker',
    'Rotation into rocking',
    'A short crank, a connecting beam and a long lever turn steady rotation into a movement up and down. The stroke is twice the crank times the ratio of the arms of the lever.',
    ['tech-pump'],
  ),
  n(
    'linkage',
    T,
    'gripper',
    'Gripper',
    'Fingers that move against each other through gears close evenly. An actuator or a worm in the drive keeps hold of the object when the motor stops.',
    ['tech-gripper'],
  ),
  // tracks
  n(
    'tracks',
    P,
    'track-steer',
    'Steering with tracks',
    'Tracks turn by running at different speeds. The whole length on the ground has to slide sideways, so the length on the ground should be less than about 1.7 times the distance between the tracks.',
    ['tech-tracks'],
  ),
  n(
    'tracks',
    T,
    'track-tension',
    'Tension of a track',
    'A track that hangs loose climbs off the sprocket; one that is too tight brakes. A little slack that you can lift by a few millimetres in the middle is right.',
    ['tech-tracks'],
  ),
  n(
    'tracks',
    T,
    'track-rollers',
    'Rollers between the sprockets',
    'Long tracks need rollers that carry the weight between the sprockets. Without them the machine rests on two lines and the track bends upwards on every edge.',
  ),
  n(
    'tracks',
    T,
    'track-motors',
    'A motor for each side',
    'Two motors, one per track, need no gearbox to steer: both forwards drives, one each way turns on the spot. Put each straight on its sprocket for the fewest losses.',
    ['tech-tracks'],
  ),
  // weight
  n(
    'weight',
    P,
    'tipping',
    'When does it tip',
    'A model tips when its centre of mass moves past the line between two wheels or feet. Half the track divided by the height of that point is the tangent of the angle it can stand on. Wide and low is steady.',
  ),
  n(
    'weight',
    T,
    'counterweight',
    'Counterweight',
    'Behind a crane or an excavator the weight times its distance should balance the empty boom and half of the load. Then the model leans equally little with and without the load.',
    ['tech-digger'],
  ),
  n(
    'weight',
    P,
    'grip-weight',
    'Weight on the driven wheels',
    'Tyres can only push as hard as weight and grip allow. In a car with one driven axle, move the battery towards that axle until it carries a little more than half of the weight.',
  ),
  n(
    'weight',
    T,
    'turntable-load',
    'Load on a turntable',
    'A turntable carries weight straight down very well, but a one-sided load tries to lift its other edge. Keep the centre of mass of the upper part inside the ring, and hold both halves with as many pins as they have holes.',
    ['tech-turntable'],
  ),
  n(
    'weight',
    X,
    'nose-heavy',
    'Everything at one end',
    'Motor, battery and gearbox all at the back lift the front wheels, and the steering stops working. Weigh both axles: neither should carry less than a third.',
  ),
  // bodywork
  n(
    'body',
    T,
    'body-hang',
    'The body hangs on the chassis',
    'Let the chassis carry all forces and hang the body on it in a few places. Then you can take it off to reach the mechanics, and a knock on a mudguard does not reach the drive.',
  ),
  n(
    'body',
    T,
    'panel-pins',
    'Panels need two holds',
    'A panel on one pin turns away at the first touch. Hold each at two points that are far apart, and do not count on it as a brace unless it is pinned at three.',
  ),
  n(
    'body',
    P,
    'body-light',
    'Light at the top',
    'Every gram on the roof raises the centre of mass. Shape the upper part with thin beams and panels and keep frames, motors and the battery below.',
  ),
  // what trials with the designs of this program have shown
  n(
    'suspension',
    X,
    'loose-at-speed',
    'Bumps at high speed',
    'In the simulation a car of 740 g drove over bumps of 1 cm. At about 70 cm/s everything held, at about 95 cm/s the short axles of the wishbones worked loose. For rough ground gear the motor down, or lock the pivots with a beam across them.',
    undefined,
    'verified',
  ),
  n(
    'weight',
    T,
    'tower-feet',
    'Wide feet under a tower',
    'A tower crane whose feet reached 6 cm to the front tipped over beyond 12°, and a shaking of a third of gravity threw it over. With feet of 13 cm it stood through both. A foot should reach about half as far as the weight is high.',
    undefined,
    'verified',
  ),
  n(
    'strength',
    X,
    'hanging-end',
    'An end that hangs in the air',
    'Join two stands with a beam under them, and the outer foot of the first one may lift off the ground by one module. Then its joints carry half of the machine: in a line of three stations they reached 61% of their strength, and 34% once that foot rested on a beam of its own.',
    undefined,
    'verified',
  ),
  n(
    'gears',
    P,
    'pairs-used',
    'Pairs that official models use',
    'Counted in 278 digital models of official sets: 16 on 16 teeth in 65 of them, 8 on 24 in 49, 12 on 20 in 44, 8 on 8 in 28, 16 on 20 in 19 and 24 on 24 in 11. Pairs of 8 on 40 and 12 on 36 are rare, because their shafts lie three modules apart.',
  ),
  n(
    'suspension',
    P,
    'live-axle',
    'Sprung live axle',
    'A stiff axle hangs on springs and is led by long rods, as in many off-road cars. Both wheels always stand upright to each other and the axle is very strong, but a bump under one wheel also tilts the other. This program has no tested assembly of it yet and offers the swinging axle instead.',
    undefined,
    'hypothesis',
  ),
  n(
    'suspension',
    P,
    'strut',
    'MacPherson strut',
    'One arm below, and a shock absorber above that also guides the hub. It saves room and parts. The rods of LEGO shock absorbers bend under side forces, so it works only in small, light models. This program has no tested assembly of it.',
    undefined,
    'hypothesis',
  ),
  n(
    'suspension',
    P,
    'multi-link',
    'Multi-link axle',
    'Four or five single rods guide each hub, so camber and toe can be chosen freely. With LEGO every rod adds two joints with play, and the wheel wobbles more than on two wishbones. This program has no tested assembly of it.',
    undefined,
    'hypothesis',
  ),
  n(
    'gearbox',
    T,
    'range-gearbox',
    'Six speeds from two groups',
    'Two short gearboxes behind each other multiply their speeds. A range of 8 to 24 or 20 to 12 teeth, followed by the pairs 8 to 24, 12 to 20 and 16 to 16, gives six speeds from 1 to 9 up to 5 to 3 in nearly equal steps, with only three driving rings.',
    undefined,
    'verified',
  ),
  n(
    'gearbox',
    P,
    'auto-shift',
    'Changing gears by itself',
    'A mechanical automatic senses the load with a differential whose one side is braked by a spring. With LEGO it hunts between two gears. More reliable is a small motor on the lever and a program that watches how fast the drive motor turns. That is how it works here.',
  ),
  n(
    'chassis',
    T,
    'tandem',
    'Two axles at the back',
    'A second driven axle right behind the first doubles the tyres under a load and makes the base longer. Join both differentials with one straight shaft. The four wheels are pushed sideways in bends, so the gap between the axles should be as small as the tyres allow.',
    undefined,
    'verified',
  ),
  n(
    'chassis',
    T,
    'lattice',
    'Towers and bridges from frames',
    'Set closed frames edge to edge as walls, and let the frames of the next side cover the joints. No joint then lies above another, and no pin has to resist bending alone. A bridge of this kind of four bays carried 20 kg in the simulation.',
    undefined,
    'verified',
  ),
  n(
    'linkage',
    T,
    'loader-arm',
    'Shovel on lifting arms',
    'One actuator lifts the arms. A second pair of rods runs parallel to them from a rocker to the tool, so the tool stays level while the arms rise. The second actuator turns the rocker and tips the bucket.',
    undefined,
    'verified',
  ),
  n(
    'drive',
    T,
    'conveyor',
    'Conveyor belt',
    'Two loops of track shoes side by side run over sprockets on common shafts, with a gap in the middle that is smaller than the goods. Side walls keep the load on the belt. One slow motor drives the shaft at the end to which the goods travel, so the loaded side is pulled and not pushed.',
    undefined,
    'verified',
  ),
];

export const note = (id: string) => NOTES.find(x => x.id === id);

/** Notes that answer these words, the best first. `tr` gives the text in the language of the person as well. */
export function findNotes(q: string, all: Note[] = NOTES, tr: (s: string) => string = s => s): Note[] {
  const area = (x: Note) => AREAS.find(a => a[0] === x.area)![1];
  const both = (s: string) => (tr(s) === s ? s : `${s} ${tr(s)}`);
  return rankTexts(all, q, x => [both(x.title), both(area(x)), both(NOTE_KINDS[x.kind]), both(x.text)]);
}
/** words that say nothing about the subject of a question */
const FILLER =
  /\b(jak|jaki|jaka|jakie|co|to|jest|czy|czemu|dlaczego|zrobic|zbudowac|moge|mam|mi|dla|do|na|w|z|ze|i|sie|the|a|an|is|are|how|what|why|which|do|does|i|my|to|for|in|of|on|make|build|should|can|best|najlepszy|najlepiej|lego|technic|model|modelu|powinien|powinna|dobrze|dobry|dobre|explain|wyjasnij|opowiedz|powiedz|about|o|po|dziala|dzialaja|ile|kiedy|ktory|ktora|ktore|potrzebny|potrzebna|ustawic|work|works|need|when|many|much)\b/g;
/** other words for the same thing; _ stands for a space */
const SAME: [RegExp, string][] = [
  [/\b(4 ?x ?4|awd|4wd)\b/g, 'cztery_kola'],
  [/\b(tylny naped|naped (na )?tyln\w*( kol\w*| os\w*)?|rwd)\b/g, 'naped_tyl'],
  [/\b(przedni naped|naped (na )?przed\w*( kol\w*| os\w*)?|fwd)\b/g, 'naped_przod'],
  [/\bkardan\w*/g, 'cardan'],
  [/\b(spada|spadaja|zsuwa|zsuwaja|zjezdza|zjezdzaja)\b/g, 'ogranicznik'],
];
/** Notes for a whole question: the words that carry its meaning, and fewer of them when all together find nothing. */
export function notesFor(question: string, all: Note[] = NOTES, tr?: (s: string) => string): Note[] {
  const words = SAME.reduce((t, [rx, w]) => t.replace(rx, w), fold(question))
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(FILLER, ' ')
    .split(/\s+/)
    .filter(w => w.length > 2);
  if (!words.length) return [];
  const hit = findNotes(words.join(' '), all, tr);
  if (hit.length || words.length === 1) return hit;
  const n = new Map<Note, number>();
  for (const w of new Set(words)) {
    const l = findNotes(w, all, tr);
    // a word that few notes have says more than one that is everywhere
    const rare = Math.log(1 + all.length / (l.length || 1));
    l.forEach((x, i) => n.set(x, (n.get(x) ?? 0) + rare * (1 + 1 / (i + 1))));
  }
  const best = Math.max(0, ...n.values());
  return [...n]
    .filter(x => x[1] > best * 0.6)
    .sort((a, b) => b[1] - a[1])
    .map(x => x[0]);
}

/** What a design of this kind follows; shown with a finished build. */
const BY_KIND: Record<string, string[]> = {
  car: ['frame-core', 'double-wishbone', 'diff-frame', 'universal-joint', 'servo-gear', 'body-hang'],
  truck: ['frame-core', 'pendular', 'four-by-four', 'diff-frame', 'actuator', 'servo-gear'],
  tractor: ['pendular', 'four-by-four', 'diff-frame', 'servo-gear', 'body-hang'],
  excavator: ['track-motors', 'track-steer', 'turntable-load', 'actuator', 'counterweight', 'frame-core'],
  crane: ['track-motors', 'turntable-load', 'counterweight', 'actuator', 'lock-ends'],
  tank: ['track-motors', 'track-steer', 'turntable-load', 'actuator'],
  robot: ['track-motors', 'turntable-load', 'actuator', 'gripper', 'counterweight'],
  bulldozer: ['track-motors', 'track-steer', 'parallelogram', 'actuator'],
  arm: ['turntable-load', 'actuator', 'gripper', 'counterweight', 'lock-ends'],
  motorcycle: ['tipping', 'axle-support', 'ratio', 'two-pins'],
  engine: ['crankshaft', 'engine-drive', 'axle-support', 'motor-mount'],
  gearbox: ['ring-gearbox', 'gear-steps', 'gear-support', 'spacing'],
  machine: ['crank-rocker', 'dead-point', 'ratio', 'frame-core'],
  loader: ['frame-core', 'loader-arm', 'actuator', 'four-by-four', 'nose-heavy'],
  forklift: ['parallelogram', 'counterweight', 'nose-heavy', 'actuator', 'frame-core'],
  miner: ['track-motors', 'turntable-load', 'bevel', 'actuator', 'counterweight'],
  factory: ['conveyor', 'gripper', 'turntable-load', 'hanging-end', 'frame-core'],
  bridge: ['lattice', 'triangle', 'long-chain', 'cross-lock'],
  skyscraper: ['lattice', 'tower-feet', 'tipping', 'turntable-load'],
};
export function notesOfPlan(p: { kind: string; features: string[] }): Note[] {
  const ids = [...(BY_KIND[p.kind] ?? [])];
  if (p.kind === 'car')
    ids.splice(1, 0, p.features.includes('rwd') ? 'rear-drive' : p.features.includes('fwd') ? 'grip-weight' : 'four-by-four');
  return ids.flatMap(i => note(i) ?? []);
}

const FORMAT = 'brick-notes';
export const notesToFile = (l: Note[]) => JSON.stringify({ format: FORMAT, version: 1, notes: l }, null, 1);
export const isNotes = (t: string) => t.slice(0, 200).includes(`"${FORMAT}"`);
/** Reads notes from a file. Damaged ones are left out; anything that is not a file of notes is refused. */
export function notesFromFile(text: string): Note[] {
  let j: { format?: unknown; notes?: unknown };
  try {
    j = JSON.parse(text);
  } catch {
    throw new Error('This is not a file of notes.');
  }
  if (j?.format !== FORMAT || !Array.isArray(j.notes)) throw new Error('This is not a file of notes.');
  const str = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
  return j.notes.slice(0, 2000).flatMap((x: any) => {
    const title = str(x?.title, 120),
      body = str(x?.text, 4000);
    if (!title || !body) return [];
    const area = AREAS.some(a => a[0] === x.area) ? (x.area as Area) : 'chassis';
    const kind = Object.hasOwn(NOTE_KINDS, String(x.kind)) ? (x.kind as NoteKind) : 'principle';
    const id = str(x.id, 60) || title;
    const team = x.team === true,
      design = str(x.design, 160);
    // only what the team wrote down after its own trials has a seal; `importNotes` takes it off again
    const proof = team && design && Object.hasOwn(PROOFS, String(x.proof)) ? (x.proof as Proof) : undefined;
    const cure = team && x.cure && typeof x.cure === 'object' && !Array.isArray(x.cure) ? { cure: x.cure as Record<string, unknown> } : {};
    return [
      {
        id: id.startsWith('own-') ? id : `own-${id}`,
        area,
        kind,
        title,
        text: body,
        own: true as const,
        ...(proof ? { team: true as const, design, proof, ...cure } : {}),
      },
    ];
  });
}
