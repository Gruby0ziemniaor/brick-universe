/** What a curious person does: orders of actions nobody planned. Each test was written after something was found by hand. */
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { bricks, count, expect, focusView, fresh, go, home, load, pickFile, put, saved, select, test } from '../../../tests/e2e/lib.ts';

const cards = (p: Page) => p.getByTestId('project-card');
const act = async (p: Page, item: string) => {
  await cards(p).first().hover();
  await cards(p).first().getByRole('button', { name: 'Project actions' }).click();
  await p.getByRole('menuitem', { name: item }).click();
};
const more = async (p: Page, item: string | RegExp) => {
  await p.getByRole('button', { name: 'More', exact: true }).click();
  await p.getByRole('menuitem', { name: item }).click();
};
const dirty = (p: Page) => p.evaluate(() => (window as any).__app.app.state.dirty as boolean);
const undoes = async (p: Page) => {
  await focusView(p);
  await p.keyboard.press('Control+z');
};
const ask = async (p: Page, t: string) => {
  const n = await p.locator('.chat .msg').count();
  await p.getByLabel('Message to the manager').fill(t);
  await p.keyboard.press('Enter');
  await p.waitForFunction(n => document.querySelectorAll('.chat .msg').length >= n + 2 && !document.querySelector('.chat .spin'), n);
  return p.locator('.chat .msg').last().innerText();
};
/** the three parts of the panel on the Manual screen */
const part = (p: Page, name: string) => p.locator('.manr .seg').first().getByText(name, { exact: true }).click();
const manager = (p: Page) => p.locator('header').first().getByRole('button', { name: 'Manager' }).click();

test('[PRJ-14] bringing back an earlier version does not throw away what was not saved yet', async ({ page: p }) => {
  await home(p);
  await p.getByRole('button', { name: 'Settings' }).click();
  await p.getByLabel('Save automatically').uncheck();
  await p.keyboard.press('Escape');
  await p.getByRole('button', { name: 'New project', exact: true }).click();
  await p.waitForSelector('.tools');
  await put(p, [['3001', 4, 0, -24, 0]]);
  await focusView(p);
  await p.keyboard.press('Control+s');
  await expect.poll(() => dirty(p)).toBe(false);
  // three more bricks that are not saved by hand
  await put(p, [
    ['3001', 1, 100, -24, 0],
    ['3001', 2, 200, -24, 0],
    ['3001', 14, 300, -24, 0],
  ]);
  expect(await count(p)).toBe(4);
  expect(await dirty(p)).toBe(true);
  await more(p, 'Earlier versions');
  const restore = p.getByRole('dialog').getByRole('button', { name: 'Restore' });
  await expect(restore.first()).toBeVisible();
  await restore.first().click();
  await expect(p.locator('.toasts')).toContainText('The version you had is kept in the list');
  // the program says the version with four bricks is in the list, so one of the entries must bring it back
  const found: number[] = [];
  await expect(restore).toHaveCount(0);
  await more(p, 'Earlier versions');
  await expect(restore.first()).toBeVisible();
  const n = await restore.count();
  await p.keyboard.press('Escape');
  for (let i = 0; i < n; i++) {
    await more(p, 'Earlier versions');
    await expect(restore.first()).toBeVisible();
    // every restoring adds one entry in front, so the entries of the first look move down by one each time
    await restore.nth(2 * i).click();
    await expect(restore).toHaveCount(0);
    await p.waitForTimeout(300);
    found.push(await count(p));
  }
  expect(found, 'numbers of bricks in all kept versions').toContain(4);
});

test('[PRJ-15] a project renamed on the start screen keeps its new name when its build ends', async ({ page: p }) => {
  test.slow();
  await fresh(p);
  await p.getByRole('tab', { name: 'AI build' }).click();
  await p.getByLabel('Describe the model').fill('huge castle');
  await p.getByRole('button', { name: 'Build it' }).click();
  await expect(p.getByTestId('ai-progress')).toBeVisible();
  await p.getByRole('button', { name: 'All projects' }).click();
  await p.waitForSelector('.home');
  await act(p, 'Rename');
  await p.getByRole('dialog').getByRole('textbox').fill('Granny’s castle');
  await p.getByRole('dialog').getByRole('button', { name: 'Rename' }).click();
  await expect(cards(p).first()).toContainText('Granny’s castle');
  const running = await p.evaluate(() => (window as any).__app.app.state.project?.job?.state);
  expect(running, 'the build must still run at this moment, or the test shows nothing').toBe('running');
  await expect(p.locator('.toasts')).toContainText('is ready', { timeout: 150_000 });
  await p.reload();
  await p.waitForSelector('.home');
  await expect(cards(p)).toHaveCount(1);
  await expect(cards(p).first()).toContainText('Granny’s castle');
});

