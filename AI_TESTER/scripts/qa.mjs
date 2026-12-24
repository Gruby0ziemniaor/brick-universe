/**
 * The tester's one command. Every result comes from a test that really ran; results of an older source do not count.
 *   npm run qa -- help
 */
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import { basename, join, relative, resolve, sep } from 'node:path';
import {
  cases as allCases,
  HERE,
  newest,
  PRIORITY,
  RAW,
  readJson,
  ROOT,
  SEVERITY,
  sourceFiles,
  sourceHash,
  writeJson,
  writeRaw,
} from './lib.mjs';
import { BUGS, bugs, caseStatus, isOpen, saveBug, STATE, state, writeReport } from './report.mjs';
import { serve } from './serve.mjs';

const WIN = process.platform === 'win32';
const now = () => new Date().toISOString();
const say = (...a) => console.log(...a);
const version = () => readJson(join(ROOT, 'package.json')).version;
const args = process.argv.slice(2);
const cmd = args.shift() ?? 'help';
const flag = n => args.includes('--' + n);
const opt = n => {
  const i = args.indexOf('--' + n);
  return i < 0 ? undefined : args[i + 1];
};
const words = () => args.filter((a, i) => !a.startsWith('--') && !(args[i - 1]?.startsWith('--') && VALUES.includes(args[i - 1].slice(2))));
const VALUES = ['by', 'note', 'evidence', 'cases', 'areas', 'suites', 'app', 'every'];

/** runs a program and shows its output; the promise gives the exit code */
const bin = n => join(ROOT, 'node_modules', '.bin', n + (WIN ? '.cmd' : ''));
const run = (file, a, env = {}, quiet = false) =>
  new Promise(ok => {
    const p = spawn(file, a, {
      cwd: ROOT,
      env: { ...process.env, ...env },
      stdio: ['ignore', quiet ? 'ignore' : 'inherit', 'inherit'],
      shell: WIN && file.endsWith('.cmd'),
    });
    p.on('error', e => {
      say('  could not start ' + basename(file) + ': ' + e.message);
      ok(127);
    });
    p.on('close', ok);
  });
/** text as a regular expression; on Windows the shell would swallow some signs, so they become "any sign" */
const rx = t => t.replace(/[^A-Za-z0-9 ,-]/g, '.');

