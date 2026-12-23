/** Desktop process: window, files, encrypted keys, online services, updates. */
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  net,
  protocol,
  safeStorage,
  screen,
  session,
  shell,
  type IpcMainInvokeEvent,
} from 'electron';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { basename, extname, join, normalize, sep } from 'node:path';
import { FileKV } from './files.ts';
import { OfferService } from './offers.ts';
import { askClaude, cancelClaude } from './claude.ts';

const ROOT = join(__dirname, '..', 'dist'),
  SECRETS = ['anthropic', 'rebrickable', 'bricklink'],
  MAX_FILE = 200e6;
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.wasm': 'application/wasm',
  '.bin': 'application/octet-stream',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};
if (process.env.BRICK_UNIVERSE_DATA) app.setPath('userData', process.env.BRICK_UNIVERSE_DATA);
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } },
]);
// integrated graphics is often chosen by default on laptops; the 3D view needs the fast one
app.commandLine.appendSwitch('force_high_performance_gpu');
// computers without a usable graphics driver still get a picture, drawn by the processor; only our own pages run here
app.commandLine.appendSwitch('enable-unsafe-swiftshader');
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('disable-background-networking');
app.setAppUserModelId('app.brickuniverse.desktop');
let win: BrowserWindow | null = null,
  leaving = false;
const waiting: { name: string; data: Uint8Array }[] = [];
let listening = false;
const data = () => app.getPath('userData');

