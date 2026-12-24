/** Turns a sentence (English or Polish) into calls of the manager's tools, without any network. */
import { DISTANCE, testDef, type TestId } from '../lab/lab.ts';
import { readChanges } from '../rebuild/changes.ts';
import { fold } from '../text.ts';
import { topicOf } from './topics.ts';
export interface Call {
  tool: string;
  input: Record<string, any>;
}
export interface Context {
  parts: number;
  /** the model came from the AI builder and its plan is known */ plan: boolean;
}

const TEST: [TestId, RegExp][] = [
  ['quake', /earth ?quake|quake|trzesieni\w*/],
  ['wave', /\bwaves?\b|tsunami|\bfal[aeiy]\b|fale\b/],
  ['bridge', /bridge load|load the bridge|obciaz\w* most/],
  ['wind', /\bwind\b|hurricane|tornado|\bwiatr\w*|huragan\w*/],
  ['storm', /\bstorm|hail|\bburz[aey]\b|\bgrad\b/],
  ['flood', /flood|under water|powod\w*|powodz\w*|zala[cn]\w*|zalej\w*|zalew\w*/],
  ['drop', /\bdrop|let it fall|\bfall from|falls? from|upus\w*|zrzu\w*|spadn\w*/],
  [
    'collision',
    /head-?on|(into|with|against) (another|a second|the other|each other|its twin)|collision (of|between) two|two (cars|models|vehicles)|czolow\w*|z drugim|ze soba|dw(a|och) (aut\w*|samoch\w*|model\w*)/,
  ],
  ['crash', /\bcrash|into (a|the) wall|collision|zderz\w*|rozbi\w*|w scian\w*/],
  ['ball', /wrecking ball|\bball\b|kul[aei]\b/],
  ['jump', /\bjump|climb|uphill|pod gore|podjazd\w*|\bramp\b|skok\w*|skocz\w*|ramp[aeyi]\b/],
  ['durability', /durab|wear out|fatigue|trwalos\w*|trwalosc\w*|zmeczen\w*/],
  ['rough', /rough|suspension test|test (the|its) suspension|(test|spraw\S*|przetest\S*) zawiesz\w*|bumpy|\bbumps\b|wybo\w*|nierown\w*/],
  ['tilt', /\btilt|\bslant|przechyl\w*|pochyl\w*/],
  ['endurance', /endurance|long run|wytrzymalos\w* silnik|przez dlugi czas/],
  [
    'load',
    /how much (weight|load)|(can|does) it (hold|carry|support)|\bload test|weight test|max\w* load|how strong|ile (udzwig\w*|wytrzym\w*|unies\w*)|obciaz\w*/,
  ],
];
const NUMBER =
  /(\d+(?:[.,]\d+)?)\s*(km\/h|kph|m\/s|cm\/s|cm|mm|m|kg|g|°|degrees?|stopni|s|sec\w*|seconds?|sekund\w*|min\w*)?(?=[\s.,!?)]|$)/g;
