import { expect, fresh, go, load, test } from './lib.ts';
import type { Page } from '@playwright/test';

const state = (p: Page) =>
  p.evaluate(() => {
    const e = (window as any).__app.editor,
      s = e.exploded.st.state;
    return {
      open: s.open as boolean,
      t: s.t as number,
      spread: s.spread as number,
      list: s.list.map((a: any) => a.name) as string[],
      drawn: e.exploded.layer.entries.size as number,
      model: e.layer.root.visible as boolean,
    };
  });
const doc = (p: Page) =>
  p.evaluate(() => JSON.stringify([...(window as any).__app.model.bricks.values()].map((b: any) => [b.id, b.part, b.color, b.m, b.hide])));
type State = Awaited<ReturnType<typeof state>>;
const until = (p: Page, f: (s: State) => boolean) => expect.poll(async () => f(await state(p)), { timeout: 60000 }).toBe(true);
const APART = (s: State) => s.t === 1,
  CLOSED = (s: State) => !s.open;

test('ROZŁÓŻ KONSTRUKCJĘ takes a car apart and one click puts it back, unchanged', async ({ page }) => {
  await fresh(page);
  await expect(page.getByTestId('explode')).toHaveCount(0); // nothing to take apart yet
  await load(page, 'offroad');
  const before = await doc(page);
  const b = page.getByRole('button', { name: 'ROZŁÓŻ KONSTRUKCJĘ', exact: true });
  await b.click();
  // it moves gradually
  await until(page, s => s.t > 0.1);
  expect((await state(page)).model).toBe(false);
  await until(page, APART);
  const s = await state(page);
  expect(s.list).toEqual(
    expect.arrayContaining(['Chassis', 'Front suspension', 'Rear suspension', 'Engine', 'Steering', 'Cabin and roof']),
  );
  expect(s.drawn).toBe(1957);
  await expect(page.locator('.asm li')).toHaveCount(15);
  await expect(page.locator('.asm-labels span', { hasText: 'Front suspension' })).toHaveCSS('opacity', '1');
  await page.getByRole('button', { name: 'ZŁÓŻ KONSTRUKCJĘ', exact: true }).click();
  await until(page, CLOSED);
  expect((await state(page)).model).toBe(true);
  expect(await doc(page)).toBe(before);
});

test('assemblies can be chosen, hidden, left in place and pulled apart inside', async ({ page }) => {
  await fresh(page);
  await load(page, 'offroad');
  await page.getByTestId('explode').click();
  await until(page, APART);
  const row = (n: string) => page.locator('.asm li').filter({ has: page.getByRole('button', { name: new RegExp('^' + n) }) });
  // hide
  await row('Cabin and roof').getByRole('button', { name: 'Hide' }).click();
  await until(page, s => s.drawn === 1957 - 663);
  // a system: the rest turns faint
  await page.getByTestId('explode-panel').getByRole('button', { name: 'Steering', exact: true }).click();
  const chosen = await page.evaluate(() => [...(window as any).__app.editor.exploded.st.state.focus]);
  expect(chosen).toEqual(expect.arrayContaining(['steering', 'suspension-front', 'wheel-front-left']));
  await page.getByRole('button', { name: 'Show all', exact: true }).click();
  await until(page, s => s.drawn === 1957);
  // one alone, with an explanation
  await row('Engine')
    .getByRole('button', { name: /^Engine/ })
    .click();
  await expect(page.getByTestId('assembly-info')).toContainText('Turns electricity into rotation');
  await page.getByRole('button', { name: 'Only the chosen' }).click();
  const at = (k: string) => page.evaluate(k => (window as any).__app.editor.exploded.centre(k), k);
  await expect.poll(async () => page.evaluate(() => (window as any).__app.editor.exploded.st.state.fixed.size)).toBe(14);
  // the body glides back onto the car
  await expect
    .poll(() =>
      page.evaluate(() => {
        const e = (window as any).__app.editor.exploded,
          body = e.st.state.list.find((x: any) => x.key === 'body');
        return Math.abs(body.centre[1] - e.centre('body')[1]);
      }),
    )
    .toBeLessThan(120);
  // space inside
  const wide = await at('engine');
  expect(wide).not.toBeNull();
  await page.getByLabel('Space between the parts inside').fill('100');
  await until(page, s => s.spread === 1);
  // the slider puts it anywhere between
  await page.getByLabel('Taken apart').fill('30');
  expect((await state(page)).t).toBeCloseTo(0.3, 5);
  await page.locator('.gl canvas').focus();
  await page.keyboard.press('Escape');
  await until(page, CLOSED);
});

test('a click in the picture chooses an assembly; keys that edit do nothing; leaving the screen ends it', async ({ page }) => {
  await fresh(page);
  await load(page, 'red_supercar');
  const before = await doc(page);
  await page.getByTestId('explode').click();
  await until(page, APART);
  await page.waitForTimeout(800); // the camera arrives
  const c = await page.evaluate(() => {
    const e = (window as any).__app.editor,
      p = e.project(e.exploded.centre('cabin')),
      r = e.engine.renderer.domElement.getBoundingClientRect();
    return { x: r.left + p.x, y: r.top + p.y };
  });
  await page.mouse.click(c.x, c.y);
  await expect.poll(() => page.evaluate(() => (window as any).__app.editor.exploded.st.state.focus.size)).toBe(1);
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Delete');
  expect(await doc(page)).toBe(before);
  await go(page, 'Test lab');
  await go(page, 'Build');
  const s = await state(page);
  expect(s.open).toBe(false);
  expect(s.model).toBe(true);
});
