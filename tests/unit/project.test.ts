import { describe, expect, it } from 'vitest';
import { createProject, MemoryKV, parseProject, ProjectStore } from '../../src/core/project/project.ts';
const brick = (id: number) => ({ id, part: '3001', color: 4, m: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1] });
describe('project store', () => {
  it('saves and loads the same project', async () => {
    const s = new ProjectStore(new MemoryKV());
    const p = createProject('Crane', 'Work');
    p.model.bricks.push(brick(1));
    p.model.nextId = 2;
    await s.save(p, 'data:x');
    const r = await s.load(p.id);
    expect(r.project).toEqual(p);
    expect(await s.list()).toMatchObject([{ name: 'Crane', folder: 'Work', bricks: 1, thumb: 'data:x' }]);
  });
  it('recovers the last good version when the file is damaged', async () => {
    const kv = new MemoryKV();
    const s = new ProjectStore(kv);
    const p = createProject('A');
    p.model.bricks.push(brick(1));
    await s.save(p);
    p.model.bricks.push(brick(2));
    await s.save(p, undefined, true);
    kv.m.set(`p/${p.id}/project`, '{"format":"brick-uni');
    const r = await s.load(p.id);
    expect(r.recovered).toBe(true);
    expect(r.project.model.bricks.length).toBe(1);
  });
  it('rebuilds a lost list entry', async () => {
    const kv = new MemoryKV();
    const s = new ProjectStore(kv);
    const p = createProject('B');
    await s.save(p);
    kv.m.set(`p/${p.id}/meta`, '}{');
    expect(await s.list()).toEqual([]);
    expect(await s.repair()).toBe(1);
    expect((await s.list())[0].name).toBe('B');
  });
  it('limits history and restores from it', async () => {
    const s = new ProjectStore(new MemoryKV());
    s.keep = 5;
    const p = createProject('C');
    for (let i = 1; i <= 9; i++) {
      p.model.bricks.push(brick(i));
      await s.save(p, undefined, true);
      await new Promise(r => setTimeout(r, 2));
    }
    const h = await s.history(p.id);
    expect(h.length).toBe(5);
    const r = await s.restore(p.id, h[4].key);
    expect(r.model.bricks.length).toBe(4);
  });
  it('duplicates, renames and deletes without touching others', async () => {
    const s = new ProjectStore(new MemoryKV());
    const p = createProject('D');
    await s.save(p);
    const d = await s.duplicate(p.id);
    await s.patch(d.id, x => {
      x.name = 'E';
    });
    await s.remove(p.id);
    expect((await s.list()).map(m => m.name)).toEqual(['E']);
  });
  it('serialises overlapping saves', async () => {
    const kv = new MemoryKV();
    const slow = {
      ...kv,
      get: (k: string) => kv.get(k),
      del: (k: string) => kv.del(k),
      list: (k: string) => kv.list(k),
      set: async (k: string, v: string) => {
        await new Promise(r => setTimeout(r, Math.random() * 4));
        await kv.set(k, v);
      },
    };
    const s = new ProjectStore(slow);
    const p = createProject('F');
    await Promise.all(
      [1, 2, 3, 4].map(i => {
        const q = structuredClone(p);
        q.model.bricks = Array.from({ length: i }, (_, k) => brick(k + 1));
        return s.save(q);
      }),
    );
    expect((await s.load(p.id)).project.model.bricks.length).toBe(4);
  });
  it('explains bad files', () => {
    expect(() => parseProject('hello')).toThrow(/not valid/);
    expect(() => parseProject('{}')).toThrow(/not a Brick Universe/);
    expect(() => parseProject('{"format":"brick-universe-project","version":9,"model":{"bricks":[]}}')).toThrow(/newer version/);
  });
});
