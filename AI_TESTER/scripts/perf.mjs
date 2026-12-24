/**
 * Measures speed, memory and stability of the finished build (dist/) and of the physics alone.
 * Usage: node AI_TESTER/scripts/perf.mjs [--baseline]      GPU=1 uses the real graphics card.
 * Writes results/raw/perf.json. Limits: config/budgets.json. --baseline stores the numbers as the ones to compare with later.
 */
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { HERE, readJson, ROOT, writeJson, writeRaw } from './lib.mjs';
import { serve } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const B = readJson(join(HERE, 'config/budgets.json'));
const PORT = 4190;
/** only measure and write the plain numbers to this file: the second measurement for PRF-09 */
const AGAIN = process.argv.includes('--again') && process.argv[process.argv.indexOf('--again') + 1];
const round = (v, d = 0) => Math.round(v * 10 ** d) / 10 ** d;
const tests = [];
const add = (id, title, status, values, error = '') => {
  tests.push({ id, title, status, values, error });
  console.log(`${status.padEnd(8)} [${id}] ${title}\n         ${JSON.stringify(values)}${error ? '\n         ' + error : ''}`);
};
const judge = (id, title, values, bad) => add(id, title, bad.length ? 'failed' : 'passed', values, bad.join('; '));

// ---- 1. physics without drawing; first and alone, so that nothing else uses the processor -------------------------------------
// Always three times, one after the other, and the middle one counts for each model: on a shared computer the same code differs by a quarter
// from one run to the next, which a single run would report as a fault, or hide.
const runs = [];
for (let i = 0; i < 3; i++)
  runs.push(
    JSON.parse(
      (await promisify(execFile)(process.execPath, ['--no-warnings', join(HERE, 'scripts/perf-core.mts')], { cwd: ROOT, maxBuffer: 1e8 }))
        .stdout,
    ),
  );
const core = Object.fromEntries(Object.keys(runs[0]).map(k => [k, runs.map(r => r[k]).sort((a, b) => a.realTime - b.realTime)[1]]));
judge(
  'PRF-01',
  'physics keeps up with real time for every example model',
  Object.fromEntries(
    Object.entries(core).map(([k, v]) => [
      k,
      `${round(v.realTime, 2)}x, mean ${round(v.meanStepMs, 2)} ms, p99 ${round(v.p99StepMs, 2)} ms, worst ${round(v.worstStepMs)} ms, ${v.bodies} bodies, strength checks ${v.checks} per second taking ${v.checkMs} ms`,
    ]),
  ),
  Object.entries(core).flatMap(([k, v]) => [
    ...(v.realTime < B.any.physicsRealTime[k] ? [`${k}: ${round(v.realTime, 2)}x real time, needed ${B.any.physicsRealTime[k]}x`] : []),
    ...(v.worstStepMs > B.any.worstStepMs ? [`${k}: one step took ${round(v.worstStepMs)} ms`] : []),
    ...(v.checkMs > B.any.checkMsPerSecond
      ? [`${k}: strength checks need ${v.checkMs} ms in every second, allowed ${B.any.checkMsPerSecond}`]
      : []),
  ]),
);

// ---- 2. the program itself ------------------------------------------------------------------------------------------------
const server = await serve(join(ROOT, 'dist'), PORT);
const gpu = !!process.env.GPU;
const browser = await chromium.launch({
  args: [
    ...(gpu
      ? ['--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit']
      : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
    '--enable-precise-memory-info',
  ],
});
/** memory of all processes of this browser, MB; null where the system does not tell */
async function processes() {
  const c = await browser.newBrowserCDPSession();
  const { processInfo } = await c.send('SystemInfo.getProcessInfo');
  await c.detach();
  const cpu = Object.fromEntries(
    ['browser', 'renderer', 'GPU'].map(t => [t, processInfo.filter(p => p.type === t).reduce((s, p) => s + p.cpuTime, 0)]),
  );
  let rss = null;
  try {
    const kb = pid =>
      process.platform === 'linux'
        ? +/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, 'utf8'))[1]
        : process.platform === 'win32'
          ? +execFileSync('powershell', ['-NoProfile', '-Command', `(Get-Process -Id ${+pid}).WorkingSet64`], { encoding: 'utf8' }) / 1024
          : +execFileSync('ps', ['-o', 'rss=', '-p', String(+pid)], { encoding: 'utf8' });
    rss = round(processInfo.reduce((s, p) => s + kb(p.id), 0) / 1024);
  } catch {
    /* unknown */
  }
  return { cpu, rss, at: performance.now() };
}
const page = await (await browser.newContext({ viewport: { width: 1440, height: 860 } })).newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('dialog', d => void d.accept());
const cdp = await page.context().newCDPSession(page);
await cdp.send('Performance.enable');
const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
const heap = async () => {
  await cdp.send('HeapProfiler.collectGarbage');
  return round((await metrics()).JSHeapUsedSize / 1e6, 1);
};
const url = `http://localhost:${PORT}/`;
const t0 = performance.now();
await page.goto(url);
await page.waitForSelector('.home', { timeout: 60_000 });
await page.getByRole('button', { name: 'New project', exact: true }).waitFor();
const startMs = round(performance.now() - t0);
await page.getByRole('button', { name: 'New project', exact: true }).click();
await page.waitForSelector('.tools');
await page.waitForFunction(() => window.__app?.engine);
const info = await page.evaluate(() => ({ gpu: window.__app.engine.gpu, software: window.__app.engine.software }));
judge(
  'PRF-02',
  'the program is ready soon after the start (empty browser cache)',
  { startMs },
  startMs > B.any.startMs ? [`${startMs} ms, allowed ${B.any.startMs}`] : [],
);

