/**
 * LEGO Technic motorcycle, engine, gearbox and pump jack: machines that stand or roll on their own and show one mechanism each,
 * built without studs. Figures are in modules; forward is -z.
 */
import { add, cross, mulS, type V3 } from '../math.ts';
import { chainLoop, facing, MOD as M, Tech } from './studless.ts';
import type { Paint } from './machines.ts';

const both = (f: (s: number) => void) => [-1, 1].forEach(f);

/**
 * Motorcycle with a chain to the rear wheel. The steering head leans by 36.9 degrees: a triangle of 3, 4 and 5 modules, so the
 * leaning frame meets the holes of the upright one at two places five modules apart. The front fork follows the road by itself,
 * because its axis meets the ground ahead of the wheel. Two small wheels at the side keep it upright.
 */
export function motorcycle(k: Tech, c: Paint) {
  const zr = 11,
    zf = -14;
  const X: V3 = [1, 0, 0],
    head: V3 = [0, -12, -5],
    u: V3 = [0, -0.8, 0.6],
    v: V3 = [0, 0.6, 0.8];
  /** a place in the leaning frame: across, up along the steering axis, back */
  const lean = (x: number, a: number, b: number): V3 => add(add([x, 0, 0], head), add(mulS(u, a), mulS(v, b)));
  const put = (id: string, col: number, p: V3, x: V3, y: V3) => k.put(id, col, p[0] * M, p[1] * M, p[2] * M, facing(x, y));
  const slope = (x: number, mid: V3, way: V3) => put('32525', c.main, [x, mid[1], mid[2]], cross(X, way), X);
  k.body('chassis', () => {
    k.group('Frame', () => {
      both(s => {
        k.bar([s * 3, -12, -5], [s * 3, -12, 9], 'x', c.frame);
        k.bar([s * 3, -8, -8], [s * 3, -8, 4], 'x', c.frame);
        k.bar([s * 3, -4, -6], [s * 3, -4, 6], 'x', c.frame);
        k.frameOf('5x7', [s * 4, -10, 4], 'z', 'x', c.frame);
        // from the rear axle up to the frame, and from the steering head down to the engine
        slope(s * 3, [0, -4, 8], [0, -0.8, -0.6]);
        slope(s * 4, [0, -4, -5], [0, 0.8, 0.6]);
        k.bar([s * 4, -4, 2], [s * 4, -4, 8], 'x', c.frame);
        k.bar([s * 2, -8, -6], [s * 2, -4, -6], 'x', c.frame);
        k.bar([s * 2, -8, 4], [s * 2, 4, 4], 'x', c.frame);
      });
      k.bar([3, 0, -2], [3, 0, 4], 'x', c.frame);
      k.bar([2, 0, -2], [2, 0, 2], 'x', c.frame);
      put('64178', c.frame, head, cross(v, u), v);
    });
    k.group('Battery', () => k.part('58119', 72, [0, -5, -1], 'z', 'y'));
    k.group('Chain drive', () =>
      k.engine('M', [1, 0, 0], '-x', '-z', { name: 'Drive', mode: 'speed', speed: 1, pos: 'drive', invert: true }),
    );
    k.group('Tank and seat', () => {
      k.frameOf('5x7', [0, -12, 0], 'z', 'y', c.frame);
      k.frameOf('5x7', [0, -12, 7], 'z', 'y', c.frame);
      for (const z of [-3, -1, 1, 3]) k.bar([-2, -13, z], [2, -13, z], 'y', c.main);
      both(s => k.bar([s, -14, -1], [s, -14, 3], 'y', c.main));
      for (const z of [4, 6, 8, 10]) k.bar([-2, -13, z], [2, -13, z], 'y', 0);
    });
  });
  k.group('Chain drive', () => {
    k.body('front gear', () => {
      k.rod([1, 0, 0], [5, 0, 0]);
      k.gear(16, [4 * M, 0, 0], X);
      k.collar([5, 0, 0], 'x');
    });
    k.body('chain', () => chainLoop(k, 4, [0, 0, 16], [0, zr, 40], 0));
  });
  k.group('Rear wheel', () =>
    k.body('rear wheel', () => {
      k.rod([-4, 0, zr], [5, 0, zr]);
      k.part('88517', c.accent, [0, 0, zr], 'z', 'y');
      k.part('11957', 256, [0, 0, zr], 'z', 'y');
      k.gear(40, [4 * M, 0, zr * M], X);
      for (const x of [-4, -2, 5]) k.collar([x, 0, zr], 'x');
    }),
  );
  k.group('Fork', () => {
    k.body('fork', () => {
      put('50451', 0, lean(0, -0.5, 0), u, X);
      for (const [a, s] of [
        [-6, 1],
        [-8, -1],
        [6, 1],
      ])
        put('42003', c.frame, lean(s, a, 0), u, [s, 0, 0]);
      for (const a of [-6, -8]) put('32524', c.frame, lean(0, a, -1), cross(v, X), v);
      put('32525', 0, lean(0, 6, 1), cross(v, X), v);
      both(s => put('73507', c.main, lean(s * 3, -11, 0), cross(v, u), v));
    });
    k.body('front wheel', () => {
      k.rod([-4, 0, zf], [4, 0, zf]);
      k.part('88517', c.accent, [0, 0, zf], 'z', 'y');
      k.part('11957', 256, [0, 0, zf], 'z', 'y');
      for (const x of [-4, -2, 2, 4]) k.collar([x, 0, zf], 'x');
    });
  });
  k.group('Side wheels', () =>
    k.body('side wheels', () => {
      k.rod([-7.5, 4, 4], [7.5, 4, 4]);
      both(s => {
        k.part('4185', 71, [s * 7, 4, 4], 'z', 'y');
        k.part('2815', 0, [s * 7, 4, 4], 'z', 'y');
        for (const x of [3, 6]) k.collar([s * x, 4, 4], 'x', x === 6);
      });
    }),
  );
}

