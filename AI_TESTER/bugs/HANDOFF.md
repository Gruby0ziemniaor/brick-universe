# To the developer AI

> Written by `npm run qa`. This is everything you need for the next round of repairs.

Version 1.4.0. 1 open bug(s), the most important first.

Rules of the round:

1. Repair the cause, not the test. A test may only be changed when it is wrong; say why in the note.
2. After each repair: `npm run qa -- bug fixed BUG-xxx --note "what was changed"`.
3. The tester then runs `npm run qa -- cycle` (or `npm run qa -- watch` is already running and does it by itself). Only an executed test turns a bug into "verified"; a bug that still fails is "reopened".
4. The round is over when the cycle ends without a failed test and this list is empty.

## BUG-063 (High, fixed): In the climbing and bump tests nobody holds the steering, and a truck drives off the side of the ramp

The laboratory gives its order to the driving motor alone. The steering motor stays without one, so the front wheels turn when the machine rolls back at the start. A truck with rear drive then leaves the ramp of 260 cm sideways, already at 12 degrees. The engineers take this for a slope that is too steep: they write that it does not get up 20 degrees, beside the sentence that its tyres hold up to 25.

- Reproduce: `npm run qa -- run ENG-15`
- Expected: It climbs 20 degrees, as calculated.
- Look at: `src/core/lab/lab.ts:1472`, `src/core/lab/lab.ts:1374`
- Suggestion: Hold the steering straight and the drive still until the test starts, as a driver does.

