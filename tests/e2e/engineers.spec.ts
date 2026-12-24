/** The team of engineers behind the AI, as a person meets it: modes, trials, a conversation, the explanation, the gear lever. */
import type { Page } from '@playwright/test';
import { count, expect, fresh, test } from './lib.ts';

const ready = async (p: Page, tryOut: boolean) => {
  await fresh(p);
  await p.evaluate(tryOut => {
    const a = (window as any).__app;
    a.model.setTechnic(true);
    a.app.set({ technic: true, settings: { ...a.app.state.settings, ask: false, tryOut } });
  }, tryOut);
  await p.getByRole('tab', { name: 'AI build' }).click();
};
const job = (p: Page) =>
  p.evaluate(() => {
    const j = (window as any).__app.app.state.project.job;
    return j && { state: j.state, updated: j.updated, title: j.plan?.title, design: j.plan?.design, mode: j.plan?.mode, study: !!j.study };
  });
const say = async (p: Page, text: string | null, button = /^(Build it|Change the model)$/) => {
  const was = (await job(p))?.updated ?? 0;
  if (text) await p.getByLabel('Describe the model').fill(text);
  await p.getByRole('button', { name: button }).click();
  await expect.poll(async () => { const j = await job(p); return j?.state === 'done' && j.updated > was; }, { timeout: 120_000 }).toBe(true); // prettier-ignore
  return (await job(p))!;
};

test('a car with a gearbox is tried out before it is shown, and the panel tells what came of it', async ({ page: p }) => {
  test.setTimeout(240_000);
  await ready(p, true);
  const j = await say(p, 'supersamochód z trzybiegową skrzynią');
  expect(j.design).toMatchObject({ body: 'super', speeds: 3 });
  const s = p.getByTestId('study');
  await expect(s).toBeVisible();
  for (const id of ['stand', 'drive', 'steer', 'gears']) await expect(s.locator(`[data-trial=${id}]`)).toContainText('Passed');
  expect(await s.locator('[data-agent]').count()).toBeGreaterThan(5);

  await p.getByRole('button', { name: 'How it works' }).click();
  const e = p.getByTestId('explanation');
  await expect(e.locator('[data-chapter=gearbox]')).toBeVisible({ timeout: 30_000 });
  await expect(e.locator('[data-chapter=limits]')).toBeVisible();
  await expect(e).not.toContainText('N·cm');
  await e.getByRole('radio', { name: 'With numbers' }).click();
  await expect(e).toContainText('N·cm');
  await expect(e).not.toContainText(/NaN|undefined/);
  await p.keyboard.press('Escape');

  // one lever for the whole gearbox; the rings that follow it are not listed as levers
  await p.getByRole('tab', { name: 'Controls' }).click();
  await expect(p.getByText('One lever for 3 speeds')).toHaveCount(1);
  // a study belongs to the model it was made for: after a change by hand the panel says so
  await p.getByRole('tab', { name: 'AI build' }).click();
  await p.evaluate(() => {
    const m = (window as any).__app.model;
    m.remove([[...m.bricks.keys()].at(-1)]);
  });
  await expect(s).toContainText(/changed/i);
});

test('a conversation in Polish changes one machine step by step, and every version is kept', async ({ page: p }) => {
  test.setTimeout(240_000);
  await ready(p, false);
  expect((await say(p, 'Zrób mi terenówkę')).design).toMatchObject({ base: 'wheels', body: 'suv', drive: 'all' });
  const first = await count(p);
  await p.getByLabel('Describe the model').fill('Chcę, żeby miał skrętną tylną oś.');
  await expect(p.getByTestId('goes-on')).toContainText('everything else stays');
  expect((await say(p, null)).design).toMatchObject({ body: 'suv', drive: 'all', crab: true });
  await expect(p.getByTestId('kept')).toContainText('version 1');
  expect((await say(p, 'Dodaj mu skrzynię biegów')).design).toMatchObject({ body: 'suv', crab: true, speeds: 3 });
  const kept = await p.evaluate(() =>
    (window as any).__app.app.state.projects.map((x: any) => x.name).filter((n: string) => /\(version \d\)/.test(n)),
  );
  expect(kept.length).toBe(2);
  expect(await count(p)).toBeGreaterThan(first);
  // a new subject is not mistaken for a change
  await p.getByLabel('Describe the model').fill('Zbuduj most');
  await expect(p.getByTestId('goes-on')).toHaveCount(0);
});

test('the mode can be switched without losing the project', async ({ page: p }) => {
  test.setTimeout(240_000);
  await ready(p, false);
  const a = await say(p, 'terenówka z napędem na tył');
  expect(a).toMatchObject({ mode: 'engineering', design: { drive: 'rear' } });
  const id = await p.evaluate(() => (window as any).__app.app.state.project.id);
  const parts = await count(p);
  await p.getByTestId('modes').getByRole('radio', { name: 'Extreme detail' }).click();
  expect(await count(p)).toBe(parts);
  const b = await say(p, null, /Design the open machine again in this mode/);
  expect(b).toMatchObject({ mode: 'extreme', design: { body: 'suv', drive: 'rear', speeds: 3, crab: true } });
  expect(await p.evaluate(() => (window as any).__app.app.state.project.id)).toBe(id);
  await expect(p.getByRole('button', { name: /Design the open machine again/ })).toHaveCount(0);
  await p.getByTestId('modes').getByRole('radio', { name: 'Engineering' }).click();
  const c = await say(p, null, /Design the open machine again in this mode/);
  expect(c.design).toEqual(a.design);
});
