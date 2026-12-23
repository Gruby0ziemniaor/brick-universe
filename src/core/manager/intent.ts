/** Turns a sentence (English or Polish) into calls of the manager's tools, without any network. */
import { DISTANCE, testDef, type TestId } from '../lab/lab.ts';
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
  ['quake', /earth ?quake|quake|trzęsieni\w*|trzesieni\w*/],
  ['wave', /\bwaves?\b|tsunami|\bfal[aęiy]\b|fale\b/],
  ['bridge', /bridge load|load the bridge|obciąż\w* most/],
  ['wind', /\bwind\b|hurricane|tornado|\bwiatr\w*|huragan\w*/],
  ['storm', /\bstorm|hail|\bburz[aęy]\b|\bgrad\b/],
  ['flood', /flood|under water|powód\w*|powodz\w*|zala[ćn]\w*|zalej\w*|zalew\w*/],
  ['drop', /\bdrop|let it fall|\bfall from|falls? from|upu[sś]\w*|zrzu\w*|spadn\w*/],
  [
    'collision',
    /head-?on|(into|with|against) (another|a second|the other|each other|its twin)|collision (of|between) two|two (cars|models|vehicles)|czołow\w*|czolow\w*|z drugim|ze sobą|dw(a|óch|och) (aut\w*|samoch\w*|model\w*)/,
  ],
  ['crash', /\bcrash|into (a|the) wall|collision|zderz\w*|rozbi\w*|w ścian\w*|w scian\w*/],
  ['ball', /wrecking ball|\bball\b|kul[aąęi]\b/],
  ['jump', /\bjump|climb|uphill|pod górę|pod gore|podjazd\w*|\bramp\b|skok\w*|skocz\w*|ramp[aęyi]\b/],
  ['durability', /durab|wear out|fatigue|trwałoś\w*|trwalosc\w*|zmęczen\w*|zmeczen\w*/],
  [
    'rough',
    /rough|suspension test|test (the|its) suspension|(test|spraw\S*|przetest\S*) zawiesz\w*|bumpy|\bbumps\b|wybo\w*|nierówn\w*|nierown\w*/,
  ],
  ['tilt', /\btilt|\bslant|przechyl\w*|pochyl\w*/],
  ['endurance', /endurance|long run|wytrzymałoś\w* silnik|przez długi czas/],
  [
    'load',
    /how much (weight|load)|(can|does) it (hold|carry|support)|\bload test|weight test|max\w* load|how strong|ile (udźwig\w*|udzwig\w*|wytrzym\w*|unies\w*)|obciąż\w*|obciaz\w*/,
  ],
];
const NUMBER =
  /(\d+(?:[.,]\d+)?)\s*(km\/h|kph|m\/s|cm\/s|cm|mm|m|kg|g|°|degrees?|stopni|s|sec\w*|seconds?|sekund\w*|min\w*)?(?=[\s.,!?)]|$)/g;
