/**
 * Looks at every screen the way a careful person would: does anything overlap, is text or a picture cut off, can it be read,
 * does every button have a name, is the 3D view really drawn - and does the screen still look like the approved picture.
 * New approved pictures: npm run qa -- baseline (only after a person or agent has looked at them).
 */
import { mkdirSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, fresh, go, home, load, put, select, test } from '../../../tests/e2e/lib.ts';

const OUT = 'AI_TESTER/results/screens';
mkdirSync(OUT, { recursive: true });

/** problems that can be measured on the page; every entry names the element */
const inspect = (p: Page) =>
  p.evaluate(() => {
    const out: string[] = [];
    const name = (e: Element) => {
      const t = (e.getAttribute('aria-label') || (e as HTMLElement).innerText || e.className || e.tagName)
        .toString()
        .trim()
        .replace(/\s+/g, ' ');
      return `<${e.tagName.toLowerCase()}> "${t.slice(0, 40)}"`;
    };
    const seen = (e: Element) => {
      const r = e.getBoundingClientRect(),
        s = getComputedStyle(e);
      return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05 ? r : null;
    };
    /** false when a scrolling list hides this point: then the element is simply scrolled away */
    const shown = (e: Element, x: number, y: number) => {
      if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false;
      for (let q = e.parentElement; q; q = q.parentElement) {
        const s = getComputedStyle(q);
        if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
        const r = q.getBoundingClientRect();
        if (x < r.left || x > r.right || y < r.top || y > r.bottom) return false;
      }
      return true;
    };
    // 1. nothing sticks out of the window
    if (document.documentElement.scrollWidth > innerWidth + 1) out.push('the page is wider than the window');
    // an open dialog lies over everything else on purpose: then only the dialog counts
    const root: Element = [...document.querySelectorAll('[role=dialog]')].pop() ?? document.body;
    const controls = [...root.querySelectorAll('button,a[href],input,select,textarea,[role=button],[role=tab],[role=radio],[role=switch]')];
    const live: [Element, DOMRect][] = [];
    for (const e of controls) {
      const r = seen(e);
      if (!r) continue;
      // 2. every control can be named by a screen reader, and so by a tester
      const label =
        e.getAttribute('aria-label') ||
        (e as HTMLElement).innerText?.trim() ||
        e.getAttribute('title') ||
        e.getAttribute('placeholder') ||
        (e as HTMLInputElement).labels?.length ||
        e.closest('label') ||
        e.getAttribute('aria-labelledby');
      if (!label) out.push(`no name: ${name(e)} ${e.outerHTML.slice(0, 80)}`);
      const x = r.left + r.width / 2,
        y = r.top + r.height / 2;
      if (!shown(e, x, y)) continue;
      live.push([e, r]);
      // 3. the middle of a control belongs to that control, not to something lying on top of it
      const top = document.elementFromPoint(x, y);
      if (
        top &&
        !e.contains(top) &&
        !top.contains(e) &&
        !top.closest('[role=dialog],[role=menu],.toasts') &&
        !(e as HTMLInputElement).labels?.[0]?.contains(top) &&
        !e.closest('label')?.contains(top)
      )
        out.push(`covered: ${name(e)} by ${name(top)}`);
      // 4. text on a button is not cut off
      if (
        e.tagName === 'BUTTON' &&
        e.scrollWidth > e.clientWidth + 2 &&
        getComputedStyle(e).textOverflow !== 'ellipsis' &&
        getComputedStyle(e).overflowX !== 'visible'
      )
        out.push(`text cut off: ${name(e)}`);
    }
    for (let i = 0; i < live.length; i++)
      for (let j = i + 1; j < live.length; j++) {
        const [a, r] = live[i],
          [b, s] = live[j];
        if (a.contains(b) || b.contains(a)) continue;
        const w = Math.min(r.right, s.right) - Math.max(r.left, s.left),
          h = Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top);
        if (w > 3 && h > 3 && w * h > 0.2 * Math.min(r.width * r.height, s.width * s.height)) {
          // one of them may be inside a scrolled box and not really visible
          const x = Math.max(r.left, s.left) + w / 2,
            y = Math.max(r.top, s.top) + h / 2;
          const at = document.elementsFromPoint(x, y);
          if (at.includes(a) && at.includes(b)) out.push(`overlap: ${name(a)} and ${name(b)}`);
        }
      }
    // 5. pictures are loaded
    for (const i of document.images) if (seen(i) && i.complete && !i.naturalWidth) out.push(`broken picture: ${i.src.slice(-60)}`);
    // a picture stays inside its box and does not lie on the text below it
    for (const i of root.querySelectorAll('img')) {
      const r = seen(i),
        box = i.parentElement!.getBoundingClientRect();
      if (r && (r.bottom > box.bottom + 2 || r.right > box.right + 2 || r.top < box.top - 2 || r.left < box.left - 2))
        out.push(
          `picture larger than its box by ${Math.round(Math.max(r.bottom - box.bottom, r.right - box.right))} px: ${name(i.parentElement!)}`,
        );
    }
    // a line of text does not end in the middle of a word because its box is too narrow
    const lines = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (lines.nextNode()) {
      const e = lines.currentNode.parentElement!;
      if (!lines.currentNode.textContent!.trim() || !seen(e) || e.closest('svg,script,style,noscript,select')) continue;
      const range = document.createRange();
      range.selectNodeContents(lines.currentNode);
      const r = range.getBoundingClientRect();
      for (let q: Element | null = e; q && q !== document.body; q = q.parentElement) {
        const st: CSSStyleDeclaration = getComputedStyle(q);
        if (st.overflowX === 'auto' || st.overflowX === 'scroll' || (q === e && st.textOverflow === 'ellipsis')) break;
        const b = q.getBoundingClientRect();
        if ((st.overflowX === 'hidden' || st.overflowX === 'clip') && b.width > 1 && r.left < b.right && r.right > b.right + 2) {
          out.push(`text cut off: "${lines.currentNode.textContent!.trim().slice(0, 40)}"`);
          break;
        }
      }
    }
    // 6. text can be read: contrast against the nearest solid background, WCAG level AA
    const rgb = (c: string) => {
      const m = /rgba?\(([^)]+)\)/.exec(c);
      if (!m) return null;
      const v = m[1].split(/[ ,/]+/).map(Number);
      return { r: v[0], g: v[1], b: v[2], a: v[3] ?? 1 };
    };
    const lum = (c: { r: number; g: number; b: number }) =>
      [c.r, c.g, c.b]
        .map(v => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    // "1 parts" is wrong, "1 part" and "21 parts" are right
    for (const m of (root as HTMLElement).innerText.matchAll(
      /(?<![\d.,])1 (parts|steps|lots|connections|points|motors|bricks|colours|joints|projects)\b/g,
    ))
      out.push(`wrong plural: "${m[0]}"`);
    // 7. a filled button can be told from the surface it lies on
    for (const [e] of live) {
      const st = getComputedStyle(e),
        c = rgb(st.backgroundColor);
      if (e.tagName !== 'BUTTON' || !c || c.a < 0.99 || parseFloat(st.borderTopWidth) > 0 || st.boxShadow !== 'none') continue;
      let q = e.parentElement;
      while (q && !((rgb(getComputedStyle(q).backgroundColor)?.a ?? 0) > 0.75) && getComputedStyle(q).backgroundImage === 'none')
        q = q.parentElement;
      const g = q && rgb(getComputedStyle(q).backgroundColor);
      if (g && g.a > 0.75 && Math.max(Math.abs(c.r - g.r), Math.abs(c.g - g.g), Math.abs(c.b - g.b)) < 5)
        out.push(`button looks like plain text: ${name(e)}`);
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const done = new Set<Element>();
    const pale = new Map<string, { n: number; c: number; e: string }>();
    while (walker.nextNode()) {
      const e = walker.currentNode.parentElement!;
      if (
        !walker.currentNode.textContent!.trim() ||
        done.has(e) ||
        !seen(e) ||
        e.closest('[disabled],[aria-disabled=true],svg,script,style,noscript')
      )
        continue;
      done.add(e);
      const s = getComputedStyle(e),
        f = rgb(s.color);
      let q: Element | null = e,
        bg = null,
        dim = 1;
      while (q) {
        const st: CSSStyleDeclaration = getComputedStyle(q);
        dim *= +st.opacity;
        const c = rgb(st.backgroundColor);
        if (c && c.a > 0.75) {
          bg = c;
          break;
        }
        if (st.backgroundImage !== 'none') break; // on a picture or gradient: judged by eye
        q = q.parentElement;
      }
      if (!f || !bg || f.a < 0.99 || dim < 0.99) continue;
      const [a, b] = [lum(f), lum(bg)].sort((x, y) => y - x);
      const c = (a + 0.05) / (b + 0.05),
        big = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.6 && +s.fontWeight >= 700);
      if (c < (big ? 3 : 4.5) - 0.05) {
        const k = `${s.color} on ${getComputedStyle(q!).backgroundColor}`;
        const old = pale.get(k);
        if (old) old.n++;
        else pale.set(k, { n: 1, c, e: name(e) });
      }
    }
    const contrast: string[] = [];
    for (const [k, v] of pale) contrast.push(`hard to read, ${v.c.toFixed(1)}:1 where 4.5:1 is needed: ${k}, for example ${v.e}`);
    return { layout: [...new Set(out)], contrast };
  });

