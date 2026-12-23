/** Shared by all scripts of the tester package. No dependencies. */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = resolve(dirname(fileURLToPath(import.meta.url)), '..'); // AI_TESTER
export const ROOT = resolve(HERE, '..'); // the program
export const RAW = join(HERE, 'results/raw');
mkdirSync(RAW, { recursive: true });

export const readJson = (f, other) => {
  try {
    return JSON.parse(readFileSync(f, 'utf8'));
  } catch (e) {
    if (existsSync(f)) throw new Error(`${relative(ROOT, f)} is damaged: ${e.message}`);
    return other;
  }
};
export const writeJson = (f, v) => {
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, JSON.stringify(v, null, 1) + '\n');
};
/** results of the tester's own measuring scripts, in one simple form */
export const writeRaw = (suite, tests, more = {}) =>
  writeJson(join(RAW, suite + '.json'), { suite, time: new Date().toISOString(), tests, ...more });

/** everything the program is made of; the tester's own folder and results are not part of it */
const PARTS = [
  'src',
  'electron',
  'public',
  'scripts',
  'index.html',
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'vite.config.ts',
];
const walk = f =>
  statSync(f).isDirectory()
    ? readdirSync(f)
        .sort()
        .flatMap(x => walk(join(f, x)))
    : [f];
export function sourceFiles() {
  return PARTS.map(p => join(ROOT, p))
    .filter(existsSync)
    .flatMap(walk);
}
/** a fingerprint of the program's source: two equal ones mean that nothing was changed */
export function sourceHash() {
  const h = createHash('sha256');
  for (const f of sourceFiles())
    h.update(relative(ROOT, f).split(sep).join('/') + '\0')
      .update(readFileSync(f))
      .update('\0');
  return h.digest('hex').slice(0, 16);
}
export const newest = files => files.reduce((m, f) => Math.max(m, statSync(f).mtimeMs), 0);
export const cases = () => readJson(join(HERE, 'cases.json')).cases;
export const PRIORITY = ['critical', 'high', 'medium', 'low'];
export const SEVERITY = ['Critical', 'High', 'Medium', 'Low'];
