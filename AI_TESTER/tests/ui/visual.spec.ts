/**
 * Looks at every screen the way a careful person would: does anything overlap, is text or a picture cut off, can it be read,
 * does every button have a name, is the 3D view really drawn - and does the screen still look like the approved picture.
 * New approved pictures: npm run qa -- baseline (only after a person or agent has looked at them).
 */
import { mkdirSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { bricks, expect, fresh, go, home, load, put, select, test } from '../../../tests/e2e/lib.ts';
import { inspect } from './look.ts';

const OUT = 'AI_TESTER/results/screens';
mkdirSync(OUT, { recursive: true });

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
  [
    'VIS-16',
    'find',
    async p => {
      await fresh(p);
      await p.getByRole('button', { name: 'Find sets, vehicles and constructions' }).click();
      await p.getByRole('radio', { name: 'Official sets' }).click();
      await p.getByLabel('Search', { exact: true }).fill('42115');
      await expect(p.getByTestId('set')).toContainText('Lamborghini', { timeout: 20_000 });
      await p.waitForTimeout(1200);
    },
  ],
  [
    'VIS-17',
    'exploded',
    async p => {
      await fresh(p);
      await load(p, 'offroad');
      await p.getByTestId('explode').click();
      await expect(p.getByTestId('explode-panel')).toBeVisible();
      await p.waitForTimeout(3500);
    },
  ],
  [
    'VIS-18',
    'fitting',
    async p => {
      await fresh(p);
      await load(p, 'offroad');
      const id = (await bricks(p)).find(b => b.part === '32316' || b.part === '32524')!.id;
      await select(p, [id]);
      await p.getByRole('button', { name: 'Look for replacements' }).click();
      await expect(p.getByTestId('swaps').locator('[data-part]').first()).toBeVisible({ timeout: 40_000 });
      await p.waitForTimeout(1500);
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
      // the switch in the bar sits under an open dialog: there the setting itself is used, elsewhere the page is changed directly
      if (name === 'settings')
        await p
          .getByRole('dialog')
          .getByText(theme === 'dark' ? 'Dark' : 'Light', { exact: true })
          .click();
      else await p.evaluate(t => (document.documentElement.dataset.theme = t), theme);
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