/**
 * Stand for a machine that does not roll: a frame of 11 x 15 lying at height y, four feet, and the battery box at its side.
 * `feet` are the middles of the T-shaped feet; the battery stands left of the frame.
 */
function stand(k: Tech, c: Paint, y: number, long: 'x' | 'z', feet: 'inside' | 'ends') {
  k.group('Stand', () => {
    k.frameOf('11x15', [0, y, 0], long, 'y', c.frame);
    both(s =>
      both(t => {
        if (feet === 'inside') k.tee([s * 4, y, t * 3], 'y', 'z', c.frame);
        else if (long === 'z') k.tee([s * 3, y, t * 8], 'y', 'x', c.frame);
        else k.tee([s * 5, y, t * 6], 'y', 'x', c.frame);
      }),
    );
  });
  k.group('Battery', () => {
    const x = long === 'z' ? -6 : -8;
    k.bar([x, y, -5], [x, y, 5], 'x', c.frame);
    for (const z of [-5, 5]) k.bar([x - 1, y - 2, z], [x - 1, y, z], 'x', c.frame);
    k.part('58119', 72, [x - 3, y - 1, 0], 'z', 'y');
  });
}

/**
 * Engine with four cylinders in line. The crankshaft is built from two end webs, three middle webs and axles of two modules; every
 * throw stands opposite to the next one, so two pistons go up while two go down. A motor turns it.
 */
