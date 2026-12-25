# Bug list

> Written by `npm run qa`. The source is one JSON file per bug in this folder. How to register one: [BUG_REPORT_TEMPLATE.md](../BUG_REPORT_TEMPLATE.md).

63 bugs, 0 open.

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
- 2026-12-24 15:22 **reopened** by tester, version 1.2.0-beta.1, source `64cdab1a00868658`: Executed again: still failing in VEH-06.
- 2026-12-24 15:59 **fixed** by developer, version 1.2.0, source `bd29f831ff9dfddc`: The crane and the excavator use linear actuators now, and their screws slipped in the simulation (see BUG-020). With enough solver steps both tests of the world pass again.
- 2026-12-24 16:37 **verified** by tester, version 1.2.0, source `bd29f831ff9dfddc`: Executed again: VEH-06 passed.

## BUG-020

**Arms pass through their own machine**

- Severity: **High**
- Status: **verified**
- Area: mechanics; cases MEC-06, MEC-08
- Found: 2026-12-23 in version 1.0.2 (source `2e3777202ee52f10`), Linux 6.18.44-fc-v5705

Reported by the user with a screen recording. In the World the boom of the excavator turns on through its own motor, cab and body. Reproduced in the core: excavator Boom turns 209 degrees with up to 109 overlapping pairs of parts, the stick goes through the gear and the motor, the crane's boom and hook go through beams and body. All bodies of one machine share a collision group that excludes itself, and hinges have no limits, so nothing stops a moving part at its own machine.

Steps:

1. Build: open the example excavator
2. World: hold the lever Boom up for ten seconds
3. Watch the arm and the cab

Expected: The arm stops just before it touches the cab. The other direction stays free.

Actual:

```text
The arm turns on through motor, cab and body.
```

Evidence: `AI_TESTER/bugs/evidence/BUG-020-ev20.png`

Suspected place: `src/core/sim/simulation.ts:398`, `src/core/sim/simulation.ts:574`

Recommended repair: Look a little ahead in the direction each hinge turns, with the real shape of the parts, and stop the motor and the hinge before the touch.

History:

- 2026-12-23 16:43 **open** by tester, version 1.0.2, source `2e3777202ee52f10`: Found and reproduced.
- 2026-12-23 16:51 **fixed** by developer, version 1.0.3, source `b00a712917e3e638`: New src/core/sim/stops.ts: thirty times a second the moving side of every hinge is laid over the rest of the machine a little ahead of its movement, in the real shape of the parts. The hinge gets an end stop before the first touch, its motor slows down and holds, and the World names the two parts.
- 2026-12-23 16:52 **verified** by tester, version 1.0.3, source `b00a712917e3e638`: Executed again: MEC-06, MEC-08 passed.
- 2026-12-24 15:22 **reopened** by tester, version 1.2.0-beta.1, source `64cdab1a00868658`: Executed again: still failing in MEC-06.
- 2026-12-24 15:59 **fixed** by developer, version 1.2.0, source `bd29f831ff9dfddc`: Models with worm gears and screws get as many solver steps as models with chains, and the nut follows its screw four times as closely. A boom no longer reads as 60 g.
- 2026-12-24 16:37 **verified** by tester, version 1.2.0, source `bd29f831ff9dfddc`: Executed again: MEC-06, MEC-08 passed.

## BUG-021

**Upper part of robot, mech and tank hits the lower part when it turns**

- Severity: **Medium**
- Status: **verified**
- Area: ai; cases MEC-07, AIC-12
- Found: 2026-12-23 in version 1.0.2 (source `2e3777202ee52f10`), Linux 6.18.44-fc-v5705

The AI builder keeps free room for the turning platform only up to a radius of 122 LDU and not in the layer of its lowest plates. The corners of the platform reach 148 LDU. The robot's legs stand one layer too high, and studs of the tank's hull stand in the way of the turret. A model built from real parts would jam.

Steps:

1. Open the example robot
2. World: hold the lever Slew

Expected: The upper part turns all the way round without touching anything.

Actual:

```text
Plates of the platform pass through slopes and tiles of the legs.
```

Evidence: the output above

Suspected place: `src/core/ai/generators.ts:523`, `src/core/ai/generators.ts:561`

Recommended repair: Reserve the whole room that the platform sweeps. Check every moving assembly over its full travel before a model is handed over.

History:

- 2026-12-23 16:43 **open** by tester, version 1.0.2, source `2e3777202ee52f10`: Found and reproduced.
- 2026-12-23 16:51 **fixed** by developer, version 1.0.3, source `b00a712917e3e638`: The AI builder now keeps the whole room free that the turning platform sweeps, radius 158 LDU, with a gap for studs.
- 2026-12-23 16:52 **verified** by tester, version 1.0.3, source `b00a712917e3e638`: Executed again: MEC-07, AIC-12 passed.

## BUG-022

**A rolling model hops on the lab floor far from the centre**

- Severity: **High**
- Status: **verified**
- Area: lab; cases LAB-08, LAB-09
- Found: 2026-12-23 in version 1.0.3 (source `a8cd986c7c4de62b`), Linux 6.18.44-fc-v5705

The floor was a very large slab. Far from its centre the rounding of its contact points lifts a rolling model by millimetres and throws it back. A run-up of 20 m or more ended with a wrong speed at the wall.

Steps:

1. Test lab: crash test
2. Distance 20 m, 5 m/s
3. Follow the height of the wheels

Expected: The wheels stay on the floor and the speed at the wall is the one that was set.

Actual:

```text
The model hops and arrives slower and turned.
```

Evidence: the output above

Suspected place: `src/core/lab/lab.ts:546`

Recommended repair: Use an endless plane as floor.

History:

- 2026-12-23 18:01 **open** by tester, version 1.0.3, source `a8cd986c7c4de62b`: Found and reproduced.
- 2026-12-23 18:01 **fixed** by developer, version 1.0.3, source `a8cd986c7c4de62b`: The floor is an endless plane.
- 2026-12-23 22:56 **verified** by tester, version 1.1.0, source `f65da6c199882cf4`: Executed again: LAB-08, LAB-09 passed.

## BUG-023

**Collision of two models: the energy does not fit the speed**

- Severity: **High**
- Status: **verified**
- Area: lab; cases LAB-10
- Found: 2026-12-23 in version 1.0.3 (source `a8cd986c7c4de62b`), Linux 6.18.44-fc-v5705

When a model meets a second one, only the contact work of one of them was used to decide which joints open. The other one took no damage, and the total did not fit the energy of both.

Steps:

1. Test lab: collision with a twin, 2 m/s each

Expected: Both models take damage of the same order.

Actual:

```text
One model is destroyed, the other one stays whole.
```

Evidence: the output above

Suspected place: `src/core/sim/simulation.ts:1`

Recommended repair: Share the work of a contact between both bodies.

History:

- 2026-12-23 18:01 **open** by tester, version 1.0.3, source `a8cd986c7c4de62b`: Found and reproduced.
- 2026-12-23 18:01 **fixed** by developer, version 1.0.3, source `a8cd986c7c4de62b`: The work of a contact is shared between both models.
- 2026-12-23 22:56 **verified** by tester, version 1.1.0, source `f65da6c199882cf4`: Executed again: LAB-10 passed.

## BUG-024

**Load test: the plate slides off a pitched roof and the weight still grows**

- Severity: **Medium**
- Status: **verified**
- Area: lab; cases LAB-20
- Found: 2026-12-23 in version 1.0.3 (source `a8cd986c7c4de62b`), Linux 6.18.44-fc-v5705

The plate with the weights was a free body. On a gable roof it slid down and lay beside the house, while the test went on to add load in the calculation. The picture did not show what was computed.

Steps:

1. Open the example house
2. Test lab: Load
3. Run the test

Expected: The plate stays on the roof until something breaks.

Actual:

```text
The plate lies on the floor beside the house at 1 kg, the report says that the house gave way at 5.5 kg.
```

Evidence: the output above

Suspected place: `src/core/lab/lab.ts:1`

Recommended repair: Guide the plate like the plate of a press.

History:

- 2026-12-23 18:01 **open** by tester, version 1.0.3, source `a8cd986c7c4de62b`: Found and reproduced.
- 2026-12-23 18:01 **fixed** by developer, version 1.0.3, source `a8cd986c7c4de62b`: The plate is guided: it can only go up and down.
- 2026-12-23 22:56 **verified** by tester, version 1.1.0, source `f65da6c199882cf4`: Executed again: LAB-20 passed.

