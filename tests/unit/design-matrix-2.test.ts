import { beforeAll, describe, expect, it } from 'vitest';
import type { PartsLibrary } from '../../src/core/parts/library.ts';
import { lib } from '../lib.ts';
import { faults, share } from '../matrix.ts';

describe('every combination of systems, part 2 of 3', () => {
  let L: PartsLibrary;
  beforeAll(async () => {
    L = await lib();
  });
  it.each(share(1))('%s is sound', async (_, d) => expect(await faults(L, d)).toEqual([]), 30000);
});