test('[PRJ-16] times in the project list are written correctly', async ({ page: p }) => {
  await fresh(p);
  await put(p, [['3001', 4, 0, -24, 0]]);
  await saved(p);
  await p.getByRole('button', { name: 'All projects' }).click();
  await p.waitForSelector('.home');
  for (const [hours, text] of [
    [3, '3 h ago'],
    [30, '1 day ago'],
    [75, '3 days ago'],
  ] as const) {
    await p.clock.setFixedTime(new Date(Date.now() + hours * 3_600_000));
    await p.reload();
    await p.waitForSelector('.home');
    await expect.soft(cards(p).first()).toContainText(text);
  }
});

test('[EDT-10] "Mirror a copy" never puts the copy into the original', async ({ page: p }) => {
  await fresh(p);
  const ids = await put(p, [
    ['3003', 1, -100, -24, 0],
    ['3001', 4, 0, -24, 0],
    ['3003', 1, 100, -24, 0],
  ]);
  await select(p, [ids[1]]);
  await p.getByRole('button', { name: 'Mirror a copy' }).click();
  await p.waitForTimeout(300);
  const at = (await bricks(p)).map(b => `${b.part} at ${b.m.slice(0, 3).join(' ')}`);
  expect(new Set(at).size, at.join('; ')).toBe(at.length);
});

test('[EDT-11] building symmetrically never puts two bricks into each other', async ({ page: p }) => {
  await fresh(p);
  await put(p, [['3003', 1, 0, -24, 400]]);
  await p.getByRole('button', { name: 'Build symmetrically' }).click();
  await p.getByRole('menuitem', { name: 'Mirror left and right' }).click();
  await p.getByLabel('Search parts').fill('brick 2 x 4');
  await p.getByRole('button', { name: 'Brick 2 x 4, part 3001' }).click();
  const v = (await p.locator('.gl').boundingBox())!;
  // look for a place where the brick is beside the middle, but reaches over it
  let placed = false;
  for (let k = 0; k < 40 && !placed; k++) {
    const x = v.x + v.width / 2 - 100 + k * 5,
      y = v.y + v.height * 0.55;
    await p.mouse.move(x, y);
    await p.waitForTimeout(120);
    const r = await p.evaluate(() => {
      const r = (window as any).__app.editor.result;
      return r && { x: r.m[0] as number, clash: !!r.clash };
    });
    if (r && !r.clash && Math.abs(r.x) > 5 && Math.abs(r.x) < 35) {
      await p.mouse.click(x, y);
      placed = true;
    }
  }
  expect(placed, 'a place over the middle was found').toBe(true);
  await p.waitForTimeout(400);
  const l = (await bricks(p)).filter(b => b.part === '3001');
  const text = l.map(b => `x ${b.m[0]}, y ${b.m[1]}, z ${b.m[2]}`).join(' and ');
  for (let i = 0; i < l.length; i++)
    for (let j = 0; j < i; j++) {
      const [a, b] = [l[i].m, l[j].m];
      const inside = Math.abs(a[0] - b[0]) < 79 && Math.abs(a[1] - b[1]) < 24 && Math.abs(a[2] - b[2]) < 39;
      expect(inside, `bricks 80 wide at ${text}`).toBe(false);
    }
});

