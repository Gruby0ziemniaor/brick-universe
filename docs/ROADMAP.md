# Roadmap

## Done

Every stage of the original plan has a working version: parts database, editor, AI builder, physics, world, controls, lab, manager, manual and PDF, parts list and prices, projects, desktop program.

Version 1.1 added: the Polish interface; mechanical wishes, questions and requirements; double wishbones, a swinging solid axle, differentials, drive shafts and steering that work in the simulation; ROZŁÓŻ KONSTRUKCJĘ; official sets, real vehicles and constructions; improvements to compare; fitting parts, replacements, lining up, layers; the test facility with water that flows.

## Known limits

| Area | Not there yet |
|---|---|
| Mechanics | Racks, knob gears, ropes and winches, rubber tracks, chains, pneumatic pressure and propeller thrust are not simulated. The parts can be placed |
| Suspension | Built and simulated: double wishbones on two or four wheels, and a swinging solid rear axle for trucks. Not built: MacPherson struts, multi-link axles, ride height that can be changed while driving, and solid axles on cars. The program says so when you ask for them |
| Drive | Front, rear or all four wheels, with a differential in each driven axle. There is no differential between the axles and no gearbox that shifts while driving |
| Joints | Universal joints turn evenly, real ones do not quite. Links that form a closed chain, such as steering rods, are not checked for touching the frame while they move |
| Official sets | Parts lists only, state of 23 December 2026. Parts that came out after June 2022 are not in the part library, so a set of 2026 lacks about 9 % of its pieces; the program names them. No 3D files of finished sets, because none could be verified |
| Improvements | Joints, loose and double parts, gears for speed, softer or harder springs. It does not redesign a whole model |
| Materials | Bricks do not bend. A joint holds or lets go |
| Joint strength | Engineering estimates, not manufacturer data or tests of every part |
| AI builder | Offline it knows sixteen kinds of model: vehicles, machines, buildings, aircraft, ships, robots, armour and gearboxes. For anything else it says that it did not recognise the subject and builds an abstract sculpture. Free subjects need Claude. Interiors are simple |
| Mech suit | Rolls on hidden wheels. It does not walk on two legs |
| Digging | The bucket moves loose gravel. The ground itself does not change shape |
| Language | Polish and English. In the Polish interface about 1,500 of the 12,700 names in the part library are Polish: the usual bricks, plates, tiles, slopes, beams, axles, gears, motors and everything the built-in models use. The others, mostly printed and rare parts and stickers, stay English. The search understands Polish words |
| Updates | By running a newer installer. Automatic updates need a place to publish them |

## Written but not tested

- Claude, BrickLink and Rebrickable with a real key. Tested only against stand-ins.
- Gamepads and steering wheels with real hardware.
- The interface on a real Windows computer with a graphics card.

## Next

1. Racks and winches, so steering racks and crane ropes work.
2. Rubber tracks.
3. Walking for robots and mechs.
4. Signed installer and automatic updates.
5. A list of sets up to today.
6. Control of real hubs over Bluetooth, tested with the hardware.
