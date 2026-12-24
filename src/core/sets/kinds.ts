/** What a set is about, told from the words in its name and product line. A set whose name does not say it is not listed under a kind. */
export type SetKind =
  'car' | 'race' | 'offroad' | 'truck' | 'excavator' | 'crane' | 'dozer' | 'tractor' | 'bike' | 'air' | 'boat' | 'robot' | 'engine';
/** words that would say it, but mean something else in these names */
const NOT: Partial<Record<SetKind, RegExp>> = {
  car: /\b(motorcycle|motorbike|carrier|go-?kart|airplane|car wash)\b/i,
  truck: /\b(train|motorcycle)\b/i,
  excavator: /\bgrave digger\b/i,
  dozer: /\bspace\b/i,
  bike: /\brace car\b|\bGT3\b/i,
  engine: /\b(top gear|race|truck|crane|loader|logger|excavator)\b/i,
};
export const isKind = (s: { name: string; path: string }, k: SetKind): boolean => {
  const t = `${s.name} ${s.path}`;
  return !!SET_KINDS.find(x => x[0] === k)?.[2].test(t) && !NOT[k]?.test(t);
};
export const SET_KINDS: [SetKind, string, RegExp][] = [
  [
    'car',
    'Cars and supercars',
    /\b(super ?car|cars?|roadster|coup[eé]|cabrio\w*|lamborghini|bugatti|ferrari|porsche|mclaren|koenigsegg|pagani|aston martin|ford (gt|mustang)|mustang|corvette|camaro|chevrolet|dodge|nissan|audi|bmw m|mercedes-amg|lotus|alpine|skyline|maserati)\b/i,
  ],
  ['race', 'Racing cars', /\b(rac(e|er|ers|ing)|rally|formula|f1|le mans|gt3|nascar|dragster|dragsters?|go-?kart|kart|stunt)\b/i],
  [
    'offroad',
    'Off-road vehicles',
    /\b(off-?road\w*|4 ?x ?4|jeep|buggy|defender|raptor|rock crawler|crawler|quad|atv|monster|dune|all.?terrain|desert|safari|land rover|zetros|bronco|wrangler)\b/i,
  ],
  [
    'truck',
    'Trucks',
    /\b(trucks?|lorry|hauler|articulated|dumper|tipper|dump|unimog|arocs|actros|scania|mack|tow|transporter|semi|garbage|refuse|big rig)\b/i,
  ],
  ['excavator', 'Excavators', /\b(excavators?|diggers?|back-?hoe|shovel)\b/i],
  ['crane', 'Cranes', /\bcranes?\b/i],
  [
    'dozer',
    'Bulldozers and loaders',
    /\b(bull ?dozers?|dozers?|loaders?|graders?|fork ?lift|telehandlers?|scrapers?|rollers?|snow ?groomer)\b/i,
  ],
  ['tractor', 'Tractors and farm machines', /\b(tractors?|harvesters?|combine|farm\w*|xerion|fendt|john deere|forage)\b/i],
  [
    'bike',
    'Motorcycles',
    /\b(motor(cycle|bike|cycles|bikes)|chopper|ducati|kawasaki|yamaha|superbike|street ?bike|dirt ?bike|bmw (r|m) ?\d+\w*|harley\S*|scooter|vespa)\b/i,
  ],
  [
    'air',
    'Aircraft',
    /\b(planes?|aeroplane|airplane|aircraft|helicopters?|jets?|airbus|concorde|glider|copter|osprey|fighter|propeller)\b/i,
  ],
  ['boat', 'Ships and boats', /\b(boats?|ships?|hovercraft|catamaran|yacht|hydrofoil|hydroplane|submarine|ferry|sail\w*)\b/i],
  ['robot', 'Robots', /\b(robots?|mindstorms|cyber\w*|android|mech)\b/i],
  [
    'engine',
    'Engines, gears and study sets',
    /\b(engines?|motor set|power functions|power pack|gears?|pneumatics?|universal|simple (and powered )?machines?|education\w*|expert builder)\b/i,
  ],
];