export function engine(k: Tech, c: Paint) {
  const base = 2;
  const X: V3 = [1, 0, 0],
    Y: V3 = [0, 1, 0],
    Z: V3 = [0, 0, 1];
  // places of the four throws along the shaft
  const at = [-2.5, -0.5, 1.5, 3.5];
  k.body('chassis', () => {
    stand(k, c, base, 'z', 'inside');
    k.group('Block', () => {
      for (const [z, foot, fill] of [
        [5, 6, 0],
        [-4, -6, -5],
      ]) {
        both(s => {
          k.ell([s * 4, base, foot], '-y', s > 0 ? '-x' : 'x', c.frame);
          if (fill) k.bar([s * 4, base - 4, fill], [s * 4, base, fill], 'z', c.frame);
        });
        for (const y of [0, -2]) k.bar([-4, y, z], [4, y, z], 'z', c.main);
      }
      for (const z of at) k.put('2850b', 71, 0, -66, z * M);
    });
    k.group('Motor', () => k.engine('M', [0, 0, 6], 'z', '-y', { name: 'Engine', mode: 'speed', speed: 0.35, pos: 'spin' }));
  });
  k.group('Crankshaft', () =>
    k.body('crankshaft', () => {
      // the stub of the end web points up: across the shaft, -x of the part is up
      k.put('2853', 72, 0, 0, at[0] * M, facing(Y, [-1, 0, 0]));
      k.put('2853', 72, 0, 0, at[3] * M, facing([0, -1, 0], [-1, 0, 0]));
      [-1.5, 0.5, 2.5].forEach((z, i) => k.put('2854', 72, 0, 0, z * M, i % 2 ? facing([0, -1, 0], X) : facing(Y, [-1, 0, 0])));
      k.axle(2, [0, 10, at[1] * M], Z);
      k.axle(2, [0, -10, at[2] * M], Z);
      k.axle(6, [0, 0, -6 * M], Z);
      k.axle(2, [0, 0, 5 * M], Z);
      k.collar([0, 0, -5], 'z');
      k.gear(40, [0, 0, -8 * M], Z);
      k.collar([0, 0, -7], 'z', true);
    }),
  );
  k.group('Pistons', () =>
    k.body('~pistons', () =>
      at.forEach((z, i) => {
        const pin = i % 2 ? 10 : -10;
        k.put('2852', 71, 0, pin, z * M, facing(X, Y));
        k.put('2851', c.accent, 0, pin - 40, z * M, facing(X, Y));
      }),
    ),
  );
}

/**
 * Gearbox with three speeds. Both driving rings stand on ridged joiners between two loose gears: the left one chooses how the
 * motor turns the middle shaft (20 to 12 or 16 to 16 teeth), the right one how that shaft turns the output (12 to 20 or 16 to 16).
 */
export function gearbox(k: Tech, c: Paint) {
  const base = 4;
  const Z: V3 = [0, 0, 1];
  k.body('chassis', () => {
    stand(k, c, base, 'x', 'ends');
    k.group('Housing', () =>
      both(t => {
        both(s => k.ell([s * 4, base, t * 4], '-y', s > 0 ? '-x' : 'x', c.frame));
        for (const z of [3, 5]) k.bar([-5, 0, t * z], [5, 0, t * z], 'z', c.main);
      }),
    );
    k.group('Motor', () => k.engine('M', [-2, 0, -6], '-z', '-y', { name: 'Input', mode: 'speed', speed: 1, pos: 'drive' }));
  });
  /** joiner, driving ring and the two loose gears of one shaft; `at` tells which gear is engaged at first */
  const change = (x: number, at: number, name: string) => {
    k.part('18948', 71, [x, 0, 0]);
    k.put('18947', 4, x * M, 0, at * 10);
    k.controls.push({ name, mode: 'speed', speed: 1, pos: name === 'Lever 1' ? 'aux1' : 'aux2', index: k.items.length - 1 });
  };
  k.group('Input shaft', () => {
    k.body('input shaft', () => {
      k.rod([-2, 0, -6], [-2, 0, -1]);
      k.rod([-2, 0, 1], [-2, 0, 4]);
      change(-2, 1, 'Lever 1');
      k.collar([-2, 0, -4], 'z');
      k.collar([-2, 0, 4], 'z');
    });
    k.body('input gear 20', () => k.part('35185', 14, [-2, 0, -2]));
    k.body('input gear 16', () => k.part('18946', 1, [-2, 0, 2]));
  });
  k.group('Middle shaft', () =>
    k.body('middle shaft', () => {
      k.rod([0, 0, -3], [0, 0, 3]);
      k.gear(12, [0, 0, -2 * M], Z);
      k.part('94925', 71, [0, 0, 2]);
      for (const z of [-1, 0, 1]) k.collar([0, 0, z], 'z');
    }),
  );
  k.group('Output shaft', () => {
    k.body('output shaft', () => {
      k.rod([2, 0, -4], [2, 0, -1]);
      k.rod([2, 0, 1], [2, 0, 8]);
      change(2, -1, 'Lever 2');
      k.collar([2, 0, -4], 'z');
      k.collar([2, 0, 4], 'z');
      k.collar([2, 0, 6], 'z');
      k.gear(40, [2 * M, 0, 7 * M], Z);
      k.collar([2, 0, 8], 'z');
    });
    k.body('output gear 20', () => k.part('35185', 14, [2, 0, -2]));
    k.body('output gear 16', () => k.part('18946', 1, [2, 0, 2]));
  });
}

