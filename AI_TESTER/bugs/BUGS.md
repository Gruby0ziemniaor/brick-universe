# Bug list

> Written by `npm run qa`. The source is one JSON file per bug in this folder. How to register one: [BUG_REPORT_TEMPLATE.md](../BUG_REPORT_TEMPLATE.md).

45 bugs, 26 open.

## BUG-001

**The red supercar spins round when it reverses without steering**

- Severity: **High**
- Status: **verified**
- Area: vehicles; cases VEH-04
- Found: 2026-12-23 in version 1.0.1 (source `0ea9e999776acfe4`), Linux 6.18.44-fc-v5705

With full power in reverse and no steering, the car turns by up to 160 degrees within two seconds. Forward it stays within 3 degrees. Everybody who drives backward notices it. The steering links weigh 1 to 4 g against a car of 1,740 g, so the solver leaves the joints of the tie rods open by about 2.6 mm and the wheels steer themselves.

Steps:

1. Open the world with the red supercar
2. Hold S for two seconds, touch nothing else
3. Look at the direction of the car

Expected: The car goes straight back, within 15 degrees.

Actual:

```text
drives straight > [VEH-04] red_supercar keeps its direction when nobody steers, also in reverse
AssertionError: degrees off course, reverse: expected 196.1590626012266 to be less than 15
```

Evidence: the output above

Suspected place: `src/core/sim/simulation.ts:490`, `src/core/sim/simulation.ts:226`

Recommended repair: Give very light bodies between heavy ones a share of the total mass (1 to 2 percent), taken from the main body so that the total stays right, with inertia scaled in the same way; and use more solver rounds.

History:

- 2026-12-23 12:27 **open** by tester, version 1.0.1, source `0ea9e999776acfe4`: Found and reproduced.
- 2026-12-23 12:27 **fixed** by developer, version 1.0.2, source `0f4250fc31b61ffc`: Real cause: the steering servo was far too soft (full torque only at 33 degrees), so the ground turned the wheels. A servo is now six times stiffer and never stronger than its motor. Light links also get at least 3 percent of the machine's mass, taken from the main body.
- 2026-12-23 12:31 **verified** by tester, version 1.0.2, source `0f4250fc31b61ffc`: Executed again: VEH-04 passed.

## BUG-002

**Standing machines tremble instead of standing still**

- Severity: **Medium**
- Status: **verified**
- Area: physics; cases PHY-08
- Found: 2026-12-23 in version 1.0.1 (source `0ea9e999776acfe4`), Linux 6.18.44-fc-v5705

Car, excavator, crane, tank and robot bounce by 0.07 to 0.18 cm while nobody touches them. House and warship stand still. It looks nervous on the screen and is the cause of the jerks in the physics.

Steps:

1. Put a finished machine on the floor
2. Wait two seconds, then watch its height for eight seconds

Expected: It stands still: less than 0.05 cm of movement.

Actual:

```text
whole models > [PHY-08] red_supercar stands still for ten seconds: no jitter, no break, no sinking
AssertionError: cm of bouncing up and down: expected 0.175140380859375 to be less than 0.05

whole models > [PHY-08] excavator stands still for ten seconds: no jitter, no break, no sinking
AssertionError: cm of bouncing up and down: expected 0.15926361083984375 to be less than 0.05

whole models > [PHY-08] crane stands still for ten seconds: no jitter, no break, no sinking
AssertionError: cm of bouncing up and down: expected 0.13344097137451172 to be less than 0.05

whole models > [PHY-08] tank stands still for ten seconds: no jitter, no break, no sinking
AssertionError: cm of bouncing up and down: expected 0.0740058422088623 to be less than 0.05

whole models > [PHY-08] robot stands still for ten seconds: no jitter, no break, no sinking
AssertionError: cm of bouncing up and down: expected 0.08939075469970703 to be less than 0.05
```

Evidence: the output above

Suspected place: `src/core/sim/simulation.ts:490`, `src/core/sim/simulation.ts:226`

Recommended repair: The same repair as for the light steering links: no extreme mass ratios, more solver rounds.

History:

- 2026-12-23 12:27 **open** by tester, version 1.0.1, source `0ea9e999776acfe4`: Found and reproduced.
- 2026-12-23 12:27 **fixed** by developer, version 1.0.2, source `0f4250fc31b61ffc`: Light bodies get at least 3 percent of the machine's mass, taken from the main body; 12 solver rounds instead of 8; the inertia grows with the mass.
- 2026-12-23 12:31 **verified** by tester, version 1.0.2, source `0f4250fc31b61ffc`: Executed again: PHY-08 passed.

## BUG-003

**Machines that stand or walk are checked for damage up to 17 times a second**

- Severity: **High**
- Status: **verified**
- Area: performance; cases PRF-01
- Found: 2026-12-23 in version 1.0.1 (source `0ea9e999776acfe4`), Linux 6.18.44-fc-v5705

The trembling of a standing machine and its normal steps are taken for blows, and each one starts a strength check of the whole model (resolveImpacts, findFracture). For the robot that is 17 checks a second with 1.8 to 2 seconds of processor time for every second of its world. In the world the checks run in a second thread, so the picture does not stop, but that thread falls behind; the laboratory and the tests wait for every answer and stand still for 0.1 to 0.5 seconds each time.

Steps:

1. node AI_TESTER/scripts/perf-core.mts
2. Read "checks" and "checkMs": strength checks and their time per second of the world

Expected: At most 400 ms of strength checks in one second, and none for a machine that stands still.

Actual:

```text
[PRF-01] physics keeps up with real time for every example model
red_supercar: strength checks need 449 ms in every second, allowed 400; robot: strength checks need 1849 ms in every second, allowed 400
```

Evidence: the output above

Suspected place: `src/core/sim/simulation.ts:1130`, `src/core/analysis/fracture.ts:23`

Recommended repair: Stop the trembling first. Then check only real blows: a wheel or foot that carries its share of the machine is not one.

History:

- 2026-12-23 12:27 **open** by tester, version 1.0.1, source `0ea9e999776acfe4`: Found and reproduced.
- 2026-12-23 12:27 **fixed** by developer, version 1.0.2, source `0f4250fc31b61ffc`: The trembling is gone (BUG-002). A blow is judged by the weight of the whole machine, and up to 60 percent of the weight on one wheel is driving, not a blow.
- 2026-12-23 12:31 **reopened** by tester, version 1.0.2, source `0f4250fc31b61ffc`: Executed again: still failing in PRF-01.
- 2026-12-23 12:37 **fixed** by developer, version 1.0.2, source `9bfe8f7f4d01ecc8`: A machine at rest is left alone by the drive, so the solver can put it to sleep: the standing house needs 0.04 ms per step instead of 0.97.
- 2026-12-23 12:41 **verified** by tester, version 1.0.2, source `9bfe8f7f4d01ecc8`: Executed again: PRF-01 passed.

## BUG-004

**Bricks piled on each other sink into each other**

- Severity: **Medium**
- Status: **verified**
- Area: physics; cases PHY-03
- Found: 2026-12-23 in version 1.0.1 (source `0ea9e999776acfe4`), Linux 6.18.44-fc-v5705

In a pile of eight loose bricks the lowest gaps close by up to 0.54 cm, more than half the height of a brick. A pile of four loses 0.2 cm. Loose parts after a crash look as if they had melted together.

Steps:

1. Drop eight bricks 2 x 4 one above the other, without connecting them
2. Wait two seconds
3. Measure the distance between neighbours

Expected: Every brick keeps its height within 0.15 cm.

Actual:

```text
single bricks > [PHY-03] loose bricks piled on each other do not sink into each other
AssertionError: pile of 4: deepest overlap in cm (a brick is 0.96 high): expected 0.19928208346425613 to be less than 0.08
```

Evidence: the output above

Suspected place: `src/core/sim/simulation.ts:226`

Recommended repair: Make contacts stiffer: contact_natural_frequency of Rapier 60 to 90 instead of 30.

History:

- 2026-12-23 12:27 **open** by tester, version 1.0.1, source `0ea9e999776acfe4`: Found and reproduced.
- 2026-12-23 12:27 **fixed** by developer, version 1.0.2, source `0f4250fc31b61ffc`: Stiffer contacts: contact_natural_frequency 90.
- 2026-12-23 12:31 **verified** by tester, version 1.0.2, source `0f4250fc31b61ffc`: Executed again: PHY-03 passed.

## BUG-005

**A shock absorber on a light lever swings wildly**

- Severity: **High**
- Status: **verified**
- Area: mechanics; cases SUS-01, SUS-02
- Found: 2026-12-23 in version 1.0.1 (source `0ea9e999776acfe4`), Linux 6.18.44-fc-v5705

A lever with a shock absorber and no load swings by more than 100 degrees by itself. Under load it does not settle at weight divided by spring rate. Models with suspension of their own cannot be used. No test covered shock absorbers before.

Steps:

1. Fix a frame, hang a lever (32524) on a free pin, put a shock absorber (76320-f1) between both
2. Start the physics
3. Watch the angle of the lever

Expected: The lever stays where it was built, gives way under load by the spring rate and comes back.

Actual:

```text
suspension > [SUS-01] an unloaded shock absorber is calm
AssertionError: degrees moved although nobody pushes: expected 159.58846995757565 to be less than 10

suspension > [SUS-02] under load it gives way as far as its spring rate says, and comes back
AssertionError: degrees; the spring rate 3 N/cm predicts 12.3: expected -105.51365708711957 to be greater than 9.268898995956555
```

Evidence: the output above

Suspected place: `src/core/sim/simulation.ts:1250`, `src/core/sim/assemble.ts:452`

