# To the developer AI

> Written by `npm run qa`. This is everything you need for the next round of repairs.

Version 1.3.0. 2 open bug(s), the most important first.

Rules of the round:

1. Repair the cause, not the test. A test may only be changed when it is wrong; say why in the note.
2. After each repair: `npm run qa -- bug fixed BUG-xxx --note "what was changed"`.
3. The tester then runs `npm run qa -- cycle` (or `npm run qa -- watch` is already running and does it by itself). Only an executed test turns a bug into "verified"; a bug that still fails is "reopened".
4. The round is over when the cycle ends without a failed test and this list is empty.

## BUG-033 (Low, reopened): Polish texts do not fit in a small window

The button "Pełne" covered the colour sample, the camera "Zbliżenie" stood outside its bar in the laboratory, and the power of a motor could not be read.

- Reproduce: `npm run qa -- run LNG-04`
- Expected: Everything is inside its panel and can be read.
- Look at: `src/app/theme.css:1`
- Suggestion: Let these rows break.
- Last try: Executed again: still failing in LNG-04.

## BUG-035 (Low, reopened): English words are left in Polish laboratory reports, part categories and colours

Seen on a picture of the report after a crash: "Zatrzymano 4 cm od celu: wall". Only whole texts were compared before, so a single forgotten word inside a sentence was not noticed. Also left: "height" (wrecking ball), "turns" (endurance), some 25 categories of parts, 25 rare colours and the names of 21 parts that the built-in models use. A crash into loose blocks also gives the distance to a wall that is not there.

- Reproduce: `npm run qa -- run LNG-04 LNG-05`
- Expected: No English word is left, apart from brand names.
- Look at: `src/core/lab/lab.ts:793`, `src/app/i18n/pl-core.ts:273`, `src/app/i18n/pl-parts.ts:1`
- Suggestion: Translate the sentences as a whole and compare every word of a Polish text with the words of the English ones.
- Last try: Executed again: still failing in LNG-04.