## BUG-025

**Loose parts dip through the floor for a moment**

- Severity: **Medium**
- Status: **verified**
- Area: lab; cases LAB-14
- Found: 2026-12-23 in version 1.0.3 (source `a8cd986c7c4de62b`), Linux 6.18.44-fc-v5705

Fast parts and hail went up to 2 cm into the floor for one step, because the continuous collision detection of the physics library does not work with an endless plane.

Steps:

1. Test lab: crash at 8 m/s
2. Look at the height of every loose part at every step

Expected: No part is ever below the floor.

Actual:

```text
Single parts are 2 cm below it for one step.
```

Evidence: the output above

Suspected place: `src/core/sim/simulation.ts:1`

Recommended repair: Predict contacts for fast bodies (soft CCD).

History:

- 2026-12-23 18:01 **open** by tester, version 1.0.3, source `a8cd986c7c4de62b`: Found and reproduced.
- 2026-12-23 18:01 **fixed** by developer, version 1.0.3, source `a8cd986c7c4de62b`: Soft CCD predicts contacts of fast bodies.
- 2026-12-23 22:56 **verified** by tester, version 1.1.0, source `f65da6c199882cf4`: Executed again: LAB-14 passed.

## BUG-026

**A whole model hangs in the air without moving**

- Severity: **Critical**
- Status: **verified**
- Area: physics; cases PHY-12, SUS-06
- Found: 2026-12-23 in version 1.0.3 (source `26f26bdcac4e8ebb`), Linux 6.18.44-fc-v5705

A drive shaft that gets no share of the motor torque led to 0/0 in the friction that holds it. The result was no number, and the whole model stood still in the air. Found and repaired while version 1.1.0 was being made; entered here afterwards.

Steps:

1. Put a truck chassis with a driven solid axle into the World
2. Look at its height

Expected: It falls and stands on its wheels.

Actual:

```text
It stays where it was put, motionless.
```

Evidence: the output above

Suspected place: `src/core/sim/simulation.ts:1`

Recommended repair: Give a shaft without load no friction instead of dividing by zero.

History:

- 2026-12-23 22:51 **open** by tester, version 1.0.3, source `26f26bdcac4e8ebb`: Found and reproduced.
- 2026-12-23 22:51 **fixed** by developer, version 1.0.3, source `26f26bdcac4e8ebb`: stick() returns 0 when there is nothing to hold.
- 2026-12-23 22:56 **verified** by tester, version 1.1.0, source `f65da6c199882cf4`: Executed again: PHY-12, SUS-06 passed.

## BUG-027

**Trucks with a swinging driven axle are four times too slow**

- Severity: **High**
- Status: **verified**
- Area: mechanics; cases MEC-09
- Found: 2026-12-23 in version 1.0.3 (source `26f26bdcac4e8ebb`), Linux 6.18.44-fc-v5705

The motor was eased off as if the axle itself were about to hit an end stop, because the axle swings around its own drive shaft. Found and repaired while version 1.1.0 was being made; entered here afterwards.

Steps:

1. Drive a truck chassis with a solid rear axle beside one with springs on every wheel

Expected: Both reach the same speed.

Actual:

```text
The first reaches a quarter of it.
```

Evidence: the output above

Suspected place: `src/core/sim/drivetrain.ts:1`

Recommended repair: Tell the hinges a motor drives from those that only carry the shaft.

History:

- 2026-12-23 22:51 **open** by tester, version 1.0.3, source `26f26bdcac4e8ebb`: Found and reproduced.
- 2026-12-23 22:51 **fixed** by developer, version 1.0.3, source `26f26bdcac4e8ebb`: Gear trains keep a second set of rows with the carrying hinges held still.
- 2026-12-23 22:56 **verified** by tester, version 1.1.0, source `f65da6c199882cf4`: Executed again: MEC-09 passed.
- 2026-12-24 15:22 **reopened** by tester, version 1.2.0-beta.1, source `64cdab1a00868658`: Executed again: still failing in MEC-09.
- 2026-12-24 15:59 **fixed** by developer, version 1.2.0, source `bd29f831ff9dfddc`: The program was right: tracks are driven by drive+turn and drive-turn, and the test only pressed controls called drive. The test now presses both.
- 2026-12-24 16:37 **verified** by tester, version 1.2.0, source `bd29f831ff9dfddc`: Executed again: MEC-09 passed.

## BUG-028

**"Niezależne zawieszenie" is read as its opposite**

- Severity: **High**
- Status: **verified**
- Area: ai; cases AIC-13, SUS-03
- Found: 2026-12-23 in version 1.0.3 (source `26f26bdcac4e8ebb`), Linux 6.18.44-fc-v5705

The word for "solid" was found inside the word for "independent". Found and repaired while version 1.1.0 was being made; entered here afterwards.

Steps:

1. Describe "samochód terenowy z niezależnym zawieszeniem"

Expected: Wishbones on every wheel.

Actual:

```text
A solid axle is planned.
```

Evidence: the output above

Suspected place: `src/core/ai/wishes.ts:1`

Recommended repair: Look for whole words only.

History:

- 2026-12-23 22:51 **open** by tester, version 1.0.3, source `26f26bdcac4e8ebb`: Found and reproduced.
- 2026-12-23 22:51 **fixed** by developer, version 1.0.3, source `26f26bdcac4e8ebb`: Word boundaries, and a rule of its own for "niezależny".
- 2026-12-23 22:56 **verified** by tester, version 1.1.0, source `f65da6c199882cf4`: Executed again: AIC-13, SUS-03 passed.

## BUG-029

**Robots and excavators cannot be steered**

- Severity: **High**
- Status: **verified**
- Area: vehicles; cases VEH-02, VEH-05
- Found: 2026-12-23 in version 1.0.3 (source `26f26bdcac4e8ebb`), Linux 6.18.44-fc-v5705

After end stops were added for moving arms, the wheels or tracks that steer a machine were held back. Found and repaired while version 1.1.0 was being made; entered here afterwards.

Steps:

1. Build a robot and an excavator
2. Steer left and right, standing and driving

Expected: They turn the way they are steered.

Actual:

```text
They go straight on.
```

Evidence: the output above

Suspected place: `src/core/sim/simulation.ts:1`

Recommended repair: Do not let a stop hold a joint that can turn all the way round.

History:

- 2026-12-23 22:51 **open** by tester, version 1.0.3, source `26f26bdcac4e8ebb`: Found and reproduced.
- 2026-12-23 22:51 **fixed** by developer, version 1.0.3, source `26f26bdcac4e8ebb`: Joints that turn freely have no stop; servos and skid steering hold their course.
- 2026-12-23 22:56 **verified** by tester, version 1.1.0, source `f65da6c199882cf4`: Executed again: VEH-02, VEH-05 passed.

## BUG-030

**Left and right are swapped in reports**

- Severity: **Medium**
- Status: **verified**
- Area: editor; cases SUS-05, EDT-10, AIC-17
- Found: 2026-12-23 in version 1.0.3 (source `26f26bdcac4e8ebb`), Linux 6.18.44-fc-v5705

The names of wheels in the exploded view and the weight report were mirrored, because the model looks towards -z. Found and repaired while version 1.1.0 was being made; entered here afterwards.

Steps:

1. Put a weight on the left side of a car
2. Read which side carries more

Expected: The left side.

Actual:

```text
The right side.
```

Evidence: the output above

Suspected place: `src/core/analysis/insight.ts:36`

Recommended repair: Work out the side from the direction the vehicle looks in.

History:

- 2026-12-23 22:51 **open** by tester, version 1.0.3, source `26f26bdcac4e8ebb`: Found and reproduced.
- 2026-12-23 22:51 **fixed** by developer, version 1.0.3, source `26f26bdcac4e8ebb`: One function names the corner for all reports.
- 2026-12-23 22:56 **verified** by tester, version 1.1.0, source `f65da6c199882cf4`: Executed again: SUS-05, EDT-10, AIC-17 passed.

## BUG-031

**The views cover the button ROZŁÓŻ KONSTRUKCJĘ in a small window**

- Severity: **Medium**
- Status: **verified**
- Area: visual; cases VIS-17
- Found: 2026-12-23 in version 1.0.3 (source `26f26bdcac4e8ebb`), Linux 6.18.44-fc-v5705

At 1024 pixels the bar with 3D, front, side and top lay on the button. Found and repaired while version 1.1.0 was being made; entered here afterwards.

Steps:

1. Open a model in a window 1024 pixels wide
2. Click the button

