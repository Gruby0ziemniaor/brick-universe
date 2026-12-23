/** Calls into the worker, with progress events and immediate cancelling. */
import type { Ops } from './core.worker.ts';
import { lib } from './studio.ts';

export class Stopped extends Error {
  constructor() {
    super('Stopped');
    this.name = 'Stopped';
  }
}
type Wait = { ok: (v: any) => void; no: (e: Error) => void; on?: (e: any) => void };
export class CoreClient {
  private w: Worker | null = null;
  private wait = new Map<number, Wait>();
  private n = 1;
  private start() {
    if (this.w) return this.w;
    const w = new Worker(new URL('./core.worker.ts', import.meta.url), { type: 'module' });
    this.w = w;
    w.onmessage = e => {
      const { id, event, ok, out, error } = e.data;
      const q = this.wait.get(id);
      if (!q) return;
      if (event) {
        q.on?.(event);
        return;
      }
      this.wait.delete(id);
      if (ok) q.ok(out);
      else q.no(new Error(error));
    };
    w.onerror = e => {
      e.preventDefault();
      this.fail(new Error(e.message || 'The background worker stopped unexpectedly.'));
    };
    void this.post('init', { base: document.baseURI, custom: lib.rows.filter(r => r.custom).map(r => lib.get(r.id)) }).catch(() => {});
    return w;
  }
  private fail(e: Error) {
    this.w?.terminate();
    this.w = null;
    const l = [...this.wait.values()];
    this.wait.clear();
    for (const q of l) q.no(e);
  }
  private post(op: string, args: unknown, on?: (e: any) => void): Promise<any> {
    const w = this.start();
    const id = this.n++;
    return new Promise((ok, no) => {
      this.wait.set(id, { ok, no, on });
      w.postMessage({ id, op, args });
    });
  }
  call<K extends keyof Ops>(op: K, args: Ops[K]['args'], on?: (e: any) => void): Promise<Ops[K]['out']> {
    this.start();
    return this.post(op, args, on);
  }
  /** ends whatever is running at once; the worker starts again on the next call */
  stop() {
    if (this.w) this.fail(new Stopped());
  }
  get busy() {
    return this.wait.size > 0;
  }
}
export const builder = new CoreClient(),
  checker = new CoreClient(),
  strength = new CoreClient(),
  adviser = new CoreClient();
