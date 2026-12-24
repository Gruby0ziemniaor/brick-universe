/**
 * Lists the texts a person can see that have no Polish translation yet.
 * node scripts/i18n.ts            the missing ones
 * node scripts/i18n.ts --all      every text found
 */
import { readdirSync, readFileSync } from 'node:fs';
import ts from 'typescript';

/** files whose strings reach the screen */
const ROOTS = [
  'src/app',
  'src/core/connect',
  'src/core/lab',
  'src/core/manager',
  'src/core/analysis',
  'src/core/ai',
  'src/core/brain',
  'src/core/engineer',
  'src/core/rebuild',
  'src/core/sim',
  'src/core/pricing',
  'src/core/world',
  'src/core/instructions',
  'src/core/project',
  'src/core/model',
  'src/core/control',
  'src/core/connect',
  'src/core/parts',
  'src/core/sets',
  'src/core/library',
];
const SKIP =
  /\/i18n\/|claude\.ts$|claudepage\.ts$|core\.worker\.ts$|theme\.css|brickify\.ts$|compile\.ts$|codec\.ts$|solid\.ts$|infer\.ts$|ldraw-geometry\.ts$|colors\.json|xlsx\.ts$|intent\.ts$|polish\.ts$|vehicles\.ts$/;
/** attributes and properties that never show */
const QUIET = new Set([
  'add',
  'className',
  'style',
  'key',
  'id',
  'type',
  'role',
  'src',
  'href',
  'rel',
  'target',
  'htmlFor',
  'd',
  'fill',
  'stroke',
  'viewBox',
  'accept',
  'inputMode',
  'autoComplete',
  'data-testid',
  'tool',
  'kind',
  'display',
  'position',
  'description',
  'color',
  'background',
  'gridTemplateColumns',
  'v',
  'cls',
  'font',
  'overflow',
  'part',
  'rx',
  'transform',
  'gridTemplateRows',
  'border',
  'flex',
  'inset',
  'padding',
  'margin',
  'cursor',
]);
const isText = (s: string, sure = false) => {
  if (s.startsWith('\0')) return false; // a mark inside the program
  const t = s.replace(/\{\d+\}/g, '').trim();
  if (!/[A-Za-z]{2}/.test(t)) return false;
  if (/^(https?:|\.\/|#|\/|--|var\(|rgba?\(|hsla?\(|calc\(|[a-z]+-[a-z-]+$)/.test(t)) return false;
  if (sure) return true;
  if (/^[\d.]+\*[a-z]/.test(t)) return false; // a mix of control channels
  if (/^[a-z][A-Za-z0-9_]*$/.test(t)) return false; // identifiers
  if (/^[A-Z0-9_]+$/.test(t) && t.length > 3) return false;
  if (/[{}<>=]|;(?! [a-z])|\$\{|^\W+$/.test(t)) return false;
  return /[A-Z][a-z]|[a-z]+[ ,.'][a-z]/i.test(t);
};
export function collect(): Map<string, string> {
  const out = new Map<string, string>();
  const files = ROOTS.flatMap(r => readdirSync(r, { recursive: true, encoding: 'utf8' }).map(f => `${r}/${f}`)).filter(
    f => /\.tsx?$/.test(f) && !SKIP.test(f),
  );
  for (const f of files) {
    const src = ts.createSourceFile(
      f,
      readFileSync(f, 'utf8'),
      ts.ScriptTarget.Latest,
      true,
      f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );
    const at = (n: ts.Node) => `${f}:${src.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
    const put = (s: string, n: ts.Node, sure = false) => {
      const t = s.replace(/\s+/g, ' ').trim();
      if (isText(t, sure) && !out.has(t)) out.set(t, at(n));
    };
    /** a text with {0}, {1}… for what is filled in; null when it is not a text at all */
    const template = (e: ts.Node, k: { n: number }, rest: ts.Node[]): string | null => {
      if (ts.isStringLiteralLike(e)) return e.text;
      if (ts.isParenthesizedExpression(e)) return template(e.expression, k, rest);
      if (ts.isTemplateExpression(e)) {
        let s = e.head.text;
        for (const p of e.templateSpans) {
          rest.push(p.expression);
          s += `{${k.n++}}` + p.literal.text;
        }
        return s;
      }
      if (ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.PlusToken) {
        const a = template(e.left, k, rest),
          b = template(e.right, k, rest);
        if (a === null && b === null) return null;
        const hole = (n: ts.Node) => {
          rest.push(n);
          return `{${k.n++}}`;
        };
        if (a === null) {
          // the left one comes first in the numbering
          k.n = 0;
          rest.length = 0;
          const l = hole(e.left);
          return l + (template(e.right, k, rest) ?? hole(e.right));
        }
        return a + (b ?? hole(e.right));
      }
      return null;
    };
    const visit = (n: ts.Node): void => {
      if (ts.isImportDeclaration(n) || ts.isTypeNode(n) || ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n)) return;
      if (ts.isJsxAttribute(n)) {
        const k = n.name.getText();
        if (QUIET.has(k)) {
          if (n.initializer && ts.isJsxExpression(n.initializer) && k !== 'className' && k !== 'style' && k !== 'key')
            ts.forEachChild(n.initializer, visit);
          return;
        }
      }
      if (ts.isPropertyAssignment(n)) {
        const k = n.name.getText().replace(/['"]/g, '');
        if (QUIET.has(k)) {
          if (!ts.isStringLiteralLike(n.initializer) && !ts.isTemplateExpression(n.initializer)) visit(n.initializer);
          return;
        }
      }
      if (
        ts.isCallExpression(n) &&
        /^(querySelector\w*|closest|matches|getItem|setItem|addEventListener|removeEventListener|getElementById|createElement|setAttribute|getContext|includes|startsWith|endsWith|test|split|replace|join|localeCompare|set|get|has|call|on|mark|body|crossAxle)$/.test(
          ts.isPropertyAccessExpression(n.expression) ? n.expression.name.text : n.expression.getText(),
        )
      ) {
        for (const a of n.arguments) if (!ts.isStringLiteralLike(a) && !ts.isTemplateExpression(a)) visit(a);
        visit(n.expression);
        return;
      }
      if (ts.isJsxElement(n) || ts.isJsxFragment(n)) {
        const kids = n.children;
        const plain = kids.every(c => ts.isJsxText(c) || (ts.isJsxExpression(c) && c.expression && !hasJsx(c.expression)));
        const words = kids.some(c => ts.isJsxText(c) && c.text.trim());
        if (plain && words) {
          const k = { n: 0 },
            rest: ts.Node[] = [];
          let s = '';
          for (const c of kids) {
            if (ts.isJsxText(c)) s += jsxText(c.text);
            else {
              const e = (c as ts.JsxExpression).expression!;
              const t = template(e, k, rest);
              if (t === null) {
                rest.push(e);
                s += `{${k.n++}}`;
              } else s += t;
            }
          }
          put(s, n, true);
          rest.forEach(visit);
        } else
          for (const c of kids) {
            if (ts.isJsxText(c)) put(jsxText(c.text), c, true);
            else visit(c);
          }
        if (ts.isJsxElement(n)) visit(n.openingElement);
        return;
      }
      if (
        ts.isStringLiteralLike(n) ||
        ts.isTemplateExpression(n) ||
        (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken)
      ) {
        const rest: ts.Node[] = [];
        const t = template(n, { n: 0 }, rest);
        if (t !== null) {
          put(t, n);
          rest.forEach(visit);
          return;
        }
      }
      ts.forEachChild(n, visit);
    };
    const hasJsx = (n: ts.Node): boolean =>
      ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n) || ts.isJsxFragment(n) || !!ts.forEachChild(n, c => hasJsx(c) || undefined);
    visit(src);
  }
  return out;
}
/** what React makes of text in JSX */
function jsxText(s: string) {
  const l = s.split('\n');
  return l
    .map((x, i) => (i ? x.trimStart() : x).replace(i < l.length - 1 ? /\s+$/ : /$^/, ''))
    .filter(Boolean)
    .join(' ');
}
/** names, units, keys and file names that are the same in every language */
const SAME =
  /^(((tracks|wheels|stand|tower|line) [a-z]+|(soft|hard) (soft|hard)|\{0\}-speed|hard springs|\{0\} at the back)|(?=.*(\\w\*|\(\?:|\)\?)).*|(\((cm|kg|km|m)[|\/].*)|PLN|USD|GBP|Key[A-Z]|Arrow\w+|Enter|Escape|Home|End|Esc|Del|Alt|((Ctrl|Shift|Alt|Page|Up|Down|[A-Z])( |$|\/ ))+|.*\.(bin|json|ts|ttf|ldr|brick|dat|txt)|[\d{}×+ ·,()]*(cm|km\/h|cm\/s|m\/s|N·cm|rpm|min|s|kg|g|EUR)*|(translateY?\().*|0 .*|[a-z]+\d?[-+!][a-z{}\d]*|\(prefers.*)$/;
const KNOWN = new Set(
  'Brick Universe|PDF|Excel|CSV|Inter|NFC|FD|BrickLink|ROZŁÓŻ KONSTRUKCJĘ|ZŁÓŻ KONSTRUKCJĘ|English|Polski|en-GB|2-digit|pri full|mirrored basis|technic motor|drive+turn|main|AA|AR|SS|s are|s have|claude-opus-5-6|Ctrl Z / Ctrl Y|Ctrl C / X / V|Ctrl G / Ctrl Shift G|H / Alt H|Page Up / Down|parts/{0}|{0} differential and half shafts|module-Other parts|{0}-top|Pickup|Sedan|Taxi|{0} · {1} · {2} × {3} × {4} cm · {5}|{0} N·cm, {1} rpm|{0} m/s ({1} km/h)|{0} min {1} s|{0} × {1} × {2} cm, {3}'.split(
    '|',
  ),
);
/** texts whose pieces are translated one by one or in every form; tests/unit/polish.test.ts shows each of them */
const COMPOSED = new Set([
  '{0} in {1}. Most used: {2}',
  '{0} {1} for {2}. {3} Postage is not included. Most expensive: {4}',
  'Found in the library: {0}',
  '{0} part type{1} not in the database and cannot be shown: {2}',
  '{0} part{1} no mirrored version and {2} left out',
  '{0} fewer pieces on offer than you need.',
  '{0} not attached to the main build. The steps say so.',
  '{0} in this design and may not fit in reality.',
  '{0} from unofficial part files.',
  '{0} to be pushed in between others.',
  'Wanted list saved. {0} no BrickLink colour and cannot be listed.',
  'Shafts turned by the motors, without load: {0}{1}',
  'I can work on the open project:',
  '{0} of {1} instead of {2}.{3}',
  // needs.ts, every form of "Parts: at most 500"
  'at most',
  'at least',
]);
/** texts that would be shown in English in the Polish program */
export async function missing(): Promise<[string, string][]> {
  const { tr } = await import('../src/app/i18n/i18n.ts');
  const { NOUNS, PL, polish } = await import('../src/app/i18n/pl.ts');
  polish();
  const known = new Set(PL.map(x => x[0]));
  // a text without an entry of its own can still be put together from others; no English word may be left in it then
  const words = (s: string) => s.replace(/\{[^}]*\}/g, ' ').match(/\p{L}{2,}/gu) ?? [];
  const polishWords = new Set(PL.flatMap(([, pl]) => words(pl.replace(/[{}|]/g, ' '))).map(w => w.toLowerCase()));
  const english = new Set(PL.flatMap(([en]) => words(en)).filter(w => w === w.toLowerCase() && !polishWords.has(w)));
  const whole = (t: string) => tr(t) !== t && !words(tr(t.replace(/\{\d+\}/g, '7'))).some(w => english.has(w.toLowerCase()));
  return [...collect()].filter(
    ([t]) =>
      !known.has(t) &&
      !KNOWN.has(t) &&
      !(t in NOUNS) &&
      !COMPOSED.has(t.replace(/(?<=^I can work on the open project:).*/, '')) &&
      !SAME.test(t) &&
      !/Never state/.test(t) &&
      !whole(t),
  );
}
if (process.argv[1]?.endsWith('i18n.ts')) {
  const all = collect(),
    l = process.argv.includes('--all') ? [...all] : await missing();
  for (const [t, f] of l) console.log(`${f}\t${t}`);
  console.error(`${l.length} of ${all.size}`);
}