// ---- the suites ------------------------------------------------------------------------------------------------------------
const software = !process.env.GPU;
const cores = os.cpus().length;
const SUITES = {
  types: { minutes: 0.5, about: 'type check of the program and of the tests' },
  security: { minutes: 0.3, about: 'security checks of source and settings' },
  unit: { minutes: 1.5, about: "the developer's core tests" },
  core: { minutes: 5, about: "the tester's own core tests: physics, mechanics, files, AI" },
  ui: { minutes: 8, needs: 'dist', about: "the tester's own browser tests: features, visual, security, random use" },
  e2e: { minutes: 11, needs: 'dist', about: "the developer's browser tests" },
  web: { minutes: 2, needs: 'dist-web', about: 'web edition' },
  desktop: { minutes: 2, needs: 'dist', about: 'desktop program' },
  perf: { minutes: 5, needs: 'dist', about: 'speed, memory, leaks' },
};
const vitest = async (suite, config, only) => {
  const out = join(RAW, suite + '.json');
  rmSync(out, { force: true });
  const a = ['run', ...(config ? ['-c', config] : []), '--reporter=default', '--reporter=json', `--outputFile.json=${relative(ROOT, out)}`];
  if (only) a.push('-t', only.map(rx).join('|'));
  await run(bin('vitest'), a);
  const j = readJson(out, null);
  if (!j) return [];
  return j.testResults.flatMap(f =>
    f.assertionResults.length
      ? f.assertionResults
          .filter(t => t.status !== 'skipped' && t.status !== 'pending')
          .map(t => ({
            title: [...t.ancestorTitles, t.title].join(' > '),
            status: t.status === 'passed' ? 'passed' : 'failed',
            ms: Math.round(t.duration ?? 0),
            error: clean(t.failureMessages?.join('\n')),
          }))
      : only
        ? []
        : [{ title: `${basename(f.name)} could not run`, status: 'failed', ms: 0, error: clean(f.message) }],
  );
};
const clean = t =>
  (t ?? '')
    .replace(/\u001b\[[0-9;]*m/g, '')
    .split('\n')
    .filter(l => l.trim() && !/node_modules|^\s+at /.test(l))
    .slice(0, 14)
    .join('\n')
    .replaceAll(ROOT + sep, '')
    .slice(0, 1200);
const playwright = async (suite, config, only, env = {}, wrap = []) => {
  const out = join(RAW, suite + '.json');
  rmSync(out, { force: true });
  const a = ['test', ...(config ? ['-c', config] : []), '--trace', 'off', '--reporter=list,json'];
  if (process.env.WORKERS || suite === 'ui' || suite === 'e2e')
    a.push(`--workers=${process.env.WORKERS ?? (suite === 'desktop' ? 1 : Math.max(1, Math.min(3, cores - 1)))}`);
  if (only) a.push('-g', only.map(rx).join('|'));
  await run(wrap[0] ?? bin('playwright'), wrap.length ? [...wrap.slice(1), bin('playwright'), ...a] : a, {
    ...env,
    PLAYWRIGHT_JSON_OUTPUT_NAME: out,
    PLAYWRIGHT_JSON_OUTPUT_FILE: out,
  });
  const j = readJson(out, null);
  if (!j) return [];
  const l = [];
  const walk = s => {
    for (const x of s.specs ?? [])
      for (const t of x.tests) {
        const r = t.results.at(-1);
        if (!r || t.status === 'skipped')
          l.push({ title: x.title, status: 'blocked', ms: 0, error: t.annotations?.map(q => q.description).join('; ') || 'skipped' });
        else
          l.push({
            title: x.title,
            status: t.status === 'expected' ? 'passed' : 'failed',
            ms: r.duration,
            error: t.status === 'expected' ? '' : clean(r.errors?.map(e => e.message).join('\n') || r.status),
            files: (t.status === 'expected' ? [] : (r.attachments ?? []))
              .filter(q => q.path && existsSync(q.path))
              .map(q => relative(ROOT, q.path).split(sep).join('/')),
          });
      }
    for (const q of s.suites ?? []) walk(q);
  };
  for (const s of j.suites) walk(s);
  if (!l.length && j.errors?.length)
    l.push({ title: suite + ' could not start', status: 'failed', ms: 0, error: clean(j.errors.map(e => e.message).join('\n')) });
  return l;
};
const own = async (suite, file) => {
  await run(process.execPath, [join(HERE, 'scripts', file)], {}, false);
  return (readJson(join(RAW, suite + '.json'), { tests: [] }).tests ?? []).map(t => ({
    title: `[${t.id}] ${t.title}`,
    status: t.status,
    ms: t.ms ?? 0,
    error: t.error ?? '',
    values: t.values ?? t.note,
  }));
};
const withServer = async (folder, port, f) => {
  let s;
  try {
    s = await serve(join(ROOT, folder), port);
  } catch (e) {
    if (e.code !== 'EADDRINUSE') throw e;
    // somebody else's server: it counts only if it shows this very build
    const [there, here] = [
      await fetch(`http://localhost:${port}/`)
        .then(r => r.text())
        .catch(() => ''),
      readFileSync(join(ROOT, folder, 'index.html'), 'utf8'),
    ];
    if (there !== here) throw new Error(`Port ${port} is used by another program that does not show ${folder}/. Stop it first.`);
  }
  try {
    return await f();
  } finally {
    s?.closeAllConnections();
    s?.close();
  }
};
const START = {
  async types() {
    const l = [];
    for (const [t, a] of [
      ['the program', ['--noEmit']],
      ["the tester's tests", ['-p', 'AI_TESTER/tsconfig.json', '--noEmit']],
    ]) {
      const r = spawnSync(process.execPath, [join(ROOT, 'node_modules/typescript/bin/tsc'), ...a], { cwd: ROOT, encoding: 'utf8' });
      l.push({ title: `[TSC-01] type check: ${t}`, status: r.status === 0 ? 'passed' : 'failed', ms: 0, error: clean(r.stdout) });
      say(`${l.at(-1).status} ${l.at(-1).title}`);
    }
    return l;
  },
  security: () => own('security', 'security.mjs'),
  perf: () => own('perf', 'perf.mjs'),
  unit: only => vitest('unit', undefined, only),
  core: only => vitest('core', 'AI_TESTER/config/vitest.config.ts', only),
  ui: only => withServer('dist', 4173, () => playwright('ui', 'AI_TESTER/config/playwright.config.ts', only)),
  e2e: only => withServer('dist', 4173, () => playwright('e2e', undefined, only)),
  web: only => withServer('dist-web', 4180, () => playwright('web', 'playwright.web.config.ts', only)),
  desktop(only) {
    const wrap = process.platform === 'linux' && !process.env.DISPLAY ? ['xvfb-run', '-a'] : [];
    if (wrap.length && spawnSync('which', ['xvfb-run']).status)
      return [{ title: 'desktop could not start', status: 'blocked', ms: 0, error: 'No display and no xvfb-run (apt-get install xvfb).' }];
    return playwright('desktop', 'playwright.desktop.config.ts', only, opt('app') ? { APP: resolve(opt('app')) } : {}, wrap);
  },
};

// ---- building: the browser tests must see exactly the current source ------------------------------------------------------------
const STAMP = join(HERE, 'results/build.json');
async function build(folder) {
  const h = sourceHash(),
    st = readJson(STAMP, {});
  if (st[folder] === h && existsSync(join(ROOT, folder, 'index.html'))) return;
  say(`\n== building ${folder} from the current source`);
  const l =
    folder === 'dist'
      ? [
          [process.execPath, [join(ROOT, 'node_modules/vite/bin/vite.js'), 'build']],
          [process.execPath, ['scripts/build-electron.mjs']],
        ]
      : [[process.execPath, ['scripts/build-web.mjs']]];
  for (const [f, a] of l) {
    const c = await run(f, a, {}, true);
    if (c) throw new Error(`The program cannot be built: ${a.join(' ')} ended with code ${c}. That is a Critical bug: register it.`);
  }
  if (sourceHash() !== h) throw new Error('The build changed the source. Results would not be comparable.');
  writeJson(STAMP, { ...readJson(STAMP, {}), [folder]: h });
}

// ---- running -------------------------------------------------------------------------------------------------------------------
/** which suites, and which tests in them, decide these cases */
function plan(list) {
  const m = {};
  for (const c of list)
    for (const a of c.auto ?? []) {
      const own = /^\[([A-Z]{3})-\d\d\]$/.exec(a);
      const suite = own ? suiteOf(c) : a.split(/[:~]/)[0];
      // a test is found by the last part of its name; "group >" means the whole group
      const t = own
        ? a
        : a
            .slice(suite.length + 1)
            .replace(/ >$/, '')
            .split(' > ')
            .at(-1);
      (m[suite] ??= new Set()).add(t);
    }
  return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, [...v]]));
}
let index;
/** the suite that holds a test of this package */
function suiteOf(c) {
  if (/^PRF/.test(c.id)) return 'perf';
  if (/^TSC/.test(c.id)) return 'types';
  index ??= Object.fromEntries(
    ['core', 'ui'].map(s => [
      s,
      readdirSync(join(HERE, 'tests', s))
        .filter(f => /\.(test|spec)\.ts$/.test(f))
        .map(f => readFileSync(join(HERE, 'tests', s, f), 'utf8'))
        .join('\n'),
    ]),
  );
  const has = s => index[s].includes(`[${c.id}]`) || index[s].includes(`'${c.id}'`);
  return has('core') ? 'core' : has('ui') ? 'ui' : 'security';
}
const lookOnly = /^(security|types|perf)$/;
async function runSuites(what, kind) {
  const before = sourceHash(),
    files = fileHashes();
  const started = Date.now();
  const names = Object.keys(SUITES).filter(s => s in what);
  say(
    `\n${names.length} suites: ${names.join(', ')}. About ${Math.ceil(names.reduce((s, n) => s + (what[n] ? Math.min(2, SUITES[n].minutes) : SUITES[n].minutes), 0))} minutes on 4 processor cores without a graphics card.`,
  );
  if (names.some(n => SUITES[n].needs === 'dist')) await build('dist');
  if (names.includes('web')) await build('dist-web');
  const done = [];
  for (const n of names) {
    say(`\n== ${n}: ${SUITES[n].about}`);
    const t = Date.now();
    let l;
    try {
      l = await START[n](lookOnly.test(n) ? undefined : what[n]);
    } catch (e) {
      l = [{ title: n + ' could not run', status: 'failed', ms: 0, error: String(e.message ?? e) }];
      say('  ' + l[0].error);
    }
    if (!l.length)
      l = [
        { title: n + ' gave no result', status: 'failed', ms: 0, error: 'The suite ended without a result file. See the output above.' },
      ];
    const s = state();
    // a complete run replaces everything known about the suite, a partial one only the tests that ran
    if (!what[n]) for (const k of Object.keys(s.tests)) if (s.tests[k].suite === n) delete s.tests[k];
    for (const k of Object.keys(s.tests))
      if (s.tests[k].suite === n && /could not|gave no result/.test(s.tests[k].title)) delete s.tests[k];
    for (const r of l) s.tests[`${n}: ${r.title}`] = { suite: n, ...r, time: now(), hash: before };
    writeJson(STATE, s);
    done.push(...l.map(r => ({ suite: n, ...r })));
    say(
      `   ${l.filter(r => r.status === 'passed').length} passed, ${l.filter(r => r.status === 'failed').length} failed, ${l.filter(r => r.status === 'blocked').length} blocked in ${Math.round((Date.now() - t) / 1000)} s`,
    );
  }
  const after = sourceHash();
  const s = state();
  s.files = files;
  s.runs.push({
    time: now(),
    kind,
    version: version(),
    hash: before,
    suites: names,
    partial: names.some(n => what[n]),
    passed: done.filter(r => r.status === 'passed').length,
    failed: done.filter(r => r.status === 'failed').length,
    blocked: done.filter(r => r.status === 'blocked').length,
    minutes: Math.round((Date.now() - started) / 6000) / 10,
    untouched: before === after,
  });
  writeJson(STATE, s);
  if (before !== after)
    say('\nWARNING: the source changed while the tests ran. These results do not count for the new source; run them again.');
  return done;
}
const fileHashes = () =>
  Object.fromEntries(sourceFiles().map(f => [relative(ROOT, f).split(sep).join('/'), `${statSync(f).size}-${hashOf(f)}`]));
