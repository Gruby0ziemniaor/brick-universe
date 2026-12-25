# Quality report, version 1.4.0

Measured on 25 December 2026 on the code that is inside the installer. The measurements come from the independent test package in [AI_TESTER](../AI_TESTER/README.md). Its full report is [AI_TESTER/TEST_RESULTS.md](../AI_TESTER/TEST_RESULTS.md).

## Result

**89 of 100, "not proven".** Of 267 test cases 260 passed, none failed, 1 could not be judged here and 6 were not run. The score cannot go above 89 before somebody has installed the program on a real Windows computer, because that is a critical case.

| Set | Tests | Passed |
|---|---|---|
| Parts, connections, mechanics, AI builder, engineers, sets, physics, lab, manual, manager, files | 915 | 915 |
| The tester's own checks of the same areas, without a screen | 250 | 250 |
| Every screen in a browser, used like a person would | 82 | 82 |
| The tester's own checks on the screen, with pictures of all screens and random clicking | 47 | 47 |
| The web edition, with a stand-in for what Claude gives a page | 8 | 8 |
| The desktop program | 5 | 5 |
| Security and source code | 8 | 8 |
| Speed, memory, leaks | 9 | 8, and 1 not judged: frame rate, because there is no graphics card here |

`npm run qa -- full` repeats all of it.

## The engineers

What the AI says about its own work is not taken from the AI. The tester takes the machines apart, sets them down on a floor of its own, drives them and compares.

| | Check | How it was tested |
|---|---|---|
| 1 | Tasks of rising difficulty | Ten, from an engine on a stand to a factory with four stations. Technic only, no part inside another, one piece, every motor moves something, nothing breaks, vehicles drive |
| 2 | Free combination | Every combination of carrier, platform, tool, body, suspension, drive and gearbox that the AI can choose is built and examined |
| 3 | The report is true | Distance, speed and turning circle are measured again and agree to within 15 %. Five vehicles climb the slope that the report names less 5°, and none climbs one that is 6° steeper, neither with leaning gravity nor on the ramp of the laboratory |
| 4 | "Tried out" means tried out | The words "simulated" and "verified" appear only where a trial ran and passed. A report that somebody changed in the file is thrown away |
| 5 | What is not built is said | MacPherson struts, multi-link axles, four axles, a long wheelbase, a roller, a mast: the program names what it left out, or refuses |
| 6 | Conversation in Polish | Each sentence changes only what it is about, and the versions before are kept |
| 7 | Modes | Changing from one to another keeps the project and what was asked for |
| 8 | Large machines | A hall with eight stations has more than 3,000 parts and is designed in less than 30 seconds |

## The eleven checks of the Technic upgrade

| | Check | How it was tested |
|---|---|---|
| 1 | LEGO TECHNIC ONLY never lets a brick in | Bricks and plates tried from the library, by hand, in a file and in a request to the AI; every part of 14 machines looked up in its official name and in real Technic sets |
| 2 | The AI makes vehicles of Technic alone | 14 requests in Polish, built and examined part by part |
| 3 | The right mechanical elements are used | The machines are driven in the simulation: wheels, tracks, steering, turntable, actuators, gearbox, pistons |
| 4 | Sets can be searched | By number, name, year, kind, vehicle and element number |
| 5 | Parts lists are imported correctly | Counted against the source, spare pieces apart; what the program lacks is named |
| 6 | Digital models open | .io of BrickLink Studio, .ldr and .mpd, compared with the list of the set |
| 7 | The model comes apart | All at once and step by step, with names of the assemblies |
| 8 | Assemblies can be taken off and put back | The model is the same afterwards, down to the last number |
| 9 | Imported models can be changed | A .ldr file is opened, a part taken out by hand and put back, and its wheelbase made longer by a sentence on a copy; the original is compared before and after |
| 10 | Fit is checked | Before an assembly is added, and in the engineering report |
| 11 | Large models stay usable | See Speed below |

## What the tester found before this release

Eight faults, BUG-056 to BUG-063, and one that came back, BUG-036. Each was repaired and tested again.

- **Cars lost more than half of their motor's force in the simulation** (BUG-060). It came to light when the calculated slopes were compared with driven ones: a truck slid back where it should climb. The lines at fault are in every version since 1.1; they concern vehicles with springs. Now 75 to 100 % of the motor's work lifts the car. Cars pull harder than in 1.3, and tests saved with older versions cannot be compared with new ones.
- The report of the engineers named a turning radius of 43 cm for a car that drives 78 cm, and a steering rack that is not there (BUG-058). It names the circle that was driven now.
- Trucks with rear drive were said to run at 0 cm/s, and swinging axles to hold on slopes that are too steep (BUG-061).
- A truck with four axles was built with two, without a word about it (BUG-059).
- Springs with which a car nearly got stuck won the comparison, because a car that stands is not shaken (BUG-062).
- In the climbing test of the laboratory nobody held the steering. A truck drove off the side of the ramp, and the report said that it does not get up 20°, beside the sentence that its tyres hold up to 25° (BUG-063). The tests did not see it, a look at the finished program did. Now the calculated slope and the ramp agree to within a few degrees.
- At full steering lock the pin of the steering link went into the frame (BUG-056).
- Some Polish sentences were half English, and the check did not see it (BUG-057). The first full run of 1.4.0 found one more, the only failure among 1,323 tests (BUG-036). A check of every translation with a gap was added, and everything ran again.

BUG-058 to BUG-063 were written down after the repair. So that this proves something, the new tests were also run on the code before: they fail there.

## What the tester found before 1.3

Ten faults, BUG-046 to BUG-055, nearly all of them with the new digital models of official sets. Each was repaired and tested again.

