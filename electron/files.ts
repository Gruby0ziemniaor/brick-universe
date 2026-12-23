/** Key-value storage in single files. A write replaces a file only when the new one is complete on disk. */
import { mkdir, open, readdir, readFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
const name = (k: string) =>
  encodeURIComponent(k)
    .replace(/[*'()!~]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())
    .replace(/\.$/, '%2E');
const EXT = '.json';
let n = 0;
export class FileKV {
  dir: string;
  private ready: Promise<unknown>;
  private chain = new Map<string, Promise<unknown>>();
  constructor(dir: string) {
    this.dir = dir;
    this.ready = mkdir(dir, { recursive: true });
  }
  private path(k: string) {
    if (typeof k !== 'string' || !k || k.length > 200) throw new Error('Bad key');
    return join(this.dir, name(k) + EXT);
  }
  private queue<T>(k: string, f: () => Promise<T>): Promise<T> {
    const p = (this.chain.get(k) ?? this.ready).catch(() => {}).then(f);
    this.chain.set(k, p);
    void p
      .catch(() => {})
      .finally(() => {
        if (this.chain.get(k) === p) this.chain.delete(k);
      });
    return p;
  }
  get(k: string): Promise<string | null> {
    return this.queue(k, () =>
      readFile(this.path(k), 'utf8').catch(e => {
        if (e.code === 'ENOENT') return null;
        throw e;
      }),
    );
  }
  set(k: string, v: string): Promise<void> {
    return this.queue(k, async () => {
      const p = this.path(k),
        t = `${p}.${process.pid}.${n++}.tmp`;
      try {
        const h = await open(t, 'w');
        try {
          await h.writeFile(v, 'utf8');
          await h.sync();
        } finally {
          await h.close();
        }
        for (let i = 0; ; i++)
          try {
            await rename(t, p);
            return;
          } catch (e: any) {
            /* virus scanners hold files for a moment on Windows */ if (i > 8 || !/^(EPERM|EACCES|EBUSY)$/.test(e.code)) throw e;
            await new Promise(r => setTimeout(r, 25 * (i + 1)));
          }
      } catch (e) {
        await rm(t, { force: true }).catch(() => {});
        throw e;
      }
    });
  }
  del(k: string): Promise<void> {
    return this.queue(k, () => rm(this.path(k), { force: true }));
  }
  async list(prefix: string): Promise<string[]> {
    await this.ready;
    return (await readdir(this.dir))
      .filter(f => f.endsWith(EXT))
      .flatMap(f => {
        try {
          return [decodeURIComponent(f.slice(0, -EXT.length))];
        } catch {
          return [];
        }
      })
      .filter(k => k.startsWith(prefix))
      .sort();
  }
  /** leftovers of writes that were cut off */
  async tidy() {
    await this.ready;
    for (const f of await readdir(this.dir)) if (f.endsWith('.tmp')) await rm(join(this.dir, f), { force: true }).catch(() => {});
  }
}
