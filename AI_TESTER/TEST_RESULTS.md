# Test results

> Written by `npm run qa -- report` from executed tests only. Do not edit by hand.

Program version **1.0.2**, source `2e3777202ee52f10`, 2026-12-23 14:09 UTC, Linux 6.18.44-fc-v5705, Node v22.24.0, 4 processor cores.

## Verdict

**NOT PROVEN** - Everything critical that could be run here passes, but DSK-04 could not be run. Only then may the program be called production-ready.

**Quality score: 89 of 100.** Test coverage: 97 % (weighted).

| | Cases | Critical |
|---|---|---|
| Total | 169 | 41 |
| Passed | 162 | 40 |
| Failed | 0 | 0 |
| Blocked | 1 | 0 |
| Untested | 6 | 1 |

Behind these cases are 436 automated tests that ran with this source: 435 passed, 0 failed, 1 blocked.

### How the score is calculated

1. Every case has a weight: critical 8, high 4, medium 2, low 1. Cases that ran: 755 points passed, 0 points failed. 755 / (755 + 0) = **100.0 %**.
2. Every open bug costs extra: Critical 15, High 5, Medium 2, Low 0.5. No open bug: **-0**.
3. Limits: never more than the coverage while that is below 80 %, at most 89 while a critical case is untested or blocked, at most 59 while one fails or a critical bug is open. Here the score is limited to 89 because 1 critical case(s) are not tested: DSK-04.
4. Cases that did not run are **not** counted as passed. They lower the coverage: 755 of 778 points were tested.

**Production-ready** needs all of this: every critical case passed, no open bug of severity Critical or High, coverage and score of at least 90.

## Results by area

| Area | Passed | Failed | Blocked | Untested | Score |
|---|---|---|---|---|---|
| Main menu and start screen | 2 |  |  |  | 100 % |
| Projects: create, save, load, duplicate, delete | 13 |  |  |  | 100 % |
| Parts library, search and filters | 10 |  |  |  | 100 % |
| 3D editor: placing, turning, undo | 9 |  |  |  | 100 % |
| Connections and snapping | 6 |  |  |  | 100 % |
| AI construction | 10 |  |  | 1 | 100 % |
| AI Manager | 5 |  |  |  | 100 % |
| Physics | 10 |  |  |  | 100 % |
| Mechanical systems: gears, joints, suspension | 7 |  |  |  | 100 % |
| Vehicles and controls | 7 |  |  | 1 | 100 % |
| Virtual world | 7 |  |  | 1 | 100 % |
| Destruction laboratory | 7 |  |  |  | 100 % |
| Import and export | 8 |  |  |  | 100 % |
| Building instructions | 5 |  |  |  | 100 % |
| Parts counting and cost | 4 |  |  | 1 | 100 % |
| Settings and interface | 5 |  |  |  | 100 % |
| Visual quality | 14 |  |  | 1 | 100 % |
| Performance | 10 |  | 1 |  | 100 % |
| Stability | 3 |  |  |  | 100 % |
| Security | 13 |  |  |  | 100 % |
| Windows and Linux program | 3 |  |  | 1 | 100 % |
| Web edition | 3 |  |  |  | 100 % |
| Source code | 1 |  |  |  | 100 % |

## Open bugs

None.

Repaired and verified by running the tests again: BUG-001 (High), BUG-002 (Medium), BUG-003 (High), BUG-004 (Medium), BUG-005 (High), BUG-006 (High), BUG-007 (Medium), BUG-008 (Medium), BUG-009 (Low), BUG-010 (Low), BUG-011 (Low), BUG-012 (Low), BUG-013 (High), BUG-014 (Medium), BUG-015 (Low), BUG-016 (Low), BUG-017 (Low), BUG-018 (Low), BUG-019 (Medium).

## Failed cases

None.

## Not tested, and why

- **AIC-11** (medium, untested) Planning with Claude and a real key: Needs a real, paid API key. Never ask for one in chat: the person types it into the program.
- **VEH-08** (medium, untested) A real gamepad: Needs a real gamepad on a computer with a screen.
- **WLD-08** (low, untested) Sound can be heard: Needs loudspeakers and somebody who listens.
- **CNT-05** (medium, untested) Real shop offers: Needs real access keys, which the person types into the program.
- **VIS-15** (high, untested) A look at all screens by eye: The tester must open the pictures and look. Note what was seen as evidence.
- **PRF-06** (high, blocked) Smooth pictures while building and driving: No graphics card here (ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)). These numbers show software drawing, not what a user sees. Run again with GPU=1 on a computer with a card.
- **DSK-04** (critical, untested) Install and start on a real Windows computer: Needs a real Windows 10 or 11 computer. Emulation such as Wine does not count.

