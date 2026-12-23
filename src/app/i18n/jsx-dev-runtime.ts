import { jsx, jsxs } from './jsx-runtime.ts';
import type { ElementType, Key } from 'react';
export { Fragment } from './jsx-runtime.ts';
export type { JSX } from 'react';
export const jsxDEV = (type: ElementType, props: unknown, key: Key | undefined, many: boolean) => (many ? jsxs : jsx)(type, props, key);
