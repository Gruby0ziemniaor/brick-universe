# Test results

> Written by `npm run qa -- report` from executed tests only. Do not edit by hand.

Program version **1.0.2**, source `2e3777202ee52f10`, 2026-12-23 17:03 UTC, Linux 6.18.44-fc-v5705, Node v22.24.0, 4 processor cores.

## Verdict

**NOT READY FOR USERS, READY FOR FURTHER TESTING** - No critical test fails, but 1 bug(s) or unexplained failures of severity High are open.

**Quality score: 60.6 of 100.** Test coverage: 97 % (weighted).

| | Cases | Critical |
|---|---|---|
| Total | 197 | 41 |
| Passed | 163 | 40 |
| Failed | 27 | 0 |
| Blocked | 2 | 0 |
| Untested | 5 | 1 |

Behind these cases are 464 automated tests that ran with this source: 435 passed, 27 failed, 2 blocked.

### How the score is calculated

1. Every case has a weight: critical 8, high 4, medium 2, low 1. Cases that ran: 758 points passed, 43 points failed. 758 / (758 + 43) = **94.6 %**.
2. Every open bug costs extra: Critical 15, High 5, Medium 2, Low 0.5. 1 × High, 11 × Medium, 14 × Low = **-34**.
3. Limits: never more than the coverage while that is below 80 %, at most 89 while a critical case is untested or blocked, at most 59 while one fails or a critical bug is open. No limit applies here.
4. Cases that did not run are **not** counted as passed. They lower the coverage: 801 of 822 points were tested.

**Production-ready** needs all of this: every critical case passed, no open bug of severity Critical or High, coverage and score of at least 90.

## Results by area

| Area | Passed | Failed | Blocked | Untested | Score |
|---|---|---|---|---|---|
| Main menu and start screen | 2 |  |  |  | 100 % |
| Projects: create, save, load, duplicate, delete | 13 | 5 |  |  | 88 % |
| Parts library, search and filters | 10 | 1 |  |  | 95 % |
| 3D editor: placing, turning, undo | 9 | 4 |  |  | 88 % |
| Connections and snapping | 6 |  |  |  | 100 % |
| AI construction | 10 | 4 |  | 1 | 86 % |
| AI Manager | 5 | 5 |  |  | 67 % |
| Physics | 10 |  |  |  | 100 % |
| Mechanical systems: gears, joints, suspension | 7 |  |  |  | 100 % |
| Vehicles and controls | 7 | 1 |  | 1 | 97 % |
| Virtual world | 7 |  |  | 1 | 100 % |
| Destruction laboratory | 7 |  |  |  | 100 % |
| Import and export | 8 | 4 |  |  | 88 % |
| Building instructions | 5 |  |  |  | 100 % |
| Parts counting and cost | 5 | 1 |  | 1 | 95 % |
| Settings and interface | 5 |  |  |  | 100 % |
| Visual quality | 15 | 2 |  |  | 97 % |
| Performance | 9 |  | 2 |  | 100 % |
| Stability | 3 |  |  |  | 100 % |
| Security | 13 |  |  |  | 100 % |
| Windows and Linux program | 3 |  |  | 1 | 100 % |
| Web edition | 3 |  |  |  | 100 % |
| Source code | 1 |  |  |  | 100 % |

## Open bugs

