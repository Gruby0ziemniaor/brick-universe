# To the developer AI

> Written by `npm run qa`. This is everything you need for the next round of repairs.

Version 1.1.1. 3 open bug(s), the most important first.

Rules of the round:

1. Repair the cause, not the test. A test may only be changed when it is wrong; say why in the note.
2. After each repair: `npm run qa -- bug fixed BUG-xxx --note "what was changed"`.
3. The tester then runs `npm run qa -- cycle` (or `npm run qa -- watch` is already running and does it by itself). Only an executed test turns a bug into "verified"; a bug that still fails is "reopened".
4. The round is over when the cycle ends without a failed test and this list is empty.

## BUG-040 (High, fixed): LEGO Technic machines on tracks turn left when right is pressed

The excavator, crane, robot and bulldozer of LEGO Technic turn to the wrong side. The left track is called Right and gets the control of the right one. Machines on wheels and the studded ones are not affected. Found while the assemblies were named after their side.

- Reproduce: `npm run qa -- run MEC-11`
- Expected: The machine turns to its right.
- Look at: `src/core/ai/machines.ts:41`
- Suggestion: Exchange the names and the controls of the two sides.

## BUG-038 (Medium, fixed): The grey shock absorber is twice as strong as the real one

Shock absorber 76138 (grey, the one used in most sets) had the strength of the yellow one, 1,135 g instead of about 530 g. Its LDraw name calls it stiff, builders and shops know it as the soft one. Cars built by the program sat on springs that hardly moved. The softer replacement the program proposed (41838) is in no set known to Rebrickable.

- Reproduce: `npm run qa -- run SUS-08`
- Expected: 76138 gives way completely under 430 to 650 g, 76537 under 1,050 to 1,350 g.
- Look at: `src/core/parts/roles.ts:99`
- Suggestion: Take the figures from the measurements by colour, and use only shock absorbers that are found in sets.

## BUG-039 (Medium, fixed): The check says a standing car falls over when its front wheels are smaller

Only parts at the very lowest point counted as support. A model with wheels at slightly different heights was said to fall over, and its strength was calculated as if it hung on the lower axle. In reality it leans by one or two degrees and stands on all wheels.

- Reproduce: `npm run qa -- run SUS-09`
- Expected: It stands and leans by 1.7 degrees.
- Look at: `src/core/analysis/report.ts:44`, `src/core/analysis/structure.ts:691`
- Suggestion: Tilt the model about the edge it stands on until the next part touches the ground.

