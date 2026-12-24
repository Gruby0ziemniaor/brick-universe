import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { testParams, understand } from '../../src/core/manager/intent.ts';
import { answer, gearPair, mechanics } from '../../src/core/manager/mechanics.ts';
import { topicOf } from '../../src/core/manager/topics.ts';
import { compilePart } from '../../src/core/parts/compile.ts';
import { planOffline } from '../../src/core/ai/plan.ts';
import { build } from '../../src/core/ai/build.ts';
import { analyse } from '../../src/core/analysis/report.ts';
import { lib } from '../lib.ts';

const say = (t: string, parts = 100, plan = false) => understand(t, { parts, plan }).map(c => [c.tool, c.input] as const)[0];
describe('manager: understanding', () => {
  const cases: [string, string, object?][] = [
    ['How is the project?', 'project_status'],
    ['What should I do next?', 'project_status'],
    ['co dalej?', 'project_status'],
    ['podsumuj projekt', 'project_status'],
    ['ile klocków ma model?', 'project_status'],
    ['Is anything wrong with it?', 'check_model'],
    ['find problems', 'check_model'],
    ['sprawdź model', 'check_model'],
    ['will it fall over?', 'check_model'],
    ['suggest improvements', 'improve'],
    ['ulepsz mój model', 'improve'],
    ['co można poprawić?', 'improve'],
    ['wzmocnij konstrukcję', 'improve'],
    ['make it stronger', 'improve'],
    ['rozłóż konstrukcję', 'take_apart', {}],
    ['take the car apart', 'take_apart', {}],
    ['pokaż tylko zawieszenie', 'take_apart', { system: 'Suspension' }],
    ['pokaż układ kierowniczy', 'take_apart', { system: 'Steering' }],
    ['show me the suspension', 'take_apart', { system: 'Suspension' }],
    ['złóż model z powrotem', 'take_apart', { together: true }],
    ['put it back together', 'take_apart', { together: true }],
    ['zapamiętaj, że model ma mieć najwyżej 800 części', 'remember', { text: 'model ma mieć najwyżej 800 części' }],
    ['Remember: no heavier than 1 kg', 'remember', { text: 'no heavier than 1 kg' }],
    ['jakie są wymagania?', 'requirements', {}],
    ['zapomnij o wymaganiach', 'requirements', { clear: true }],
    ['co tu pasuje?', 'what_fits', {}],
    ['co mogę tu podłączyć?', 'what_fits', {}],
    ['what fits here?', 'what_fits', {}],
    ['what can I attach to it?', 'what_fits', {}],
    ['which parts fit on this?', 'what_fits', {}],
    ['zestaw 42115', 'find_set', { query: '42115' }],
    ['LEGO 42056', 'find_set', { query: '42056' }],
    ['otwórz zestaw 42115', 'open_set_model', { number: '42115' }],
    ['otwórz model zestawu 8880', 'open_set_model', { number: '8880' }],
    ['złóż zestaw LEGO 42100', 'open_set_model', { number: '42100' }],
    ['open the model of set 42082', 'open_set_model', { number: '42082' }],
    ['find set number 42083', 'find_set', { query: '42083' }],
    ['znajdź zestaw Bugatti Chiron', 'find_set', { query: 'bugatti chiron' }],
    ['zestaw Bugatti', 'find_set', { query: 'bugatti' }],
    ['jakie są zestawy z koparką?', 'find_set', { query: 'koparka' }],
    ['find the lego set with a crane', 'find_set', { query: 'a crane' }],
    ['pokaż szablony zawieszenia', 'find_construction', { query: 'zawieszenia' }],
    ['show me templates', 'find_construction', { query: '' }],
    ['moje konstrukcje', 'find_construction', { query: '' }],
    ['dlaczego nie jedzie?', 'diagnose'],
    ["why doesn't it move?", 'diagnose'],
    ['nie działa', 'diagnose'],
    ['czy model jest symetryczny?', 'about_model'],
    ['jaki jest rozkład masy?', 'about_model'],
    ['ile czasu zajmie budowa?', 'about_model'],
    ['how do I make it stronger?', 'explain'],
    ['dlaczego zębatki się nie kręcą?', 'diagnose'],
    ['pokaż silniki', 'show_parts'],
    ['What happens if I drop it from 1 m?', 'run_test', { test: 'drop', params: { height: 100 } }],
    ['zrzuć to z 2 m', 'run_test', { test: 'drop', params: { height: 200 } }],
    ['test it in a strong earthquake', 'run_test', { test: 'quake', params: { strength: 9 } }],
    ['co zrobi trzęsienie ziemi?', 'run_test', { test: 'quake', params: {} }],
    ['crash it into a wall at 18 km/h', 'run_test', { test: 'crash', params: { speed: 5 } }],
    ['how much weight can it hold?', 'run_test', { test: 'load', params: {} }],
    ['rozbij go o ścianę z 20 m z prędkością 3 m/s', 'run_test', { test: 'crash', params: { speed: 3, distance: 2 } }],
    ['crash it into a post outside', 'run_test', { test: 'crash', params: { obstacle: 2, env: 1 } }],
    ['zderzenie czołowe z drugim takim samym', 'run_test', { test: 'collision', params: {} }],
    ['co zrobi szybka powódź?', 'run_test', { test: 'flood', params: { kind: 1 } }],
    ['flood it with 40 cm of water', 'run_test', { test: 'flood', params: { depth: 40 } }],
    ['test trwałości', 'run_test', { test: 'durability', params: {} }],
    ['sprawdź zawieszenie', 'run_test', { test: 'rough', params: {} }],
    ['zrób test jazdy pod górę', 'run_test', { test: 'jump', params: { mode: 1 } }],
    ['zbuduj dwa samochody', 'build_model', { description: 'zbuduj dwa samochody' }],
    ['hit it with a giant wave', 'run_test', { test: 'wave', params: { height: 60 } }],
    ['wind of 200 km/h from the side', 'run_test', { test: 'wind', params: { speed: 200, side: 1 } }],
    ['build a yellow crane', 'build_model', { description: 'build a yellow crane' }],
    ['zbuduj czerwony samochód', 'build_model', { description: 'zbuduj czerwony samochód' }],
    ['please make me a house', 'build_model', { description: 'please make me a house' }],
    ['can you build a tank', 'build_model', { description: 'can you build a tank' }],
    ['Can it fly?', 'mechanics', { question: 'fly' }],
    ['How fast is it?', 'mechanics', { question: 'speed' }],
    ['jak szybko jedzie?', 'mechanics', { question: 'speed' }],
    ['jaką ma siłę ciągu?', 'mechanics', { question: 'pull' }],
    ['pokaż słabe punkty', 'show_weak'],
    ['show me the weak points', 'show_weak'],
    ['znajdź część: zębatka 24', 'find_library_parts', { query: 'zebatka 24' }],
    ['what slope can it climb?', 'mechanics', { question: 'slope' }],
    ['How much does it cost?', 'cost'],
    ['ile to kosztuje?', 'cost'],
    ['make a list of parts', 'list_parts'],
    ['how can I make it cheaper?', 'save_money'],
    ['make the building instructions', 'make_manual'],
    ['create a pdf manual', 'make_manual'],
    ['zrób instrukcję', 'make_manual'],
    ['where are the motors?', 'show_parts', { query: 'motors' }],
    ['show me the red bricks', 'show_parts', { query: 'red bricks' }],
    ['find a 24 tooth gear', 'find_library_parts', { query: '24 tooth gear' }],
    ['do you have a 2x4 plate?', 'find_library_parts', { query: '2x4 plate' }],
    ['what is a differential?', 'explain', { topic: 'differential' }],
    ['Explain gear ratios', 'explain', { topic: 'ratio' }],
    ['8 to 24 teeth gear ratio', 'explain', { topic: 'ratio', teeth: [8, 24] }],
    ['co to jest moment obrotowy', 'explain', { topic: 'torque' }],
    ['how accurate is the physics?', 'explain', { topic: 'physics' }],
    ['remove the loose parts', 'fix', { what: 'loose' }],
    ['fix the overlapping parts', 'fix', { what: 'overlaps' }],
    ['undo', 'undo'],
    ['cofnij', 'undo'],
    ['stop', 'jobs', { cancel: true }],
    ['open the world', 'open_screen', { screen: 'world' }],
    ['how do I control it?', 'controls'],
    ['help', 'help'],
  ];
  it.each(cases)('%s', (t, tool, input) => {
    const r = say(t);
    expect(r?.[0]).toBe(tool);
    if (input) expect(r[1]).toEqual(input);
  });
  it('does not take the verb "set" for an official set', () => {
    for (const t of ['set the colour to red', 'set the speed to 5', 'what goes wrong with it?', 'which gears are set in this model?'])
      expect(['find_set', 'what_fits'], t).not.toContain(say(t)?.[0]);
  });
  it('changes a planned model through its plan and recolours others', () => {
    expect(say('make it blue', 50, true)[0]).toBe('change_model');
    expect(say('make it blue')[0]).toBe('recolour');
    expect(say('pomaluj na czerwono')[0]).toBe('recolour');
  });
  it('admits what it does not understand', () => {
    for (const t of ['', '   ', 'lorem ipsum dolor', '🙂', 'xyzzy']) expect(understand(t, { parts: 10, plan: false })).toEqual([]);
  });
  it('keeps test values inside the allowed range', () => {
    expect(testParams('drop', 'drop it from 500 m').height).toBe(300);
    expect(testParams('drop', 'from 1 cm').height).toBe(5);
    expect(testParams('load', 'load with 5000 g').max).toBe(5);
  });
});
describe('manager: mechanics', () => {
  it('calculates gears', () => {
    expect(gearPair([8, 24])).toMatch(/0\.333 times.*3 times the torque.*opposite.*2 studs/);
    expect(gearPair([24, 8, 40])).toMatch(/0\.6 times.*same way.*in between/);
    expect(topicOf('what does a worm gear do')?.id).toBe('worm');
  });
  it('derives speed, pull and lift from the real motors and wheels of a car', async () => {
    const l = await lib();
    const r = await build(l, planOffline('red race car', 3), {}, { rounds: 1 });
    await l.ensure(r.items.map(i => i.part));
    const ps = r.items.map((b, i) => ({ id: i + 1, def: l.must(b.part), m: b.m }));
    const m = mechanics(ps, analyse(ps));
    expect(m.powered).toBe(true);
    expect(m.drive).toBeTruthy();
    const d = m.drive!;
    expect(d.wheelRadius).toBeGreaterThan(1);
    expect(d.wheelRadius).toBeLessThan(6);
    const motor = ps.map(p => p.def.role.motor).find(x => x && !x.servo)!;
    expect(d.speed).toBeCloseTo(((motor.rpm * d.ratio) / 60) * 2 * Math.PI * d.wheelRadius, 5);
    expect(answer('speed', m)).toMatch(/cm\/s/);
    expect(m.lift.weight).toBeGreaterThan(m.lift.best);
    expect(answer('fly', m)).toMatch(/^No\./);
    const none = mechanics(
      ps.filter(p => !p.def.role.battery),
      analyse(ps.filter(p => !p.def.role.battery)),
    );
    expect(answer('speed', none)).toMatch(/no battery/);
  }, 60000);
});
describe('own parts', () => {
  const P = JSON.parse(gunzipSync(readFileSync('public/parts/prims.bin')).toString());
  const src = (n: string) => P.files[n] as string | undefined,
    sh = (n: string) => P.shadow[n] as string | undefined;
  const box =
    '0 Test Block\n0 Name: test.dat\n0 BFC CERTIFY CCW\n1 16 0 24 0 20 0 0 0 -24 0 0 0 20 box5.dat\n1 16 0 24 0 20 0 0 0 1 0 0 0 20 rect.dat\n1 16 -10 0 -10 1 0 0 0 1 0 0 0 1 stud.dat\n1 16 10 0 -10 1 0 0 0 1 0 0 0 1 stud.dat\n1 16 -10 0 10 1 0 0 0 1 0 0 0 1 stud.dat\n1 16 10 0 10 1 0 0 0 1 0 0 0 1 stud.dat\n';
  it('compiles a part file into a solid with studs and mass', () => {
    const d = compilePart('my-test', box, src, sh);
    expect(d.name).toBe('Test Block');
    expect(d.custom).toBe(true);
    expect(d.bd.map(Math.round)).toEqual([-20, 0, -20, 20, 24, 20]);
    expect(d.con.filter(c => c.g === 'M').length).toBe(4);
    expect(d.mass).toBeGreaterThan(2);
    expect(d.mass).toBeLessThan(3.2);
    expect(d.box.length).toBeGreaterThan(0);
  });
  it('explains why a file cannot be used', () => {
    const f = (t: string) => () => compilePart('x', t, src, sh);
    expect(f('hello world')).toThrow(/not an LDraw file/);
    expect(f('0 Empty\n0 nothing')).toThrow(/no shape/);
    expect(f('0 A\n1 16 0 0 0 1 0 0 0 1 0 0 0 1 other.dat')).toThrow(/missing: other\.dat/);
  });
});
