import { beforeAll, describe, expect, it } from 'vitest';
import { signature } from '../../src/core/ai/design.ts';
import type { PartsLibrary } from '../../src/core/parts/library.ts';
import { lib } from '../lib.ts';
import { designs, faults, share } from '../matrix.ts';

describe('every combination of systems, part 1 of 3', () => {
  let L: PartsLibrary;
  beforeAll(async () => {
    L = await lib();
  });
  it.each(share(0))('%s is sound', async (_, d) => expect(await faults(L, d)).toEqual([]), 30000);
  it('covers more than two hundred designs, each of them different', () => {
    expect(designs.length).toBeGreaterThan(200);
    expect(new Set(designs.map(signature)).size).toBe(designs.length);
  });
});
