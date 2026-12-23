import type { Fact, Price } from '../core/pricing/bom.ts';
import type { OnlineLot, OnlineSet } from '../core/sets/sets.ts';
/** Storage backends: files through the desktop bridge, IndexedDB in a browser. */
import type { KV } from '../core/project/project.ts';
import { inClaude, saveInClaude } from './claudepage.ts';
export interface DesktopBridge {
  kv: KV;
  version: string;
  platform: string;
  saveFile(name: string, data: Uint8Array, filters?: { name: string; extensions: string[] }[]): Promise<string | null>;
  openFile(filters?: { name: string; extensions: string[] }[]): Promise<{ name: string; data: Uint8Array }[] | null>;
  secret: { set(name: string, value: string): Promise<boolean>; has(name: string): Promise<boolean>; del(name: string): Promise<void> };
  ai: {
    start(id: string, body: unknown): Promise<{ ok: boolean; message?: any; error?: string }>;
    cancel(id: string): Promise<void>;
    onText(f: (id: string, text: string) => void): () => void;
  };
  prices(
    items: { key: string; part: string; color: number; blColor?: number }[],
    currency: string,
  ): Promise<{ ok: true; note?: string; offers: { key: string; price?: Price; fact?: Fact }[] } | { ok: false; error: string }>;
  /** newer sets than the list in the program holds, from Rebrickable with the person's key */
  sets(q: string): Promise<{ ok: true; sets: OnlineSet[] } | { ok: false; error: string }>;
  setParts(num: string): Promise<{ ok: true; lots: OnlineLot[] } | { ok: false; error: string }>;
  checkUpdate(): Promise<{ state: string; version?: string; error?: string }>;
  onMenu(f: (cmd: string) => void): () => void;
  /** close the window now */ bye(): Promise<void>;
  onOpenProject?(f: (name: string, data: Uint8Array) => void): () => void;
}
declare global {
  interface Window {
    desktop?: DesktopBridge;
  }
}
class IdbKV implements KV {
  private db: Promise<IDBDatabase>;
  get ready() {
    return this.db;
  }
  constructor() {
    this.db = new Promise((ok, no) => {
      const r = indexedDB.open('brick-universe', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
  }
  private async run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await this.db;
    return new Promise((ok, no) => {
      const t = db.transaction('kv', mode);
      const r = f(t.objectStore('kv'));
      // do not wait for the browser: the page may be closed or reloaded right after a change
      if (mode === 'readwrite') t.commit();
      t.oncomplete = () => ok(r.result);
      t.onerror = t.onabort = () => no(t.error ?? new Error('Storage failed'));
    });
  }
  async get(k: string) {
    return ((await this.run('readonly', s => s.get(k))) as string | undefined) ?? null;
  }
  async set(k: string, v: string) {
    await this.run('readwrite', s => s.put(v, k));
  }
  async del(k: string) {
    await this.run('readwrite', s => s.delete(k));
  }
  async list(p: string) {
    return (await this.run('readonly', s => s.getAllKeys(IDBKeyRange.bound(p, p + '\uffff')))) as string[];
  }
}
/** for a page that may not keep anything: work goes on, and the user is told once to export */
class SafeKV implements KV {
  private disk = new IdbKV();
  private mem: Map<string, string> | null = null;
  private async use<T>(disk: (k: KV) => Promise<T>, mem: (m: Map<string, string>) => T): Promise<T> {
    if (this.mem) return mem(this.mem);
    try {
      await this.disk.ready;
    } catch {
      if (!this.mem) {
        this.mem = new Map();
        problem('This view cannot keep projects. Export your work before you close it.');
      }
      return mem(this.mem);
    }
    return disk(this.disk);
  }
  get = (k: string) =>
    this.use(
      d => d.get(k),
      m => m.get(k) ?? null,
    );
  set = (k: string, v: string) =>
    this.use(
      d => d.set(k, v),
      m => void m.set(k, v),
    );
  del = (k: string) =>
    this.use(
      d => d.del(k),
      m => void m.delete(k),
    );
  list = (p: string) =>
    this.use(
      d => d.list(p),
      m => [...m.keys()].filter(k => k.startsWith(p)),
    );
}
export const kv: KV = window.desktop?.kv ?? new SafeKV();
let problem: (text: string) => void = t => console.error(t);
/** who tells the user when a file could not be saved */
export const onProblem = (f: (text: string) => void) => {
  problem = f;
};
export async function saveFile(
  name: string,
  data: Uint8Array | string,
  filters?: { name: string; extensions: string[] }[],
): Promise<boolean> {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  if (window.desktop) return (await window.desktop.saveFile(name, bytes, filters)) !== null;
  if (inClaude)
    try {
      return await saveInClaude(name, bytes);
    } catch (e) {
      problem((e as Error).message);
      return false;
    }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([bytes as BlobPart]));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return true;
}
export async function openFiles(accept: string[]): Promise<{ name: string; data: Uint8Array }[]> {
  if (window.desktop) return (await window.desktop.openFile([{ name: 'Models', extensions: accept }])) ?? [];
  return new Promise(ok => {
    const i = document.createElement('input');
    i.type = 'file';
    i.multiple = true;
    i.accept = accept.map(a => '.' + a).join(',');
    i.dataset.testid = 'file-input';
    i.style.display = 'none';
    document.body.append(i);
    i.onchange = async () => {
      ok(await Promise.all([...(i.files ?? [])].map(async f => ({ name: f.name, data: new Uint8Array(await f.arrayBuffer()) }))));
      i.remove();
    };
    i.oncancel = () => {
      ok([]);
      i.remove();
    };
    i.click();
  });
}
