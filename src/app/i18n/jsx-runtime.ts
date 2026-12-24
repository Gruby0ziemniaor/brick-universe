/** React's own runtime, with every visible text translated on its way into an element. `translate="no"` leaves it alone. */
import { Fragment, jsx as jsx0, jsxs as jsxs0 } from 'react/jsx-runtime';
import type { ReactNode } from 'react';
import { lang, tr } from './i18n.ts';
export type { JSX } from 'react';
const SHOWN = ['aria-label', 'title', 'placeholder', 'alt'];
const plain = (v: unknown) => typeof v === 'string' || typeof v === 'number';
const nothing = (v: unknown) => v === null || v === undefined || typeof v === 'boolean';
const inPieces = (c: ReactNode[]) => c.some(v => typeof v === 'string') && c.every(v => plain(v) || nothing(v));
function text(c: ReactNode): ReactNode {
  if (typeof c === 'string') return tr(c);
  if (!Array.isArray(c)) return c;
  // “12 parts” arrives in two pieces: put them together first, so that the ending can follow the number
  if (inPieces(c)) return tr(c.filter(plain).join(''));
  // the text of a button comes behind its icon, and may be in pieces too
  return c.map(v => (typeof v === 'string' ? tr(v) : Array.isArray(v) && inPieces(v) ? tr(v.filter(plain).join('')) : v));
}
function props(type: unknown, p: any) {
  if (lang === 'en' || typeof type !== 'string' || p.translate === 'no') return p;
  const q = { ...p };
  if (q.children !== undefined) q.children = text(q.children);
  for (const k of SHOWN) if (typeof q[k] === 'string') q[k] = tr(q[k]);
  return q;
}
export { Fragment };
export const jsx: typeof jsx0 = (type, p, key) => jsx0(type, props(type, p), key);
export const jsxs: typeof jsxs0 = (type, p, key) => {
  const q = props(type, p);
  // pieces that became one text are a single child
  return Array.isArray(q.children) ? jsxs0(type, q, key) : jsx0(type, q, key);
};
