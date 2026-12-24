# Performance and stability tests

```bash
npm run qa -- full --suites perf
```

About four minutes. Close other programs first. With a real graphics card put `GPU=1` in front (`$env:GPU=1` in PowerShell).

## What is measured

| Case | What | How |
|---|---|---|
| PRF-01 | Physics alone: speed against real time, mean, 99th percentile and worst step | `scripts/perf-core.mts`: each example model drives for 4 simulated seconds, no drawing; always three times, and the middle one counts for each model |
| PRF-02 | Start until the first page can be used | empty browser cache |
| PRF-03, 04, 05 | Small (150), medium (about 1,000) and large (more than 10,000 parts) project: show, select all, paint, undo, move, save, open, memory, draw calls, triangles | the real program, camera turning; opening is the middle of three tries, each begun when the start of the program is over; saving too, each time after a real change and after the pictures of that change |
| PRF-06 | FPS, p50, p95, p99, worst frame, spikes, while building and while driving | counts only with a graphics card |
| PRF-07 | Leaks: six rounds through World, Test lab, Manual, Build, Home | growth of memory, shapes and textures per round after two warm-up rounds |
| PRF-08 | Errors during all of this | console and page errors |
| PRF-09 | Slower than before? | against `baseline/perf.json` of the same machine; what looks slower is measured a second time and counts only if it is slower again. Both numbers are in the report |
| PRF-10, 11 | Developer tests for 10,000 parts and for memory | `tests/e2e/heavy.spec.ts` |
| STB-01, 02, 03 | A minute of random clicks and keys per screen | `tests/ui/monkey.spec.ts` |

Also recorded: processor use of page, browser and graphics process, share of time in the program's own code, memory of all processes, name of the graphics card.

- **CPU** is the processor time of each browser process divided by the real time. 100 % is one full core.
- **GPU load** in percent is not available to a web page. The name of the card, draw calls, triangles and the time of the graphics process are. With an NVIDIA card, run `nvidia-smi dmon` beside the test and add the numbers as a note.
- **Spike**: a frame that takes more than three times the median and at least 25 ms longer.
- **Worst step**: physics runs 240 steps a second. A step above 16 ms is lost time in a frame; above 60 ms it is felt as a jerk.

## Limits

They are in `config/budgets.json`: `any` for every computer, `gpu` for frame rates, `regression.factor` for PRF-09. A limit is changed only with a reason in the file's history or beside it.

## Reading the result

`TEST_RESULTS.md`, section Performance, holds the tables and a list "What would help". The script derives it from the numbers: many small draw calls, too many triangles, own code in every frame, slow opening, memory, slow or uneven physics. Follow it with a profile before you name a cause:

- Program: `npm run dev`, browser tools, Performance, record while turning the model.
- Physics: `node --cpu-prof --cpu-prof-dir=AI_TESTER/results/raw AI_TESTER/scripts/perf-core.mts`, then open the file in the browser tools.

Put the function and the share of time you saw into the bug.

## Store new numbers

Only after an accepted change of speed:

```bash
node AI_TESTER/scripts/perf.mjs --baseline
```