/** numbers in a sentence, converted to the units a test wants */
export function testParams(id: TestId, text: string): Record<string, number> {
  const d = testDef(id);
  const out: Record<string, number> = {};
  for (const m of text.toLowerCase().matchAll(NUMBER)) {
    const v = parseFloat(m[1].replace(',', '.'));
    const u = m[2] ?? '';
    for (const p of d.params) {
      if (p.options || out[p.id] !== undefined) continue;
      let x: number | null = null;
      const w = p.unit;
      if (p.id === 'angle' && id === 'crash' && !/angle|kąt\w*|kat\w*/.test(text.toLowerCase())) continue;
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
  const t = text.toLowerCase();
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
    if (/\bpost|pole|\btree|słup\w*|slup\w*|drzew\w*/.test(t)) out.obstacle = 2;
    else if (/\bsteel|stalow\w*/.test(t)) out.obstacle = 1;
    else if (/\bblocks|blok\w*/.test(t)) out.obstacle = 3;
  }
  if (id === 'collision') {
    if (/trolley|wóz\w*|wozek|wózek|wózk\w*/.test(t)) out.other = 2;
    else if (/side|bok/.test(t)) out.other = 1;
  }
  if (id === 'flood') {
    if (/\bwaves?\b|fal[aąeęi]\w*/.test(t)) out.kind = 4;
    else if (/current|stream|nurt\w*|prąd\w*|prad\w*/.test(t)) out.kind = 3;
    else if (/fast|rapid|sudden|szybk\w*|gwałtown\w*|gwaltown\w*/.test(t)) out.kind = 1;
    else if (/deep|głębok\w*|glebok\w*/.test(t)) out.kind = 2;
  }
  if (id === 'jump' && /climb|uphill|gór[ęy]|gore|podjazd/.test(t)) out.mode = 1;
  if (/outdoors?|outside|na dworze|na zewnątrz|na zewnatrz|w terenie/.test(t)) out.env = 1;
  if (/\bice\b|\bicy|lodzie|lód|lod\b|oblodz\w*/.test(t)) out.surface = 3;
  else if (/\bwet\b|mokr\w*/.test(t)) out.surface = 2;
  if (id === 'wind' && /side|bok/.test(t)) out.side = 1;
  if (id === 'quake' && out.strength === undefined && /strong|huge|massive|siln\w*|potężn\w*/.test(t)) out.strength = 9;
  if (id === 'wave' && out.height === undefined && /giant|huge|gigant\w*|ogromn\w*/.test(t)) out.height = 60;
  return out;
}
const START =
  "^(?:(?:please|now|ok|okay|hey|hi|can you|could you|would you|i want you to|i want|i would like|let's|proszę|prosze|teraz|czy możesz|chcę|chce|chciałbym|chciałabym)[ ,]+)*";
const BUILD = new RegExp(
    START +
      '(?:to )?(build|create|design|construct|generate|make me|make an?|zbuduj\\w*|zbudować|stwórz|stworz|zrób mi|zrob mi|zaprojektuj|wygeneruj)\\b',
  ),
  CHANGE = new RegExp(
    START +
      '(?:to )?(make (it|the)|change|add|remove|turn it|give it|paint|recolou?r|zmień|zmien|dodaj|usuń|usun|pomaluj|zrób (go|ją|to)|przemaluj)\\b',
  );
function trial(t: string, c: Context): Call[] | null {
  for (const [id, rx] of TEST)
    if (rx.test(t) && !(id === 'bridge' && !c.parts)) return [{ tool: 'run_test', input: { test: id, params: testParams(id, t) } }];
  return null;
}
export function understand(text: string, c: Context): Call[] {
  const t = text.trim().toLowerCase().normalize('NFC').replace(/\s+/g, ' ');
  if (!t) return [];
  const one = (tool: string, input: Record<string, any> = {}): Call[] => [{ tool, input }];
  const question = /\?$|^(what|how|why|when|which|is|are|does|do|can|will|could|co|jak|dlaczego|czemu|czy|ile|który|gdzie)\b/.test(t);
  if (/^(undo|cofnij)\b/.test(t)) return one('undo');
  if (/^(stop|cancel|abort|zatrzymaj|przerwij|anuluj)\b/.test(t)) return one('jobs', { cancel: true });
  if (/^(help|pomoc|\?)|what can you do|co (umiesz|potrafisz)/.test(t)) return one('help');
  const paper = /\b(manual|instructions?|booklet|pdf)\b|instrukcj\w*/.test(t);
  const gearNums =
    /(\d+)(?: ?(?:t|teeth|tooth|-tooth|zęb\w*))?(?: ?(?:to|and|with|:|\/|i|do|na|driving) ?)(\d+)(?: ?(?:t|teeth|tooth|-tooth|zęb\w*))?/.exec(
      t,
    );
  if (gearNums && /gear|teeth|tooth|ratio|zęb\w*|zeb\w*|przełoż\w*/.test(t))
    return one('explain', { topic: 'ratio', teeth: [+gearNums[1], +gearNums[2]] });
  if (BUILD.test(t) && !paper && !/parts? list|list of parts|list[aęy] części/.test(t))
    return one('build_model', { description: text.trim() });
  if (
    /\b(loose|unconnected|floating)\b.*\b(delete|remove|fix)|\b(delete|remove|fix|usuń|usun)\b.*\b(loose|unconnected|floating|luźn\w*|luzn\w*)/.test(
      t,
    )
  )
    return one('fix', { what: 'loose' });
  if (/\b(delete|remove|fix|usuń|usun|napraw)\b.*\b(overlap\w*|clash\w*|duplicat\w*|nakład\w*|naklad\w*|powtarza\w*)/.test(t))
    return one('fix', { what: 'overlaps' });
  if (CHANGE.test(t) && !question && !paper)
    return one(c.plan ? 'change_model' : 'recolour', c.plan ? { change: text.trim() } : { to: text.trim() });
  // a sentence that names a test is a wish for the test, whatever else it is about
  if (/\b(crash|smash|test)|przetestuj|rozbij|rozbić|zderz/.test(t)) {
    const r = trial(t, c);
    if (r) return r;
  }
  if (/\b(fly|flying|hover|lift off|take off)\b|lata\w*|poleci\w*|wzbi\w*/.test(t)) return one('mechanics', { question: 'fly' });
  if (/how fast|top speed|max\w* speed|jak szybk\w*|prędkoś\w*|predkos\w*/.test(t)) return one('mechanics', { question: 'speed' });
  if (/\b(climb|slope|incline|uphill)\b|podjazd\w*|pod górę|wzniesieni\w*/.test(t)) return one('mechanics', { question: 'slope' });
  if (/\b(pull|tow)\b|pociągn\w*|uciągn\w*|holow\w*/.test(t)) return one('mechanics', { question: 'pull' });
  if (
    /(which|what|my|show|list|the).*\b(gears|ratios|shafts)\b.*(model|have|this|turn)?$/.test(t) &&
    c.parts &&
    /\b(my|this|model|ratios)\b/.test(t)
  )
    return one('mechanics', { question: 'gears' });
  const asked = trial(t, c);
  if (asked) return asked;
  if (/cheap|save money|less expensive|spend less|taniej|tańsz\w*|tansz\w*|oszczęd\w*|oszczed\w*/.test(t)) return one('save_money');
  if (/\b(price|cost|expensive|how much money|budget)\b|koszt\w*|cen[aęy]\b|ile (to )?kosztuj\w*/.test(t)) return one('cost');
  if (paper) return one('make_manual');
  if (/parts? list|list (of|the) parts|bill of materials|\bbom\b|which parts|what parts|list[aęy] części|jakie części|z jakich/.test(t))
    return one('list_parts');
  {
    const m =
      /(?:^|\b)(?:where (?:is|are)|show(?: me)?|highlight|point (?:to|out)|gdzie (?:jest|są|sa)|pokaż|pokaz)\s+(?:the |all |my |mi )?(.+?)[?.!]*$/.exec(
        t,
      );
    if (m && !/^(problems?|errors?|status|progress|world|manual|błęd\w*|postęp\w*)/.test(m[1])) {
      if (/weak/.test(m[1])) return one('check_model', { show: true });
      return one('show_parts', { query: m[1].replace(/ (in|on) (the|my) model$/, '') });
    }
  }
  {
    const m =
      /(?:find|search(?: for)?|look up|is there an?|do you have an?|part number (?:of|for)|znajdź|znajdz|wyszukaj|czy (?:jest|masz))\s+(?:an? |the |część )?(.+?)(?: in the library)?[?.!]*$/.exec(
        t,
      );
    if (m && !/problem|bug|error|mistake|błęd|bled|weak/.test(m[1])) return one('find_library_parts', { query: m[1] });
  }
  if (/^(open|go to|switch to|otwórz|otworz|przejdź do|przejdz do)\b/.test(t)) {
    const s = /world|drive|track|świat/.test(t) ? 'world' : /lab|test/.test(t) ? 'lab' : /build|editor|budow/.test(t) ? 'build' : '';
    if (s) return one('open_screen', { screen: s });
  }
  if (/\b(drive|test drive|play with) it\b|pojeźdz\w*|przejaż\w*/.test(t)) return one('open_screen', { screen: 'world' });
  if (/\b(control|controls|keys?|gamepad|joystick|steer with)\b|sterowa\w*|klawisz\w*/.test(t)) return one('controls');
  if (
    /\b(status|progress|summary|what next|what now|what should i do|next step|how far|overview)\b|co dalej|co teraz|postęp\w*|postep\w*|how is (the|my|this|it)\b.*(project|model|going)|jak (idzie|stoi)|podsumow\w*|stan projektu|how many (parts|bricks)|ile (części|klock\w*)|how (heavy|big|tall)|weigh/.test(
      t,
    )
  )
    return one('project_status');
  if (
    /\b(check|problems?|errors?|bugs?|issues?|wrong|valid|buildable|possible|impossible|stable|fall over|tip over|break|weak|improve|suggest\w*|better|review)\b|sprawd\w*|problem\w*|błęd\w*|bled\w*|stabiln\w*|słab\w*|popraw\w*|ulepsz\w*|zasugeruj/.test(
      t,
    ) &&
    c.parts &&
    !/^(what is|explain|how do(es)?|co to|wyjaśnij)/.test(t)
  )
    return one('check_model');
  const k = topicOf(t);
  if (k) return one('explain', { topic: k.id });
  return [];
}