const house = JSON.parse(readFileSync(join(ROOT, 'tests/models/house.json'), 'utf8')).items;
const sizes = { small: 150, medium: house.length, large: house.length * 11 };
/** frame times while the camera turns, with the processor time used by each process */
async function frames(n, turn) {
  const p0 = await processes(),
    m0 = await metrics();
  const f = await page.evaluate(
    async ([n, turn]) => {
      const e = window.__app.engine;
      e.continuous = true;
      const out = [];
      await new Promise(ok => {
        let last = 0,
          i = 0;
        const c = e.camera.position.clone().sub(e.controls.target);
        const f = now => {
          if (i++) out.push(now - last);
          last = now;
          if (turn) {
            const a = 0.02,
              x = c.x * Math.cos(a) - c.z * Math.sin(a);
            c.z = c.x * Math.sin(a) + c.z * Math.cos(a);
            c.x = x;
            e.camera.position.copy(e.controls.target).add(c);
          }
          i <= n ? requestAnimationFrame(f) : ok();
        };
        requestAnimationFrame(f);
      });
      e.continuous = false;
      const r = e.renderer.info.render;
      return { out, triangles: r.triangles, calls: r.calls };
    },
    [n, turn],
  );
  const p1 = await processes(),
    m1 = await metrics();
  const s = f.out.slice(3).sort((a, b) => a - b),
    q = x => s[Math.min(s.length - 1, Math.floor(s.length * x))];
  const wall = (p1.at - p0.at) / 1000;
  return {
    fps: round(1000 / (s.reduce((a, b) => a + b, 0) / s.length), 1),
    p50Ms: round(q(0.5), 1),
    p95Ms: round(q(0.95), 1),
    p99Ms: round(q(0.99), 1),
    worstMs: round(s.at(-1), 1),
    spikes: s.filter(x => x > Math.max(q(0.5) * 3, q(0.5) + 25)).length,
    frames: s.length,
    triangles: f.triangles,
    drawCalls: f.calls,
    cpuPercent: Object.fromEntries(Object.entries(p1.cpu).map(([k, v]) => [k, round(((v - p0.cpu[k]) / wall) * 100)])),
    scriptShare: round((m1.ScriptDuration - m0.ScriptDuration) / wall, 2),
    ramMB: p1.rss,
  };
}
const size = {};
for (const [name, parts] of Object.entries(sizes)) {
  const r = await page.evaluate(
    async ([house, parts]) => {
      const a = window.__app;
      const t = f => {
        const s = performance.now();
        f();
        return Math.round(performance.now() - s);
      };
      await a.lib.ensure([...new Set(house.map(b => b.part))]);
      const all = [];
      for (let i = 0; all.length < parts; i++)
        for (const b of house)
          if (all.length < parts)
            all.push({
              part: b.part,
              color: b.color,
              m: [b.m[0] + (i % 4) * 900, b.m[1], b.m[2] + Math.floor(i / 4) * 900, ...b.m.slice(3)],
            });
      const showMs = t(() => a.model.replaceAll(all, [], [], 'Test'));
      a.editor.frame(false);
      await new Promise(r => setTimeout(r, 1200));
      const selectAllMs = t(() => a.editor.selectAll()),
        paintMs = t(() => a.editor.paint(1)),
        undoMs = t(() => a.editor.undo());
      a.editor.select([a.model.bricks.keys().next().value]);
      const moveMs = t(() => a.editor.nudge([0, -8, 0]));
      a.editor.undo();
      a.editor.select([]);
      return { parts: a.model.bricks.size, showMs, selectAllMs, paintMs, undoMs, moveMs };
    },
    [house, parts],
  );
  const f = await frames(gpu ? 240 : name === 'large' ? 30 : 50, true);
  await page.locator('.gl canvas').first().focus();
  // saving is measured three times and the middle value counts: without a graphics card one more picture that happens to be drawn
  // in between takes as long as the saving itself
  const saves = [];
  for (let i = 0; i < 3; i++) {
    // a real change every time: without one there would be nothing to save, and the time would mean nothing
    const changed = await page.evaluate(async () => {
      const a = window.__app;
      // saving by itself, a second and a half after a change, would come first
      a.app.set({ settings: { ...a.app.state.settings, autosave: false } });
      a.editor.select([a.model.bricks.keys().next().value]);
      a.editor.nudge([0, -8, 0]);
      // the pictures that show the change are not part of the saving
      for (let k = 0; k < 4; k++) await new Promise(requestAnimationFrame);
      return a.app.state.dirty;
    });
    if (!changed) throw new Error('The model was not changed, so saving it cannot be measured');
    const s0 = performance.now();
    await page.keyboard.press('Control+s');
    await page.waitForFunction(() => !window.__app.app.state.dirty, null, { timeout: 60_000 });
    saves.push(performance.now() - s0);
    await page.waitForTimeout(400);
  }
  const saveMs = round(saves.sort((a, b) => a - b)[1]);
  await page.getByRole('button', { name: 'All projects' }).click();
  await page.waitForSelector('.home');
  // opening is measured three times after a fresh start of the page and the middle value counts; a single one jumps by a second
  const opens = [];
  let heapHome = 0;
  for (let i = 0; i < 3; i++) {
    await page.reload();
    await page.waitForSelector('[data-testid=project-card]');
    // the start has its own number (startMs); opening is measured when the start is over
    await page.waitForTimeout(1500);
    heapHome = await heap();
    const o0 = performance.now();
    await page.getByTestId('project-card').first().click();
    await page.waitForFunction(n => window.__app?.model?.bricks.size === n && document.querySelector('.tools'), r.parts, {
      timeout: 90_000,
    });
    opens.push(round(performance.now() - o0));
  }
  const openMs = opens.sort((a, b) => a - b)[opens.length >> 1];
  await page.waitForTimeout(800);
  size[name] = { ...r, ...f, saveMs, openMs, heapMB: await heap(), heapEmptyMB: heapHome };
  const v = size[name],
    bad = [];
  for (const k of ['selectAllMs', 'paintMs', 'undoMs', 'moveMs'])
    if (v[k] > B.any.actionMs[name]) bad.push(`${k} ${v[k]}, allowed ${B.any.actionMs[name]}`);
  for (const [k, l] of [
    ['saveMs', B.any.saveMs],
    ['openMs', B.any.openMs],
    ['heapMB', B.any.heapMB],
    ['drawCalls', B.any.drawCalls],
  ])
    if (v[k] > l[name]) bad.push(`${k} ${v[k]}, allowed ${l[name]}`);
  judge(
    { small: 'PRF-03', medium: 'PRF-04', large: 'PRF-05' }[name],
    `${name} project (${r.parts} parts): editing, saving, opening and memory stay within the limits`,
    v,
    bad,
  );
}