Recommended repair: The spring force is calculated from the old speed (explicit), which is unstable for light parts. Solve it implicitly with the effective mass of both bodies, and add an end stop at the installed length, because the preload pushes beyond it.

History:

- 2026-12-23 12:27 **open** by tester, version 1.0.1, source `0ea9e999776acfe4`: Found and reproduced.
- 2026-12-23 12:27 **fixed** by developer, version 1.0.2, source `0f4250fc31b61ffc`: The spring is a joint of the solver itself now, with an end stop at its installed length.
- 2026-12-23 12:31 **verified** by tester, version 1.0.2, source `0f4250fc31b61ffc`: Executed again: SUS-01, SUS-02 passed.

## BUG-006

**A tiny LDraw file can freeze the program**

- Severity: **High**
- Status: **verified**
- Area: security; cases IOX-04, SEC-05
- Found: 2026-12-23 in version 1.0.1 (source `0ea9e999776acfe4`), Linux 6.18.44-fc-v5705

A file of 3 KB with 26 levels of sub-files, each used twice, makes 67 million visits. The page stops answering; the user has to end the program and loses changes of the last seconds. A file from the internet can do this on purpose or by accident.

Steps:

1. Make a file f0 that uses f1 twice, f1 uses f2 twice, and so on for 26 levels
2. Import it on the first page

Expected: The import ends within three seconds, with a message if something was left out.

Actual:

```text
LDraw files > [IOX-04] a small file made of files inside files cannot freeze the program
AssertionError: the import must end by itself: expected 'stopped after 15 s without an answer' to be '' // Object.is equality

[SEC-05] a prepared LDraw file cannot freeze the program
Error: the page answers after opening the file
expect(received).toBe(expected) // Object.is equality
Expected: true
Received: false
  121 |   const answered = await Promise.race([p.evaluate(() => true), new Promise<false>(r => setTimeout(() => r(false), 10_000))]);
  122 |   if (!answered) await p.context().browser()!.close(); // a frozen page cannot be closed politely
> 123 |   expect(answered, 'the page answers after opening the file').toBe(true);
      |                                                               ^
  124 |   expect(await count(p).catch(() => 0)).toBeLessThan(250_000);
  125 | });
  126 |
```

Evidence: the output above

Suspected place: `src/core/model/ldraw-io.ts:56`

Recommended repair: Count the lines visited and stop at a limit of a few million, or remember which sub-files hold no parts. Tell the user that the file was cut.

History:

- 2026-12-23 12:27 **open** by tester, version 1.0.1, source `0ea9e999776acfe4`: Found and reproduced.
- 2026-12-23 12:27 **fixed** by developer, version 1.0.2, source `0f4250fc31b61ffc`: At most a million lines and 200,000 parts are read; a cut file is reported to the user.
- 2026-12-23 12:31 **verified** by tester, version 1.0.2, source `0f4250fc31b61ffc`: Executed again: IOX-04, SEC-05 passed.

## BUG-007

**Imported parts with an unusual colour are lost after saving**

- Severity: **Medium**
- Status: **verified**
- Area: files; cases IOX-02
- Found: 2026-12-23 in version 1.0.1 (source `0ea9e999776acfe4`), Linux 6.18.44-fc-v5705

A colour that is not a plain number becomes NaN in the model. The part is visible until the project is saved and opened; then it is gone without a message.

Steps:

1. Import an LDraw file in which one part has the colour "abc"
2. Save, close and open the project
3. Count the parts

Expected: All parts are still there, with a colour that can be seen.

Actual:

```text
LDraw files > [IOX-02] parts of an imported file always have a usable colour, so none is lost when the project is saved
AssertionError: parts left after saving and opening: expected 5 to be 6 // Object.is equality
```

Evidence: the output above

Suspected place: `src/core/model/ldraw-io.ts:68`

Recommended repair: Use the inherited colour when the number is not a known colour.

History:

- 2026-12-23 12:27 **open** by tester, version 1.0.1, source `0ea9e999776acfe4`: Found and reproduced.
- 2026-12-23 12:27 **fixed** by developer, version 1.0.2, source `0f4250fc31b61ffc`: Unknown colours take the colour of the file around them; direct colours (0x2RRGGBB) take the nearest known one.
- 2026-12-23 12:31 **verified** by tester, version 1.0.2, source `0f4250fc31b61ffc`: Executed again: IOX-02 passed.

## BUG-008

**Search lists the wrong part first**

- Severity: **Medium**
- Status: **verified**
- Area: library; cases LIB-03, LIB-08
- Found: 2026-12-23 in version 1.0.1 (source `0ea9e999776acfe4`), Linux 6.18.44-fc-v5705

Typing the exact name of a part often does not show it first: "brick 2 x 4" gives Brick 1 x 2 (3004), "plate 2x3" gives Plate 1 x 1, "motor" gives a motorcycle windshield. Every search word may match anywhere, also inside part numbers and longer words.

Steps:

1. Open Build
2. Type "brick 2x4" into "Search parts"
3. Look at the first picture

Expected: The plain part with this name is the first result.

Actual:

```text
parts library > [LIB-03] search finds the part by number, name and size, best match first
AssertionError: expected '3004' to be '3001' // Object.is equality

[LIB-08] the part you search for by name is the first in the list
Error: brick 2 x 4
brick 2 x 4
expect(received).toMatch(expected)
Expected pattern: /part 3001$/
Received string:  "Brick 1 x 2, part 3004"
Call Log:
- Timeout 15000ms exceeded while waiting on the predicate
  171 |         { message: t },
  172 |       )
> 173 |       .toMatch(new RegExp(`part ${id}$`));
      |        ^
  174 |   }
  175 | });
  176 |
```

Evidence: the output above

Suspected place: `src/core/parts/library.ts:230`

Recommended repair: Rank whole words in the name, in the order typed, before parts of words, and those before matches in the number.

History:

- 2026-12-23 12:27 **open** by tester, version 1.0.1, source `0ea9e999776acfe4`: Found and reproduced.
- 2026-12-23 12:27 **fixed** by developer, version 1.0.2, source `0f4250fc31b61ffc`: Whole words, the exact name and the typed order rank first.
- 2026-12-23 12:31 **verified** by tester, version 1.0.2, source `0f4250fc31b61ffc`: Executed again: LIB-03, LIB-08 passed.

## BUG-009

**Bricks and plates are calculated 5 to 26 percent too heavy**

- Severity: **Low**
- Status: **verified**
- Area: library; cases LIB-06
- Found: 2026-12-23 in version 1.0.1 (source `0ea9e999776acfe4`), Linux 6.18.44-fc-v5705

Compared with published weights: 3001 +15 %, 3020 +20 %, 3032 +26 %, others less. Studs are hollow in reality but solid in the drawing. Weight, centre of gravity and laboratory results of large models are off by the same share.

Steps:

1. Place a plate 4 x 6 (3032)
2. Read the weight in Details
3. Compare with 3.3 g

Expected: Within 12 percent of the published weight.

Actual:

```text
parts library > [LIB-06] known bricks weigh what they weigh on a scale, within 12 percent
AssertionError: expected [ { id: '3001', percent: 15 }, …(2) ] to deeply equal []
```

Evidence: the output above

Suspected place: `src/core/parts/roles.ts:54`

Recommended repair: Subtract the hollow of each stud, about 0.03 g, for plain bricks and plates.

History:

- 2026-12-23 12:27 **open** by tester, version 1.0.1, source `0ea9e999776acfe4`: Found and reproduced.
- 2026-12-23 12:27 **fixed** by developer, version 1.0.2, source `0f4250fc31b61ffc`: The hollow of each stud (0.030 g) is subtracted for plain bricks and plates.
- 2026-12-23 12:31 **verified** by tester, version 1.0.2, source `0f4250fc31b61ffc`: Executed again: LIB-06 passed.

## BUG-010

**Free pins turn too stiffly**

- Severity: **Low**
- Status: **verified**
- Area: mechanics; cases MEC-05
- Found: 2026-12-23 in version 1.0.1 (source `0ea9e999776acfe4`), Linux 6.18.44-fc-v5705

A light arm on a friction-free pin stops at three quarters of its way down instead of hanging. The smallest joint friction (0.03 N·cm) is more than the weight of a small arm can overcome.

Steps:

1. Hold a light beam level on a free pin
2. Let go
3. Wait until it rests

Expected: It hangs straight down.

Actual:

```text
loose joints > [MEC-05] an arm on a free pin falls, hangs down and never rises above its start
AssertionError: share of the way down: expected 0.7621240615844727 to be greater than 0.9
```

Evidence: the output above

Suspected place: `src/core/sim/simulation.ts:1240`

Recommended repair: Lower the fixed friction of free joints, or let it grow with the load on the joint.

History:

- 2026-12-23 12:27 **open** by tester, version 1.0.1, source `0ea9e999776acfe4`: Found and reproduced.
- 2026-12-23 12:27 **fixed** by developer, version 1.0.2, source `0f4250fc31b61ffc`: Least friction of a free joint 0.002 instead of 0.03 N cm.
- 2026-12-23 12:31 **verified** by tester, version 1.0.2, source `0f4250fc31b61ffc`: Executed again: MEC-05 passed.

## BUG-011

**The endurance test calls a building without motors a failure**

- Severity: **Low**
- Status: **verified**
- Area: lab; cases LAB-01
- Found: 2026-12-23 in version 1.0.1 (source `0ea9e999776acfe4`), Linux 6.18.44-fc-v5705

For a model without motors the test ends with "The motors have no power" and the verdict "failed". There are no motors. The field "needs" of the test exists, but nothing uses it.

Steps:

1. Open the example house in the Test lab
2. Choose Endurance and run it

