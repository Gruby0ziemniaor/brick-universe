# Project map

Brick Universe is a desktop program (Windows, Linux) for building with virtual bricks: a 3D editor with a verified parts database, an AI builder, real-unit physics, a drivable world, a test laboratory, building instructions, 20,000 official sets with their parts lists and a Polish and English interface. A web edition is made from the same source.

## Technology

| What | With |
|---|---|
| Language | TypeScript, strict; Node 22 runs `src/core` directly without building |
| Desktop shell | Electron |
| User interface | React, one style sheet, no component library |
| 3D | Three.js, WebGL 2 |
| Physics | Rapier 3D as WebAssembly (`@dimforge/rapier3d-compat`) |
| Build | Vite; installer with electron-builder |
| Tests | Vitest (core), Playwright (browser and Electron) |

Exact versions: `package.json`.

## Layers

```text
electron/            window, files on disk, encrypted keys, calls to services
   │  preload.ts: the only bridge, a few named functions
src/app/             React screens, editor, state, storage
   │                      │
src/render/  src/world/   │     drawing: bricks, engine, world, laboratory room
   │            │         │
src/core/  ◄────┴─────────┘     everything that thinks: no screen, no browser, testable in Node
```

`src/core` imports nothing from the layers above. Heavy work (AI construction, strength checks, instructions) runs in a worker: `src/app/core.worker.ts`, called through `src/app/core.ts`.

## Modules

| Folder or file | Does | Look here when |
|---|---|---|
| `src/core/parts/library.ts` | parts database, search, loading of shapes | parts missing, wrong search, wrong size |
| `src/core/parts/roles.ts` | role of a part (motor, gear, tyre...), weight | wrong weight, motor not recognised |
| `src/core/parts/compile.ts` | own LDraw part files | own parts |
| `src/core/connect/connect.ts` | which parts are joined, by studs, pins, axles | invalid or missing connections |
| `src/core/connect/snap.ts` | where a held part goes | wrong snapping |
| `src/core/connect/suggest.ts`, `src/core/connect/swap.ts` | parts that fit on a part or can take its place | wrong or missing offers |
| `src/core/analysis/collide.ts` | exact overlaps of parts | overlaps not seen |
| `src/core/analysis/structure.ts`, `src/core/analysis/fracture.ts` | forces in joints, what breaks | wrong strength |
| `src/core/analysis/report.ts`, `src/core/analysis/findings.ts` | the model check-up | wrong advice |
| `src/core/analysis/assemblies.ts` | which part belongs to which assembly, and how they move apart | ROZŁÓŻ KONSTRUKCJĘ |
| `src/core/analysis/insight.ts`, `src/core/analysis/improve.ts` | weight on the wheels, symmetry, reach; improvements | wrong numbers, wrong offers |
| `src/core/model/model.ts` | the model: bricks, groups, motors, undo | undo, wrong data |
| `src/core/model/ldraw-io.ts` | LDraw import and export | files |
| `src/core/model/align.ts`, `src/core/model/mirror.ts` | lining up, the mirrored half | editing |
| `src/core/project/project.ts` | project file, versions, recovery | lost or damaged projects |
| `src/core/sim/assemble.ts` | model to bodies, joints, springs, gears | wrong mechanics |
| `src/core/sim/simulation.ts` | physics step, motors, contacts, breaking | anything that moves wrongly |
| `src/core/sim/drivetrain.ts` | gear trains as equations | gear ratios, locked gears |
| `src/core/sim/stops.ts` | how far each moving part can go before it meets its own machine | arms or wheels passing through the model |
| `src/core/sim/settle.ts`, `src/core/sim/shell.ts`, `src/core/sim/ties.ts` | standing at rest, bodywork, closed chains of links | trembling, loose bodywork |
| `src/core/lab/lab.ts` | the sixteen tests | laboratory verdicts |
| `src/core/lab/water.ts` | flood and wave: water that flows (shallow-water equations) | flood, giant wave |
| `src/core/world/layout.ts`, `src/core/world/terrain.ts`, `src/core/world/physics.ts` | places, ground, water | world |
| `src/core/control/control.ts` | keys, gamepad, channels | control |
| `src/core/ai/plan.ts`, `src/core/ai/wishes.ts` | wish (English, Polish) to plan | misunderstood wishes |
| `src/core/ai/questions.ts` | what is asked before building | questions |
| `src/core/ai/vehicles.ts` | real vehicles with dimensions and their sources | wrong proportions |
| `src/core/ai/design.ts` | a machine as a choice of systems; the rules of what goes with what | wrong or missing systems in a machine of Technic |
| `src/core/ai/technicplan.ts` | words to a design of Technic, modes, changes | misunderstood wishes in LEGO TECHNIC ONLY |
| `src/core/ai/machines.ts`, `src/core/ai/rigs.ts`, `src/core/ai/wheeled.ts`, `src/core/ai/works.ts`, `src/core/ai/studless.ts` | the parts of each system, placed without studs | clashes, loose pieces |
| `src/core/engineer/develop.ts`, `src/core/engineer/agents.ts`, `src/core/engineer/suspension.ts` | the team of engineers: steps, decisions, variants, repairs | wrong or missing reasons |
| `src/core/engineer/trials.ts` | the trials in the simulation after a design | verdicts of the trials |
| `src/core/engineer/explain.ts`, `src/core/engineer/facts.ts` | How it works, read from the finished model | wrong explanation |
| `src/core/brain/lessons.ts` | what earlier trials taught | designs that repeat a mistake |
| `src/core/control/automatic.ts` | the program shifts gears | automatic gearbox |
| `src/app/remake.ts`, `src/app/explaining.ts` | a sentence changes the open machine; opens the explanation | conversation |
| `src/core/ai/technic.ts` | wishbones, solid axle, differentials, steering | running gear |
| `src/core/ai/generators.ts`, `src/core/ai/compose.ts`, `src/core/ai/brickify.ts`, `src/core/ai/kit.ts`, `src/core/ai/build.ts` | plan to bricks | bad models |
| `src/core/manager/intent.ts`, `src/core/manager/mechanics.ts`, `src/core/manager/topics.ts` | AI Manager: understanding and calculating | wrong answers |
| `src/core/manager/needs.ts` | requirements of a project and whether the model meets them | requirements |
| `src/core/library/constructions.ts` | ready constructions and a person's own, as files too | Find, Constructions |
| `src/core/library/modules.ts`, `src/core/library/compat.ts` | assemblies made only of Technic; does one fit this model | Find, Constructions |
| `src/core/parts/technic.ts`, `src/core/parts/card.ts` | what belongs to LEGO Technic; what is known about a part | Parts, card of a part |
| `src/core/brain/brain.ts` | the engineering knowledge base, and notes of one's own | Find, Knowledge |
| `src/core/rebuild/` | a changed version of a finished model: wheelbase, wheels, springs, motor, frame | AI build, Changed copy |
| `src/core/analysis/engineer.ts` | the engineering report | Check |
| `src/core/sets/kinds.ts` | what a set is about, told from its name | Find, Official sets |
| `src/core/model/studio-io.ts` | files of BrickLink Studio | Import |
| `src/core/sets/models.ts` | the digital models of official sets that come with the program | Find, Official sets |
| `src/core/connect/pieces.ts`, `src/core/connect/square.ts`, `src/core/connect/carry.ts` | joints drawn in pieces; small inaccuracies of a file; loose parts that ride along | models from files, World |
| `src/core/model/combine.ts` | pieces of one part in a file become the part | Import |
| `src/core/sets/sets.ts` | official sets, their parts lists, element numbers | Find, Official sets |
| `src/core/instructions/steps.ts` | building order | manual |
| `src/core/pricing/bom.ts` and neighbours | parts list, estimate, Excel, savings | counting, cost |
| `src/core/text.ts` | "1 part", "2 parts" in every message | wrong plural |
| `src/render/engine.ts` | renderer, quality levels, frame loop | speed, light |
| `src/render/bricks.ts` | many bricks in few draw calls | speed, missing bricks |
| `src/world/arena.ts` | world and physics together, camera | driving on the screen |
| `src/world/labroom.ts`, `src/world/labcam.ts`, `src/world/tape.ts` | hall of the laboratory, its cameras, the replay | laboratory on the screen |
| `src/app/studio.ts` | opening, saving, screens | saving, navigation |
| `src/app/storage.ts` | browser storage and desktop bridge | storage |
| `src/app/editor/editor.ts` | tools, selection, dragging | editing |
| `src/app/Home.tsx`, `src/app/Build.tsx`, `src/app/play/Play.tsx`, `src/app/lab/Lab.tsx`, `src/app/manual/Manual.tsx` | the screens | layout |
| `src/app/panels/` | the panels beside the model | layout, controls |
| `src/app/ui/` | dialogs, Find, buttons, menus, curve | layout |
| `src/app/i18n/` | Polish: texts are written in English and looked up on their way to the screen | English text on a Polish screen |
| `electron/main.ts` | window, safety settings, files, updates | desktop program |
| `electron/claude.ts`, `electron/offers.ts` | Claude, BrickLink, Rebrickable | services |
| `public/parts/` | the packed parts database; made by `scripts/build-parts.ts`, do not edit | |
| `public/models/` | the packed digital models of sets; made by `scripts/build-models.ts`, do not edit | |
| `public/sets/` | the packed list of sets; made by `scripts/build-sets.ts`, do not edit | |