// ---- 3. the world while driving ----------------------------------------------------------------------------------------------
const car = JSON.parse(readFileSync(join(ROOT, 'tests/models/red_supercar.json'), 'utf8'));
const loadCar = () =>
  page.evaluate(async r => {
    const a = window.__app;
    await a.lib.ensure(r.items.map(i => i.part));
    a.model.replaceAll(r.items, r.groups ?? [], r.controls ?? [], 'Test');
  }, car);
const go = n => page.locator('nav').getByRole('button', { name: n }).click();
await loadCar();
const w0 = performance.now();
await go('World');
await page.waitForSelector('[data-testid=hud]', { timeout: 90_000 });
const worldOpenMs = round(performance.now() - w0);
await page.waitForTimeout(1500);
await page.locator('.gl canvas').first().focus();
await page.keyboard.down('w');
const world = { openMs: worldOpenMs, ...(await frames(gpu ? 600 : 40, false)), pace: 0 };
world.pace = round(await page.evaluate(() => window.__app.world.arena.pace), 2);
await page.keyboard.up('w');
await go('Build');
await page.waitForSelector('.tools');

const fpsBad = [];
for (const [k, v] of [...Object.entries(size), ['world', world]]) {
  if (v.fps < B.gpu.fps[k]) fpsBad.push(`${k}: ${v.fps} fps, needed ${B.gpu.fps[k]}`);
  if (v.p95Ms > B.gpu.p95Ms[k]) fpsBad.push(`${k}: p95 ${v.p95Ms} ms, allowed ${B.gpu.p95Ms[k]}`);
  if (v.spikes / v.frames > B.gpu.spikeShare) fpsBad.push(`${k}: ${v.spikes} spikes in ${v.frames} frames`);
}
const fps = Object.fromEntries(
  [...Object.entries(size), ['world', world]].map(([k, v]) => [
    k,
    `${v.fps} fps, p50 ${v.p50Ms}, p95 ${v.p95Ms}, p99 ${v.p99Ms}, worst ${v.worstMs} ms, spikes ${v.spikes}/${v.frames}`,
  ]),
);
if (info.software)
  add(
    'PRF-06',
    'smooth pictures while building and driving',
    'blocked',
    { ...fps, worldPace: world.pace },
    `No graphics card here (${info.gpu}). These numbers show software drawing, not what a user sees. Run again with GPU=1 on a computer with a card.`,
  );
