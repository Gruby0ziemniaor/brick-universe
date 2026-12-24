# Test results

> Written by `npm run qa -- report` from executed tests only. Do not edit by hand.

Program version **1.1.1**, source `cddb69b0cdcaa946`, 2026-12-24 13:59 UTC, Linux 6.18.44-fc-v5705, Node v22.24.0, 4 processor cores.

## Verdict

**NOT READY FOR USERS, READY FOR FURTHER TESTING** - No critical test fails, but 1 bug(s) or unexplained failures of severity High are open.

**Quality score: 0 of 100.** Test coverage: NaN % (weighted).

| | Cases | Critical |
|---|---|---|
| Total | 232 | 58 |
| Passed | 0 | 0 |
| Failed | 0 | 0 |
| Blocked | 0 | 0 |
| Untested | 232 | 58 |

Behind these cases are 0 automated tests that ran with this source: 0 passed, 0 failed, 0 blocked.

### How the score is calculated

1. Every case has a weight: critical 8, high 4, medium 2, low 1. Cases that ran: 0 points passed, 0 points failed. 0 / (0 + 0) = **0.0 %**.
2. Every open bug costs extra: Critical 15, High 5, Medium 2, Low 0.5. 1 × High, 2 × Medium = **-9**.
3. Limits: never more than the coverage while that is below 80 %, at most 89 while a critical case is untested or blocked, at most 59 while one fails or a critical bug is open. No limit applies here.
4. Cases that did not run are **not** counted as passed. They lower the coverage: 0 of NaN points were tested.

**Production-ready** needs all of this: every critical case passed, no open bug of severity Critical or High, coverage and score of at least 90.

## Results by area

| Area | Passed | Failed | Blocked | Untested | Score |
|---|---|---|---|---|---|
| Main menu and start screen | 0 |  |  | 2 | - |
| Projects: create, save, load, duplicate, delete | 0 |  |  | 14 | - |
| Parts library, search and filters | 0 |  |  | 12 | - |
| 3D editor: placing, turning, undo | 0 |  |  | 14 | - |
| Connections and snapping | 0 |  |  | 8 | - |
| AI construction | 0 |  |  | 18 | - |
| AI Manager | 0 |  |  | 7 | - |
| Physics | 0 |  |  | 11 | - |
| Mechanical systems: gears, joints, suspension | 0 |  |  | 20 | - |
| Vehicles and controls | 0 |  |  | 8 | - |
| Virtual world | 0 |  |  | 8 | - |
| Destruction laboratory | 0 |  |  | 21 | - |
| Import and export | 0 |  |  | 8 | - |
| Building instructions | 0 |  |  | 5 | - |
| Parts counting and cost | 0 |  |  | 5 | - |
| Settings and interface | 0 |  |  | 5 | - |
| Visual quality | 0 |  |  | 18 | - |
| Performance | 0 |  |  | 11 | - |
| Stability | 0 |  |  | 3 | - |
| Security | 0 |  |  | 13 | - |
| Windows and Linux program | 0 |  |  | 4 | - |
| Web edition | 0 |  |  | 3 | - |
| Source code | 0 |  |  | 1 | - |
| Official sets, real vehicles and ready constructions | 0 |  |  | 7 | - |
| Polish and English | 0 |  |  | 6 | - |

## Open bugs