/** numbers in a sentence, converted to the units a test wants */
export function testParams(id: TestId, text: string): Record<string, number> {
  const d = testDef(id);
  const out: Record<string, number> = {};
  for (const m of fold(text).matchAll(NUMBER)) {
    const v = parseFloat(m[1].replace(',', '.'));
    const u = m[2] ?? '';
    for (const p of d.params) {
      if (p.options || out[p.id] !== undefined) continue;
      let x: number | null = null;
      const w = p.unit;
      if (p.id === 'angle' && id === 'crash' && !/angle|kat\w*/.test(fold(text))) continue;
      if (w === 'cm') x = u === 'cm' ? v : u === 'm' ? v * 100 : u === 'mm' ? v / 10 : null;
      else if (w === 'm/s') x = u === 'm/s' ? v : u === 'km/h' || u === 'kph' ? v / 3.6 : u === 'cm/s' ? v / 100 : null;
      else if (w === 'km/h') x = u === 'km/h' || u === 'kph' ? v : u === 'm/s' ? v * 3.6 : null;
      else if (w === 'cm/s') x = u === 'cm/s' ? v : u === 'm/s' ? v * 100 : u === 'km/h' ? v / 0.036 : null;
      else if (w === 'kg') x = u === 'kg' ? v : u === 'g' ? v / 1000 : null;
      else if (w === 'g') x = u === 'g' ? v : u === 'kg' ? v * 1000 : null;
      else if (w === '°') x = /°|degree|stopni/.test(u) ? v : null;
      else if (w === 's') x = /^s/.test(u) ? v : /^min/.test(u) ? v * 60 : null;
      else if (w === '') x = u === '' ? v : null;
      if (x !== null) {
        out[p.id] = Math.max(p.min, Math.min(p.max, x));
        break;
      }
    }
  }
  const t = fold(text);
  if (id === 'drop') {
    if (/\bnose|front/.test(t)) out.pose = 1;
    else if (/\bside|bok/.test(t)) out.pose = 2;
    else if (/upside|roof|\btop\b|dach/.test(t)) out.pose = 3;
  }
  if (id === 'crash' || id === 'collision') {
    const m = /(\d+(?:[.,]\d+)?)\s*(?:m|metres?|meters?|metr\w*)(?=[\s.,!?)]|$)/.exec(t);
    if (m) {
      const v = parseFloat(m[1].replace(',', '.'));
      out.distance = DISTANCE.reduce((b, d, i) => (Math.abs(d - v) < Math.abs(DISTANCE[b] - v) ? i : b), 0);
    }
  }
  if (id === 'crash') {
    if (/\bpost|pole|\btree|slup\w*|drzew\w*/.test(t)) out.obstacle = 2;
    else if (/\bsteel|stalow\w*/.test(t)) out.obstacle = 1;
    else if (/\bblocks|blok\w*/.test(t)) out.obstacle = 3;
  }
  if (id === 'collision') {
    if (/trolley|woz\w*|wozek|wozk\w*/.test(t)) out.other = 2;
    else if (/side|bok/.test(t)) out.other = 1;
  }
  if (id === 'flood') {
    if (/\bwaves?\b|fal[aei]\w*/.test(t)) out.kind = 4;
    else if (/current|stream|nurt\w*|prad\w*/.test(t)) out.kind = 3;
    else if (/fast|rapid|sudden|szybk\w*|gwaltown\w*/.test(t)) out.kind = 1;
    else if (/deep|glebok\w*/.test(t)) out.kind = 2;
  }
  if (id === 'jump' && /climb|uphill|gor[ey]|gore|podjazd/.test(t)) out.mode = 1;
  if (/outdoors?|outside|na dworze|na zewnatrz|w terenie/.test(t)) out.env = 1;
  if (/\bice\b|\bicy|\b(lodzie|lod|lodem|lodow\w*)\b|oblodz\w*/.test(t)) out.surface = 3;
  else if (/\bwet\b|mokr\w*/.test(t)) out.surface = 2;
  if (id === 'wind' && /side|bok/.test(t)) out.side = 1;
  if (id === 'quake' && out.strength === undefined && /strong|huge|massive|siln\w*|potezn\w*/.test(t)) out.strength = 9;
  if (id === 'wave' && out.height === undefined && /giant|huge|gigant\w*|ogromn\w*/.test(t)) out.height = 60;
  return out;
}
const START =
  "^(?:(?:please|now|ok|okay|hey|hi|can you|could you|would you|i want you to|i want|i would like|let's|prosze|teraz|czy mozesz|chce|chcialbym|chcialabym)[ ,]+)*";
const BUILD = new RegExp(
    START + '(?:to )?(build|create|design|construct|generate|make me|make an?|zbuduj\\w*|zbudowac|stworz|zrob mi|zaprojektuj|wygeneruj)\\b',
  ),
  CHANGE = new RegExp(
    START +
      '(?:to )?(make (it|the)|change|add|remove|turn it|give it|paint|recolou?r|zmien|dodaj|usun|pomaluj|zrob (go|ja|to)|przemaluj)\\b',
  );