Expected: The program says that the model has no motors and that there is nothing to test.

Actual:

```text
destruction laboratory > [LAB-01] endurance: a small wall gives a complete report with sound numbers
AssertionError: expected 'failed' to be 'unsure' // Object.is equality
```

Evidence: the output above

Suspected place: `src/core/lab/lab.ts:909`, `src/app/lab/Lab.tsx`

Recommended repair: Ask for motors before the start: headline "No motors to test", verdict "unsure"; and say it at the button.

History:

- 2026-12-23 12:27 **open** by tester, version 1.0.1, source `0ea9e999776acfe4`: Found and reproduced.
- 2026-12-23 12:27 **fixed** by developer, version 1.0.2, source `0f4250fc31b61ffc`: Without motors the test stops at once, says so, and the verdict is unsure.
- 2026-12-23 12:31 **verified** by tester, version 1.0.2, source `0f4250fc31b61ffc`: Executed again: LAB-01 passed.

## BUG-012

**Small grey text has too little contrast**

- Severity: **Low**
- Status: **verified**
- Area: visual; cases VIS-14
- Found: 2026-12-23 in version 1.0.1 (source `0ea9e999776acfe4`), Linux 6.18.44-fc-v5705

Secondary text (numbers of parts, dates, hints) has a contrast of 4.4 to 1 in the dark and 3.9 to 1 in the light theme. The usual minimum is 4.5 to 1.

Steps:

1. Open the Build screen in the light theme
2. Read the part numbers under the pictures

Expected: At least 4.5 to 1 in both themes.

Actual:

```text
[VIS-14] all text can be read: contrast of at least 4.5 to 1 in both themes
Error: expect(received).toEqual(expected) // deep equality
- Expected  -  1
+ Received  + 11
- Array []
+ Array [
+   "dark: hard to read, 4.4:1 where 4.5:1 is needed: rgb(122, 135, 148) on rgb(27, 33, 41), for example <span> \"Unsaved\" (screen build)",
+   "light: hard to read, 3.9:1 where 4.5:1 is needed: rgb(116, 130, 143) on rgb(255, 255, 255), for example <span> \"Unsaved\" (screen build)",
+   "light: hard to read, 3.9:1 where 4.5:1 is needed: rgb(116, 130, 143) on rgba(255, 255, 255, 0.9), for example <span> \"Drag a part to move it · Shift-drag sele\" (screen build)",
+   "dark: hard to read, 4.4:1 where 4.5:1 is needed: rgb(122, 135, 148) on rgb(27, 33, 41), for example <span> \"Saved\" (screen manual)",
+   "light: hard to read, 3.9:1 where 4.5:1 is needed: rgb(116, 130, 143) on rgb(255, 255, 255), for example <span> \"Saved\" (screen manual)",
+   "light: hard to read, 1.9:1 where 4.5:1 is needed: rgb(170, 182, 194) on rgb(242, 245, 248), for example <span> \"Build\" (screen manual)",
+   "light: hard to read, 3.9:1 where 4.5:1 is needed: rgb(116, 130, 143) on rgba(255, 255, 255, 0.9), for example <span> \"3811\" (screen manual)",
+   "dark: hard to read, 4.4:1 where 4.
```

Evidence: `AI_TESTER/bugs/evidence/BUG-012-test-failed-1.png`

Suspected place: `src/app/theme.css`

Recommended repair: Make the colour of muted text a little lighter in the dark and darker in the light theme.

History:

- 2026-12-23 12:27 **open** by tester, version 1.0.1, source `0ea9e999776acfe4`: Found and reproduced.
- 2026-12-23 12:27 **fixed** by developer, version 1.0.2, source `0f4250fc31b61ffc`: Lighter muted text in the dark theme, darker in the light theme: at least 4.7 to 1 on every background.
- 2026-12-23 12:31 **verified** by tester, version 1.0.2, source `0f4250fc31b61ffc`: Executed again: VIS-14 passed.

## BUG-013

**The red supercar loses parts while driving normally**

- Severity: **High**
- Status: **verified**
- Area: vehicles; cases VEH-03
- Found: 2026-12-23 in version 1.0.1 (source `0ea9e999776acfe4`), Linux 6.18.44-fc-v5705

Thirty seconds of full power with changing orders (forward, left, right, reverse) on flat ground open 38 connections of the red supercar. It hits nothing. A real model does not fall apart on a flat floor.

Steps:

1. Open the world with the red supercar
2. Drive for thirty seconds with full power: forward, right, back, left, back with steering, stop
3. Look at "broken" in the display

Expected: Nothing breaks.

Actual:

```text
driving for a long time > [VEH-03] full power for thirty seconds with changing orders: nothing breaks, nothing becomes invalid
AssertionError: expected 38 to be +0 // Object.is equality
```

Evidence: the output above

Suspected place: `src/core/sim/simulation.ts:1130`, `src/core/sim/simulation.ts:490`

Recommended repair: First repair the steering (VEH-04) and the trembling (PHY-08), which cause most of the false blows. Then see which loads still open connections: the load on one wheel in a bend is not a blow.

History:

- 2026-12-23 12:27 **open** by tester, version 1.0.1, source `0ea9e999776acfe4`: Found and reproduced.
- 2026-12-23 12:27 **fixed** by developer, version 1.0.2, source `0f4250fc31b61ffc`: Follows from BUG-001, BUG-002 and BUG-003.
- 2026-12-23 12:31 **verified** by tester, version 1.0.2, source `0f4250fc31b61ffc`: Executed again: VEH-03 passed.

## BUG-014

**A generated car loses two studs in a hard bend**

- Severity: **Medium**
- Status: **verified**
- Area: vehicles; cases VEH-05
- Found: 2026-12-23 in version 1.0.2 (source `0f4250fc31b61ffc`), Linux 6.18.44-fc-v5705

Found by the regression run after the first repairs. With the stiffer steering the car built from "red supercar" turns twice as sharply. In that bend one front wheel carries 63 percent of the weight for 0.05 seconds, the strength check takes it for a blow, and two studs of a 1 x 1 plate above the front axle open. The car goes on driving.

Steps:

1. npx vitest run tests/unit/ai-drive-car.test.ts
2. or: AI build "red supercar", full speed, then full lock to the right

Expected: Nothing opens while driving on flat ground.

Actual:

```text
expected 2 to be 0: two connections are open 0.26 s after the wheels go over.
```

Evidence: the output above

Suspected place: `src/core/sim/simulation.ts:1180`, `src/core/ai/generators.ts`

Recommended repair: On flat ground the two outer wheels can carry nearly the whole weight, the front one more than half of that. Take the limit for a blow above that load.

History:

- 2026-12-23 12:34 **open** by tester, version 1.0.2, source `0f4250fc31b61ffc`: Found and reproduced.
- 2026-12-23 12:37 **fixed** by developer, version 1.0.2, source `9bfe8f7f4d01ecc8`: The limit for a blow on one wheel is 75 percent of the weight, the most a hard bend on flat ground can put on it.
- 2026-12-23 12:41 **verified** by tester, version 1.0.2, source `9bfe8f7f4d01ecc8`: Executed again: VEH-05 passed.

## BUG-015

**The preview picture of a project lies on its name**

- Severity: **Low**
- Status: **verified**
- Area: visual; cases VIS-02
- Found: 2026-12-23 in version 1.0.2 (source `9bfe8f7f4d01ecc8`), Linux 6.18.44-fc-v5705

On the start page the preview picture is taller than its box: by 44 to 62 pixels, depending on the width of the window. The lower part of the model lies behind the name and the number of parts, so the name is hard to read in the light theme. Seen while looking at the pictures of the run; the automatic check did not look for it and has been extended.

Steps:

1. Make a project with a wide model, for example "modern house"
2. Save it and go to the start page
3. Look at the card, best in the light theme

Expected: The whole model is visible inside its box, the name stands below it.

Actual:

```text
picture larger than its box by 62 px: <div> "pic"
```

Evidence: `AI_TESTER/bugs/evidence/BUG-015-card-picture-over-name.png`

Suspected place: `src/app/theme.css:1024`

Recommended repair: The row of the grid grows with the picture. Give it a fixed height (grid-template-rows: 100%).

History:

- 2026-12-23 12:55 **open** by tester, version 1.0.2, source `9bfe8f7f4d01ecc8`: Found and reproduced.
- 2026-12-23 12:56 **fixed** by developer, version 1.0.2, source `95dffecede72105d`: The picture box has a fixed row height, so the picture is scaled into it.
- 2026-12-23 12:56 **verified** by tester, version 1.0.2, source `95dffecede72105d`: Executed again: VIS-02 passed.

## BUG-016

**The hint below the 3D view ends in the middle of a word in a small window**

- Severity: **Low**
- Status: **verified**
- Area: visual; cases VIS-03, VIS-04, VIS-05
- Found: 2026-12-23 in version 1.0.2 (source `9bfe8f7f4d01ecc8`), Linux 6.18.44-fc-v5705

At 1024 pixels the hint in the status line does not fit between the panels. It is cut off without any sign that something is missing, and the frame rate next to it is pushed out of view.

Steps:

1. Make the window 1024 x 700
2. Open Build with both panels
3. Look at the line below the 3D view

Expected: The text ends with three dots, and the frame rate stays visible.

Actual:

```text
text cut off: "Drag a part to move it · Shift-drag sele…" ends with "right-"
```

Evidence: `AI_TESTER/bugs/evidence/BUG-016-status-text-cut.png`

Suspected place: `src/app/theme.css:559`, `src/app/Build.tsx:374`

Recommended repair: Let the hint shrink with text-overflow: ellipsis and keep the other fields at full width.

History:

- 2026-12-23 12:55 **open** by tester, version 1.0.2, source `9bfe8f7f4d01ecc8`: Found and reproduced.
- 2026-12-23 12:56 **fixed** by developer, version 1.0.2, source `95dffecede72105d`: The hint shrinks and ends with three dots; the other fields keep their width.
- 2026-12-23 12:56 **verified** by tester, version 1.0.2, source `95dffecede72105d`: Executed again: VIS-03, VIS-04, VIS-05 passed.

## BUG-017

**The Import button looks like plain text in the light theme**

- Severity: **Low**
- Status: **verified**
- Area: visual; cases VIS-01, VIS-02
- Found: 2026-12-23 in version 1.0.2 (source `9bfe8f7f4d01ecc8`), Linux 6.18.44-fc-v5705

In the light theme the Import button on the start page has almost the same colour as the page, so it is not recognised as a button. The dark theme is fine.

Steps:

1. Switch to the light theme
2. Look at Import next to New project on the start page

Expected: The button can be told from the page in both themes.

Actual:

```text
button looks like plain text: <button> "Import" (less than 5 of 255 steps of difference)
```

Evidence: `AI_TESTER/bugs/evidence/BUG-017-import-button-light.png`

Suspected place: `src/app/theme.css:278`

Recommended repair: On the page background use the colour of the panels for ordinary buttons in the light theme.

History:

- 2026-12-23 12:55 **open** by tester, version 1.0.2, source `9bfe8f7f4d01ecc8`: Found and reproduced.
- 2026-12-23 12:56 **fixed** by developer, version 1.0.2, source `95dffecede72105d`: Ordinary buttons on the start page have a stronger colour in the light theme.
- 2026-12-23 12:56 **verified** by tester, version 1.0.2, source `95dffecede72105d`: Executed again: VIS-01, VIS-02 passed.

## BUG-018

**With a single part the program writes "1 parts"**

- Severity: **Low**
- Status: **verified**
- Area: visual; cases VIS-03
- Found: 2026-12-23 in version 1.0.2 (source `95dffecede72105d`), Linux 6.18.44-fc-v5705

The status line, the project cards and several messages always use the plural. With one part they read "1 parts", "1 lots" or "1 connections opened". Seen while looking at the pictures of the run.

Steps:

1. Make a new project
2. Place one brick
3. Look at the line below the 3D view

Expected: 1 part

Actual:

```text
wrong plural: "1 parts"
```

Evidence: `AI_TESTER/bugs/evidence/BUG-018-one-parts.png`

Suspected place: `src/app/Build.tsx:376`, `src/app/Home.tsx:115`

Recommended repair: One small function that writes a number with its word, used everywhere.

History:

- 2026-12-23 13:06 **open** by tester, version 1.0.2, source `95dffecede72105d`: Found and reproduced.
- 2026-12-23 13:16 **verified** by tester, version 1.0.2, source `95dffecede72105d`: Executed again: VIS-03 passed.
- 2026-12-23 13:19 **reopened** by tester, version 1.0.2, source `95dffecede72105d`: Wrongly closed by the script: the case had passed before the check for plurals was added, and the source had not changed. The script was corrected.
- 2026-12-23 13:17 **fixed** by developer, version 1.0.2, source `95dffecede72105d`: One function writes a number with its word; all screens, messages and the manual use it.
- 2026-12-23 13:20 **verified** by tester, version 1.0.2, source `2e3777202ee52f10`: Executed again: VIS-03 passed.

## BUG-019

**On a slow computer the steering reacts late**

- Severity: **Medium**
- Status: **verified**
- Area: vehicles; cases VEH-06
- Found: 2026-12-23 in version 1.0.2 (source `95dffecede72105d`), Linux 6.18.44-fc-v5705

The keys turn the wheels gradually, but the program measures this with the clock of the computer and not with the time of the simulation. When pictures are drawn slowly, the wheels need many times longer to go over than on a fast computer. Came with the softer steering of 1.0.2 and was found by the full run: the tank turned 8 degrees in 1.5 s, where the same model turns about 170 degrees when it is simulated without drawing.

Steps:

1. Computer without a graphics card
2. Open the tank in World
3. Hold A for 1.5 s of simulated time

Expected: Steering takes the same simulated time on every computer: full lock after a quarter of a second.

Actual:

```text
expect(received).toBeGreaterThan(expected) Expected: > 0.15 Received: 0.1347529326718954 (radians)
```

Evidence: the output above

Suspected place: `src/app/play/session.ts:84`

Recommended repair: Give read() the time step of the frame and use that instead of performance.now().

History:

- 2026-12-23 13:17 **open** by tester, version 1.0.2, source `95dffecede72105d`: Found and reproduced.
- 2026-12-23 13:17 **fixed** by developer, version 1.0.2, source `95dffecede72105d`: The steering follows the time of the simulation, given by the frame.
- 2026-12-23 13:20 **verified** by tester, version 1.0.2, source `2e3777202ee52f10`: Executed again: VEH-06 passed.

## BUG-020

**Restoring an earlier version throws away unsaved work and says it was kept**

- Severity: **High**
- Status: **open**
- Area: projects; cases PRJ-14
- Found: 2026-12-23 in version 1.0.2 (source `2e3777202ee52f10`), Linux 6.18.44-fc-v5705

Only with "Save automatically" switched off (it is on by default), but then it can cost hours: Restore puts away the last SAVED state, marks the project as not changed and opens the old version. Everything since the last Ctrl+S is gone, also for undo, although the message says "The version you had is kept in the list." At all other places where a project is left, the program saves first. High and not Critical, because the setting is off only for some people and the saved project stays whole.

Steps:

1. Settings: switch off "Save automatically"
2. New project, place 1 brick, Ctrl+S
3. Place 3 more bricks, do not save (4 bricks)
4. Menu, "Earlier versions", Restore on the newest entry
5. Bring back every entry of the list one after another

Expected: One entry of the list has the 4 bricks, as the message promises.

Actual:

```text
The entries have 1 and 0 bricks. The version with 4 bricks is nowhere.

Test [PRJ-14]: Error: numbers of bricks in all kept versions
expect(received).toContain(expected) // indexOf
Expected value: 4
Received array: [1, 0]
  70 |     found.push(await count(p));
  71 |   }
> 72 |   expect(found, 'numbers of bricks in all kept versions').toContain(4);
     |                                                           ^
  73 | });
  74 |
  75 | test('[PRJ-15] a project renamed on the start screen keeps its new name when its build ends', async ({ page: p }) => {
```

Evidence: `AI_TESTER/bugs/evidence/BUG-020-test-failed-1.png`

Suspected place: `src/app/ui/Dialogs.tsx:128`, `src/core/project/project.ts:223`

Recommended repair: Before store.restore, save the open project when it is dirty (await save(true) of studio.ts), so that restore() files the real last version. Or ask first.

History:

- 2026-12-23 17:02 **open** by tester, version 1.0.2, source `2e3777202ee52f10`: Found and reproduced.

## BUG-021

**A project renamed during a build gets its old name back when the build ends**

- Severity: **Medium**
- Status: **open**
- Area: projects; cases PRJ-15
- Found: 2026-12-23 in version 1.0.2 (source `2e3777202ee52f10`), Linux 6.18.44-fc-v5705

Renaming on the start screen changes only the stored file (by the code, moving to a folder as well; not tested). The project that is being built is still open in memory with the old name; when the build ends it is saved over the new one. The name the person typed disappears without a word.

Steps:

1. Start screen: type "castle", Build it
2. At once "All projects"
3. Project actions, Rename, "Granny's castle"
4. Wait until the build is ready

Expected: The card says "Granny's castle".

Actual:

```text
The card says "Castle". 

Test [PRJ-15]: Error: expect(locator).toContainText(expected) failed
Locator: getByTestId('project-card').first()
Expected substring: "Granny’s castle"
Received string:    "Castle5,435 parts · just now"
Timeout: 15000ms
Call log:
  - Expect "toContainText" getByTestId('project-card').first() with timeout 15000ms
  - waiting for getByTestId('project-card').first()
    34 × locator resolved to <div class="card" tabindex="0" role="button" aria-label="Open Castle" data-testid="project-card">…</div>
       - unexpected value "Castle5,435 parts · just now"
  92 |   await p.waitForSelector('.home');
  93 |   await expect(cards(p)).toHaveCount(1);
> 94 |   await expect(cards(p).first()).toContainText('Granny’s castle');
     |                                  ^
```

Evidence: `AI_TESTER/bugs/evidence/BUG-021-test-failed-1.png`

Suspected place: `src/app/Home.tsx:45`, `src/app/Home.tsx:54`, `src/app/ai.ts:147`

Recommended repair: When the renamed or moved project is app.state.project, change it there as well (as studio.ts rename() does), then save.

History:

- 2026-12-23 17:02 **open** by tester, version 1.0.2, source `2e3777202ee52f10`: Found and reproduced.

## BUG-022

**The project list says "1 days ago"**

- Severity: **Low**
- Status: **open**
- Area: projects; cases PRJ-16
- Found: 2026-12-23 in version 1.0.2 (source `2e3777202ee52f10`), Linux 6.18.44-fc-v5705

Every project between 24 and 48 hours old has this text on its card.

Steps:

1. Save a project
2. Open the start screen 30 hours later

Expected: "1 day ago"

Actual:

```text
"1 days ago"

Test [PRJ-16]: Error: expect(locator).toContainText(expected) failed
Locator: getByTestId('project-card').first()
Expected substring: "1 day ago"
Received string:    "New project1 part · 1 days ago"
Timeout: 15000ms
Call log:
  - Expect "soft toContainText" getByTestId('project-card').first() with timeout 15000ms
  - waiting for getByTestId('project-card').first()
    34 × locator resolved to <div class="card" tabindex="0" role="button" data-testid="project-card" aria-label="Open New project">…</div>
       - unexpected value "New project1 part · 1 days ago"
  109 |     await p.reload();
  110 |     await p.waitForSelector('.home');
> 111 |     await expect.soft(cards(p).first()).toContainText(text);
      |                                         ^
```

Evidence: `AI_TESTER/bugs/evidence/BUG-022-test-failed-1.png`

Suspected place: `src/app/Home.tsx:36`

Recommended repair: Use the singular for 1 (there is already a count() helper for parts).

History:

- 2026-12-23 17:02 **open** by tester, version 1.0.2, source `2e3777202ee52f10`: Found and reproduced.

## BUG-023

**After deleting a found project all others stay hidden and the search field is gone**

- Severity: **Medium**
- Status: **open**
- Area: projects; cases PRJ-17
- Found: 2026-12-23 in version 1.0.2 (source `2e3777202ee52f10`), Linux 6.18.44-fc-v5705

The search field of the start screen is shown only with more than 4 projects, but its text goes on filtering when it is hidden. After deleting the found one of 5 projects the screen says "No project matches." and there is nothing to empty. It looks as if all projects were deleted. Leaving the start screen or reloading helps, but nobody is told.

Steps:

1. Have 5 projects, one of them "Tower"
2. Search projects: Tower
3. Delete "Tower"

Expected: The 4 other projects are shown, or the field stays until it is empty.

Actual:

```text
"No project matches.", 0 cards, no search field.

Test [PRJ-17]: Error: four projects are left
expect(locator).toHaveCount(expected) failed
Locator:  getByTestId('project-card')
Expected: 4
Received: 0
Timeout:  15000ms
Call log:
  - four projects are left getByTestId('project-card') with timeout 15000ms
  - waiting for getByTestId('project-card')
    34 × locator resolved to 0 elements
       - unexpected value "0"
  282 |   // either the field is still there and can be emptied, or the four other projects are shown
  283 |   if (await p.getByLabel('Search projects').count()) await p.getByLabel('Search projects').fill('');
> 284 |   await expect(cards(p), 'four projects are left').toHaveCount(4);
```

Evidence: `AI_TESTER/bugs/evidence/BUG-023-test-failed-1.png`

Suspected place: `src/app/Home.tsx:224`, `src/app/Home.tsx:259`

Recommended repair: Show the field while it has text: projects.length > 4 || q.

History:

- 2026-12-23 17:02 **open** by tester, version 1.0.2, source `2e3777202ee52f10`: Found and reproduced.

## BUG-024

**A double click on "New project" makes two projects**

- Severity: **Low**
- Status: **open**
- Area: projects; cases PRJ-18
- Found: 2026-12-23 in version 1.0.2 (source `2e3777202ee52f10`), Linux 6.18.44-fc-v5705

Many people double-click everything. create() is not protected while it runs, so an empty second project stays in the list.

Steps:

1. Double-click "New project"
2. "All projects"

Expected: One project

Actual:

```text
Two projects called "New project"

Test [PRJ-18]: Error: expect(locator).toHaveCount(expected) failed
Locator:  getByTestId('project-card')
Expected: 1
Received: 2
Timeout:  15000ms
Call log:
  - Expect "toHaveCount" getByTestId('project-card') with timeout 15000ms
  - waiting for getByTestId('project-card')
    34 × locator resolved to 2 elements
       - unexpected value "2"
  292 |   await p.getByRole('button', { name: 'All projects' }).click();
  293 |   await p.waitForSelector('.home');
> 294 |   await expect(cards(p)).toHaveCount(1);
      |                          ^
```

Evidence: `AI_TESTER/bugs/evidence/BUG-024-test-failed-1.png`

Suspected place: `src/app/studio.ts:223`

Recommended repair: Ignore a second call while the first is running, or disable the button.

History:

- 2026-12-23 17:02 **open** by tester, version 1.0.2, source `2e3777202ee52f10`: Found and reproduced.

## BUG-025

**650 old part numbers are not found by the search**

- Severity: **Medium**
- Status: **open**
- Area: library; cases LIB-11
- Found: 2026-12-23 in version 1.0.2 (source `2e3777202ee52f10`), Linux 6.18.44-fc-v5705

Older instructions and shops use numbers that were changed later. The database knows them (the import of LDraw files translates them), but the search does not look there, so a person who types the number printed in an old booklet gets no result although the part exists. A way around is to search by name.

Steps:

1. Build, "Search parts"
2. Type 6188 (today 4589, a common 1 x 1 cone)

Expected: The part of today, 4589.

Actual:

```text
No matching part.

Test [LIB-11]: AssertionError: old numbers without a result, for example 14 (now 3350),30 (now 70644),37 (now 44658),38 (now 57467),39 (now 3087c),43 (now 2525): expected 650 to be +0 // Object.is equality
```

Evidence: the output above

Suspected place: `src/core/parts/library.ts:230`

Recommended repair: In search(): when the text is a key of alias, put the resolved part first, perhaps with the note "formerly 6188".

History:

- 2026-12-23 17:02 **open** by tester, version 1.0.2, source `2e3777202ee52f10`: Found and reproduced.

## BUG-026

**"Mirror a copy" puts the copy exactly into the original**

- Severity: **Medium**
- Status: **open**
- Area: editor; cases EDT-10
- Found: 2026-12-23 in version 1.0.2 (source `2e3777202ee52f10`), Linux 6.18.44-fc-v5705

For a brick that lies on the middle of the model the mirror image is the brick itself. The copy is added at the same place without a word. Nothing can be seen, but the parts list, the price and the weight are wrong and Check reports an overlap. Same with a copy that lands in another brick: mirrorSelection never looks for a clash.

Steps:

1. Three bricks in a row: 2 x 2, 2 x 4, 2 x 2
2. Select the middle one
3. Press "Mirror a copy"

Expected: No copy inside the original: put it beside, or refuse with the usual message about overlapping.

Actual:

```text
Two bricks 3001 at the same place 0 -24 0.

Test [EDT-10]: Error: 3003 at -100 -24 0; 3001 at 0 -24 0; 3003 at 100 -24 0; 3001 at 0 -24 0
expect(received).toBe(expected) // Object.is equality
Expected: 4
Received: 3
  124 |   await p.waitForTimeout(300);
  125 |   const at = (await bricks(p)).map(b => `${b.part} at ${b.m.slice(0, 3).join(' ')}`);
> 126 |   expect(new Set(at).size, at.join('; ')).toBe(at.length);
      |                                           ^
  127 | });
  128 |
  129 | test('[EDT-11] building symmetrically never puts two bricks into each other', async ({ page: p }) => {
```

Evidence: `AI_TESTER/bugs/evidence/BUG-026-test-failed-1.png`

Suspected place: `src/app/editor/editor.ts:580`

Recommended repair: Leave out copies equal to their original and hold the rest like a pasted part, so that the usual clash check works.

History:

- 2026-12-23 17:02 **open** by tester, version 1.0.2, source `2e3777202ee52f10`: Found and reproduced.

## BUG-027

**Building symmetrically puts the mirrored brick into the placed one**

- Severity: **Medium**
- Status: **open**
- Area: editor; cases EDT-11
- Found: 2026-12-23 in version 1.0.2 (source `2e3777202ee52f10`), Linux 6.18.44-fc-v5705

With "Mirror left and right" on, a brick that reaches over the middle without being centred is placed together with a mirror image that stands half inside it. Normal placing refuses an overlap ("Hold Alt to place it anyway"), but the mirrored brick is not checked.

Steps:

1. Build symmetrically: Mirror left and right
2. Take Brick 2 x 4 and place it 1 stud beside the middle

Expected: The mirrored brick is left out or the placing is refused with the usual message.

Actual:

```text
Two bricks, 80 wide, at x -20 and x 20: they overlap by half.

Test [EDT-11]: Error: bricks 80 wide at x -20, y -24, z 20 and x 20, y -24, z 20
expect(received).toBe(expected) // Object.is equality
Expected: false
Received: true
  159 |       const [a, b] = [l[i].m, l[j].m];
  160 |       const inside = Math.abs(a[0] - b[0]) < 79 && Math.abs(a[1] - b[1]) < 24 && Math.abs(a[2] - b[2]) < 39;
> 161 |       expect(inside, `bricks 80 wide at ${text}`).toBe(false);
      |                                                   ^
  162 |     }
  163 | });
  164 |
```

Evidence: `AI_TESTER/bugs/evidence/BUG-027-test-failed-1.png`

Suspected place: `src/app/editor/editor.ts:755`

Recommended repair: Check each mirrored item for a clash with the model and with the placed bricks, unless Alt is held.

History:

- 2026-12-23 17:02 **open** by tester, version 1.0.2, source `2e3777202ee52f10`: Found and reproduced.

## BUG-028

**Undo after copying a motor needs two steps**

- Severity: **Low**
- Status: **open**
- Area: editor; cases EDT-12
- Found: 2026-12-23 in version 1.0.2 (source `2e3777202ee52f10`), Linux 6.18.44-fc-v5705

A copied motor brings its control along. The part and the control are two entries in the undo list, so after one Ctrl+Z only the control is gone and the motor still stands there. Same after pasting.

Steps:

1. Open the supercar, select a motor with a control
2. Ctrl+D, place it, Escape
3. Ctrl+Z once

Expected: As before the copy

Actual:

```text
The control is gone, the part is still there.

Test [EDT-12]: Error: after one undo
expect(received).toBe(expected) // Object.is equality
Expected: "1563 parts, 3 controls"
Received: "1564 parts, 3 controls"
  187 |   await p.keyboard.press('Escape');
  188 |   await undoes(p);
> 189 |   expect(await state(), 'after one undo').toBe(before);
      |                                           ^
  190 | });
  191 |
  192 | test('[MAN-09] an order for bricks of one colour leaves the others alone', async ({ page: p }) => {
```

Evidence: `AI_TESTER/bugs/evidence/BUG-028-test-failed-1.png`

Suspected place: `src/app/editor/editor.ts:768`

Recommended repair: Put model.add and model.setControls into one undo step.

History:

- 2026-12-23 17:02 **open** by tester, version 1.0.2, source `2e3777202ee52f10`: Found and reproduced.

## BUG-029

**The joint slider shows the angle of the joint chosen before**

- Severity: **Low**
- Status: **open**
- Area: editor; cases EDT-13
- Found: 2026-12-23 in version 1.0.2 (source `2e3777202ee52f10`), Linux 6.18.44-fc-v5705

The slider "Turn" in Details keeps its own number. It is not set back when another joint is selected or after undo, so it shows an angle the joint does not have, and turning is possible only from there to 180.

Steps:

1. Open the excavator, select a part that turns on a joint
2. Slider "Turn" to 90
3. Select a part on another joint
4. Select the first again, Ctrl+Z

Expected: 0 for the joint that was never turned, 0 after undo.

Actual:

```text
90 in both cases.

Test [EDT-13]: Error: a joint that was never turned stands at 0
expect(locator).toHaveValue(expected) failed
Locator:  getByLabel('Turn', { exact: true }).and(locator('input[type=range]'))
Expected: "0"
Received: "90"
Timeout:  2000ms
Call log:
  - a joint that was never turned stands at 0 getByLabel('Turn', { exact: true }).and(locator('input[type=range]')) with timeout 2000ms
  - waiting for getByLabel('Turn', { exact: true }).and(locator('input[type=range]'))
    18 × locator resolved to <input step="1" max="180" min="-180" value="90" type="range" aria-label="Turn"/>
       - unexpected value "90"
  404 |   await select(p, [two[1]]);
  405 |   await p.waitForTimeout(300);
> 406 |   await expect.soft(turn, 'a joint that was never turned stands at 0').toHaveValue('0', { timeout: 2000 });
```

Evidence: `AI_TESTER/bugs/evidence/BUG-029-test-failed-1.png`

Suspected place: `src/app/panels/Inspector.tsx:42`, `src/app/panels/Inspector.tsx:177`

Recommended repair: Set hinge to 0 when the selection or the version changes by something else than the slider.

History:

- 2026-12-23 17:02 **open** by tester, version 1.0.2, source `2e3777202ee52f10`: Found and reproduced.

## BUG-030

**Polish colours and sizes with Polish letters are ignored: "żółty" is not yellow**

- Severity: **Medium**
- Status: **open**
- Area: ai; cases AIC-12
- Found: 2026-12-23 in version 1.0.2 (source `2e3777202ee52f10`), Linux 6.18.44-fc-v5705

The README promises descriptions in Polish. "żółty samochód" becomes red and "żółty dom" tan; "małą łódź" and "dużą ciężarówkę" get the normal size. The word boundary \b of JavaScript knows only a-z, so it does not work beside ż, ł, ą, ę. "zolty" without Polish letters works.

Steps:

1. AI build: "żółty samochód"

Expected: A yellow car, as with "yellow car"

Actual:

```text
A red car.

Test [AIC-12]: AssertionError: "żółty samochód" gives 4, expected 14; "żółty dom" gives 19, expected 14; "małą łódź" gives 1, expected 0.75; "dużą ciężarówkę" gives 1, expected 1.2: expected 4 to be +0 // Object.is equality
```

Evidence: the output above

Suspected place: `src/core/ai/plan.ts:59`, `src/core/ai/plan.ts:240`

Recommended repair: Use one helper for word boundaries that knows letters, for example (?<!\p{L}) and (?!\p{L}) with the flag u, in plan.ts and in intent.ts (see also the bug about Polish orders).

History:

- 2026-12-23 17:02 **open** by tester, version 1.0.2, source `2e3777202ee52f10`: Found and reproduced.

## BUG-031

**"Without a spoiler" builds a spoiler**

- Severity: **Medium**
- Status: **open**
- Area: ai; cases AIC-13
- Found: 2026-12-23 in version 1.0.2 (source `2e3777202ee52f10`), Linux 6.18.44-fc-v5705

Words for features are only looked for, "without", "no" and "bez" are not understood. The person gets exactly what was excluded. The same with "house without a chimney"; there, houses of more than one floor get a chimney in any case.

Steps:

1. AI build: "red car without a spoiler"

Expected: A car without a spoiler

Actual:

```text
The same car as for "with a spoiler".

Test [AIC-13]: AssertionError: "red car without a spoiler" gives "spoiler", expected ""; "red car, no spoiler" gives "spoiler", expected ""; "czerwony samochód bez spoilera" gives "spoiler", expected ""; "house without a chimney" gives "chimney", expected "": expected 4 to be +0 // Object.is equality
```

Evidence: the output above

Suspected place: `src/core/ai/plan.ts:269`, `src/core/ai/generators.ts:689`

Recommended repair: In has(): ignore a match that follows without / no / bez / brak, and let the plan say "no chimney" to the house generator.

History:

- 2026-12-23 17:02 **open** by tester, version 1.0.2, source `2e3777202ee52f10`: Found and reproduced.

## BUG-032

**School bus becomes a house, firefighter truck a plane, tower crane a skyscraper**

- Severity: **Medium**
- Status: **open**
- Area: ai; cases AIC-14
- Found: 2026-12-23 in version 1.0.2 (source `2e3777202ee52f10`), Linux 6.18.44-fc-v5705

The first rule that matches any word wins, so a side word decides: "school" and "building" mean house, "fighter" inside "firefighter" means plane, "tower" beats "crane". No message says that something else was understood. For "warship" and "battleship" the program does say that it does not know the subject, although it can build a warship.

Steps:

1. AI build: "school bus", then "firefighter truck", "tower crane", "I am building a castle", "warship"

Expected: Bus, truck, crane, castle, ship

Actual:

```text
House, plane, skyscraper, house, and for warship the message that the subject is not recognised.

Test [AIC-14]: AssertionError: "school bus" gives "house", expected "truck"; "firefighter truck" gives "plane", expected "truck"; "tower crane" gives "skyscraper", expected "crane"; "I am building a castle" gives "house", expected "castle"; "warship" gives "says it does not know", expected "ship"; "battleship" gives "says it does not know", expected "ship": expected 6 to be +0 // Object.is equality
```

Evidence: the output above

Suspected place: `src/core/ai/plan.ts:101`, `src/core/ai/plan.ts:116`

Recommended repair: Match whole words, prefer the last noun of the phrase or the more special rule, leave out "building" as a verb, add warship and battleship.

History:

- 2026-12-23 17:02 **open** by tester, version 1.0.2, source `2e3777202ee52f10`: Found and reproduced.

## BUG-033

**Usual Polish forms for the number of floors are ignored**

- Severity: **Low**
- Status: **open**
- Area: ai; cases AIC-15
- Found: 2026-12-23 in version 1.0.2 (source `2e3777202ee52f10`), Linux 6.18.44-fc-v5705

"dom trzy piętra" works, "dom z dwoma piętrami", "dom dwa piętra", "dom cztery piętra" and "dom 5 pięter" give the default.

Steps:

1. AI build: "dom 5 pięter"

Expected: Five floors

Actual:

```text
The default number of floors.

Test [AIC-15]: AssertionError: "dom z dwoma piętrami" gives undefined, expected 2; "dom dwa piętra" gives undefined, expected 2; "dom cztery piętra" gives undefined, expected 4; "dom 5 pięter" gives undefined, expected 5: expected 4 to be +0 // Object.is equality
```

Evidence: the output above

Suspected place: `src/core/ai/plan.ts:255`

Recommended repair: Add dwa, dwoma, cztery, pięć and so on, and the form "pięter".

History:

- 2026-12-23 17:02 **open** by tester, version 1.0.2, source `2e3777202ee52f10`: Found and reproduced.

## BUG-034

**The manager does not understand Polish orders such as "Zmień kolor na niebieski"**

- Severity: **Medium**
- Status: **open**
- Area: manager; cases MAN-06
- Found: 2026-12-23 in version 1.0.2 (source `2e3777202ee52f10`), Linux 6.18.44-fc-v5705

The README promises Polish. Eight everyday orders work in English and fail in Polish: "Zmień kolor na niebieski", "Usuń komin", "Usuń luźne klocki", "Usuń nakładające się klocki", "Chcę zbudować zamek", "Czy możesz zbudować zamek", "Podaj cenę", "Uderz kulą". The reason is the same as for the Polish colours: \b does not work beside a Polish letter. Written without Polish letters ("usun komin", "zmien kolor na niebieski") several of them work.

Steps:

1. Manager: "Zmień kolor na niebieski"

Expected: The same tool as for "Change the colour to blue".

Actual:

```text
No tool is found, nothing is changed.

Test [MAN-06]: AssertionError: "Zmień kolor na niebieski" gives "", expected "change_model"; "Usuń komin" gives "", expected "change_model"; "Usuń luźne klocki" gives "", expected "fix"; "Usuń nakładające się klocki" gives "", expected "fix"; "Chcę zbudować zamek" gives "", expected "build_model"; "Czy możesz zbudować zamek" gives "", expected "build_model"; "Podaj cenę" gives "", expected "cost"; "Uderz kulą" gives "", expected "run_test": expected 8 to be +0 // Object.is equality
```

