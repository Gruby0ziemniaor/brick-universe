# AI_TESTER

A complete, independent package with which a separate AI agent (or a person) tests **Brick Universe**: it runs the real program, finds bugs, registers them, hands them to the developer, and tests every repair again.

**You are the tester agent? Read [AGENT_INSTRUCTIONS.md](AGENT_INSTRUCTIONS.md) first.** It is all you need; no one has to explain anything to you.

## Start in five commands

Run them in the project folder (the one that holds `package.json`).

```bash
npm ci
```

```bash
npx playwright install chromium
```

```bash
npm run qa -- doctor
```

```bash
npm run qa -- full
```

```bash
npm run qa -- check
```

`doctor` says what this computer can and cannot test. `full` runs everything (about 35 minutes on 4 processor cores without a graphics card) and writes [TEST_RESULTS.md](TEST_RESULTS.md). `check` proves that documents, cases, tests and source still fit together.

## What is in here

| File | What for |
|---|---|
| [AGENT_INSTRUCTIONS.md](AGENT_INSTRUCTIONS.md) | Role, rules and working order of the tester agent |
| [PROJECT_MAP.md](PROJECT_MAP.md) | How the program is built, which file does what |
| [TEST_PLAN.md](TEST_PLAN.md) | What is tested, in which order, when it is good enough |
| [TEST_CASES.md](TEST_CASES.md) | Every case with steps and expected result (made from `cases.json`) |
| [RUN_TESTS.md](RUN_TESTS.md) | All commands, suites, single tests, problems and their solutions |
| [PERFORMANCE_TESTS.md](PERFORMANCE_TESTS.md) | What is measured, how, and the limits |
| [SECURITY_CHECKLIST.md](SECURITY_CHECKLIST.md) | Security checks and what proves each one |
| [BUG_REPORT_TEMPLATE.md](BUG_REPORT_TEMPLATE.md) | How a bug is written down and followed |
| [TEST_RESULTS.md](TEST_RESULTS.md) | Latest report, score and history (made by the scripts) |
| [bugs/BUGS.md](bugs/BUGS.md), [bugs/HANDOFF.md](bugs/HANDOFF.md) | All bugs; the open ones as a work order for the developer |
| `cases.json` | The cases, their tests, and which source folder touches which area |
| `config/` | Settings of Vitest and Playwright, and `config/budgets.json` with the speed limits |
| `scripts/` | `scripts/qa.mjs` (the one command), measuring, security, report, server, consistency check |
| `tests/core/` | The tester's own tests of physics, mechanics, vehicles, files, AI, laboratory |
| `tests/ui/` | The tester's own tests in a real browser: functions, visual, security, random use |
| `baseline/` | Approved pictures and stored speed numbers |
| `history/` | Reports kept for comparison, for example 1.0.1 before the repairs |
| `results/` | Raw results, screenshots, state of all runs |

## The closed cycle

```text
developer AI ──> program ──> AI_TESTER/ ──> tester AI ──> report + bugs/HANDOFF.md
     ^                                                              │
     └── repairs, "bug fixed" <─────────────────────────────────────┘
                 │
                 └──> tester: qa cycle (or qa watch does it by itself)
                        1. runs the cases of every open bug again
                        2. runs everything the change can have touched, and all critical cases
                        3. bug becomes "verified" or "reopened"; the report is written again
```

The tester does not repair anything, and the developer cannot close a bug. Only an executed test can.

## Po polsku, w skrócie

- Daj drugiemu agentowi AI dostęp do folderu projektu i napisz: **„Przeczytaj AI_TESTER/AGENT_INSTRUCTIONS.md i wykonaj pełny test.”**
- Agent uruchomi program, wykona testy, zrobi zrzuty ekranu, zapisze błędy i ocenę w `TEST_RESULTS.md`.
- Listę do naprawy dla AI-programisty znajdziesz w `bugs/HANDOFF.md`.
- Po poprawkach polecenie `npm run qa -- cycle` samo sprawdza naprawione funkcje i robi testy regresji. `npm run qa -- watch` robi to po każdej zmianie kodu, bez przypominania.