/**
 * Pump jack: a motor turns a crank through 8 to 40 teeth, and a connecting beam rocks the walking beam with the pump rod. It is
 * built with the crank at the side, not at a dead point, where the linkage could go either way.
 */
export function pumpjack(k: Tech, c: Paint) {
  const base = 2;
  const X: V3 = [1, 0, 0];
  const top = base - 8,
    crank = base - 4;
  k.body('chassis', () => {
    stand(k, c, base, 'z', 'ends');
    k.group('Tower', () =>
      both(s => {
        k.bar([s * 4, top, 0], [s * 4, base, 0], 'x', c.main);
        k.put('32525', c.main, s * 3 * M, (base - 4) * M, -3 * M, facing([0, 0.6, 0.8], X));
        k.bar([s * 4, base, -6], [s * 4, base, -4], 'x', c.frame);
      }),
    );
    k.group('Crank drive', () => {
      k.bar([4, base, 2], [4, base, 6], 'x', c.frame);
      k.ell([3, base, 4], '-y', '-z', c.frame);
      k.bar([3, base - 4, 6], [3, base, 6], 'x', c.frame);
      for (const y of [crank, crank + 1]) k.bar([2, y, 4], [2, y, 10], 'x', c.frame);
      k.engine('M', [3, crank, 9], 'x', '-y', { name: 'Pump', mode: 'speed', speed: 0.5, pos: 'spin' });
    });
  });
  k.group('Crank drive', () => {
    k.body('motor gear', () => {
      k.rod([1, crank, 9], [3, crank, 9]);
      k.gear(8, [M, crank * M, 9 * M], X);
    });
    k.body('crank', () => {
      k.rod([1, crank, 6], [4, crank, 6]);
      k.gear(40, [M, crank * M, 6 * M], X);
      k.collar([4, crank, 6], 'x');
      k.put('3749', 19, 0.5 * M, crank * M, 7 * M, facing(X, [0, 1, 0]));
    });
  });
  k.group('Walking beam', () => {
    k.body('connecting beam', () => k.bar([0, top, 7], [0, crank, 7], 'x', c.accent));
    k.body('walking beam', () => {
      both(s => k.bar([s, top, -7], [s, top, 7], 'x', c.main));
      k.bar([0, top, -2], [0, top, 2], 'x', c.main);
      k.ell([0, top, -8], 'z', 'y', c.accent);
      k.put('32556', 71, 0, top * M, 7 * M, facing(X, [0, 1, 0]));
    });
    k.body('beam axle', () => {
      k.rod([-4.5, top, 0], [4.5, top, 0]);
      both(s => k.collar([s * 2, top, 0], 'x'));
    });
    k.body('pump rod', () => {
      k.put('3673', 71, 0.5 * M, (top + 2) * M, -8 * M, facing(X, [0, 1, 0]));
      k.bar([1, top + 2, -8], [1, top + 8, -8], 'x', c.accent);
    });
  });
}

/** the six speeds of the big gearbox: where its three rings stand (range, first pair, last gear) and turns out for one turn in */
export const SIX: { at: [number, number, number]; ratio: number }[] = [
  { at: [-1, 0, 1], ratio: 1 / 9 },
  { at: [-1, 1, 0], ratio: 1 / 5 },
  { at: [-1, -1, 0], ratio: 1 / 3 },
  { at: [1, 0, 1], ratio: 5 / 9 },
  { at: [1, 1, 0], ratio: 1 },
  { at: [1, -1, 0], ratio: 5 / 3 },
];
/**
 * Gearbox with six speeds on three shafts, two modules apart. The ring on the middle shaft chooses the range (8 to 24 or 20 to 12
 * teeth), the two rings on the output shaft one of three pairs (8 to 24, 12 to 20, 16 to 16). The range is five to one and the
 * pairs are 1.7 to 1.8 apart, so the six speeds follow each other in nearly equal steps. One lever moves the rings.
 */
