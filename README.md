# Brick Universe

A desktop program for building with real brick parts, by hand or from a description, and for finding out whether the result works: drive it, take it apart, crash it, print its manual and see what it costs. The program speaks Polish and English.

**Po polsku:** krótki przewodnik jest w [docs/PRZEWODNIK.md](docs/PRZEWODNIK.md).

Brick Universe is an independent program. LEGO® is a trademark of the LEGO Group, which does not sponsor, authorise or endorse it. That is why the program has its own name.

## Install on Windows

1. Run `Brick-Universe-Setup-1.4.0.exe`.
2. The installer is not signed, so Windows may show "Windows protected your PC". Choose **More info**, then **Run anyway**.
3. Choose the folder. Shortcuts appear on the desktop and in the Start menu, and `.brick` files open with the program.

To update, run a newer installer over the old one. Projects are kept, also when the program is uninstalled.

You need 64-bit Windows 10 or 11, a graphics card with WebGL 2, and about 500 MB of disk space. No internet connection is needed, except for the optional services below.

## Web edition

The same program also runs as a private page in Claude, with nothing to install. Projects stay in the browser that made them. Exported projects end in `.brick.json` and LDraw models in `.ldr.txt`, and the program opens both. Claude, BrickLink and Rebrickable keys work only in the desktop program.

## What it does

| Screen | What you can do |
|---|---|
| **Projects** | Create, open, rename, duplicate, delete with undo, sort into folders, import and export, go back to earlier versions, continue an unfinished AI build |
| **Build** | Search 22,634 parts, place them with snapping at real studs, holes, axles and pins, rotate, paint, copy, mirror, line up, measure, undo. The panel shows what fits on a part and what could replace it. Groups work as layers |
| **LEGO TECHNIC ONLY** | A mode in which no brick or plate gets into the model, from the library, by hand or from the AI. The AI joins tested systems of Technic parts into cars, trucks, tractors, diggers, cranes, loaders, forklifts, tanks, robots, bridges, towers and production lines |
| **Team of engineers** | Compares designs, tries them out in the simulation, improves what fails, and gives the reasons for its decisions. A conversation in Polish or English changes the open machine; every version is kept. Three modes: Creative, Engineering, Extreme detail. **How it works** explains the machine in plain words or with numbers |
| **Disassemble** | One button takes a model apart into named assemblies, all at once or step by step, and puts it back together. An assembly can be looked at alone, exchanged or saved |
| **Engineering report** | Follows shafts and gears, presses the suspension down, turns the steering, and says what is in order and what is not |
| **Changed copy** | Describe a change: the original stays, a second version is made, and both are compared |
| **AI build** | Describe a model in Polish or English, with its drive, suspension, size and colours. It asks when the main choice is open, plans, builds and checks in the background, says what it cannot do, and can be cancelled |
| **Find** | 29,001 official sets, 21,435 of them with a parts list and 181 Technic sets with a finished digital model that opens whole, searched by number, name, year, kind or element number, 35 real vehicles with sourced dimensions, and constructions to use again: chassis, suspensions, gears and your own |
| **World** | Drive, dig, lift and float in one open world with nine places. Watch the shock absorbers and motors while driving. Keys, mouse, on-screen levers and gamepads |
| **Test lab** | A test hall and an outdoor track with sixteen tests: a wall at the end of a run-up of 5 to 50 m, a flood that fills the whole hall, wind, earthquake, suspension track and more. Seven cameras, a replay, a report and a comparison of two tests |
| **Check** | Overlaps, loose parts, strength, weight on each wheel, symmetry, requirements you set, and improvements shown beside the original, which change nothing until you accept them |
| **Manual** | Step-by-step instructions, parts list, cost, savings. Saves PDF, Excel, CSV and a BrickLink wanted list |
| **Manager** | A chat in Polish or English that uses the program's own tools: status, checks, repairs, mechanics, tests, prices, sets, constructions |

### What is real and what is not

- Every part comes from the LDraw parts library. A part that is not in it is never shown as one that is.
- For 181 official Technic sets the program has finished digital models, 278 in all, from the LDraw Official Model Repository. Builders made them after the instructions; they are not files of the LEGO Group. How many parts of the set are in each one was counted and stands beside it: 10 are complete, 143 have at least 95 %. Hoses, cables and stickers are missing. 42173 has no such model.
- For every other set the program knows **which parts** it has, not **how they are joined**, and it shows no finished model. A model "of that vehicle" is the program's own design, and it says so.
- The list of sets is that of 23 December 2026. The part library is that of LDraw of 29 November 2026. About 2 % of the pieces in sets of more than 200 parts are still not in it. The program counts and names them, and never puts another part in their place. The Windows program can look up sets that came later with your own Rebrickable key.

## Optional services

All need your own key, entered in **Settings**. Keys are encrypted by Windows and never leave the main process.

- **Claude** gives the AI builder and the manager freer language. Without it, both work offline with built-in rules in Polish and English.
- **BrickLink and Rebrickable** give current offers, part facts and newer sets. Without them, every price is an estimate and is marked as one.

## Work on the code

Node 22 or newer.

```bash
npm install
```
```bash
npm run dev
```
```bash
npm run typecheck && npm test && npm run e2e
```
```bash
npm run e2e:desktop
```
```bash
npm run build:web && npm run e2e:web
```
```bash
npm run dist:win
```

`npm run qa -- full` runs the independent tester package in [AI_TESTER](AI_TESTER/README.md): it uses the real program, registers bugs and tests every repair again. A second AI agent can work with it alone.

`dist:win` needs Windows, or Linux with Wine. More in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), what is left in [docs/ROADMAP.md](docs/ROADMAP.md), test results in [docs/QUALITY.md](docs/QUALITY.md), sources and licences in [LICENSES.md](LICENSES.md).