Expected: The model comes apart.

Actual:

```text
The click changes the view.
```

Evidence: the output above

Suspected place: `src/app/theme.css:1`

Recommended repair: Move the button up when the picture is narrow.

History:

- 2026-12-23 22:51 **open** by tester, version 1.0.3, source `26f26bdcac4e8ebb`: Found and reproduced.
- 2026-12-23 22:51 **fixed** by developer, version 1.0.3, source `26f26bdcac4e8ebb`: The button sits above the bar in narrow windows.
- 2026-12-23 22:56 **verified** by tester, version 1.1.0, source `f65da6c199882cf4`: Executed again: VIS-17 passed.

## BUG-032

**Older sets with letters or points in their number are not found**

- Severity: **Medium**
- Status: **verified**
- Area: sets; cases SFC-01, SFC-02
- Found: 2026-12-23 in version 1.0.3 (source `26f26bdcac4e8ebb`), Linux 6.18.44-fc-v5705

Of 2,829 set numbers tried, 238 gave no result and 24 led to another set, for example K7896-1 and 700.1-1. Found by the test that takes a hundred sets at random.

Steps:

1. Open Find, official sets
2. Type K7896

Expected: The set K7896-1.

Actual:

```text
No set in the list matches.
```

Evidence: the output above

Suspected place: `src/core/sets/sets.ts:1`

Recommended repair: Compare the whole number before splitting it into words.

History:

- 2026-12-23 22:51 **open** by tester, version 1.0.3, source `26f26bdcac4e8ebb`: Found and reproduced.
- 2026-12-23 22:51 **fixed** by developer, version 1.0.3, source `26f26bdcac4e8ebb`: Whole numbers are looked up first, in any case of letters.
- 2026-12-23 22:56 **verified** by tester, version 1.1.0, source `f65da6c199882cf4`: Executed again: SFC-01, SFC-02 passed.

## BUG-033

**Polish texts do not fit in a small window**

- Severity: **Low**
- Status: **verified**
- Area: language; cases LNG-04
- Found: 2026-12-23 in version 1.0.3 (source `26f26bdcac4e8ebb`), Linux 6.18.44-fc-v5705

The button "Pełne" covered the colour sample, the camera "Zbliżenie" stood outside its bar in the laboratory, and the power of a motor could not be read.

Steps:

1. Set the language to Polish and the window to 1024 pixels
2. Open Build, Controls and the Test lab

Expected: Everything is inside its panel and can be read.

Actual:

```text
Three controls are covered, cut off or outside.
```

Evidence: the output above

Suspected place: `src/app/theme.css:1`

Recommended repair: Let these rows break.

History:

- 2026-12-23 22:51 **open** by tester, version 1.0.3, source `26f26bdcac4e8ebb`: Found and reproduced.
- 2026-12-23 22:51 **fixed** by developer, version 1.0.3, source `26f26bdcac4e8ebb`: The rows break onto a second line; the field for the power is wider.
- 2026-12-23 22:56 **verified** by tester, version 1.1.0, source `f65da6c199882cf4`: Executed again: LNG-04 passed.
- 2026-12-24 20:33 **reopened** by tester, version 1.3.0, source `7d04a1cf5cb4ec7b`: Executed again: still failing in LNG-04.
- 2026-12-24 21:05 **verified** by tester, version 1.3.0, source `d38fb6258134a780`: Executed again: LNG-04 passed.

## BUG-034

**Find leads nowhere when a set number is typed among the constructions**

- Severity: **Low**
- Status: **verified**
- Area: sets; cases SFC-07
- Found: 2026-12-23 in version 1.0.3 (source `26f26bdcac4e8ebb`), Linux 6.18.44-fc-v5705

Inside a project the window opens on the constructions. A set number typed there only gave "No construction matches."

Steps:

1. Open Find inside a project
2. Type 42115

Expected: The window says that an official set was found.

Actual:

```text
It says that nothing matches.
```

Evidence: the output above

Suspected place: `src/app/ui/Find.tsx:1`

Recommended repair: Show what the other tabs have.

History:

- 2026-12-23 22:51 **open** by tester, version 1.0.3, source `26f26bdcac4e8ebb`: Found and reproduced.
- 2026-12-23 22:51 **fixed** by developer, version 1.0.3, source `26f26bdcac4e8ebb`: A line with the number of results on the other tabs, one click away.
- 2026-12-23 22:56 **verified** by tester, version 1.1.0, source `f65da6c199882cf4`: Executed again: SFC-07 passed.

## BUG-035

**English words are left in Polish laboratory reports, part categories and colours**

- Severity: **Low**
- Status: **verified**
- Area: language; cases LNG-04, LNG-05
- Found: 2026-12-23 in version 1.1.0 (source `f65da6c199882cf4`), Linux 6.18.44-fc-v5705

Seen on a picture of the report after a crash: "Zatrzymano 4 cm od celu: wall". Only whole texts were compared before, so a single forgotten word inside a sentence was not noticed. Also left: "height" (wrecking ball), "turns" (endurance), some 25 categories of parts, 25 rare colours and the names of 21 parts that the built-in models use. A crash into loose blocks also gives the distance to a wall that is not there.

Steps:

1. Set the language to Polish
2. Run the crash test, the wrecking ball and the endurance test
3. Open the list of categories and the rare colours

Expected: No English word is left, apart from brand names.

Actual:

```text
Zatrzymano: 4 cm od celu: wall
```

Evidence: the output above

Suspected place: `src/core/lab/lab.ts:793`, `src/app/i18n/pl-core.ts:273`, `src/app/i18n/pl-parts.ts:1`

Recommended repair: Translate the sentences as a whole and compare every word of a Polish text with the words of the English ones.

History:

- 2026-12-23 23:54 **open** by tester, version 1.1.0, source `f65da6c199882cf4`: Found and reproduced.
- 2026-12-24 00:25 **fixed** by developer, version 1.1.0, source `7159373b19d1313a`: Sentences are translated as a whole; kinds of parts, rare colours and the parts of the built-in models have Polish names; a crash into blocks names the blocks.
- 2026-12-24 00:29 **reopened** by tester, version 1.1.0, source `7159373b19d1313a`: Executed again: still failing in LNG-05.
- 2026-12-24 00:31 **fixed** by developer, version 1.1.0, source `bce5f478a0a534f5`: The last leftover, the infrared lens colour, has a Polish name too.
- 2026-12-24 00:35 **verified** by tester, version 1.1.0, source `bce5f478a0a534f5`: Executed again: LNG-04, LNG-05 passed.
- 2026-12-24 20:33 **reopened** by tester, version 1.3.0, source `7d04a1cf5cb4ec7b`: Executed again: still failing in LNG-04.
- 2026-12-24 21:05 **verified** by tester, version 1.3.0, source `d38fb6258134a780`: Executed again: LNG-04, LNG-05 passed.

## BUG-036

**The manager answers partly in English and does not understand three Polish questions**

- Severity: **Low**
- Status: **verified**
- Area: language; cases LNG-06
- Found: 2026-12-24 in version 1.1.0 (source `bba1bbe724ba22ed`), Linux 6.18.44-fc-v5705

The answer about the cost begins "szacunkowo at", and the lists of parts in the answers have English names and colours, although the program has Polish ones. "Jaką ma siłę ciągu?" and "podsumuj projekt" are not understood, and "pokaż słabe punkty" looks for a part of that name.

Steps:

1. Set the language to Polish and open the off-road vehicle
2. Ask: ile to kosztuje? jakie części są w modelu? jaką ma siłę ciągu? pokaż słabe punkty

Expected: Whole answers in Polish.

Actual:

```text
szacunkowo at €222,07 za 1 957 części ... 203× Plate 1 x 1, Dark Green (3024)
```

Evidence: the output above

Suspected place: `src/app/i18n/pl-core.ts:80`, `src/core/manager/intent.ts:270`

Recommended repair: Translate the sentence as a whole; let the lines of a list use the names of parts and colours.

History:

- 2026-12-24 00:24 **open** by tester, version 1.1.0, source `bba1bbe724ba22ed`: Found and reproduced.
- 2026-12-24 00:25 **fixed** by developer, version 1.1.0, source `7159373b19d1313a`: The cost sentence has its own translation, lines of lists use the Polish names of parts and colours, and the three questions are understood.
- 2026-12-24 00:29 **verified** by tester, version 1.1.0, source `7159373b19d1313a`: Executed again: LNG-06 passed.
- 2026-12-24 01:02 **reopened** by tester, version 1.1.0, source `bce5f478a0a534f5`: Executed again: still failing in LNG-06.
- 2026-12-24 01:13 **fixed** by developer, version 1.1.0, source `a100b69ccaba6130`: The answers were right; the test waited only 150 s for a crash that took 150.4 s beside two other tests. It now waits longer.
- 2026-12-24 01:43 **verified** by tester, version 1.1.0, source `a100b69ccaba6130`: Executed again: LNG-06 passed.
- 2026-12-24 15:22 **reopened** by tester, version 1.2.0-beta.1, source `64cdab1a00868658`: Executed again: still failing in LNG-06.
- 2026-12-24 16:03 **fixed** by developer, version 1.2.0, source `bd29f831ff9dfddc`: A title followed by a colon is translated like one followed by a full stop. All questions of LNG-06 were asked again in Polish: no English word is left.
- 2026-12-24 16:37 **verified** by tester, version 1.2.0, source `bd29f831ff9dfddc`: Executed again: LNG-06 passed.
- 2026-12-25 01:27 **reopened** by tester, version 1.4.0, source `35a3cb2bc690b6c7`: Executed again: still failing in LNG-06.
- 2026-12-25 01:33 **fixed** by developer, version 1.4.0, source `288518aa1683c6e7`: A rule for headings, new in 1.4.0, also refused headings that are translations of their own, so "Marked 2 parts:" stayed English. A developer test now tries every translation with a gap.
- 2026-12-25 02:06 **verified** by tester, version 1.4.0, source `288518aa1683c6e7`: Executed again: LNG-06 passed.

## BUG-037

**A crash report shows an impossible force of millions of newtons**

- Severity: **Medium**
- Status: **verified**
- Area: lab; cases LAB-21
- Found: 2026-12-24 in version 1.1.0 (source `a100b69ccaba6130`), Linux 6.18.44-fc-v5705

After the off-road vehicle has broken at the wall, pieces are wedged between each other, the wall and the floor. The contact solver then reports forces it has not applied (up to 12 million N), and the report shows them as the highest force. The same forces made the pieces freeze for some tenths of a second, because a loss of energy was worked out from them.

Steps:

1. Open the off-road vehicle
2. Test lab, Crash, distance 5 m, speed 4 m/s, start
3. Read "Highest force" in the report

Expected: About 1,400 to 2,400 N: 2 kg stopped from 4 m/s within one step of 1/240 s need 1,900 N.

Actual:

```text
2,838,934.7 N
```

Evidence: the output above

Suspected place: `src/core/sim/simulation.ts:1287`

Recommended repair: Limit each reported contact force to what the momentum, the weight and driven plates can give in one step.

History:

- 2026-12-24 01:13 **open** by tester, version 1.1.0, source `a100b69ccaba6130`: Found and reproduced.
- 2026-12-24 01:13 **fixed** by developer, version 1.1.0, source `a100b69ccaba6130`: Contact forces are cut down to what momentum, weight and driven plates can give in one step; the reports of tests without wedged pieces are unchanged.
- 2026-12-24 01:44 **reopened** by tester, version 1.1.0, source `da484011908430c9`: Executed again: still failing in LAB-21.
- 2026-12-24 01:44 **fixed** by developer, version 1.1.0, source `a100b69ccaba6130`: Contact forces are cut down to what momentum, weight and driven plates can give in one step; the reports of tests without wedged pieces are unchanged.
- 2026-12-24 01:45 **verified** by tester, version 1.1.0, source `a100b69ccaba6130`: Executed again: LAB-21 passed.

## BUG-038

**The grey shock absorber is twice as strong as the real one**

- Severity: **Medium**
- Status: **verified**
- Area: mechanics; cases SUS-08
- Found: 2026-12-24 in version 1.1.1 (source `862e4fe50f448717`), Linux 6.18.44-fc-v5705

Shock absorber 76138 (grey, the one used in most sets) had the strength of the yellow one, 1,135 g instead of about 530 g. Its LDraw name calls it stiff, builders and shops know it as the soft one. Cars built by the program sat on springs that hardly moved. The softer replacement the program proposed (41838) is in no set known to Rebrickable.

Steps:

1. Ask for an independent suspension
2. Look at the shock absorbers in the test lab
3. Compare with the measurements at Eurobricks, topics 41909 and 103445

Expected: 76138 gives way completely under 430 to 650 g, 76537 under 1,050 to 1,350 g.

Actual:

```text
76138 needs 1,135 g. Test: 'grey: expected 1135 to be less than 650'.
```

Evidence: the output above

Suspected place: `src/core/parts/roles.ts:99`

Recommended repair: Take the figures from the measurements by colour, and use only shock absorbers that are found in sets.

History:

- 2026-12-24 13:33 **open** by tester, version 1.1.1, source `862e4fe50f448717`: Found and reproduced.
- 2026-12-24 13:52 **fixed** by developer, version 1.1.1, source `5f2f12a7d42aa1ac`: Strength of the shock absorbers follows measurements published by builders: grey 530 g, yellow 1135 g.
- 2026-12-24 15:22 **verified** by tester, version 1.2.0-beta.1, source `64cdab1a00868658`: Executed again: SUS-08 passed.

## BUG-039

**The check says a standing car falls over when its front wheels are smaller**

- Severity: **Medium**
- Status: **verified**
- Area: mechanics; cases SUS-09
- Found: 2026-12-24 in version 1.1.1 (source `862e4fe50f448717`), Linux 6.18.44-fc-v5705

Only parts at the very lowest point counted as support. A model with wheels at slightly different heights was said to fall over, and its strength was calculated as if it hung on the lower axle. In reality it leans by one or two degrees and stands on all wheels.

Steps:

1. Build a cart whose front wheels end 12 LDU above the rear ones
2. Open Check

Expected: It stands and leans by 1.7 degrees.

Actual:

```text
'Falls over: The centre of mass is outside the area it stands on.' Test: 'it has a wheel at every corner: expected false to be true'.
```

Evidence: the output above

Suspected place: `src/core/analysis/report.ts:44`, `src/core/analysis/structure.ts:691`

Recommended repair: Tilt the model about the edge it stands on until the next part touches the ground.

History:

- 2026-12-24 13:33 **open** by tester, version 1.1.1, source `862e4fe50f448717`: Found and reproduced.
- 2026-12-24 13:52 **fixed** by developer, version 1.1.1, source `5f2f12a7d42aa1ac`: The plane a model rests on is found first; it is levelled before its stability is measured.
- 2026-12-24 15:22 **verified** by tester, version 1.2.0-beta.1, source `64cdab1a00868658`: Executed again: SUS-09 passed.

## BUG-040

**LEGO Technic machines on tracks turn left when right is pressed**

- Severity: **High**
- Status: **verified**
- Area: mechanics; cases MEC-11
- Found: 2026-12-24 in version 1.1.1 (source `7c91784ca8b3b97b`), Linux 6.18.44-fc-v5705

The excavator, crane, robot and bulldozer of LEGO Technic turn to the wrong side. The left track is called Right and gets the control of the right one. Machines on wheels and the studded ones are not affected. Found while the assemblies were named after their side.

Steps:

1. Let the AI build: koparka gąsienicowa LEGO Technic
2. Open the test lab and drive forwards
3. Press D (right)

Expected: The machine turns to its right.

Actual:

```text
It turns to its left. to the right: expected -1.259670451283455 to be greater than 0.5 (excavator), -3.717492774128914 (bulldozer).
```

Evidence: `AI_TESTER/bugs/evidence/BUG-040-BUG-040-turns-the-wrong-way.txt`

Suspected place: `src/core/ai/machines.ts:41`

Recommended repair: Exchange the names and the controls of the two sides.

History:

- 2026-12-24 13:59 **open** by tester, version 1.1.1, source `7c91784ca8b3b97b`: Found and reproduced.
- 2026-12-24 13:59 **fixed** by developer, version 1.1.1, source `cddb69b0cdcaa946`: The track at +x is the left one: name and control exchanged.
- 2026-12-24 15:22 **verified** by tester, version 1.2.0-beta.1, source `64cdab1a00868658`: Executed again: MEC-11 passed.

## BUG-041

**The button for taking a model apart covers the view buttons in a middle-sized window**

- Severity: **Medium**
- Status: **verified**
- Area: menu; cases MNU-02
- Found: 2026-12-24 in version 1.2.0-beta.1 (source `7de0ffef6c67d1af`), Linux 6.18.44-fc-v5705

