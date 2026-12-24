# To the developer AI

> Written by `npm run qa`. This is everything you need for the next round of repairs.

Version 1.2.0. 9 open bug(s), the most important first.

Rules of the round:

1. Repair the cause, not the test. A test may only be changed when it is wrong; say why in the note.
2. After each repair: `npm run qa -- bug fixed BUG-xxx --note "what was changed"`.
3. The tester then runs `npm run qa -- cycle` (or `npm run qa -- watch` is already running and does it by itself). Only an executed test turns a bug into "verified"; a bug that still fails is "reopened".
4. The round is over when the cycle ends without a failed test and this list is empty.

## BUG-020 (High, fixed): Arms pass through their own machine

Reported by the user with a screen recording. In the World the boom of the excavator turns on through its own motor, cab and body. Reproduced in the core: excavator Boom turns 209 degrees with up to 109 overlapping pairs of parts, the stick goes through the gear and the motor, the crane's boom and hook go through beams and body. All bodies of one machine share a collision group that excludes itself, and hinges have no limits, so nothing stops a moving part at its own machine.

- Reproduce: `npm run qa -- run MEC-06 MEC-08`
- Expected: The arm stops just before it touches the cab. The other direction stays free.
- Look at: `src/core/sim/simulation.ts:398`, `src/core/sim/simulation.ts:574`
- Suggestion: Look a little ahead in the direction each hinge turns, with the real shape of the parts, and stop the motor and the hinge before the touch.

## BUG-027 (High, fixed): Trucks with a swinging driven axle are four times too slow

The motor was eased off as if the axle itself were about to hit an end stop, because the axle swings around its own drive shaft. Found and repaired while version 1.1.0 was being made; entered here afterwards.

- Reproduce: `npm run qa -- run MEC-09`
- Expected: Both reach the same speed.
- Look at: `src/core/sim/drivetrain.ts:1`
- Suggestion: Tell the hinges a motor drives from those that only carry the shaft.

## BUG-043 (High, fixed): Sets with small or long linear actuators show them as missing from the parts database

Rebrickable lists the small linear actuator as 92693 and the long one as 40918. The program has both (92693c01-f1, 40918-f1), but the list of sets did not connect the numbers, so 42100 and others seemed to lack parts the program has.

- Reproduce: `npm run qa -- run TEC-05 TEC-01`
- Expected: Both kinds of actuators are found in the parts database.
- Look at: `scripts/build-sets.ts:57`
- Suggestion: Name the two numbers in the table of the import and build the list again.

## BUG-019 (Medium, fixed): On a slow computer the steering reacts late

The keys turn the wheels gradually, but the program measures this with the clock of the computer and not with the time of the simulation. When pictures are drawn slowly, the wheels need many times longer to go over than on a fast computer. Came with the softer steering of 1.0.2 and was found by the full run: the tank turned 8 degrees in 1.5 s, where the same model turns about 170 degrees when it is simulated without drawing.

- Reproduce: `npm run qa -- run VEH-06`
- Expected: Steering takes the same simulated time on every computer: full lock after a quarter of a second.
- Look at: `src/app/play/session.ts:84`
- Suggestion: Give read() the time step of the frame and use that instead of performance.now().

## BUG-041 (Medium, fixed): The button for taking a model apart covers the view buttons in a middle-sized window

At a window width of 1280 with both side panels open the view buttons (3D, Front, Side, Top) lie in a row at the bottom and touch the longer button DISASSEMBLE INTO COMPONENTS. The button got its longer name in 1.2.0 while the limit at which it moves up stayed at 640 pixels.

- Reproduce: `npm run qa -- run MNU-02`
- Expected: The menu opens at its button and stays inside the window.
- Look at: `src/app/theme.css:1853`
- Suggestion: Move the button above the view buttons at the same width at which those go to the bottom.

## BUG-044 (Medium, fixed): The panel of a changed copy speaks English in the Polish program

The texts of src/core/rebuild were not in the list of folders the check of the translations reads, so 58 texts had no Polish form and no test failed.

- Reproduce: `npm run qa -- run TEC-08 LNG-01`
- Expected: All steps in Polish.
- Look at: `scripts/i18n.ts:11`, `src/core/rebuild/rebuild.ts`
- Suggestion: Add the folder to the check, translate, and test real changes in Polish.

## BUG-045 (Medium, fixed): A longer wheelbase is reported for a machine on tracks

A tracked excavator has no wheels and no wheelbase. The change moved 242 parts and called it done.

- Reproduce: `npm run qa -- run TEC-08`
- Expected: The program says that there is no wheelbase to change and leaves the model alone.
- Look at: `src/core/rebuild/rebuild.ts:248`
- Suggestion: Refuse when no front and rear axle with wheels is found.

## BUG-036 (Low, reopened): The manager answers partly in English and does not understand three Polish questions

The answer about the cost begins "szacunkowo at", and the lists of parts in the answers have English names and colours, although the program has Polish ones. "Jaką ma siłę ciągu?" and "podsumuj projekt" are not understood, and "pokaż słabe punkty" looks for a part of that name.

- Reproduce: `npm run qa -- run LNG-06`
- Expected: Whole answers in Polish.
- Look at: `src/app/i18n/pl-core.ts:80`, `src/core/manager/intent.ts:270`
- Suggestion: Translate the sentence as a whole; let the lines of a list use the names of parts and colours.
- Last try: Executed again: still failing in LNG-06.

## BUG-042 (Low, fixed): A link to the building instructions at lego.com is not on the list of known addresses

The panel of a set links to the building instructions at www.lego.com. The address was neither written down in the documentation nor on the list of links that only a person opens.

- Reproduce: `npm run qa -- run SEC-14`
- Expected: Only the documented ones, all encrypted.
- Look at: `src/app/panels/Kit.tsx:25`
- Suggestion: Document the link and allow it for this file only; the program itself must never load the page.