| Bug | Severity | Status | Title | Cases |
|---|---|---|---|---|
| [BUG-040](bugs/BUGS.md#bug-040) | High | fixed | LEGO Technic machines on tracks turn left when right is pressed | MEC-11 |
| [BUG-038](bugs/BUGS.md#bug-038) | Medium | fixed | The grey shock absorber is twice as strong as the real one | SUS-08 |
| [BUG-039](bugs/BUGS.md#bug-039) | Medium | fixed | The check says a standing car falls over when its front wheels are smaller | SUS-09 |

Repaired and verified by running the tests again: BUG-001 (High), BUG-002 (Medium), BUG-003 (High), BUG-004 (Medium), BUG-005 (High), BUG-006 (High), BUG-007 (Medium), BUG-008 (Medium), BUG-009 (Low), BUG-010 (Low), BUG-011 (Low), BUG-012 (Low), BUG-013 (High), BUG-014 (Medium), BUG-015 (Low), BUG-016 (Low), BUG-017 (Low), BUG-018 (Low), BUG-019 (Medium), BUG-020 (High), BUG-021 (Medium), BUG-022 (High), BUG-023 (High), BUG-024 (Medium), BUG-025 (Medium), BUG-026 (Critical), BUG-027 (High), BUG-028 (High), BUG-029 (High), BUG-030 (Medium), BUG-031 (Medium), BUG-032 (Medium), BUG-033 (Low), BUG-034 (Low), BUG-035 (Low), BUG-036 (Low), BUG-037 (Medium).

## Failed cases

None.

## Not tested, and why

- **MNU-01** (critical, untested) Every button of the start screen answers: only run with an older source
- **MNU-02** (medium, untested) Menus open under their button and do not cover each other: only run with an older source
- **PRJ-01** (critical, untested) Saving and loading returns exactly the same model: only run with an older source
- **PRJ-02** (critical, untested) Damaged project files are refused or repaired: only run with an older source
- **PRJ-03** (high, untested) New bricks never replace loaded ones: only run with an older source
- **PRJ-04** (high, untested) A hostile file cannot change the program itself: only run with an older source
- **PRJ-05** (high, untested) Unusual project names: only run with an older source
- **PRJ-06** (high, untested) A duplicate is independent of its original: only run with an older source
- **PRJ-07** (critical, untested) Nothing is lost when the program is closed right after a change: only run with an older source
- **PRJ-08** (critical, untested) Create, save, close and open a project: only run with an older source
- **PRJ-09** (high, untested) A new name typed while the program is saving is kept: only run with an older source
- **PRJ-10** (critical, untested) Rename, duplicate, sort into folders, search and delete: only run with an older source
- **PRJ-11** (critical, untested) A damaged project falls back to the last good version: only run with an older source
- **PRJ-12** (high, untested) Earlier versions can be restored: only run with an older source
- **PRJ-13** (high, untested) Many saves at the same time do not mix: only run with an older source
- **PRJ-14** (high, untested) Requirements stay with the project and are measured: only run with an older source
- **LIB-01** (high, untested) Every row of the parts database is complete: only run with an older source
- **LIB-02** (critical, untested) A part that is not in the database is never made up: only run with an older source
- **LIB-03** (medium, untested) Search finds the right part first: only run with an older source
- **LIB-04** (high, untested) Known bricks have their real size: only run with an older source
- **LIB-05** (high, untested) Parts from the whole database can be opened: only run with an older source
- **LIB-06** (low, untested) Known bricks weigh what they weigh on a scale: only run with an older source
- **LIB-07** (high, untested) Search field, categories, favourites and "nothing found": only run with an older source
- **LIB-08** (medium, untested) The part you type is the first one on the screen: only run with an older source
- **LIB-09** (medium, untested) Own part files: only run with an older source
- **LIB-10** (critical, untested) The database holds the full official library: only run with an older source
- **LIB-11** (medium, untested) An element number picks the part in its colour: only run with an older source
- **LIB-12** (medium, untested) Parts are found with Polish words: only run with an older source
- **EDT-01** (critical, untested) Undo and redo after 500 random changes: only run with an older source
- **EDT-02** (high, untested) Keyboard: move, turn, lift, delete: only run with an older source
- **EDT-03** (high, untested) A hundred fast key presses: only run with an older source
- **EDT-04** (critical, untested) Take a part, place it and stack another on its studs: only run with an older source
- **EDT-05** (critical, untested) Undo and redo step through every change: only run with an older source
- **EDT-06** (high, untested) Colour, copy, paste, duplicate, group, mirror, hide: only run with an older source
- **EDT-07** (medium, untested) Building symmetrically: only run with an older source
- **EDT-08** (high, untested) All tools, views and panels: only run with an older source
- **EDT-09** (medium, untested) Exact position and turning of a selected part: only run with an older source
- **EDT-10** (critical, untested) ROZŁÓŻ KONSTRUKCJĘ takes a model apart and puts it back unchanged: only run with an older source
- **EDT-11** (high, untested) Assemblies can be chosen, hidden and left in place; nothing can be edited by mistake: only run with an older source
- **EDT-12** (medium, untested) Groups work as layers and can be renamed: only run with an older source
- **EDT-13** (high, untested) A part inside a finished model can be replaced by a similar one: only run with an older source
- **EDT-14** (medium, untested) Selected parts are lined up in one step: only run with an older source
- **SNP-01** (critical, untested) Every promised connection is real: only run with an older source
- **SNP-02** (critical, untested) A placement shown as free never overlaps another brick: only run with an older source
- **SNP-03** (high, untested) Wrong neighbours are not joined: only run with an older source
- **SNP-04** (high, untested) Overlapping bricks are always noticed: only run with an older source
- **SNP-05** (critical, untested) All kinds of connections: studs, pins, axles, tyres: only run with an older source
- **SNP-06** (high, untested) Snapping follows the pointer: only run with an older source
- **SNP-07** (critical, untested) Whatever is offered as fitting or as a replacement really fits: only run with an older source
- **SNP-08** (medium, untested) Fitting parts and free places are shown while building: only run with an older source
- **AIC-01** (critical, untested) Fifteen wishes in English and Polish give sound models: only run with an older source
- **AIC-02** (high, untested) Strange wishes: only run with an older source
- **AIC-03** (high, untested) Building can be stopped at once: only run with an older source
- **AIC-04** (medium, untested) The same wish and number give the same model: only run with an older source
- **AIC-05** (high, untested) Stopping a build leaves an existing model alone: only run with an older source
- **AIC-06** (critical, untested) Describe a model on the first page and get it built: only run with an older source
- **AIC-07** (high, untested) Change a finished model, make another version, undo: only run with an older source
- **AIC-08** (medium, untested) Stop, reload and continue a build: only run with an older source
- **AIC-09** (high, untested) A wish that cannot be fulfilled is answered honestly: only run with an older source
- **AIC-10** (high, untested) All kinds of buildings and machines are one sound piece: only run with an older source
- **AIC-11** (medium, untested) Planning with Claude and a real key: Needs a real, paid API key. Never ask for one in chat: the person types it into the program.
- **AIC-12** (high, untested) Turning upper parts of new models are free: only run with an older source
- **AIC-13** (critical, untested) Mechanical wishes in Polish and English are understood: only run with an older source
- **AIC-14** (high, untested) Wishes that cannot be fulfilled are named: only run with an older source
- **AIC-15** (high, untested) A vague wish is answered with questions, a clear one is built at once: only run with an older source
- **AIC-16** (critical, untested) Improvements are shown beside the original and change it only when told to: only run with an older source
- **AIC-17** (high, untested) What is known about a model is measured, not guessed: only run with an older source
- **AIC-18** (critical, untested) Real vehicles: dimensions with a source, and none is made up: only run with an older source
- **MAN-01** (high, untested) The same order in English and Polish: only run with an older source
- **MAN-02** (high, untested) Strange messages never start something destructive: only run with an older source
- **MAN-03** (high, untested) Tags in a message stay text: only run with an older source
- **MAN-04** (high, untested) Answers come from the real model and orders change it: only run with an older source
- **MAN-05** (medium, untested) Calculated speed, pull and gear ratios: only run with an older source
- **MAN-06** (high, untested) The manager understands Polish: only run with an older source
- **MAN-07** (medium, untested) The manager finds sets and constructions and tells what fits: only run with an older source
- **PHY-01** (critical, untested) Falling follows real gravity: only run with an older source
- **PHY-02** (critical, untested) A brick comes to rest on the floor: only run with an older source
- **PHY-03** (high, untested) Bricks piled on each other do not sink into each other: only run with an older source
- **PHY-04** (high, untested) A fast brick does not pass through a wall: only run with an older source
- **PHY-05** (high, untested) A collision keeps the momentum and creates no energy: only run with an older source
- **PHY-06** (critical, untested) Nothing floats without a connection: only run with an older source
- **PHY-07** (medium, untested) The same start gives the same result: only run with an older source
- **PHY-08** (high, untested) Standing models stand still: only run with an older source
- **PHY-09** (high, untested) Weight, friction, floating, motors and power: only run with an older source
- **PHY-10** (high, untested) Strength of structures: only run with an older source
- **PHY-12** (critical, untested) Every ready construction and example model falls when it is let go: only run with an older source
- **MEC-01** (critical, untested) Gears turn the right way at the right speed: only run with an older source
- **MEC-02** (high, untested) Locked gears are reported: only run with an older source
- **MEC-03** (high, untested) Machines made by the builder are free of jammed gears: only run with an older source
- **MEC-04** (high, untested) Rigid and moving joints: only run with an older source
- **MEC-05** (low, untested) An arm on a free pin falls and hangs down: only run with an older source
- **MEC-06** (high, untested) Arms stop before they hit their own machine: only run with an older source
- **MEC-07** (high, untested) Upper parts turn all the way round: only run with an older source
- **MEC-08** (high, untested) Changing orders to all arms at once: only run with an older source
- **MEC-09** (high, untested) Every chassis drives forwards and backwards at the speed its gears give: only run with an older source
- **MEC-10** (critical, untested) Ready constructions are real: one piece, moving, nothing inside anything else: only run with an older source
- **MEC-11** (critical, untested) Every machine turns to the side that was pressed: not run yet: [MEC-11]
- **SUS-01** (high, untested) A shock absorber without load is calm: only run with an older source
- **SUS-02** (high, untested) A shock absorber gives way by its spring rate: only run with an older source
- **SUS-03** (high, untested) A car from a Polish sentence has the running gear that was asked for: only run with an older source
- **SUS-04** (medium, untested) The suspension follows the kind of vehicle, and limits are said openly: only run with an older source
- **SUS-05** (medium, untested) The load on the springs can be watched, on the correct side: only run with an older source
- **SUS-06** (high, untested) A truck stands on all four tyres when one of them is in a hole: only run with an older source
- **SUS-07** (high, untested) Shock absorbers and drive shafts are drawn where their ends are: only run with an older source
- **SUS-08** (high, untested) The common shock absorbers have the strength builders measured: not run yet: [SUS-08]
- **SUS-09** (normal, untested) A model whose wheels are not all at the same height leans onto them: not run yet: [SUS-09]
- **VEH-01** (critical, untested) Vehicles drive forward, backward and stop: only run with an older source
- **VEH-02** (high, untested) Vehicles turn the way they are steered: only run with an older source
- **VEH-03** (high, untested) Thirty seconds of changing orders at full power: only run with an older source
- **VEH-04** (high, untested) Vehicles keep their direction when nobody steers: only run with an older source
- **VEH-05** (critical, untested) Driving on the screen: only run with an older source
- **VEH-06** (high, untested) Special machines: crane, excavator, tank, robot: only run with an older source
- **VEH-07** (high, untested) Keys, gamepad mapping and channels: only run with an older source
- **VEH-08** (medium, untested) A real gamepad: Needs a real gamepad on a computer with a screen.
- **WLD-01** (critical, untested) Keys drive the car on the screen: only run with an older source
- **WLD-02** (high, untested) Going from screen to screen while driving: only run with an older source
- **WLD-03** (high, untested) Every place can be visited: only run with an older source
- **WLD-04** (high, untested) Cameras, pause, slow motion, map, repair, sound switch: only run with an older source
- **WLD-05** (medium, untested) The on-screen stick and the mouse: only run with an older source
- **WLD-06** (medium, untested) Water and gravel: only run with an older source
- **WLD-07** (medium, untested) An empty project in the world: only run with an older source
- **WLD-08** (low, untested) Sound can be heard: Needs loudspeakers and somebody who listens.
- **LAB-01** (high, untested) All tests end with sound numbers: only run with an older source
- **LAB-02** (high, untested) A harder test never does less damage: only run with an older source
- **LAB-03** (medium, untested) The same test twice gives the same result: only run with an older source
- **LAB-04** (high, untested) A test on the screen does not change the model: only run with an older source
- **LAB-05** (critical, untested) Drop test with report, file and weak points: only run with an older source
- **LAB-06** (high, untested) Stop a test and start another one: only run with an older source
- **LAB-07** (high, untested) Laboratory physics: only run with an older source
- **LAB-08** (critical, untested) Crash test: the whole track is driven: only run with an older source
- **LAB-09** (high, untested) Energy and damage fit the speed: only run with an older source
- **LAB-10** (high, untested) Collision of two models: only run with an older source
- **LAB-11** (critical, untested) The flood covers the whole hall: only run with an older source
- **LAB-12** (high, untested) Water and obstacles: only run with an older source
- **LAB-13** (high, untested) Models float and sink: only run with an older source
- **LAB-14** (critical, untested) Nothing falls out of the world: only run with an older source
- **LAB-15** (medium, untested) Suspension test of a stiff model: only run with an older source
- **LAB-16** (high, untested) Durability: only run with an older source
- **LAB-17** (critical, untested) The report shows what the simulation computed: only run with an older source
- **LAB-18** (high, untested) Water against the exact solution: only run with an older source
- **LAB-19** (critical, untested) Crash test on the screen: preview, replay, cameras, comparison: only run with an older source
- **LAB-20** (high, untested) Load on a pitched roof: only run with an older source
- **LAB-21** (high, untested) No reported force is higher than physics allows: only run with an older source
- **IOX-01** (critical, untested) Every example model survives LDraw export and import: only run with an older source
- **IOX-02** (medium, untested) Parts with a wrong colour in a file are not lost: only run with an older source
- **IOX-03** (high, untested) Unknown parts are counted and named: only run with an older source
- **IOX-04** (high, untested) Files inside files inside files cannot freeze the program: only run with an older source
- **IOX-05** (high, untested) A file that contains itself: only run with an older source
- **IOX-06** (high, untested) A whole model out as .ldr and back on the screen: only run with an older source
- **IOX-07** (high, untested) Strange files: only run with an older source
- **IOX-08** (critical, untested) Own format and LDraw through the menus: only run with an older source
- **INS-01** (critical, untested) Every part appears in exactly one step: only run with an older source
- **INS-02** (high, untested) Nothing, one part, two separate piles: only run with an older source
- **INS-03** (high, untested) The manual counts the same parts as the model: only run with an older source
- **INS-04** (critical, untested) Steps, parts, cost and every export on the screen: only run with an older source
- **INS-05** (high, untested) Buildable order: only run with an older source
- **CNT-01** (critical, untested) The parts list holds exactly the parts of the model: only run with an older source
- **CNT-02** (high, untested) Costs add up in every currency: only run with an older source
- **CNT-03** (high, untested) CSV, Excel and wanted list agree with the model: only run with an older source
- **CNT-04** (high, untested) Prices, currencies and savings: only run with an older source
- **CNT-05** (medium, untested) Real shop offers: Needs real access keys, which the person types into the program.
- **SET-01** (high, untested) Every tab and switch of the settings: only run with an older source
- **SET-02** (high, untested) Theme, quality, keys and layout are kept: only run with an older source
- **SET-03** (high, untested) Window sizes from small to large: only run with an older source
- **SET-04** (low, untested) Keyboard help: only run with an older source
- **SET-05** (high, untested) A computer without 3D graphics: only run with an older source
- **SFC-01** (critical, untested) Official sets are found by number, name, subject and year: only run with an older source
- **SFC-02** (critical, untested) Parts lists agree with the stated number of pieces: only run with an older source
- **SFC-03** (critical, untested) A set that is not in the list is not made up: only run with an older source
- **SFC-04** (high, untested) All parts of a set can be laid out and compared with a model: only run with an older source
- **SFC-05** (medium, untested) Newer sets come from Rebrickable only with the person's own key: only run with an older source
- **SFC-06** (high, untested) Constructions can be kept, used in another project and exchanged as a file: only run with an older source
- **SFC-07** (medium, untested) A search on the wrong tab leads to the right one: only run with an older source
- **LNG-01** (critical, untested) Every text of the program has a Polish one: only run with an older source
- **LNG-02** (medium, untested) Numbers, plurals, parts and colours are written the Polish way: only run with an older source
- **LNG-03** (high, untested) The language follows the computer and can be changed at any time: only run with an older source
- **LNG-04** (high, untested) Every screen in Polish fits a small window: only run with an older source
- **LNG-05** (medium, untested) Every laboratory test speaks Polish from start to finish: only run with an older source
- **LNG-06** (medium, untested) The manager understands and answers every kind of question in Polish: only run with an older source
- **VIS-01** (high, untested) Screen "start": nothing covered, cut off or without a name: only run with an older source
- **VIS-02** (high, untested) Screen "projects": nothing covered, cut off or without a name: only run with an older source
- **VIS-03** (high, untested) Screen "build": nothing covered, cut off or without a name: only run with an older source
- **VIS-04** (high, untested) Screen "AI build": nothing covered, cut off or without a name: only run with an older source
- **VIS-05** (high, untested) Screen "Manager": nothing covered, cut off or without a name: only run with an older source
- **VIS-06** (high, untested) Screen "world": nothing covered, cut off or without a name: only run with an older source
- **VIS-07** (high, untested) Screen "test lab": nothing covered, cut off or without a name: only run with an older source
- **VIS-08** (high, untested) Screen "manual": nothing covered, cut off or without a name: only run with an older source
- **VIS-09** (high, untested) Screen "settings": nothing covered, cut off or without a name: only run with an older source
- **VIS-10** (critical, untested) The 3D view really shows the model: only run with an older source
- **VIS-11** (medium, untested) The start screen looks like the approved picture: only run with an older source
- **VIS-12** (medium, untested) The settings looks like the approved picture: only run with an older source
- **VIS-13** (medium, untested) The empty Build screen looks like the approved picture: only run with an older source
- **VIS-14** (medium, untested) All text can be read: only run with an older source
- **VIS-15** (high, untested) A look at all screens by eye: The tester must open the pictures and look. Note what was seen as evidence.
- **VIS-16** (medium, untested) Screen "Find" is laid out properly: only run with an older source
- **VIS-17** (medium, untested) The model taken apart is laid out properly: only run with an older source
- **VIS-18** (medium, untested) Fitting parts and replacements are laid out properly: only run with an older source
- **PRF-01** (high, untested) Physics keeps up with real time: only run with an older source
- **PRF-02** (high, untested) Start: only run with an older source
- **PRF-03** (high, untested) Small project (150 parts): only run with an older source
- **PRF-04** (high, untested) Medium project (about 1,000 parts): only run with an older source
- **PRF-05** (high, untested) Large project (more than 10,000 parts): only run with an older source
- **PRF-06** (high, untested) Smooth pictures while building and driving: only run with an older source
- **PRF-07** (high, untested) No memory leak: only run with an older source
- **PRF-08** (high, untested) No errors during the measurements: only run with an older source
- **PRF-09** (medium, untested) Nothing got much slower than before: only run with an older source
- **PRF-10** (high, untested) Ten thousand parts on the screen: only run with an older source
- **PRF-11** (high, untested) World, lab and manual give their memory back: only run with an older source
- **STB-01** (high, untested) A minute of random use of the screen Build: only run with an older source
- **STB-02** (high, untested) A minute of random use of the screen Manual: only run with an older source
- **STB-03** (high, untested) A minute of random use of the screen Test lab: only run with an older source
- **SEC-01** (critical, untested) No contact with other computers: only run with an older source
- **SEC-02** (critical, untested) Code in a project file never runs: only run with an older source
- **SEC-03** (critical, untested) The page forbids foreign scripts: only run with an older source
- **SEC-04** (high, untested) The browser edition stores no secret keys: only run with an older source
- **SEC-05** (high, untested) A prepared LDraw file cannot freeze the program: only run with an older source
- **SEC-07** (high, untested) Text from a file cannot become a formula or a tag in a table: only run with an older source
- **SEC-08** (critical, untested) The desktop program is sealed off: only run with an older source
- **SEC-10** (critical, untested) Settings of the desktop window: only run with an older source
- **SEC-11** (critical, untested) Page policy: only run with an older source
- **SEC-12** (critical, untested) No secret keys in source or build: only run with an older source
- **SEC-13** (high, untested) No functions that run text as code: only run with an older source
- **SEC-14** (medium, untested) Only known services are named: only run with an older source
- **SEC-15** (high, untested) Libraries without known serious holes: only run with an older source
- **DSK-01** (critical, untested) A change made right before closing is there next time: only run with an older source
- **DSK-02** (high, untested) A project file opens when it is started: only run with an older source
- **DSK-03** (high, untested) A damaged file at the start: only run with an older source
- **DSK-04** (critical, untested) Install and start on a real Windows computer: Needs a real Windows 10 or 11 computer. Emulation such as Wine does not count.
- **WEB-01** (high, untested) The web edition builds and comes back later: only run with an older source
- **WEB-02** (high, untested) Files in the web edition: only run with an older source
- **WEB-03** (medium, untested) Install button, theme and world of the web edition: only run with an older source
- **TSC-01** (critical, untested) The source has no type errors: only run with an older source

## Performance

Not measured with this source.

## Visual and security results

- Visual quality: VIS-01 untested, VIS-02 untested, VIS-03 untested, VIS-04 untested, VIS-05 untested, VIS-06 untested, VIS-07 untested, VIS-08 untested, VIS-09 untested, VIS-10 untested, VIS-11 untested, VIS-12 untested, VIS-13 untested, VIS-14 untested, VIS-15 untested, VIS-16 untested, VIS-17 untested, VIS-18 untested
- Security: SEC-01 untested, SEC-02 untested, SEC-03 untested, SEC-04 untested, SEC-05 untested, SEC-07 untested, SEC-08 untested, SEC-10 untested, SEC-11 untested, SEC-12 untested, SEC-13 untested, SEC-14 untested, SEC-15 untested
- Pictures of every screen in both themes and three sizes: `AI_TESTER/results/screens/` (made anew by every run of the suite `ui`).

## Recommended next

1. Repair BUG-040 (High): LEGO Technic machines on tracks turn left when right is pressed
2. Repair BUG-038 (Medium): The grey shock absorber is twice as strong as the real one
3. Repair BUG-039 (Medium): The check says a standing car falls over when its front wheels are smaller
4. Run MNU-01 (critical): Every button of the start screen answers
5. Run PRJ-01 (critical): Saving and loading returns exactly the same model
6. Run PRJ-02 (critical): Damaged project files are refused or repaired
7. Run PRJ-07 (critical): Nothing is lost when the program is closed right after a change
8. Run PRJ-08 (critical): Create, save, close and open a project
9. Run PRJ-10 (critical): Rename, duplicate, sort into folders, search and delete
10. Run PRJ-11 (critical): A damaged project falls back to the last good version
11. Run LIB-02 (critical): A part that is not in the database is never made up
12. Run LIB-10 (critical): The database holds the full official library
13. Run EDT-01 (critical): Undo and redo after 500 random changes
14. Run EDT-04 (critical): Take a part, place it and stack another on its studs
15. Run EDT-05 (critical): Undo and redo step through every change
16. Run EDT-10 (critical): ROZŁÓŻ KONSTRUKCJĘ takes a model apart and puts it back unchanged
17. Run SNP-01 (critical): Every promised connection is real
18. Run SNP-02 (critical): A placement shown as free never overlaps another brick
19. Run SNP-05 (critical): All kinds of connections: studs, pins, axles, tyres
20. Run SNP-07 (critical): Whatever is offered as fitting or as a replacement really fits
21. Run AIC-01 (critical): Fifteen wishes in English and Polish give sound models
22. Run AIC-06 (critical): Describe a model on the first page and get it built
23. Run AIC-13 (critical): Mechanical wishes in Polish and English are understood
24. Run AIC-16 (critical): Improvements are shown beside the original and change it only when told to
25. Run AIC-18 (critical): Real vehicles: dimensions with a source, and none is made up
26. Run PHY-01 (critical): Falling follows real gravity
27. Run PHY-02 (critical): A brick comes to rest on the floor
28. Run PHY-06 (critical): Nothing floats without a connection
29. Run PHY-12 (critical): Every ready construction and example model falls when it is let go
30. Run MEC-01 (critical): Gears turn the right way at the right speed
31. Run MEC-10 (critical): Ready constructions are real: one piece, moving, nothing inside anything else
32. Run MEC-11 (critical): Every machine turns to the side that was pressed
33. Run VEH-01 (critical): Vehicles drive forward, backward and stop
34. Run VEH-05 (critical): Driving on the screen
35. Run WLD-01 (critical): Keys drive the car on the screen
36. Run LAB-05 (critical): Drop test with report, file and weak points
37. Run LAB-08 (critical): Crash test: the whole track is driven
38. Run LAB-11 (critical): The flood covers the whole hall
39. Run LAB-14 (critical): Nothing falls out of the world
40. Run LAB-17 (critical): The report shows what the simulation computed
41. Run LAB-19 (critical): Crash test on the screen: preview, replay, cameras, comparison
42. Run IOX-01 (critical): Every example model survives LDraw export and import
43. Run IOX-08 (critical): Own format and LDraw through the menus
44. Run INS-01 (critical): Every part appears in exactly one step
45. Run INS-04 (critical): Steps, parts, cost and every export on the screen
46. Run CNT-01 (critical): The parts list holds exactly the parts of the model
47. Run SFC-01 (critical): Official sets are found by number, name, subject and year
48. Run SFC-02 (critical): Parts lists agree with the stated number of pieces
49. Run SFC-03 (critical): A set that is not in the list is not made up
50. Run LNG-01 (critical): Every text of the program has a Polish one
51. Run VIS-10 (critical): The 3D view really shows the model
52. Run SEC-01 (critical): No contact with other computers
53. Run SEC-02 (critical): Code in a project file never runs
54. Run SEC-03 (critical): The page forbids foreign scripts
55. Run SEC-08 (critical): The desktop program is sealed off
56. Run SEC-10 (critical): Settings of the desktop window
57. Run SEC-11 (critical): Page policy
58. Run SEC-12 (critical): No secret keys in source or build
59. Run DSK-01 (critical): A change made right before closing is there next time
60. Run DSK-04 (critical): Install and start on a real Windows computer
61. Run TSC-01 (critical): The source has no type errors
62. Run PRJ-03: New bricks never replace loaded ones
63. Run PRJ-04: A hostile file cannot change the program itself
64. Run PRJ-05: Unusual project names
65. Run PRJ-06: A duplicate is independent of its original
66. Run PRJ-09: A new name typed while the program is saving is kept
67. Run PRJ-12: Earlier versions can be restored
68. Run PRJ-13: Many saves at the same time do not mix
69. Run PRJ-14: Requirements stay with the project and are measured
70. Run LIB-01: Every row of the parts database is complete
71. Run LIB-04: Known bricks have their real size
72. Run LIB-05: Parts from the whole database can be opened
73. Run LIB-07: Search field, categories, favourites and "nothing found"
74. Run EDT-02: Keyboard: move, turn, lift, delete
75. Run EDT-03: A hundred fast key presses
76. Run EDT-06: Colour, copy, paste, duplicate, group, mirror, hide
77. Run EDT-08: All tools, views and panels
78. Run EDT-11: Assemblies can be chosen, hidden and left in place; nothing can be edited by mistake
79. Run EDT-13: A part inside a finished model can be replaced by a similar one
80. Run SNP-03: Wrong neighbours are not joined
81. Run SNP-04: Overlapping bricks are always noticed
82. Run SNP-06: Snapping follows the pointer
83. Run AIC-02: Strange wishes
84. Run AIC-03: Building can be stopped at once
85. Run AIC-05: Stopping a build leaves an existing model alone
86. Run AIC-07: Change a finished model, make another version, undo
87. Run AIC-09: A wish that cannot be fulfilled is answered honestly
88. Run AIC-10: All kinds of buildings and machines are one sound piece
89. Run AIC-12: Turning upper parts of new models are free
90. Run AIC-14: Wishes that cannot be fulfilled are named
91. Run AIC-15: A vague wish is answered with questions, a clear one is built at once
92. Run AIC-17: What is known about a model is measured, not guessed
93. Run MAN-01: The same order in English and Polish
94. Run MAN-02: Strange messages never start something destructive
95. Run MAN-03: Tags in a message stay text
96. Run MAN-04: Answers come from the real model and orders change it
97. Run MAN-06: The manager understands Polish
98. Run PHY-03: Bricks piled on each other do not sink into each other
99. Run PHY-04: A fast brick does not pass through a wall
100. Run PHY-05: A collision keeps the momentum and creates no energy
101. Run PHY-08: Standing models stand still
102. Run PHY-09: Weight, friction, floating, motors and power
103. Run PHY-10: Strength of structures
104. Run MEC-02: Locked gears are reported
105. Run MEC-03: Machines made by the builder are free of jammed gears
106. Run MEC-04: Rigid and moving joints
107. Run MEC-06: Arms stop before they hit their own machine
108. Run MEC-07: Upper parts turn all the way round
109. Run MEC-08: Changing orders to all arms at once
110. Run MEC-09: Every chassis drives forwards and backwards at the speed its gears give
111. Run SUS-01: A shock absorber without load is calm
112. Run SUS-02: A shock absorber gives way by its spring rate
113. Run SUS-03: A car from a Polish sentence has the running gear that was asked for
114. Run SUS-06: A truck stands on all four tyres when one of them is in a hole
115. Run SUS-07: Shock absorbers and drive shafts are drawn where their ends are
116. Run SUS-08: The common shock absorbers have the strength builders measured
117. Run VEH-02: Vehicles turn the way they are steered
118. Run VEH-03: Thirty seconds of changing orders at full power
119. Run VEH-04: Vehicles keep their direction when nobody steers
120. Run VEH-06: Special machines: crane, excavator, tank, robot
121. Run VEH-07: Keys, gamepad mapping and channels
122. Run WLD-02: Going from screen to screen while driving
123. Run WLD-03: Every place can be visited
124. Run WLD-04: Cameras, pause, slow motion, map, repair, sound switch
125. Run LAB-01: All tests end with sound numbers
126. Run LAB-02: A harder test never does less damage
127. Run LAB-04: A test on the screen does not change the model
128. Run LAB-06: Stop a test and start another one
129. Run LAB-07: Laboratory physics
130. Run LAB-09: Energy and damage fit the speed
131. Run LAB-10: Collision of two models
132. Run LAB-12: Water and obstacles
133. Run LAB-13: Models float and sink
134. Run LAB-16: Durability
135. Run LAB-18: Water against the exact solution
136. Run LAB-20: Load on a pitched roof
137. Run LAB-21: No reported force is higher than physics allows
138. Run IOX-03: Unknown parts are counted and named
139. Run IOX-04: Files inside files inside files cannot freeze the program
140. Run IOX-05: A file that contains itself
141. Run IOX-06: A whole model out as .ldr and back on the screen
142. Run IOX-07: Strange files
143. Run INS-02: Nothing, one part, two separate piles
144. Run INS-03: The manual counts the same parts as the model
145. Run INS-05: Buildable order
146. Run CNT-02: Costs add up in every currency
147. Run CNT-03: CSV, Excel and wanted list agree with the model
148. Run CNT-04: Prices, currencies and savings
149. Run SET-01: Every tab and switch of the settings
150. Run SET-02: Theme, quality, keys and layout are kept
151. Run SET-03: Window sizes from small to large
152. Run SET-05: A computer without 3D graphics
153. Run SFC-04: All parts of a set can be laid out and compared with a model
154. Run SFC-06: Constructions can be kept, used in another project and exchanged as a file
155. Run LNG-03: The language follows the computer and can be changed at any time
156. Run LNG-04: Every screen in Polish fits a small window
157. Run VIS-01: Screen "start": nothing covered, cut off or without a name
158. Run VIS-02: Screen "projects": nothing covered, cut off or without a name
159. Run VIS-03: Screen "build": nothing covered, cut off or without a name
160. Run VIS-04: Screen "AI build": nothing covered, cut off or without a name
161. Run VIS-05: Screen "Manager": nothing covered, cut off or without a name
162. Run VIS-06: Screen "world": nothing covered, cut off or without a name
163. Run VIS-07: Screen "test lab": nothing covered, cut off or without a name
164. Run VIS-08: Screen "manual": nothing covered, cut off or without a name
165. Run VIS-09: Screen "settings": nothing covered, cut off or without a name
166. Run VIS-15: A look at all screens by eye
167. Run PRF-01: Physics keeps up with real time
168. Run PRF-02: Start
169. Run PRF-03: Small project (150 parts)
170. Run PRF-04: Medium project (about 1,000 parts)
171. Run PRF-05: Large project (more than 10,000 parts)
172. Run PRF-06: Smooth pictures while building and driving
173. Run PRF-07: No memory leak
174. Run PRF-08: No errors during the measurements
175. Run PRF-10: Ten thousand parts on the screen
176. Run PRF-11: World, lab and manual give their memory back
177. Run STB-01: A minute of random use of the screen Build
178. Run STB-02: A minute of random use of the screen Manual
179. Run STB-03: A minute of random use of the screen Test lab
180. Run SEC-04: The browser edition stores no secret keys
181. Run SEC-05: A prepared LDraw file cannot freeze the program
182. Run SEC-07: Text from a file cannot become a formula or a tag in a table
183. Run SEC-13: No functions that run text as code
184. Run SEC-15: Libraries without known serious holes
185. Run DSK-02: A project file opens when it is started
186. Run DSK-03: A damaged file at the start
187. Run WEB-01: The web edition builds and comes back later
188. Run WEB-02: Files in the web edition

## Every case

| Case | Priority | Result | Title | Tests run |
|---|---|---|---|---|
| MNU-01 | critical | untested | Every button of the start screen answers | 0 |
| MNU-02 | medium | untested | Menus open under their button and do not cover each other | 0 |
| PRJ-01 | critical | untested | Saving and loading returns exactly the same model | 0 |
| PRJ-02 | critical | untested | Damaged project files are refused or repaired | 0 |
| PRJ-03 | high | untested | New bricks never replace loaded ones | 0 |
| PRJ-04 | high | untested | A hostile file cannot change the program itself | 0 |
| PRJ-05 | high | untested | Unusual project names | 0 |
| PRJ-06 | high | untested | A duplicate is independent of its original | 0 |
| PRJ-07 | critical | untested | Nothing is lost when the program is closed right after a change | 0 |
| PRJ-08 | critical | untested | Create, save, close and open a project | 0 |
| PRJ-09 | high | untested | A new name typed while the program is saving is kept | 0 |
| PRJ-10 | critical | untested | Rename, duplicate, sort into folders, search and delete | 0 |
| PRJ-11 | critical | untested | A damaged project falls back to the last good version | 0 |
| PRJ-12 | high | untested | Earlier versions can be restored | 0 |
| PRJ-13 | high | untested | Many saves at the same time do not mix | 0 |
| PRJ-14 | high | untested | Requirements stay with the project and are measured | 0 |
| LIB-01 | high | untested | Every row of the parts database is complete | 0 |
| LIB-02 | critical | untested | A part that is not in the database is never made up | 0 |
| LIB-03 | medium | untested | Search finds the right part first | 0 |
| LIB-04 | high | untested | Known bricks have their real size | 0 |
| LIB-05 | high | untested | Parts from the whole database can be opened | 0 |
| LIB-06 | low | untested | Known bricks weigh what they weigh on a scale | 0 |
| LIB-07 | high | untested | Search field, categories, favourites and "nothing found" | 0 |
| LIB-08 | medium | untested | The part you type is the first one on the screen | 0 |
| LIB-09 | medium | untested | Own part files | 0 |
| LIB-10 | critical | untested | The database holds the full official library | 0 |
| LIB-11 | medium | untested | An element number picks the part in its colour | 0 |
| LIB-12 | medium | untested | Parts are found with Polish words | 0 |
| EDT-01 | critical | untested | Undo and redo after 500 random changes | 0 |
| EDT-02 | high | untested | Keyboard: move, turn, lift, delete | 0 |
| EDT-03 | high | untested | A hundred fast key presses | 0 |
| EDT-04 | critical | untested | Take a part, place it and stack another on its studs | 0 |
| EDT-05 | critical | untested | Undo and redo step through every change | 0 |
| EDT-06 | high | untested | Colour, copy, paste, duplicate, group, mirror, hide | 0 |
| EDT-07 | medium | untested | Building symmetrically | 0 |
| EDT-08 | high | untested | All tools, views and panels | 0 |
| EDT-09 | medium | untested | Exact position and turning of a selected part | 0 |
| EDT-10 | critical | untested | ROZŁÓŻ KONSTRUKCJĘ takes a model apart and puts it back unchanged | 0 |
| EDT-11 | high | untested | Assemblies can be chosen, hidden and left in place; nothing can be edited by mistake | 0 |
| EDT-12 | medium | untested | Groups work as layers and can be renamed | 0 |
| EDT-13 | high | untested | A part inside a finished model can be replaced by a similar one | 0 |
| EDT-14 | medium | untested | Selected parts are lined up in one step | 0 |
| SNP-01 | critical | untested | Every promised connection is real | 0 |
| SNP-02 | critical | untested | A placement shown as free never overlaps another brick | 0 |
| SNP-03 | high | untested | Wrong neighbours are not joined | 0 |
| SNP-04 | high | untested | Overlapping bricks are always noticed | 0 |
| SNP-05 | critical | untested | All kinds of connections: studs, pins, axles, tyres | 0 |
| SNP-06 | high | untested | Snapping follows the pointer | 0 |
| SNP-07 | critical | untested | Whatever is offered as fitting or as a replacement really fits | 0 |
| SNP-08 | medium | untested | Fitting parts and free places are shown while building | 0 |
| AIC-01 | critical | untested | Fifteen wishes in English and Polish give sound models | 0 |
| AIC-02 | high | untested | Strange wishes | 0 |
| AIC-03 | high | untested | Building can be stopped at once | 0 |
| AIC-04 | medium | untested | The same wish and number give the same model | 0 |
| AIC-05 | high | untested | Stopping a build leaves an existing model alone | 0 |
| AIC-06 | critical | untested | Describe a model on the first page and get it built | 0 |
| AIC-07 | high | untested | Change a finished model, make another version, undo | 0 |
| AIC-08 | medium | untested | Stop, reload and continue a build | 0 |
| AIC-09 | high | untested | A wish that cannot be fulfilled is answered honestly | 0 |
| AIC-10 | high | untested | All kinds of buildings and machines are one sound piece | 0 |
| AIC-11 | medium | untested | Planning with Claude and a real key | by hand |
| AIC-12 | high | untested | Turning upper parts of new models are free | 0 |
| AIC-13 | critical | untested | Mechanical wishes in Polish and English are understood | 0 |
| AIC-14 | high | untested | Wishes that cannot be fulfilled are named | 0 |
| AIC-15 | high | untested | A vague wish is answered with questions, a clear one is built at once | 0 |
| AIC-16 | critical | untested | Improvements are shown beside the original and change it only when told to | 0 |
| AIC-17 | high | untested | What is known about a model is measured, not guessed | 0 |
| AIC-18 | critical | untested | Real vehicles: dimensions with a source, and none is made up | 0 |
| MAN-01 | high | untested | The same order in English and Polish | 0 |
| MAN-02 | high | untested | Strange messages never start something destructive | 0 |
| MAN-03 | high | untested | Tags in a message stay text | 0 |
| MAN-04 | high | untested | Answers come from the real model and orders change it | 0 |
| MAN-05 | medium | untested | Calculated speed, pull and gear ratios | 0 |
| MAN-06 | high | untested | The manager understands Polish | 0 |
| MAN-07 | medium | untested | The manager finds sets and constructions and tells what fits | 0 |
| PHY-01 | critical | untested | Falling follows real gravity | 0 |
| PHY-02 | critical | untested | A brick comes to rest on the floor | 0 |
| PHY-03 | high | untested | Bricks piled on each other do not sink into each other | 0 |
| PHY-04 | high | untested | A fast brick does not pass through a wall | 0 |
| PHY-05 | high | untested | A collision keeps the momentum and creates no energy | 0 |
| PHY-06 | critical | untested | Nothing floats without a connection | 0 |
| PHY-07 | medium | untested | The same start gives the same result | 0 |
| PHY-08 | high | untested | Standing models stand still | 0 |
| PHY-09 | high | untested | Weight, friction, floating, motors and power | 0 |
| PHY-10 | high | untested | Strength of structures | 0 |
| PHY-12 | critical | untested | Every ready construction and example model falls when it is let go | 0 |
| MEC-01 | critical | untested | Gears turn the right way at the right speed | 0 |
| MEC-02 | high | untested | Locked gears are reported | 0 |
| MEC-03 | high | untested | Machines made by the builder are free of jammed gears | 0 |
| MEC-04 | high | untested | Rigid and moving joints | 0 |
| MEC-05 | low | untested | An arm on a free pin falls and hangs down | 0 |
| MEC-06 | high | untested | Arms stop before they hit their own machine | 0 |
| MEC-07 | high | untested | Upper parts turn all the way round | 0 |
| MEC-08 | high | untested | Changing orders to all arms at once | 0 |
| MEC-09 | high | untested | Every chassis drives forwards and backwards at the speed its gears give | 0 |
| MEC-10 | critical | untested | Ready constructions are real: one piece, moving, nothing inside anything else | 0 |
| MEC-11 | critical | untested | Every machine turns to the side that was pressed | 0 |
| SUS-01 | high | untested | A shock absorber without load is calm | 0 |
| SUS-02 | high | untested | A shock absorber gives way by its spring rate | 0 |
| SUS-03 | high | untested | A car from a Polish sentence has the running gear that was asked for | 0 |
| SUS-04 | medium | untested | The suspension follows the kind of vehicle, and limits are said openly | 0 |
| SUS-05 | medium | untested | The load on the springs can be watched, on the correct side | 0 |
| SUS-06 | high | untested | A truck stands on all four tyres when one of them is in a hole | 0 |
| SUS-07 | high | untested | Shock absorbers and drive shafts are drawn where their ends are | 0 |
| SUS-08 | high | untested | The common shock absorbers have the strength builders measured | 0 |
| SUS-09 | normal | untested | A model whose wheels are not all at the same height leans onto them | 0 |
| VEH-01 | critical | untested | Vehicles drive forward, backward and stop | 0 |
| VEH-02 | high | untested | Vehicles turn the way they are steered | 0 |
| VEH-03 | high | untested | Thirty seconds of changing orders at full power | 0 |
| VEH-04 | high | untested | Vehicles keep their direction when nobody steers | 0 |
| VEH-05 | critical | untested | Driving on the screen | 0 |
| VEH-06 | high | untested | Special machines: crane, excavator, tank, robot | 0 |
| VEH-07 | high | untested | Keys, gamepad mapping and channels | 0 |
| VEH-08 | medium | untested | A real gamepad | by hand |
| WLD-01 | critical | untested | Keys drive the car on the screen | 0 |
| WLD-02 | high | untested | Going from screen to screen while driving | 0 |
| WLD-03 | high | untested | Every place can be visited | 0 |
| WLD-04 | high | untested | Cameras, pause, slow motion, map, repair, sound switch | 0 |
| WLD-05 | medium | untested | The on-screen stick and the mouse | 0 |
| WLD-06 | medium | untested | Water and gravel | 0 |
| WLD-07 | medium | untested | An empty project in the world | 0 |
| WLD-08 | low | untested | Sound can be heard | by hand |
| LAB-01 | high | untested | All tests end with sound numbers | 0 |
| LAB-02 | high | untested | A harder test never does less damage | 0 |
| LAB-03 | medium | untested | The same test twice gives the same result | 0 |
| LAB-04 | high | untested | A test on the screen does not change the model | 0 |
| LAB-05 | critical | untested | Drop test with report, file and weak points | 0 |
| LAB-06 | high | untested | Stop a test and start another one | 0 |
| LAB-07 | high | untested | Laboratory physics | 0 |
| LAB-08 | critical | untested | Crash test: the whole track is driven | 0 |
| LAB-09 | high | untested | Energy and damage fit the speed | 0 |
| LAB-10 | high | untested | Collision of two models | 0 |
| LAB-11 | critical | untested | The flood covers the whole hall | 0 |
| LAB-12 | high | untested | Water and obstacles | 0 |
| LAB-13 | high | untested | Models float and sink | 0 |
| LAB-14 | critical | untested | Nothing falls out of the world | 0 |
| LAB-15 | medium | untested | Suspension test of a stiff model | 0 |
| LAB-16 | high | untested | Durability | 0 |
| LAB-17 | critical | untested | The report shows what the simulation computed | 0 |
| LAB-18 | high | untested | Water against the exact solution | 0 |
| LAB-19 | critical | untested | Crash test on the screen: preview, replay, cameras, comparison | 0 |
| LAB-20 | high | untested | Load on a pitched roof | 0 |
| LAB-21 | high | untested | No reported force is higher than physics allows | 0 |
| IOX-01 | critical | untested | Every example model survives LDraw export and import | 0 |
| IOX-02 | medium | untested | Parts with a wrong colour in a file are not lost | 0 |
| IOX-03 | high | untested | Unknown parts are counted and named | 0 |
| IOX-04 | high | untested | Files inside files inside files cannot freeze the program | 0 |
| IOX-05 | high | untested | A file that contains itself | 0 |
| IOX-06 | high | untested | A whole model out as .ldr and back on the screen | 0 |
| IOX-07 | high | untested | Strange files | 0 |
| IOX-08 | critical | untested | Own format and LDraw through the menus | 0 |
| INS-01 | critical | untested | Every part appears in exactly one step | 0 |
| INS-02 | high | untested | Nothing, one part, two separate piles | 0 |
| INS-03 | high | untested | The manual counts the same parts as the model | 0 |
| INS-04 | critical | untested | Steps, parts, cost and every export on the screen | 0 |
| INS-05 | high | untested | Buildable order | 0 |
| CNT-01 | critical | untested | The parts list holds exactly the parts of the model | 0 |
| CNT-02 | high | untested | Costs add up in every currency | 0 |
| CNT-03 | high | untested | CSV, Excel and wanted list agree with the model | 0 |
| CNT-04 | high | untested | Prices, currencies and savings | 0 |
| CNT-05 | medium | untested | Real shop offers | by hand |
| SET-01 | high | untested | Every tab and switch of the settings | 0 |
| SET-02 | high | untested | Theme, quality, keys and layout are kept | 0 |
| SET-03 | high | untested | Window sizes from small to large | 0 |
| SET-04 | low | untested | Keyboard help | 0 |
| SET-05 | high | untested | A computer without 3D graphics | 0 |
| SFC-01 | critical | untested | Official sets are found by number, name, subject and year | 0 |
| SFC-02 | critical | untested | Parts lists agree with the stated number of pieces | 0 |
| SFC-03 | critical | untested | A set that is not in the list is not made up | 0 |
| SFC-04 | high | untested | All parts of a set can be laid out and compared with a model | 0 |
| SFC-05 | medium | untested | Newer sets come from Rebrickable only with the person's own key | 0 |
| SFC-06 | high | untested | Constructions can be kept, used in another project and exchanged as a file | 0 |
| SFC-07 | medium | untested | A search on the wrong tab leads to the right one | 0 |
| LNG-01 | critical | untested | Every text of the program has a Polish one | 0 |
| LNG-02 | medium | untested | Numbers, plurals, parts and colours are written the Polish way | 0 |
| LNG-03 | high | untested | The language follows the computer and can be changed at any time | 0 |
| LNG-04 | high | untested | Every screen in Polish fits a small window | 0 |
| LNG-05 | medium | untested | Every laboratory test speaks Polish from start to finish | 0 |
| LNG-06 | medium | untested | The manager understands and answers every kind of question in Polish | 0 |
| VIS-01 | high | untested | Screen "start": nothing covered, cut off or without a name | 0 |
| VIS-02 | high | untested | Screen "projects": nothing covered, cut off or without a name | 0 |
| VIS-03 | high | untested | Screen "build": nothing covered, cut off or without a name | 0 |
| VIS-04 | high | untested | Screen "AI build": nothing covered, cut off or without a name | 0 |
| VIS-05 | high | untested | Screen "Manager": nothing covered, cut off or without a name | 0 |
| VIS-06 | high | untested | Screen "world": nothing covered, cut off or without a name | 0 |
| VIS-07 | high | untested | Screen "test lab": nothing covered, cut off or without a name | 0 |
| VIS-08 | high | untested | Screen "manual": nothing covered, cut off or without a name | 0 |
| VIS-09 | high | untested | Screen "settings": nothing covered, cut off or without a name | 0 |
| VIS-10 | critical | untested | The 3D view really shows the model | 0 |
| VIS-11 | medium | untested | The start screen looks like the approved picture | 0 |
| VIS-12 | medium | untested | The settings looks like the approved picture | 0 |
| VIS-13 | medium | untested | The empty Build screen looks like the approved picture | 0 |
| VIS-14 | medium | untested | All text can be read | 0 |
| VIS-15 | high | untested | A look at all screens by eye | by hand |
| VIS-16 | medium | untested | Screen "Find" is laid out properly | 0 |
| VIS-17 | medium | untested | The model taken apart is laid out properly | 0 |
| VIS-18 | medium | untested | Fitting parts and replacements are laid out properly | 0 |
| PRF-01 | high | untested | Physics keeps up with real time | 0 |
| PRF-02 | high | untested | Start | 0 |
| PRF-03 | high | untested | Small project (150 parts) | 0 |
| PRF-04 | high | untested | Medium project (about 1,000 parts) | 0 |
| PRF-05 | high | untested | Large project (more than 10,000 parts) | 0 |
| PRF-06 | high | untested | Smooth pictures while building and driving | 0 |
| PRF-07 | high | untested | No memory leak | 0 |
| PRF-08 | high | untested | No errors during the measurements | 0 |
| PRF-09 | medium | untested | Nothing got much slower than before | 0 |
| PRF-10 | high | untested | Ten thousand parts on the screen | 0 |
| PRF-11 | high | untested | World, lab and manual give their memory back | 0 |
| STB-01 | high | untested | A minute of random use of the screen Build | 0 |
| STB-02 | high | untested | A minute of random use of the screen Manual | 0 |
| STB-03 | high | untested | A minute of random use of the screen Test lab | 0 |
| SEC-01 | critical | untested | No contact with other computers | 0 |
| SEC-02 | critical | untested | Code in a project file never runs | 0 |
| SEC-03 | critical | untested | The page forbids foreign scripts | 0 |
| SEC-04 | high | untested | The browser edition stores no secret keys | 0 |
| SEC-05 | high | untested | A prepared LDraw file cannot freeze the program | 0 |
| SEC-07 | high | untested | Text from a file cannot become a formula or a tag in a table | 0 |
| SEC-08 | critical | untested | The desktop program is sealed off | 0 |
| SEC-10 | critical | untested | Settings of the desktop window | 0 |
| SEC-11 | critical | untested | Page policy | 0 |
| SEC-12 | critical | untested | No secret keys in source or build | 0 |
| SEC-13 | high | untested | No functions that run text as code | 0 |
| SEC-14 | medium | untested | Only known services are named | 0 |
| SEC-15 | high | untested | Libraries without known serious holes | 0 |
| DSK-01 | critical | untested | A change made right before closing is there next time | 0 |
| DSK-02 | high | untested | A project file opens when it is started | 0 |
| DSK-03 | high | untested | A damaged file at the start | 0 |
| DSK-04 | critical | untested | Install and start on a real Windows computer | by hand |
| WEB-01 | high | untested | The web edition builds and comes back later | 0 |
| WEB-02 | high | untested | Files in the web edition | 0 |
| WEB-03 | medium | untested | Install button, theme and world of the web edition | 0 |
| TSC-01 | critical | untested | The source has no type errors | 0 |

## Execution history

| Time (UTC) | Run | Version | Source | Suites | Passed | Failed | Blocked | Minutes | Source untouched |
|---|---|---|---|---|---|---|---|---|---|
| 2026-12-24 11:50 | full | 1.1.1 | `c7d36fe4e92cb318` | types, security, unit, core, ui, e2e, web, desktop, perf | 768 | 0 | 1 | 23.2 | yes |
| 2026-12-24 01:45 | retest (selected tests) | 1.1.0 | `a100b69ccaba6130` | core | 2 | 0 | 0 | 0.7 | yes |
| 2026-12-24 01:44 | retest (selected tests) | 1.1.0 | `da484011908430c9` | core | 1 | 1 | 0 | 0.6 | yes |
| 2026-12-24 01:43 | full | 1.1.0 | `a100b69ccaba6130` | types, security, unit, core, ui, e2e, web, desktop, perf | 765 | 0 | 1 | 27.6 | yes |
| 2026-12-24 01:02 | full | 1.1.0 | `bce5f478a0a534f5` | types, security, unit, core, ui, e2e, web, desktop, perf | 762 | 1 | 1 | 26.5 | yes |
| 2026-12-24 00:35 | retest (selected tests) | 1.1.0 | `bce5f478a0a534f5` | unit, core, ui | 26 | 0 | 0 | 4.4 | yes |
| 2026-12-24 00:29 | retest (selected tests) | 1.1.0 | `7159373b19d1313a` | core, ui | 25 | 1 | 0 | 4.4 | yes |
| 2026-12-23 23:34 | cases (selected tests) | 1.1.0 | `f65da6c199882cf4` | ui | 1 | 0 | 0 | 0.2 | yes |
| 2026-12-23 23:34 | cases (selected tests) | 1.1.0 | `f65da6c199882cf4` | ui | 1 | 0 | 0 | 0.1 | yes |
| 2026-12-23 23:34 | cases (selected tests) | 1.1.0 | `f65da6c199882cf4` | ui | 1 | 0 | 0 | 0.2 | yes |
| 2026-12-23 23:34 | cases (selected tests) | 1.1.0 | `f65da6c199882cf4` | ui | 1 | 0 | 0 | 0.1 | yes |
| 2026-12-23 23:34 | full | 1.1.0 | `f65da6c199882cf4` | perf | 8 | 0 | 1 | 3.6 | yes |
| 2026-12-23 23:29 | cases (selected tests) | 1.1.0 | `f65da6c199882cf4` | security | 6 | 0 | 0 | 0 | yes |
| 2026-12-23 23:29 | cases (selected tests) | 1.1.0 | `f65da6c199882cf4` | ui | 1 | 0 | 0 | 0.2 | yes |
| 2026-12-23 23:29 | cases (selected tests) | 1.1.0 | `f65da6c199882cf4` | ui | 1 | 0 | 0 | 0.1 | yes |
| 2026-12-23 23:26 | full | 1.1.0 | `f65da6c199882cf4` | types, security, unit, core, ui, e2e, web, desktop, perf | 729 | 3 | 1 | 23.4 | yes |
| 2026-12-23 22:56 | retest (selected tests) | 1.1.0 | `f65da6c199882cf4` | unit, core, ui, e2e | 95 | 0 | 0 | 3.7 | yes |
| 2026-12-23 16:52 | retest (selected tests) | 1.0.3 | `b00a712917e3e638` | core | 16 | 0 | 0 | 0.9 | yes |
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
| 1.1.1 | `cddb69b0cdcaa946` | 0 | NaN % | 0 | 0 | 232 | 3 | NOT READY FOR USERS, READY FOR FURTHER TESTING |
| 1.1.1 | `c7d36fe4e92cb318` | 89 | 98 % | 222 | 0 | 7 | 0 | NOT PROVEN |
| 1.1.0 | `a100b69ccaba6130` | 89 | 98 % | 222 | 0 | 7 | 0 | NOT PROVEN |
| 1.1.0 | `da484011908430c9` | 0 | 0 % | 0 | 1 | 228 | 1 | NOT TESTED ENOUGH |
| 1.1.0 | `bce5f478a0a534f5` | 89 | 98 % | 220 | 1 | 7 | 1 | NOT PROVEN |
| 1.1.0 | `7159373b19d1313a` | 1 | 1 % | 2 | 1 | 225 | 1 | NOT TESTED ENOUGH |
| 1.1.0 | `f65da6c199882cf4` | 89 | 98 % | 219 | 0 | 8 | 1 | NOT PROVEN |
| 1.0.3 | `b00a712917e3e638` | 2 | 2 % | 4 | 0 | 169 | 0 | NOT TESTED ENOUGH |
| 1.0.2 | `2e3777202ee52f10` | 89 | 95 % | 162 | 0 | 11 | 2 | NOT READY FOR USERS, READY FOR FURTHER TESTING |
| 1.0.2 | `95dffecede72105d` | 89 | 97 % | 160 | 2 | 7 | 2 | NOT PROVEN |
| 1.0.2 | `9bfe8f7f4d01ecc8` | 72 | 72 % | 118 | 1 | 50 | 3 | NOT PROVEN |
| 1.0.2 | `0f4250fc31b61ffc` | 51 | 51 % | 81 | 2 | 86 | 2 | NOT READY |
| 1.0.1 | `0ea9e999776acfe4` | 56.1 | 97 % | 145 | 17 | 7 | 13 | NOT READY FOR USERS, READY FOR FURTHER TESTING |
