/** Work one screen asks another to do; the screen picks it up when it is ready. */
import { Store } from './store.ts';
import type { LabReport, TestId } from '../core/lab/lab.ts';
export interface LabRequest {
  test: TestId;
  params: Record<string, number>;
  done: (r: LabReport | null) => void;
}
export const requests = new Store<{ lab: LabRequest | null; pdf: boolean; chat: boolean }>({ lab: null, pdf: false, chat: false });