/** assemblies a person may ask to see on their own */
const SYSTEM: [string, RegExp][] = [
  ['Suspension', /zawieszeni\w*|suspension/],
  ['Steering', /uklad\w* kierownicz\w*|\bsteering\b|kierownic\w*/],
  ['Gearbox', /skrzyni\w* bieg\w*|\bskrzyni\w*|gear ?box\w*|transmission/],
  ['Drive', /\bnaped\w*|uklad\w* naped\w*|drive ?train|\bdrive shafts?\b|przeniesieni\w* napedu|\bthe drive\b/],
  ['Electrics', /elektry\w*|electric\w*|baterie i/],
  ['Frame', /podwozi\w*|\bram[aey]\b|chassis|\bframe\b/],
];
const systemOf = (t: string) => SYSTEM.find(([, rx]) => rx.test(t))?.[0];
function trial(t: string, c: Context): Call[] | null {
  for (const [id, rx] of TEST)
    if (rx.test(t) && !(id === 'bridge' && !c.parts)) return [{ tool: 'run_test', input: { test: id, params: testParams(id, t) } }];
  return null;
}
export function understand(text: string, c: Context): Call[] {
  const t = fold(text.trim()).replace(/\s+/g, ' ');
  if (!t) return [];
  const one = (tool: string, input: Record<string, any> = {}): Call[] => [{ tool, input }];
  const question = /\?$|^(what|how|why|when|which|is|are|does|do|can|will|could|co|jak|dlaczego|czemu|czy|ile|ktory|gdzie)\b/.test(t);
  if (/^(undo|cofnij)\b/.test(t)) return one('undo');
  if (/^(stop|cancel|abort|zatrzymaj|przerwij|anuluj)\b/.test(t)) return one('jobs', { cancel: true });
  if (/^(help|pomoc|\?)|what can you do|co (umiesz|potrafisz)/.test(t)) return one('help');
  const asks = question || /^(pokaz|podaj|powiedz|show|tell)\b/.test(t);
  {
    const m =
      /^(?:zapamietaj|pamietaj|zanotuj|remember|keep in mind|note)\b[ ,:]*(?:prosze |please )?(?:ze |zeby |aby |that |down )*(.+)$/.exec(t);
    if (m) return one('remember', { text: text.trim().slice(-m[1].length) });
    if (/^(zapomnij|forget)\b/.test(t) || /\b(usun|skasuj|remove|delete|clear)\b.*\b(wymagani\w*|requirements?)/.test(t))
      return one('requirements', { clear: true });
    if (/wymagani\w*|zalozeni\w*|\brequirements?\b|what (did i|should you) (ask|remember)|co (masz )?pamieta\w*/.test(t))
      return one('requirements');
  }
  if (
    /\b(zloz|poskladaj)\b (konstrukcj\w*|model\w*|go|ja|to|wszystko|z powrotem)|put (it|the model|everything|this)? ?(back )?together/.test(
      t,
    )
  )
    return one('take_apart', { together: true });
  if (
    /\b(rozloz\w*|rozbierz\w*|rozlozyc|rozebrac|rozmontuj\w*)|take (it|this|the (model|car|truck|machine))? ?apart|explod\w*|disassembl\w*/.test(
      t,
    ) &&
    !/^(how|jak)\b/.test(t)
  ) {
    const system = systemOf(t);
    const steps = /krok po kroku|po kolei|step by step|one by one|po jednym/.test(t);
    return one('take_apart', { ...(system ? { system } : {}), ...(steps ? { steps } : {}) });
  }
  if (
    /\b(szablon\w*|gotow\w* (konstrukcj\w*|podwozi\w*|zawieszeni\w*|przekladni\w*|zespol\w*|obrotnic\w*|rami\w*)|templates?|ready[- ]made)\b|\b(biblioteka|library of) (konstrukcji|constructions)|\bmoje konstrukcje|my constructions/.test(
      t,
    )
  )
    return one('find_construction', {
      query: t
        .replace(/[?.!]+$/, '')
        .replace(
          /\b(znajdz|wyszukaj|pokaz|wstaw|dodaj|jakie|masz|mi|sa|daj|find|show|me|insert|add|which|what|do you have|are there|a|an|the|szablon\w*|gotow\w*|konstrukcj\w*|templates?|ready[- ]made|biblioteka|library of|constructions?|moje|my)\b/g,
          ' ',
        )
        .replace(/\s+/g, ' ')
        .trim(),
    });
  {
    const only = /\b(tylko|samo|sam|sama|wylacznie|only|just)\b/.test(t),
      system = systemOf(t);
    if (
      system &&
      /^(pokaz|show|gdzie|where|otworz)\b/.test(t) &&
      (only || /^(pokaz|show)( me| mi)?( the| my)? ?(caly |cale |cala |whole )?[a-z]+( [a-z]+)?[?.!]*$/.test(t))
    )
      return one('take_apart', { system });
  }
  if (
    c.parts &&
    /(why|dlaczego|czemu).*(not|n't|nie)\b.*(mov|driv|work|turn|run|go|steer|jedz|jezdz|dziala|rusza|krec|obraca|skreca|naped)|^(it |the \w+ )?(doesn't|does not|won't|will not|isn't|is not|nie) (mov|driv|work|turn|run|go|steer|jedz|jezdz|dziala|rusza|(sie )?krec|skreca)/.test(
      t,
    )
  )
    return one('diagnose');
  if (c.parts && /raport\w* (inzynier|konstrukc|techniczn)\w*|(engineering|technical) report|inzyniersk\w* raport/.test(t))
    return one('engineering_report');
  // a change with a clear aim is made on a copy: "wydłuż rozstaw osi", "fit bigger wheels"
  if (
    c.parts &&
    !question &&
    /\b(zmien\w*|zamien\w*|wymien\w*|wydluz\w*|przedluz\w*|skroc\w*|zwieksz\w*|zmniejsz\w*|podnies\w*|podwyzsz\w*|przerob\w*|przebuduj\w*|dodaj|daj|zamontuj\w*|zaloz\w*|wzmocni\w*|usztywni\w*|utwardz\w*|zmiekcz\w*|zrob|change|swap|replace|exchange|lengthen|shorten|extend|raise|lift|fit|add|give|turn|convert|reinforce|stiffen|make|increase|reduce)\b/.test(
      t,
    )
  ) {
    const l = readChanges(t).filter(x => c.plan || x.kind !== 'design');
    if (l.some(x => x.kind !== 'reinforce') || (l.length && /\bram[aey]\b|podwozi\w*|frame|chassis/.test(t)))
      return one('changed_version', { change: text.trim() });
  }
  if (
    c.parts &&
    !/^(how|jak)\b/.test(t) &&
    /ulepsz\w*|usprawni\w*|wzmocni\w*|zoptymaliz\w*|zasugeruj|zaproponuj|co (mozna|moge|da sie|by tu|bys) .*(poprawi|ulepszy|zmieni)|\bimprov\w*|suggest\w*|reinforce|optimi[sz]e|make (it|this|the model) (better|stronger|stiffer|sturdier)|\b(better|improved) version\b/.test(
      t,
    )
  )
    return one('improve');
  if (
    c.parts &&
    asks &&
    /symetr\w*|symmetr\w*|rozklad\w* (masy|ciezaru|wagi)|wywazon\w*|weight (distribution|balance)|well balanced|jak dlugo.*(buduj|sklada|budow|zajm)|ile (czasu|godzin).*(buduj|sklada|budow|zajm|zlozenie)|how long .*(build|assemble)|(jak|how) (trudn\w*|zlozon\w*|skomplikowan\w*|difficult|complex|hard)|zasieg\w*|\breach\b|jak daleko (siega|sie)|z jakich zespol\w*|which assemblies|what assemblies/.test(
      t,
    )
  )
    return one('about_model');
  // before the mechanics: "what can I connect here" is about the part that is chosen
  if (
    /\bco\b.{0,24}\b(pasuj\w*|podlacz\w*|przylacz\w*|dolacz\w*|przyczep\w*)|\bz czym\b.*\b(polacz\w*|laczy)|\bwhat (parts? |bricks? |pieces? )?(fits?|goes (here|on|in))\b|\b(what|which)\b.{0,16}\bcan (i|be|you|we) (\w+ )?(attach\w*|connect\w*|join\w*)|\bwhich (parts?|bricks?|pieces?) (fits?|goes?|connects?)\b/.test(
      t,
    )
  )
    return one('what_fits');
  {
    // an official set, by its number or its name; "set" is also a verb
    const num =
      /\b(?:lego|zestaw\w*|sets?|model\w*)(?: (?:lego|zestaw\w*|(?:of )?(?:the )?set))?(?: number| no| nr| numer)?[ :.]*(\d{3,7}(?:-\d+)?)\b/.exec(
        t,
      );
    if (num)
      return /^(zloz|poskladaj|odtworz|zrekonstruuj|otworz|wczytaj|zaladuj|open|load|assemble|reconstruct|rebuild|put together)\b/.test(
        t,
      ) ||
        (BUILD.test(t) && !question)
        ? one('open_set_model', { number: num[1] })
        : one('find_set', { query: num[1] });
    const part = /\b(?:czesc\w*|element\w*|part|piece)(?: (?:nr|numer|number|no))?[ .:]*(\d{3,6}[a-z]?(?:c\d\d)?)\b/.exec(t);
    if (part && asks) return one('about_part', { id: part[1] });
    if (/\bco to (za|jest za) (czesc\w*|element\w*|klock\w*)|\b(what|which) (part|piece|brick) is (this|that|it)\b|about this part/.test(t))
      return one('about_part');
    const m =
      /^(?:(?=zestaw(?:y|ow)? |lego sets? )|(?:(?:znajdz|wyszukaj|szukaj|pokaz|jakie|jaki|czy|sa|jest|find|search|show|which|what|is there|are there|for|me|mi|an?|the|any|some|official|oficjaln\w*|lego) )+(?:(?!are |is |sa )[a-z0-9]+ ){0,3}?)(?:lego )?(?:zestaw|zestawy|zestawow|zestawu|sets?)\b ?(.*?)[?.!]*$/.exec(
        t,
      );
    const rest = m?.[1].replace(/^(?:(?:lego|z|ze|o|with|of|about|for|called|named|pod nazwa|jest|sa|are there|is|there|are) )+/, '') ?? '';
    if (rest.length > 1 && !/^(czesci|parts|srub|klock\w*|bricks)\b/.test(rest)) return one('find_set', { query: rest });
  }
  const paper = /\b(manual|instructions?|booklet|pdf)\b|instrukcj\w*/.test(t);
  // the whole machine is meant, not a topic
  if (
    c.parts &&
    /engineering explanation|\bhow does (it|this|the (model|machine))( \w+)? work|explain (it|this|the|my) ?(model|machine|construction|design)?$|jak (to|on|ona|ten \w+|ta \w+) dziala|(wyjasnij|wytlumacz|objasnij)( mi)? (te|ta|ten|to|swoj\w*|moj\w*)? ?(konstrukcj\w*|model\w*|maszyn\w*|pojazd\w*|projekt\w*)/.test(
      t.replace(/[?.!]+$/, ''),
    )
  )
    return one('explain_model', /number|advanced|detail|zaawans\w*|szczegol\w*|liczb\w*/.test(t) ? { depth: 'advanced' } : {});
  const gearNums =
    /(\d+)(?: ?(?:t|teeth|tooth|-tooth|zeb\w*))?(?: ?(?:to|and|with|:|\/|i|do|na|driving) ?)(\d+)(?: ?(?:t|teeth|tooth|-tooth|zeb\w*))?/.exec(
      t,
    );
  if (gearNums && /gear|teeth|tooth|ratio|zeb\w*|przeloz\w*/.test(t))
    return one('explain', { topic: 'ratio', teeth: [+gearNums[1], +gearNums[2]] });
  if (BUILD.test(t) && !paper && !/parts? list|list of parts|list[aey] czesci/.test(t))
    return one('build_model', { description: text.trim() });
  if (
    /\b(loose|unconnected|floating)\b.*\b(delete|remove|fix)|\b(delete|remove|fix|usun)\b.*\b(loose|unconnected|floating|luzn\w*)/.test(t)
  )
    return one('fix', { what: 'loose' });
  if (/\b(delete|remove|fix|usun|napraw)\b.*\b(overlap\w*|clash\w*|duplicat\w*|naklad\w*|powtarza\w*)/.test(t))
    return one('fix', { what: 'overlaps' });
  if (CHANGE.test(t) && !question && !paper)
    return one(c.plan ? 'change_model' : 'recolour', c.plan ? { change: text.trim() } : { to: text.trim() });
  // a sentence that names a test is a wish for the test, whatever else it is about
  if (/\b(crash|smash|test)|przetestuj|rozbij|rozbic|zderz/.test(t)) {
    const r = trial(t, c);
    if (r) return r;
  }
  if (/\b(fly|flying|hover|lift off|take off)\b|lata\w*|poleci\w*|wzbi\w*/.test(t)) return one('mechanics', { question: 'fly' });
  if (/how fast|top speed|max\w* speed|jak szybk\w*|predkos\w*/.test(t)) return one('mechanics', { question: 'speed' });
  if (/\b(climb|slope|incline|uphill)\b|podjazd\w*|pod gore|wzniesieni\w*/.test(t)) return one('mechanics', { question: 'slope' });
  if (/\b(pull|tow)\b|pociagn\w*|uciagn\w*|holow\w*|\bsil\w* (po)?ciag\w*/.test(t)) return one('mechanics', { question: 'pull' });
  if (
    /(which|what|my|show|list|the).*\b(gears|ratios|shafts)\b.*(model|have|this|turn)?$/.test(t) &&
    c.parts &&
    /\b(my|this|model|ratios)\b/.test(t)
  )
    return one('mechanics', { question: 'gears' });
  const asked = trial(t, c);
  if (asked) return asked;
  if (/cheap|save money|less expensive|spend less|taniej|tansz\w*|oszczed\w*/.test(t)) return one('save_money');
  if (/\b(price|cost|expensive|how much money|budget)\b|koszt\w*|cen[aey]\b|ile (to )?kosztuj\w*/.test(t)) return one('cost');
  if (paper) return one('make_manual');
  if (/parts? list|list (of|the) parts|bill of materials|\bbom\b|which parts|what parts|list[aey] czesci|jakie czesci|z jakich/.test(t))
    return one('list_parts');
  {
    const m =
      /(?:^|\b)(?:where (?:is|are)|show(?: me)?|highlight|point (?:to|out)|gdzie (?:jest|sa)|pokaz)\s+(?:the |all |my |mi )?(.+?)[?.!]*$/.exec(
        t,
      );
    if (m && !/^(problems?|errors?|status|progress|world|manual|bled\w*|postep\w*)/.test(m[1])) {
      if (/weak|slab\w* (punkt|miejsc|polacz|ogniw)/.test(m[1])) return one('show_weak');
      return one('show_parts', { query: m[1].replace(/ (in|on) (the|my) model$/, '') });
    }
  }
  {
    const m =
      /(?:find|search(?: for)?|look up|is there an?|do you have an?|part number (?:of|for)|znajdz|wyszukaj|czy (?:jest|masz))\s+(?:an? |the |czesc[ :]+)?(.+?)(?: in the library)?[?.!]*$/.exec(
        t,
      );
    if (m && !/problem|bug|error|mistake|bled|weak/.test(m[1])) return one('find_library_parts', { query: m[1] });
  }
  if (/^(open|go to|switch to|otworz|przejdz do)\b/.test(t)) {
    const s = /world|drive|track|swiat/.test(t) ? 'world' : /lab|test/.test(t) ? 'lab' : /build|editor|budow/.test(t) ? 'build' : '';
    if (s) return one('open_screen', { screen: s });
  }
  if (/\b(drive|test drive|play with) it\b|pojezdz\w*|przejaz\w*/.test(t)) return one('open_screen', { screen: 'world' });
  if (/\b(control|controls|keys?|gamepad|joystick|steer with)\b|sterowa\w*|klawisz\w*/.test(t)) return one('controls');
  if (
    /\b(status|progress|summary|what next|what now|what should i do|next step|how far|overview)\b|co dalej|co teraz|postep\w*|how is (the|my|this|it)\b.*(project|model|going)|jak (idzie|stoi)|podsum\w*|stan projektu|how many (parts|bricks)|ile (czesci|klock\w*)|how (heavy|big|tall)|weigh/.test(
      t,
    )
  )
    return one('project_status');
  if (
    /\b(check|problems?|errors?|bugs?|issues?|wrong|valid|buildable|possible|impossible|stable|fall over|tip over|break|weak|improve|suggest\w*|better|review)\b|sprawd\w*|problem\w*|bled\w*|stabiln\w*|slab\w*|popraw\w*|ulepsz\w*|zasugeruj/.test(
      t,
    ) &&
    c.parts &&
    !/^(what is|explain|how do(es)?|co to|wyjasnij)/.test(t)
  )
    return one('check_model');
  const k = topicOf(t);
  if (k) return one('explain', { topic: k.id });
  return [];
}