else judge('PRF-06', 'smooth pictures while building and driving', { ...fps, worldPace: world.pace }, fpsBad);

// ---- 4. leaks: the same round again and again ----------------------------------------------------------------------------------
const rounds = [];
for (let i = 0; i < (AGAIN ? 0 : 6); i++) {
  await loadCar();
  for (const s of ['World', 'Test lab', 'Manual', 'Build']) {
    await go(s);
    await page.waitForTimeout(900);
  }
  await page.waitForSelector('.tools');
  await page.getByRole('button', { name: 'All projects' }).click();
  await page.waitForSelector('.home');
  await page.getByTestId('project-card').first().click();
  await page.waitForSelector('.tools');
  await page.waitForTimeout(500);
  rounds.push({
    heapMB: await heap(),
    ...(await page.evaluate(() => ({
      geometries: window.__app.engine.renderer.info.memory.geometries,
      textures: window.__app.engine.renderer.info.memory.textures,
    }))),
  });
}
/** growth per round after the first two, which fill the caches */
const slope = k => {
  const y = rounds.slice(2).map(r => r[k]),
    n = y.length,
    mx = (n - 1) / 2,
    my = y.reduce((a, b) => a + b, 0) / n;
  return round(y.reduce((s, v, i) => s + (i - mx) * (v - my), 0) / y.reduce((s, _, i) => s + (i - mx) ** 2, 0), 2);
};
const leak = { heapMBPerRound: slope('heapMB'), geometriesPerRound: slope('geometries'), texturesPerRound: slope('textures'), rounds };
judge('PRF-07', 'no memory leak: six rounds through all screens', leak, [
  ...(leak.heapMBPerRound > B.any.leakMBPerRound ? [`${leak.heapMBPerRound} MB more in every round`] : []),
  ...(leak.geometriesPerRound > B.any.leakGeometriesPerRound ? [`${leak.geometriesPerRound} shapes more in every round`] : []),
]);
judge('PRF-08', 'no errors during all measurements', { errors: errors.length }, errors.slice(0, 5));
await browser.close();
server.close();

