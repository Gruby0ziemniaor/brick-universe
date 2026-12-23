# Test plan

## Goal

Find out whether Brick Universe can be given to users, and what has to be repaired first. The answer is calculated from executed tests, see "Score" below.

## What is tested

| Area                                 | Questions                                                               | Cases               |
| ------------------------------------ | ----------------------------------------------------------------------- | ------------------- |
| Menu, projects                       | Does every button answer? Is anything ever lost?                        | `MNU`, `PRJ`        |
| Library, editor, snapping            | Are parts real, is the search good, does a brick sit where it is shown? | `LIB`, `EDT`, `SNP` |
| AI construction, AI Manager          | Are models sound and honest? Are answers true?                          | `AIC`, `MAN`        |
| Physics                              | Gravity, contacts, piles, collisions, resting, floating parts, strength | `PHY`               |
| Mechanics                            | Gear ratio and direction, locked gears, joints, shock absorbers         | `MEC`, `SUS`        |
| Vehicles, world                      | Drive, steer, stop, go straight; places, cameras, water, gravel         | `VEH`, `WLD`        |
| Destruction laboratory               | Are the sixteen tests plausible and repeatable?                         | `LAB`               |
| Sets, vehicles, constructions        | Is what is shown really documented? Is nothing made up?                 | `SFC`               |
| Files, manual, cost                  | Does everything come back? Is every part counted once?                  | `IOX`, `INS`, `CNT` |
| Settings, visual                     | Is anything covered, cut off, unreadable, broken?                       | `SET`, `VIS`        |
| Language                             | Is every text in Polish, and does it fit?                               | `LNG`               |
| Performance, stability               | Speed, memory, leaks, jerks, random use                                 | `PRF`, `STB`        |
| Security                             | Hostile files, network, page policy, secrets, libraries                 | `SEC`               |
| Desktop program, web edition, source | Closing, files, installing; types                                       | `DSK`, `WEB`, `TSC` |

Each area has normal and unusual cases. The complete list is [TEST_CASES.md](TEST_CASES.md).

## Levels

1. **Core tests** (`unit`, `core`): the logic without a screen. Fast and exact. Physics is compared with formulas (free fall, momentum, spring rate, gear ratio), not with "looks right".
2. **Browser tests** (`ui`, `e2e`, `web`): the finished build in a real Chromium, operated with mouse and keyboard.
3. **Desktop tests** (`desktop`): the Electron program itself; with `--app <file>` the packaged one.
4. **Measurements** (`perf`) and **static checks** (`security`, `types`).
5. **By hand**: what no script can judge or what needs special equipment.

`unit`, `e2e`, `web` and `desktop` were written by the developer; `core`, `ui`, `perf` and `security` by the tester, without looking at how the developer tested. The first run showed why both are needed: all developer tests passed while the tester's found real bugs.

## Order and when to stop

1. `types`, `security`, `unit`, `core`: if a **critical** case fails here, register it and tell the developer at once; the rest can wait.
2. `ui`, `e2e`, `web`, `desktop`.
3. `perf`, alone, so that nothing else uses the processor.
4. By hand, pictures first.

## After changes

| Situation                                        | Command                                                       |
| ------------------------------------------------ | ------------------------------------------------------------- |
| One bug repaired                                 | `npm run qa -- retest BUG-001`                                |
| Any change of the source                         | `npm run qa -- cycle`, or leave `npm run qa -- watch` running |
| Before a release, new libraries, new build tools | `npm run qa -- full`                                          |

Which areas belong to which source folder is written in `cases.json` under `modules`. A changed file that is not in the list causes everything to be tested.

## When a result counts

A result belongs to the exact source it was made with (a fingerprint of all source files). After any change, older results count as **untested** until the tests ran again. The program is built from the present source before browser tests.

## Score

1. Weights: critical 8, high 4, medium 2, low 1. Quality = passed points / points of all cases that ran.
2. Each open bug costs extra: Critical 15, High 5, Medium 2, Low 0.5. A failed case without a registered bug costs as much as a bug of its priority.
3. Limits: never above the coverage while that is below 80 %; at most 89 while a critical case is untested or blocked; at most 59 while a critical case fails or a critical bug is open.
4. Untested and blocked cases lower the coverage, which is shown beside the score.

**Production-ready** = every critical case passed, no open Critical or High bug, coverage and score at least 90. The formula is in `scripts/report.mjs`, function `score`.

## Known limits of the environment

- Without a graphics card, Chromium draws in software. Functions and pictures can be tested, **frame rates cannot**: `PRF-06` is then blocked.
- Installing on Windows (`DSK-04`) needs Windows. Wine or a cross-built installer proves nothing about it.
- Sound, gamepad and services with real keys need a person.
- Physics uses the real numbers of the program, but no plastic model was built and measured. "Correct" means: agrees with the formula or the published data.
