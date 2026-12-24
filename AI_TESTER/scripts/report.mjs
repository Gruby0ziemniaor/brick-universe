/** Turns executed results into the verdict of every case, the score, TEST_RESULTS.md and the bug lists. */
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { join } from 'node:path';
import { cases as allCases, HERE, RAW, readJson, ROOT, SEVERITY, sourceHash, writeJson } from './lib.mjs';

export const STATE = join(HERE, 'results/state.json');
export const BUGS = join(HERE, 'bugs');
export const state = () => readJson(STATE, { tests: {}, manual: {}, runs: [], files: {} });
export const bugs = () =>
  existsSync(BUGS)
    ? readdirSync(BUGS)
        .filter(f => /^BUG-\d+\.json$/.test(f))
        .sort()
        .map(f => readJson(join(BUGS, f)))
    : [];
export const saveBug = b => writeJson(join(BUGS, b.id + '.json'), b);
export const isOpen = b => b.status !== 'verified' && b.status !== 'rejected';

/** does this executed test decide that entry of "auto"? */
export function matches(auto, t) {
  if (auto.startsWith('[')) return t.title.includes(auto);
  const [, suite, how, text] = /^(\w+)([:~])(.*)$/s.exec(auto);
  return t.suite === suite && (how === '~' ? t.title.includes(text) : t.title.startsWith(text));
}
/** passed only when every test of the case ran against exactly this source and passed */
export function caseStatus(c, st, hash) {
  // no test at all is no proof, also when the list is there and empty
  if (!c.auto?.length) {
    const m = st.manual[c.id];
    if (!m) return { status: 'untested', why: c.manual ?? 'no test belongs to this case', tests: [] };
    if (m.hash !== hash && m.status === 'passed')
      return {
        status: 'untested',
        why: `Passed by hand with version ${m.version}, but the source has changed since. Do it again.`,
        tests: [],
      };
    return { status: m.status, why: `${m.note} (${m.by}, ${m.time.slice(0, 10)})`, tests: [], evidence: m.evidence };
  }
  const all = Object.values(st.tests);
  const tests = [],
    missing = [];
  let old = 0;
  for (const a of c.auto) {
    const l = all.filter(t => matches(a, t));
    const cur = l.filter(t => t.hash === hash);
    if (!l.length) missing.push(a);
    else if (cur.length < l.length) old++;
    tests.push(...cur);
  }
  const bad = tests.filter(t => t.status === 'failed');
  if (bad.length) return { status: 'failed', why: bad.map(t => t.title).join('; '), tests };
  if (missing.length) return { status: 'untested', why: 'not run yet: ' + missing.join(', '), tests };
  if (old) return { status: 'untested', why: 'only run with an older source', tests };
  const blocked = tests.filter(t => t.status === 'blocked');
  if (blocked.length) return { status: 'blocked', why: blocked.map(t => t.error).join('; '), tests };
  return { status: 'passed', why: '', tests };
}

