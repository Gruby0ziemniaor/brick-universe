import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import type { PartsLibrary } from '../../../src/core/parts/library.ts';
import { exportLdr, importLdr } from '../../../src/core/model/ldraw-io.ts';
import { Model } from '../../../src/core/model/model.ts';
import { createProject, MemoryKV, parseProject, ProjectStore } from '../../../src/core/project/project.ts';
import { library, MODELS, ROT, saved } from './help.ts';

let L: PartsLibrary;
beforeAll(async () => {
  L = await library();
});
const project = (model: object, more: object = {}) =>
  JSON.stringify({
    format: 'brick-universe-project',
    version: 1,
    id: 'abc',
    name: 'x',
    model: { groups: [], controls: [], ...model },
    ...more,
  });
const brick = (id: number, x = 0) => ({ id, part: '3001', color: 4, m: [x, 0, 0, ...ROT] });

describe('project files', () => {
  it('[PRJ-01] saving and loading returns exactly the same model', async () => {
    const kv = new MemoryKV();
    const st = new ProjectStore(kv);
    for (const n of MODELS) {
      const p = createProject(n);
      p.model.bricks = saved(n).items.map((b, i) => ({ id: i + 1, ...b }));
      p.model.nextId = p.model.bricks.length + 1;
      await st.save(p);
      expect((await st.load(p.id)).project.model, n).toEqual(p.model);
    }
    expect((await st.list()).length).toBe(MODELS.length);
  });
  it('[PRJ-02] broken project files are refused with a readable message, or repaired', () => {
    for (const t of [
      '',
      '{}',
      'null',
      '[]',
      '"x"',
      '{"format":"brick-universe-project"}',
      project({ bricks: 5 }),
      project({ bricks: [] }, { version: 9 }),
      '\u0000\u0001',
    ])
      expect(() => parseProject(t), t.slice(0, 40)).toThrow(/\w+ .*\./);
    const bad = [
      null,
      5,
      {},
      { ...brick(1), m: [1, 2] },
      { ...brick(2), m: [NaN, 0, 0, ...ROT] },
      { ...brick(3), part: 7 },
      brick(4),
      brick(4),
    ];
    expect(parseProject(project({ bricks: bad })).model.bricks.map(b => b.id)).toEqual([4]);
  });
  it('[PRJ-03] adding a brick to a loaded project never replaces another brick', () => {
    for (const ids of [
      [1, 2, 3],
      [7, 2],
      [100, 5, 50],
    ]) {
      const p = parseProject(project({ bricks: ids.map(i => brick(i, i * 100)) }));
      const m = new Model();
      m.load(p.model);
      for (let i = 0; i < 120; i++) m.add([{ part: '3003', color: 1, m: [0, 0, 500, ...ROT] }]);
      expect(m.bricks.size, `bricks numbered ${ids}, no counter in the file`).toBe(ids.length + 120);
    }
  });
  it('[PRJ-04] a hostile file cannot change the program itself', () => {
    const t = project({ bricks: [brick(1)] }).replace(
      '"name":"x"',
      '"name":"x","__proto__":{"evil":1},"constructor":{"prototype":{"evil":1}}',
    );
    const p = parseProject(t);
    expect(({} as { evil?: number }).evil).toBeUndefined();
    expect(p.model.bricks.length).toBe(1);
    expect(parseProject(project({ bricks: [] }, { id: '../../x' })).id).toMatch(/^[\w-]+$/);
  });
});

describe('LDraw files', () => {
  it('[IOX-01] every example model survives export and import unchanged', () => {
    for (const n of MODELS) {
      const a = saved(n).items.map((b, i) => ({ id: i + 1, ...b }));
      const r = importLdr(exportLdr(a, n), L);
      expect(r.unknown.size, n).toBe(0);
      expect(r.bricks.length, n).toBe(a.length);
      r.bricks.forEach((b, i) => {
        expect(b.part, 'the same part, perhaps under its present number').toBe(L.resolve(a[i].part));
        expect(b.color).toBe(a[i].color);
        b.m.forEach((v, k) => expect(Math.abs(v - a[i].m[k]), `${n} part ${i}`).toBeLessThan(0.001));
      });
    }
  });
  it('[IOX-02] parts of an imported file always have a usable colour, so none is lost when the project is saved', () => {
    const l = ['4', '0x2FF0000', '99999', 'abc', '-1', '1.5'].map((c, i) => `1 ${c} ${i * 100} 0 0 1 0 0 0 1 0 0 0 1 3001.dat`);
    const r = importLdr(l.join('\n'), L);
    expect(r.bricks.length).toBe(6);
    const back = parseProject(project({ bricks: r.bricks.map((b, i) => ({ ...b, id: i + 1 })) }));
    expect(back.model.bricks.length, 'parts left after saving and opening').toBe(6);
  });
  it('[IOX-03] unknown parts are counted and named, not replaced', () => {
    const r = importLdr(
      '0 Test\n1 4 0 0 0 1 0 0 0 1 0 0 0 1 3001.dat\n1 4 0 0 0 1 0 0 0 1 0 0 0 1 nosuchpart.dat\n1 4 0 0 0 1 0 0 0 1 0 0 0 1 nosuchpart.dat',
      L,
    );
    expect(r.bricks.length).toBe(1);
    expect([...r.unknown]).toEqual([['nosuchpart.dat', 2]]);
  });
  it('[IOX-04] a small file made of files inside files cannot freeze the program', () => {
    // 26 levels, each naming the next one twice: 67 million visits if nothing stops it.
    // It runs in a process of its own, because an endless import can only be stopped from outside.
    const r = spawnSync(process.execPath, ['--no-warnings', fileURLToPath(new URL('./nested-import.child.mts', import.meta.url))], {
      timeout: 15_000,
      killSignal: 'SIGKILL',
      encoding: 'utf8',
    });
    expect(r.error ? 'stopped after 15 s without an answer' : r.stderr, 'the import must end by itself').toBe('');
    expect(+r.stdout, 'milliseconds').toBeLessThan(3000);
  });
  it('[IOX-05] a file that contains itself is read to the end', () => {
    const r = importLdr('0 FILE a.ldr\n1 4 0 0 0 1 0 0 0 1 0 0 0 1 3001.dat\n1 4 100 0 0 1 0 0 0 1 0 0 0 1 a.ldr', L);
    expect(r.bricks.length).toBeGreaterThan(0);
    expect(r.bricks.length).toBeLessThan(200);
  });
});