At a window width of 1280 with both side panels open the view buttons (3D, Front, Side, Top) lie in a row at the bottom and touch the longer button DISASSEMBLE INTO COMPONENTS. The button got its longer name in 1.2.0 while the limit at which it moves up stayed at 640 pixels.

Steps:

1. Open a model of two or more parts
2. Set the window to 1280 x 720 with both panels open
3. Look at the bottom of the view

Expected: The menu opens at its button and stays inside the window.

Actual:

```text
the bars over the model never cover each other
Error: window 1280 wide
window 1280 wide
expect(received).toEqual(expected) // deep equality
- Expected  - 1
+ Received  + 3
- Array []
+ Array [
+   ".views covers .apart",
+ ]
Call Log:
- Timeout 5000ms exceeded while waiting on the predicate
  47 |         return out;
  48 |       });
> 49 |     await expect.poll(bad, { message: `window ${width} wide`, timeout: 5000 }).toEqual([]);
```

Evidence: `AI_TESTER/bugs/evidence/BUG-041-layout-1280.txt`

Suspected place: `src/app/theme.css:1853`

Recommended repair: Move the button above the view buttons at the same width at which those go to the bottom.

History:

- 2026-12-24 15:34 **open** by tester, version 1.2.0-beta.1, source `7de0ffef6c67d1af`: Found and reproduced.
- 2026-12-24 15:59 **fixed** by developer, version 1.2.0, source `bd29f831ff9dfddc`: The button stands above the view buttons up to 780 px instead of 640.
- 2026-12-24 16:37 **verified** by tester, version 1.2.0, source `bd29f831ff9dfddc`: Executed again: MNU-02 passed.

## BUG-042

**A link to the building instructions at lego.com is not on the list of known addresses**

- Severity: **Low**
- Status: **verified**
- Area: security; cases SEC-14
- Found: 2026-12-24 in version 1.2.0-beta.1 (source `7de0ffef6c67d1af`), Linux 6.18.44-fc-v5705

The panel of a set links to the building instructions at www.lego.com. The address was neither written down in the documentation nor on the list of links that only a person opens.

Steps:

1. List all addresses in the source

Expected: Only the documented ones, all encrypted.

Actual:

```text
[SEC-14] only known services are named in the source
src/app/panels/Kit.tsx: https://www.lego.com
```

Evidence: `AI_TESTER/bugs/evidence/BUG-042-address.txt`

Suspected place: `src/app/panels/Kit.tsx:25`

Recommended repair: Document the link and allow it for this file only; the program itself must never load the page.

History:

- 2026-12-24 15:34 **open** by tester, version 1.2.0-beta.1, source `7de0ffef6c67d1af`: Found and reproduced.
- 2026-12-24 15:59 **fixed** by developer, version 1.2.0, source `bd29f831ff9dfddc`: Written down in docs/ARCHITECTURE.md and allowed for this one file. The check also makes sure that the program never loads the page itself.
- 2026-12-24 16:37 **verified** by tester, version 1.2.0, source `bd29f831ff9dfddc`: Executed again: SEC-14 passed.

## BUG-043

**Sets with small or long linear actuators show them as missing from the parts database**

- Severity: **High**
- Status: **verified**
- Area: technic; cases TEC-05, TEC-01
- Found: 2026-12-24 in version 1.2.0-beta.1 (source `64cdab1a00868658`), Linux 6.18.44-fc-v5705

Rebrickable lists the small linear actuator as 92693 and the long one as 40918. The program has both (92693c01-f1, 40918-f1), but the list of sets did not connect the numbers, so 42100 and others seemed to lack parts the program has.

Steps:

1. Open Find, Official sets, 42100
2. Look for the actuators in the parts list

Expected: Both kinds of actuators are found in the parts database.

Actual:

```text
42100-1 40918 ×6 and 92693 ×2: not in the parts database
```

Evidence: the output above

Suspected place: `scripts/build-sets.ts:57`

Recommended repair: Name the two numbers in the table of the import and build the list again.

History:

- 2026-12-24 15:57 **open** by tester, version 1.2.0-beta.1, source `64cdab1a00868658`: Found in 1.2.0-beta.1 (commit 408e0f7) and written down after the repair. The tests of the cases were run against that commit too: they fail there.
- 2026-12-24 15:59 **fixed** by developer, version 1.2.0, source `bd29f831ff9dfddc`: Both numbers are in the table of the import, so is the older universal joint 9244. The list was built again from the same files of 23 December 2026: 17 shards changed.
- 2026-12-24 16:42 **verified** by tester, version 1.2.0, source `bd29f831ff9dfddc`: Executed again: TEC-05, TEC-01 passed.

## BUG-044

**The panel of a changed copy speaks English in the Polish program**

- Severity: **Medium**
- Status: **verified**
- Area: technic; cases TEC-08, LNG-01
- Found: 2026-12-24 in version 1.2.0-beta.1 (source `64cdab1a00868658`), Linux 6.18.44-fc-v5705

The texts of src/core/rebuild were not in the list of folders the check of the translations reads, so 58 texts had no Polish form and no test failed.

Steps:

1. Set the program to Polish
2. Build a Technic excavator
3. Changed copy: mocniejszy silnik i wzmocnij ramę

Expected: All steps in Polish.

Actual:

```text
2 motors exchanged. 18 N·cm and 380 rpm instead z 11 N·cm and 380 rpm (bench figures z builders).
```

Evidence: the output above

Suspected place: `scripts/i18n.ts:11`, `src/core/rebuild/rebuild.ts`

Recommended repair: Add the folder to the check, translate, and test real changes in Polish.

History:

- 2026-12-24 15:57 **open** by tester, version 1.2.0-beta.1, source `64cdab1a00868658`: Found in 1.2.0-beta.1 (commit 408e0f7) and written down after the repair. The tests of the cases were run against that commit too: they fail there.
- 2026-12-24 15:59 **fixed** by developer, version 1.2.0, source `bd29f831ff9dfddc`: The folder is part of the check now. All texts are translated, and a test runs real changes and looks for English words in what they say.
- 2026-12-24 16:42 **verified** by tester, version 1.2.0, source `bd29f831ff9dfddc`: Executed again: TEC-08, LNG-01 passed.

## BUG-045

**A longer wheelbase is reported for a machine on tracks**

- Severity: **Medium**
- Status: **verified**
- Area: technic; cases TEC-08
- Found: 2026-12-24 in version 1.2.0-beta.1 (source `64cdab1a00868658`), Linux 6.18.44-fc-v5705

A tracked excavator has no wheels and no wheelbase. The change moved 242 parts and called it done.

Steps:

1. Build a Technic excavator on tracks
2. Changed copy: wydłuż rozstaw osi

Expected: The program says that there is no wheelbase to change and leaves the model alone.

Actual:

```text
By 1.6 cm. 242 parts moved, 0 exchanged for longer ones.
```

Evidence: the output above

Suspected place: `src/core/rebuild/rebuild.ts:248`

Recommended repair: Refuse when no front and rear axle with wheels is found.

History:

- 2026-12-24 15:57 **open** by tester, version 1.2.0-beta.1, source `64cdab1a00868658`: Found in 1.2.0-beta.1 (commit 408e0f7) and written down after the repair. The tests of the cases were run against that commit too: they fail there.
- 2026-12-24 15:59 **fixed** by developer, version 1.2.0, source `bd29f831ff9dfddc`: Refused with a reason; a test covers it.
- 2026-12-24 16:42 **verified** by tester, version 1.2.0, source `bd29f831ff9dfddc`: Executed again: TEC-08 passed.

## BUG-046

**Panels show the groups of the project before**

- Severity: **Medium**
- Status: **verified**
- Area: projects; cases PRJ-15
- Found: 2026-12-24 in version 1.3.0 (source `434c1b4961711fc7`), Linux 6.18.44-fc-v5705

Every model counted its changes from the same number. When the next project had as many changes as the one before, the panels saw no difference and kept showing the old groups.

Steps:

1. Open 8880
2. Open 42082 from the Find window
3. Look at Details, Groups

Expected: The groups of 42082.

Actual:

```text
The groups of 8880, and a click on one selected nothing.
```

Evidence: the output above

Suspected place: `src/core/model/model.ts`

Recommended repair: One counter for all models.

History:

- 2026-12-24 18:55 **open** by tester, version 1.3.0, source `434c1b4961711fc7`: Found while the set models of 1.3.0 were tried; version 1.2.0 (383dc7b) has it too. Written down after the repair.
- 2026-12-24 20:33 **verified** by tester, version 1.3.0, source `7d04a1cf5cb4ec7b`: Executed again: PRJ-15 passed.

## BUG-047

**Models of thousands of parts crawl in the world, and their loose parts shake them**

- Severity: **High**
- Status: **verified**
- Area: technic; cases TEC-16
- Found: 2026-12-24 in version 1.3.0 (source `434c1b4961711fc7`), Linux 6.18.44-fc-v5705

A digital model of an official set has 4,000 to 11,000 collision shapes. One second of 8880 took 8 seconds to work out, of 42115 more than 30. Pins, springs and tiles that the file joins to nothing rattled inside the machine and pushed it about.

Steps:

1. Open 8880
2. World
3. Wait

Expected: The car stands still on its wheels and can be driven.

Actual:

```text
Running at 2 % of real speed on the test computer; the standing car showed 9 m/s.
```

Evidence: the output above

Suspected place: `src/core/sim/simulation.ts`, `src/core/sim/shell.ts`, `src/core/connect/carry.ts`

Recommended repair: Fewer, rougher shapes for large models; loose parts of a file ride along, and the program says so.

History:

- 2026-12-24 18:55 **open** by tester, version 1.3.0, source `434c1b4961711fc7`: Found in the development version of 1.3.0 and written down after the repair.
- 2026-12-24 20:33 **verified** by tester, version 1.3.0, source `7d04a1cf5cb4ec7b`: Executed again: TEC-16 passed.

## BUG-048

**A large model starts with the workshop between it and the camera**

- Severity: **Medium**
- Status: **verified**
- Area: world; cases TEC-16
- Found: 2026-12-24 in version 1.3.0 (source `434c1b4961711fc7`), Linux 6.18.44-fc-v5705

The camera behind a model stands at nearly twice its length. For a model of 60 cm and more that was inside or behind the workshop hall.

Steps:

1. Open 8880 or 42082
2. World

Expected: The model can be seen.

Actual:

```text
A yellow wall, or a red building with the crane behind it.
```

Evidence: the output above

Suspected place: `src/world/world.ts`, `src/core/world/layout.ts`

Recommended repair: Start at the nearest spot where the model and the line to the camera are free.

History:

- 2026-12-24 18:55 **open** by tester, version 1.3.0, source `434c1b4961711fc7`: Found in the development version of 1.3.0 and written down after the repair.
- 2026-12-24 20:33 **verified** by tester, version 1.3.0, source `7d04a1cf5cb4ec7b`: Executed again: TEC-16 passed.

## BUG-049

**A small plate hidden inside a brick is not reported**

- Severity: **High**
- Status: **verified**
- Area: snapping; cases SNP-04
- Found: 2026-12-24 in version 1.3.0 (source `434c1b4961711fc7`), Linux 6.18.44-fc-v5705

The room that a pin may take in its hole was given to studs as well, which fit without cutting into anything.

Steps:

1. Put a plate 1 x 1 inside a brick 2 x 4
2. Check

Expected: One overlap.

Actual:

```text
None.
```

Evidence: the output above

Suspected place: `src/core/analysis/collide.ts`

Recommended repair: Count pins and axles only.

History:

- 2026-12-24 18:55 **open** by tester, version 1.3.0, source `434c1b4961711fc7`: Found by SNP-04 in the development version of 1.3.0; 1.2.0 does not have it. Written down after the repair.
- 2026-12-24 20:33 **verified** by tester, version 1.3.0, source `7d04a1cf5cb4ec7b`: Executed again: SNP-04 passed.

## BUG-050

**Official models are full of false overlaps and loose wheels**

- Severity: **Medium**
- Status: **verified**
- Area: technic; cases TEC-15
- Found: 2026-12-24 in version 1.3.0 (source `434c1b4961711fc7`), Linux 6.18.44-fc-v5705

In the 278 models of official sets the check found 5,374 overlaps and 2,017 single loose parts. Most were none: tyres on their rims, pins in their holes, links of tracks, pistons, wheel hubs whose axle hole the parts database did not know.

Steps:

1. Open an official set model
2. Check

Expected: Only real faults of the file.

Actual:

```text
Dozens of overlaps in a model that people have built.
```

Evidence: the output above

Suspected place: `src/core/analysis/collide.ts`, `src/core/connect/pieces.ts`, `scripts/build-parts.ts`

Recommended repair: Measure what a fit takes on the models themselves; add the missing connection points.

History:

- 2026-12-24 18:55 **open** by tester, version 1.3.0, source `434c1b4961711fc7`: Found while the set models of 1.3.0 were checked; 1.2.0 counts the same way. Written down after the repair.
- 2026-12-24 20:33 **verified** by tester, version 1.3.0, source `7d04a1cf5cb4ec7b`: Executed again: TEC-15 passed.

## BUG-051

**Shock absorbers of set models do not spring, and the AI says there are none**

- Severity: **High**
- Status: **verified**
- Area: technic; cases TEC-18
- Found: 2026-12-24 in version 1.3.0 (source `6416f2fc7f25f74a`), Linux 6.18.44-fc-v5705

46 of the 278 set models have their shock absorbers in single pieces, drawn half pressed in. The simulation held piston and cylinder together as one rod, and a wish for harder springs in 8880 was answered with 'The model has no shock absorbers', although it has eight. The springs themselves were missing on the screen.

Steps:

1. Open 8880
2. AI build, Changed copy: harder suspension
3. World

Expected: The car stands on its springs. The program says that it cannot exchange single pieces.

Actual:

```text
A car without any suspension, and a wrong answer.
```

Evidence: the output above

Suspected place: `src/core/connect/pieces.ts`, `src/core/sim/assemble.ts`, `src/core/rebuild/rebuild.ts`

Recommended repair: Treat the pieces as one shock absorber while both ends hold; take the spring from the parts list.

History:

- 2026-12-24 19:27 **open** by tester, version 1.3.0, source `6416f2fc7f25f74a`: Found while the set models of 1.3.0 were tried in the world. Written down after the repair.
- 2026-12-24 20:33 **verified** by tester, version 1.3.0, source `7d04a1cf5cb4ec7b`: Executed again: TEC-18 passed.

## BUG-052

**Wheels of 42083 and 42115 are joined to nothing, and driven hubs get no power**

- Severity: **High**
- Status: **verified**
- Area: snapping; cases TEC-18
- Found: 2026-12-24 in version 1.3.0 (source `6416f2fc7f25f74a`), Linux 6.18.44-fc-v5705

The connection points of wheel hub 35189 do not match the bearings it is made for, and neither it nor 92909 knew the ball of the drive shaft (32494) in its middle. In 42115 the wheels were held by the mudguards.

Steps:

1. Open 42115
2. Check
3. World

Expected: Each wheel turns on its hub and is driven by its shaft.

Actual:

```text
Four wheels are separate pieces.
```

Evidence: the output above

Suspected place: `scripts/build-joints.ts`

Recommended repair: Give the hub the same steps as the older one, and both the socket where 60 models have it.

History:

- 2026-12-24 19:27 **open** by tester, version 1.3.0, source `6416f2fc7f25f74a`: Found while the set models of 1.3.0 were tried in the world. Written down after the repair.
- 2026-12-24 20:33 **verified** by tester, version 1.3.0, source `7d04a1cf5cb4ec7b`: Executed again: TEC-18 passed.

## BUG-053

**Tiny parts on a pin shake at several metres a second**

- Severity: **Medium**
- Status: **verified**
- Area: physics; cases TEC-18
- Found: 2026-12-24 in version 1.3.0 (source `6416f2fc7f25f74a`), Linux 6.18.44-fc-v5705

Round tiles of 0.1 g and rims of 0.3 g on a friction pin: the grip is thousands of times stronger than their weight, and the solver kicked them about, up to 7.5 m/s in the trailer of 42043. Two joints broke by it.

Steps:

1. Open 42043, Flatbed Trailer
2. World

Expected: They sit still.

Actual:

```text
They shake, and parts break off.
```

Evidence: the output above

Suspected place: `src/core/sim/assemble.ts`

Recommended repair: They belong to the part that grips them.

History:

- 2026-12-24 19:27 **open** by tester, version 1.3.0, source `6416f2fc7f25f74a`: Found while the set models of 1.3.0 were tried in the world. Written down after the repair.
- 2026-12-24 20:33 **verified** by tester, version 1.3.0, source `7d04a1cf5cb4ec7b`: Executed again: TEC-18 passed.

