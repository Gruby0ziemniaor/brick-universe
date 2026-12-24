/** Short explanations the manager can give without any network. */
import { fold } from '../text.ts';

export interface Topic {
  id: string;
  rx: RegExp;
  title: string;
  text: string;
}
export const TOPICS: Topic[] = [
  {
    id: 'ratio',
    rx: /gear ratio|gear(s|ing)?\b|przelozeni\w*|zebat\w*/,
    title: 'Gear ratio',
    text: 'The ratio is the teeth of the driving gear divided by the teeth of the driven one. A small gear driving a big one turns slower but harder: 8 to 24 teeth gives a third of the speed and three times the torque. Two meshing gears always turn in opposite directions.',
  },
  {
    id: 'torque',
    rx: /torque|moment obrot\w*/,
    title: 'Torque',
    text: 'Torque is turning force: newtons times the length of the lever. A motor gives its highest torque when it is held still and none at top speed. If a motor stalls, gear it down or use a smaller wheel.',
  },
  {
    id: 'differential',
    rx: /differential|dyferenc\w*|mechanizm roznic\w*/,
    title: 'Differential',
    text: 'In a bend the outer wheel travels further than the inner one. A differential lets both turn at different speeds while one motor drives them. Its drawback: if one wheel loses grip, that wheel takes all the speed.',
  },
  {
    id: 'suspension',
    rx: /suspension|shock|spring|zawieszeni\w*|amortyzator\w*/,
    title: 'Suspension',
    text: 'Springs keep all wheels on the ground over bumps and soften the knocks that reach the frame. Too soft and the model sinks and leans; too hard and it hops. The rough road test shows how much of the bumps still reaches the body.',
  },
  {
    id: 'steering',
    rx: /steering|\bsteer\b|ackermann|skret\w*|kierown\w*/,
    title: 'Steering',
    text: 'Most models steer with a servo motor that turns the front wheels about upright pivots. The closer the pivot is to the middle of the tyre, the less force it takes. Machines without steering wheels turn by driving the left and right side at different speeds.',
  },
  {
    id: 'worm',
    rx: /worm|slimak\w*/,
    title: 'Worm gear',
    text: 'One turn of a worm moves the gear beside it by a single tooth, so 24 teeth give a 24 to 1 reduction in very little space. The gear cannot drive the worm back, which holds booms and lifts in place without power. Friction is high.',
  },
  {
    id: 'stability',
    rx: /stabil\w*|centre of (mass|gravity)|center of (mass|gravity)|tip(s|ping)? over|fall(s)? over|srodek ciezk\w*|przewrac\w*|wywrac\w*/,
    title: 'Stability',
    text: 'A model stands while its centre of mass is above the area between its feet. The angle at which it tips depends on how wide the base is compared with the height of that point. Put heavy parts such as batteries low and near the middle.',
  },
  {
    id: 'clutch',
    rx: /clutch|studs? (hold|connection|strength)|hold together|trzymaj\w* sie|polaczeni\w*/,
    title: 'How studs hold',
    text: 'A stud holds by friction: the tube or wall around it is slightly stretched. The hold grows with the number of studs and is much stronger sideways than for lifting off. A long lever pulls studs off one row at a time, so it needs very little force.',
  },
  {
    id: 'bracing',
    rx: /bracing|brace|overlap(ping)? bricks|bond|reinforce|stronger|strengthen|wzmocni\w*|wzmacni\w*/,
    title: 'Making it stronger',
    text: 'Overlap bricks in each row like a mason, tie walls together with plates across the corners, and close frames into triangles or boxes. For long arms, lock a beam above and below with pins at both ends. The check and the test lab show which joint gives way first.',
  },
  {
    id: 'friction',
    rx: /friction|grip|traction|tarci\w*|przyczepnos\w*/,
    title: 'Friction',
    text: 'Tyres can push only as hard as friction allows: weight on the wheel times the grip of the surface. Rubber on asphalt grips well, on ice hardly at all. More motor torque then only spins the wheels; more weight on the driven wheels helps.',
  },
  {
    id: 'power',
    rx: /\b(motors?|battery|power|hub)\b|silnik\w*|bateri\w*|zasilani\w*/,
    title: 'Motors and power',
    text: 'Motors run only when a battery box or hub is in the model. Each type has its own top speed and stall torque; the program uses approximate published bench figures. Under Controls you decide which key, stick or lever moves each motor.',
  },
  {
    id: 'physics',
    rx: /physics|simulat\w*|accurate|realistic|fizyk\w*|symulacj\w*/,
    title: 'How the simulation works',
    text: 'Parts joined without play act as one rigid body with their real mass and shape; axles, hinges and springs move. Gears are tied by their tooth counts. After a blow the program works out the load on every joint and opens the ones that cannot take it. Chain tracks, linear actuators, pneumatic cylinders, pistons and driving rings work as well. Bending of single parts, rope winches, rubber belts and thrust in air are not simulated, and joint strengths are engineering estimates.',
  },
];
/** words of these topics turn up in questions about the others */
const GENERAL = new Set(['ratio', 'power', 'physics']);
export const topicOf = (t: string) => {
  const s = fold(t);
  let best: { t: Topic; n: number } | null = null;
  for (const q of TOPICS) {
    const m = q.rx.exec(s);
    const n = m ? m[0].length + (GENERAL.has(q.id) ? 0 : 100) : 0;
    if (m && (!best || n > best.n)) best = { t: q, n };
  }
  return best?.t ?? null;
};
