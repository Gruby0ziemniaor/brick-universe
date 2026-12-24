/** The engineers behind the AI in Polish: trials, decisions, compared designs and the whole explanation without an English word. */
import { expect, test, type Page } from '@playwright/test';
import { leftovers } from '../english.ts';

test.use({ locale: 'pl-PL' });

const MACHINES = [
  { say: 'supersamochód z trzybiegową skrzynią', mode: 'Inżynierski', trials: ['stand', 'drive', 'steer', 'gears'] },
  { say: 'Zbuduj mi dużą koparkę', mode: 'Ekstremalny detal', trials: ['stand', 'drive', 'arms'] },
];
const lines = async (p: Page, sel: string) => (await p.locator(sel).first().innerText()).split('\n').filter(l => l.trim());

for (const m of MACHINES)
  test(`[ENG-12] ${m.say}: trials, decisions and explanation are all in Polish`, async ({ page: p }) => {
    test.setTimeout(400_000);
    await p.goto('/');
    await p.getByRole('button', { name: 'Nowy projekt', exact: true }).click();
    await p.waitForSelector('.tools');
    await p.evaluate(() => {
      const a = (window as any).__app;
      a.model.setTechnic(true);
      a.app.set({ technic: true, settings: { ...a.app.state.settings, ask: false, tryOut: true } });
      a.app.state.project.job = undefined;
    });
    await p.getByRole('tab', { name: 'AI buduje' }).click();
    await p.getByTestId('modes').getByRole('radio', { name: m.mode }).click();
    await p.getByLabel('Opisz model').fill(m.say);
    await p.getByRole('button', { name: 'Zbuduj', exact: true }).click();
    await expect(p.getByTestId('study')).toBeVisible({ timeout: 300_000 });
    const bad: string[] = [];
    const look = async (where: string, sel: string) => {
      for (const l of await lines(p, sel)) {
        const w = leftovers(l);
        if (w.length) bad.push(`${where}: ${l.slice(0, 160)} -> ${w.join(', ')}`);
      }
    };
    const s = p.getByTestId('study');
    for (const t of m.trials) await expect(s.locator(`[data-trial=${t}]`)).toHaveCount(1);
    // every decision unfolded, with its reasons and what was compared
    for (const b of await s.locator('[data-agent] > button').all()) await b.click();
    expect(await s.locator('[data-agent] ul').count()).toBeGreaterThan(5);
    await look('study', '[data-testid=study]');

    await p.getByRole('button', { name: 'Jak to działa', exact: true }).click();
    const e = p.getByTestId('explanation');
    await expect(e.locator('[data-chapter=limits]')).toBeVisible({ timeout: 60_000 });
    await look('plain words', '[data-testid=explanation]');
    await e.getByRole('radio').nth(1).click();
    await expect(e).toContainText('N·cm');
    await look('with numbers', '[data-testid=explanation]');
    expect(await e.innerText()).not.toMatch(/NaN|undefined|\{\d\}/);
    expect(bad).toEqual([]);
  });
