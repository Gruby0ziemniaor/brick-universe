/** Attacks a harmless test copy of the program with prepared files and text. */
import { count, expect, fresh, go, home, pickFile, saved, test } from '../../../tests/e2e/lib.ts';

const EVIL = '<img src=x onerror="window.__evil=(window.__evil||0)+1"><script>window.__evil=9</script>';
const evil = (p: any) => p.evaluate(() => (window as any).__evil);

test('[SEC-01] the program contacts no other computer while it is used', async ({ page: p }) => {
  const out: string[] = [];
  p.on('request', r => {
    if (!/^(http:\/\/localhost:4173\/|data:|blob:)/.test(r.url())) out.push(r.url());
  });
  await fresh(p);
  await p.getByLabel('Search parts').fill('gear');
  await p.locator('header').getByRole('button', { name: 'Manager' }).click();
  await p.getByLabel('Message to the manager').fill('build a small house');
  await p.keyboard.press('Enter');
  for (const s of ['World', 'Test lab', 'Manual', 'Build'] as const) {
    await go(p, s);
    await p.waitForTimeout(700);
  }
  expect(out).toEqual([]);
});

test('[SEC-02] code hidden in a project file is shown as text and never runs', async ({ page: p }) => {
  await home(p);
  const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const file = {
    format: 'brick-universe-project',
    version: 1,
    id: '"><script>',
    name: EVIL,
    folder: EVIL,
    notes: EVIL,
    model: {
      bricks: [
        { id: 1, part: '3001', color: 4, m: [0, -24, 0, ...I], g: 1 },
        { id: 2, part: EVIL, color: 4, m: [0, -48, 0, ...I] },
        { id: 3, part: '99499', color: 4, m: [200, -24, 0, ...I] },
      ],
      groups: [{ id: 1, name: EVIL }],
      controls: [{ brick: 3, name: EVIL, mode: 'speed', speed: 1, pos: 'drive' }],
      nextId: 4,
    },
    chat: [{ role: 'assistant', text: EVIL }],
    job: { state: 'done', text: EVIL, log: [EVIL], notes: [EVIL] },
    reports: [{ id: 'x', title: EVIL, headline: EVIL }],
  };
  await pickFile(p, () => p.getByRole('button', { name: 'Import' }).click(), 'evil.brick', JSON.stringify(file));
  await p.waitForSelector('.tools');
  for (const tab of ['AI build', 'Controls', 'Check', 'Manager', 'Details']) {
    await p.getByRole('tab', { name: tab }).click();
    await p.waitForTimeout(250);
  }
  for (const s of ['World', 'Test lab', 'Manual', 'Build'] as const) {
    await go(p, s);
    await p.waitForTimeout(900);
    expect(await evil(p), `after opening ${s}`).toBeUndefined();
  }
  await saved(p);
  await p.getByRole('button', { name: 'All projects' }).click();
  await p.waitForTimeout(500);
  expect(await evil(p)).toBeUndefined();
});

test('[SEC-03] the page itself forbids foreign scripts, even if one got in', async ({ browser }) => {
  // its own page: this test provokes errors in the console on purpose
  const p = await (await browser.newContext()).newPage();
  await p.goto('http://localhost:4173/');
  await p.waitForSelector('.home', { timeout: 60_000 });
  const r = await p.evaluate(async () => {
    const s = document.createElement('script');
    s.textContent = 'window.__inline=1';
    document.body.append(s);
    // the test tool itself may run text as code until the first pause, the page may not: so pause first
    await new Promise(r => setTimeout(r, 50));
    let evalRan = false;
    try {
      evalRan = !!new Function('return 1')();
    } catch {
      /* forbidden, as it should be */
    }
    const net = await fetch('https://example.com/', { mode: 'no-cors' }).then(
      () => 'reached',
      () => 'blocked',
    );
    return { inline: (window as any).__inline, evalRan, net };
  });
  expect(r).toEqual({ inline: undefined, evalRan: false, net: 'blocked' });
  await p.context().close();
});

test('[SEC-04] the browser edition offers no field for secret keys and stores none', async ({ page: p }) => {
  await home(p);
  await p.getByRole('button', { name: 'Settings' }).click();
  await p.getByRole('dialog').getByText('Online services', { exact: true }).click();
  await expect(p.getByRole('dialog').locator('input[type=password]')).toHaveCount(0);
  const all = await p.evaluate(async () => {
    const out = [JSON.stringify(localStorage)];
    for (const d of await indexedDB.databases()) {
      const db = await new Promise<IDBDatabase>(ok => (indexedDB.open(d.name!).onsuccess = e => ok((e.target as any).result)));
      for (const s of db.objectStoreNames)
        out.push(
          await new Promise<string>(
            ok => (db.transaction(s).objectStore(s).getAll().onsuccess = e => ok(JSON.stringify((e.target as any).result))),
          ),
        );
      db.close();
    }
    return out.join('\n');
  });
  expect(all).not.toMatch(/sk-ant-|api[_-]?key"\s*:\s*"[^"]{8}/i);
});

test('[SEC-05] a prepared LDraw file cannot freeze the program', async ({ page: p }) => {
  await home(p);
  const l: string[] = [];
  for (let i = 0; i < 26; i++) l.push(`0 FILE f${i}.ldr`, ...[0, 1].map(() => `1 16 0 0 0 1 0 0 0 1 0 0 0 1 f${i + 1}.ldr`));
  l.push('0 FILE f26.ldr', '1 4 0 0 0 1 0 0 0 1 0 0 0 1 nosuchpart.dat');
  await pickFile(p, () => p.getByRole('button', { name: 'Import' }).click(), 'bomb.ldr', l.join('\n'));
  // the page must answer within ten seconds
  const answered = await Promise.race([p.evaluate(() => true), new Promise<false>(r => setTimeout(() => r(false), 10_000))]);
  if (!answered) await p.context().browser()!.close(); // a frozen page cannot be closed politely
  expect(answered, 'the page answers after opening the file').toBe(true);
  expect(await count(p).catch(() => 0)).toBeLessThan(250_000);
});