const cryptoHash = createRequire(import.meta.url)('node:crypto').createHash;
const hashOf = f => cryptoHash('sha1').update(readFileSync(f)).digest('hex').slice(0, 12);

/** areas touched by the files that differ from the last run */
function changedAreas(old) {
  const cur = fileHashes(),
    { modules } = readJson(join(HERE, 'cases.json'));
  const files = [...new Set([...Object.keys(cur), ...Object.keys(old ?? {})])].filter(f => cur[f] !== old?.[f]);
  const areas = new Set();
  for (const f of files) {
    const m = Object.keys(modules)
      .filter(k => f === k || f.startsWith(k + '/'))
      .sort((a, b) => b.length - a.length)[0];
    for (const a of m ? modules[m] : Object.keys(readJson(join(HERE, 'cases.json')).areas)) areas.add(a);
  }
  return { files, areas };
}

// ---- after a run: bugs follow the results -----------------------------------------------------------------------------------------
function settleBugs() {
  const cs = allCases(),
    st = state(),
    h = sourceHash();
  const out = { verified: [], reopened: [], waiting: [], blind: [] };
  for (const b of bugs()) {
    const l = b.cases.map(
      id =>
        caseStatus(
          cs.find(c => c.id === id),
          st,
          h,
        ).status,
    );
    const all = l.every(x => x === 'passed'),
      bad = l.some(x => x === 'failed');
    // passed with the very source in which the bug was seen: then the case does not show the bug, and nothing is proved
    const seen = b.history.findLast(x => x.status === 'open' || x.status === 'reopened');
    if (all && isOpen(b) && seen?.hash === h) out.blind.push(b.id);
    else if (all && isOpen(b)) {
      b.history.push({
        time: now(),
        status: 'verified',
        by: 'tester',
        version: version(),
        hash: h,
        note: `Executed again: ${b.cases.join(', ')} passed.`,
      });
      b.status = 'verified';
      out.verified.push(b.id);
      saveBug(b);
    } else if (bad && (b.status === 'fixed' || b.status === 'verified')) {
      b.history.push({
        time: now(),
        status: 'reopened',
        by: 'tester',
        version: version(),
        hash: h,
        note: `Executed again: still failing in ${b.cases.filter((_, i) => l[i] === 'failed').join(', ')}.`,
      });
      b.status = 'reopened';
      out.reopened.push(b.id);
      saveBug(b);
    } else if (isOpen(b) && !bad) out.waiting.push(b.id);
  }
  return out;
}
/** failed cases that no open bug mentions: nothing may be ignored silently */
function unregistered() {
  const st = state(),
    h = sourceHash(),
    known = new Set(
      bugs()
        .filter(isOpen)
        .flatMap(b => b.cases),
    );
  const l = allCases().filter(c => caseStatus(c, st, h).status === 'failed' && !known.has(c.id));
  for (const c of l) {
    const s = caseStatus(c, st, h);
    writeJson(join(HERE, 'results/drafts', c.id + '.json'), {
      title: '',
      severity: { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' }[c.priority],
      area: c.area,
      cases: [c.id],
      description: '',
      steps: c.steps,
      expected: c.expected,
      actual: s.tests
        .filter(t => t.status === 'failed')
        .map(t => `${t.title}\n${t.error}`)
        .join('\n\n')
        .slice(0, 2500),
      evidence: s.tests.flatMap(t => t.files ?? []),
      suspect: [],
      recommendation: '',
    });
  }
  return l;
}
/** cases that failed in an earlier run and pass now although nobody registered a bug; their drafts are out of date */
function vanished() {
  const st = state(),
    h = sourceHash(),
    draft = c => join(HERE, 'results/drafts', c.id + '.json');
  const l = allCases().filter(c => existsSync(draft(c)) && caseStatus(c, st, h).status === 'passed');
  for (const c of l) rmSync(draft(c));
  return l;
}
function finish(done) {
  const s = settleBugs(),
    u = unregistered(),
    v = vanished();
  const r = writeReport();
  say('\n' + '='.repeat(100));
  if (s.verified.length) say(`Verified after a repair: ${s.verified.join(', ')}`);
  if (s.blind.length)
    say(
      `STILL OPEN, and the source has not changed, but the cases passed: ${s.blind.join(', ')}. The cases do not show the bug: extend a test first.`,
    );
  if (s.reopened.length) say(`REOPENED, still or again broken: ${s.reopened.join(', ')}`);
  if (u.length)
    say(
      `FAILED WITHOUT A REGISTERED BUG: ${u.map(c => c.id).join(', ')}\n  Reproduce each one, complete its draft in AI_TESTER/results/drafts/ and register it: npm run qa -- bug new AI_TESTER/results/drafts/<case>.json`,
    );
  if (v.length)
    say(
      `FAILED EARLIER, PASSED NOW, NEVER REGISTERED: ${v.map(c => c.id).join(', ')}. Run each three times: npm run qa -- run <case>. If one fails again, it is a bug that comes and goes.`,
    );
  say(`${r.summary}\nReport: AI_TESTER/TEST_RESULTS.md   Bugs for the developer: AI_TESTER/bugs/HANDOFF.md`);
  return done.some(t => t.status === 'failed') ? 1 : 0;
}
const whole = l => Object.fromEntries(l.map(s => [s, undefined]));

// ---- commands ---------------------------------------------------------------------------------------------------------------------
const COMMANDS = {
  async doctor() {
    const l = [];
    const check = (n, ok, note, must = true) => l.push([ok ? 'ok' : must ? 'MISSING' : 'limited', n, note]);
    const [a, b] = process.versions.node.split('.').map(Number);
    check('Node.js 22.18 or newer', a > 22 || (a === 22 && b >= 18), process.version);
    const mods = existsSync(join(ROOT, 'node_modules/vitest')) && existsSync(join(ROOT, 'node_modules/@playwright/test'));
    check('libraries installed', mods, mods ? '' : 'run: npm ci');
    let gpu = '';
    if (mods)
      try {
        const { chromium } = createRequire(import.meta.url)('playwright');
        const br = await chromium.launch({
          args: software
            ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
            : ['--enable-gpu', '--ignore-gpu-blocklist'],
        });
        const p = await br.newPage();
        gpu = await p.evaluate(() => {
          const g = document.createElement('canvas').getContext('webgl2');
          return g ? String(g.getParameter(g.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? g.RENDERER)) : '';
        });
        await br.close();
        check('Chromium for Playwright', true, '');
        check('WebGL 2', !!gpu, gpu);
      } catch (e) {
        check('Chromium for Playwright', false, `run: npx playwright install chromium   (${String(e.message).split('\n')[0]})`);
      }
    check(
      'real graphics card',
      !!gpu && !/swiftshader|llvmpipe/i.test(gpu),
      software ? 'set GPU=1 on a computer with a card; otherwise PRF-06 is reported as blocked' : gpu,
      false,
    );
    if (process.platform === 'linux')
      check(
        'display for the desktop program',
        !!process.env.DISPLAY || !spawnSync('which', ['xvfb-run']).status,
        'xvfb-run or a screen',
        false,
      );
    check('Windows for DSK-04', WIN, WIN ? os.release() : `this is ${os.type()}: installing on Windows cannot be tested here`, false);
    check('4 GB of memory', os.totalmem() > 3.7 * 2 ** 30, `${(os.totalmem() / 2 ** 30).toFixed(1)} GB, ${cores} processor cores`);
    for (const p of [4173, 4180, 4190]) {
      const free = await new Promise(ok => {
        const s = createRequire(import.meta.url)('node:net').createServer();
        s.once('error', () => ok(false));
        s.listen(p, '127.0.0.1', () => s.close(() => ok(true)));
      });
      check(`port ${p}`, free, free ? 'free' : 'in use; accepted if it shows this build', false);
    }
    const st = readJson(STAMP, {});
    check(
      'finished build of the current source',
      st.dist === sourceHash(),
      st.dist === sourceHash() ? '' : 'the first browser test builds it',
      false,
    );
    for (const [s, n, t] of l) say(`${s.padEnd(8)} ${n}${t ? ' - ' + t : ''}`);
    say(`\nProgram version ${version()}, source ${sourceHash()}`);
    writeRaw(
      'doctor',
      l.map(([status, name, note]) => ({ status, name, note })),
    );
    return l.some(x => x[0] === 'MISSING') ? 1 : 0;
  },
  /** types, security, developer core tests, and the tester's core tests: no browser, about seven minutes */
  quick: async () => finish(await runSuites(whole(['types', 'security', 'unit', 'core']), 'quick')),
  full: async () =>
    finish(await runSuites(whole((opt('suites')?.split(',') ?? Object.keys(SUITES)).filter(s => SUITES[s] || unknown(s))), 'full')),
  /** run some cases: ids and areas */
  async run() {
    const ids = words().map(w => w.toUpperCase()),
      cs = allCases();
    const areas = Object.keys(readJson(join(HERE, 'cases.json')).areas);
    const l = cs.filter(c => ids.includes(c.id) || ids.includes(c.area.toUpperCase()));
    for (const i of ids) if (!cs.some(c => c.id === i) && !areas.includes(i.toLowerCase())) unknown(i);
    if (!l.length) unknown('(nothing)');
    for (const c of l.filter(c => !c.auto?.length)) say(`${c.id} is done by hand: ${c.manual}`);
    return finish(await runSuites(plan(l), 'cases'));
  },
  /** after a repair: the cases of the bugs, then everything near the change */
  async retest() {
    const w = words().map(x => x.toUpperCase());
    const l = bugs().filter(b => (w.length ? w.includes(b.id) : isOpen(b)));
    if (!l.length) {
      say(w.length ? 'No such bug.' : 'There is no open bug to test again.');
      return w.length ? 1 : 0;
    }
    say(`Testing again: ${l.map(b => b.id).join(', ')}`);
    const cs = allCases().filter(c => l.some(b => b.cases.includes(c.id)));
    return finish(await runSuites(plan(cs), 'retest'));
  },
  async regress() {
    const s = state();
    const { files, areas } = changedAreas(s.files);
    if (flag('full')) return COMMANDS.full();
    say(
      files.length
        ? `Changed since the last run: ${files.slice(0, 12).join(', ')}${files.length > 12 ? ` and ${files.length - 12} more` : ''}\nAreas: ${[...areas].join(', ')}`
        : 'No source file changed since the last run; testing all critical cases.',
    );
    return finish(await runSuites(plan(allCases().filter(c => c.auto && (areas.has(c.area) || c.priority === 'critical'))), 'regression'));
  },
  /** retest and regression in one go: what has to happen after every repair */
  async cycle() {
    const old = state().files; // compare with the source of the last run, not with the retest just below
    const open = bugs().filter(isOpen);
    let bad = 0;
    if (open.length) bad = await COMMANDS.retest();
    const s = state();
    s.files = old;
    writeJson(STATE, s);
    return (await COMMANDS.regress()) || bad;
  },
  /** waits for the developer: every change of the source starts a cycle by itself */
  async watch() {
    const every = Math.max(2, +(opt('every') ?? 5)) * 1000;
    let last = flag('now') ? '' : sourceHash();
    say(
      `Watching the source of version ${version()} (${sourceHash()}). A change starts: repaired bugs again, then regression. Stop with Ctrl+C.`,
    );
    for (;;) {
      await new Promise(r => setTimeout(r, every));
      let h = sourceHash();
      if (h === last) continue;
      say(`\n${now()} the source changed; waiting until nothing has been written for ten seconds`);
      do await new Promise(r => setTimeout(r, 2500));
      while (Date.now() - newest(sourceFiles()) < 10_000);
      h = sourceHash();
      last = h;
      const code = await COMMANDS.cycle();
      say(code ? '\nNot in order yet: AI_TESTER/bugs/HANDOFF.md says what is left.' : '\nThis change is in order.');
      if (flag('once')) return code;
    }
  },
  /** a separate copy to work in, without libraries and finished programs */
  copy() {
    const to = resolve(words()[0] ?? unknown('folder'));
    if (existsSync(to) && readdirSync(to).length) throw new Error(`${to} is not empty.`);
    if ((to + sep).startsWith(ROOT + sep)) throw new Error('Choose a folder outside the project.');
    mkdirSync(to, { recursive: true });
    const skip = new Set(['node_modules', 'release', 'dist', 'dist-web', 'dist-electron', 'test-results', '.git']);
    for (const f of readdirSync(ROOT)) if (!skip.has(f)) cpSync(join(ROOT, f), join(to, f), { recursive: true });
    say(`Copied to ${to}. Go there and run: npm ci`);
    return 0;
  },
  /** result of a case done by hand */
  manual() {
    const [id, status] = words();
    const c = allCases().find(x => x.id === id?.toUpperCase()) ?? unknown(id);
    if (!['passed', 'failed', 'blocked'].includes(status)) throw new Error('Say passed, failed or blocked.');
    const note = opt('note') ?? '',
      evidence = opt('evidence')?.split(',') ?? [];
    for (const e of evidence) if (!existsSync(join(ROOT, e))) throw new Error(`The evidence ${e} does not exist.`);
    if (note.length < 20) throw new Error('--note must say what was done and seen (at least 20 letters).');
    if (status === 'passed' && !evidence.length && !opt('by'))
      throw new Error('A pass needs --evidence (files) or --by (who did it on which computer).');
    const s = state();
    s.manual[c.id] = { status, note, evidence, by: opt('by') ?? 'tester', time: now(), hash: sourceHash(), version: version() };
    writeJson(STATE, s);
    return finish([]);
  },
  bug() {
    const [what, id] = words();
    if (what === 'new') {
      const d = readJson(resolve(id ?? unknown('file')));
      const miss = ['title', 'severity', 'area', 'description', 'expected', 'actual', 'recommendation'].filter(
        k => typeof d[k] !== 'string' || !d[k].trim(),
      );
      for (const k of ['cases', 'steps', 'suspect']) if (!Array.isArray(d[k]) || !d[k].length) miss.push(k);
      if (miss.length) throw new Error('Not complete, missing: ' + miss.join(', '));
      if (!SEVERITY.includes(d.severity)) throw new Error('Severity must be one of ' + SEVERITY.join(', '));
      const cs = allCases();
      for (const c of d.cases) if (!cs.some(x => x.id === c)) unknown(c);
      for (const f of d.suspect) if (!existsSync(join(ROOT, f.split(':')[0]))) throw new Error(`The file ${f} does not exist.`);
      for (const e of d.evidence ?? []) if (!existsSync(resolve(ROOT, e))) throw new Error(`The evidence ${e} does not exist.`);
      const twin = bugs().find(b => isOpen(b) && b.title.toLowerCase() === d.title.toLowerCase());
      if (twin) throw new Error(`${twin.id} has the same title.`);
      const n = 1 + Math.max(0, ...bugs().map(b => +b.id.slice(4)));
      const b = {
        id: 'BUG-' + String(n).padStart(3, '0'),
        title: d.title,
        severity: d.severity,
        status: 'open',
        area: d.area,
        cases: d.cases,
        description: d.description,
        steps: d.steps,
        expected: d.expected,
        actual: d.actual,
        evidence: d.evidence ?? [],
        suspect: d.suspect,
        recommendation: d.recommendation,
        found: { time: now(), version: version(), hash: sourceHash(), by: opt('by') ?? 'tester', system: `${os.type()} ${os.release()}` },
        history: [
          { time: now(), status: 'open', by: opt('by') ?? 'tester', version: version(), hash: sourceHash(), note: 'Found and reproduced.' },
        ],
      };
      // evidence is kept with the bug, because the next run clears its folder
      b.evidence = b.evidence.map(e => {
        const from = resolve(ROOT, e);
        const to = join(BUGS, 'evidence', `${b.id}-${basename(e)}`);
        mkdirSync(join(BUGS, 'evidence'), { recursive: true });
        cpSync(from, to);
        return relative(ROOT, to).split(sep).join('/');
      });
      saveBug(b);
      for (const c of d.cases) rmSync(join(HERE, 'results/drafts', c + '.json'), { force: true });
      say(`${b.id} registered: ${b.title}`);
    } else if (what === 'fixed') {
      // said by the developer; only an executed test turns it into "verified"
      const b = bugs().find(x => x.id === id?.toUpperCase()) ?? unknown(id);
      if (!opt('note')) throw new Error('--note must say what was changed.');
      b.status = 'fixed';
      b.history.push({
        time: now(),
        status: 'fixed',
        by: opt('by') ?? 'developer',
        version: version(),
        hash: sourceHash(),
        note: opt('note'),
      });
      saveBug(b);
      say(`${b.id} is marked as repaired. It counts as open until the tester has run: npm run qa -- retest ${b.id}`);
    } else if (what === 'list' || !what) for (const b of bugs()) say(`${b.id}  ${b.severity.padEnd(8)} ${b.status.padEnd(9)} ${b.title}`);
    else unknown(what);
    writeReport();
    return 0;
  },
  /** stores the current pictures as the approved ones; look at them first */
  async baseline() {
    await build('dist');
    return await withServer('dist', 4173, () =>
      run(bin('playwright'), [
        'test',
        '-c',
        'AI_TESTER/config/playwright.config.ts',
        '--trace',
        'off',
        '--reporter=list',
        '--update-snapshots',
        '-g',
        'approved picture',
      ]),
    );
  },
  report() {
    settleBugs();
    unregistered();
    say(writeReport().summary);
    return 0;
  },
  async check() {
    const { check } = await import('./check-package.mjs');
    return check();
  },
  help() {
    say(`npm run qa -- <command>

  doctor                      what this computer can and cannot test
  copy <folder>               separate working copy outside the project
  quick                       types, security and all core tests, no browser (about 5 minutes)
  full [--suites a,b]         everything (about 25 minutes)   suites: ${Object.keys(SUITES).join(', ')}
  run <CASE|area> ...         single cases or areas, for example: run PHY-03 library
  manual <CASE> passed|failed|blocked --note "..." [--evidence file,file] [--by "..."]
  bug list
  bug new <draft.json>        register a bug; drafts of failed cases are in AI_TESTER/results/drafts
  bug fixed <BUG> --note ".." said by the developer after a repair
  retest [BUG ...]            the cases of all open (or the named) bugs
  regress [--full]            what the last changes can have touched, and all critical cases
  cycle                       retest + regress: after every repair
  watch [--once] [--now]      starts a cycle by itself whenever the source changes
  baseline                    approve the current pictures (look at them first)
  report                      write TEST_RESULTS.md and the bug lists again
  check                       do documents, cases, tests and source still fit together?

Environment: GPU=1 real graphics card, WORKERS=n parallel browser tests, --app <file> tests a packaged desktop program.`);
    return 0;
  },
};
function unknown(x) {
  throw new Error(`Unknown: ${x}. See: npm run qa -- help`);
}
try {
  if (!Object.hasOwn(COMMANDS, cmd)) unknown(cmd);
  process.exitCode = await COMMANDS[cmd]();
} catch (e) {
  console.error('\n' + (e.message ?? e));
  process.exitCode = 2;
}
