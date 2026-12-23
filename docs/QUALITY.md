# Quality report, version 1.1.0

Measured on 23 December 2026 on the code that is inside the installer. The measurements come from the independent test package in [AI_TESTER](../AI_TESTER/README.md). Its full report is [AI_TESTER/TEST_RESULTS.md](../AI_TESTER/TEST_RESULTS.md).

## Result

**89 of 100, "not proven".** Of 226 test cases 219 passed, none failed, 1 could not be judged here and 6 were not run. The score cannot go above 89 before somebody has installed the program on a real Windows computer, because that is a critical case.

| Set | Tests | Passed |
|---|---|---|
| Parts, connections, mechanics, AI builder, sets, physics, lab, manual, manager, files | 432 | 432 |
| The tester's own checks of the same areas, without a screen | 160 | 160 |
| Every screen in a browser, used like a person would | 67 | 67 |
| The tester's own checks on the screen, with pictures of all screens and random clicking | 44 | 44 |
| The web edition, with a stand-in for what Claude gives a page | 8 | 8 |
| The desktop program | 5 | 5 |
| Security and source code | 8 | 8 |
| Speed, memory, leaks | 9 | 8, and 1 not judged: frame rate, because there is no graphics card here |

`npm run qa -- full` repeats all of it.

In the full run three of the tester's checks failed at first. All three were out of date, not faults of the program:

- AIC-05 did not expect the questions that the program now asks before it builds.
- IOX-06 pressed a button by a name that several buttons now share.
- SEC-14 did not know the web pages from which the sizes of real vehicles were taken. They are links a person can open; the program does not load them by itself.

The checks were corrected and passed. The program itself was not changed after the full run.

## Repaired since 1.0.2

Fifteen faults, BUG-020 to BUG-034. Most of them came in with the new functions and were found before the release. Each was tested again after its repair.

| | Fault |
|---|---|
| Critical | A whole model hung in the air without moving |
| High | Arms passed through their own machine |
| High | Robots and excavators could not be steered |
| High | Trucks with a swinging driven axle were four times too slow |
| High | A rolling model hopped on the lab floor far from the centre |
| High | In a collision of two models the energy did not fit the speed |
| High | "Niezależne zawieszenie" was read as its opposite |
| Medium | The upper part of robot, mech and tank hit the lower part when it turned |
| Medium | In the load test the plate slid off a pitched roof; loose parts dipped through the floor; left and right were swapped in reports |
| Medium | A button was covered in a small window; 238 of 2,829 older sets with letters or points in their number were not found |
| Low | Polish texts did not fit in a small window; a set number typed among the constructions led nowhere |

The details, with steps to repeat them, are in `AI_TESTER/bugs/`.

## Speed

The test computer has **no graphics card**. The processor draws every picture, so frame rates measured here say nothing about a normal computer and are not judged.

| Measurement | Result |
|---|---|
| Start until the first page can be used, in a browser | 0.6 s |
| Physics alone, against real time | from 1.6 times faster (off-road vehicle with independent suspension, 20 moving bodies) to 26 times faster (house) |
| Frame rate with a graphics card | **not measured** |

| Project | Paint all | Save | Open | Memory of the page |
|---|---|---|---|---|
| 150 parts | 10 ms | 0.1 s | 0.2 s | 24 MB |
| 982 parts | 32 ms | 0.3 s | 0.3 s | 28 MB |
| 10,802 parts, 4.1 million triangles | 0.6 s | 2 s | 0.7 s | 77 MB |

Six rounds through all screens left the number of shapes in graphics memory unchanged.

## Installer

The installer of 1.1.0 was unpacked and compared: the program code inside it is, byte for byte, the code of the Linux build that passed the five desktop tests. It was **not installed**. The installer is made the same way as that of 1.0.0, which was checked under Wine: it installs, creates both shortcuts and connects `.brick` files; uninstalling removes the program and keeps the projects.

## Not tested

- Installing and starting on real Windows. Under Wine, which imitates Windows, the window of an earlier version stayed black.
- A real graphics card.
- Gamepads and steering wheels.
- Sound, by ear.
- Claude, BrickLink and Rebrickable with a real key.
- The web edition on the live page of claude.ai.
- The case "a look at all screens by eye" (VIS-15) is not signed off. Automatic checks of all screens, in English and Polish, for overlaps, cut text, contrast and broken pictures passed.

## Known problems

- The installer is not signed, so Windows warns about it.
- On a computer without a graphics card the program works, but slowly, and the simulation runs slower than real time.
- Joint strengths, tyre grip, water and wind are estimates. The lab compares designs well, but its numbers are not guarantees for real bricks.
- Universal joints run evenly in the simulation; real ones speed up and slow down a little within each turn.
- The list of official sets ends on 6 September 2022.
- Two build tools, `minimatch` and `tar`, have published security warnings. They are used only to make the installer and are not inside the program.

What is not built yet is in [ROADMAP.md](ROADMAP.md).
