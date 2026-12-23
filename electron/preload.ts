/** The only door between the window and the desktop process. */
import { contextBridge, ipcRenderer } from 'electron';
const call = (n: string, ...a: unknown[]) => ipcRenderer.invoke(n, ...a);
const on = (ch: string, f: (...a: any[]) => void) => {
  const g = (_e: unknown, ...a: unknown[]) => f(...a);
  ipcRenderer.on(ch, g);
  return () => {
    ipcRenderer.off(ch, g);
  };
};
contextBridge.exposeInMainWorld('desktop', {
  version: __VERSION__,
  platform: process.platform,
  kv: {
    get: (k: string) => call('kv-get', k),
    set: (k: string, v: string) => call('kv-set', k, v),
    del: (k: string) => call('kv-del', k),
    list: (p: string) => call('kv-list', p),
  },
  saveFile: (n: string, d: Uint8Array, f?: unknown) => call('save-file', n, d, f),
  openFile: (f?: unknown) => call('open-file', f),
  secret: {
    set: (n: string, v: string) => call('secret-set', n, v),
    has: (n: string) => call('secret-has', n),
    del: (n: string) => call('secret-del', n),
  },
  ai: {
    start: (id: string, b: unknown) => call('ai-start', id, b),
    cancel: (id: string) => call('ai-cancel', id),
    onText: (f: (id: string, t: string) => void) => on('ai-text', f),
  },
  prices: (i: unknown, c: string) => call('prices', i, c),
  sets: (q: string) => call('sets', q),
  setParts: (n: string) => call('set-parts', n),
  checkUpdate: () => call('update'),
  onMenu: (f: (c: string) => void) => on('menu', f),
  bye: () => call('bye'),
  onOpenProject: (f: (n: string, d: Uint8Array) => void) => {
    const off = on('open-project', f);
    void call('ready');
    return off;
  },
});
declare const __VERSION__: string;
