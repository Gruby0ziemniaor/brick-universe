import { beforeAll, describe, expect, it } from 'vitest';
import { fold } from '../../src/core/text.ts';
import {
  AREAS,
  findNotes,
  isNotes,
  NOTE_KINDS,
  NOTES,
  notesFor,
  notesFromFile,
  notesOfPlan,
  notesToFile,
} from '../../src/core/brain/brain.ts';
import { planOffline } from '../../src/core/ai/plan.ts';
import { TECHNIC_BUILDS } from '../../src/core/ai/technicplan.ts';
import { engineer } from '../../src/core/analysis/engineer.ts';
import { TEMPLATES } from '../../src/core/library/constructions.ts';
import { mates, mechanics, points } from '../../src/core/parts/card.ts';
import { isTechnic } from '../../src/core/parts/technic.ts';
import type { PartsLibrary } from '../../src/core/parts/library.ts';
import { tr } from '../../src/app/i18n/i18n.ts';
import { polish } from '../../src/app/i18n/pl.ts';
import { lib } from '../lib.ts';

let L: PartsLibrary;
beforeAll(async () => {
  L = await lib();
  polish();
});

describe('the knowledge base', () => {
  it('has notes on every area, each with its own name, and shows only constructions that exist', () => {
    expect(new Set(NOTES.map(n => n.id)).size).toBe(NOTES.length);
    expect(AREAS.filter(([a]) => !NOTES.some(n => n.area === a)).map(a => a[0])).toEqual([]);
    expect(Object.keys(NOTE_KINDS).filter(k => !NOTES.some(n => n.kind === k))).toEqual([]);
    const ids = new Set(TEMPLATES.map(t => t.id));
    expect(NOTES.flatMap(n => (n.modules ?? []).filter(m => !ids.has(m)).map(m => `${n.id}: ${m}`))).toEqual([]);
  });
  it('is complete in Polish', () => expect(NOTES.filter(n => tr(n.title) === n.title || tr(n.text) === n.text).map(n => n.id)).toEqual([]));
  it.each([
    ['po co jest dyferencjał?', /dyferencj/],
    ['jak zrobić napęd 4x4', /naped na cztery/],
    ['tylny napęd', /naped na tyl/],
    ['przegub kardana', /przegub cardana/],
    ['koło spada z osi', /ogranicznik/],
    ['dlaczego zębatki przeskakują', /zebat|zeb/],
    ['jak działa obrotnica', /obrotnic/],
    ['why does the axle twist', /os|wal/],
    ['przeciwwaga dźwigu', /przeciwwag/],
  ])('"%s" finds a note about it', (q, want) => {
    const l = notesFor(q, NOTES, tr);
    expect(l.length).toBeGreaterThan(0);
    expect(fold(tr(l[0].title) + ' ' + tr(l[0].text))).toMatch(want);
  });
  it('finds nothing for words that are not in it', () => {
    expect(findNotes('kwantowy teleport', NOTES, tr)).toEqual([]);
    expect(notesFor('jak to jest?', NOTES, tr)).toEqual([]);
  });
  it('every Technic design follows notes that exist', () => {
    for (const kind of TECHNIC_BUILDS) expect(notesOfPlan({ kind, features: [] }).length, kind).toBeGreaterThan(2);
    expect(notesOfPlan(planOffline('supersamochód LEGO Technic z napędem na tył')).map(n => n.id)).toContain('rear-drive');
  });
});

