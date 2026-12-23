import type { Page } from '@playwright/test';
import { bricks, expect, fresh, load, test } from './lib.ts';
const ask = async (p: Page, t: string) => {
  const n = await p.locator('.chat .msg').count();
  await p.getByLabel('Message to the manager').fill(t);
  await p.keyboard.press('Enter');
  await p.waitForFunction(n => document.querySelectorAll('.chat .msg').length >= n + 2 && !document.querySelector('.chat .spin'), n, {
    timeout: 60000,
  });
  return p.locator('.chat .msg').last().innerText();
};
test('answers from the real model and changes it', async ({ page: p }) => {
  await fresh(p);
  await load(p, 'red_supercar');
  await p.getByRole('banner').or(p.locator('header')).first().getByRole('button', { name: 'Manager' }).click();
  const n = (await bricks(p)).length;
  expect((await ask(p, 'How is the project?')).replace(/[,\s]/g, '')).toContain(String(n));
  expect(await ask(p, 'How fast is it?')).toMatch(/km\/h|m\/s/);
  expect(await ask(p, 'ile to kosztuje?')).toMatch(/estimat/i);
  await ask(p, 'make it blue');
  expect((await bricks(p)).filter(b => b.color === 1).length).toBeGreaterThan(20);
  await ask(p, 'undo');
  expect((await bricks(p)).filter(b => b.color === 1).length).toBeLessThan(20);
  expect(await ask(p, 'florble the wug')).toMatch(/not|can/i);
});