test('[EDT-12] a copied motor with its control goes away with one undo', async ({ page: p }) => {
  await fresh(p);
  await load(p, 'red_supercar');
  const motor = await p.evaluate(() => {
    const m = (window as any).__app.model;
    return m.controls[0]?.brick as number;
  });
  expect(motor).toBeTruthy();
  const state = () =>
    p.evaluate(() => {
      const m = (window as any).__app.model;
      return `${m.bricks.size} parts, ${m.controls.length} controls`;
    });
  const before = await state();
  await focusView(p);
  await select(p, [motor]);
  await p.keyboard.press('Control+d');
  const v = (await p.locator('.gl').boundingBox())!;
  await p.mouse.move(v.x + v.width * 0.12, v.y + v.height * 0.85);
  await p.waitForTimeout(500);
  await p.mouse.click(v.x + v.width * 0.12, v.y + v.height * 0.85);
  await expect.poll(state).not.toBe(before);
  await p.keyboard.press('Escape');
  await undoes(p);
  expect(await state(), 'after one undo').toBe(before);
});

test('[MAN-09] an order for bricks of one colour leaves the others alone', async ({ page: p }) => {
  await fresh(p);
  await put(p, [
    ['3001', 4, 0, -24, 0],
    ['3001', 1, 100, -24, 0],
    ['3001', 14, 200, -24, 0],
    ['3001', 15, 300, -24, 0],
  ]);
  await manager(p);
  const colours = async () => (await bricks(p)).map(b => b.color).join();
  await ask(p, 'paint the red bricks green');
  expect.soft(await colours(), '"paint the red bricks green": red 4 becomes green 2, blue, yellow and white stay').toBe('2,1,14,15');
  await ask(p, 'undo');
  await ask(p, 'remove the red bricks');
  expect.soft(await colours(), '"remove the red bricks" must not paint blue, yellow and white bricks red').not.toBe('4,4,4,4');
});

test('[MAN-10] parts of the model are found by their Polish names', async ({ page: p }) => {
  await fresh(p);
  await load(p, 'red_supercar');
  await manager(p);
  expect(await ask(p, 'Where are the motors?')).toMatch(/Marked \d+ part/);
  expect.soft(await ask(p, 'Gdzie są silniki?')).toMatch(/Marked \d+ part/);
  expect.soft(await ask(p, 'Pokaż koła')).toMatch(/Marked \d+ part/);
});

test('[IOX-11] Polish letters of the project name stay in the exported files', async ({ page: p }) => {
  await fresh(p);
  await p.getByLabel('Project name').fill('Żółty dźwig');
  await p.getByLabel('Project name').press('Enter');
  await put(p, [['3001', 14, 0, -24, 0]]);
  await saved(p);
  const get = async (item: string | RegExp) => {
    const [d] = await Promise.all([p.waitForEvent('download'), more(p, item)]);
    return { name: d.suggestedFilename(), text: readFileSync(await d.path(), 'utf8') };
  };
  const a = await get('Export project');
  expect.soft(a.name).toBe('Żółty dźwig.brick');
  const b = await get(/ldr/);
  expect.soft(b.name).toBe('Żółty dźwig.ldr');
  expect.soft(b.text.split(/\r?\n/)[0], 'first line of the file: the name of the model').toBe('0 Żółty dźwig');
});

test('[CNT-06] a saving for a single part says "part", not "parts"', async ({ page: p }) => {
  await fresh(p);
  // one brick in a rare colour next to common ones
  await put(p, [
    ['3001', 4, 0, -24, 0],
    ['3001', 4, 100, -24, 0],
    ['3001', 216, 200, -24, 0],
  ]);
  await go(p, 'Manual');
  await part(p, 'Cost');
  await p.getByRole('button', { name: 'Find savings' }).click();
  const line = p.getByText(/^1 (visible|hidden) parts?$/);
  await expect(line.first()).toBeVisible();
  await expect(line.first()).toHaveText(/^1 (visible|hidden) part$/);
});

test('[CNT-07] Escape leaves a price as it was', async ({ page: p }) => {
  await fresh(p);
  await put(p, [['3001', 4, 0, -24, 0]]);
  await go(p, 'Manual');
  await part(p, 'Parts');
  const price = p.locator('button.price').first();
  const before = await price.innerText();
  await price.click();
  await p.getByLabel(/^Price of/).fill('99');
  await p.keyboard.press('Escape');
  await expect(price).toBeVisible();
  expect(await price.innerText()).toBe(before);
});

