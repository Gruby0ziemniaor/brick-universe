/** The whole program in Polish: no English text is left over, and the longer Polish words still fit. */
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { load } from '../../../tests/e2e/lib.ts';
import { PL } from '../../../src/app/i18n/pl.ts';
import { leftovers } from '../english.ts';
import { inspect } from './look.ts';

test.use({ locale: 'pl-PL' });
const OUT = 'AI_TESTER/results/screens';
mkdirSync(OUT, { recursive: true });

/** English texts that have a Polish one, without those that are the same word in both languages */
const words = new Set(PL.map(([, pl]) => pl));
const ENGLISH = new Set(PL.filter(([en, pl]) => en !== pl && !en.includes('{') && /[a-z]{2}/.test(en) && !words.has(en)).map(([en]) => en));
const texts = (p: Page) =>
  p.evaluate(() => {
    const out = new Set<string>();
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      const e = w.currentNode.parentElement!;
      const t = w.currentNode.textContent!.trim();
      if (t && !e.closest('script,style,noscript,[translate=no]')) out.add(t);
    }
    for (const e of document.querySelectorAll('[aria-label],[title],[placeholder],[alt]'))
      if (!e.closest('[translate=no]'))
        for (const a of ['aria-label', 'title', 'placeholder', 'alt']) if (e.getAttribute(a)) out.add(e.getAttribute(a)!.trim());
    return [...out];
  });
const nav = (p: Page, n: string) => p.locator('nav').getByRole('button', { name: n }).click();

test('[LNG-04] every screen is in Polish, and nothing is cut off or covered in a small window', async ({ page: p }) => {
  test.setTimeout(420_000);
  const errors: string[] = [];
  p.on('pageerror', e => errors.push(e.message));
  const left = new Set<string>(),
    bad = new Set<string>();
  let seen = 0;
  const look = async (screen: string) => {
    for (const [w, h] of [
      [1024, 700],
      [1366, 768],
    ]) {
      await p.setViewportSize({ width: w, height: h });
      await p.waitForTimeout(700);
      const l = await texts(p);
      seen += l.length;
      for (const t of l) if (ENGLISH.has(t) || leftovers(t).length) left.add(`${screen}: ${t}`);
      for (const f of (await inspect(p)).layout) if (!f.startsWith('wrong plural')) bad.add(`${screen} ${w}: ${f}`);
      await p.screenshot({ path: `${OUT}/pl-${screen}-${w}.png`, animations: 'disabled', timeout: 60_000 });
    }
  };
  await p.goto('/');
  await p.waitForSelector('.home');
  await look('start');
  await p.getByRole('button', { name: 'Ustawienia' }).first().click();
  const tabs = p.getByRole('dialog').getByRole('radio');
  await expect(tabs.first()).toBeVisible();
  await look('settings');
  await p.keyboard.press('Escape');
  await p.getByRole('button', { name: 'Nowy projekt', exact: true }).click();
  await p.waitForSelector('.tools');
  await look('empty');
  await load(p, 'offroad');
  await p.evaluate(() => {
    const a = (window as any).__app;
    a.editor.select([[...a.model.bricks.values()].find((b: any) => b.part === '32316' || b.part === '32524').id]);
  });
  await p.waitForTimeout(1500);
  await look('build');
  for (const t of ['AI buduje', 'Sterowanie', 'Kontrola', 'Kierownik']) {
    await p.getByRole('tab', { name: t }).click();
    await p.waitForTimeout(t === 'Kontrola' ? 4000 : 500);
    await look('panel-' + t.replace(/ /g, '-'));
  }
  await p.getByRole('tab', { name: 'Szczegóły' }).click();
  await p.getByTestId('explode').click();
  await expect(p.getByTestId('explode-panel')).toBeVisible();
  await p.waitForTimeout(3000);
  await look('exploded');
  await p.getByTestId('explode').click();
  await p.waitForTimeout(3000);
  await p.locator('header button').first().focus();
  const find = p.locator('header').getByRole('button', { name: /^Znajdź/ });
  await find.click();
  await p.getByRole('dialog').getByRole('textbox').first().fill('42115');
  await look('find-none');
  await p.getByTestId('elsewhere').getByRole('button').first().click();
  await expect(p.getByTestId('set')).toContainText('Lamborghini', { timeout: 20_000 });
  for (const [k, tab] of (await p.getByRole('dialog').getByRole('radio').all()).entries()) {
    await tab.click();
    await p.waitForTimeout(1200);
    await look('find-' + k);
  }
  await p.keyboard.press('Escape');
  await nav(p, 'Świat');
  await p.waitForSelector('[data-testid=hud]', { timeout: 90_000 });
  await p.waitForTimeout(3000);
  await look('world');
  await nav(p, 'Laboratorium');
  await p.waitForTimeout(6000);
  await look('lab');
  await p.getByRole('button', { name: 'Uruchom próbę' }).click();
  await expect(p.getByTestId('report')).toBeVisible({ timeout: 180_000 });
  await p.getByTestId('report').locator('summary').click();
  await p.waitForTimeout(1000);
  await look('lab-report');
  await nav(p, 'Instrukcja');
  await p.waitForTimeout(8000);
  await look('manual');
  expect(seen).toBeGreaterThan(2000);
  expect(errors).toEqual([]);
  expect.soft([...left], 'English texts on Polish screens').toEqual([]);
  expect([...bad]).toEqual([]);
});