export function sixSpeed(k: Tech, c: Paint) {
  const Z: V3 = [0, 0, 1];
  const rings: number[] = [];
  /** joiner and driving ring on a shaft; `at` is where the ring stands at first */
  const change = (x: number, z: number, at: number) => {
    k.part('18948', 71, [x, 0, z]);
    rings.push(k.put('18947', 4, x * M, 0, z * M + at * 10));
  };
  // the rail at x = -6 holds the battery box beside the frames; its bottom is level with theirs, so it stands on the ground too
  k.body('chassis', () => {
    k.group('Battery', () => {
      for (const z of [-5, 5]) k.bar([-7, -1, z], [-7, 3, z], 'x', c.frame);
      k.part('58119', 72, [-9, 0, 0], 'z', 'y');
    });
    // three walls carry the shafts; each stands on a frame of its own, and long beams tie the frames together
    k.group('Housing', () => {
      for (const [z, wall] of [
        [-7, -8],
        [0, -1],
        [10, 9],
      ]) {
        k.frameOf('7x11', [0, 3, z], 'x', 'y', c.frame);
        both(s => k.aitch([s * 4, 1, z], 'y', 'x', c.frame));
        for (const y of [0, 2]) k.bar([-5, y, wall], [5, y, wall], 'z', c.main);
      }
      both(s => {
        k.bar([s * 6, 3, -10], [s * 6, 3, 0], 'x', c.frame);
        k.bar([s * 6, 3, 1], [s * 6, 3, 11], 'x', c.frame);
      });
    });
    k.group('Motor', () => k.engine('M', [-2, 0, -9], '-z', '-y', { name: 'Input', mode: 'speed', speed: 1, pos: 'drive' }));
  });
  k.group('Input shaft', () =>
    k.body('input shaft', () => {
      k.rod([-2, 0, -9], [-2, 0, 0]);
      k.gear(8, [-2 * M, 0, -7 * M], Z);
      k.gear(20, [-2 * M, 0, -2 * M], Z);
      k.collar([-2, 0, 0], 'z');
    }),
  );
  k.group('Middle shaft', () => {
    k.body('middle shaft', () => {
      k.rod([0, 0, -8], [0, 0, -6]);
      k.rod([0, 0, -4], [0, 0, 11]);
      change(0, -5, -1);
      k.part('94925', 71, [0, 0, 0]);
      k.gear(12, [0, 0, 4 * M], Z);
      k.gear(8, [0, 0, 8 * M], Z);
      k.collar([0, 0, 10], 'z');
    });
    k.body('low range gear', () => k.part('2471', 71, [0, 0, -7]));
    k.body('high range gear', () => k.part('3590', 71, [0, 0, -2], '-x'));
  });
  k.group('Output shaft', () => {
    k.body('output shaft', () => {
      k.rod([2, 0, -1], [2, 0, 1]);
      change(2, 2, 0);
      k.rod([2, 0, 3], [2, 0, 5]);
      change(2, 6, 1);
      k.rod([2, 0, 7], [2, 0, 14]);
      k.gear(40, [2 * M, 0, 14 * M], Z);
      k.collar([2, 0, 10], 'z');
      k.collar([2, 0, 13], 'z');
    });
    k.body('output gear 16', () => k.part('18946', 1, [2, 0, 0]));
    k.body('output gear 20', () => k.part('35185', 14, [2, 0, 4]));
    k.body('output gear 24', () => k.part('2471', 71, [2, 0, 8]));
  });
  k.controls.push({
    name: 'Gear',
    mode: 'speed',
    speed: 1,
    pos: 'aux1',
    index: rings[0],
    gears: SIX.map(g => g.at.map((at, i) => [rings[i], at])),
  });
}
