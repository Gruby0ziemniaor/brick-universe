# Running the tests

All commands are run in the project folder, the one with `package.json`.

## 1. Prepare

```bash
npm ci
```

```bash
npx playwright install chromium
```

Skip the second command where a matching Chromium is already installed. On Linux, the desktop tests also need a screen or `xvfb-run`.

```bash
npm run qa -- doctor
```

## 2. Work on your own copy (recommended)

```bash
npm run qa -- copy ../brick-universe-test
```

Go into the new folder, run `npm ci` there, and test there. Nothing you do can then touch the developer's folder.

## 3. Start the program yourself

| What | Command |
|---|---|
| Developer version, address is printed | `npm run dev` |
| Finished build in a browser at `http://localhost:4173/` | `npm run build`, then `node AI_TESTER/scripts/serve.mjs dist 4173` |
| Desktop program | `npm run desktop` |

## 4. Test commands

| Command | Does | Time* |
|---|---|---|
| `npm run qa -- quick` | types, security, all core tests | 5 min |
| `npm run qa -- full` | everything | 25 min |
| `npm run qa -- full --suites core,ui` | only these suites | |
| `npm run qa -- run PHY-03 library` | single cases or whole areas | |
| `npm run qa -- manual VIS-15 passed --note "..." --evidence file` | records a case done by hand | |
| `npm run qa -- bug new <draft>` / `bug list` / `bug fixed <BUG> --note "..."` | bugs | |
| `npm run qa -- retest BUG-001` | cases of a bug again; without a name: of all open bugs | |
| `npm run qa -- regress` | areas touched by the last change, and all critical cases | |
| `npm run qa -- cycle` | retest and regress: **after every repair** | |
| `npm run qa -- watch` | a cycle by itself after every change; `--once` ends after the first | |
| `npm run qa -- baseline` | approves the present pictures; look at them first | |
| `npm run qa -- report` | writes the report again | |
| `npm run qa -- check` | do documents, cases, tests and source fit together? | |

\* 4 processor cores, no graphics card.

The browser tests use the build of the **present** source; the command builds it when needed. End code 0 = everything passed, 1 = something failed, 2 = wrong use or a build error. So the commands also work in an automatic pipeline.

## 5. Suites

| Suite | Tests | Direct command |
|---|---|---|
| types | program and tester's tests | `npm run typecheck` |
| security | source and settings | `node AI_TESTER/scripts/security.mjs` |
| unit | developer, core | `npm test` |
| core | tester, core | `npx vitest run -c AI_TESTER/config/vitest.config.ts` |
| ui | tester, browser | `npx playwright test -c AI_TESTER/config/playwright.config.ts --trace off` |
| e2e | developer, browser | `npm run e2e` |
| web | web edition | `npm run build:web`, then `npm run e2e:web` |
| desktop | Electron program | `npm run e2e:desktop` |
| perf | measurements | `node AI_TESTER/scripts/perf.mjs` |

Only runs through `npm run qa` appear in the report. Direct commands are for looking closer.

## 6. Switches

| Switch | Meaning |
|---|---|
| `GPU=1` | use the real graphics card; needed for PRF-06 |
| `WORKERS=1` | browser tests one after the other, for slow computers |
| `--app <file>` | `full --suites desktop --app release/linux-unpacked/brick-universe` tests a packaged program |

In PowerShell: `$env:GPU=1; npm run qa -- full`.

## 7. Where results are

| File | Content |
|---|---|
| `AI_TESTER/TEST_RESULTS.md` | the report |
| `AI_TESTER/bugs/HANDOFF.md` | work order for the developer |
| `AI_TESTER/results/state.json` | last result of every test, with time and source |
| `AI_TESTER/results/raw/` | original output of each suite |
| `AI_TESTER/results/files/` | pictures of failed browser tests |
| `AI_TESTER/results/screens/` | every screen, two themes, three sizes |
| `AI_TESTER/results/drafts/` | drafts of bug reports |

## 8. Problems

| Problem | Solution |
|---|---|
| `Port 4173 is used by another program` | end the old server; the tests never test a foreign build |
| Browser is missing | `npx playwright install chromium` |
| All browser tests are slow or run out of time | `WORKERS=1`; close other programs |
| `xvfb-run` is missing (Linux) | `apt-get install xvfb`; until then the desktop tests are blocked |
| `FAILED EARLIER, PASSED NOW, NEVER REGISTERED` | a test that comes and goes: run the case three times with `npm run qa -- run <case>`; one more failure means a real bug, register it |
| A picture test fails after a wanted change of design | look at the difference in `results/files/`, then `npm run qa -- baseline` |
| A test passes alone and fails in the full run | that is a bug: in the test or in the program. Do not run it again until it passes; find out |
| `npm audit` gives no answer | no network: SEC-15 is blocked, not passed |
| The run was interrupted | finished suites are kept; run the missing ones with `--suites` |

## 9. A new test

1. Core: `AI_TESTER/tests/core/<topic>.test.ts`. Browser: `AI_TESTER/tests/ui/<topic>.spec.ts`. The title begins with the case number: `[PHY-11] ...`.
2. Add the case to `AI_TESTER/cases.json` with steps, expected result and priority.
3. `npm run qa -- run PHY-11`, then `npm run qa -- check`.
