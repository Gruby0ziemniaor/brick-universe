import { bricks, count, expect, focusView, fresh, pickFile, put, saved, select, test } from './lib.ts';
test('take a part from the library, place it, stack another on its studs', async ({ page: p }) => {
  await fresh(p);
  await p.getByLabel('Search parts').fill('brick 2 x 4');
  await p.getByRole('button', { name: 'Brick 2 x 4, part 3001' }).click();
  const v = (await p.locator('.gl').boundingBox())!;
  const c = [v.x + v.width / 2, v.y + v.height / 2] as const;
  await p.mouse.move(c[0], c[1]);
  await p.waitForTimeout(300);
  await p.mouse.click(c[0], c[1]);
  await expect.poll(() => count(p)).toBe(1);
  await p.mouse.move(c[0], c[1] - 6);
  await p.waitForTimeout(400);
  await p.mouse.click(c[0], c[1] - 6);
  await expect.poll(() => count(p)).toBe(2);
  await p.keyboard.press('Escape');
  const b = await bricks(p);
  expect(b[0].m[1]).toBe(-24);
  expect(b[1].m[1]).toBe(-48);
  expect(b.every(x => x.part === '3001')).toBe(true);
  expect(
    await p.evaluate(() => {
      const e = (window as any).__app.editor;
      e.select([[...e.model.bricks.keys()][0]]);
      e.selectConnected();
      return e.st.state.selection.size;
    }),
  ).toBe(2);
});
test('undo and redo step through every change', async ({ page: p }) => {
  await fresh(p);
  await focusView(p);
  const [a, b] = await put(p, [
    ['3001', 4, 0, -24, 0],
    ['3003', 1, 100, -24, 0],
  ]);
  await select(p, [a]);
  await p.keyboard.press('PageUp');
  await p.keyboard.press('r');
  await p.keyboard.press('Delete');
  expect(await count(p)).toBe(1);
  for (let i = 0; i < 4; i++) await p.keyboard.press('Control+z');
  expect(await count(p)).toBe(0);
  for (let i = 0; i < 4; i++) await p.keyboard.press('Control+y');
  expect((await bricks(p)).map(x => x.id)).toEqual([b]);
  await p.keyboard.press('Control+z');
  const r = (await bricks(p)).find(x => x.id === a)!;
  expect(r.m[1]).toBe(-32);
  expect(Math.abs(r.m[3])).toBeLessThan(1e-6);
});
test('colour, copy, paste, duplicate, group, mirror, hide', async ({ page: p }) => {
  await fresh(p);
  await focusView(p);
  const ids = await put(p, [
    ['3001', 4, 0, -24, 0],
    ['3003', 1, 100, -24, 0],
  ]);
  await select(p, ids);
  await p.getByRole('button', { name: 'Yellow', exact: true }).click();
  expect((await bricks(p)).map(b => b.color)).toEqual([14, 14]);
  await p.getByRole('button', { name: 'Group', exact: true }).click();
  expect(new Set((await bricks(p)).map(b => b.g)).size).toBe(1);
  expect((await bricks(p))[0].g).toBeTruthy();
  await p.getByRole('button', { name: 'Ungroup', exact: true }).click();
  expect((await bricks(p))[0].g).toBeFalsy();
  await focusView(p);
  await select(p, ids);
  await p.keyboard.press('Control+d');
  const v = (await p.locator('.gl').boundingBox())!;
  await p.mouse.move(v.x + v.width * 0.7, v.y + v.height * 0.75);
  await p.waitForTimeout(400);
  await p.mouse.click(v.x + v.width * 0.7, v.y + v.height * 0.75);
  await expect.poll(() => count(p)).toBe(4);
  await p.keyboard.press('Escape');
  await select(p, [ids[0]]);
  await p.keyboard.press('Control+c');
  await p.keyboard.press('Control+v');
  await p.waitForTimeout(300);
  await p.mouse.move(v.x + v.width * 0.4, v.y + v.height * 0.8);
  await p.waitForTimeout(400);
  await p.mouse.click(v.x + v.width * 0.4, v.y + v.height * 0.8);
  await expect.poll(() => count(p)).toBe(5);
  await p.keyboard.press('Escape');
  await select(p, [ids[0]]);
  await p.keyboard.press('h');
  expect((await bricks(p)).filter(b => b.hide).length).toBe(1);
  await p.keyboard.press('Alt+h');
  expect((await bricks(p)).filter(b => b.hide).length).toBe(0);
  await select(p, ids);
  await p.keyboard.press('Control+x');
  expect(await count(p)).toBe(3);
  await p.keyboard.press('Control+a');
  expect(await p.evaluate(() => (window as any).__app.editor.st.state.selection.size)).toBe(3);
  await p.keyboard.press('Delete');
  expect(await count(p)).toBe(0);
});
test('building symmetrically adds the mirrored part', async ({ page: p }) => {
  await fresh(p);
  await put(p, [['3811', 2, 0, 0, 0]]);
  await p.getByRole('button', { name: 'Build symmetrically' }).click();
  await p.getByRole('menuitem', { name: 'Mirror left and right' }).click();
  await p.evaluate(async () => {
    const e = (window as any).__app.editor;
    await e.hold('3001');
    e.view('top');
  });
  await p.waitForTimeout(700);
  const v = (await p.locator('.gl').boundingBox())!;
  await p.mouse.move(v.x + v.width * 0.62, v.y + v.height / 2);
  await p.waitForTimeout(400);
  await p.mouse.click(v.x + v.width * 0.62, v.y + v.height / 2);
  await expect.poll(() => count(p)).toBe(3);
  const b = (await bricks(p)).filter(x => x.part === '3001');
  expect(Math.abs(b[0].m[0] + b[1].m[0]) < 0.01 || Math.abs(b[0].m[2] + b[1].m[2]) < 0.01).toBe(true);
});
test('all tools, views and panels can be used', async ({ page: p }) => {
  await fresh(p);
  await put(p, [['3001', 4, 0, -24, 0]]);
  await focusView(p);
  for (const k of ['v', 'p', 'e', 'i', 'm', '1', '2', '3', '4', '5', '6', 'f']) await p.keyboard.press(k);
  await p.keyboard.press('Escape');
  for (const n of ['3D', 'Front', 'Side', 'Top']) await p.getByRole('button', { name: n + ' view' }).click();
  await focusView(p);
  await p.keyboard.press('m');
  const v = (await p.locator('.gl').boundingBox())!;
  await p.evaluate(() => (window as any).__app.editor.frame(false));
  await p.waitForTimeout(700);
  await p.mouse.click(v.x + v.width / 2 - 30, v.y + v.height / 2);
  await p.waitForTimeout(200);
  await p.mouse.click(v.x + v.width / 2 + 30, v.y + v.height / 2 + 5);
  await p.waitForTimeout(200);
  await p.keyboard.press('Escape');
  const s = p.getByLabel('Search parts');
  await s.fill('gear 24');
  await expect(p.getByRole('button', { name: /part 3648b/ })).toBeVisible();
  await s.fill('zzzz');
  await expect(p.getByRole('button', { name: /, part / })).toHaveCount(0);
  await p.getByRole('button', { name: 'Clear search' }).click();
  for (const c of ['Plates', 'Motors', 'Wheels', 'Windows & doors']) {
    await p.getByRole('button', { name: c, exact: true }).click();
    await expect(p.getByRole('button', { name: /, part / }).first()).toBeVisible();
  }
  for (const t of ['AI build', 'Controls', 'Check', 'Manager', 'Details']) await p.getByRole('tab', { name: t }).click();
  await saved(p);
});
test('selected part: exact position and turning', async ({ page: p }) => {
  await fresh(p);
  const [a] = await put(p, [['3001', 4, 0, -24, 0]]);
  await select(p, [a]);
  await expect(p.getByText('Brick 2 x 4').first()).toBeVisible();
  const n = await p.locator('aside.r input.num, aside.r input[inputmode=decimal]').count();
  expect(n).toBeGreaterThan(2);
  await p.getByRole('button', { name: 'Up one plate' }).click();
  expect((await bricks(p))[0].m[1]).toBe(-32);
  await p.getByRole('button', { name: 'Down one plate' }).click();
  expect((await bricks(p))[0].m[1]).toBe(-24);
});
test('own part file is added and can be used after a restart', async ({ page: p }) => {
  await fresh(p);
  await p
    .getByLabel('Library category')
    .selectOption({ label: 'My parts' })
    .catch(() => {});
  await p.evaluate(() => (window as any).__app.app.set({ dialog: { kind: 'addpart' } }));
  const stud = (x: number, z: number) => `1 16 ${x} 0 ${z} 1 0 0 0 1 0 0 0 1 stud.dat\n`;
  await pickFile(
    p,
    () => p.getByRole('dialog').getByRole('button', { name: 'Choose files' }).click(),
    'block.dat',
    '0 Test Block\n0 BFC CERTIFY CCW\n1 16 0 24 0 20 0 0 0 -24 0 0 0 20 box5.dat\n1 16 0 24 0 20 0 0 0 1 0 0 0 20 rect.dat\n' +
      stud(-10, -10) +
      stud(10, 10) +
      stud(-10, 10) +
      stud(10, -10),
  );
  await expect(p.locator('.toast')).toContainText('Added Test Block');
  const [id] = await put(p, [['my-block', 4, 0, -24, 0]]);
  expect(id).toBeGreaterThan(0);
  await saved(p);
  await p.reload();
  await p.getByTestId('project-card').click();
  await p.waitForSelector('.tools');
  expect(await count(p)).toBe(1);
  expect(await p.evaluate(() => (window as any).__app.lib.get('my-block').con.length)).toBeGreaterThan(3);
});
