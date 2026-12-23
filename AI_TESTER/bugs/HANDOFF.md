# To the developer AI

> Written by `npm run qa`. This is everything you need for the next round of repairs.

Version 1.0.2. 26 open bug(s), the most important first.

Rules of the round:

1. Repair the cause, not the test. A test may only be changed when it is wrong; say why in the note.
2. After each repair: `npm run qa -- bug fixed BUG-xxx --note "what was changed"`.
3. The tester then runs `npm run qa -- cycle` (or `npm run qa -- watch` is already running and does it by itself). Only an executed test turns a bug into "verified"; a bug that still fails is "reopened".
4. The round is over when the cycle ends without a failed test and this list is empty.

## BUG-020 (High, open): Restoring an earlier version throws away unsaved work and says it was kept

Only with "Save automatically" switched off (it is on by default), but then it can cost hours: Restore puts away the last SAVED state, marks the project as not changed and opens the old version. Everything since the last Ctrl+S is gone, also for undo, although the message says "The version you had is kept in the list." At all other places where a project is left, the program saves first. High and not Critical, because the setting is off only for some people and the saved project stays whole.

- Reproduce: `npm run qa -- run PRJ-14`
- Expected: One entry of the list has the 4 bricks, as the message promises.
- Look at: `src/app/ui/Dialogs.tsx:128`, `src/core/project/project.ts:223`
- Suggestion: Before store.restore, save the open project when it is dirty (await save(true) of studio.ts), so that restore() files the real last version. Or ask first.

## BUG-021 (Medium, open): A project renamed during a build gets its old name back when the build ends

Renaming on the start screen changes only the stored file (by the code, moving to a folder as well; not tested). The project that is being built is still open in memory with the old name; when the build ends it is saved over the new one. The name the person typed disappears without a word.

- Reproduce: `npm run qa -- run PRJ-15`
- Expected: The card says "Granny's castle".
- Look at: `src/app/Home.tsx:45`, `src/app/Home.tsx:54`, `src/app/ai.ts:147`
- Suggestion: When the renamed or moved project is app.state.project, change it there as well (as studio.ts rename() does), then save.

## BUG-023 (Medium, open): After deleting a found project all others stay hidden and the search field is gone

The search field of the start screen is shown only with more than 4 projects, but its text goes on filtering when it is hidden. After deleting the found one of 5 projects the screen says "No project matches." and there is nothing to empty. It looks as if all projects were deleted. Leaving the start screen or reloading helps, but nobody is told.

- Reproduce: `npm run qa -- run PRJ-17`
- Expected: The 4 other projects are shown, or the field stays until it is empty.
- Look at: `src/app/Home.tsx:224`, `src/app/Home.tsx:259`
- Suggestion: Show the field while it has text: projects.length > 4 || q.

## BUG-025 (Medium, open): 650 old part numbers are not found by the search

Older instructions and shops use numbers that were changed later. The database knows them (the import of LDraw files translates them), but the search does not look there, so a person who types the number printed in an old booklet gets no result although the part exists. A way around is to search by name.

- Reproduce: `npm run qa -- run LIB-11`
- Expected: The part of today, 4589.
- Look at: `src/core/parts/library.ts:230`
- Suggestion: In search(): when the text is a key of alias, put the resolved part first, perhaps with the note "formerly 6188".

## BUG-026 (Medium, open): "Mirror a copy" puts the copy exactly into the original

For a brick that lies on the middle of the model the mirror image is the brick itself. The copy is added at the same place without a word. Nothing can be seen, but the parts list, the price and the weight are wrong and Check reports an overlap. Same with a copy that lands in another brick: mirrorSelection never looks for a clash.

- Reproduce: `npm run qa -- run EDT-10`
- Expected: No copy inside the original: put it beside, or refuse with the usual message about overlapping.
- Look at: `src/app/editor/editor.ts:580`
- Suggestion: Leave out copies equal to their original and hold the rest like a pasted part, so that the usual clash check works.

