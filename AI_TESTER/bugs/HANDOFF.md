# To the developer AI

> Written by `npm run qa`. This is everything you need for the next round of repairs.

Version 1.0.3. 4 open bug(s), the most important first.

Rules of the round:

1. Repair the cause, not the test. A test may only be changed when it is wrong; say why in the note.
2. After each repair: `npm run qa -- bug fixed BUG-xxx --note "what was changed"`.
3. The tester then runs `npm run qa -- cycle` (or `npm run qa -- watch` is already running and does it by itself). Only an executed test turns a bug into "verified"; a bug that still fails is "reopened".
4. The round is over when the cycle ends without a failed test and this list is empty.

## BUG-022 (High, fixed): A rolling model hops on the lab floor far from the centre

The floor was a very large slab. Far from its centre the rounding of its contact points lifts a rolling model by millimetres and throws it back. A run-up of 20 m or more ended with a wrong speed at the wall.

- Reproduce: `npm run qa -- run LAB-08 LAB-09`
- Expected: The wheels stay on the floor and the speed at the wall is the one that was set.
- Look at: `src/core/lab/lab.ts:546`
- Suggestion: Use an endless plane as floor.

## BUG-023 (High, fixed): Collision of two models: the energy does not fit the speed

When a model meets a second one, only the contact work of one of them was used to decide which joints open. The other one took no damage, and the total did not fit the energy of both.

- Reproduce: `npm run qa -- run LAB-10`
- Expected: Both models take damage of the same order.
- Look at: `src/core/sim/simulation.ts:1`
- Suggestion: Share the work of a contact between both bodies.

## BUG-024 (Medium, fixed): Load test: the plate slides off a pitched roof and the weight still grows

The plate with the weights was a free body. On a gable roof it slid down and lay beside the house, while the test went on to add load in the calculation. The picture did not show what was computed.

- Reproduce: `npm run qa -- run LAB-20`
- Expected: The plate stays on the roof until something breaks.
- Look at: `src/core/lab/lab.ts:1`
- Suggestion: Guide the plate like the plate of a press.

## BUG-025 (Medium, fixed): Loose parts dip through the floor for a moment

Fast parts and hail went up to 2 cm into the floor for one step, because the continuous collision detection of the physics library does not work with an endless plane.

- Reproduce: `npm run qa -- run LAB-14`
- Expected: No part is ever below the floor.
- Look at: `src/core/sim/simulation.ts:1`
- Suggestion: Predict contacts for fast bodies (soft CCD).

