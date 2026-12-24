# To the developer AI

> Written by `npm run qa`. This is everything you need for the next round of repairs.

Version 1.4.0. 2 open bug(s), the most important first.

Rules of the round:

1. Repair the cause, not the test. A test may only be changed when it is wrong; say why in the note.
2. After each repair: `npm run qa -- bug fixed BUG-xxx --note "what was changed"`.
3. The tester then runs `npm run qa -- cycle` (or `npm run qa -- watch` is already running and does it by itself). Only an executed test turns a bug into "verified"; a bug that still fails is "reopened".
4. The round is over when the cycle ends without a failed test and this list is empty.

## BUG-056 (Medium, fixed): At full steering lock the towball pin of the steering link goes into the frame

In every Technic car with double wishbones, since version 1.1.0, the inner ball of the tie rod sat beside the corner of the 7 x 5 frame. When the link moved sideways to full lock, the pin passed through the edge of the frame, by about 2 LDU (0.8 mm) in depth and 872 LDU³ in volume. Links that form a closed chain are not stopped by the frame in the simulation, so the car drove as if nothing were in the way. A builder would feel the steering stop early.

- Reproduce: `npm run qa -- run ENG-02`
- Expected: Nothing touches the frame between one end of the steering and the other.
- Look at: `src/core/ai/technic.ts:16`
- Suggestion: Move the inner balls out and in front of the frame. With 80 LDU to the side and 100 LDU forward the tie rod of 100 LDU fits exactly (triangle 3-4-5).

## BUG-057 (Medium, fixed): Some Polish sentences are half English, and the check of the translations did not see it

A text without an entry of its own is put together from the entries of its pieces. The check of the translations only looked whether anything had changed, so a text like "Radius z about 43 cm" counted as translated. Eight such texts belong to the new engineers, five others were in 1.3.0 already: the buttons Open the original and Open the report, Motor mounts, Parts of piston engines, and the name of the motor mount. In reports of several lines a short rule could also take two lines at once.

- Reproduce: `npm run qa -- run ENG-12`
- Expected: No English word is left.
- Look at: `scripts/i18n.ts:270`, `src/app/i18n/i18n.ts:100`
- Suggestion: Let the check look for English words in the finished Polish text, add the missing entries, and do not let a rule run over the end of a line.