## BUG-027 (Medium, open): Building symmetrically puts the mirrored brick into the placed one

With "Mirror left and right" on, a brick that reaches over the middle without being centred is placed together with a mirror image that stands half inside it. Normal placing refuses an overlap ("Hold Alt to place it anyway"), but the mirrored brick is not checked.

- Reproduce: `npm run qa -- run EDT-11`
- Expected: The mirrored brick is left out or the placing is refused with the usual message.
- Look at: `src/app/editor/editor.ts:755`
- Suggestion: Check each mirrored item for a clash with the model and with the placed bricks, unless Alt is held.

## BUG-030 (Medium, open): Polish colours and sizes with Polish letters are ignored: "żółty" is not yellow

The README promises descriptions in Polish. "żółty samochód" becomes red and "żółty dom" tan; "małą łódź" and "dużą ciężarówkę" get the normal size. The word boundary \b of JavaScript knows only a-z, so it does not work beside ż, ł, ą, ę. "zolty" without Polish letters works.

- Reproduce: `npm run qa -- run AIC-12`
- Expected: A yellow car, as with "yellow car"
- Look at: `src/core/ai/plan.ts:59`, `src/core/ai/plan.ts:240`
- Suggestion: Use one helper for word boundaries that knows letters, for example (?<!\p{L}) and (?!\p{L}) with the flag u, in plan.ts and in intent.ts (see also the bug about Polish orders).

## BUG-031 (Medium, open): "Without a spoiler" builds a spoiler

Words for features are only looked for, "without", "no" and "bez" are not understood. The person gets exactly what was excluded. The same with "house without a chimney"; there, houses of more than one floor get a chimney in any case.

- Reproduce: `npm run qa -- run AIC-13`
- Expected: A car without a spoiler
- Look at: `src/core/ai/plan.ts:269`, `src/core/ai/generators.ts:689`
- Suggestion: In has(): ignore a match that follows without / no / bez / brak, and let the plan say "no chimney" to the house generator.

## BUG-032 (Medium, open): School bus becomes a house, firefighter truck a plane, tower crane a skyscraper

The first rule that matches any word wins, so a side word decides: "school" and "building" mean house, "fighter" inside "firefighter" means plane, "tower" beats "crane". No message says that something else was understood. For "warship" and "battleship" the program does say that it does not know the subject, although it can build a warship.

- Reproduce: `npm run qa -- run AIC-14`
- Expected: Bus, truck, crane, castle, ship
- Look at: `src/core/ai/plan.ts:101`, `src/core/ai/plan.ts:116`
- Suggestion: Match whole words, prefer the last noun of the phrase or the more special rule, leave out "building" as a verb, add warship and battleship.

## BUG-034 (Medium, open): The manager does not understand Polish orders such as "Zmień kolor na niebieski"

The README promises Polish. Eight everyday orders work in English and fail in Polish: "Zmień kolor na niebieski", "Usuń komin", "Usuń luźne klocki", "Usuń nakładające się klocki", "Chcę zbudować zamek", "Czy możesz zbudować zamek", "Podaj cenę", "Uderz kulą". The reason is the same as for the Polish colours: \b does not work beside a Polish letter. Written without Polish letters ("usun komin", "zmien kolor na niebieski") several of them work.

- Reproduce: `npm run qa -- run MAN-06`
- Expected: The same tool as for "Change the colour to blue".
- Look at: `src/core/manager/intent.ts:70`, `src/core/manager/intent.ts:98`, `src/core/manager/intent.ts:120`
- Suggestion: A word boundary that knows Polish letters, used in all expressions of intent.ts and plan.ts.

## BUG-036 (Medium, open): "Paint the red bricks green" paints the whole model red

The manager takes the first colour of the sentence and paints everything with it. "Change red to blue" keeps red; on a model built by hand "paint the red bricks green" and even "remove the red bricks" turn all blue, yellow and white bricks red. It says that it is done. Undo brings the colours back.