## Units, important for every physics test

- A brick is `{ part, color, m }`. `m` has 12 numbers: position `x y z`, then a 3 × 3 turning matrix by rows.
- Model space: LDraw units. 1 unit = 0.04 cm. **Y points down.** A stud is 20 wide, a brick 24 high, a plate 8.
- Physics space: centimetres, grams, seconds. **Y points up.** `(x, y, z)` becomes `(x, -y, -z) * 0.04`.
- Gravity 981 cm/s². 240 steps a second. 1 newton = 100,000 of the physics' force units.

## Data and files

| What | Where |
|---|---|
| Projects in the browser | IndexedDB; keys `p/<id>/project`, `p/<id>/meta`, `p/<id>/h/<time>` |
| Projects in the desktop program | one file per key in the user's program folder; `BRICK_UNIVERSE_DATA` moves it, which the tests use |
| Project file for the user | `.brick` (JSON); also `.ldr`, `.mpd` |
| Settings | key `settings` |
| Keys for services | desktop only, encrypted by the system |

## Handles for tests

`window.__app` = `{ app, engine, editor, lib, model, world, lab }`: state, renderer, editor, parts, model; `world` and `lab` exist while those screens are open. Helpers for the browser are in `tests/e2e/lib.ts` (`home`, `fresh`, `put`, `load`, `go`, `drive`, `simulate`...), for the core in `AI_TESTER/tests/core/help.ts` (`library`, `saved`, `put`, `run`, `clashes`...). Finished example models: `tests/models/*.json`.

## Which change touches what

`cases.json`, field `modules`, connects every source folder with the areas to be tested after a change. `npm run qa -- check` complains when a source file belongs to no entry.
