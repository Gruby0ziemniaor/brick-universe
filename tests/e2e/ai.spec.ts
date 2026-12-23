import { build, bricks, count, expect, focusView, fresh, home, saved, test } from './lib.ts';
test('describe a model on the first page and get it built', async ({ page: p }) => {
  await home(p);
  await p.getByLabel('Describe a model').fill('small robot');
  await p.getByRole('button', { name: 'Build it' }).click();
  await p.waitForSelector('[data-testid=ai-progress]');
  await expect(p.getByText('Overlapping parts')).toBeVisible({ timeout: 80000 });
  expect(await count(p)).toBeGreaterThan(200);
  const overlap = p.locator('.kv span', { hasText: 'Overlapping parts' }).locator('xpath=following-sibling::span[1]');
  await expect(overlap).toHaveText('0');
  await saved(p);
});
test('change a finished model, make another version, undo', async ({ page: p }) => {
  await fresh(p);
  await build(p, 'tower with 4 floors');
  const a = await bricks(p);
  await p
    .getByRole('button', { name: 'Change this one' })
    .or(p.getByRole('radio', { name: 'Change this one' }))
    .first()
    .click();
  await p.getByLabel('Describe the model').fill('make it blue');
  await p.getByRole('button', { name: 'Change the model' }).click();
  await p.waitForFunction(
    () => {
      const a = (window as any).__app;
      return (
        a.app.state.project.job?.state === 'done' &&
        !a.editor.fx.busy &&
        [...a.model.bricks.values()].filter((b: any) => b.color === 1).length > 20
      );
    },
    null,
    { timeout: 80000 },
  );
  const blue = (l: { color: number }[]) => l.filter(b => b.color === 1).length;
  expect(blue(await bricks(p))).toBeGreaterThan(blue(a));
  await focusView(p);
  await p.keyboard.press('Control+z');
  await expect.poll(async () => blue(await bricks(p))).toBe(blue(a));
});
test('stop a build, reload the program and continue it', async ({ page: p }) => {
  await fresh(p);
  await p.getByRole('tab', { name: 'AI build' }).click();
  await p.getByLabel('Describe the model').fill('modern house with three floors');
  await p.getByRole('button', { name: 'Build it' }).click();
  await p.waitForTimeout(900);
  await p.getByRole('button', { name: 'Stop building' }).click();
  await expect(p.getByRole('button', { name: 'Continue building' })).toBeVisible();
  await saved(p);
  await p.reload();
  await p.waitForSelector('.home');
  await p.getByRole('button', { name: 'Continue building' }).click();
  await expect(p.getByText('Overlapping parts')).toBeVisible({ timeout: 90000 });
  expect(await count(p)).toBeGreaterThan(300);
});
test('a wish it cannot fulfil is answered honestly', async ({ page: p }) => {
  await fresh(p);
  await build(p, 'a flying supercar');
  await expect(p.locator('.note').first()).toBeVisible();
});