- Reproduce: `npm run qa -- run MAN-08 MAN-09`
- Expected: Only the red brick becomes green, or the manager says that it cannot do this.
- Look at: `src/app/manager.ts:407`, `src/core/manager/intent.ts:105`, `src/core/ai/plan.ts:290`
- Suggestion: Read "from X to Y", "the X bricks Y" and "remove the X bricks" before the general rule: X limits the bricks, Y is the goal. If only a limit is found, ask.

## BUG-042 (Medium, open): Own parts are missing in an exported project, and nobody is told

Own parts are stored apart from the projects. "Export project" writes only their number. On another computer, or after the browser data were cleared, these bricks cannot be shown. The person who exports a copy to keep or to give away gets only "Project exported".

- Reproduce: `npm run qa -- run IOX-12`
- Expected: The shape of the part is in the file (the format already has the field "custom"), or a clear message.
- Look at: `src/app/studio.ts:299`, `src/core/project/project.ts:41`, `src/app/customparts.ts:27`
- Suggestion: Write the used own parts into "custom" when exporting and offer them to restore() when importing, with the same checks as for a .dat file.

## BUG-022 (Low, open): The project list says "1 days ago"

Every project between 24 and 48 hours old has this text on its card.

- Reproduce: `npm run qa -- run PRJ-16`
- Expected: "1 day ago"
- Look at: `src/app/Home.tsx:36`
- Suggestion: Use the singular for 1 (there is already a count() helper for parts).

## BUG-024 (Low, open): A double click on "New project" makes two projects

Many people double-click everything. create() is not protected while it runs, so an empty second project stays in the list.

- Reproduce: `npm run qa -- run PRJ-18`
- Expected: One project
- Look at: `src/app/studio.ts:223`
- Suggestion: Ignore a second call while the first is running, or disable the button.

## BUG-028 (Low, open): Undo after copying a motor needs two steps

A copied motor brings its control along. The part and the control are two entries in the undo list, so after one Ctrl+Z only the control is gone and the motor still stands there. Same after pasting.

- Reproduce: `npm run qa -- run EDT-12`
- Expected: As before the copy
- Look at: `src/app/editor/editor.ts:768`
- Suggestion: Put model.add and model.setControls into one undo step.

## BUG-029 (Low, open): The joint slider shows the angle of the joint chosen before

The slider "Turn" in Details keeps its own number. It is not set back when another joint is selected or after undo, so it shows an angle the joint does not have, and turning is possible only from there to 180.

- Reproduce: `npm run qa -- run EDT-13`
- Expected: 0 for the joint that was never turned, 0 after undo.
- Look at: `src/app/panels/Inspector.tsx:42`, `src/app/panels/Inspector.tsx:177`
- Suggestion: Set hinge to 0 when the selection or the version changes by something else than the slider.

## BUG-033 (Low, open): Usual Polish forms for the number of floors are ignored

"dom trzy piętra" works, "dom z dwoma piętrami", "dom dwa piętra", "dom cztery piętra" and "dom 5 pięter" give the default.

- Reproduce: `npm run qa -- run AIC-15`
- Expected: Five floors
- Look at: `src/core/ai/plan.ts:255`
- Suggestion: Add dwa, dwoma, cztery, pięć and so on, and the form "pięter".

## BUG-035 (Low, open): Polish questions about weight, number of parts, height and stability are not understood

"Ile to waży?", "Ile ma części?", "Jak wysoki jest?" find no answer, "Czy jest stabilny?" searches the parts library for "stabilny". In English all of them work.

- Reproduce: `npm run qa -- run MAN-07`
- Expected: The answer to "How much does it weigh?"
- Look at: `src/core/manager/intent.ts:136`, `src/core/manager/intent.ts:152`, `src/core/manager/intent.ts:160`
- Suggestion: Add waży/ciężki/części/wysoki/stabilny, and let the search need an object that is a part.

## BUG-037 (Low, open): The manager does not find parts of the model by Polish names

"Where are the motors?" marks the motors, "Gdzie są silniki?" and "Pokaż koła" say that the model has no such part, which is wrong.

