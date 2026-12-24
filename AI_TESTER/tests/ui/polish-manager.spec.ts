/** Every kind of question to the manager, asked in Polish: no English word may be left in an answer. */
import { expect, test } from '@playwright/test';
import { load } from '../../../tests/e2e/lib.ts';
import { leftovers } from '../english.ts';

test.use({ locale: 'pl-PL' });
const QUESTIONS = [
  'pomoc',
  'co dalej?',
  'ile klocków ma model?',
  'sprawdź model',
  'napraw problemy',
  'co można poprawić?',
  'ulepsz mój model',
  'czy model jest symetryczny?',
  'jaki jest rozkład masy?',
  'ile czasu zajmie budowa?',
  'zapamiętaj, że model ma mieć najwyżej 800 części i być czerwony',
  'jakie są wymagania?',
  'zapomnij o wymaganiach',
  'dlaczego nie jedzie?',
  'dlaczego zębatki się nie kręcą?',
  'jakie części są w modelu?',
  'pokaż silniki',
  'znajdź część: zębatka 24',
  'znajdź silnik',
  'zestaw 42115',
  'zestaw 42173',
  'zestaw 42998',
  'jakie są zestawy z koparką?',
  'pokaż szablony zawieszenia',
  'moje konstrukcje',
  'co tu pasuje?',
  'jak szybko jedzie?',
  'jaką ma siłę ciągu?',
  'czy podjedzie pod górę?',
  'jakie są przełożenia?',
  'czy to może latać?',
  'jak działa dyferencjał?',
  'jak wzmocnić konstrukcję?',
  'ile to kosztuje?',
  'jak zaoszczędzić?',
  'jak tym sterować?',
  'zrób instrukcję',
  'podsumuj projekt',
  'zrzuć to z 1 m',
  'pokaż słabe punkty',
  'rozbij go o ścianę z 5 m z prędkością 4 m/s',
  'przemaluj model na niebiesko',
  'cofnij',
];
test('[LNG-06] the manager answers every kind of question without an English word', async ({ page: p }) => {
  test.setTimeout(1_200_000);
  await p.goto('/');
  await p.getByRole('button', { name: 'Nowy projekt', exact: true }).click();
  await p.waitForSelector('.tools');
  await load(p, 'offroad');
  await p.locator('header').getByRole('button', { name: 'Kierownik' }).click();
  const box = p.getByLabel('Wiadomość do kierownika');
  const bad: string[] = [],
    short: string[] = [];
  for (const [k, q] of QUESTIONS.entries()) {
    // the conversation keeps its last 80 messages, so that counting them would stop there
    if (k % 25 === 24) await p.getByRole('button', { name: 'Wyczyść' }).click();
    if (!(await box.isVisible())) await p.locator('header').getByRole('button', { name: 'Kierownik' }).click();
    const n = await p.locator('.chat .msg').count();
    await box.fill(q);
    await box.press('Enter');
    await p.waitForFunction(n => document.querySelectorAll('.chat .msg').length >= n + 2 && !document.querySelector('.chat .spin'), n, {
      timeout: 450_000 /* a crash of 2,000 parts takes minutes when other tests run beside it */,
    });
    const t = await p.locator('.chat .msg').last().innerText();
    if (process.env.SHOW) console.log(`\n### ${q}\n${t}`);
    if (t.length < 15 || t.startsWith('Nie rozumiem')) short.push(`${q}: ${t}`);
    // names of official sets stay as they are, and so do the names of rare parts that the library finds
    for (const l of t.split('\n'))
      if (!/^\d{3,}(-\d)? /.test(l) && !(q.startsWith('znajdź') && / \([\w-]+\)$/.test(l)) && leftovers(l).length) bad.push(`${q}: ${l}`);
  }
  expect(short).toEqual([]);
  expect([...new Set(bad)]).toEqual([]);
});