## BUG-054

**Steering links, push rods and wishbones of set models hold at one end only**

- Severity: **High**
- Status: **verified**
- Area: snapping; cases TEC-18
- Found: 2026-12-24 in version 1.3.0 (source `414975904fa1a911`), Linux 6.18.44-fc-v5705

101 of the 175 steering links in the set models held onto one ball and stood 0.4 to 1.4 mm beside the other, because the files are drawn by hand. The wishbone 2738 of 8880 had no socket at all: its record names another file that holds it, and that was not followed. So the four wheels of 8880 were held by nothing, the car stood on parts that ride along, and the engineering report said that the most loaded joint carries 0 % and that the suspension does not move.

Steps:

1. Open 8880 or 42000
2. Check, Engineering report
3. World

Expected: The wheels hang on their wishbones, the report shows real loads.

Actual:

```text
0 % load, a suspension that does not move.
```

Evidence: the output above

Suspected place: `scripts/build-joints.ts`, `src/core/connect/square.ts`, `src/core/connect/connect.ts`

Recommended repair: Follow the reference in the record; turn a link to its second ball when it has the length.

History:

- 2026-12-24 19:51 **open** by tester, version 1.3.0, source `414975904fa1a911`: Found while the set models of 1.3.0 were tried in the world. Written down after the repair.
- 2026-12-24 20:33 **verified** by tester, version 1.3.0, source `7d04a1cf5cb4ec7b`: Executed again: TEC-18 passed.

## BUG-055

**A changed copy of a set model loses its loose parts in the world, and the report tries out another car than the world**

- Severity: **High**
- Status: **verified**
- Area: ai; cases TEC-18
- Found: 2026-12-24 in version 1.3.0 (source `414975904fa1a911`), Linux 6.18.44-fc-v5705

Pieces that the author of a file joined to nothing ride along in the world. The copy that the AI makes did not remember that it came from a file, so there they fell out and threw the car up. The trial in the engineering report did the same with the original.

Steps:

1. Open 8880
2. AI build, Changed copy: longer wheelbase
3. World

Expected: The copy behaves like the original.

Actual:

```text
Parts fall out.
```

Evidence: the output above

Suspected place: `src/app/remake.ts`, `src/core/analysis/engineer.ts`, `src/app/play/session.ts`

Recommended repair: Keep the origin with the project and use it in all three places.

History:

- 2026-12-24 19:51 **open** by tester, version 1.3.0, source `414975904fa1a911`: Found while the set models of 1.3.0 were tried in the world. Written down after the repair.
- 2026-12-24 20:33 **verified** by tester, version 1.3.0, source `7d04a1cf5cb4ec7b`: Executed again: TEC-18 passed.

## BUG-056

**At full steering lock the towball pin of the steering link goes into the frame**

- Severity: **Medium**
- Status: **verified**
- Area: engineers; cases ENG-02
- Found: 2026-12-24 in version 1.4.0 (source `091e721a7c7bf684`), Linux 6.18.44-fc-v5705

In every Technic car with double wishbones, since version 1.1.0, the inner ball of the tie rod sat beside the corner of the 7 x 5 frame. When the link moved sideways to full lock, the pin passed through the edge of the frame, by about 2 LDU (0.8 mm) in depth and 872 LDU³ in volume. Links that form a closed chain are not stopped by the frame in the simulation, so the car drove as if nothing were in the way. A builder would feel the steering stop early.

Steps:

1. Build "supersamochód z pięciobiegową automatyczną skrzynią" in LEGO TECHNIC ONLY
2. World, steer all the way to one side
3. Compare the place of the towball pin 6628 with the frame 64179

Expected: Nothing touches the frame between one end of the steering and the other.

Actual:

```text
Technic Beam 7 x 5 with Open Center 5 x 3 in Technic Pin Towball with Friction: 872 LDU³ (the limit is 600; a 1 x 1 plate has 1,900).
```

Evidence: the output above

Suspected place: `src/core/ai/technic.ts:16`

Recommended repair: Move the inner balls out and in front of the frame. With 80 LDU to the side and 100 LDU forward the tie rod of 100 LDU fits exactly (triangle 3-4-5).

History:

- 2026-12-24 23:50 **open** by tester, version 1.4.0, source `091e721a7c7bf684`: Found in the work for 1.4.0 (commit 179f90e) and written down after the repair. ENG-02 was run against that commit too: it fails there.
- 2026-12-24 23:50 **fixed** by developer, version 1.4.0, source `091e721a7c7bf684`: The inner balls of the tie rods moved from 60/60 to 80/100 LDU, in front of a longer steering beam. The rod fits exactly now, so the wheels stand straight. In 47 designs, with every motor run both ways for about a second, no two pieces overlap by more than 900 LDU³, half of a 1 x 1 plate.
- 2026-12-25 01:27 **verified** by tester, version 1.4.0, source `35a3cb2bc690b6c7`: Executed again: ENG-02 passed.

## BUG-057

**Some Polish sentences are half English, and the check of the translations did not see it**

- Severity: **Medium**
- Status: **verified**
- Area: engineers; cases ENG-12
- Found: 2026-12-24 in version 1.4.0 (source `091e721a7c7bf684`), Linux 6.18.44-fc-v5705

A text without an entry of its own is put together from the entries of its pieces. The check of the translations only looked whether anything had changed, so a text like "Radius z about 43 cm" counted as translated. Eight such texts belong to the new engineers, five others were in 1.3.0 already: the buttons Open the original and Open the report, Motor mounts, Parts of piston engines, and the name of the motor mount. In reports of several lines a short rule could also take two lines at once.

Steps:

1. Set the program to Polish
2. Build "supersamochód z trzybiegową skrzynią" in LEGO TECHNIC ONLY
3. Unfold every decision of the engineers

Expected: No English word is left.

Actual:

```text
Radius z about 43 cm. Miękkie sprężyny z przodu, hard ones z tyłu. 7 z 7 trials passed.
```

Evidence: the output above

Suspected place: `scripts/i18n.ts:270`, `src/app/i18n/i18n.ts:100`

Recommended repair: Let the check look for English words in the finished Polish text, add the missing entries, and do not let a rule run over the end of a line.

History:

- 2026-12-24 23:50 **open** by tester, version 1.4.0, source `091e721a7c7bf684`: Found in the work for 1.4.0 and written down after the repair. ENG-12 failed before it.
- 2026-12-24 23:50 **fixed** by developer, version 1.4.0, source `091e721a7c7bf684`: scripts/i18n.ts looks for English words in the finished text. All 13 texts are translated, and rules stop at the end of a line. 1,429 texts of 25 machines were looked through.
- 2026-12-25 01:27 **verified** by tester, version 1.4.0, source `35a3cb2bc690b6c7`: Executed again: ENG-12 passed.

## BUG-058

**The turning circle in the report of the engineers is far smaller than the one the car drives**

- Severity: **High**
- Status: **verified**
- Area: engineers; cases ENG-08
- Found: 2026-12-25 in version 1.4.0 (source `091e721a7c7bf684`), Linux 6.18.44-fc-v5705

The chassis engineer calculated the turning circle with 30 degrees on the inner wheel, as if both front wheels stood at that angle. On the finished car they stand at 28 and 19 degrees, and with four-wheel steering the rear wheels turn only 12 to 14 degrees, so the circle is not halved. The same texts named a toothed rack that is not in the car (two cranks push a beam), and said that the wheels do not turn at all when the springs are pressed in (they turn by up to 1.5 degrees). A tractor was said to have axles 0 cm apart, because its small front wheels hang 14 LDU higher and were not counted.

Steps:

1. Build "supersamochód" in LEGO TECHNIC ONLY with trials
2. Read the decision about the steering
3. Drive with the steering at full lock and measure the circle

Expected: The calculated circle belongs to the angles of the wheels, and the report also gives the measured one.

Actual:

```text
43 cm in the report, 78 cm on the road. With four-wheel steering 21 cm in the report, 51 cm on the road.
```

Evidence: the output above

Suspected place: `src/core/engineer/agents.ts:341`, `src/core/engineer/explain.ts:364`, `src/core/engineer/facts.ts:168`

Recommended repair: Calculate the angles of both wheels from the linkage, name the parts that are there, and measure the circle in the steering trial.

History:

- 2026-12-25 01:32 **open** by tester, version 1.4.0, source `091e721a7c7bf684`: Found and reproduced.
- 2026-12-25 01:33 **fixed** by developer, version 1.4.0, source `288518aa1683c6e7`: The circle is worked out from the real linkage and measured in the steering trial. The rack is named only where there is one. The new test fails on the source in which the bug was found.
- 2026-12-25 02:06 **verified** by tester, version 1.4.0, source `288518aa1683c6e7`: Executed again: ENG-08 passed.

## BUG-059

**A truck with four axles is built with two, and nothing says so**

- Severity: **High**
- Status: **verified**
- Area: engineers; cases ENG-11
- Found: 2026-12-25 in version 1.4.0 (source `091e721a7c7bf684`), Linux 6.18.44-fc-v5705

Only the number three was understood as a wish for more axles. With four axles, or 8x8, the truck got two and the list of limits stayed empty. A wish for a long wheelbase was passed over in the same way.

Steps:

1. Ask for "wywrotka z czterema osiami" in LEGO TECHNIC ONLY
2. Read the limits of the design

Expected: The truck gets three axles, the most that is tested, and the program says so.

Actual:

```text
Two axles and no word about it.
```

Evidence: the output above

Suspected place: `src/core/ai/technicplan.ts:162`, `src/core/ai/wishes.ts:167`

Recommended repair: Build the nearest tested number of axles and name what was asked for and is not built.

History:

- 2026-12-25 01:32 **open** by tester, version 1.4.0, source `091e721a7c7bf684`: Found and reproduced.
- 2026-12-25 01:33 **fixed** by developer, version 1.4.0, source `288518aa1683c6e7`: More than two axles give the tandem of three, the most that is tested, and the limits name what was asked for. The new test fails on the source in which the bug was found.
- 2026-12-25 02:06 **verified** by tester, version 1.4.0, source `288518aa1683c6e7`: Executed again: ENG-11 passed.

## BUG-060

**Cars lose more than half of their motor's force in the simulation**

- Severity: **Critical**
- Status: **verified**
- Area: vehicles; cases VEH-09
- Found: 2026-12-25 in version 1.4.0 (source `091e721a7c7bf684`), Linux 6.18.44-fc-v5705

The gears of a train hold its shafts together. For cars on springs the simulation did not recognise the wheels (it looked at the lighter side of the joint, which is the hub and not the wheel) and held them as hard as bare shafts. This worked as a brake. On a slope of 20 degrees the motor of an off-road car gave 5.2 N·cm where 2.6 are needed, and a truck with a swinging rear axle and rear drive slid back on a slope of 10 degrees that it climbs in reality. All versions with springs have it.

Steps:

1. Build "ciężarówka z napędem na tylne koła" in LEGO TECHNIC ONLY
2. Drive it straight up a slope of 10 degrees
3. Compare the work of the motor with the work that lifts the truck

Expected: Nearly all of the motor's work lifts the truck, because the simulation has no other losses on asphalt.

Actual:

```text
It slides back. With an off-road car half of the work disappears.
```

Evidence: the output above

Suspected place: `src/core/sim/simulation.ts:1288`

Recommended repair: Hold wheels to each other with a torque that only passes from one output to another, and leave wheels that may turn as they like alone.

History:

- 2026-12-25 01:32 **open** by tester, version 1.4.0, source `091e721a7c7bf684`: Found and reproduced.
- 2026-12-25 01:33 **fixed** by developer, version 1.4.0, source `288518aa1683c6e7`: Trains with wheels are held to each other by a torque that only passes between outputs. 75 to 100% of the motor's work now arrives. The new test fails on the source in which the bug was found.
- 2026-12-25 02:06 **verified** by tester, version 1.4.0, source `288518aa1683c6e7`: Executed again: VEH-09 passed.

## BUG-061

**Trucks with rear drive are said to run at 0 cm/s, and swinging axles to hold on slopes that are too steep**

- Severity: **High**
- Status: **verified**
- Area: engineers; cases ENG-15
- Found: 2026-12-25 in version 1.4.0 (source `091e721a7c7bf684`), Linux 6.18.44-fc-v5705

On a stiff axle the report took the speed of the wheel beside the differential, which is zero on a straight road, and not beside the frame. It then wrote of an endless number of turns of the motor and 0 cm/s, and gave every pair of gears the same points. For all trucks and tractors it also left out that the drive shaft tilts a swinging axle and takes weight off one wheel, so the named slope was up to 12 degrees too steep.

Steps:

1. Build "ciężarówka z napędem na tylne koła" in LEGO TECHNIC ONLY
2. Read the decision about the drive train

Expected: About 39 cm/s, 4.2 turns of the motor for one of the wheels, and a slope that the truck climbs.

Actual:

```text
One turn of the wheels takes ∞ turns of the motor. That gives about 0 cm/s and ∞ N of push. It names 46 degrees for a truck with all wheels driven, which slips at about 35.
```

Evidence: the output above

Suspected place: `src/core/engineer/facts.ts:93`, `src/core/engineer/agents.ts:107`

Recommended repair: Take the speed of a wheel against the part that turns least with it, and count the weight that the shaft moves from one wheel to the other.

History:

- 2026-12-25 01:32 **open** by tester, version 1.4.0, source `091e721a7c7bf684`: Found and reproduced.
- 2026-12-25 01:33 **fixed** by developer, version 1.4.0, source `288518aa1683c6e7`: The speed is taken where the wheel turns against the frame, and the weight that the shaft moves on a swinging axle is counted. The new test fails on the source in which the bug was found.
- 2026-12-25 02:06 **verified** by tester, version 1.4.0, source `288518aa1683c6e7`: Executed again: ENG-15 passed.

## BUG-062

**Springs that let the car get stuck on the bumps win the comparison**

- Severity: **Medium**
- Status: **verified**
- Area: engineers; cases ENG-08
- Found: 2026-12-25 in version 1.4.0 (source `7d4e27f804a0ac35`), Linux 6.18.44-fc-v5705

When two sets of springs drive over the same bumps, only shaking, leaning and the stroke counted. A supercar that got 32 cm far was shaken less than one that got 80 cm far, and its springs were chosen as the better ones.

Steps:

1. Build "supersamochód" with trials
2. Compare the distances of the two sets of springs in the panel of the engineers

Expected: Springs with which the car hardly gets forward do not win.

Actual:

```text
The set with 32 cm wins against the one with 80 cm.
```

Evidence: the output above

Suspected place: `src/core/engineer/develop.ts:290`

Recommended repair: Take points off for distance that is missing against the best run.

History:

- 2026-12-25 01:33 **open** by tester, version 1.4.0, source `7d4e27f804a0ac35`: Found and reproduced.
- 2026-12-25 01:33 **fixed** by developer, version 1.4.0, source `288518aa1683c6e7`: Missing distance takes points off. The new test fails on the source in which the bug was found.
- 2026-12-25 02:06 **verified** by tester, version 1.4.0, source `288518aa1683c6e7`: Executed again: ENG-08 passed.

## BUG-063

**In the climbing and bump tests nobody holds the steering, and a truck drives off the side of the ramp**

- Severity: **High**
- Status: **verified**
- Area: lab; cases ENG-15
- Found: 2026-12-25 in version 1.4.0 (source `288518aa1683c6e7`), Linux 6.18.44-fc-v5705

The laboratory gives its order to the driving motor alone. The steering motor stays without one, so the front wheels turn when the machine rolls back at the start. A truck with rear drive then leaves the ramp of 260 cm sideways, already at 12 degrees. The engineers take this for a slope that is too steep: they write that it does not get up 20 degrees, beside the sentence that its tyres hold up to 25.

Steps:

1. Build "ciężarówka z napędem na tylne koła" in LEGO TECHNIC ONLY with trials
2. Compare the trial "Climbing a slope" with the decision about the drive

Expected: It climbs 20 degrees, as calculated.

Actual:

```text
It does not get up a slope of 20°.
```

Evidence: the output above

Suspected place: `src/core/lab/lab.ts:1472`, `src/core/lab/lab.ts:1374`

Recommended repair: Hold the steering straight and the drive still until the test starts, as a driver does.

History:

- 2026-12-25 02:22 **open** by tester, version 1.4.0, source `288518aa1683c6e7`: Found and reproduced.
- 2026-12-25 02:22 **fixed** by developer, version 1.4.0, source `6ba1a4a38c6ab220`: The laboratory holds the steering straight and the drive still until the test starts. The new test fails on the source in which the bug was found.
- 2026-12-25 03:01 **verified** by tester, version 1.4.0, source `6ba1a4a38c6ab220`: Executed again: ENG-15 passed.

