# Architecture

TypeScript, Three.js for drawing, Rapier (WebAssembly) for rigid bodies, React for the interface, Electron for the desktop. The rule that keeps the parts separate: **nothing in `src/core` knows about the screen**, so all of it runs in Node tests and in web workers.

| Folder | System |
|---|---|
| `src/core/parts` | Parts database: file format, search, mechanical roles, weight and solid shape |
| `src/core/connect` | Finds real connections between parts, and snapping |
| `src/core/model`, `src/core/project` | The model with undo, LDraw files, projects with history and atomic saving |
| `src/core/ai` | Text to plan, plan to mechanics and body shape, shape to interlocked bricks |
| `src/core/analysis` | Overlaps, loose parts, stability, joint strength, what breaks under a load |
| `src/core/sim` | Turns a model into bodies, joints, gears and motors, and runs it |
| `src/core/world`, `src/core/lab` | Terrain and scenery, the test rigs |
| `src/core/control` | Channels, key maps, gamepads |
| `src/core/instructions`, `src/core/pricing` | Steps, parts list, prices, savings, Excel |
| `src/core/manager` | Understands a sentence without a network, mechanics formulas, explanations |
| `src/render` | Renderer, instanced bricks with levels of detail, part pictures |
| `src/world` | Draws the world and the lab |
| `src/app` | Screens and panels |
| `electron` | Window, files, encrypted keys, price services, Claude |
| `scripts` | Builds the parts database, the desktop code and the licence list |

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

The load on one wheel in a hard bend, up to 75 percent of the machine's weight, is driving and not a blow. It is not checked.

Strength is calculated in a worker, so the picture does not stop. If the worker fails, the same calculation runs in the window. If it finds no answer, the lab says "Not certain", never "Passed".

## Safety of projects

Saving writes a temporary file, then renames it. Loading validates every field. A damaged file is set aside and the last good version is offered. The window has no access to the system: it runs sandboxed and talks to the main process through a short list of allowed calls.

## Web edition

`npm run build:web` makes `dist-web`, the same program as a page for Claude. What differs is decided by the build mode `web`:

- `src/app/partsource.ts` reads the parts from about fifty JSON packs instead of 383 binary files, because the page host limits the number and the kinds of files.
- `src/app/claudepage.ts` saves files through Claude, which asks the viewer first, and offers to install the page as a program.
- `src/app/storage.ts` keeps projects in IndexedDB. If the browser refuses, work goes on in memory and the user is told to export.

## Adding things

- **A part:** Parts panel, add an LDraw `.dat` file. It is marked as yours and never as verified.
- **A kind of model:** a `kind` in `src/core/ai/plan.ts` and a generator in `generators.ts`.
- **A lab test:** an entry in `src/core/lab/lab.ts`. The screen builds itself from it.
- **A tool for the manager:** an entry in `src/app/manager.ts`. Claude and the offline rules share it.
- **Real hardware:** motors listen to named channels in `src/core/control/control.ts`. A driver would read the same channel values. None exists yet.