function safe<A extends unknown[], R>(name: string, f: (...a: A) => R) {
  ipcMain.handle(name, (e: IpcMainInvokeEvent, ...a) => {
    if (!win || e.sender !== win.webContents || !e.senderFrame?.url.startsWith('app://brick/')) throw new Error('Not allowed');
    return f(...(a as A));
  });
}
const secretFile = (n: string) => {
  if (!SECRETS.includes(n)) throw new Error('Unknown key');
  return join(data(), `key-${n}.bin`);
};
const readSecret = (n: string): string | null => {
  try {
    const f = secretFile(n);
    return existsSync(f) && safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(readFileSync(f)) : null;
  } catch {
    return null;
  }
};
/** plain text is never written: on Linux without a key ring Electron would only scramble it */
/** the few texts this side shows itself, in the language of the program */
let language = 'auto';
const say = (en: string, pl: string) => ((language === 'auto' ? app.getLocale().startsWith('pl') : language === 'pl') ? pl : en);
const learn = (settings: string | null) => {
  try {
    language = JSON.parse(settings ?? '{}').language ?? 'auto';
  } catch {
    /* the settings are read again when they change */
  }
};
const canEncrypt = () =>
  safeStorage.isEncryptionAvailable() && (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text');
async function openPath(p: string) {
  try {
    if (!/\.(brick|ldr|mpd|dat)$/i.test(p) || (await stat(p)).size > MAX_FILE) return;
    waiting.push({ name: basename(p), data: new Uint8Array(await readFile(p)) });
    flushOpen();
  } catch (e) {
    dialog.showErrorBox(say('This file could not be opened', 'Nie udało się otworzyć tego pliku'), (e as Error).message);
  }
}
function flushOpen() {
  if (!win || !listening) return;
  for (const f of waiting.splice(0)) win.webContents.send('open-project', f.name, f.data);
}
const fromArgs = (a: string[]) => a.slice(1).filter(x => /\.(brick|ldr|mpd)$/i.test(x) && existsSync(x));

function bounds() {
  try {
    const b = JSON.parse(readFileSync(join(data(), 'window.json'), 'utf8'));
    const on = screen
      .getAllDisplays()
      .some(
        d =>
          b.x < d.workArea.x + d.workArea.width - 80 &&
          b.x + b.width > d.workArea.x + 80 &&
          b.y >= d.workArea.y - 20 &&
          b.y < d.workArea.y + d.workArea.height - 60,
      );
    if (on && b.width >= 600 && b.height >= 400) return b;
  } catch {
    /* first start */
  }
  const w = screen.getPrimaryDisplay().workAreaSize;
  return { width: Math.min(1600, Math.round(w.width * 0.92)), height: Math.min(1000, Math.round(w.height * 0.92)), max: w.width < 1500 };
}
function create() {
  const b = bounds();
  win = new BrowserWindow({
    ...b,
    max: undefined,
    minWidth: 940,
    minHeight: 600,
    show: false,
    backgroundColor: '#14181d',
    title: 'Brick Universe',
    icon: process.platform === 'linux' ? join(ROOT, 'icon.png') : undefined,
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
      backgroundThrottling: false,
    },
  } as Electron.BrowserWindowConstructorOptions);
  Menu.setApplicationMenu(null);
  if (b.max) win.maximize();
  win.once('ready-to-show', () => win?.show());
  const w = win;
  w.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  w.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('app://brick/')) {
      e.preventDefault();
      if (/^https:\/\//.test(url)) void shell.openExternal(url);
    }
  });
  w.webContents.on('will-attach-webview', e => e.preventDefault());
  w.webContents.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown') return;
    if (i.key === 'F11') {
      w.setFullScreen(!w.isFullScreen());
      e.preventDefault();
    }
    if (i.key === 'F12' && i.control && i.shift) w.webContents.toggleDevTools();
  });
  w.webContents.on('render-process-gone', (_e, d) => {
    if (leaving || d.reason === 'clean-exit') return;
    const r = dialog.showMessageBoxSync(w, {
      type: 'error',
      message: say('The program window stopped working.', 'Okno programu przestało działać.'),
      detail: say(
        'Your project was saved automatically up to the last few seconds.',
        'Projekt został zapisany automatycznie, najwyżej bez ostatnich kilku sekund.',
      ),
      buttons: [say('Open it again', 'Otwórz ponownie'), say('Close', 'Zamknij')],
    });
    listening = false;
    if (r === 0) w.webContents.reload();
    else app.exit(1);
  });
  // the window closes only after the project is saved, or after ten seconds if that is not possible
  w.on('close', e => {
    if (leaving) return;
    e.preventDefault();
    try {
      const m = w.isMaximized();
      writeFileSync(join(data(), 'window.json'), JSON.stringify({ ...w.getNormalBounds(), max: m }));
    } catch {
      /* not important */
    }
    w.webContents.send('menu', 'close');
    setTimeout(() => leave(), 10000);
  });
  w.on('closed', () => {
    win = null;
  });
  void w.loadURL('app://brick/index.html');
}
function leave() {
  if (leaving) return;
  leaving = true;
  win?.destroy();
  app.quit();
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_e, argv) => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
    for (const f of fromArgs(argv)) void openPath(f);
  });
  app.on('open-file', (e, p) => {
    e.preventDefault();
    void openPath(p);
  });
  app.on('window-all-closed', () => app.quit());
  void app
    .whenReady()
    .then(() => {
      // first of all, or Chromium starts to download a spelling dictionary
      const spell = session.defaultSession;
      spell.setSpellCheckerDictionaryDownloadURL('app://none/');
      spell.setSpellCheckerLanguages([]);
      spell.setSpellCheckerEnabled(false);
      protocol.handle('app', async r => {
        const u = new URL(r.url);
        if (u.host !== 'brick') return new Response(null, { status: 404 });
        const p = normalize(join(ROOT, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname)));
        if (!p.startsWith(ROOT + sep)) return new Response(null, { status: 403 });
        try {
          return new Response(new Uint8Array(await readFile(p)), {
            headers: {
              'Content-Type': TYPES[extname(p).toLowerCase()] ?? 'application/octet-stream',
              'Cache-Control': 'no-cache',
              'X-Content-Type-Options': 'nosniff',
            },
          });
        } catch {
          return new Response(null, { status: 404 });
        }
      });
      session.defaultSession.setPermissionRequestHandler((_w, p, ok) => ok(p === 'pointerLock' || p === 'fullscreen'));
      session.defaultSession.setPermissionCheckHandler(
        (_w, p) => p === ('pointerLock' as string) || p === ('fullscreen' as string) || p === ('hid' as string),
      );
      const kv = new FileKV(join(data(), 'data'));
      void kv.tidy();
      void kv.get('settings').then(learn, () => {});
      safe('kv-get', (k: string) => kv.get(k));
      safe('kv-set', (k: string, v: string) => {
        if (typeof v !== 'string') throw new Error('Bad value');
        if (k === 'settings') learn(v);
        return kv.set(k, v);
      });
      safe('kv-del', (k: string) => kv.del(k));
      safe('kv-list', (p: string) => kv.list(String(p)));
      const filters = (f: unknown) =>
        Array.isArray(f) ? f.map(x => ({ name: String(x?.name ?? 'File'), extensions: (x?.extensions ?? []).map(String) })) : undefined;
      safe('save-file', async (name: string, bytes: Uint8Array, f?: unknown) => {
        const auto = process.env.BRICK_UNIVERSE_SAVE_TO;
        const p = auto
          ? join(auto, basename(name))
          : (
              await dialog.showSaveDialog(win!, {
                defaultPath: join(app.getPath('documents'), basename(String(name)).replace(/[<>:"/\\|?*\x00-\x1f]/g, '')),
                filters: filters(f),
              })
            ).filePath;
        if (!p) return null;
        await writeFile(p, bytes);
        return p;
      });
      safe('open-file', async (f?: unknown) => {
        const r = await dialog.showOpenDialog(win!, { properties: ['openFile', 'multiSelections'], filters: filters(f) });
        if (r.canceled) return null;
        return Promise.all(
          r.filePaths.map(async p => {
            if ((await stat(p)).size > MAX_FILE) throw new Error('The file is too large.');
            return { name: basename(p), data: new Uint8Array(await readFile(p)) };
          }),
        );
      });
      safe('secret-set', (n: string, v: string) => {
        const f = secretFile(n);
        if (typeof v !== 'string' || !v || v.length > 4000 || !canEncrypt()) return false;
        writeFileSync(f, safeStorage.encryptString(v), { mode: 0o600 });
        return true;
      });
      safe('secret-has', (n: string) => readSecret(n) !== null);
      safe('secret-del', async (n: string) => {
        const { rm } = await import('node:fs/promises');
        await rm(secretFile(n), { force: true });
      });
      safe('ai-start', (id: string, body: unknown) =>
        askClaude(String(id), readSecret('anthropic'), body, t => win?.webContents.send('ai-text', id, t)),
      );
      safe('ai-cancel', (id: string) => cancelClaude(String(id)));
      const offers = new OfferService((u, i) => net.fetch(u, i));
      safe('prices', (items: any[], currency: string) => {
        if (!Array.isArray(items) || items.length > 50 || !/^[A-Z]{3}$/.test(currency)) throw new Error('Bad request');
        return offers.read(
          items.map(x => ({
            key: String(x.key),
            part: String(x.part),
            color: Number(x.color),
            blColor: x.blColor === undefined ? undefined : Number(x.blColor),
          })),
          currency,
          { rebrickable: readSecret('rebrickable'), bricklink: readSecret('bricklink') },
        );
      });
      safe('sets', (q: string) => offers.sets(String(q).slice(0, 100), readSecret('rebrickable')));
      safe('set-parts', (n: string) => offers.parts(String(n), readSecret('rebrickable')));
      safe('update', checkUpdate);
      safe('ready', () => {
        listening = true;
        flushOpen();
      });
      safe('bye', () => {
        leave();
      });
      create();
      for (const f of fromArgs(process.argv)) void openPath(f);
    })
    .catch(e => {
      dialog.showErrorBox(say('Brick Universe could not start', 'Brick Universe nie mógł się uruchomić'), String(e?.message ?? e));
      app.exit(1);
    });
}
/** needs an update address in the installed package (app-update.yml); without one, a newer installer does the same job */
async function checkUpdate(): Promise<{ state: string; version?: string; error?: string }> {
  if (!app.isPackaged || !existsSync(join(process.resourcesPath, 'app-update.yml'))) return { state: 'manual' };
  try {
    const { autoUpdater } = await import('electron-updater');
    autoUpdater.autoDownload = false;
    const r = await autoUpdater.checkForUpdates();
    const v = r?.updateInfo.version;
    if (!v || v === app.getVersion()) return { state: 'current', version: app.getVersion() };
    const a = await dialog.showMessageBox(win!, {
      message: say(`Version ${v} is available.`, `Dostępna jest wersja ${v}.`),
      detail: say(
        'It is installed when you close the program. Your projects stay as they are.',
        'Zainstaluje się po zamknięciu programu. Projekty pozostaną bez zmian.',
      ),
      buttons: [say('Download', 'Pobierz'), say('Later', 'Później')],
    });
    if (a.response === 0) await autoUpdater.downloadUpdate();
    return { state: 'available', version: v };
  } catch (e) {
    return { state: 'error', error: (e as Error).message };
  }
}