const WEIGHT = { critical: 8, high: 4, medium: 2, low: 1 };
const PENALTY = { Critical: 15, High: 5, Medium: 2, Low: 0.5 };
export function score(list, open) {
  const w = f => list.filter(f).reduce((s, c) => s + WEIGHT[c.priority], 0);
  const passed = w(c => c.status === 'passed'),
    failed = w(c => c.status === 'failed'),
    all = w(() => true);
  const base = passed + failed ? (100 * passed) / (passed + failed) : 0;
  // a failure that nobody has registered yet counts like a bug of the same weight: it must not look better than an honest report
  const loose = list
    .filter(c => c.status === 'failed' && !open.some(b => b.cases.includes(c.id)))
    .map(c => ({ severity: SEVERITY[['critical', 'high', 'medium', 'low'].indexOf(c.priority)] }));
  open = [...open, ...loose];
  const minus = SEVERITY.map(s => [s, open.filter(b => b.severity === s).length]).filter(x => x[1]);
  const penalty = minus.reduce((s, [k, n]) => s + n * PENALTY[k], 0);
  const crit = list.filter(c => c.priority === 'critical');
  const critFailed = crit.filter(c => c.status === 'failed'),
    critOpen = crit.filter(c => c.status === 'untested' || c.status === 'blocked');
  const coverage = (100 * (passed + failed)) / all;
  let value = Math.max(0, base - penalty),
    cap = '';
  const limit = (n, why) => {
    if (value > n) {
      value = n;
      cap = `limited to ${n} because ${why}`;
    }
  };
  if (coverage < 80) limit(Math.round(coverage), `only ${coverage.toFixed(0)} % of the cases (by weight) ran`);
  if (critOpen.length) limit(89, `${critOpen.length} critical case(s) are not tested: ${critOpen.map(c => c.id).join(', ')}`);
  if (critFailed.length || open.some(b => b.severity === 'Critical')) limit(59, 'a critical case fails or a critical bug is open');
  const high = open.filter(b => b.severity === 'High').length;
  const ready =
    critFailed.length || open.some(b => b.severity === 'Critical')
      ? ['NOT READY', 'A critical test fails or a critical bug is open.']
      : coverage < 60
        ? ['NOT TESTED ENOUGH', `Only ${coverage.toFixed(0)} % of the cases (by weight) ran with this source.`]
        : high
          ? [
              'NOT READY FOR USERS, READY FOR FURTHER TESTING',
              `No critical test fails, but ${high} bug(s) or unexplained failures of severity High are open.`,
            ]
          : critOpen.length
            ? [
                'NOT PROVEN',
                `Everything critical that could be run here passes, but ${critOpen.map(c => c.id).join(', ')} could not be run. Only then may the program be called production-ready.`,
              ]
            : coverage < 90 || value < 90
              ? ['ALMOST READY', `Coverage ${coverage.toFixed(0)} %, score ${value.toFixed(0)}: both must reach 90.`]
              : ['PRODUCTION-READY', 'All critical tests pass, no critical or high bug is open, coverage and score are at least 90.'];
  return { value: Math.round(value * 10) / 10, base, penalty, minus, passed, failed, all, coverage, cap, ready, critFailed, critOpen };
}

const esc = t =>
  String(t ?? '')
    .replaceAll('|', '\\|')
    .replace(/\s*\n\s*/g, ' ')
    .trim();
const short = (t, n = 220) => (t.length > n ? t.slice(0, n - 1) + '…' : t);
const ICON = { passed: 'passed', failed: '**FAILED**', blocked: 'blocked', untested: 'untested' };