- Shock absorbers of set models did not spring, and the AI said the car had none (BUG-051). They work now, for example in 8880 and 42115.
- Wheels of 42083 and 42115 were joined to nothing, and driven hubs got no power (BUG-052). Steering links, push rods and wishbones held at one end only (BUG-054).
- Tiny parts on a pin shook at several metres a second until parts broke off (BUG-053), and models of thousands of parts crawled in the world (BUG-047).
- A changed copy of a set model lost its loose parts in the world (BUG-055), and official models were full of false overlaps (BUG-050).
- A small plate hidden inside a brick was not reported (BUG-049), a large model started behind the workshop (BUG-048), and panels showed the groups of the project before (BUG-046).
- The full run before the last one found one English sentence in the Polish window of sets, the only failure among 1,014 tests. It is translated. A developer test had an exception that hid it; the exception is gone. Then everything ran again, and the numbers above are from that run.

## What the tester found before 1.2

- Small and long linear actuators were missing from the parts lists of 42100 and others, although the program has them (BUG-043).
- Screws slipped in the simulation, so a boom hardly lifted (BUG-020). Models with worm gears get more solver steps now.
- A machine on tracks was given a "longer wheelbase" (BUG-045). The program refuses now.
- The panel of changed copies spoke English (BUG-044), and one button covered others in a middle-sized window (BUG-041).
- In the last full run one of 979 tests failed: the crash test with its replay took longer than the 110 seconds it was given, because it calculates two whole crashes while other tests run beside it. Alone it takes 76 seconds. It has more time now and passed again twice.
- Two faults were in the test package itself. Six cases that only a person can do, among them the installation on real Windows, were counted as passed after the list of cases had been tidied up. And saving was timed without a change to save. Both are corrected, a case without a test can no longer pass, and the numbers in this report were made afterwards.
- Before the first test version: Technic machines on tracks turned left when right was pressed (BUG-040), the grey shock absorber was twice as strong as the real one (BUG-038), and the report said a car falls over because its front wheels are smaller (BUG-039).

## Repaired in 1.1

Eighteen faults, BUG-020 to BUG-037. Most of them came in with the new functions and were found before the release. Each was tested again after its repair.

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
| Medium | A crash report could show an impossible force of millions of newtons, and pieces froze for a moment after breaking |
| Low | English words in Polish lab reports, part categories, colours and the manager's answers |
| Low | Polish texts did not fit in a small window; a set number typed among the constructions led nowhere |

The details, with steps to repeat them, are in `AI_TESTER/bugs/`.

## Speed

The test computer has **no graphics card**. The processor draws every picture, so frame rates measured here say nothing about a normal computer and are not judged.

| Measurement | Result |
|---|---|
| Start until the first page can be used, in a browser | 0.8 s |
| Physics alone, against real time | from 2.4 times faster (crane) to 38 times faster (house). This shared computer is faster on some days than on others, so numbers of different versions cannot be compared; the middle of three runs counts |
| Frame rate with a graphics card | **not measured** |

| Project | Paint all | Save | Open | Memory of the page |
|---|---|---|---|---|
| 150 parts | 9 ms | 0.1 s | 0.2 s | 39 MB |
| 982 parts | 35 ms | 0.4 s | 0.3 s | 44 MB |
| 10,802 parts, 4.1 million triangles | 0.4 s | 1.6 s | 0.5 s | 92 MB |

Six rounds through all screens left the number of shapes in graphics memory unchanged.

## Installer

The installer of 1.4.0 was unpacked and compared: the program code inside it is, byte for byte, the code of the Linux build that passed the five desktop tests. It was **not installed**. The installer is made the same way as that of 1.0.0, which was checked under Wine: it installs, creates both shortcuts and connects `.brick` files; uninstalling removes the program and keeps the projects.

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
- The slopes, speeds and turning circles in the report of the engineers are worked out without slipping tyres. The driven circle is up to 1.6 times as large as the calculated one; the report gives both.
- The trials of the engineers run on a flat floor, on a slope of 20°, on a table tilted by 35° and over bumps of 1 cm. They say nothing about long use.
- Universal joints run evenly in the simulation; real ones speed up and slow down a little within each turn.
- The part library is that of LDraw of 29 November 2026. It lacks about 2 % of the pieces in sets (measured on every ninth set above 200 pieces; 2.2 % for 2023, 1.4 % for 2026). The program counts and names them.
- The 278 models of official sets were made by hand by their builders. Of 161,611 parts, 1,040 (0.6 %) are joined to nothing in the files, and 1,849 pairs of parts overlap more than they should. The Check panel shows this for each model. In the world and in the lab the loose parts are held where they are.
- Set down in the world, 256 of the 278 set models stand still in one piece, measured over 1.25 seconds. In 15 one or more joints give way, mostly plates that hang on a few studs; the others rise on their springs, roll, or have a small part that shakes. Of 175 steering links and push rods 150 hold at both ends; the rest stand too far from their ball in the file. The rear suspension of 42000 does not work for that reason.
- Linear actuators and pneumatic cylinders that a file draws half pulled out stand still.
- Models above 900 parts collide with rougher shapes, exact to half a centimetre.
- In the Polish interface most names of printed and rare parts are still English (about 19,000 of 20,800). Of the parts in the 278 set models, 98 % have a Polish name.
- A crash that breaks a model of 2,000 parts into hundreds of pieces is worked out slowly: on the test computer 4 seconds took up to two and a half minutes. The replay runs at normal speed.
- Two build tools, `minimatch` and `tar`, have published security warnings. They are used only to make the installer and are not inside the program.

What is not built yet is in [ROADMAP.md](ROADMAP.md).