## Performance

Machine: Intel(R) Xeon(R) Processor @ 2.30GHz x4, ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver), 16 GB, Linux 6.18.44-fc-v5705. **No graphics card: frame rates show software drawing and are not what a user sees.**

| Project | Parts | Open | Save | Paint all | Undo | Memory (JS / all processes) | Draw calls | Triangles | FPS | p50 / p95 / p99 / worst ms | Spikes | CPU: page / graphics |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| small | 150 | 185 ms | 269 ms | 11 ms | 11 ms | 24.4 / 647 MB | 79 | 149798 | 10.6 | 83.3 / 200 / 216.7 / 216.7 | 0 of 47 | 5 % / 105 % |
| medium | 982 | 326 ms | 339 ms | 45 ms | 45 ms | 28.5 / 639 MB | 165 | 552084 | 4.5 | 200.1 / 316.7 / 333.4 / 333.4 | 0 of 47 | 6 % / 102 % |
| large | 10802 | 742 ms | 2476 ms | 405 ms | 380 ms | 77 / 823 MB | 88 | 4108484 | 2.1 | 483.3 / 583.4 / 600.1 / 600.1 | 0 of 27 | 3 % / 101 % |
| world, driving | - | 4869 ms | - | - | - | - / 992 MB | 170 | 714445 | 4.8 | 200 / 266.6 / 266.7 / 266.7 | 0 of 37 | 35 % / 81 % |

| Physics alone | Parts | Moving bodies | Speed against real time | Mean step | 99th percentile | Worst step |
|---|---|---|---|---|---|---|
| red_supercar | 1563 | 9 | 7.1x | 0.58 ms | 1.1 ms | 4 ms | 0 per second, 0 ms |
| tank | 1238 | 8 | 3.4x | 1.22 ms | 2.1 ms | 2 ms | 0 per second, 0 ms |
| excavator | 913 | 10 | 3.6x | 1.16 ms | 1.7 ms | 3 ms | 0 per second, 0 ms |
| crane | 901 | 11 | 2.9x | 1.45 ms | 2.2 ms | 4 ms | 0 per second, 0 ms |
| robot | 1625 | 8 | 4.5x | 0.93 ms | 1.3 ms | 2 ms | 0 per second, 0 ms |
| house | 982 | 15 | 13.6x | 0.31 ms | 2.1 ms | 3 ms | 0 per second, 0 ms |

Memory over six rounds through all screens: 39.7, 40.7, 40.5, 41.2, 41.8, 42.3 MB; shapes 210, 210, 210, 210, 210, 210.

What would help:

- large: 4.1 million triangles per frame. Use the simpler shapes earlier for far bricks (budget in src/render/engine.ts).
- Physics: the heaviest example is crane with 2.9x real time and 11 moving bodies (1.45 ms per step at 240 steps a second).
- Frame rates were measured without a graphics card and say nothing about a normal computer.

## Visual and security results

- Visual quality: VIS-01 passed, VIS-02 passed, VIS-03 passed, VIS-04 passed, VIS-05 passed, VIS-06 passed, VIS-07 passed, VIS-08 passed, VIS-09 passed, VIS-10 passed, VIS-11 passed, VIS-12 passed, VIS-13 passed, VIS-14 passed, VIS-15 untested
- Security: SEC-01 passed, SEC-02 passed, SEC-03 passed, SEC-04 passed, SEC-05 passed, SEC-07 passed, SEC-08 passed, SEC-10 passed, SEC-11 passed, SEC-12 passed, SEC-13 passed, SEC-14 passed, SEC-15 passed
- Pictures of every screen in both themes and three sizes: `AI_TESTER/results/screens/` (made anew by every run of the suite `ui`).

## Recommended next

