/** The window that finds official sets, real vehicles and constructions to use again. */
import { count, expect, focusView, fresh, home, saved, test } from './lib.ts';

test('finds a set, lays its parts out and compares it with the model', async ({ page }) => {
  await home(page);
  await page.getByLabel('Describe a model').fill('42115');
  await page
    .getByTestId('known')
    .getByRole('button', { name: /Lamborghini/ })
    .click();
  const set = page.getByTestId('set');
  await expect(set).toContainText('42115');
  await expect(set).toContainText('3,682 of 3,696 parts are in this program.');
  // the model that comes with the program says how complete it is and who built it
  await expect(page.getByTestId('built')).toContainText(/3,6\d\d of the 3,696 parts of the set \(9\d%\)/);
  await expect(page.getByTestId('built')).toContainText('Jens Brühl');
  await expect(set).toContainText('They are not files of the LEGO Group');
  // the search takes Polish words too
  await page.getByLabel('Search', { exact: true }).fill('koparka 2005');
  await expect(set).toContainText('8419');
  await set.getByRole('button', { name: 'Lay out all parts' }).click();
  await expect(page.getByLabel('Project name')).toHaveValue(/^Parts of 8419 /);
  await expect.poll(() => count(page)).toBeGreaterThan(250);
  // the parts laid out are exactly those of the set
  await page.getByRole('button', { name: 'Find sets, vehicles and constructions' }).click();
  await page.getByRole('radio', { name: 'Official sets' }).click();
  await page.getByLabel('Search', { exact: true }).fill('8419');
  await set.getByRole('button', { name: 'Compare with my model' }).click();
  const total = await count(page);
  await expect(page.getByTestId('match')).toContainText(`Of the ${total} parts in your model, this set has ${total} in the right colour`);
});

test('a number typed among the constructions leads to the set', async ({ page }) => {
  await fresh(page);
  await page.getByRole('button', { name: 'Find sets, vehicles and constructions' }).click();
  await page.getByLabel('Search', { exact: true }).fill('42115');
  await expect(page.getByRole('dialog')).toContainText('No construction matches.');
  await page
    .getByTestId('elsewhere')
    .getByRole('button', { name: /^Official sets/ })
    .click();
  await expect(page.getByTestId('set')).toContainText('42115');
});

test('says when a set is not in the list', async ({ page }) => {
  await home(page);
  await page.getByRole('button', { name: 'Official sets' }).click();
  await page.getByLabel('Search', { exact: true }).fill('42998');
  await expect(page.getByRole('dialog')).toContainText('No set in the list matches.');
  await expect(page.getByTestId('set')).toHaveCount(0);
});

test('shows a real vehicle with its dimensions and builds it in those proportions', async ({ page }) => {
  test.setTimeout(120_000);
  await home(page);
  await page.getByRole('button', { name: 'Real vehicles' }).click();
  await page.getByLabel('Search', { exact: true }).fill('maluch');
  const box = page.getByTestId('vehicle');
  await expect(box).toContainText('Fiat 126');
  await expect(box).toContainText('1,840 mm');
  await expect(box.getByRole('link', { name: 'Source of the dimensions' })).toHaveAttribute(
    'href',
    /^https:\/\/en\.wikipedia\.org\/wiki\//,
  );
  await box.getByRole('button', { name: 'Build it' }).click();
  await expect(page.getByText(/wheelbase 1840 mm/).first()).toBeVisible({ timeout: 60_000 });
  await expect.poll(() => count(page), { timeout: 90_000 }).toBeGreaterThan(800);
});

test('a construction goes from one project into another, with its motors', async ({ page }) => {
  test.setTimeout(120_000);
  await home(page);
  await page.getByRole('button', { name: 'Constructions', exact: true }).click();
  await page.getByLabel('Search', { exact: true }).fill('turning platform');
  await page.locator('.hit[data-id=platform]').click();
  const box = page.getByTestId('construction');
  await expect(box.locator('img')).toBeVisible();
  await box.getByRole('button', { name: 'Open as a new project' }).click();
  const state = () =>
    page.evaluate(() => {
      const m = (window as any).__app.model;
      return [m.bricks.size, m.groups.length, m.controls.length];
    });
  await expect.poll(state).toEqual([43, 2, 1]);
  // keep a copy of it under a name of one's own
  await saved(page);
  await focusView(page);
  await page.keyboard.press('Control+a');
  await page.getByRole('button', { name: 'Keep as a construction' }).click();
  await page.getByRole('textbox', { name: 'Name of the construction' }).fill('Moja obrotnica');
  await page.getByRole('button', { name: 'Save', exact: true }).last().click();
  await expect(page.getByText('Construction saved.')).toBeVisible();
  // and use it in a new project after a restart
  await page.reload();
  await fresh(page);
  await page.getByRole('button', { name: 'Find sets, vehicles and constructions' }).click();
  await page.getByRole('button', { name: 'Moja obrotnica' }).click();
  await box.getByRole('button', { name: 'Add to this model' }).click();
  await expect(page.getByText('Click where it should stand')).toBeVisible();
  const c = (await page.locator('canvas').first().boundingBox())!;
  await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
  await page.mouse.move(c.x + c.width / 2 + 10, c.y + c.height / 2 + 10);
  await page.waitForTimeout(300);
  await page.mouse.click(c.x + c.width / 2 + 10, c.y + c.height / 2 + 10);
  await expect.poll(state).toEqual([43, 2, 1]);
  await page.keyboard.press('Control+z');
  await expect.poll(state).toEqual([0, 0, 0]);
});

test('an element number picks the part in its colour', async ({ page }) => {
  await fresh(page);
  await page.getByLabel('Search parts').fill('300126');
  await page.getByTestId('element').getByRole('button').click();
  await expect.poll(() => page.evaluate(() => (window as any).__app.editor.st.state.part)).toBe('3001');
  expect(await page.evaluate(() => (window as any).__app.editor.st.state.color)).toBe(0);
});
