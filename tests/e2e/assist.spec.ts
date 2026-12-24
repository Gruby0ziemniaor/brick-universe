/** Help while building: what fits on a part, where a held part fits, groups as layers; and the suspension seen from inside. */
import { bricks, count, drive, expect, focusView, fresh, load, place, put, select, simulate, test } from './lib.ts';

const undo = (p: Parameters<typeof count>[0]) => p.evaluate(() => (window as any).__app.model.undoStack.length as number);

test('offers parts that fit on the selected one, shows where and adds them', async ({ page: p }) => {
  await fresh(p);
  const [beam] = await put(p, [['32316', 4, 0, 0, 0]]);
  await select(p, [beam]);
  const fits = p.getByTestId('fits');
  await expect(fits).toContainText('Pin holes 5');
  const pin = fits.locator('[data-part="2780"]');
  const ghost = () =>
    p.evaluate(() => {
      let n = 0;
      (window as any).__app.editor.engine.scene.traverse((o: any) => (n += o.visible && o.material?.transparent && o.isMesh ? 1 : 0));
      return n;
    });
  await expect(pin).toBeVisible();
  const before = await ghost();
  await pin.hover();
  await expect.poll(ghost).toBeGreaterThan(before);
  // looking at it changes nothing
  expect(await count(p)).toBe(1);
  const steps = await undo(p);
  await pin.click();
  expect(await count(p)).toBe(2);
  expect(await undo(p)).toBe(steps + 1);
  const links = await p.evaluate(() => {
    const a = (window as any).__app;
    return a.editor.index.connections([...a.editor.index.parts.values()].at(-1)).length as number;
  });
  expect(links).toBeGreaterThan(0);
  // the hole it sits in is taken now
  await select(p, [beam]);
  await expect(fits).toContainText('Pin holes 4');
  await focusView(p);
  await p.keyboard.press('Control+z');
  expect(await count(p)).toBe(1);
});

test('a held part shows where it fits', async ({ page: p }) => {
  await fresh(p);
  await put(p, [['3001', 4, 0, 0, 0]]);
  const hold = (id: string) => p.evaluate(id => (window as any).__app.editor.hold(id), id);
  const places = () => p.evaluate(() => (window as any).__app.editor.st.state.places as number);
  const box = (await p.locator('.gl canvas').boundingBox())!;
  const away = async () => {
    await p.mouse.move(box.x + 60, box.y + box.height - 120);
    await p.mouse.move(box.x + 64, box.y + box.height - 118);
  };
  await hold('3003');
  await away();
  await expect.poll(places).toBeGreaterThan(8);
  await expect(p.locator('.ctx')).toContainText('Green dots show where it fits.');
  await p.keyboard.press('Escape');
  await hold('2780');
  await away();
  await expect(p.locator('.ctx')).toContainText('Nothing in the model takes this part');
  expect(await places()).toBe(0);
});

test('groups work as layers', async ({ page: p }) => {
  await fresh(p);
  await load(p, 'offroad');
  const g = p.getByTestId('groups');
  const row = g.locator('.layer').last();
  const name = (await row.locator('.name span').innerText()).trim();
  const n = Number((await row.locator('.name b').innerText()).replace(/\D/g, ''));
  const all = await count(p);
  const hidden = async () => (await bricks(p)).filter(b => b.hide).length;
  await row.locator('.name').click();
  await expect(p.locator('.ctx')).toContainText(`${n.toLocaleString('en')} selected`);
  await select(p, []);
  await row.getByRole('button', { name: 'Hide' }).click();
  expect(await hidden()).toBe(n);
  await row.getByRole('button', { name: 'Show', exact: true }).click();
  expect(await hidden()).toBe(0);
  await row.getByRole('button', { name: 'Lock in place' }).click();
  expect((await bricks(p)).filter(b => b.lock).length).toBe(n);
  await row.getByRole('button', { name: 'Unlock' }).click();
  await row.getByRole('button', { name: 'More for this group' }).click();
  await p.getByRole('menuitem', { name: 'Show only this' }).click();
  expect(await hidden()).toBe(all - n);
  await focusView(p);
  await p.keyboard.press('Control+z');
  expect(await hidden()).toBe(0);
  await row.getByRole('button', { name: 'More for this group' }).click();
  await p.getByRole('menuitem', { name: 'Rename' }).click();
  await p.getByRole('dialog').getByRole('textbox').fill('Shell');
  await p.getByRole('dialog').getByRole('textbox').press('Enter');
  await expect(row).toContainText('Shell');
  await focusView(p);
  await p.keyboard.press('Control+z');
  await expect(row).toContainText(name);
});

