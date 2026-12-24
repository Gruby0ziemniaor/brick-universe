/**
 * Does this package still fit the program? Compares documents, cases, tests, bugs and source, and writes TEST_CASES.md.
 * Usage: npm run qa -- check
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { HERE, PRIORITY, readJson, ROOT, SEVERITY, sourceFiles, sourceHash } from './lib.mjs';
import { bugs, isOpen, matches, state } from './report.mjs';

const DOCS = [
  'README.md',
  'AGENT_INSTRUCTIONS.md',
  'PROJECT_MAP.md',
  'TEST_PLAN.md',
  'TEST_CASES.md',
  'BUG_REPORT_TEMPLATE.md',
  'PERFORMANCE_TESTS.md',
  'SECURITY_CHECKLIST.md',
  'TEST_RESULTS.md',
  'RUN_TESTS.md',
];
const posix = f => relative(ROOT, f).split(sep).join('/');

export function writeCases() {
  const { areas, cases } = readJson(join(HERE, 'cases.json'));
  const o = [
    '# Test cases',
    '',
    '> Written from `cases.json` by `npm run qa -- check`. Change the cases there.',
    '',
    `${cases.length} cases: ${PRIORITY.map(p => `${cases.filter(c => c.priority === p).length} ${p}`).join(', ')}. ${cases.filter(c => c.auto).length} run automatically, ${cases.filter(c => !c.auto).length} are done by hand.`,
    '',
    'One case: `npm run qa -- run PHY-03`. One area: `npm run qa -- run physics`. The present result of each case is in [TEST_RESULTS.md](TEST_RESULTS.md).',
    '',
    'Tests named `[ABC-01]` belong to the tester (`AI_TESTER/tests/`, `AI_TESTER/scripts/`); `unit:`, `e2e:`, `web:` and `desktop:` are tests of the developer in `tests/`.',
    '',
  ];
  for (const [a, name] of Object.entries(areas)) {
    o.push(`## ${name} (\`${a}\`)`, '');
    for (const c of cases.filter(c => c.area === a)) {
      o.push(`### ${c.id} ${c.title}`, '', `Priority **${c.priority}**, ${c.kind}.${c.needs ? ` Needs: ${c.needs}.` : ''}`, '');
      c.steps.forEach((s, i) => o.push(`${i + 1}. ${s}`));
      o.push(
        '',
        `Expected: ${c.expected}`,
        '',
        c.auto?.length ? `Automatic: ${c.auto.map(x => `\`${x}\``).join(', ')}` : `By hand: ${c.manual}`,
        '',
      );
    }
  }
  writeFileSync(join(HERE, 'TEST_CASES.md'), o.join('\n'));
}

export function check() {
  const bad = [];
  const { areas, cases, modules } = readJson(join(HERE, 'cases.json'));
  writeCases();
  // 1. cases
  const ids = new Set();
  for (const c of cases) {
    if (ids.has(c.id)) bad.push(`${c.id} appears twice in cases.json`);
    ids.add(c.id);
    if (!areas[c.area]) bad.push(`${c.id}: unknown area ${c.area}`);
    if (!PRIORITY.includes(c.priority)) bad.push(`${c.id}: unknown priority`);
    if (c.auto && c.manual) bad.push(`${c.id}: done by hand and by tests at the same time`);
    if (!c.steps?.length || !c.expected || (!c.auto?.length && !c.manual))
      bad.push(`${c.id}: steps, expected result or way of testing is missing`);
  }
  // 2. every test that is named really exists, asked from the test programs themselves
  const node = (f, a) =>
    execFileSync(process.execPath, [join(ROOT, 'node_modules', f), ...a], {
      cwd: ROOT,
      encoding: 'utf8',
      maxBuffer: 5e7,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  const all = [];
  const listed = (suite, f) => {
    try {
      const l = f();
      if (!l.length) throw new Error('no tests found');
      all.push(...l.map(title => ({ suite, title })));
    } catch (e) {
      bad.push(`suite ${suite} cannot be listed: ${String(e.message).split('\n')[0]}`);
    }
  };
  const vitest = a => JSON.parse(node('vitest/vitest.mjs', ['list', ...a, '--json'])).map(t => t.name);
  const play = a => {
    const l = [],
      walk = s => {
        for (const x of s.specs ?? []) l.push(x.title);
        for (const q of s.suites ?? []) walk(q);
      };
    JSON.parse(node('@playwright/test/cli.js', ['test', ...a, '--list', '--reporter=json'])).suites.forEach(walk);
    return l;
  };
  listed('unit', () => vitest([]));
  listed('core', () => vitest(['-c', 'AI_TESTER/config/vitest.config.ts']));
  listed('ui', () => play(['-c', 'AI_TESTER/config/playwright.config.ts']));
  listed('e2e', () => play([]));
  listed('web', () => play(['-c', 'playwright.web.config.ts']));
  listed('desktop', () => play(['-c', 'playwright.desktop.config.ts']));
  for (const [s, f] of [
    ['security', 'security.mjs'],
    ['perf', 'perf.mjs'],
    ['types', 'qa.mjs'],
  ])
    for (const m of readFileSync(join(HERE, 'scripts', f), 'utf8').matchAll(/\b(SEC|PRF|TSC)-\d\d\b/g))
      all.push({ suite: s, title: `[${m[0]}]` });
  for (const c of cases) for (const a of c.auto ?? []) if (!all.some(t => matches(a, t))) bad.push(`${c.id}: there is no test "${a}"`);
  for (const t of all) {
    const id = /\[([A-Z]{3}-\d\d)\]/.exec(t.title)?.[1];
    if (id ? !ids.has(id) : !cases.some(c => c.auto?.some(a => !a.startsWith('[') && matches(a, t))))
      bad.push(`the ${t.suite} test "${t.title.slice(0, 90)}" belongs to no case`);
  }
  // 3. documents: files, cases, bugs and commands they name
  const qa = readFileSync(join(HERE, 'scripts/qa.mjs'), 'utf8');
  const commands = [...qa.slice(qa.indexOf('const COMMANDS')).matchAll(/^ {2}(?:async )?(\w+)(?:\(\)|:)/gm)].map(m => m[1]);
  const scripts = readJson(join(ROOT, 'package.json')).scripts;
  for (const d of [...DOCS, 'bugs/BUGS.md', 'bugs/HANDOFF.md']) {
    if (!existsSync(join(HERE, d))) {
      bad.push(`${d} is missing`);
      continue;
    }
    if (d === 'TEST_RESULTS.md' || d.startsWith('bugs/')) continue; // written by the scripts
    const t = readFileSync(join(HERE, d), 'utf8');
    for (const [, x] of t.matchAll(/\]\(([^)#]+)(?:#[^)]*)?\)/g))
      if (!/^https?:/.test(x) && !existsSync(join(HERE, x))) bad.push(`${d}: the link ${x} leads nowhere`);
    for (const [, x] of t.matchAll(/`([\w@./-]+(?:\.\w+|\/))(?::\d+)?`/g)) {
      if (!/[/.]/.test(x) || /^(\.\w+|https?|@)/.test(x) || (/^[a-z]+\.\w+$/i.test(x) === false && !x.includes('/'))) continue;
      if (
        /^(p|release)\//.test(x) ||
        x === 'regression.factor' ||
        x === 'window.__app' ||
        x.includes('xxx') ||
        /^(AI_TESTER\/)?results\/|^bugs\/evidence/.test(x)
      )
        // examples, and folders made by a run
        continue;
      if (![ROOT, HERE, join(HERE, 'bugs')].some(b => existsSync(join(b, x)))) bad.push(`${d}: ${x} does not exist`);
    }
    for (const [, x] of t.matchAll(/npm run qa -- (\w+)/g)) if (!commands.includes(x)) bad.push(`${d}: there is no command "${x}"`);
    for (const [, x] of t.matchAll(/npm run ([\w:]+)/g)) if (!scripts[x]) bad.push(`${d}: package.json has no script "${x}"`);
    for (const [x] of t.matchAll(
      /\b(?:MNU|PRJ|LIB|EDT|SNP|AIC|MAN|PHY|MEC|SUS|VEH|WLD|LAB|IOX|INS|CNT|SET|SFC|LNG|VIS|PRF|STB|SEC|DSK|WEB|TSC)-\d\d\b/g,
    ))
      if (!ids.has(x) && x !== 'PHY-11') bad.push(`${d}: there is no case ${x}`);
  }
  // 4. the map of the source
  for (const k of Object.keys(modules)) {
    if (!existsSync(join(ROOT, k))) bad.push(`cases.json, modules: ${k} does not exist any more`);
    for (const a of modules[k]) if (!areas[a]) bad.push(`cases.json, modules: ${k} names the unknown area ${a}`);
  }
  const lost = sourceFiles()
    .map(posix)
    .filter(f => !Object.keys(modules).some(k => f === k || f.startsWith(k + '/')));
  if (lost.length) bad.push(`no module in cases.json covers ${lost.slice(0, 8).join(', ')}`);
  const map = readFileSync(join(HERE, 'PROJECT_MAP.md'), 'utf8');
  for (const d of readdirSync(join(ROOT, 'src/core'), { withFileTypes: true }))
    if (d.isDirectory() && !map.includes(`src/core/${d.name}/`)) bad.push(`PROJECT_MAP.md does not mention src/core/${d.name}`);
  // 5. bugs
  for (const b of bugs()) {
    if (!SEVERITY.includes(b.severity)) bad.push(`${b.id}: unknown severity`);
    if (!['open', 'fixed', 'verified', 'reopened', 'rejected'].includes(b.status)) bad.push(`${b.id}: unknown status ${b.status}`);
    if (b.history.at(-1).status !== b.status) bad.push(`${b.id}: status and history do not agree`);
    if (b.status === 'verified' && b.history.at(-1).by !== 'tester') bad.push(`${b.id}: verified by somebody who is not the tester`);
    for (const c of b.cases) if (!ids.has(c)) bad.push(`${b.id}: there is no case ${c}`);
    for (const f of b.suspect) if (isOpen(b) && !existsSync(join(ROOT, f.split(':')[0]))) bad.push(`${b.id}: ${f} does not exist`);
    for (const f of b.evidence)
      if (/^AI_TESTER\/bugs/.test(f) && !existsSync(join(ROOT, f))) bad.push(`${b.id}: the evidence ${f} is gone`);
  }
  const report = readFileSync(join(HERE, 'TEST_RESULTS.md'), 'utf8');
  if (!report.includes(sourceHash())) bad.push('TEST_RESULTS.md belongs to an older source: run the tests again');
  const last = state().runs.at(-1);
  console.log(
    `${cases.length} cases, ${all.length} tests, ${DOCS.length} documents, ${sourceFiles().length} source files, ${bugs().length} bugs compared.${last ? ` Last run: ${last.time.slice(0, 16)}.` : ''}`,
  );
  for (const b of [...new Set(bad)]) console.log('  not in order: ' + b);
  console.log(bad.length ? `${new Set(bad).size} things do not fit together.` : 'Everything fits together.');
  return bad.length ? 1 : 0;
}
