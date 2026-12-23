/** A tiny observable store with a React hook. */
import { useSyncExternalStore } from 'react';
export class Store<T extends object> {
  state: T;
  private subs = new Set<() => void>();
  constructor(init: T) {
    this.state = init;
  }
  set(p: Partial<T> | ((s: T) => Partial<T>)) {
    const v = typeof p === 'function' ? p(this.state) : p;
    let ch = false;
    for (const k in v)
      if (!Object.is(v[k], this.state[k])) {
        ch = true;
        break;
      }
    if (!ch) return;
    this.state = { ...this.state, ...v };
    for (const f of [...this.subs]) f();
  }
  subscribe = (f: () => void) => {
    this.subs.add(f);
    return () => {
      this.subs.delete(f);
    };
  };
}
export function useStore<T extends object, R>(s: Store<T>, sel: (t: T) => R): R {
  return useSyncExternalStore(s.subscribe, () => sel(s.state));
}
