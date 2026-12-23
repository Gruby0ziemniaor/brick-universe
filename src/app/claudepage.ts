/** The web edition runs as a page inside Claude. That page cannot start downloads itself and can be installed as a program of its own. */
interface Downloads {
  save(o: { filename: string; data: Blob }): Promise<unknown>;
}
interface Install {
  state(): Promise<'available' | 'installed' | 'unavailable'>;
  request(): Promise<string>;
  open?(): Promise<string>;
}
interface Desk {
  install?: Install;
  app?: { dock: { setIcon(url: string): Promise<unknown> } };
}
const use = <T>(name: string): Promise<T | null> => {
  const c = (window as { claude?: { use?: (n: string) => Promise<unknown> } }).claude;
  return c?.use ? (c.use(name) as Promise<T | null>).catch(() => null) : Promise.resolve(null);
};
export const inClaude = import.meta.env.MODE === 'web';

/** kinds of file Claude does not hand out get a second ending; the program opens both */
export const allowedName = (n: string) => n.replace(/\.brick$/i, '.brick.json').replace(/\.(ldr|xml)$/i, '.$1.txt');

let downloads: Promise<Downloads | null> | null = null;
export async function saveInClaude(name: string, data: Uint8Array): Promise<boolean> {
  const d = await (downloads ??= use<Downloads>('downloads'));
  if (!d) {
    downloads = null;
    throw new Error('Files cannot be saved in this view. Open the page in a browser or in the Claude app on a computer.');
  }
  try {
    await d.save({ filename: allowedName(name), data: new Blob([data as BlobPart]) });
    return true;
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === 'declined') return false;
    throw new Error(
      code === 'rate_limited' ? 'Answer the open question about the last file first, then try again.' : 'Claude could not save the file.',
      { cause: e },
    );
  }
}

let desk: Promise<Desk | null> | null = null;
const getDesk = () => (desk ??= inClaude ? use<Desk>('desktop') : Promise.resolve(null));
/** what the install button should say, or null when there is nothing to offer */
export async function installOffer(): Promise<'install' | 'open' | null> {
  const i = (await getDesk())?.install;
  const s = await i?.state().catch(() => 'unavailable');
  return s === 'available' ? 'install' : s === 'installed' && i?.open ? 'open' : null;
}
export async function install(what: 'install' | 'open') {
  const i = (await getDesk())?.install;
  return what === 'open' ? i?.open?.() : i?.request();
}
/** keeps the program's own theme and gives the installed program its icon */
export function settleIn() {
  if (!inClaude) return;
  let mine = document.documentElement.dataset.theme;
  new MutationObserver(() => {
    const t = document.documentElement.dataset.theme;
    if (t !== wanted()) document.documentElement.dataset.theme = mine = wanted();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const wanted = () => themeOf?.() ?? mine ?? 'dark';
  void getDesk().then(async d => {
    if (!d?.app) return;
    const b = new Uint8Array(await (await fetch('./icon.png')).arrayBuffer());
    let s = '';
    for (const x of b) s += String.fromCharCode(x);
    await d.app.dock.setIcon('data:image/png;base64,' + btoa(s)).catch(() => {});
  });
}
let themeOf: (() => string) | null = null;
export const followTheme = (f: () => string) => {
  themeOf = f;
};
