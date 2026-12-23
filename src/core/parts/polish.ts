/** Polish words for parts, so that the library can be searched in Polish as well. The parts themselves are named in English. */
const WORDS: [RegExp, string][] = [
  [/^amortyzator\w*$/, 'shock absorber'],
  [/^(przegub\w*|kardan\w*)$/, 'universal joint'],
  [/^(mechanizm\w* roznicow\w*|dyferencja\w*|roznicow\w*)$/, 'differential'],
  [/^silownik\w*$/, 'actuator'],
  [/^pneumat\w*$/, 'pneumatic'],
  [/^(klocek|klock\w*)$/, 'brick'],
  [/^(plytk\w*|plytek)$/, 'plate'],
  [/^(kafel\w*|gladk\w*)$/, 'tile'],
  [/^(skos\w*|dachowk\w*)$/, 'slope'],
  [/^(belk\w*|belek)$/, 'beam'],
  [/^(os|osie|osi|osk\w*|osiek|walek|walk\w*)$/, 'axle'],
  [/^(zebatk\w*|zebatek|tryb\w*)$/, 'gear'],
  [/^(zab|zeb\w*)$/, 'tooth'],
  [/^(kolo|kola|kol|kolk\w*)$/, 'wheel'],
  [/^opon\w*$/, 'tyre'],
  [/^felg\w*$/, 'rim'],
  [/^silnik\w*$/, 'motor'],
  [/^zawias\w*$/, 'hinge'],
  [/^okn\w*$/, 'window'],
  [/^drzwi\w*$/, 'door'],
  [/^(pin|piny|pinow|kol(ek|ki|kow)|sworz\w*)$/, 'pin'],
  [/^tulej\w*$/, 'bush'],
  [/^lacznik\w*$/, 'connector'],
  [/^bater\w*$/, 'battery'],
  [/^(slimak\w*|slimacznic\w*)$/, 'worm'],
  [/^lancuch\w*$/, 'chain'],
  [/^obrotnic\w*$/, 'turntable'],
  [/^szyb\w*$/, 'windscreen'],
  [/^luk\w*$/, 'arch'],
  [/^okragl\w*$/, 'round'],
  [/^ram(a|y|k\w*)$/, 'frame'],
  [/^ramie\w*|ramion\w*$/, 'arm'],
  [/^(zderzak\w*|blotnik\w*)$/, 'mudguard'],
  [/^panel\w*$/, 'panel'],
  [/^stozk\w*|stozek$/, 'cone'],
  [/^zwolnic\w*|listw\w* zebat\w*|zebatk\w* listw\w*$/, 'rack'],
  [/^listw\w*$/, 'rack'],
  [/^kierownic\w*$/, 'steering'],
  [/^sprzeg\w*$/, 'clutch'],
  [/^sprezyn\w*$/, 'spring'],
  [/^(lancuszk\w*)$/, 'chain'],
  [/^gasienic\w*$/, 'tread'],
  [/^(smigl\w*|wirnik\w*)$/, 'propeller'],
  [/^(drabin\w*)$/, 'ladder'],
  [/^(plot\w*|ogrodzen\w*)$/, 'fence'],
  [/^(drzew\w*)$/, 'tree'],
  [/^(kwiat\w*)$/, 'flower'],
  [/^(roslin\w*)$/, 'plant'],
  [/^(kon|konie)$/, 'horse'],
  [/^(pies|psy)$/, 'dog'],
  [/^(kot|koty)$/, 'cat'],
  [/^(ludzik\w*|figurk\w*)$/, 'minifig'],
  [/^(flag\w*)$/, 'flag'],
  [/^(hak|haki)$/, 'hook'],
  [/^(przewod\w*|kabel|kabl\w*)$/, 'cable'],
  [/^(hub|sterownik\w*)$/, 'hub'],
  [/^(lamp\w*|swiat\w*)$/, 'light'],
  [/^(kul\w*)$/, 'ball'],
  [/^(magnes\w*)$/, 'magnet'],
  [/^(tor|tory|szyn\w*)$/, 'track'],
  [/^(narozn\w*)$/, 'corner'],
  [/^(odwrocon\w*)$/, 'inverted'],
  [/^(otwor\w*|dziur\w*)$/, 'hole'],
  [/^(tarci\w*)$/, 'friction'],
  [/^(podwojn\w*)$/, 'double'],
  [/^(wypust\w*)$/, 'stud'],
  [/^(z|ze)$/, 'with'],
  [/^bez$/, 'without'],
];
export const bare = (s: string) =>
  s
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
/** the same words in English where they are Polish; everything else as it was typed */
export const toEnglish = (words: string[]) =>
  words.flatMap(w => {
    const b = bare(w);
    const m = WORDS.find(x => x[0].test(b));
    return m ? m[1].split(' ') : [w];
  });
