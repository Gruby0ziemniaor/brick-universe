import { expect, fresh, put, select, test } from './lib.ts';

test('menus open right under their buttons', async ({ page: p }) => {
  await fresh(p);
  for (const name of ['Snap distance', 'Turning step', 'Build symmetrically', 'More']) {
    const button = p.getByRole('button', { name, exact: true }).first();
    await button.click();
    const menu = p.getByRole('menu');
    await expect(menu).toBeVisible();
    const b = (await button.boundingBox())!,
      m = (await menu.boundingBox())!;
    expect(Math.abs(m.y - (b.y + b.height)), name + ': below the button').toBeLessThan(8);
    expect(m.x, name + ': starts at or left of the button').toBeLessThanOrEqual(b.x + 2);
    expect(m.x + m.width, name + ': reaches the button').toBeGreaterThan(b.x);
    await button.click();
    await expect(menu, name + ': a second click closes it').toHaveCount(0);
  }
});

test('the bars over the model never cover each other', async ({ page: p }) => {
  await fresh(p);
  const parts: Parameters<typeof put>[1] = [
    ['3001', 4, 0, 0, 0],
    ['3001', 1, 0, -24, 0],
  ];
  await select(p, await put(p, parts));
  await expect(p.locator('.ctx')).toBeVisible();
  await expect(p.locator('.apart')).toBeVisible();
  for (const width of [1024, 1100, 1200, 1280, 1366, 1440, 1920]) {
    await p.setViewportSize({ width, height: 720 });
    const bad = () =>
      p.evaluate(() => {
        const at = (q: string) => document.querySelector(q)!.getBoundingClientRect();
        const bars = ['.tools', '.ctx', '.views', '.apart', '.status'];
        const view = at('.view');
        const out: string[] = [];
        bars.forEach((a, i) => {
          const r = at(a),
            e = document.querySelector(a)!;
          if (r.left < view.left - 1 || r.right > view.right + 1) out.push(a + ' leaves the view');
          if (a !== '.status' && e.scrollWidth > e.clientWidth + 1) out.push(a + ' is cut off');
          for (const b of bars.slice(i + 1)) {
            const s = at(b);
            if (r.left < s.right && s.left < r.right && r.top < s.bottom && s.top < r.bottom) out.push(`${a} covers ${b}`);
          }
        });
        return out;
      });
    await expect.poll(bad, { message: `window ${width} wide`, timeout: 5000 }).toEqual([]);
  }
});