export function writeReport() {
  const st = state(),
    hash = sourceHash(),
    { areas } = readJson(join(HERE, 'cases.json'));
  const list = allCases().map(c => ({ ...c, ...caseStatus(c, st, hash) }));
  const bs = bugs(),
    open = bs.filter(isOpen).sort((a, b) => SEVERITY.indexOf(a.severity) - SEVERITY.indexOf(b.severity));
  const s = score(list, open);
  const n = k => list.filter(c => c.status === k).length;
  const version = readJson(join(ROOT, 'package.json')).version;
  const cur = Object.values(st.tests).filter(t => t.hash === hash);
  const perf = readJson(join(RAW, 'perf.json'), null),
    perfNow = perf && cur.some(t => t.suite === 'perf');
  const o = [];
  const p = (...x) => o.push(...x);
  p('# Test results', '', '> Written by `npm run qa -- report` from executed tests only. Do not edit by hand.', '');
  p(
    `Program version **${version}**, source \`${hash}\`, ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC, ${os.type()} ${os.release()}, Node ${process.version}, ${os.cpus().length} processor cores.`,
    '',
  );
  p(
    '## Verdict',
    '',
    `**${s.ready[0]}** - ${s.ready[1]}`,
    '',
    `**Quality score: ${s.value} of 100.** Test coverage: ${s.coverage.toFixed(0)} % (weighted).`,
    '',
  );
  p('| | Cases | Critical |', '|---|---|---|');
  const cr = k => list.filter(c => c.status === k && c.priority === 'critical').length;
  p(`| Total | ${list.length} | ${list.filter(c => c.priority === 'critical').length} |`);
  for (const k of ['passed', 'failed', 'blocked', 'untested']) p(`| ${k[0].toUpperCase() + k.slice(1)} | ${n(k)} | ${cr(k)} |`);
  p(
    '',
    `Behind these cases are ${cur.length} automated tests that ran with this source: ${cur.filter(t => t.status === 'passed').length} passed, ${cur.filter(t => t.status === 'failed').length} failed, ${cur.filter(t => t.status === 'blocked').length} blocked.`,
    '',
  );
  p('### How the score is calculated', '');
  p(
    `1. Every case has a weight: critical 8, high 4, medium 2, low 1. Cases that ran: ${s.passed} points passed, ${s.failed} points failed. ${s.passed} / (${s.passed} + ${s.failed}) = **${s.base.toFixed(1)} %**.`,
  );
  p(
    `2. Every open bug costs extra: Critical 15, High 5, Medium 2, Low 0.5. ${s.minus.length ? s.minus.map(([k, c]) => `${c} × ${k}`).join(', ') + ` = **-${s.penalty}**` : 'No open bug: **-0**'}.`,
  );
  p(
    `3. Limits: never more than the coverage while that is below 80 %, at most 89 while a critical case is untested or blocked, at most 59 while one fails or a critical bug is open. ${s.cap ? `Here the score is ${s.cap}.` : 'No limit applies here.'}`,
  );
  p(
    `4. Cases that did not run are **not** counted as passed. They lower the coverage: ${s.passed + s.failed} of ${s.all} points were tested.`,
    '',
  );
  p(
    '**Production-ready** needs all of this: every critical case passed, no open bug of severity Critical or High, coverage and score of at least 90.',
    '',
  );
  p('## Results by area', '', '| Area | Passed | Failed | Blocked | Untested | Score |', '|---|---|---|---|---|---|');
  for (const [a, name] of Object.entries(areas)) {
    const l = list.filter(c => c.area === a),
      k = x => l.filter(c => c.status === x).length,
      w = x => l.filter(c => c.status === x).reduce((q, c) => q + WEIGHT[c.priority], 0);
    p(
      `| ${name} | ${k('passed')} | ${k('failed') || ''} | ${k('blocked') || ''} | ${k('untested') || ''} | ${w('passed') + w('failed') ? Math.round((100 * w('passed')) / (w('passed') + w('failed'))) + ' %' : '-'} |`,
    );
  }
  p('', '## Open bugs', '');
  if (open.length) {
    p('| Bug | Severity | Status | Title | Cases |', '|---|---|---|---|---|');
    for (const b of open)
      p(`| [${b.id}](bugs/BUGS.md#${b.id.toLowerCase()}) | ${b.severity} | ${b.status} | ${esc(b.title)} | ${b.cases.join(', ')} |`);
  } else p('None.');
  const ver = bs.filter(b => b.status === 'verified');
  if (ver.length) p('', `Repaired and verified by running the tests again: ${ver.map(b => `${b.id} (${b.severity})`).join(', ')}.`);
  const known = new Set(open.flatMap(b => b.cases)),
    loose = list.filter(c => c.status === 'failed' && !known.has(c.id));
  if (loose.length) p('', `**Failed without a registered bug (must not stay like this):** ${loose.map(c => c.id).join(', ')}`);
  p('', '## Failed cases', '');
  const f = list.filter(c => c.status === 'failed');
  if (!f.length) p('None.');
  for (const c of f) {
    p(
      `- **${c.id}** (${c.priority}) ${c.title}. Bug: ${
        open
          .filter(b => b.cases.includes(c.id))
          .map(b => b.id)
          .join(', ') || 'not registered'
      }`,
    );
    for (const t of c.tests.filter(t => t.status === 'failed').slice(0, 6))
      p(`  - ${esc(short(t.title, 130))}: \`${short(esc(t.error).replaceAll('`', "'"), 260)}\``);
  }
  p('', '## Not tested, and why', '');
  const u = list.filter(c => c.status === 'untested' || c.status === 'blocked');
  if (!u.length) p('Nothing: every case ran.');
  for (const c of u) p(`- **${c.id}** (${c.priority}, ${c.status}) ${c.title}: ${short(esc(c.why), 300)}`);
  p('', '## Performance', '');
  if (!perfNow) p('Not measured with this source.');
  else {
    p(
      `Machine: ${perf.machine}, ${perf.memoryGB} GB, ${perf.system}.${perf.software ? ' **No graphics card: frame rates show software drawing and are not what a user sees.**' : ''}`,
      '',
    );
    p(
      '| Project | Parts | Open | Save | Paint all | Undo | Memory (JS / all processes) | Draw calls | Triangles | FPS | p50 / p95 / p99 / worst ms | Spikes | CPU: page / graphics |',
      '|---|---|---|---|---|---|---|---|---|---|---|---|---|',
    );
    for (const [k, v] of Object.entries(perf.size))
      p(
        `| ${k} | ${v.parts} | ${v.openMs} ms | ${v.saveMs} ms | ${v.paintMs} ms | ${v.undoMs} ms | ${v.heapMB} / ${v.ramMB ?? '?'} MB | ${v.drawCalls} | ${v.triangles} | ${v.fps} | ${v.p50Ms} / ${v.p95Ms} / ${v.p99Ms} / ${v.worstMs} | ${v.spikes} of ${v.frames} | ${v.cpuPercent.renderer} % / ${v.cpuPercent.GPU} % |`,
      );
    const w = perf.world;
    p(
      `| world, driving | - | ${w.openMs} ms | - | - | - | - / ${w.ramMB ?? '?'} MB | ${w.drawCalls} | ${w.triangles} | ${w.fps} | ${w.p50Ms} / ${w.p95Ms} / ${w.p99Ms} / ${w.worstMs} | ${w.spikes} of ${w.frames} | ${w.cpuPercent.renderer} % / ${w.cpuPercent.GPU} % |`,
    );
    p(
      '',
      '| Physics alone | Parts | Moving bodies | Speed against real time | Mean step | 99th percentile | Worst step |',
      '|---|---|---|---|---|---|---|',
    );
    for (const [k, v] of Object.entries(perf.core))
      p(
        `| ${k} | ${v.parts} | ${v.bodies} | ${v.realTime.toFixed(1)}x | ${v.meanStepMs.toFixed(2)} ms | ${v.p99StepMs.toFixed(1)} ms | ${v.worstStepMs.toFixed(0)} ms | ${v.checks} per second, ${v.checkMs} ms |`,
      );
    p(
      '',
      `Memory over six rounds through all screens: ${perf.leak.rounds.map(r => r.heapMB).join(', ')} MB; shapes ${perf.leak.rounds.map(r => r.geometries).join(', ')}.`,
      '',
      'What would help:',
      '',
      ...perf.advice.map(a => '- ' + a),
    );
  }
  p('', '## Visual and security results', '');
  for (const a of ['visual', 'security'])
    p(
      `- ${areas[a]}: ${list
        .filter(c => c.area === a)
        .map(c => `${c.id} ${ICON[c.status]}`)
        .join(', ')}`,
    );
  p('- Pictures of every screen in both themes and three sizes: `AI_TESTER/results/screens/` (made anew by every run of the suite `ui`).');
  p('', '## Recommended next', '');
  const next = [
    ...open.map(b => `Repair ${b.id} (${b.severity}): ${b.title}`),
    ...list
      .filter(c => c.priority === 'critical' && c.status !== 'passed' && c.status !== 'failed')
      .map(c => `Run ${c.id} (critical): ${c.title}`),
    ...list.filter(c => c.priority === 'high' && (c.status === 'untested' || c.status === 'blocked')).map(c => `Run ${c.id}: ${c.title}`),
  ];
  p(...(next.length ? next.map((x, i) => `${i + 1}. ${esc(x)}`) : ['Nothing is left.']));
  p('', '## Every case', '', '| Case | Priority | Result | Title | Tests run |', '|---|---|---|---|---|');
  for (const c of list) p(`| ${c.id} | ${c.priority} | ${ICON[c.status]} | ${esc(c.title)} | ${c.auto ? c.tests.length : 'by hand'} |`);
  p(
    '',
    '## Execution history',
    '',
    '| Time (UTC) | Run | Version | Source | Suites | Passed | Failed | Blocked | Minutes | Source untouched |',
    '|---|---|---|---|---|---|---|---|---|---|',
  );
  for (const r of [...st.runs].reverse().slice(0, 60))
    p(
      `| ${r.time.slice(0, 16).replace('T', ' ')} | ${r.kind}${r.partial ? ' (selected tests)' : ''} | ${r.version} | \`${r.hash}\` | ${r.suites.join(', ')} | ${r.passed} | ${r.failed} | ${r.blocked} | ${r.minutes} | ${r.untouched ? 'yes' : '**no**'} |`,
    );
  // one line per tested source, so that progress can be seen
  const trend = readJson(join(HERE, 'results/trend.json'), []).filter(t => t.hash !== hash);
  trend.push({
    time: new Date().toISOString(),
    version,
    hash,
    score: s.value,
    coverage: Math.round(s.coverage),
    passed: n('passed'),
    failed: n('failed'),
    blocked: n('blocked'),
    untested: n('untested'),
    open: open.length,
    ready: s.ready[0],
  });
  if (cur.length) writeJson(join(HERE, 'results/trend.json'), trend);
  p(
    '',
    '## Progress',
    '',
    '| Version | Source | Score | Coverage | Passed | Failed | Not tested | Open bugs | Verdict |',
    '|---|---|---|---|---|---|---|---|---|',
  );
  for (const t of [...trend].reverse())
    p(
      `| ${t.version} | \`${t.hash}\` | ${t.score} | ${t.coverage} % | ${t.passed} | ${t.failed} | ${t.blocked + t.untested} | ${t.open} | ${t.ready} |`,
    );
  writeFileSync(join(HERE, 'TEST_RESULTS.md'), o.join('\n') + '\n');
  writeBugs(bs, open, version);
  return {
    summary: `${s.ready[0]}. Score ${s.value} of 100, coverage ${s.coverage.toFixed(0)} %. Cases: ${n('passed')} passed, ${n('failed')} failed, ${n('blocked')} blocked, ${n('untested')} untested. Open bugs: ${open.length}.`,
    score: s,
  };
}

function writeBugs(bs, open, version) {
  const one = b => [
    `## ${b.id}`,
    '',
    `**${b.title}**`,
    '',
    `- Severity: **${b.severity}**`,
    `- Status: **${b.status}**`,
    `- Area: ${b.area}; cases ${b.cases.join(', ')}`,
    `- Found: ${b.found.time.slice(0, 10)} in version ${b.found.version} (source \`${b.found.hash}\`), ${b.found.system}`,
    '',
    b.description,
    '',
    'Steps:',
    '',
    ...b.steps.map((s, i) => `${i + 1}. ${s}`),
    '',
    `Expected: ${b.expected}`,
    '',
    'Actual:',
    '',
    '```text',
    b.actual,
    '```',
    '',
    `Evidence: ${b.evidence.length ? b.evidence.map(e => `\`${e}\``).join(', ') : 'the output above'}`,
    '',
    `Suspected place: ${b.suspect.map(s => `\`${s}\``).join(', ')}`,
    '',
    `Recommended repair: ${b.recommendation}`,
    '',
    'History:',
    '',
    ...b.history.map(
      h => `- ${h.time.slice(0, 16).replace('T', ' ')} **${h.status}** by ${h.by}, version ${h.version}, source \`${h.hash}\`: ${h.note}`,
    ),
    '',
  ];
  writeFileSync(
    join(BUGS, 'BUGS.md'),
    [
      '# Bug list',
      '',
      '> Written by `npm run qa`. The source is one JSON file per bug in this folder. How to register one: [BUG_REPORT_TEMPLATE.md](../BUG_REPORT_TEMPLATE.md).',
      '',
      `${bs.length} bugs, ${open.length} open.`,
      '',
      ...bs.flatMap(one),
    ].join('\n') + '\n',
  );
  writeFileSync(
    join(BUGS, 'HANDOFF.md'),
    [
      '# To the developer AI',
      '',
      '> Written by `npm run qa`. This is everything you need for the next round of repairs.',
      '',
      `Version ${version}. ${open.length ? `${open.length} open bug(s), the most important first.` : 'No open bug.'}`,
      '',
      'Rules of the round:',
      '',
      '1. Repair the cause, not the test. A test may only be changed when it is wrong; say why in the note.',
      '2. After each repair: `npm run qa -- bug fixed BUG-xxx --note "what was changed"`.',
      '3. The tester then runs `npm run qa -- cycle` (or `npm run qa -- watch` is already running and does it by itself). Only an executed test turns a bug into "verified"; a bug that still fails is "reopened".',
      '4. The round is over when the cycle ends without a failed test and this list is empty.',
      '',
      ...open.flatMap(b => [
        `## ${b.id} (${b.severity}, ${b.status}): ${b.title}`,
        '',
        b.description,
        '',
        `- Reproduce: \`npm run qa -- run ${b.cases.join(' ')}\``,
        `- Expected: ${b.expected}`,
        `- Look at: ${b.suspect.map(s => `\`${s}\``).join(', ')}`,
        `- Suggestion: ${b.recommendation}`,
        ...(b.status === 'reopened' ? [`- Last try: ${b.history.at(-1).note}`] : []),
        '',
      ]),
    ].join('\n') + '\n',
  );
}