test('[PRJ-17] a search that is no longer on the screen does not hide projects', async ({ page: p }) => {
  test.slow();
  await home(p);
  for (const n of ['Alpha', 'Beta', 'Gamma', 'Delta', 'Tower']) {
    await p.getByRole('button', { name: 'New project', exact: true }).click();
    await p.waitForSelector('.tools');
    await p.getByLabel('Project name').fill(n);
    await p.getByLabel('Project name').press('Enter');
    await p.getByRole('button', { name: 'All projects' }).click();
    await p.waitForSelector('.home');
  }
  await p.getByLabel('Search projects').fill('Tower');
  await expect(cards(p)).toHaveCount(1);
  await act(p, 'Delete');
  await p.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(p.getByRole('dialog')).toHaveCount(0);
  await p.waitForTimeout(500);
  // either the field is still there and can be emptied, or the four other projects are shown
  if (await p.getByLabel('Search projects').count()) await p.getByLabel('Search projects').fill('');
  await expect(cards(p), 'four projects are left').toHaveCount(4);
});

test('[PRJ-18] a double click on "New project" makes one project', async ({ page: p }) => {
  await home(p);
  await p.getByRole('button', { name: 'New project', exact: true }).dblclick();
  await p.waitForSelector('.tools');
  await p.waitForTimeout(1000);
  await p.getByRole('button', { name: 'All projects' }).click();
  await p.waitForSelector('.home');
  await expect(cards(p)).toHaveCount(1);
});

test('[VEH-09] the arrow keys cannot push a motor beyond the speed the field allows', async ({ page: p }) => {
  await fresh(p);
  await load(p, 'red_supercar');
  await p.getByRole('tab', { name: 'Controls' }).click();
  const f = p.getByTestId('motor-row').first().locator('input.num').first();
  await f.fill('100');
  await f.press('Enter');
  await expect(f).toHaveValue('100');
  for (let i = 0; i < 3; i++) await f.press('ArrowUp');
  expect.soft(Number(await f.inputValue()), 'highest value is 100').toBeLessThanOrEqual(100);
  await f.fill('5');
  await f.press('Enter');
  for (let i = 0; i < 3; i++) await f.press('ArrowDown');
  expect.soft(Number(await f.inputValue()), 'lowest value is 5').toBeGreaterThanOrEqual(5);
});

test('[VIS-16] the mark around the chosen colour is not cut off', async ({ page: p }) => {
  await fresh(p);
  const palette = p.locator('.sw').first();
  const n = await palette.getByRole('button').count();
  expect(n).toBeGreaterThan(40);
  const cut: string[] = [];
  for (const i of [0, 5, 11]) {
    const b = palette.getByRole('button').nth(i);
    await b.click();
    await p.mouse.move(700, 400);
    await p.waitForTimeout(200);
    const r = await b.evaluate((e: Element) => {
      const ring = Math.max(0, ...[...getComputedStyle(e).boxShadow.matchAll(/0px 0px 0px (\d+(?:\.\d+)?)px/g)].map(m => +m[1]));
      let c = e.parentElement!;
      while (getComputedStyle(c).overflowY === 'visible') c = c.parentElement!;
      const a = e.getBoundingClientRect(),
        o = c.getBoundingClientRect();
      return {
        ring,
        top: a.top - o.top,
        left: a.left - o.left,
        right: o.left + c.clientWidth - a.right,
        name: e.getAttribute('aria-label'),
      };
    });
    expect(r.ring, 'there is a mark').toBeGreaterThan(0);
    for (const s of ['top', 'left', 'right'] as const)
      if (r[s] < r.ring - 0.5) cut.push(`${r.name}: ${s} ${r[s].toFixed(1)} px of room for a mark of ${r.ring} px`);
  }
  expect(cut).toEqual([]);
});