1. Run DSK-04 (critical): Install and start on a real Windows computer
2. Run VIS-15: A look at all screens by eye
3. Run PRF-06: Smooth pictures while building and driving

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
| EDT-01 | critical | passed | Undo and redo after 500 random changes | 1 |
| EDT-02 | high | passed | Keyboard: move, turn, lift, delete | 1 |
| EDT-03 | high | passed | A hundred fast key presses | 1 |
| EDT-04 | critical | passed | Take a part, place it and stack another on its studs | 1 |
| EDT-05 | critical | passed | Undo and redo step through every change | 6 |
| EDT-06 | high | passed | Colour, copy, paste, duplicate, group, mirror, hide | 1 |
| EDT-07 | medium | passed | Building symmetrically | 1 |
| EDT-08 | high | passed | All tools, views and panels | 1 |
| EDT-09 | medium | passed | Exact position and turning of a selected part | 1 |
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
| MAN-01 | high | passed | The same order in English and Polish | 1 |
| MAN-02 | high | passed | Strange messages never start something destructive | 1 |
| MAN-03 | high | passed | Tags in a message stay text | 1 |
| MAN-04 | high | passed | Answers come from the real model and orders change it | 53 |
| MAN-05 | medium | passed | Calculated speed, pull and gear ratios | 2 |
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
| VIS-15 | high | untested | A look at all screens by eye | by hand |
| PRF-01 | high | passed | Physics keeps up with real time | 1 |
| PRF-02 | high | passed | Start | 1 |
| PRF-03 | high | passed | Small project (150 parts) | 1 |
| PRF-04 | high | passed | Medium project (about 1,000 parts) | 1 |
| PRF-05 | high | passed | Large project (more than 10,000 parts) | 1 |
| PRF-06 | high | blocked | Smooth pictures while building and driving | 1 |
| PRF-07 | high | passed | No memory leak | 1 |
| PRF-08 | high | passed | No errors during the measurements | 1 |
| PRF-09 | medium | passed | Nothing got much slower than before | 1 |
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
| 2026-12-23 14:09 | cases (selected tests) | 1.0.2 | `2e3777202ee52f10` | ui | 1 | 0 | 0 | 1.2 | yes |
| 2026-12-23 14:08 | cases (selected tests) | 1.0.2 | `2e3777202ee52f10` | ui | 1 | 0 | 0 | 1.2 | yes |
| 2026-12-23 14:07 | cases (selected tests) | 1.0.2 | `2e3777202ee52f10` | ui | 1 | 0 | 0 | 1.2 | yes |
| 2026-12-23 14:04 | cases (selected tests) | 1.0.2 | `2e3777202ee52f10` | desktop | 1 | 0 | 0 | 0.4 | yes |
| 2026-12-23 13:53 | full | 1.0.2 | `2e3777202ee52f10` | perf | 8 | 0 | 1 | 5.9 | yes |
| 2026-12-23 13:40 | full | 1.0.2 | `2e3777202ee52f10` | types, security, unit, core, ui, e2e, web, desktop, perf | 434 | 1 | 1 | 20.1 | yes |
| 2026-12-23 13:20 | retest (selected tests) | 1.0.2 | `2e3777202ee52f10` | ui, e2e | 5 | 0 | 0 | 1.9 | yes |
| 2026-12-23 13:16 | full | 1.0.2 | `95dffecede72105d` | types, security, unit, core, ui, e2e, web, desktop, perf | 433 | 2 | 1 | 20.2 | yes |
| 2026-12-23 12:56 | retest (selected tests) | 1.0.2 | `95dffecede72105d` | ui | 5 | 0 | 0 | 0.5 | yes |
| 2026-12-23 12:41 | retest (selected tests) | 1.0.2 | `9bfe8f7f4d01ecc8` | unit, e2e, perf | 10 | 1 | 1 | 4.2 | yes |
| 2026-12-23 12:31 | retest (selected tests) | 1.0.2 | `0f4250fc31b61ffc` | core, ui, perf | 43 | 1 | 1 | 3.9 | yes |
| 2026-12-23 12:24 | cases (selected tests) | 1.0.1 | `0ea9e999776acfe4` | ui, desktop, perf | 8 | 3 | 1 | 5.1 | yes |
| 2026-12-23 12:15 | full | 1.0.1 | `0ea9e999776acfe4` | types, security, unit, core, ui, e2e, web, desktop, perf | 411 | 24 | 1 | 22.3 | yes |
| 2026-12-23 11:52 | cases (selected tests) | 1.0.1 | `0ea9e999776acfe4` | security, unit, core, e2e | 22 | 0 | 0 | 0.3 | yes |

## Progress

| Version | Source | Score | Coverage | Passed | Failed | Not tested | Open bugs | Verdict |
|---|---|---|---|---|---|---|---|---|
| 1.0.2 | `2e3777202ee52f10` | 89 | 97 % | 162 | 0 | 7 | 0 | NOT PROVEN |
| 1.0.2 | `95dffecede72105d` | 89 | 97 % | 160 | 2 | 7 | 2 | NOT PROVEN |
| 1.0.2 | `9bfe8f7f4d01ecc8` | 72 | 72 % | 118 | 1 | 50 | 3 | NOT PROVEN |
| 1.0.2 | `0f4250fc31b61ffc` | 51 | 51 % | 81 | 2 | 86 | 2 | NOT READY |
| 1.0.1 | `0ea9e999776acfe4` | 56.1 | 97 % | 145 | 17 | 7 | 13 | NOT READY FOR USERS, READY FOR FURTHER TESTING |
