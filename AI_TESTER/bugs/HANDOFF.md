# To the developer AI

> Written by `npm run qa`. This is everything you need for the next round of repairs.

Version 1.3.0. 5 open bug(s), the most important first.

Rules of the round:

1. Repair the cause, not the test. A test may only be changed when it is wrong; say why in the note.
2. After each repair: `npm run qa -- bug fixed BUG-xxx --note "what was changed"`.
3. The tester then runs `npm run qa -- cycle` (or `npm run qa -- watch` is already running and does it by itself). Only an executed test turns a bug into "verified"; a bug that still fails is "reopened".
4. The round is over when the cycle ends without a failed test and this list is empty.

## BUG-047 (High, open): Models of thousands of parts crawl in the world, and their loose parts shake them

A digital model of an official set has 4,000 to 11,000 collision shapes. One second of 8880 took 8 seconds to work out, of 42115 more than 30. Pins, springs and tiles that the file joins to nothing rattled inside the machine and pushed it about.

- Reproduce: `npm run qa -- run TEC-16`
- Expected: The car stands still on its wheels and can be driven.
- Look at: `src/core/sim/simulation.ts`, `src/core/sim/shell.ts`, `src/core/connect/carry.ts`
- Suggestion: Fewer, rougher shapes for large models; loose parts of a file ride along, and the program says so.

## BUG-049 (High, open): A small plate hidden inside a brick is not reported

The room that a pin may take in its hole was given to studs as well, which fit without cutting into anything.

- Reproduce: `npm run qa -- run SNP-04`
- Expected: One overlap.
- Look at: `src/core/analysis/collide.ts`
- Suggestion: Count pins and axles only.

## BUG-046 (Medium, open): Panels show the groups of the project before

Every model counted its changes from the same number. When the next project had as many changes as the one before, the panels saw no difference and kept showing the old groups.

- Reproduce: `npm run qa -- run PRJ-15`
- Expected: The groups of 42082.
- Look at: `src/core/model/model.ts`
- Suggestion: One counter for all models.

## BUG-048 (Medium, open): A large model starts with the workshop between it and the camera

The camera behind a model stands at nearly twice its length. For a model of 60 cm and more that was inside or behind the workshop hall.

- Reproduce: `npm run qa -- run TEC-16`
- Expected: The model can be seen.
- Look at: `src/world/world.ts`, `src/core/world/layout.ts`
- Suggestion: Start at the nearest spot where the model and the line to the camera are free.

## BUG-050 (Medium, open): Official models are full of false overlaps and loose wheels

In the 278 models of official sets the check found 5,374 overlaps and 2,017 single loose parts. Most were none: tyres on their rims, pins in their holes, links of tracks, pistons, wheel hubs whose axle hole the parts database did not know.

- Reproduce: `npm run qa -- run TEC-15`
- Expected: Only real faults of the file.
- Look at: `src/core/analysis/collide.ts`, `src/core/connect/pieces.ts`, `scripts/build-parts.ts`
- Suggestion: Measure what a fit takes on the models themselves; add the missing connection points.