test('the suspension can be watched while driving, with the bodywork taken off', async ({ page: p }) => {
  test.setTimeout(240_000);
  await drive(p, 'offroad');
  await place(p, 'Test ground');
  const s = p.getByTestId('springs');
  await expect(s.locator('[data-corner]')).toHaveCount(4);
  const mm = async () => {
    const o: Record<string, number> = {};
    for (const c of await s.locator('[data-corner]').all())
      o[(await c.getAttribute('data-corner'))!] = parseFloat(await c.locator('b').innerText());
    return o;
  };
  expect(Object.keys(await mm()).sort()).toEqual(['front-left', 'front-right', 'rear-left', 'rear-right']);
  // standing still the car rests on its springs; its rear is heavier
  await simulate(p, 1);
  const rest = await mm();
  for (const v of Object.values(rest)) expect(v).toBeGreaterThan(0.2);
  const drawn = () =>
    p.evaluate(() => {
      const a = (window as any).__app.world.arena;
      return a.construct.parts.filter((x: any) => !a.veiled.has(x.id)).length as number;
    });
  const all = await drawn();
  await p.getByRole('button', { name: 'Show only the mechanics' }).click();
  await expect.poll(drawn).toBeLessThan(all * 0.4);
  expect(await drawn()).toBeGreaterThan(150);
  // a new start keeps the view, and the whole model is still there to drive
  await place(p, 'Workshop');
  await expect.poll(drawn).toBeLessThan(all * 0.4);
  expect(await p.evaluate(() => (window as any).__app.world.arena.construct.parts.length)).toBe(all);
  await p.getByRole('button', { name: 'Put the bodywork back' }).click();
  await expect.poll(drawn).toBe(all);
});

test('the manager finds sets and constructions and tells what fits', async ({ page: p }) => {
  await fresh(p);
  const [beam] = await put(p, [['32316', 4, 0, 0, 0]]);
  await p.locator('header').first().getByRole('button', { name: 'Manager' }).click();
  const ask = async (t: string) => {
    const l = p.locator('.chat .msg');
    const n = await l.count();
    await p.getByLabel('Message to the manager').fill(t);
    await p.getByLabel('Message to the manager').press('Enter');
    await expect.poll(() => l.count(), { timeout: 30_000 }).toBeGreaterThanOrEqual(n + 2);
    await expect(p.locator('.chat .spin')).toHaveCount(0, { timeout: 30_000 });
    return l.last();
  };
  await expect(await ask('zestaw 42115')).toContainText('Lamborghini');
  await expect(await ask('zestaw 42173')).toContainText('Koenigsegg');
  await expect(await ask('zestaw 42998')).toContainText('No official set in the list matches');
  await select(p, []);
  await expect(await ask('co tu pasuje?')).toContainText('Select one part');
  await select(p, [beam]);
  await expect(await ask('co tu pasuje?')).toContainText('2780');
  const c = await ask('show me templates');
  await c
    .getByRole('button', { name: /^Take: / })
    .first()
    .click();
  await expect.poll(() => p.evaluate(() => (window as any).__app.editor.st.state.tool as string)).toBe('place');
});