const MODEL = 'house';
const SCREENS: [id: string, name: string, open: (p: Page) => Promise<unknown>][] = [
  ['VIS-01', 'start', p => home(p)],
  [
    'VIS-02',
    'projects',
    async p => {
      await fresh(p);
      await load(p, MODEL);
      await expect(p.locator('.save')).toHaveText('Saved', { timeout: 20_000 });
      await p.getByRole('button', { name: 'All projects' }).click();
      await p.waitForSelector('.home');
    },
  ],
  [
    'VIS-03',
    'build',
    async p => {
      await fresh(p);
      await select(p, await put(p, [['3001', 4, 0, -24, 0]]));
    },
  ],
  [
    'VIS-04',
    'ai',
    async p => {
      await fresh(p);
      await p.getByRole('tab', { name: 'AI build' }).click();
    },
  ],
  [
    'VIS-05',
    'manager',
    async p => {
      await fresh(p);
      await p.locator('header').getByRole('button', { name: 'Manager' }).click();
    },
  ],
  [
    'VIS-06',
    'world',
    async p => {
      await fresh(p);
      await load(p, 'red_supercar');
      await go(p, 'World');
      await p.waitForSelector('[data-testid=hud]', { timeout: 60_000 });
      await p.waitForTimeout(2500);
    },
  ],
  [
    'VIS-07',
    'lab',
    async p => {
      await fresh(p);
      await load(p, MODEL);
      await go(p, 'Test lab');
      await expect(p.getByRole('button', { name: 'Run the test' })).toBeEnabled({ timeout: 60_000 });
    },
  ],
  [
    'VIS-08',
    'manual',
    async p => {
      await fresh(p);
      await load(p, MODEL);
      await go(p, 'Manual');
      await expect(p.getByLabel('Step', { exact: true })).toBeVisible({ timeout: 60_000 });
      await p.waitForTimeout(800);
    },
  ],
  [
    'VIS-09',
    'settings',
    async p => {
      await home(p);
      await p.getByRole('button', { name: 'Settings' }).click();
      await expect(p.getByRole('dialog')).toBeVisible();
    },
  ],
];
for (const [id, name, open] of SCREENS)
  test(`[${id}] screen "${name}": nothing covered, cut off or without a name, in both themes and three sizes`, async ({ page: p }) => {
    test.setTimeout(150_000);
    await home(p);
    const found: string[] = [];
    await open(p);
    for (const theme of ['dark', 'light'] as const) {
      // always through the program's own switches, so that the 3D view changes with the page; the one in the bar sits under an open dialog
      if (name === 'settings')
        await p
          .getByRole('dialog')
          .getByText(theme === 'dark' ? 'Dark' : 'Light', { exact: true })
          .click();
      else if (theme === 'light') {
        await p.getByRole('button', { name: 'Light theme' }).click();
        await p.mouse.move(300, 2); // no hint of a button in the picture
      }
      await expect(p.locator('html')).toHaveAttribute('data-theme', theme);
      for (const [w, h] of [
        [1440, 860],
        [1024, 700],
        [1920, 1080],
      ]) {
        await p.setViewportSize({ width: w, height: h });
        await p.waitForTimeout(700);
        for (const f of (await inspect(p)).layout) found.push(`${theme} ${w}x${h}: ${f}`);
        await p.screenshot({ path: `${OUT}/${name}-${theme}-${w}.png`, animations: 'disabled', timeout: 60_000 });
      }
    }
    expect([...new Set(found.map(f => f.replace(/^(\w+) \S+: /, '$1: ')))], `${found.length} findings; pictures in ${OUT}`).toEqual([]);
  });

