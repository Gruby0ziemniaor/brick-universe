import { drive, expect, focusView, fresh, go, place, simulate, state, test } from './lib.ts';
test('a car drives, steers and stops', async ({ page: p }) => {
  await drive(p, 'red_supercar');
  await place(p, 'Test ground');
  await focusView(p);
  const a = await state(p);
  await p.keyboard.down('KeyW');
  await simulate(p, 2.5);
  const b = await state(p);
  expect(b.speed).toBeGreaterThan(15);
  expect(Math.hypot(b.p[0] - a.p[0], b.p[2] - a.p[2])).toBeGreaterThan(15);
  await p.keyboard.up('KeyW');
  await simulate(p, 2.5);
  expect((await state(p)).speed).toBeLessThan(b.speed * 0.5);
  const h = () =>
    p.evaluate(() => {
      const r = (window as any).__app.world.arena.state().yaw;
      return r as number;
    });
  await place(p, 'Test ground');
  await focusView(p);
  const h0 = await h();
  await p.keyboard.down('KeyW');
  await p.keyboard.down('KeyA');
  await simulate(p, 1.6);
  await p.keyboard.up('KeyW');
  await p.keyboard.up('KeyA');
  expect(Math.abs((await h()) - h0)).toBeGreaterThan(0.15);
  expect((await state(p)).broken).toBe(0);
});
test('every place can be visited without the model breaking', async ({ page: p }) => {
  await drive(p, 'red_supercar');
  for (const n of [
    'Workshop',
    'Race track',
    'Town',
    'Test ground',
    'Off-road',
    'Mountain road',
    'Lake shore',
    'Industrial yard',
    'Quarry',
  ]) {
    await place(p, n);
    await simulate(p, 3);
    const s = await state(p);
    expect(s.up, n).toBeGreaterThan(0.75);
    expect(s.broken, n).toBe(0);
  }
});
test('cameras, pause, slow motion, map, repair and sound', async ({ page: p }) => {
  await drive(p, 'red_supercar');
  for (const c of ['Free', 'On board', 'Follow']) {
    await p.getByText(c, { exact: true }).click();
    await p.waitForTimeout(250);
  }
  await p.getByRole('button', { name: 'Pause' }).click();
  const t = () => p.evaluate(() => (window as any).__app.world.arena.sim.time as number);
  await p.waitForTimeout(200);
  const t0 = await t();
  await p.waitForTimeout(700);
  expect(await t()).toBeCloseTo(t0, 3);
  await p.getByRole('button', { name: 'Continue' }).click();
  await p.getByRole('button', { name: 'Slow motion' }).click();
  await simulate(p, 0.3);
  await p.getByRole('button', { name: 'Slow motion' }).click();
  const a = await state(p);
  await p.getByRole('button', { name: /^Map/ }).click({ position: { x: 30, y: 30 } });
  await simulate(p, 0.5);
  const b = await state(p);
  expect(Math.hypot(b.p[0] - a.p[0], b.p[2] - a.p[2])).toBeGreaterThan(50);
  await p.getByRole('button', { name: 'Repair and put upright' }).click();
  await simulate(p, 0.5);
  expect((await state(p)).up).toBeGreaterThan(0.8);
  await p.getByRole('button', { name: 'Sound off' }).click();
  await expect(p.getByRole('button', { name: 'Sound on' })).toBeVisible();
  await p.getByRole('button', { name: 'Put scenery back' }).click();
});
test('the on-screen stick drives the model', async ({ page: p }) => {
  await drive(p, 'red_supercar');
  await place(p, 'Test ground');
  const b = (await p.getByRole('slider', { name: 'Drive and steer' }).boundingBox())!;
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await p.mouse.down();
  await p.mouse.move(b.x + b.width / 2, b.y + 4, { steps: 4 });
  await simulate(p, 2);
  const s = await state(p);
  await p.mouse.up();
  expect(s.speed).toBeGreaterThan(10);
});
test('the crane lifts a crate with its hook', async ({ page: p }) => {
  await drive(p, 'crane');
  await place(p, 'Industrial yard');
  await simulate(p, 1);
  expect(await p.evaluate(() => (window as any).__app.world.hasHook)).toBe(true);
  // time stands still while a crate is put under the hook; hooking, lifting and letting go is done with the keys
  await focusView(p);
  await p.keyboard.press('KeyP');
  const kg = await p.evaluate(() => {
    const w = (window as any).__app.world;
    const n = w.nearest();
    const l = n.l;
    const c = w.arena.construct,
      part = c.parts.find((q: any) => q.id === n.part);
    const P = w.arena.sim.pose(c, part);
    const y = w.heightAt(P.p[0], P.p[2]);
    l.rb.setTranslation({ x: P.p[0], y: Math.max(y + 3, P.p[1] - l.eye[1] - 3), z: P.p[2] }, true);
    l.rb.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    l.rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
    (window as any).crate = l;
    return [l.mass, w.hookDistance()];
  });
  expect(kg[1]).toBeLessThan(5);
  await focusView(p);
  await p.keyboard.press('KeyH');
  await p.keyboard.press('KeyP');
  await simulate(p, 0.4);
  expect((await state(p)).carrying).toBeGreaterThan(0);
  const y = () => p.evaluate(() => (window as any).crate.rb.translation().y as number);
  const y0 = await y();
  await p.keyboard.down('KeyR');
  await simulate(p, 2.5);
  await p.keyboard.up('KeyR');
  const y1 = await y();
  expect(y1).toBeGreaterThan(y0 + 1);
  await p.keyboard.press('KeyH');
  await simulate(p, 1);
  expect((await state(p)).carrying).toBe(0);
  expect(await y()).toBeLessThan(y1);
});
test('the excavator moves its arm', async ({ page: p }) => {
  await drive(p, 'excavator');
  await place(p, 'Quarry');
  await focusView(p);
  const ang = () =>
    p.evaluate(
      () => (window as any).__app.world.arena.sim.motors((window as any).__app.world.arena.construct).map((m: any) => m.angle) as number[],
    );
  const a = await ang();
  await p.keyboard.down('KeyR');
  await simulate(p, 1.5);
  await p.keyboard.up('KeyR');
  await p.keyboard.down('KeyE');
  await simulate(p, 1.5);
  await p.keyboard.up('KeyE');
  const b = await ang();
  expect(b.filter((v, i) => Math.abs(v - a[i]) > 0.3).length).toBeGreaterThan(1);
  expect((await state(p)).broken).toBe(0);
});
test('a ship floats', async ({ page: p }) => {
  await drive(p, 'warship');
  await place(p, 'Lake shore');
  await simulate(p, 4);
  const s = await state(p);
  expect(s.up).toBeGreaterThan(0.9);
  expect(s.broken).toBe(0);
});
test('an empty project explains what to do', async ({ page: p }) => {
  await fresh(p);
  await go(p, 'World');
  await expect(p.getByText('There is nothing to drive yet')).toBeVisible({ timeout: 60000 });
  await p.getByRole('button', { name: 'Go to Build' }).click();
  await p.waitForSelector('.tools');
});
test('the mouse pulls the model along', async ({ page: p }) => {
  await drive(p, 'robot');
  await place(p, 'Test ground');
  await simulate(p, 0.6);
  const a = await state(p);
  const v = (await p.locator('.gl canvas').boundingBox())!;
  const at = await p.evaluate(() => {
    const w = (window as any).__app,
      s = w.world.arena.state();
    const q = w.engine.camera.position
      .clone()
      .set(...s.p)
      .project(w.engine.camera);
    return [(q.x + 1) / 2, (1 - q.y) / 2];
  });
  const x = v.x + at[0] * v.width,
    y = v.y + at[1] * v.height;
  await p.mouse.move(x, y);
  await p.mouse.down();
  expect(await p.evaluate(() => (window as any).__app.world.arena.holding)).toBe(true);
  await p.mouse.move(x + 160, y - 60, { steps: 5 });
  await simulate(p, 1.2);
  await p.mouse.up();
  const b = await state(p);
  expect(Math.hypot(b.p[0] - a.p[0], b.p[2] - a.p[2])).toBeGreaterThan(2);
});
test('the excavator pushes the gravel heap', async ({ page: p }) => {
  await drive(p, 'excavator');
  await place(p, 'Quarry');
  await simulate(p, 1);
  await focusView(p);
  const g = () =>
    p.evaluate(
      () =>
        (window as any).__app.world.grains.flatMap((g: any) =>
          g.bodies.map((b: any) => {
            const t = b.translation();
            return [t.x, t.z];
          }),
        ) as number[][],
    );
  const a = await g();
  expect(a.length).toBeGreaterThan(30);
  await p.keyboard.down('KeyF');
  await simulate(p, 1.5);
  await p.keyboard.up('KeyF');
  await p.keyboard.down('KeyW');
  await simulate(p, 2);
  await p.keyboard.up('KeyW');
  const b = await g();
  expect(b.filter((q, i) => Math.hypot(q[0] - a[i][0], q[1] - a[i][1]) > 2).length).toBeGreaterThan(5);
});
for (const n of ['robot', 'tank'])
  test(`the ${n} drives, turns and swings its upper part`, async ({ page: p }) => {
    await drive(p, n);
    await place(p, 'Workshop');
    await simulate(p, 1);
    await focusView(p);
    const yaw = () => p.evaluate(() => (window as any).__app.world.arena.state().yaw as number),
      slew = () =>
        p.evaluate(() => (window as any).__app.world.arena.sim.motors((window as any).__app.world.arena.construct)[2].angle as number);
    const a = await state(p);
    await p.keyboard.down('KeyW');
    await simulate(p, 1.5);
    await p.keyboard.up('KeyW');
    const b = await state(p);
    expect(Math.hypot(b.p[0] - a.p[0], b.p[2] - a.p[2])).toBeGreaterThan(15);
    const y0 = await yaw();
    await p.keyboard.down('KeyA');
    await simulate(p, 1.5);
    await p.keyboard.up('KeyA');
    expect(Math.abs((await yaw()) - y0)).toBeGreaterThan(0.15);
    const s0 = await slew();
    await p.keyboard.down('KeyE');
    await simulate(p, 1);
    await p.keyboard.up('KeyE');
    expect(Math.abs((await slew()) - s0)).toBeGreaterThan(1);
    const c = await state(p);
    expect(c.broken).toBe(0);
    expect(c.up).toBeGreaterThan(0.95);
  });
