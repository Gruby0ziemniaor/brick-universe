# Roadmap

## Done

Every stage of the original plan has a working version: parts database, editor, AI builder, physics, world, controls, lab, manager, manual and PDF, parts list and prices, projects, desktop program.

Version 1.1 added: the Polish interface; mechanical wishes, questions and requirements; double wishbones, a swinging solid axle, differentials, drive shafts and steering that work in the simulation; ROZŁÓŻ KONSTRUKCJĘ; official sets, real vehicles and constructions; improvements to compare; fitting parts, replacements, lining up, layers; the test facility with water that flows.

Version 1.2 added: LEGO TECHNIC ONLY, with thirteen kinds of vehicles and machines made of Technic parts alone, cars with four bodies; chains and chain tracks, worm gears, linear actuators, pneumatic cylinders, piston engines and a gearbox with driving rings that work in the simulation; the engineering knowledge base, open to one's own notes; the card of a part; sets by kind, year and element, building from a parts list, and models from BrickLink Studio; taking apart step by step; changed copies with a comparison; the engineering report; assemblies checked against the model before they are added.

## Known limits

| Area | Not there yet |
|---|---|
| Mechanics | Racks, knob gears, ropes and winches, rubber tracks and propeller thrust are not simulated. The parts can be placed. Chains and chain tracks run as closed loops around their wheels; a single link cannot hang loose or come off. A pneumatic cylinder works when a pump is in the model; hoses and the pressure in them are not simulated |
| LEGO TECHNIC ONLY | Thirteen subjects have a tested design; others are refused. Vehicles have one fixed gear; the gearbox with three speeds and the four-cylinder engine are models of their own. The engine is always four in line. The motorcycle has small side wheels, because it cannot balance. Hoses and cables are not laid. The strength of actuators comes from builders' measurements |
| Changed copies | Wheelbase, wheels, ground clearance, springs, motor and strength of the frame in any model with a chassis the program recognises. Drive, kind of suspension, body and colours only in models designed by the program |
| Suspension | Built and simulated: double wishbones on two or four wheels, and a swinging solid rear axle for trucks. Not built: MacPherson struts, multi-link axles, ride height that can be changed while driving, and solid axles on cars. The program says so when you ask for them |
| Drive | Front, rear or all four wheels, with a differential in each driven axle. There is no differential between the axles, and no vehicle has a gearbox that shifts while driving |
| Joints | Universal joints turn evenly, real ones do not quite. Links that form a closed chain, such as steering rods, are not checked for touching the frame while they move |
| Official sets | Parts lists only, state of 23 December 2026. Parts that came out after June 2022 are not in the part library, so a set of 2026 lacks about 9 % of its pieces; the program names them. No 3D files of finished sets, because none could be verified. Files of BrickLink Studio that are locked with a password cannot be opened. Photos are links to Rebrickable |
| Improvements | Joints, loose and double parts, gears for speed, softer or harder springs. It does not redesign a whole model |
| Materials | Bricks do not bend. A joint holds or lets go |
| Joint strength | Engineering estimates, not manufacturer data or tests of every part |
| AI builder | Offline it knows twenty-two kinds of model: vehicles, machines, buildings, aircraft, ships, robots, armour, gearboxes and engines. For anything else it says that it did not recognise the subject and builds an abstract sculpture. Free subjects need Claude. Interiors are simple |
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
5. A newer parts library, with the parts since June 2022.
6. Control of real hubs over Bluetooth, tested with the hardware.
