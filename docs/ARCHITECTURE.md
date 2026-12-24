# Architecture

TypeScript, Three.js for drawing, Rapier (WebAssembly) for rigid bodies, React for the interface, Electron for the desktop. The rule that keeps the parts separate: **nothing in `src/core` knows about the screen**, so all of it runs in Node tests and in web workers.

| Folder | System |
|---|---|
| `src/core/parts` | Parts database: file format, search, mechanical roles, weight and solid shape |
| `src/core/connect` | Finds real connections between parts, and snapping |
| `src/core/model`, `src/core/project` | The model with undo, LDraw files, projects with history and atomic saving |
| `src/core/ai` | Text to plan (Polish and English), questions, real vehicles, plan to running gear and body shape, shape to interlocked bricks |
| `src/core/analysis` | Overlaps, loose parts, stability, joint strength, what breaks under a load, assemblies, improvements |
| `src/core/sim` | Turns a model into bodies, joints, gears and motors, and runs it |
| `src/core/world`, `src/core/lab` | Terrain and scenery, the test rigs |
| `src/core/sets` | Official sets, their parts lists, element numbers |
| `src/core/library` | Constructions to use again, built in and the person's own; whether one fits a model |
| `src/core/brain` | The engineering knowledge base: principles, proven patterns, common mistakes, and the person's own notes |
| `src/core/rebuild` | Changed versions of a finished model, without its design: wheelbase, wheels, springs, motor, frame |
| `src/core/control` | Channels, key maps, gamepads |
| `src/core/instructions`, `src/core/pricing` | Steps, parts list, prices, savings, Excel |
| `src/core/manager` | Understands a sentence without a network, mechanics formulas, explanations, requirements |
| `src/render` | Renderer, instanced bricks with levels of detail, part pictures |
| `src/world` | Draws the world and the lab |
| `src/app` | Screens and panels |
| `src/app/i18n` | The Polish dictionary and the look-up on the way to the screen |
| `electron` | Window, files, encrypted keys, price services, Claude |
| `scripts` | Builds the parts database, the list of sets, the desktop code and the licence list |

## Units and axes

A placement is twelve numbers, `x y z` and a 3 × 3 rotation, in LDraw units (0.04 cm) with Y down. Physics uses centimetres, grams and seconds with Y up. `(x, -y, -z) * 0.04` converts.

## From bricks to motion

1. `findConnections` matches studs, tubes, pins, axles, holes and balls by position, direction and size.
2. Rigid connections merge parts into islands. One island is one physics body.
3. Free pins and axles become hinges, balls become ball joints, shock absorbers become springs.
4. Meshing gears are found from their size and distance and become ratio constraints.
5. A motor turns only if the model contains a battery or hub, and only as strongly as that real motor.
6. The physics engine cannot hold a 2 g link in a 1,700 g car: the joints open and the wheels steer themselves. So every moving body of a machine gets at least 3 percent of the machine's mass, taken from its main body. The total stays exact.
7. A blow is passed to a spring network of all joints. A joint lets go when it carries more than it can hold and the blow has enough energy to pull it apart. Joint strengths are engineering estimates, not manufacturer data.

8. Bodies of one machine do not collide in the solver, because their joints are parts inside one another. `stops.ts` looks ahead instead: a little before a moving part would touch its own machine, in its real shape, the hinge gets an end stop. A motor that runs against one eases off.
9. Shock absorbers and drive shafts that hang between two moving bodies have no body of their own. `ties.ts` works out their shape from where their two ends are, for the picture, the replay and the tests alike.
10. A gear train is a set of linear equations (`drivetrain.ts`): every mesh and every differential is one row, and the free motions are its null space. A second set, `M`, holds still the hinges that only carry a shaft, such as the pivot of a swinging axle; it decides how fast a motor turns its wheels.
11. A drive shaft on the line of a hinge between two bodies counts as part of the heavier one. Otherwise the axle would be driven round instead of the wheels.

The load on one wheel in a hard bend, up to 75 percent of the machine's weight, is driving and not a blow. It is not checked.

Strength is calculated in a worker, so the picture does not stop. If the worker fails, the same calculation runs in the window. If it finds no answer, the lab says "Not certain", never "Passed".

## From words to a vehicle

`wishes.ts` reads mechanical wishes: drive, suspension, steering, motors, size, colours. `plan.ts` turns them into a plan, and lists what it understood and what it cannot do. `questions.ts` asks only when the main choice is open. A named real vehicle takes its wheelbase, length and height from `vehicles.ts`, where every entry names its source. A plan from Claude passes the same validation and can only name a vehicle from that list.

Running gear comes from `technic.ts` (wishbones, swinging axle, differentials, steering) and `kit.ts`, the body from `generators.ts`. The built-in constructions are made by the same functions, so one set of tests covers both.

## Taking a model apart

`assemblies.ts` sorts every part into exactly one assembly: joints and gears show what is suspension, steering, drive and wheel, and the rest is chassis or bodywork. It then moves the assemblies apart one after another, in a direction in which nothing is in the way, until none overlaps. Only the picture moves. The model is never changed.

## Water in the lab

`water.ts` solves the shallow-water equations on a grid with walls and the model as obstacles. A flood therefore covers the whole hall and piles up in front of a wall, and parts are pushed and lifted by the depth and speed around them. The tests compare it with the exact solution of a breaking dam.

## Two languages

Texts are written in English in the code. `src/app/i18n/jsx-runtime.ts` stands in for React's own and looks every text up in the dictionary when the language is Polish, so screens and the engine know nothing about languages. `node scripts/i18n.ts` lists every text without a translation, and a test fails if there is one.

## Safety of projects

