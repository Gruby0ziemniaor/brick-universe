# To the developer AI

> Written by `npm run qa`. This is everything you need for the next round of repairs.

Version 1.3.0. 10 open bug(s), the most important first.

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

## BUG-051 (High, open): Shock absorbers of set models do not spring, and the AI says there are none

46 of the 278 set models have their shock absorbers in single pieces, drawn half pressed in. The simulation held piston and cylinder together as one rod, and a wish for harder springs in 8880 was answered with 'The model has no shock absorbers', although it has eight. The springs themselves were missing on the screen.

- Reproduce: `npm run qa -- run TEC-18`
- Expected: The car stands on its springs. The program says that it cannot exchange single pieces.
- Look at: `src/core/connect/pieces.ts`, `src/core/sim/assemble.ts`, `src/core/rebuild/rebuild.ts`
- Suggestion: Treat the pieces as one shock absorber while both ends hold; take the spring from the parts list.

## BUG-052 (High, open): Wheels of 42083 and 42115 are joined to nothing, and driven hubs get no power

The connection points of wheel hub 35189 do not match the bearings it is made for, and neither it nor 92909 knew the ball of the drive shaft (32494) in its middle. In 42115 the wheels were held by the mudguards.

- Reproduce: `npm run qa -- run TEC-18`
- Expected: Each wheel turns on its hub and is driven by its shaft.
- Look at: `scripts/build-joints.ts`
- Suggestion: Give the hub the same steps as the older one, and both the socket where 60 models have it.

## BUG-054 (High, open): Steering links, push rods and wishbones of set models hold at one end only

101 of the 175 steering links in the set models held onto one ball and stood 0.4 to 1.4 mm beside the other, because the files are drawn by hand. The wishbone 2738 of 8880 had no socket at all: its record names another file that holds it, and that was not followed. So the four wheels of 8880 were held by nothing, the car stood on parts that ride along, and the engineering report said that the most loaded joint carries 0 % and that the suspension does not move.

- Reproduce: `npm run qa -- run TEC-18`
- Expected: The wheels hang on their wishbones, the report shows real loads.
- Look at: `scripts/build-joints.ts`, `src/core/connect/square.ts`, `src/core/connect/connect.ts`
- Suggestion: Follow the reference in the record; turn a link to its second ball when it has the length.

## BUG-055 (High, open): A changed copy of a set model loses its loose parts in the world, and the report tries out another car than the world

Pieces that the author of a file joined to nothing ride along in the world. The copy that the AI makes did not remember that it came from a file, so there they fell out and threw the car up. The trial in the engineering report did the same with the original.

- Reproduce: `npm run qa -- run TEC-18`
- Expected: The copy behaves like the original.
- Look at: `src/app/remake.ts`, `src/core/analysis/engineer.ts`, `src/app/play/session.ts`
- Suggestion: Keep the origin with the project and use it in all three places.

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

## BUG-053 (Medium, open): Tiny parts on a pin shake at several metres a second

Round tiles of 0.1 g and rims of 0.3 g on a friction pin: the grip is thousands of times stronger than their weight, and the solver kicked them about, up to 7.5 m/s in the trailer of 42043. Two joints broke by it.

- Reproduce: `npm run qa -- run TEC-18`
- Expected: They sit still.
- Look at: `src/core/sim/assemble.ts`
- Suggestion: They belong to the part that grips them.

