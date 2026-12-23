/** A "monkey": hundreds of random clicks and keys. Nothing may throw, freeze or lose the program. */
import { count, expect, fresh, go, home, load, put, test } from '../../../tests/e2e/lib.ts';

const random = (seed: number) => () => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
};
for (const [id, screen, seed] of [
  ['STB-01', 'Build', 7],
  ['STB-02', 'Manual', 21],
  ['STB-03', 'Test lab', 33],
] as const)
  test(`[${id}] random use of the screen ${screen} (seed ${seed})`, async ({ page: p }) => {
    test.setTimeout(150_000);
    // questions are answered with no, except the program's own "leave without saving?", which would keep the page open
    p.on('dialog', d => void (d.type() === 'beforeunload' ? d.accept() : d.dismiss()));
    p.on('filechooser', () => {});
    await fresh(p);
    if (screen === 'Build')
      await put(p, [
        ['3001', 4, 0, -24, 0],
        ['3003', 1, 100, -24, 0],
      ]);
    else await load(p, 'house');
    if (screen !== 'Build') await go(p, screen);
    await p.waitForTimeout(1500);
    const R = random(seed);
    const log: string[] = [];
    const end = Date.now() + 60_000;
    for (let i = 0; i < 250 && Date.now() < end; i++) {
      if (R() < 0.6) {
        // any button on the screen except those that leave it for a file window or a download
        const l = p.locator('button:visible:not([disabled])');
        const n = await l.count();
        if (!n) continue;
        const b = l.nth(Math.floor(R() * n));
        const t = ((await b.getAttribute('aria-label').catch(() => '')) || (await b.innerText({ timeout: 1000 }).catch(() => ''))) ?? '';
        if (/import|export|save|pdf|excel|csv|download|all projects|world|own part/i.test(t)) continue;
        log.push('click ' + t.slice(0, 30));
        await b.click({ timeout: 700, noWaitAfter: true }).catch(() => {});
      } else if (R() < 0.6) {
        const [x, y] = [300 + R() * 800, 120 + R() * 650];
        log.push(`mouse ${x | 0},${y | 0}`);
        await p.mouse.click(x, y, { button: R() < 0.2 ? 'right' : 'left' });
      } else {
        const k = ['Escape', 'r', 'Delete', 'Control+z', 'Control+y', 'Tab', 'Enter', 'f', 'ArrowLeft', 'PageUp'][Math.floor(R() * 10)];
        log.push('key ' + k);
        await p.keyboard.press(k);
      }
    }
    test.info().annotations.push({ type: 'actions', description: `${log.length} actions; last ten: ${log.slice(-10).join(' | ')}` });
    expect(log.length, 'actions done').toBeGreaterThan(30); // how many fit into a minute depends on the computer
    for (let i = 0; i < 4; i++) await p.keyboard.press('Escape');
    // still alive: the page answers, the model can be read, and a restart opens normally
    expect(await count(p)).toBeGreaterThanOrEqual(0);
    await home(p);
    await expect(p.getByTestId('project-card').first()).toBeVisible();
  });
