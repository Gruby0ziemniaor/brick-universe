import type { Page } from '@playwright/test';
import { bricks, expect, fresh, load, saved, test } from './lib.ts';

const state = (p: Page) =>
  p.evaluate(() => JSON.stringify([...(window as any).__app.model.bricks.values()].map((b: any) => [b.id, b.part, b.color, b.m])));
test('describes a model, shows an improvement beside the original and changes it only when told to', async ({ page: p }) => {
  test.setTimeout(150_000);
  await fresh(p);
  await load(p, 'red_supercar');
  await p.getByRole('tab', { name: 'Check' }).click();
  const about = p.getByTestId('insight');
  await expect(about.getByText('Building time, estimate')).toBeVisible({ timeout: 60_000 });
  await expect(about.getByText(/Front wheels \d+%, rear wheels \d+%/)).toBeVisible();
  const was = await state(p);
  const n = (await bricks(p)).length;
  const box = p.getByTestId('improve');
  await box.getByRole('button', { name: 'Suggest improvements' }).click();
  const card = box.locator('.better').filter({ hasText: /short ones/ });
  await expect(card).toBeVisible({ timeout: 90_000 });
  expect(await state(p)).toBe(was);

  // side by side, both ways, without touching the model
  await card.locator('.head').click();
  const row = p.getByTestId('compare').getByRole('row', { name: /^Parts/ });
  const num = async (i: number) => Number((await row.getByRole('cell').nth(i).innerText()).replace(/\D/g, ''));
  expect(await num(1)).toBe(n);
  const less = await num(2);
  expect(less).toBeLessThan(n);
  await card.getByRole('radio', { name: 'Original' }).click();
  await card.getByRole('radio', { name: 'Improved' }).click();
  await card.getByRole('button', { name: 'Keep the original' }).click();
  expect(await state(p)).toBe(was);

  // accepted: one step, and one step back
  await card.locator('.head').click();
  await card.getByRole('button', { name: 'Use this change' }).click();
  await expect.poll(async () => (await bricks(p)).length).toBe(less);
  await p.keyboard.press('Control+z');
  await expect.poll(async () => (await bricks(p)).length).toBe(n);
  expect(JSON.parse(await state(p)).length).toBe(JSON.parse(was).length);
});
test('keeps requirements with the project and measures them', async ({ page: p }) => {
  test.setTimeout(120_000);
  await fresh(p);
  await load(p, 'red_supercar');
  await p.getByRole('tab', { name: 'Check' }).click();
  const box = p.getByTestId('requirements');
  const n = (await bricks(p)).length;
  const add = async (t: string) => {
    await box.getByRole('textbox').fill(t);
    await p.keyboard.press('Enter');
  };
  await add(`at most ${n - 1} parts`);
  await expect(box.getByText(/Not met/)).toBeVisible({ timeout: 60_000 });
  await add('at most 9000 parts');
  await expect(box.getByText(/Not met/)).toHaveCount(0);
  await add('it is a birthday present');
  await expect(box.getByText('it is a birthday present')).toBeVisible();
  // they are still there after the program was closed
  await saved(p);
  await p.reload();
  await p.getByTestId('project-card').first().click();
  await p.waitForSelector('.tools');
  await p.getByRole('tab', { name: 'Check' }).click();
  await expect(box.getByRole('button', { name: 'Forget this' })).toHaveCount(2);
  await box.getByRole('button', { name: 'Forget this' }).first().click();
  await expect(box.getByRole('button', { name: 'Forget this' })).toHaveCount(1);
});