describe('notes of your own', () => {
  const mine = { ...NOTES[0], id: 'own-1', title: 'My gearbox', text: 'It needs a beam on both sides.', own: true as const };
  it('come back from a file as they were', () => {
    const f = notesToFile([mine]);
    expect(isNotes(f)).toBe(true);
    const { modules: _, ...plain } = mine;
    expect(notesFromFile(f)).toEqual([plain]);
  });
  it('always stay marked as your own, whatever the file claims', () => {
    const f = JSON.stringify({ format: 'brick-notes', version: 1, notes: [{ ...NOTES[0], own: false, area: 'x', kind: '__proto__' }] });
    const [n] = notesFromFile(f);
    expect([n.own, n.id, n.area]).toEqual([true, 'own-' + NOTES[0].id, 'chassis']);
    expect(n.kind in NOTE_KINDS && Object.hasOwn(NOTE_KINDS, n.kind)).toBe(true);
  });
  it('are refused when the file is something else; damaged ones are left out', () => {
    for (const t of ['', '{}', '[1]', 'null', '{"format":"brick-universe","notes":[]}', 'hello'])
      expect(() => notesFromFile(t), t).toThrow(/not a file of notes/);
    expect(
      notesFromFile(JSON.stringify({ format: 'brick-notes', notes: [null, 3, { title: 'x' }, { title: 'a', text: 'b' }] })).length,
    ).toBe(1);
  });
});

describe('the card of a part', () => {
  beforeAll(() => L.ensure(['3648b', '4716', '58121', '76138', '2780', '32524', '3001', '61904']));
  const def = (id: string) => L.must(L.resolve(id)!);
  it.each([
    ['3648b', 'Number of teeth', '24'],
    ['3648b', 'Distance from shaft to teeth', '1.5 modules'],
    ['4716', 'One turn moves a gear by', '1 tooth'],
    ['58121', 'Motor, about', '40 N·cm, 210 rpm'],
    ['2780', 'In a hole', 'Holds with friction'],
  ])('%s: %s %s', (id, k, v) => expect(new Map(mechanics(def(id))).get(k)).toBe(v));
  it('says nothing about mechanics where there is none', () => expect(mechanics(def('32524'))).toEqual([]));
  it('counts the places where something fits', () => {
    expect(new Map(points(def('32524'))).get('pinHole')).toBe(7);
    expect(new Map(points(def('3001'))).get('stud')).toBe(8);
  });
  it('for a Technic part it names Technic parts only, and never the part itself', async () => {
    await L.ensure(['2780', '6558', '4519', '3705', '43093', '32073', '3673', '32316', '32523']);
    for (const id of ['32524', '3648b', '2780', '58121']) {
      const l = mates(def(id), L);
      expect(l.length, id).toBeGreaterThan(2);
      expect(l.filter(m => m.part === def(id).id || !isTechnic(L.byId.get(m.part)))).toEqual([]);
    }
  });
});

describe('the engineering report', () => {
  const at = (x: number, y = 0, z = 0) => [x, y, z, 1, 0, 0, 0, 1, 0, 0, 0, 1];
  const of = async (l: [string, number[]][], technic = true) => {
    await L.ensure(l.map(p => p[0]));
    const e = engineer(
      l.map(([part, m], id) => ({ id, part, m })),
      L,
      { technic },
    );
    return new Map(e.checks.map(c => [c.id, c]));
  };
  it('a number that is not in the database is reported, not passed over', async () => {
    const c = await of([
      ['32524', at(0)],
      ['99999999', at(200)],
    ]);
    expect(c.get('exist')).toMatchObject({ level: 'bad', title: '1 part unknown to the database' });
  });
  it('a brick in a Technic model is a fault', async () => {
    expect((await of([['32524', at(0)], ['3001', at(300)]])).get('technic')).toMatchObject({ level: 'bad' }); // prettier-ignore
    expect((await of([['32524', at(0)]])).get('technic')).toMatchObject({ level: 'ok' });
    expect((await of([['3001', at(0)]], false)).has('technic')).toBe(false);
  });
  it('without the simulation it says so instead of calling the running gear good', async () => {
    await L.ensure(['32524']);
    expect(engineer([{ id: 1, part: '32524', m: at(0) }], L, {}).checks.some(c => c.section === 'suspension' && c.level === 'ok')).toBe(
      false,
    );
  });
});