Saving writes a temporary file, then renames it. Loading validates every field. A damaged file is set aside and the last good version is offered. The window has no access to the system: it runs sandboxed and talks to the main process through a short list of allowed calls.

## Web edition

`npm run build:web` makes `dist-web`, the same program as a page for Claude. What differs is decided by the build mode `web`:

- `src/app/partsource.ts` reads the parts from about fifty JSON packs instead of 383 binary files, because the page host limits the number and the kinds of files.
- `src/app/claudepage.ts` saves files through Claude, which asks the viewer first, and offers to install the page as a program.
- `src/app/storage.ts` keeps projects in IndexedDB. If the browser refuses, work goes on in memory and the user is told to export.

## LEGO Technic only

The mode is a property of the model (`Model.technic`). `Model.commit` takes every part that is not Technic out of a change, so neither the editor, a file, the clipboard nor the AI can bring one in. `src/core/parts/technic.ts` decides what belongs: the official LDraw name, and for wheels, motors and hoses the Technic sets that contain the part. Machines of this mode are planned in `technicplan.ts`; a subject that no tested system fits is refused.

### A design is a choice of systems

`design.ts` describes a machine by what it stands on, what works on top, its body, suspension, drive, gearbox and steering. `settle` applies the rules of what goes with what and writes down why something was left out; `draw` places the parts with the functions of `machines.ts`, `rigs.ts`, `wheeled.ts` and `works.ts`. `everyDesign` lists every combination, and the tests build them all.

### The team of engineers

`src/core/engineer/develop.ts` is the coordinator. It takes the plan through fifteen steps, asks each engineer (`agents.ts`, `suspension.ts`) for a decision with its reasons, builds the variants worth comparing and calls the trials.

- `trials.ts` runs the design in the same simulation as the world: standing, driving, steering, gears, arms, bumps, slope, tilting. A trial returns measurements and a verdict. Nothing else may say "simulated".
- When a trial fails, `develop.ts` changes the design by a known remedy, but never what the person asked for, and tries again. It keeps the better one.
- `brain/lessons.ts` remembers which design held and which did not. A pattern is "verified" only after trials that passed; everything else is a hypothesis.
- `explain.ts` reads the finished model, not the plan: it follows the shafts and joints that are really there.
- The result is a `Study` (`team.ts`), saved with the project and checked when a file is read.

These steps are rules and calculations in the program. They need no key and no network. With a Claude key, Claude may choose the design; it then goes through the same rules and trials.

An open machine is changed by `src/app/remake.ts`: the sentence is read as a change of its design, everything else stays, and the version before is kept as a project of its own.

A set is known by its parts list. The program has no file of the LEGO Group of any set and says so. A model of a set is one of four things, and its panel names which: a digital model from the LDraw Official Model Repository that comes with the program, a file made by a builder (.io, .ldr, .mpd), a model the person builds from the list, or a design of the program's own. All are counted against the list.

The models in `public/models` are made by `scripts/build-models.ts` from the files of the repository: only the places of the parts and the names of the assemblies are kept, no shapes. `src/core/sets/models.ts` reads and writes them. Pieces of a joint or a shock absorber that a file draws one by one become the whole part when they stand as in it (`src/core/model/combine.ts`); bent or half pressed ones stay pieces, and `src/core/connect/pieces.ts` still joins them. Its `openShocks` finds tube, rod and spring that belong together; `src/core/sim/assemble.ts` makes one shock absorber of them when both eyes are held by different bodies, and a stiff rod otherwise. A spring that the file leaves out is added by the build script, chosen from the parts list of the set.

The only addresses in the program besides the services are links a person opens in the browser: building instructions at www.lego.com, photos and part pages at rebrickable.com and www.bricklink.com, and the pages the dimensions of vehicles were read from. The program itself never loads them.

## Adding things

- **A part:** Parts panel, add an LDraw `.dat` file. It is marked as yours and never as verified.
- **A kind of model:** a `kind` in `src/core/ai/plan.ts` and a generator in `generators.ts`.
- **A construction:** an entry in `src/core/library/constructions.ts`. The tests build it and look for overlaps.
- **A real vehicle:** an entry in `src/core/ai/vehicles.ts`, with the page its numbers come from.
- **Newer sets:** download the CSV files from rebrickable.com/downloads and run `node scripts/build-sets.ts <folder> <date> <ldraw>`.
- **A newer parts library:** `node scripts/build-parts.ts <ldraw> <shadow library> <out> <earlier parts>`, then `build-joints.ts`, `build-sets.ts` and `build-models.ts`, in this order. Parts that were there before keep their shape and connectors, so that saved projects stay as they are. Connection points that the shadow library lacks are in `scripts/connectors`.
- **A text:** English in the code, Polish in one of the files `src/app/i18n/pl-*.ts`. `node scripts/i18n.ts` names every text without one.
- **A note of the knowledge base:** an entry in `src/core/brain/brain.ts`, Polish in `src/app/i18n/pl-brain.ts`. People add their own in the program and exchange them as files.
- **An assembly made of Technic:** an entry in `src/core/library/modules.ts`. The tests build it, look for overlaps and for bricks, and run its motor.
- **A system for machines of Technic:** a value in `design.ts`, its rules in `settle`, its parts in `rigs.ts` or `wheeled.ts`, and words for it in `technicplan.ts`. The tests build every combination with it.
- **A lab test:** an entry in `src/core/lab/lab.ts`. The screen builds itself from it.
- **A tool for the manager:** an entry in `src/app/manager.ts`. Claude and the offline rules share it.
- **Real hardware:** motors listen to named channels in `src/core/control/control.ts`. A driver would read the same channel values. None exists yet.
