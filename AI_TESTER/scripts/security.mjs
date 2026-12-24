/**
 * Security checks that need no running program: settings of the desktop window, page policy, secrets in the source,
 * dangerous functions, known holes in the libraries. Writes results/raw/security.json.
 * Usage: node AI_TESTER/scripts/security.mjs
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, writeRaw } from './lib.mjs';

const tests = [];
const check = (id, title, f) => {
  const t = Date.now();
  try {
    const r = f();
    tests.push({
      id,
      title,
      status: r.blocked ? 'blocked' : r.bad.length ? 'failed' : 'passed',
      error: r.blocked ?? r.bad.slice(0, 12).join('\n'),
      note: r.note,
      ms: Date.now() - t,
    });
  } catch (e) {
    tests.push({ id, title, status: 'failed', error: String(e.message ?? e).slice(0, 500), ms: Date.now() - t });
  }
};
const files = (dir, rx) =>
  readdirSync(join(ROOT, dir), { recursive: true })
    .map(f => join(dir, String(f)))
    .filter(f => rx.test(f) && statSync(join(ROOT, f)).isFile());
const read = f => readFileSync(join(ROOT, f), 'utf8');
const CODE = [
  ...files('src', /\.(ts|tsx|css|json)$/),
  ...files('electron', /\.ts$/),
  ...files('scripts', /\.(ts|mjs)$/),
  'index.html',
  'package.json',
];

check('SEC-10', 'desktop window: isolated page, sandbox on, no Node inside the page', () => {
  const m = read('electron/main.ts');
  const want = {
    'contextIsolation: true': /contextIsolation:\s*true/,
    'sandbox: true': /sandbox:\s*true/,
    'nodeIntegration: false': /nodeIntegration:\s*false/,
    'new windows are controlled': /setWindowOpenHandler/,
    'navigation is guarded': /will-navigate/,
    'permissions are decided by the program': /setPermissionRequestHandler/,
    'only its own page may call the program': /senderFrame/,
  };
  const bad = Object.entries(want).flatMap(([n, rx]) => (rx.test(m) ? [] : ['missing: ' + n]));
  for (const x of [
    'webSecurity: false',
    'allowRunningInsecureContent: true',
    'nodeIntegration: true',
    'enableRemoteModule',
    'NODE_TLS_REJECT_UNAUTHORIZED',
  ])
    if (m.includes(x)) bad.push('found: ' + x);
  return { bad };
});
check('SEC-11', 'page policy: only own scripts, no eval, no plug-ins', () => {
  const bad = [];
  for (const f of ['index.html', ...(existsSync(join(ROOT, 'dist/index.html')) ? ['dist/index.html'] : [])]) {
    const c = /Content-Security-Policy"\s+content="([^"]+)"/.exec(read(f))?.[1];
    if (!c) {
      bad.push(f + ': no Content-Security-Policy');
      continue;
    }
    const d = Object.fromEntries(
      c
        .split(';')
        .map(x => x.trim().split(/\s+/))
        .map(([k, ...v]) => [k, v.join(' ')]),
    );
    if (/'unsafe-inline'|'unsafe-eval'|\*|https?:/.test(d['script-src'] ?? d['default-src'] ?? '*'))
      bad.push(`${f}: script-src ${d['script-src']}`);
    if (/\*|https?:/.test(d['connect-src'] ?? '*')) bad.push(`${f}: connect-src ${d['connect-src']}`);
    if (d['object-src'] !== "'none'") bad.push(`${f}: object-src ${d['object-src']}`);
  }
  return { bad };
});
check('SEC-12', 'no secret keys in the source or the finished build', () => {
  const rx = [
    /sk-ant-[\w-]{16,}/,
    /AKIA[0-9A-Z]{16}/,
    /ghp_[A-Za-z0-9]{30,}/,
    /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
    /AIza[0-9A-Za-z_-]{35}/,
    /xox[bap]-[0-9A-Za-z-]{20,}/,
  ];
  const all = [...CODE, ...files('tests', /\.(ts|json)$/), ...(existsSync(join(ROOT, 'dist')) ? files('dist', /\.(js|html|css)$/) : [])];
  const bad = all.flatMap(f => {
    // long runs of base64 are packed binary files (the physics engine); any pattern turns up in them by chance
    const t = read(f).replace(/[A-Za-z0-9+/=]{400,}/g, ' ');
    return rx.filter(r => r.test(t)).map(r => `${f}: looks like ${r.source.slice(0, 20)}`);
  });
  for (const f of ['.env', '.env.local', 'credentials.json']) if (existsSync(join(ROOT, f))) bad.push(f + ' lies in the project');
  return { bad, note: `${all.length} files searched` };
});
check('SEC-13', 'no functions in the source that run text as code', () => ({
  bad: CODE.filter(f => /\.tsx?$/.test(f) && !f.startsWith('scripts')).flatMap(f =>
    read(f)
      .split('\n')
      .flatMap((l, i) =>
        /\beval\(|new Function\(|\.innerHTML\s*=|dangerouslySetInnerHTML|document\.write\(|insertAdjacentHTML/.test(l)
          ? [`${f}:${i + 1}: ${l.trim().slice(0, 100)}`]
          : [],
      ),
  ),
}));
check('SEC-14', 'only known services are named in the source', () => {
  const ok = ['schemas.openxmlformats.org', 'api.bricklink.com', 'rebrickable.com', 'api.anthropic.com', 'www.bricklink.com', 'www.w3.org'];
  // pages the dimensions of real vehicles were read from: links a person can open, never asked by the program itself
  // and the building instructions of a set at LEGO, see docs/ARCHITECTURE.md
  const links = { 'src/core/ai/vehicles.ts': ['en.wikipedia.org', 'newsroom.porsche.com'], 'src/app/panels/Kit.tsx': ['www.lego.com'] };
  const bad = CODE.filter(f => /\.tsx?$/.test(f) && !f.startsWith('scripts')).flatMap(f =>
    [...read(f).matchAll(/https?:\/\/([\w.-]+)/g)].filter(m => !ok.includes(m[1]) && !links[f]?.includes(m[1])).map(m => `${f}: ${m[0]}`),
  );
  bad.push(
    ...CODE.filter(f => /\.tsx?$/.test(f) && /fetch\([^)]*(\.source\b|\binstructions\()/.test(read(f))).map(
      f => `${f} loads the page of a link`,
    ),
  );
  if (
    /['"`]http:\/\/(?!localhost|schemas|www\.w3)/.test(
      CODE.filter(f => f.startsWith('electron'))
        .map(read)
        .join(),
    )
  )
    bad.push('an address without encryption in electron/');
  return { bad };
});
check('SEC-15', 'the libraries that ship with the program have no known serious holes', () => {
  let t;
  try {
    t = execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['audit', '--omit=dev', '--json'], {
      cwd: ROOT,
      encoding: 'utf8',
      timeout: 90_000,
      shell: process.platform === 'win32',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch (e) {
    t = e.stdout ?? '';
  }
  let j;
  try {
    j = JSON.parse(t);
  } catch {
    return { blocked: 'npm audit gave no answer (no network?)', bad: [] };
  }
  if (!j.metadata) return { blocked: 'npm audit: ' + (j.message ?? j.error?.summary ?? 'no answer').slice(0, 200), bad: [] };
  const v = j.metadata.vulnerabilities;
  return {
    bad: Object.values(j.vulnerabilities)
      .filter(x => ['high', 'critical'].includes(x.severity))
      .map(x => `${x.name}: ${x.severity}`),
    note: `critical ${v.critical}, high ${v.high}, moderate ${v.moderate}, low ${v.low}`,
  };
});
writeRaw('security', tests);
for (const t of tests)
  console.log(
    `${t.status.padEnd(8)} [${t.id}] ${t.title}${t.note ? ' - ' + t.note : ''}${t.error ? '\n         ' + t.error.replaceAll('\n', '\n         ') : ''}`,
  );
process.exitCode = tests.some(t => t.status === 'failed') ? 1 : 0;