Evidence: the output above

Suspected place: `src/core/manager/intent.ts:70`, `src/core/manager/intent.ts:98`, `src/core/manager/intent.ts:120`

Recommended repair: A word boundary that knows Polish letters, used in all expressions of intent.ts and plan.ts.

History:

- 2026-12-23 17:02 **open** by tester, version 1.0.2, source `2e3777202ee52f10`: Found and reproduced.

## BUG-035

**Polish questions about weight, number of parts, height and stability are not understood**

- Severity: **Low**
- Status: **open**
- Area: manager; cases MAN-07
- Found: 2026-12-23 in version 1.0.2 (source `2e3777202ee52f10`), Linux 6.18.44-fc-v5705

"Ile to waży?", "Ile ma części?", "Jak wysoki jest?" find no answer, "Czy jest stabilny?" searches the parts library for "stabilny". In English all of them work.

Steps:

1. Manager: "Ile to waży?"

Expected: The answer to "How much does it weigh?"

Actual:

```text
No answer; for "Czy jest stabilny?" a search in the parts library.

Test [MAN-07]: AssertionError: "Ile to waży?" gives "", expected "project_status"; "Ile waży ten model?" gives "", expected "project_status"; "Ile ma części?" gives "", expected "project_status"; "Jak wysoki jest?" gives "", expected "project_status"; "Jak ciężki jest?" gives "", expected "project_status"; "Czy jest stabilny?" gives "find_library_parts", expected "check_model": expected 6 to be +0 // Object.is equality
```

Evidence: the output above

Suspected place: `src/core/manager/intent.ts:136`, `src/core/manager/intent.ts:152`, `src/core/manager/intent.ts:160`

Recommended repair: Add waży/ciężki/części/wysoki/stabilny, and let the search need an object that is a part.

History:

- 2026-12-23 17:02 **open** by tester, version 1.0.2, source `2e3777202ee52f10`: Found and reproduced.

## BUG-036

**"Paint the red bricks green" paints the whole model red**

- Severity: **Medium**
- Status: **open**
- Area: manager; cases MAN-08, MAN-09
- Found: 2026-12-23 in version 1.0.2 (source `2e3777202ee52f10`), Linux 6.18.44-fc-v5705

The manager takes the first colour of the sentence and paints everything with it. "Change red to blue" keeps red; on a model built by hand "paint the red bricks green" and even "remove the red bricks" turn all blue, yellow and white bricks red. It says that it is done. Undo brings the colours back.

Steps:

1. Four bricks: red, blue, yellow, white
2. Manager: "paint the red bricks green"

Expected: Only the red brick becomes green, or the manager says that it cannot do this.

Actual:

```text
All four bricks are red.

Test [MAN-08]: AssertionError: "change red to blue" gives 4, expected 1; "change the colour from red to blue" gives 4, expected 1; "paint the red parts black" gives 4, expected 0; "zmien czerwony na niebieski" gives 4, expected 1: expected 4 to be +0 // Object.is equality

Test [MAN-09]: Error: "paint the red bricks green": red 4 becomes green 2, blue, yellow and white stay
expect(received).toBe(expected) // Object.is equality
Expected: "2,1,14,15"
Received: "4,4,4,4"
  201 |   const colours = async () => (await bricks(p)).map(b => b.color).join();
  202 |   await ask(p, 'paint the red bricks green');
> 203 |   expect.soft(await colours(), '"paint the red bricks green": red 4 becomes green 2, blue, yellow and white stay').toBe('2,1,14,15');
      |                                                                                                                    ^
  204 |   await ask(p, 'undo');
  205 |   await ask(p, 'remove the red bricks');
  206 |   expect.soft(await colours(), '"remove the red bricks" must not paint blue, yellow and white bricks red').not.toBe('4,4,4,4');
Error: "remove the red bricks" must not paint blue, yellow and white bricks red
expect(received)
```

Evidence: `AI_TESTER/bugs/evidence/BUG-036-test-failed-1.png`

Suspected place: `src/app/manager.ts:407`, `src/core/manager/intent.ts:105`, `src/core/ai/plan.ts:290`

Recommended repair: Read "from X to Y", "the X bricks Y" and "remove the X bricks" before the general rule: X limits the bricks, Y is the goal. If only a limit is found, ask.

History:

- 2026-12-23 17:02 **open** by tester, version 1.0.2, source `2e3777202ee52f10`: Found and reproduced.

## BUG-037

**The manager does not find parts of the model by Polish names**

- Severity: **Low**
- Status: **open**
- Area: manager; cases MAN-10
- Found: 2026-12-23 in version 1.0.2 (source `2e3777202ee52f10`), Linux 6.18.44-fc-v5705

"Where are the motors?" marks the motors, "Gdzie są silniki?" and "Pokaż koła" say that the model has no such part, which is wrong.

Steps:

1. Open the supercar
2. Manager: "Gdzie są silniki?"

Expected: The motors are marked.

Actual:

```text
The model has no part that matches "silniki".

Test [MAN-10]: Error: expect(received).toMatch(expected)
Expected pattern: /Marked \d+ part/
Received string:  "The model has no part that matches “silniki”.·
Marked parts
Search the library"
  212 |   await manager(p);
  213 |   expect(await ask(p, 'Where are the motors?')).toMatch(/Marked \d+ part/);
> 214 |   expect.soft(await ask(p, 'Gdzie są silniki?')).toMatch(/Marked \d+ part/);
      |                                                  ^
  215 |   expect.soft(await ask(p, 'Pokaż koła')).toMatch(/Marked \d+ part/);
  216 | });
  217 |
Error: expect(received).toMatch(expected)
Expected pattern: /Marked \d+ part/
```

Evidence: `AI_TESTER/bugs/evidence/BUG-037-test-failed-1.png`

Suspected place: `src/app/manager.ts:92`

Recommended repair: Translate the usual words (silnik, koło, koło zębate, oś, okno, drzwi) before matching().

History:

- 2026-12-23 17:02 **open** by tester, version 1.0.2, source `2e3777202ee52f10`: Found and reproduced.

## BUG-038

**Arrow keys push the motor power over 100 % and below 0**

- Severity: **Low**
- Status: **open**
- Area: vehicles; cases VEH-09
- Found: 2026-12-23 in version 1.0.2 (source `2e3777202ee52f10`), Linux 6.18.44-fc-v5705

Typed values are kept between 5 and 100, the arrow keys go past the limits. 130 % makes the motor faster than its real data, -25 % turns it round although "Reverse direction" is off. The number is stored and used in the world.

Steps:

1. Open the supercar, Controls
2. Power 100, press arrow up three times
3. Power 5, press arrow down three times

Expected: 100 and 5

Actual:

```text
130 and -25

Test [VEH-09]: Error: highest value is 100
expect(received).toBeLessThanOrEqual(expected)
Expected: <= 100
Received:    130
  304 |   await expect(f).toHaveValue('100');
  305 |   for (let i = 0; i < 3; i++) await f.press('ArrowUp');
> 306 |   expect.soft(Number(await f.inputValue()), 'highest value is 100').toBeLessThanOrEqual(100);
      |                                                                     ^
  307 |   await f.fill('5');
  308 |   await f.press('Enter');
  309 |   for (let i = 0; i < 3; i++) await f.press('ArrowDown');
Error: lowest value is 5
expect(received).toBeGreaterThanOrEqual(expected)
Expected: >= 5
```

Evidence: `AI_TESTER/bugs/evidence/BUG-038-test-failed-1.png`

Suspected place: `src/app/ui/kit.tsx:140`

Recommended repair: Use the same limits for the arrow keys as in done(), and limit speed when a project is read.

History:

- 2026-12-23 17:02 **open** by tester, version 1.0.2, source `2e3777202ee52f10`: Found and reproduced.

## BUG-039

**The name of an imported LDraw model is wrong or missing**

- Severity: **Low**
- Status: **open**
- Area: files; cases IOX-09
- Found: 2026-12-23 in version 1.0.2 (source `2e3777202ee52f10`), Linux 6.18.44-fc-v5705

A file that has its name only in the line "0 Name:" is called "Imported model", and a file without a title gets the name "ROTSTEP 0 0 0" or "CLEAR" from an order for the viewer.

Steps:

1. Import a file that begins with "0 Name: Cool car.ldr" and "0 Author: Me"
2. Import a file without a title that has a ROTSTEP line

Expected: "Cool car"; the name of the file

Actual:

```text
"Imported model"; "ROTSTEP 0 0 0"

Test [IOX-09]: AssertionError: "0 Name: Cool car.ldr
0 Author: Me
1 4 0 0 0 1 0 0 0 1 0 0 0 1 3001.dat" gives "Imported model", expected "Cool car"; "1 4 0 0 0 1 0 0 0 1 0 0 0 1 3001.dat
0 ROTSTEP 0 0 0
" gives "ROTSTEP 0 0 0", expected "Imported model"; "0 CLEAR
1 4 0 0 0 1 0 0 0 1 0 0 0 1 3001.dat" gives "CLEAR", expected "Imported model": expected 3 to be +0 // Object.is equality
```

Evidence: the output above

Suspected place: `src/core/model/ldraw-io.ts:64`

Recommended repair: Leave out CLEAR, ROTSTEP, SAVE, PAUSE, WRITE, PRINT; use "0 Name:" when there is no title.

History:

- 2026-12-23 17:02 **open** by tester, version 1.0.2, source `2e3777202ee52f10`: Found and reproduced.

## BUG-040

**LDraw files with old Mac line ends are empty, parts of size zero come in unseen**

- Severity: **Low**
- Status: **open**
- Area: files; cases IOX-10
- Found: 2026-12-23 in version 1.0.2 (source `2e3777202ee52f10`), Linux 6.18.44-fc-v5705