- Reproduce: `npm run qa -- run MAN-10`
- Expected: The motors are marked.
- Look at: `src/app/manager.ts:92`
- Suggestion: Translate the usual words (silnik, koło, koło zębate, oś, okno, drzwi) before matching().

## BUG-038 (Low, open): Arrow keys push the motor power over 100 % and below 0

Typed values are kept between 5 and 100, the arrow keys go past the limits. 130 % makes the motor faster than its real data, -25 % turns it round although "Reverse direction" is off. The number is stored and used in the world.

- Reproduce: `npm run qa -- run VEH-09`
- Expected: 100 and 5
- Look at: `src/app/ui/kit.tsx:140`
- Suggestion: Use the same limits for the arrow keys as in done(), and limit speed when a project is read.

## BUG-039 (Low, open): The name of an imported LDraw model is wrong or missing

A file that has its name only in the line "0 Name:" is called "Imported model", and a file without a title gets the name "ROTSTEP 0 0 0" or "CLEAR" from an order for the viewer.

- Reproduce: `npm run qa -- run IOX-09`
- Expected: "Cool car"; the name of the file
- Look at: `src/core/model/ldraw-io.ts:64`
- Suggestion: Leave out CLEAR, ROTSTEP, SAVE, PAUSE, WRITE, PRINT; use "0 Name:" when there is no title.

## BUG-040 (Low, open): LDraw files with old Mac line ends are empty, parts of size zero come in unseen

A rare case. With CR alone as the line end the whole file is one line, so no part is found. A part whose matrix is all zero is accepted, although it has no size and cannot be seen.

- Reproduce: `npm run qa -- run IOX-10`
- Expected: 1 part; 0 parts and a note
- Look at: `src/core/model/ldraw-io.ts:50`
- Suggestion: Split at /\r\n?|\n/ and leave out parts whose determinant is close to 0.

## BUG-041 (Low, open): Polish letters disappear from the names of exported files

The project "Żółty dźwig" is exported as "ty dwig.brick". The title inside the LDraw file is cut in the same way, so the name is also lost after importing it again. A name in another alphabet disappears completely. Lab.tsx does the same with the report of a test.

- Reproduce: `npm run qa -- run IOX-11`
- Expected: "Żółty dźwig.brick", first line "0 Żółty dźwig"
- Look at: `src/app/studio.ts:298`, `src/app/studio.ts:302`, `src/app/lab/Lab.tsx:361`
- Suggestion: Remove only what file systems forbid: \ / : * ? " < > | and control characters; keep all letters (\p{L}).

## BUG-043 (Low, open): "1 visible parts" in the list of savings

The number and the word do not fit when a saving concerns one brick. BUG-018 was the same at another place.

- Reproduce: `npm run qa -- run CNT-06`
- Expected: "1 visible part"
- Look at: `src/app/manual/Manual.tsx:309`
- Suggestion: Use count(), as elsewhere.

## BUG-044 (Low, open): The ring around the chosen colour is cut off in the first row and at the sides

Seen on the pictures of Build in all sizes and in both themes: the ring needs 4 pixels, the box around the palette leaves 2. Red, the colour every new project starts with, is in the first row, so this is the first thing one sees.

- Reproduce: `npm run qa -- run VIS-16`
- Expected: A complete ring
- Look at: `src/app/panels/Parts.tsx:462`, `src/app/theme.css:750`
- Suggestion: padding: 4 for the palette box.

## BUG-045 (Low, open): In the light theme the empty part of sliders is nearly black

The empty rest of the track stands out much more than the yellow filled part, so the slider seems to be full. The browser picks a dark track itself because the accent colour is light. Seen in the test lab in all three sizes.

- Reproduce: `npm run qa -- run VIS-17`
- Expected: A quiet grey track, as in the dark theme
- Look at: `src/app/theme.css:930`
- Suggestion: Draw the track with own colours (appearance: none and ::-webkit-slider-runnable-track, ::-moz-range-track).