// ---- 5. compare with the stored numbers of the same machine ---------------------------------------------------------------------
const machine = `${os.cpus()[0]?.model.trim()} x${os.cpus().length}, ${info.gpu}`;
const flat = { startMs, worldOpenMs };
for (const [k, v] of Object.entries(core)) flat[`physics ${k} meanStepMs`] = v.meanStepMs;
for (const [k, v] of Object.entries(size)) for (const x of ['showMs', 'saveMs', 'openMs', 'heapMB', 'p50Ms']) flat[`${k} ${x}`] = v[x];
if (AGAIN) {
  writeJson(AGAIN, flat);
  process.exit(0);
}
const BASE = join(HERE, 'baseline/perf.json');
const base = readJson(BASE, {});
if (process.argv.includes('--baseline') || !base[machine]) {
  writeJson(BASE, { ...base, [machine]: flat });
  add(
    'PRF-09',
    'nothing got much slower than the stored numbers of this machine',
    'blocked',
    {},
    'First run on this machine: the numbers were stored, the next run compares with them.',
  );
} else {
  const old = base[machine];
  const slower = v =>
    Object.keys(v).filter(k => old[k] && v[k] > old[k] * B.regression.factor && v[k] - old[k] > (k.startsWith('physics') ? 0.2 : 60));
  // times on a shared computer jump, so a slow-down counts only when a second, complete measurement shows it again
  let slow = slower(flat),
    note = '';
  const first = slow;
  if (slow.length) {
    console.log(`slower than before: ${slow.join(', ')}. Measuring a second time ...`);
    const file = join(HERE, 'results/perf-again.json');
    await promisify(execFile)(process.execPath, [fileURLToPath(import.meta.url), '--again', file], { cwd: ROOT, maxBuffer: 1e8 });
    const second = readJson(file);
    slow = slower(second).filter(k => first.includes(k));
    note = first.map(k => `${k}: ${flat[k]}, second time ${second[k]}, before ${old[k]}`).join('; ');
  }
  judge(
    'PRF-09',
    'nothing got much slower than the stored numbers of this machine',
    { compared: Object.keys(flat).length, slowerOnce: note || 0, slowerTwice: slow.length },
    slow.length ? [note] : [],
  );
}

// ---- 6. where the time goes, and what would help -------------------------------------------------------------------------------
const advice = [];
for (const [k, v] of Object.entries(size)) {
  const perCall = v.triangles / Math.max(1, v.drawCalls);
  if (v.drawCalls > 800 && perCall < 2000)
    advice.push(
      `${k}: ${v.drawCalls} draw calls with only ${round(perCall)} triangles each. Put more bricks of one part and colour into one call (src/render/bricks.ts).`,
    );
  if (v.triangles > 4e6)
    advice.push(
      `${k}: ${round(v.triangles / 1e6, 1)} million triangles per frame. Use the simpler shapes earlier for far bricks (budget in src/render/engine.ts).`,
    );
  if (v.scriptShare > 0.6)
    advice.push(
      `${k}: the program's own code uses ${round(v.scriptShare * 100)} % of a processor core while the camera turns. Look for work repeated in every frame.`,
    );
  if (v.openMs > B.any.openMs[k] * 0.6)
    advice.push(`${k}: opening takes ${v.openMs} ms. Load part shapes in the background (src/core/parts/library.ts, ensure).`);
  if (v.heapMB > B.any.heapMB[k] * 0.7) advice.push(`${k}: ${v.heapMB} MB of memory. Share shapes between bricks of the same part.`);
}
const slowest = Object.entries(core).sort((a, b) => a[1].realTime - b[1].realTime)[0];
advice.push(
  `Physics: the heaviest example is ${slowest[0]} with ${round(slowest[1].realTime, 1)}x real time and ${slowest[1].bodies} moving bodies (${round(slowest[1].meanStepMs, 2)} ms per step at 240 steps a second).` +
    (slowest[1].realTime < 2
      ? ' On a slow computer it cannot keep up; fewer bodies or solver rounds would help (src/core/sim/simulation.ts).'
      : ''),
);
for (const [k, v] of Object.entries(core))
  if (v.worstStepMs > v.meanStepMs * 12 && v.worstStepMs > 12)
    advice.push(
      `Physics of ${k}: a single step took ${round(v.worstStepMs)} ms, ${round(v.worstStepMs / v.meanStepMs)} times the mean. That is felt as a jerk.`,
    );
for (const [k, v] of Object.entries(core))
  if (v.checkMs > 300)
    advice.push(
      `Physics of ${k}: ${v.checks} strength checks per second keep a second processor core busy for ${v.checkMs} ms of every second. Check only for real blows (src/core/sim/simulation.ts, resolveImpacts).`,
    );
if (info.software) advice.push('Frame rates were measured without a graphics card and say nothing about a normal computer.');
writeRaw('perf', tests, {
  machine,
  software: info.software,
  memoryGB: round(os.totalmem() / 2 ** 30),
  system: `${os.type()} ${os.release()}`,
  core,
  size,
  world,
  leak,
  advice,
});
console.log('\nWhat would help:\n- ' + advice.join('\n- '));
process.exitCode = tests.some(t => t.status === 'failed') ? 1 : 0;