A rare case. With CR alone as the line end the whole file is one line, so no part is found. A part whose matrix is all zero is accepted, although it has no size and cannot be seen.

Steps:

1. Import a model saved with CR line ends
2. Import a part line with nine zeros as its matrix

Expected: 1 part; 0 parts and a note

Actual:

```text
0 parts; 1 invisible part

Test [IOX-10]: AssertionError: old Mac: expected +0 to be 1 // Object.is equality
AssertionError: a part of size zero: expected 1 to be +0 // Object.is equality
```

Evidence: the output above

Suspected place: `src/core/model/ldraw-io.ts:50`

Recommended repair: Split at /\r\n?|\n/ and leave out parts whose determinant is close to 0.

History:

- 2026-12-23 17:02 **open** by tester, version 1.0.2, source `2e3777202ee52f10`: Found and reproduced.

## BUG-041

**Polish letters disappear from the names of exported files**

- Severity: **Low**
- Status: **open**
- Area: files; cases IOX-11
- Found: 2026-12-23 in version 1.0.2 (source `2e3777202ee52f10`), Linux 6.18.44-fc-v5705

The project "Żółty dźwig" is exported as "ty dwig.brick". The title inside the LDraw file is cut in the same way, so the name is also lost after importing it again. A name in another alphabet disappears completely. Lab.tsx does the same with the report of a test.

Steps:

1. Name the project "Żółty dźwig"
2. Export project, Export LDraw

Expected: "Żółty dźwig.brick", first line "0 Żółty dźwig"

Actual:

```text
"ty dwig.brick", "0 ty dwig"

Test [IOX-11]: Error: expect(received).toBe(expected) // Object.is equality
Expected: "Żółty dźwig.brick"
Received: "ty dwig.brick"
  227 |   };
  228 |   const a = await get('Export project');
> 229 |   expect.soft(a.name).toBe('Żółty dźwig.brick');
      |                       ^
  230 |   const b = await get(/ldr/);
  231 |   expect.soft(b.name).toBe('Żółty dźwig.ldr');
  232 |   expect.soft(b.text.split(/\r?\n/)[0], 'first line of the file: the name of the model').toBe('0 Żółty dźwig');
Error: expect(received).toBe(expected) // Object.is equality
Expected: "Żółty dźwig.ldr"
Received: "ty dwig.ldr"
  229 |   expect.soft(a.name).toBe('Żółty dźwig.brick');
```

Evidence: `AI_TESTER/bugs/evidence/BUG-041-test-failed-1.png`

Suspected place: `src/app/studio.ts:298`, `src/app/studio.ts:302`, `src/app/lab/Lab.tsx:361`

Recommended repair: Remove only what file systems forbid: \ / : * ? " < > | and control characters; keep all letters (\p{L}).

History:

- 2026-12-23 17:02 **open** by tester, version 1.0.2, source `2e3777202ee52f10`: Found and reproduced.

## BUG-042

**Own parts are missing in an exported project, and nobody is told**

- Severity: **Medium**
- Status: **open**
- Area: files; cases IOX-12
- Found: 2026-12-23 in version 1.0.2 (source `2e3777202ee52f10`), Linux 6.18.44-fc-v5705

Own parts are stored apart from the projects. "Export project" writes only their number. On another computer, or after the browser data were cleared, these bricks cannot be shown. The person who exports a copy to keep or to give away gets only "Project exported".

Steps:

1. Add your own part (block.dat)
2. Use it in a project
3. Export project, look into the file

Expected: The shape of the part is in the file (the format already has the field "custom"), or a clear message.

Actual:

```text
The file names "my-block" but does not contain it; the program says "Project exported".

Test [IOX-12]: Error: shape of the part in the file: false; the program said: Project exported
expect(received).toBe(expected) // Object.is equality
Expected: true
Received: false
  436 |     inside || /own part|my parts/i.test(said),
  437 |     `shape of the part in the file: ${inside}; the program said: ${said.replace(/\n/g, ' ')}`,
> 438 |   ).toBe(true);
      |     ^
  439 | });
  440 |
```

Evidence: `AI_TESTER/bugs/evidence/BUG-042-test-failed-1.png`

Suspected place: `src/app/studio.ts:299`, `src/core/project/project.ts:41`, `src/app/customparts.ts:27`

Recommended repair: Write the used own parts into "custom" when exporting and offer them to restore() when importing, with the same checks as for a .dat file.

History:

- 2026-12-23 17:02 **open** by tester, version 1.0.2, source `2e3777202ee52f10`: Found and reproduced.

## BUG-043

**"1 visible parts" in the list of savings**

- Severity: **Low**
- Status: **open**
- Area: cost; cases CNT-06
- Found: 2026-12-23 in version 1.0.2 (source `2e3777202ee52f10`), Linux 6.18.44-fc-v5705

The number and the word do not fit when a saving concerns one brick. BUG-018 was the same at another place.

Steps:

1. Two red bricks 2 x 4 and one in a rare colour
2. Manual, Cost, Find savings

Expected: "1 visible part"

Actual:

```text
"1 visible parts"

Test [CNT-06]: Error: expect(locator).toHaveText(expected) failed
Locator: getByText(/^1 (visible|hidden) parts?$/).first()
Expected pattern: /^1 (visible|hidden) part$/
Received string:  "1 visible parts"
Timeout: 15000ms
Call log:
  - Expect "toHaveText" getByText(/^1 (visible|hidden) parts?$/).first() with timeout 15000ms
  - waiting for getByText(/^1 (visible|hidden) parts?$/).first()
    33 × locator resolved to <div>1 visible parts</div>
       - unexpected value "1 visible parts"
  246 |   const line = p.getByText(/^1 (visible|hidden) parts?$/);
  247 |   await expect(line.first()).toBeVisible();
> 248 |   await expect(line.first()).toHaveText(/^1 (visible|hidden) part$/);
      |                              ^
```

Evidence: `AI_TESTER/bugs/evidence/BUG-043-test-failed-1.png`

Suspected place: `src/app/manual/Manual.tsx:309`

Recommended repair: Use count(), as elsewhere.

History:

- 2026-12-23 17:02 **open** by tester, version 1.0.2, source `2e3777202ee52f10`: Found and reproduced.

## BUG-044

**The ring around the chosen colour is cut off in the first row and at the sides**

- Severity: **Low**
- Status: **open**
- Area: visual; cases VIS-16
- Found: 2026-12-23 in version 1.0.2 (source `2e3777202ee52f10`), Linux 6.18.44-fc-v5705

Seen on the pictures of Build in all sizes and in both themes: the ring needs 4 pixels, the box around the palette leaves 2. Red, the colour every new project starts with, is in the first row, so this is the first thing one sees.

Steps:

1. Open Build
2. Look at the red field in the palette

Expected: A complete ring

Actual:

```text
The upper edge of the ring is missing; in the first and last column a side too.

Test [VIS-16]: Error: expect(received).toEqual(expected) // deep equality
- Expected  - 1
+ Received  + 7
- Array []
+ Array [
+   "Dark Grey: top 2.0 px of room for a mark of 4 px",
+   "Dark Grey: left 2.0 px of room for a mark of 4 px",
+   "White: top 2.0 px of room for a mark of 4 px",
+   "Fabuland Brown: top 2.0 px of room for a mark of 4 px",
+   "Fabuland Brown: right 2.0 px of room for a mark of 4 px",
+ ]
  340 |       if (r[s] < r.ring - 0.5) cut.push(`${r.name}: ${s} ${r[s].toFixed(1)} px of room for a mark of ${r.ring} px`);
  341 |   }
> 342 |   expect(cut).toEqual([]);
```

Evidence: `AI_TESTER/bugs/evidence/BUG-044-palette-ring.png`

Suspected place: `src/app/panels/Parts.tsx:462`, `src/app/theme.css:750`

Recommended repair: padding: 4 for the palette box.

History:

- 2026-12-23 17:02 **open** by tester, version 1.0.2, source `2e3777202ee52f10`: Found and reproduced.

## BUG-045

**In the light theme the empty part of sliders is nearly black**

- Severity: **Low**
- Status: **open**
- Area: visual; cases VIS-17
- Found: 2026-12-23 in version 1.0.2 (source `2e3777202ee52f10`), Linux 6.18.44-fc-v5705

The empty rest of the track stands out much more than the yellow filled part, so the slider seems to be full. The browser picks a dark track itself because the accent colour is light. Seen in the test lab in all three sizes.

Steps:

1. Settings: Light
2. Test lab, look at "Height"

Expected: A quiet grey track, as in the dark theme

Actual:

```text
An almost black bar; contrast 11 to 1 for the empty part, 1.5 to 1 for the filled part.

Test [VIS-17]: Error: Light theme: contrast of the empty part 11.1, of the filled part 1.5
expect(received).toBeLessThanOrEqual(expected)
Expected: <= 1.5303924431985536
Received:    11.086786514134864
  377 |     expect
  378 |       .soft(c.empty, `${theme} theme: contrast of the empty part ${c.empty.toFixed(1)}, of the filled part ${c.full.toFixed(1)}`)
> 379 |       .toBeLessThanOrEqual(c.full);
      |        ^
  380 |   }
  381 | });
  382 |
```

Evidence: `AI_TESTER/bugs/evidence/BUG-045-slider-light.png`

Suspected place: `src/app/theme.css:930`

Recommended repair: Draw the track with own colours (appearance: none and ::-webkit-slider-runnable-track, ::-moz-range-track).

History:

- 2026-12-23 17:03 **open** by tester, version 1.0.2, source `2e3777202ee52f10`: Found and reproduced.

