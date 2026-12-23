# Quality report, version 1.0.2

Measured on 23 December 2026 on the code that is inside the installer. The measurements come from the independent test package in [AI_TESTER](../AI_TESTER/README.md). Its full report is [AI_TESTER/TEST_RESULTS.md](../AI_TESTER/TEST_RESULTS.md).

## Result

**89 of 100, "not proven".** Of 169 test cases 162 passed, none failed, 1 could not be judged here and 6 were not run. The score cannot go above 89 before somebody has installed the program on a real Windows computer, because that is a critical case.

Version 1.0.1 had 56 of 100 in the same test: 145 cases passed, 17 failed.

| Set | Tests | Passed |
|---|---|---|
| Parts, connections, mechanics, AI builder, physics, lab, manual, manager, files | 207 | 207 |
| The tester's own checks of the same areas, without a screen | 115 | 115 |
| Every screen in a browser, used like a person would | 44 | 44 |
| The tester's own checks on the screen, with pictures of all screens and random clicking | 40 | 40 |
| The web edition, with a stand-in for what Claude gives a page | 8 | 8 |
| The desktop program | 5 | 5 |
| Security and source code | 8 | 8 |
| Speed, memory, leaks | 9 | 8, and 1 not judged: frame rate, because there is no graphics card here |

`npm run qa -- full` repeats all of it.

## Repaired since 1.0.1

The new test package found 17 faults in 1.0.1 that the earlier tests had missed. All are repaired, and each was tested again after its repair.

| | Fault |
|---|---|
| High | The supercar spun round when driving backwards |
| High | Damage was checked up to 17 times a second while a machine only stood or walked |
| High | Shock absorbers kept swinging instead of coming to rest |
| High | A tiny damaged LDraw file could freeze the program |
| High | The supercar lost parts while driving |
| Medium | Models trembled at rest; bricks in a pile sank into each other |
| Medium | Unusual colours were lost when importing; the search put the wrong part first |
| Low | Weights 5 to 26 % too high; loose pins turned stiffly; the endurance test gave a wrong verdict |
| Low | Weak contrast, a picture over a project name, a cut line of text, an invisible Import button in the light theme, "1 parts" |

The repeated tests rejected one repair, which then had to be done again. They also caught two new faults that the repairs had caused: a car lost two studs in a hard bend, and the steering reacted late on slow computers. Both are repaired and tested again as well, so the bug list has 19 entries.

The details, with steps to repeat them, are in `AI_TESTER/bugs/`.

## Speed

The test computer has **no graphics card**. The processor draws every picture, so frame rates measured here say nothing about a normal computer and are not judged.

| Measurement | Result |
|---|---|
| Start until the first page can be used, in a browser | 0.6 s |
| Physics alone, against real time | from 2.5 times faster (crane) to 14 times faster (house) |
| Frame rate with a graphics card | **not measured** |

| Project | Paint all | Save | Open | Memory of the page |
|---|---|---|---|---|
| 150 parts | 9 ms | 0.2 s | 0.5 s | 24 MB |
| 982 parts | 76 ms | 0.4 s | 0.4 s | 28 MB |
| 10,802 parts, 4.1 million triangles | 0.5 s | 2.5 s | 1 s | 77 MB |

Six rounds through all screens left the number of shapes and pictures in graphics memory unchanged.

## Installer

The installer of 1.0.2 was unpacked and compared: the program code inside it is, byte for byte, the code of the Linux build that passed the five desktop tests. It was **not installed**. The installer is made the same way as that of 1.0.0, which was checked under Wine: it installs, creates both shortcuts and connects `.brick` files; uninstalling removes the program and keeps the projects.

## Not tested

- Installing and starting on real Windows. Under Wine, which imitates Windows, the window of an earlier version stayed black.
- A real graphics card.
- Gamepads and steering wheels.
- Sound, by ear.
- Claude, BrickLink and Rebrickable with a real key.
- The web edition on the live page of claude.ai.
- The case "a look at all screens by eye" (VIS-15) is not signed off. Automatic checks of all screens for overlaps, cut text, contrast and broken pictures passed.

## Known problems

- The installer is not signed, so Windows warns about it.
- On a computer without a graphics card the program works, but slowly, and the simulation runs slower than real time.
- The robot turns on the spot more slowly than in 1.0.1, about 17 instead of 35 to 40 degrees a second. The more exact physics shows that its six rubber wheels hardly let it turn.
- Joint strengths are estimates. The lab compares designs well, but its numbers are not guarantees for real bricks.
- Three build tools, `minimatch`, `plist` and `tar`, have published security warnings. They are used only to make the installer and are not inside the program.

What is not built yet is in [ROADMAP.md](ROADMAP.md).