test('[VIS-14] all text can be read: contrast of at least 4.5 to 1 in both themes', async ({ page: p }) => {
  test.slow();
  const found = new Set<string>();
  for (const [, name, open] of SCREENS.filter(s => ['start', 'build', 'manual', 'settings'].includes(s[1]))) {
    await open(p);
    for (const theme of ['dark', 'light']) {
      await p.evaluate(t => (document.documentElement.dataset.theme = t), theme);
      await p.waitForTimeout(400);
      // colours fade over; half way they would be measured wrongly
      await p.evaluate(() =>
        Promise.race([Promise.allSettled(document.getAnimations().map(x => x.finished)), new Promise(r => setTimeout(r, 5000))]),
      );
      for (const f of (await inspect(p)).contrast) found.add(`${theme}: ${f} (screen ${name})`);
    }
  }
  expect([...found]).toEqual([]);
});

test('[VIS-10] the 3D view really shows the model: right colours, no holes, nothing drawn without a material', async ({ page: p }) => {
  await fresh(p);
  await put(p, [
    ['3001', 4, 0, -24, 0],
    ['3001', 1, 100, -24, 0],
    ['3001', 14, 0, -24, 100],
    ['3001', 2, 100, -24, 100],
  ]);
  await p.evaluate(() => (window as any).__app.editor.frame(false));
  await p.waitForTimeout(1500);
  const png = await p
    .locator('.gl canvas')
    .first()
    .screenshot({ path: `${OUT}/colours.png` });
  // count the picture's own pixels by hue
  const hue = await p.evaluate(async b64 => {
    const i = new Image();
    i.src = 'data:image/png;base64,' + b64;
    await i.decode();
    const c = document.createElement('canvas');
    c.width = i.width;
    c.height = i.height;
    const g = c.getContext('2d')!;
    g.drawImage(i, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const n = { red: 0, blue: 0, yellow: 0, green: 0, black: 0, all: d.length / 4 };
    for (let k = 0; k < d.length; k += 4) {
      const [r, gg, b] = [d[k], d[k + 1], d[k + 2]];
      if (r + gg + b === 0) n.black++;
      if (r > 110 && gg < r * 0.45 && b < r * 0.45) n.red++;
      else if (b > 90 && r < b * 0.6 && gg < b * 0.85) n.blue++;
      else if (r > 130 && gg > r * 0.6 && b < r * 0.45) n.yellow++;
      else if (gg > 70 && r < gg * 0.75 && b < gg * 0.85) n.green++;
    }
    return n;
  }, png.toString('base64'));
  for (const c of ['red', 'blue', 'yellow', 'green'] as const)
    expect(hue[c] / hue.all, `${c} bricks visible: ${JSON.stringify(hue)}`).toBeGreaterThan(0.004);
  expect(hue.black / hue.all, 'pure black holes').toBeLessThan(0.02);
  const scene = await p.evaluate(() => {
    const s = (window as any).__app.engine.scene;
    const bad: string[] = [];
    let meshes = 0;
    s.traverse((o: any) => {
      if (!o.isMesh || !o.visible) return;
      meshes++;
      const l = Array.isArray(o.material) ? o.material : [o.material];
      if (!l.length || l.some((m: any) => !m)) bad.push('no material: ' + o.name);
      for (const m of l)
        for (const k of ['map', 'normalMap', 'roughnessMap']) if (m?.[k] && !m[k].image) bad.push(`missing texture ${k}: ${m.name}`);
      const pos = o.geometry?.attributes?.position;
      if (!pos) bad.push('no shape: ' + o.name);
      else
        for (let i = 0; i < Math.min(pos.count, 2000); i++)
          if (!Number.isFinite(pos.getX(i))) return void bad.push('broken shape: ' + o.name);
    });
    return { meshes, bad };
  });
  expect(scene.bad).toEqual([]);
  expect(scene.meshes).toBeGreaterThan(0);
});

/** Screens without moving 3D parts are compared with approved pictures. */
for (const [id, name, open] of [
  ['VIS-11', 'start', (p: Page) => home(p)],
  [
    'VIS-12',
    'settings',
    async (p: Page) => {
      await home(p);
      await p.getByRole('button', { name: 'Settings' }).click();
    },
  ],
  ['VIS-13', 'build', (p: Page) => fresh(p)],
] as [string, string, (p: Page) => Promise<unknown>][])
  test(`[${id}] "${name}" looks like the approved picture`, async ({ page: p }) => {
    await open(p);
    await p.waitForTimeout(1200);
    await expect(p).toHaveScreenshot(`${name}.png`, { maxDiffPixelRatio: 0.01, animations: 'disabled', timeout: 30_000 });
  });
