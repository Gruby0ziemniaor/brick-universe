# To the developer AI

> Written by `npm run qa`. This is everything you need for the next round of repairs.

Version 1.4.0. 7 open bug(s), the most important first.

Rules of the round:

1. Repair the cause, not the test. A test may only be changed when it is wrong; say why in the note.
2. After each repair: `npm run qa -- bug fixed BUG-xxx --note "what was changed"`.
3. The tester then runs `npm run qa -- cycle` (or `npm run qa -- watch` is already running and does it by itself). Only an executed test turns a bug into "verified"; a bug that still fails is "reopened".
4. The round is over when the cycle ends without a failed test and this list is empty.

## BUG-060 (Critical, fixed): Cars lose more than half of their motor's force in the simulation

The gears of a train hold its shafts together. For cars on springs the simulation did not recognise the wheels (it looked at the lighter side of the joint, which is the hub and not the wheel) and held them as hard as bare shafts. This worked as a brake. On a slope of 20 degrees the motor of an off-road car gave 5.2 N·cm where 2.6 are needed, and a truck with a swinging rear axle and rear drive slid back on a slope of 10 degrees that it climbs in reality. All versions with springs have it.

- Reproduce: `npm run qa -- run VEH-09`
- Expected: Nearly all of the motor's work lifts the truck, because the simulation has no other losses on asphalt.
- Look at: `src/core/sim/simulation.ts:1288`
- Suggestion: Hold wheels to each other with a torque that only passes from one output to another, and leave wheels that may turn as they like alone.

## BUG-058 (High, fixed): The turning circle in the report of the engineers is far smaller than the one the car drives

The chassis engineer calculated the turning circle with 30 degrees on the inner wheel, as if both front wheels stood at that angle. On the finished car they stand at 28 and 19 degrees, and with four-wheel steering the rear wheels turn only 12 to 14 degrees, so the circle is not halved. The same texts named a toothed rack that is not in the car (two cranks push a beam), and said that the wheels do not turn at all when the springs are pressed in (they turn by up to 1.5 degrees). A tractor was said to have axles 0 cm apart, because its small front wheels hang 14 LDU higher and were not counted.

- Reproduce: `npm run qa -- run ENG-08`
- Expected: The calculated circle belongs to the angles of the wheels, and the report also gives the measured one.
- Look at: `src/core/engineer/agents.ts:341`, `src/core/engineer/explain.ts:364`, `src/core/engineer/facts.ts:168`
- Suggestion: Calculate the angles of both wheels from the linkage, name the parts that are there, and measure the circle in the steering trial.

## BUG-059 (High, fixed): A truck with four axles is built with two, and nothing says so

Only the number three was understood as a wish for more axles. With four axles, or 8x8, the truck got two and the list of limits stayed empty. A wish for a long wheelbase was passed over in the same way.

- Reproduce: `npm run qa -- run ENG-11`
- Expected: The truck gets three axles, the most that is tested, and the program says so.
- Look at: `src/core/ai/technicplan.ts:162`, `src/core/ai/wishes.ts:167`
- Suggestion: Build the nearest tested number of axles and name what was asked for and is not built.

## BUG-061 (High, fixed): Trucks with rear drive are said to run at 0 cm/s, and swinging axles to hold on slopes that are too steep

On a stiff axle the report took the speed of the wheel beside the differential, which is zero on a straight road, and not beside the frame. It then wrote of an endless number of turns of the motor and 0 cm/s, and gave every pair of gears the same points. For all trucks and tractors it also left out that the drive shaft tilts a swinging axle and takes weight off one wheel, so the named slope was up to 12 degrees too steep.

- Reproduce: `npm run qa -- run ENG-15`
- Expected: About 39 cm/s, 4.2 turns of the motor for one of the wheels, and a slope that the truck climbs.
- Look at: `src/core/engineer/facts.ts:93`, `src/core/engineer/agents.ts:107`
- Suggestion: Take the speed of a wheel against the part that turns least with it, and count the weight that the shaft moves from one wheel to the other.

## BUG-056 (Medium, fixed): At full steering lock the towball pin of the steering link goes into the frame

In every Technic car with double wishbones, since version 1.1.0, the inner ball of the tie rod sat beside the corner of the 7 x 5 frame. When the link moved sideways to full lock, the pin passed through the edge of the frame, by about 2 LDU (0.8 mm) in depth and 872 LDU³ in volume. Links that form a closed chain are not stopped by the frame in the simulation, so the car drove as if nothing were in the way. A builder would feel the steering stop early.

- Reproduce: `npm run qa -- run ENG-02`
- Expected: Nothing touches the frame between one end of the steering and the other.
- Look at: `src/core/ai/technic.ts:16`
- Suggestion: Move the inner balls out and in front of the frame. With 80 LDU to the side and 100 LDU forward the tie rod of 100 LDU fits exactly (triangle 3-4-5).

## BUG-057 (Medium, fixed): Some Polish sentences are half English, and the check of the translations did not see it

A text without an entry of its own is put together from the entries of its pieces. The check of the translations only looked whether anything had changed, so a text like "Radius z about 43 cm" counted as translated. Eight such texts belong to the new engineers, five others were in 1.3.0 already: the buttons Open the original and Open the report, Motor mounts, Parts of piston engines, and the name of the motor mount. In reports of several lines a short rule could also take two lines at once.

- Reproduce: `npm run qa -- run ENG-12`
- Expected: No English word is left.
- Look at: `scripts/i18n.ts:270`, `src/app/i18n/i18n.ts:100`
- Suggestion: Let the check look for English words in the finished Polish text, add the missing entries, and do not let a rule run over the end of a line.

## BUG-062 (Medium, fixed): Springs that let the car get stuck on the bumps win the comparison

When two sets of springs drive over the same bumps, only shaking, leaning and the stroke counted. A supercar that got 32 cm far was shaken less than one that got 80 cm far, and its springs were chosen as the better ones.

- Reproduce: `npm run qa -- run ENG-08`
- Expected: Springs with which the car hardly gets forward do not win.
- Look at: `src/core/engineer/develop.ts:290`
- Suggestion: Take points off for distance that is missing against the best run.

