import { expect, test } from '@playwright/test';
import { bricks, load } from './lib.ts';
test.use({ locale: 'pl-PL' });

test('the program speaks Polish, asks about a vague wish and builds what was answered', async ({ page: p }) => {
  await p.goto('/');
  await p.getByLabel('Opisz model').fill('samochód');
  await p.keyboard.press('Enter');
  const card = p.getByTestId('ai-questions');
  await expect(card.getByText('Jaki samochód?')).toBeVisible();
  await expect(card.getByRole('radio', { name: 'Rodzinny' })).toHaveAttribute('aria-checked', 'true');
  // nothing is built before the answer
  expect(await p.evaluate(() => (window as any).__app.model.bricks.size)).toBe(0);
  await card.getByRole('radio', { name: 'Terenowy z zawieszeniem' }).click();
  await card.getByRole('radio', { name: 'Żółty' }).click();
  await card.getByRole('button', { name: 'Buduj z tymi odpowiedziami' }).click();
  await expect(p.getByText(/jest gotowy|jest gotowe|gotow/).first()).toBeVisible({ timeout: 90000 });
  const plan = await p.evaluate(() => (window as any).__app.app.state.project.job.plan);
  expect(plan).toMatchObject({ kind: 'car', style: 'suv', colors: { main: 14 } });
  expect(plan.features).toContain('independent');
  await expect(p.getByText('Napęd: wszystkie cztery koła, z dyferencjałem na każdej osi')).toBeVisible();
});
test('the language can be changed while the program runs', async ({ page: p }) => {
  await p.goto('/');
  await expect(p.getByLabel('Opisz model')).toBeVisible();
  await p.getByRole('button', { name: 'Ustawienia' }).first().click();
  await p
    .getByRole('radio', { name: 'English' })
    .or(p.getByRole('button', { name: 'English' }))
    .first()
    .click();
  await expect(p.getByRole('dialog').getByText('Appearance').or(p.getByText('Settings')).first()).toBeVisible();
  await p.reload();
  await expect(p.getByLabel('Describe a model')).toBeVisible();
});
test('the manager is told in Polish to remember, to find a cause, to improve and to take apart', async ({ page: p }) => {
  test.setTimeout(150_000);
  await p.goto('/');
  await p.getByRole('button', { name: 'Nowy projekt', exact: true }).click();
  await p.waitForSelector('.tools');
  await load(p, 'offroad');
  const before = JSON.stringify(await bricks(p));
  await p.locator('header').getByRole('button', { name: 'Kierownik' }).click();
  const ask = async (t: string) => {
    const n = await p.locator('.chat .msg').count();
    await p.getByLabel('Wiadomość do kierownika').fill(t);
    await p.keyboard.press('Enter');
    await p.waitForFunction(n => document.querySelectorAll('.chat .msg').length >= n + 2 && !document.querySelector('.chat .spin'), n, {
      timeout: 90_000,
    });
    return p.locator('.chat .msg').last().innerText();
  };
  expect(await ask('zapamiętaj, że ma ważyć najwyżej 100 g')).toMatch(/Zapisane[^]*Masa[^]*100 g[^]*Niespełnione/);
  expect(await ask('jakie są wymagania?')).toMatch(/100 g/);
  const answers = [await ask('dlaczego nie jedzie?'), await ask('jaki jest rozkład masy?'), await ask('co można poprawić?')];
  expect(answers[0]).toMatch(/silniki|sterowania/);
  expect(answers[1]).toMatch(/Koła przednie \d+%, tylne \d+%/);
  expect(answers[2]).toMatch(/Twój model się nie zmienił/);
  // no English is left in what the program says
  for (const a of answers) expect(a).not.toMatch(/\b(the|and|with|without|of|wheels|at rest)\b/i);
  await p.getByLabel('Wiadomość do kierownika').fill('pokaż tylko zawieszenie');
  await p.keyboard.press('Enter');
  await expect(p.getByTestId('explode-panel')).toBeVisible({ timeout: 60_000 });
  await expect(p.getByTestId('explode-panel').getByText('Przednie zawieszenie')).toBeVisible();
  expect(JSON.stringify(await bricks(p))).toBe(before);
});