| Bug | Severity | Status | Title | Cases |
|---|---|---|---|---|
| [BUG-020](bugs/BUGS.md#bug-020) | High | open | Restoring an earlier version throws away unsaved work and says it was kept | PRJ-14 |
| [BUG-021](bugs/BUGS.md#bug-021) | Medium | open | A project renamed during a build gets its old name back when the build ends | PRJ-15 |
| [BUG-023](bugs/BUGS.md#bug-023) | Medium | open | After deleting a found project all others stay hidden and the search field is gone | PRJ-17 |
| [BUG-025](bugs/BUGS.md#bug-025) | Medium | open | 650 old part numbers are not found by the search | LIB-11 |
| [BUG-026](bugs/BUGS.md#bug-026) | Medium | open | "Mirror a copy" puts the copy exactly into the original | EDT-10 |
| [BUG-027](bugs/BUGS.md#bug-027) | Medium | open | Building symmetrically puts the mirrored brick into the placed one | EDT-11 |
| [BUG-030](bugs/BUGS.md#bug-030) | Medium | open | Polish colours and sizes with Polish letters are ignored: "żółty" is not yellow | AIC-12 |
| [BUG-031](bugs/BUGS.md#bug-031) | Medium | open | "Without a spoiler" builds a spoiler | AIC-13 |
| [BUG-032](bugs/BUGS.md#bug-032) | Medium | open | School bus becomes a house, firefighter truck a plane, tower crane a skyscraper | AIC-14 |
| [BUG-034](bugs/BUGS.md#bug-034) | Medium | open | The manager does not understand Polish orders such as "Zmień kolor na niebieski" | MAN-06 |
| [BUG-036](bugs/BUGS.md#bug-036) | Medium | open | "Paint the red bricks green" paints the whole model red | MAN-08, MAN-09 |
| [BUG-042](bugs/BUGS.md#bug-042) | Medium | open | Own parts are missing in an exported project, and nobody is told | IOX-12 |
| [BUG-022](bugs/BUGS.md#bug-022) | Low | open | The project list says "1 days ago" | PRJ-16 |
| [BUG-024](bugs/BUGS.md#bug-024) | Low | open | A double click on "New project" makes two projects | PRJ-18 |
| [BUG-028](bugs/BUGS.md#bug-028) | Low | open | Undo after copying a motor needs two steps | EDT-12 |
| [BUG-029](bugs/BUGS.md#bug-029) | Low | open | The joint slider shows the angle of the joint chosen before | EDT-13 |
| [BUG-033](bugs/BUGS.md#bug-033) | Low | open | Usual Polish forms for the number of floors are ignored | AIC-15 |
| [BUG-035](bugs/BUGS.md#bug-035) | Low | open | Polish questions about weight, number of parts, height and stability are not understood | MAN-07 |
| [BUG-037](bugs/BUGS.md#bug-037) | Low | open | The manager does not find parts of the model by Polish names | MAN-10 |
| [BUG-038](bugs/BUGS.md#bug-038) | Low | open | Arrow keys push the motor power over 100 % and below 0 | VEH-09 |
| [BUG-039](bugs/BUGS.md#bug-039) | Low | open | The name of an imported LDraw model is wrong or missing | IOX-09 |
| [BUG-040](bugs/BUGS.md#bug-040) | Low | open | LDraw files with old Mac line ends are empty, parts of size zero come in unseen | IOX-10 |
| [BUG-041](bugs/BUGS.md#bug-041) | Low | open | Polish letters disappear from the names of exported files | IOX-11 |
| [BUG-043](bugs/BUGS.md#bug-043) | Low | open | "1 visible parts" in the list of savings | CNT-06 |
| [BUG-044](bugs/BUGS.md#bug-044) | Low | open | The ring around the chosen colour is cut off in the first row and at the sides | VIS-16 |
| [BUG-045](bugs/BUGS.md#bug-045) | Low | open | In the light theme the empty part of sliders is nearly black | VIS-17 |

Repaired and verified by running the tests again: BUG-001 (High), BUG-002 (Medium), BUG-003 (High), BUG-004 (Medium), BUG-005 (High), BUG-006 (High), BUG-007 (Medium), BUG-008 (Medium), BUG-009 (Low), BUG-010 (Low), BUG-011 (Low), BUG-012 (Low), BUG-013 (High), BUG-014 (Medium), BUG-015 (Low), BUG-016 (Low), BUG-017 (Low), BUG-018 (Low), BUG-019 (Medium).

## Failed cases

- **PRJ-14** (high) Bringing back an earlier version keeps unsaved work. Bug: BUG-020
  - [PRJ-14] bringing back an earlier version does not throw away what was not saved yet: `Error: numbers of bricks in all kept versions expect(received).toContain(expected) // indexOf Expected value: 4 Received array: [1, 0] 70 \|     found.push(await count(p)); 71 \|   } > 72 \|   expect(found, 'numbers of bricks in all kept versions').toContain(…`
- **PRJ-15** (medium) A new name given during a build stays. Bug: BUG-021
  - [PRJ-15] a project renamed on the start screen keeps its new name when its build ends: `Error: expect(locator).toContainText(expected) failed Locator: getByTestId('project-card').first() Expected substring: "Granny’s castle" Received string:    "Castle5,435 parts · just now" Timeout: 15000ms Call log: - Expect "toContainText" getByTestId('projec…`
- **PRJ-16** (low) Times in the project list are written correctly. Bug: BUG-022
  - [PRJ-16] times in the project list are written correctly: `Error: expect(locator).toContainText(expected) failed Locator: getByTestId('project-card').first() Expected substring: "1 day ago" Received string:    "New project1 part · 1 days ago" Timeout: 15000ms Call log: - Expect "soft toContainText" getByTestId('proje…`
- **PRJ-17** (medium) A search that is no longer shown does not hide projects. Bug: BUG-023
  - [PRJ-17] a search that is no longer on the screen does not hide projects: `Error: four projects are left expect(locator).toHaveCount(expected) failed Locator:  getByTestId('project-card') Expected: 4 Received: 0 Timeout:  15000ms Call log: - four projects are left getByTestId('project-card') with timeout 15000ms - waiting for getByT…`
- **PRJ-18** (low) A double click on "New project" makes one project. Bug: BUG-024
  - [PRJ-18] a double click on "New project" makes one project: `Error: expect(locator).toHaveCount(expected) failed Locator:  getByTestId('project-card') Expected: 1 Received: 2 Timeout:  15000ms Call log: - Expect "toHaveCount" getByTestId('project-card') with timeout 15000ms - waiting for getByTestId('project-card') 34 …`
- **LIB-11** (medium) Old part numbers are found. Bug: BUG-025
  - old part numbers and foreign files > [LIB-11] a part is found under its old number too: `AssertionError: old numbers without a result, for example 14 (now 3350),30 (now 70644),37 (now 44658),38 (now 57467),39 (now 3087c),43 (now 2525): expected 650 to be +0 // Object.is equality`
- **EDT-10** (medium) "Mirror a copy" does not put the copy into the original. Bug: BUG-026
  - [EDT-10] "Mirror a copy" never puts the copy into the original: `Error: 3003 at -100 -24 0; 3001 at 0 -24 0; 3003 at 100 -24 0; 3001 at 0 -24 0 expect(received).toBe(expected) // Object.is equality Expected: 4 Received: 3 124 \|   await p.waitForTimeout(300); 125 \|   const at = (await bricks(p)).map(b => '${b.part} at ${b…`
- **EDT-11** (medium) Building symmetrically makes no overlapping bricks. Bug: BUG-027
  - [EDT-11] building symmetrically never puts two bricks into each other: `Error: bricks 80 wide at x -20, y -24, z 20 and x 20, y -24, z 20 expect(received).toBe(expected) // Object.is equality Expected: false Received: true 159 \|       const [a, b] = [l[i].m, l[j].m]; 160 \|       const inside = Math.abs(a[0] - b[0]) < 79 && Math…`
- **EDT-12** (low) A copied motor goes away with one undo. Bug: BUG-028
  - [EDT-12] a copied motor with its control goes away with one undo: `Error: after one undo expect(received).toBe(expected) // Object.is equality Expected: "1563 parts, 3 controls" Received: "1564 parts, 3 controls" 187 \|   await p.keyboard.press('Escape'); 188 \|   await undoes(p); > 189 \|   expect(await state(), 'after one …`
- **EDT-13** (low) The joint slider shows the chosen joint. Bug: BUG-029
  - [EDT-13] the joint slider belongs to the chosen joint, not to the one before: `Error: a joint that was never turned stands at 0 expect(locator).toHaveValue(expected) failed Locator:  getByLabel('Turn', { exact: true }).and(locator('input[type=range]')) Expected: "0" Received: "90" Timeout:  2000ms Call log: - a joint that was never turn…`
- **AIC-12** (medium) Polish colours and sizes are used. Bug: BUG-030
  - AI builder, everyday wishes > [AIC-12] Polish colours and sizes are used like the English ones: `AssertionError: "żółty samochód" gives 4, expected 14; "żółty dom" gives 19, expected 14; "małą łódź" gives 1, expected 0.75; "dużą ciężarówkę" gives 1, expected 1.2: expected 4 to be +0 // Object.is equality`
- **AIC-13** (medium) "Without" is respected. Bug: BUG-031
  - AI builder, everyday wishes > [AIC-13] "without a spoiler" and "without a chimney" are respected: `AssertionError: "red car without a spoiler" gives "spoiler", expected ""; "red car, no spoiler" gives "spoiler", expected ""; "czerwony samochód bez spoilera" gives "spoiler", expected ""; "house without a chimney" gives "chimney", expected "": expected 4 to …`
- **AIC-14** (medium) Subjects of two words are recognised. Bug: BUG-032
  - AI builder, everyday wishes > [AIC-14] a subject of two words is not taken for another one: `AssertionError: "school bus" gives "house", expected "truck"; "firefighter truck" gives "plane", expected "truck"; "tower crane" gives "skyscraper", expected "crane"; "I am building a castle" gives "house", expected "castle"; "warship" gives "says it does not…`
- **AIC-15** (low) The number of floors is understood in Polish. Bug: BUG-033
  - AI builder, everyday wishes > [AIC-15] the number of floors is understood in both languages: `AssertionError: "dom z dwoma piętrami" gives undefined, expected 2; "dom dwa piętra" gives undefined, expected 2; "dom cztery piętra" gives undefined, expected 4; "dom 5 pięter" gives undefined, expected 5: expected 4 to be +0 // Object.is equality`
- **MAN-06** (medium) Polish orders are understood like English ones. Bug: BUG-034
  - AI manager (offline), everyday sentences > [MAN-06] Polish orders that begin or end with a Polish letter are understood like the …: `AssertionError: "Zmień kolor na niebieski" gives "", expected "change_model"; "Usuń komin" gives "", expected "change_model"; "Usuń luźne klocki" gives "", expected "fix"; "Usuń nakładające się klocki" gives "", expected "fix"; "Chcę zbudować zamek" gives "",…`
- **MAN-07** (medium) Questions about weight, parts and size work in Polish. Bug: BUG-035
  - AI manager (offline), everyday sentences > [MAN-07] questions about weight, number of parts and size are understood in both langu…: `AssertionError: "Ile to waży?" gives "", expected "project_status"; "Ile waży ten model?" gives "", expected "project_status"; "Ile ma części?" gives "", expected "project_status"; "Jak wysoki jest?" gives "", expected "project_status"; "Jak ciężki jest?" giv…`
- **MAN-08** (medium) "From red to blue" becomes blue. Bug: BUG-036
  - AI manager (offline), everyday sentences > [MAN-08] "from red to blue" ends in blue, not in red: `AssertionError: "change red to blue" gives 4, expected 1; "change the colour from red to blue" gives 4, expected 1; "paint the red parts black" gives 4, expected 0; "zmien czerwony na niebieski" gives 4, expected 1: expected 4 to be +0 // Object.is equality`
- **MAN-09** (medium) An order for bricks of one colour leaves the others alone. Bug: BUG-036
  - [MAN-09] an order for bricks of one colour leaves the others alone: `Error: "paint the red bricks green": red 4 becomes green 2, blue, yellow and white stay expect(received).toBe(expected) // Object.is equality Expected: "2,1,14,15" Received: "4,4,4,4" 201 \|   const colours = async () => (await bricks(p)).map(b => b.color).jo…`
- **MAN-10** (low) Parts of the model are found by Polish names. Bug: BUG-037
  - [MAN-10] parts of the model are found by their Polish names: `Error: expect(received).toMatch(expected) Expected pattern: /Marked \d+ part/ Received string:  "The model has no part that matches “silniki”.· Marked parts Search the library" 212 \|   await manager(p); 213 \|   expect(await ask(p, 'Where are the motors?')).…`
- **VEH-09** (low) Arrow keys respect the limits of the motor power. Bug: BUG-038
  - [VEH-09] the arrow keys cannot push a motor beyond the speed the field allows: `Error: highest value is 100 expect(received).toBeLessThanOrEqual(expected) Expected: <= 100 Received:    130 304 \|   await expect(f).toHaveValue('100'); 305 \|   for (let i = 0; i < 3; i++) await f.press('ArrowUp'); > 306 \|   expect.soft(Number(await f.inpu…`
- **IOX-09** (low) The name of an LDraw model comes from its title lines. Bug: BUG-039
  - old part numbers and foreign files > [IOX-09] the name of an LDraw model comes from its title lines, never from an order for the …: `AssertionError: "0 Name: Cool car.ldr 0 Author: Me 1 4 0 0 0 1 0 0 0 1 0 0 0 1 3001.dat" gives "Imported model", expected "Cool car"; "1 4 0 0 0 1 0 0 0 1 0 0 0 1 3001.dat 0 ROTSTEP 0 0 0 " gives "ROTSTEP 0 0 0", expected "Imported model"; "0 CLEAR 1 4 0 0 0 …`
- **IOX-10** (low) Every kind of line end is read, parts of size zero are not. Bug: BUG-040
  - old part numbers and foreign files > [IOX-10] line ends of every system can be read, and a part squeezed to nothing is not taken …: `AssertionError: old Mac: expected +0 to be 1 // Object.is equality AssertionError: a part of size zero: expected 1 to be +0 // Object.is equality`
- **IOX-11** (low) Polish letters of the name stay in exported files. Bug: BUG-041
  - [IOX-11] Polish letters of the project name stay in the exported files: `Error: expect(received).toBe(expected) // Object.is equality Expected: "Żółty dźwig.brick" Received: "ty dwig.brick" 227 \|   }; 228 \|   const a = await get('Export project'); > 229 \|   expect.soft(a.name).toBe('Żółty dźwig.brick'); \|                      …`
- **IOX-12** (medium) Own parts travel with an exported project. Bug: BUG-042
  - [IOX-12] an exported project takes its own parts along, or says that it does not: `Error: shape of the part in the file: false; the program said: Project exported expect(received).toBe(expected) // Object.is equality Expected: true Received: false 436 \|     inside \|\| /own part\|my parts/i.test(said), 437 \|     'shape of the part in the …`
- **CNT-06** (low) One part is called "part". Bug: BUG-043
  - [CNT-06] a saving for a single part says "part", not "parts": `Error: expect(locator).toHaveText(expected) failed Locator: getByText(/^1 (visible\|hidden) parts?$/).first() Expected pattern: /^1 (visible\|hidden) part$/ Received string:  "1 visible parts" Timeout: 15000ms Call log: - Expect "toHaveText" getByText(/^1 (vi…`
- **VIS-16** (low) The mark around the chosen colour is complete. Bug: BUG-044
  - [VIS-16] the mark around the chosen colour is not cut off: `Error: expect(received).toEqual(expected) // deep equality - Expected  - 1 + Received  + 7 - Array [] + Array [ +   "Dark Grey: top 2.0 px of room for a mark of 4 px", +   "Dark Grey: left 2.0 px of room for a mark of 4 px", +   "White: top 2.0 px of room for…`
- **VIS-17** (low) Sliders look right in the light theme. Bug: BUG-045
  - [VIS-17] the empty part of a slider does not stand out more than the filled part: `Error: Light theme: contrast of the empty part 11.1, of the filled part 1.5 expect(received).toBeLessThanOrEqual(expected) Expected: <= 1.5303924431985536 Received:    11.086786514134864 377 \|     expect 378 \|       .soft(c.empty, '${theme} theme: contrast …`

## Not tested, and why

- **AIC-11** (medium, untested) Planning with Claude and a real key: Needs a real, paid API key. Never ask for one in chat: the person types it into the program.
- **VEH-08** (medium, untested) A real gamepad: Needs a real gamepad on a computer with a screen.
- **WLD-08** (low, untested) Sound can be heard: Needs loudspeakers and somebody who listens.
- **CNT-05** (medium, untested) Real shop offers: Needs real access keys, which the person types into the program.
- **PRF-06** (high, blocked) Smooth pictures while building and driving: No graphics card here (ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)). These numbers show software drawing, not what a user sees. Run again with GPU=1 on a computer with a card.
- **PRF-09** (medium, blocked) Nothing got much slower than before: First run on this machine: the numbers were stored, the next run compares with them.
- **DSK-04** (critical, untested) Install and start on a real Windows computer: Needs a real Windows 10 or 11 computer. Emulation such as Wine does not count.

## Performance

Machine: Intel(R) Xeon(R) Processor @ 2.10GHz x4, ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver), 16 GB, Linux 6.18.44-fc-v5705. **No graphics card: frame rates show software drawing and are not what a user sees.**

| Project | Parts | Open | Save | Paint all | Undo | Memory (JS / all processes) | Draw calls | Triangles | FPS | p50 / p95 / p99 / worst ms | Spikes | CPU: page / graphics |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| small | 150 | 397 ms | 156 ms | 20 ms | 6 ms | 24 / 645 MB | 79 | 149798 | 10 | 83.4 / 150.1 / 166.6 / 166.6 | 0 of 47 | 7 % / 105 % |
| medium | 982 | 332 ms | 521 ms | 41 ms | 37 ms | 28.4 / 600 MB | 165 | 552084 | 4.2 | 216.7 / 333.3 / 450 / 450 | 0 of 47 | 7 % / 102 % |
| large | 10802 | 675 ms | 2158 ms | 398 ms | 411 ms | 77 / 825 MB | 88 | 4108484 | 2.1 | 449.9 / 666.6 / 950 / 950 | 0 of 27 | 3 % / 101 % |
| world, driving | - | 4913 ms | - | - | - | - / 992 MB | 193 | 715321 | 4.5 | 216.8 / 283.3 / 283.4 / 283.4 | 0 of 37 | 31 % / 84 % |

| Physics alone | Parts | Moving bodies | Speed against real time | Mean step | 99th percentile | Worst step |
|---|---|---|---|---|---|---|
| red_supercar | 1563 | 9 | 7.3x | 0.57 ms | 1.3 ms | 2 ms | 0 per second, 0 ms |
| tank | 1238 | 8 | 3.3x | 1.27 ms | 1.9 ms | 2 ms | 0 per second, 0 ms |
| excavator | 913 | 10 | 3.2x | 1.28 ms | 2.1 ms | 3 ms | 0 per second, 0 ms |
| crane | 901 | 11 | 3.0x | 1.41 ms | 2.0 ms | 2 ms | 0 per second, 0 ms |
| robot | 1625 | 8 | 5.5x | 0.75 ms | 1.1 ms | 1 ms | 0 per second, 0 ms |
| house | 982 | 15 | 20.8x | 0.20 ms | 1.5 ms | 3 ms | 0 per second, 0 ms |

Memory over six rounds through all screens: 39.7, 40.6, 40.4, 41.1, 41.7, 42.2 MB; shapes 205, 205, 205, 205, 205, 205.

What would help:

- large: 4.1 million triangles per frame. Use the simpler shapes earlier for far bricks (budget in src/render/engine.ts).
- Physics: the heaviest example is crane with 3x real time and 11 moving bodies (1.41 ms per step at 240 steps a second).
- Frame rates were measured without a graphics card and say nothing about a normal computer.

## Visual and security results

- Visual quality: VIS-01 passed, VIS-02 passed, VIS-03 passed, VIS-04 passed, VIS-05 passed, VIS-06 passed, VIS-07 passed, VIS-08 passed, VIS-09 passed, VIS-10 passed, VIS-11 passed, VIS-12 passed, VIS-13 passed, VIS-14 passed, VIS-15 passed, VIS-16 **FAILED**, VIS-17 **FAILED**
- Security: SEC-01 passed, SEC-02 passed, SEC-03 passed, SEC-04 passed, SEC-05 passed, SEC-07 passed, SEC-08 passed, SEC-10 passed, SEC-11 passed, SEC-12 passed, SEC-13 passed, SEC-14 passed, SEC-15 passed
- Pictures of every screen in both themes and three sizes: `AI_TESTER/results/screens/` (made anew by every run of the suite `ui`).

## Recommended next

1. Repair BUG-020 (High): Restoring an earlier version throws away unsaved work and says it was kept
2. Repair BUG-021 (Medium): A project renamed during a build gets its old name back when the build ends
3. Repair BUG-023 (Medium): After deleting a found project all others stay hidden and the search field is gone
4. Repair BUG-025 (Medium): 650 old part numbers are not found by the search
5. Repair BUG-026 (Medium): "Mirror a copy" puts the copy exactly into the original
6. Repair BUG-027 (Medium): Building symmetrically puts the mirrored brick into the placed one
7. Repair BUG-030 (Medium): Polish colours and sizes with Polish letters are ignored: "żółty" is not yellow
8. Repair BUG-031 (Medium): "Without a spoiler" builds a spoiler
9. Repair BUG-032 (Medium): School bus becomes a house, firefighter truck a plane, tower crane a skyscraper
10. Repair BUG-034 (Medium): The manager does not understand Polish orders such as "Zmień kolor na niebieski"
11. Repair BUG-036 (Medium): "Paint the red bricks green" paints the whole model red
12. Repair BUG-042 (Medium): Own parts are missing in an exported project, and nobody is told
13. Repair BUG-022 (Low): The project list says "1 days ago"
14. Repair BUG-024 (Low): A double click on "New project" makes two projects
15. Repair BUG-028 (Low): Undo after copying a motor needs two steps
16. Repair BUG-029 (Low): The joint slider shows the angle of the joint chosen before
17. Repair BUG-033 (Low): Usual Polish forms for the number of floors are ignored
18. Repair BUG-035 (Low): Polish questions about weight, number of parts, height and stability are not understood
19. Repair BUG-037 (Low): The manager does not find parts of the model by Polish names
20. Repair BUG-038 (Low): Arrow keys push the motor power over 100 % and below 0
21. Repair BUG-039 (Low): The name of an imported LDraw model is wrong or missing
22. Repair BUG-040 (Low): LDraw files with old Mac line ends are empty, parts of size zero come in unseen
23. Repair BUG-041 (Low): Polish letters disappear from the names of exported files
24. Repair BUG-043 (Low): "1 visible parts" in the list of savings
25. Repair BUG-044 (Low): The ring around the chosen colour is cut off in the first row and at the sides
26. Repair BUG-045 (Low): In the light theme the empty part of sliders is nearly black
27. Run DSK-04 (critical): Install and start on a real Windows computer
28. Run PRF-06: Smooth pictures while building and driving

## Every case

| Case | Priority | Result | Title | Tests run |
|---|---|---|---|---|
| MNU-01 | critical | passed | Every button of the start screen answers | 1 |
| MNU-02 | medium | passed | Menus open under their button and do not cover each other | 2 |
| PRJ-01 | critical | passed | Saving and loading returns exactly the same model | 1 |
| PRJ-02 | critical | passed | Damaged project files are refused or repaired | 2 |
| PRJ-03 | high | passed | New bricks never replace loaded ones | 1 |
| PRJ-04 | high | passed | A hostile file cannot change the program itself | 1 |
| PRJ-05 | high | passed | Unusual project names | 1 |
| PRJ-06 | high | passed | A duplicate is independent of its original | 1 |
| PRJ-07 | critical | passed | Nothing is lost when the program is closed right after a change | 1 |
| PRJ-08 | critical | passed | Create, save, close and open a project | 2 |
| PRJ-09 | high | passed | A new name typed while the program is saving is kept | 1 |
| PRJ-10 | critical | passed | Rename, duplicate, sort into folders, search and delete | 2 |
| PRJ-11 | critical | passed | A damaged project falls back to the last good version | 4 |
| PRJ-12 | high | passed | Earlier versions can be restored | 2 |
| PRJ-13 | high | passed | Many saves at the same time do not mix | 3 |
| PRJ-14 | high | **FAILED** | Bringing back an earlier version keeps unsaved work | 1 |
| PRJ-15 | medium | **FAILED** | A new name given during a build stays | 1 |
| PRJ-16 | low | **FAILED** | Times in the project list are written correctly | 1 |
| PRJ-17 | medium | **FAILED** | A search that is no longer shown does not hide projects | 1 |
| PRJ-18 | low | **FAILED** | A double click on "New project" makes one project | 1 |
| LIB-01 | high | passed | Every row of the parts database is complete | 1 |
| LIB-02 | critical | passed | A part that is not in the database is never made up | 1 |
| LIB-03 | medium | passed | Search finds the right part first | 1 |
| LIB-04 | high | passed | Known bricks have their real size | 1 |
| LIB-05 | high | passed | Parts from the whole database can be opened | 1 |
| LIB-06 | low | passed | Known bricks weigh what they weigh on a scale | 1 |
| LIB-07 | high | passed | Search field, categories, favourites and "nothing found" | 1 |
| LIB-08 | medium | passed | The part you type is the first one on the screen | 1 |
| LIB-09 | medium | passed | Own part files | 3 |
| LIB-10 | critical | passed | The database holds the full official library | 16 |
| LIB-11 | medium | **FAILED** | Old part numbers are found | 1 |
| EDT-01 | critical | passed | Undo and redo after 500 random changes | 1 |
| EDT-02 | high | passed | Keyboard: move, turn, lift, delete | 1 |
| EDT-03 | high | passed | A hundred fast key presses | 1 |
| EDT-04 | critical | passed | Take a part, place it and stack another on its studs | 1 |
| EDT-05 | critical | passed | Undo and redo step through every change | 6 |
| EDT-06 | high | passed | Colour, copy, paste, duplicate, group, mirror, hide | 1 |
| EDT-07 | medium | passed | Building symmetrically | 1 |
| EDT-08 | high | passed | All tools, views and panels | 1 |
| EDT-09 | medium | passed | Exact position and turning of a selected part | 1 |
| EDT-10 | medium | **FAILED** | "Mirror a copy" does not put the copy into the original | 1 |
| EDT-11 | medium | **FAILED** | Building symmetrically makes no overlapping bricks | 1 |
| EDT-12 | low | **FAILED** | A copied motor goes away with one undo | 1 |
| EDT-13 | low | **FAILED** | The joint slider shows the chosen joint | 1 |
| SNP-01 | critical | passed | Every promised connection is real | 1 |
| SNP-02 | critical | passed | A placement shown as free never overlaps another brick | 1 |
| SNP-03 | high | passed | Wrong neighbours are not joined | 1 |
| SNP-04 | high | passed | Overlapping bricks are always noticed | 1 |
| SNP-05 | critical | passed | All kinds of connections: studs, pins, axles, tyres | 10 |
| SNP-06 | high | passed | Snapping follows the pointer | 10 |
| AIC-01 | critical | passed | Fifteen wishes in English and Polish give sound models | 15 |
| AIC-02 | high | passed | Strange wishes | 1 |
| AIC-03 | high | passed | Building can be stopped at once | 1 |
| AIC-04 | medium | passed | The same wish and number give the same model | 1 |
| AIC-05 | high | passed | Stopping a build leaves an existing model alone | 1 |
| AIC-06 | critical | passed | Describe a model on the first page and get it built | 1 |
| AIC-07 | high | passed | Change a finished model, make another version, undo | 1 |
| AIC-08 | medium | passed | Stop, reload and continue a build | 1 |
| AIC-09 | high | passed | A wish that cannot be fulfilled is answered honestly | 25 |
| AIC-10 | high | passed | All kinds of buildings and machines are one sound piece | 16 |
| AIC-11 | medium | untested | Planning with Claude and a real key | by hand |
| AIC-12 | medium | **FAILED** | Polish colours and sizes are used | 1 |
| AIC-13 | medium | **FAILED** | "Without" is respected | 1 |
| AIC-14 | medium | **FAILED** | Subjects of two words are recognised | 1 |
| AIC-15 | low | **FAILED** | The number of floors is understood in Polish | 1 |
| MAN-01 | high | passed | The same order in English and Polish | 1 |
| MAN-02 | high | passed | Strange messages never start something destructive | 1 |
| MAN-03 | high | passed | Tags in a message stay text | 1 |
| MAN-04 | high | passed | Answers come from the real model and orders change it | 53 |
| MAN-05 | medium | passed | Calculated speed, pull and gear ratios | 2 |
| MAN-06 | medium | **FAILED** | Polish orders are understood like English ones | 1 |
| MAN-07 | medium | **FAILED** | Questions about weight, parts and size work in Polish | 1 |
| MAN-08 | medium | **FAILED** | "From red to blue" becomes blue | 1 |
| MAN-09 | medium | **FAILED** | An order for bricks of one colour leaves the others alone | 1 |
| MAN-10 | low | **FAILED** | Parts of the model are found by Polish names | 1 |
| PHY-01 | critical | passed | Falling follows real gravity | 1 |
| PHY-02 | critical | passed | A brick comes to rest on the floor | 1 |
| PHY-03 | high | passed | Bricks piled on each other do not sink into each other | 1 |
| PHY-04 | high | passed | A fast brick does not pass through a wall | 1 |
| PHY-05 | high | passed | A collision keeps the momentum and creates no energy | 1 |
| PHY-06 | critical | passed | Nothing floats without a connection | 1 |
| PHY-07 | medium | passed | The same start gives the same result | 1 |
| PHY-08 | high | passed | Standing models stand still | 7 |
| PHY-09 | high | passed | Weight, friction, floating, motors and power | 7 |
| PHY-10 | high | passed | Strength of structures | 5 |
| MEC-01 | critical | passed | Gears turn the right way at the right speed | 1 |
| MEC-02 | high | passed | Locked gears are reported | 1 |
| MEC-03 | high | passed | Machines made by the builder are free of jammed gears | 7 |
| MEC-04 | high | passed | Rigid and moving joints | 8 |
| MEC-05 | low | passed | An arm on a free pin falls and hangs down | 1 |
| SUS-01 | high | passed | A shock absorber without load is calm | 1 |
| SUS-02 | high | passed | A shock absorber gives way by its spring rate | 1 |
| VEH-01 | critical | passed | Vehicles drive forward, backward and stop | 4 |
| VEH-02 | high | passed | Vehicles turn the way they are steered | 3 |
| VEH-03 | high | passed | Thirty seconds of changing orders at full power | 1 |
| VEH-04 | high | passed | Vehicles keep their direction when nobody steers | 4 |
| VEH-05 | critical | passed | Driving on the screen | 3 |
| VEH-06 | high | passed | Special machines: crane, excavator, tank, robot | 4 |
| VEH-07 | high | passed | Keys, gamepad mapping and channels | 9 |
| VEH-08 | medium | untested | A real gamepad | by hand |
| VEH-09 | low | **FAILED** | Arrow keys respect the limits of the motor power | 1 |
| WLD-01 | critical | passed | Keys drive the car on the screen | 1 |
| WLD-02 | high | passed | Going from screen to screen while driving | 1 |
| WLD-03 | high | passed | Every place can be visited | 1 |
| WLD-04 | high | passed | Cameras, pause, slow motion, map, repair, sound switch | 1 |
| WLD-05 | medium | passed | The on-screen stick and the mouse | 2 |
| WLD-06 | medium | passed | Water and gravel | 2 |
| WLD-07 | medium | passed | An empty project in the world | 1 |
| WLD-08 | low | untested | Sound can be heard | by hand |
| LAB-01 | high | passed | All thirteen tests end with sound numbers | 13 |
| LAB-02 | high | passed | A harder test never does less damage | 1 |
| LAB-03 | medium | passed | The same test twice gives the same result | 1 |
| LAB-04 | high | passed | A test on the screen does not change the model | 1 |
| LAB-05 | critical | passed | Drop test with report, file and weak points | 1 |
| LAB-06 | high | passed | Stop a test and start another one | 1 |
| LAB-07 | high | passed | Laboratory physics | 9 |
| IOX-01 | critical | passed | Every example model survives LDraw export and import | 1 |
| IOX-02 | medium | passed | Parts with a wrong colour in a file are not lost | 1 |
| IOX-03 | high | passed | Unknown parts are counted and named | 1 |
| IOX-04 | high | passed | Files inside files inside files cannot freeze the program | 1 |
| IOX-05 | high | passed | A file that contains itself | 1 |
| IOX-06 | high | passed | A whole model out as .ldr and back on the screen | 1 |
| IOX-07 | high | passed | Strange files | 1 |
| IOX-08 | critical | passed | Own format and LDraw through the menus | 2 |
| IOX-09 | low | **FAILED** | The name of an LDraw model comes from its title lines | 1 |
| IOX-10 | low | **FAILED** | Every kind of line end is read, parts of size zero are not | 1 |
| IOX-11 | low | **FAILED** | Polish letters of the name stay in exported files | 1 |
| IOX-12 | medium | **FAILED** | Own parts travel with an exported project | 1 |
| INS-01 | critical | passed | Every part appears in exactly one step | 7 |
| INS-02 | high | passed | Nothing, one part, two separate piles | 1 |
| INS-03 | high | passed | The manual counts the same parts as the model | 1 |
| INS-04 | critical | passed | Steps, parts, cost and every export on the screen | 1 |
| INS-05 | high | passed | Buildable order | 5 |
| CNT-01 | critical | passed | The parts list holds exactly the parts of the model | 7 |
| CNT-02 | high | passed | Costs add up in every currency | 5 |
| CNT-03 | high | passed | CSV, Excel and wanted list agree with the model | 1 |
| CNT-04 | high | passed | Prices, currencies and savings | 13 |
| CNT-05 | medium | untested | Real shop offers | by hand |
| CNT-06 | low | **FAILED** | One part is called "part" | 1 |
| CNT-07 | low | passed | Escape leaves a price as it was | 1 |
| SET-01 | high | passed | Every tab and switch of the settings | 1 |
| SET-02 | high | passed | Theme, quality, keys and layout are kept | 1 |
| SET-03 | high | passed | Window sizes from small to large | 4 |
| SET-04 | low | passed | Keyboard help | 1 |
| SET-05 | high | passed | A computer without 3D graphics | 1 |
| VIS-01 | high | passed | Screen "start": nothing covered, cut off or without a name | 1 |
| VIS-02 | high | passed | Screen "projects": nothing covered, cut off or without a name | 1 |
| VIS-03 | high | passed | Screen "build": nothing covered, cut off or without a name | 1 |
| VIS-04 | high | passed | Screen "AI build": nothing covered, cut off or without a name | 1 |
| VIS-05 | high | passed | Screen "Manager": nothing covered, cut off or without a name | 1 |
| VIS-06 | high | passed | Screen "world": nothing covered, cut off or without a name | 1 |
| VIS-07 | high | passed | Screen "test lab": nothing covered, cut off or without a name | 1 |
| VIS-08 | high | passed | Screen "manual": nothing covered, cut off or without a name | 1 |
| VIS-09 | high | passed | Screen "settings": nothing covered, cut off or without a name | 1 |
| VIS-10 | critical | passed | The 3D view really shows the model | 1 |
| VIS-11 | medium | passed | The start screen looks like the approved picture | 1 |
| VIS-12 | medium | passed | The settings looks like the approved picture | 1 |
| VIS-13 | medium | passed | The empty Build screen looks like the approved picture | 1 |
| VIS-14 | medium | passed | All text can be read | 1 |
| VIS-15 | high | passed | A look at all screens by eye | by hand |
| VIS-16 | low | **FAILED** | The mark around the chosen colour is complete | 1 |
| VIS-17 | low | **FAILED** | Sliders look right in the light theme | 1 |
| PRF-01 | high | passed | Physics keeps up with real time | 1 |
| PRF-02 | high | passed | Start | 1 |
| PRF-03 | high | passed | Small project (150 parts) | 1 |
| PRF-04 | high | passed | Medium project (about 1,000 parts) | 1 |
| PRF-05 | high | passed | Large project (more than 10,000 parts) | 1 |
| PRF-06 | high | blocked | Smooth pictures while building and driving | 1 |
| PRF-07 | high | passed | No memory leak | 1 |
| PRF-08 | high | passed | No errors during the measurements | 1 |
| PRF-09 | medium | blocked | Nothing got much slower than before | 1 |
| PRF-10 | high | passed | Ten thousand parts on the screen | 1 |
| PRF-11 | high | passed | World, lab and manual give their memory back | 1 |
| STB-01 | high | passed | A minute of random use of the screen Build | 1 |
| STB-02 | high | passed | A minute of random use of the screen Manual | 1 |
| STB-03 | high | passed | A minute of random use of the screen Test lab | 1 |
| SEC-01 | critical | passed | No contact with other computers | 1 |
| SEC-02 | critical | passed | Code in a project file never runs | 1 |
| SEC-03 | critical | passed | The page forbids foreign scripts | 1 |
| SEC-04 | high | passed | The browser edition stores no secret keys | 1 |
| SEC-05 | high | passed | A prepared LDraw file cannot freeze the program | 1 |
| SEC-07 | high | passed | Text from a file cannot become a formula or a tag in a table | 1 |
| SEC-08 | critical | passed | The desktop program is sealed off | 4 |
| SEC-10 | critical | passed | Settings of the desktop window | 1 |
| SEC-11 | critical | passed | Page policy | 1 |
| SEC-12 | critical | passed | No secret keys in source or build | 1 |
| SEC-13 | high | passed | No functions that run text as code | 1 |
| SEC-14 | medium | passed | Only known services are named | 1 |
| SEC-15 | high | passed | Libraries without known serious holes | 1 |
| DSK-01 | critical | passed | A change made right before closing is there next time | 1 |
| DSK-02 | high | passed | A project file opens when it is started | 1 |
| DSK-03 | high | passed | A damaged file at the start | 1 |
| DSK-04 | critical | untested | Install and start on a real Windows computer | by hand |
| WEB-01 | high | passed | The web edition builds and comes back later | 2 |
| WEB-02 | high | passed | Files in the web edition | 3 |
| WEB-03 | medium | passed | Install button, theme and world of the web edition | 3 |
| TSC-01 | critical | passed | The source has no type errors | 2 |

## Execution history

| Time (UTC) | Run | Version | Source | Suites | Passed | Failed | Blocked | Minutes | Source untouched |
|---|---|---|---|---|---|---|---|---|---|
| 2026-12-23 17:02 | cases (selected tests) | 1.0.2 | `2e3777202ee52f10` | types, core | 2 | 10 | 0 | 0.2 | yes |
| 2026-12-23 17:01 | full | 1.0.2 | `2e3777202ee52f10` | types, core, ui | 158 | 27 | 0 | 7.1 | yes |
| 2026-12-23 16:48 | full | 1.0.2 | `2e3777202ee52f10` | perf | 7 | 0 | 2 | 3.6 | yes |
| 2026-12-23 16:43 | full | 1.0.2 | `2e3777202ee52f10` | e2e | 44 | 0 | 0 | 12 | yes |
| 2026-12-23 16:39 | full | 1.0.2 | `2e3777202ee52f10` | ui | 40 | 0 | 0 | 7.2 | yes |
| 2026-12-23 16:31 | full | 1.0.2 | `2e3777202ee52f10` | desktop | 5 | 0 | 0 | 1.2 | yes |
| 2026-12-23 16:31 | full | 1.0.2 | `2e3777202ee52f10` | web | 8 | 0 | 0 | 1 | yes |
| 2026-12-23 16:30 | full | 1.0.2 | `2e3777202ee52f10` | core | 115 | 0 | 0 | 2.1 | yes |
| 2026-12-23 16:30 | full | 1.0.2 | `2e3777202ee52f10` | unit | 207 | 0 | 0 | 1.7 | yes |
| 2026-12-23 16:29 | cases (selected tests) | 1.0.2 | `2e3777202ee52f10` | ui, web | 4 | 0 | 0 | 0.8 | yes |
| 2026-12-23 16:29 | full | 1.0.2 | `2e3777202ee52f10` | types, security | 8 | 0 | 0 | 0.7 | yes |

## Progress

| Version | Source | Score | Coverage | Passed | Failed | Not tested | Open bugs | Verdict |
|---|---|---|---|---|---|---|---|---|
| 1.0.2 | `2e3777202ee52f10` | 60.6 | 97 % | 163 | 27 | 7 | 26 | NOT READY FOR USERS, READY FOR FURTHER TESTING |
