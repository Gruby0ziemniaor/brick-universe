# Brick Universe

A desktop program for building with real brick parts, by hand or from a description, and for finding out whether the result works: drive it, lift with it, crash it, print its manual and see what it costs.

Brick Universe is an independent program. LEGO® is a trademark of the LEGO Group, which does not sponsor, authorise or endorse it. That is why the program has its own name.

## Install on Windows

1. Run `Brick-Universe-Setup-1.0.2.exe`.
2. The installer is not signed, so Windows may show "Windows protected your PC". Choose **More info**, then **Run anyway**.
3. Choose the folder. Shortcuts appear on the desktop and in the Start menu, and `.brick` files open with the program.

To update, run a newer installer over the old one. Projects are kept, also when the program is uninstalled.

You need 64-bit Windows 10 or 11, a graphics card with WebGL 2, and about 400 MB of disk space. No internet connection is needed, except for the two optional services below.

## Web edition

The same program also runs as a private page in Claude, with nothing to install. Projects stay in the browser that made them. Exported projects end in `.brick.json` and LDraw models in `.ldr.txt`, and the program opens both. Claude, BrickLink and Rebrickable keys work only in the desktop program.

## What it does

| Screen | What you can do |
|---|---|
| **Projects** | Create, open, rename, duplicate, delete with undo, sort into folders, import and export, go back to earlier versions, continue an unfinished AI build |
| **Build** | Search 14,073 parts, place them with snapping at real studs, holes, axles and pins, rotate, paint, copy, group, mirror, measure, undo |
| **AI build** | Describe a model in English or Polish. It plans, builds and checks in the background with previews, and can be cancelled |
| **World** | Drive, dig, lift and float in one open world with nine places. Keys, mouse, on-screen levers and gamepads |
| **Test lab** | Thirteen tests, from a drop to a giant wave, with broken joints, weak points, forces and a curve |
| **Manual** | Step-by-step instructions, parts list, cost, savings. Saves PDF, Excel, CSV and a BrickLink wanted list |
| **Manager** | A chat that uses the program's own tools: status, checks, repairs, mechanics, tests, prices |

## Optional services

Both need your own key, entered in **Settings**. Keys are encrypted by Windows and never leave the main process.

- **Claude** gives the AI builder and the manager freer language. Without it, both work offline with built-in rules.
- **BrickLink and Rebrickable** give current offers and part facts. Without them, every price is an estimate and is marked as one.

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