test('[VIS-17] the empty part of a slider does not stand out more than the filled part', async ({ page: p }) => {
  await fresh(p);
  await load(p, 'house');
  await go(p, 'Test lab');
  await expect(p.getByRole('button', { name: 'Run the test' })).toBeEnabled({ timeout: 60_000 });
  const s = p.locator('.labl input[type=range]').first();
  await s.fill('100');
  for (const theme of ['Dark', 'Light']) {
    if (theme === 'Light') await p.getByRole('button', { name: 'Light theme' }).click();
    await p.mouse.move(700, 600);
    await p.waitForTimeout(600);
    const png = (await s.screenshot({ animations: 'disabled' })).toString('base64');
    const c = await p.evaluate(async b64 => {
      const i = new Image();
      i.src = 'data:image/png;base64,' + b64;
      await i.decode();
      const k = document.createElement('canvas');
      k.width = i.width;
      k.height = i.height;
      const g = k.getContext('2d')!;
      g.drawImage(i, 0, 0);
      const lum = (x: number, y: number) => {
        const [r, gr, b] = [...g.getImageData(Math.round(x), Math.round(y), 1, 1).data].map(v => {
          const q = v / 255;
          return q <= 0.04045 ? q / 12.92 : ((q + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * gr + 0.0722 * b;
      };
      const con = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      const back = lum(i.width * 0.95, 1);
      return { full: con(lum(i.width * 0.08, i.height / 2), back), empty: con(lum(i.width * 0.92, i.height / 2), back) };
    }, png);
    expect
      .soft(c.empty, `${theme} theme: contrast of the empty part ${c.empty.toFixed(1)}, of the filled part ${c.full.toFixed(1)}`)
      .toBeLessThanOrEqual(c.full);
  }
});

test('[EDT-13] the joint slider belongs to the chosen joint, not to the one before', async ({ page: p }) => {
  await fresh(p);
  await load(p, 'excavator');
  // two parts that turn on two different joints
  const two = await p.evaluate(() => {
    const e = (window as any).__app.editor,
      found: { id: number; p: number[] }[] = [];
    for (const id of (window as any).__app.model.bricks.keys()) {
      e.select([id]);
      const h = e.hinge();
      if (h && !found.some(f => Math.hypot(...f.p.map((v, i) => v - h.p[i])) < 30)) found.push({ id, p: h.p });
      if (found.length === 2) break;
    }
    return found.map(f => f.id);
  });
  expect(two.length, 'two joints were found').toBe(2);
  const turn = p.getByLabel('Turn', { exact: true }).and(p.locator('input[type=range]'));
  await select(p, [two[0]]);
  await expect(turn).toHaveValue('0');
  await turn.fill('90');
  await expect(turn).toHaveValue('90');
  await select(p, [two[1]]);
  await p.waitForTimeout(300);
  await expect.soft(turn, 'a joint that was never turned stands at 0').toHaveValue('0', { timeout: 2000 });
  await select(p, [two[0]]);
  await undoes(p);
  await p.waitForTimeout(300);
  await expect.soft(turn, 'after undo the joint stands at 0 again').toHaveValue('0', { timeout: 2000 });
});

test('[IOX-12] an exported project takes its own parts along, or says that it does not', async ({ page: p }) => {
  await fresh(p);
  await p.evaluate(() => (window as any).__app.app.set({ dialog: { kind: 'addpart' } }));
  await pickFile(
    p,
    () => p.getByRole('dialog').getByRole('button', { name: 'Choose files' }).click(),
    'block.dat',
    '0 Test Block\n0 BFC CERTIFY CCW\n1 16 0 24 0 20 0 0 0 -24 0 0 0 20 box5.dat\n1 16 0 24 0 20 0 0 0 1 0 0 0 20 rect.dat\n1 16 0 0 0 1 0 0 0 1 0 0 0 1 stud.dat\n',
  );
  await expect(p.locator('.toast')).toContainText('Added Test Block');
  await put(p, [
    ['my-block', 4, 0, -24, 0],
    ['3001', 1, 100, -24, 0],
  ]);
  await saved(p);
  const [d] = await Promise.all([p.waitForEvent('download'), more(p, 'Export project')]);
  const text = readFileSync(await d.path(), 'utf8');
  await p.waitForTimeout(800);
  // the message about the adding itself also speaks of "My parts" and must not count
  const said = (await p.locator('.toasts').innerText()).replace(/Added Test Block[^\n]*/g, '');
  const inside = /"custom":\s*\[\s*\{/.test(text);
  expect(text).toContain('my-block');
  expect(
    inside || /own part|my parts/i.test(said),
    `shape of the part in the file: ${inside}; the program said: ${said.replace(/\n/g, ' ')}`,
  ).toBe(true);
});
