# Test cases

> Written from `cases.json` by `npm run qa -- check`. Change the cases there.

267 cases: 70 critical, 147 high, 46 medium, 4 low. 261 run automatically, 6 are done by hand.

One case: `npm run qa -- run PHY-03`. One area: `npm run qa -- run physics`. The present result of each case is in [TEST_RESULTS.md](TEST_RESULTS.md).

Tests named `[ABC-01]` belong to the tester (`AI_TESTER/tests/`, `AI_TESTER/scripts/`); `unit:`, `e2e:`, `web:` and `desktop:` are tests of the developer in `tests/`.

## Main menu and start screen (`menu`)

### MNU-01 Every button of the start screen answers

Priority **critical**, normal.

1. Open the program with an empty profile
2. Press every button once: idea chips, Import, New project, theme, Settings, menu

Expected: Every button does what its label says; nothing throws an error.

Automatic: `[MNU-01]`

### MNU-02 Menus open under their button and do not cover each other

Priority **medium**, normal.

1. Open each menu on every screen

Expected: The menu opens at its button and stays inside the window.

Automatic: `e2e:menus open right under their buttons`, `e2e:the bars over the model never cover each other`

## Projects: create, save, load, duplicate, delete (`projects`)

### PRJ-01 Saving and loading returns exactly the same model

Priority **critical**, normal.

1. Build a model with groups and motors
2. Save it, load it again
3. Compare every brick, group and motor setting

Expected: No difference at all.

Automatic: `[PRJ-01]`

### PRJ-02 Damaged project files are refused or repaired

Priority **critical**, unusual.

1. Open files with missing, wrong and absurd contents

Expected: A readable message, or a repaired project; never a crash and never a half-loaded model.

Automatic: `[PRJ-02]`, `unit:project store > explains bad files`

### PRJ-03 New bricks never replace loaded ones

Priority **high**, unusual.

1. Load a file whose counter is too low
2. Add a brick

Expected: The new brick gets a number of its own.

Automatic: `[PRJ-03]`

### PRJ-04 A hostile file cannot change the program itself

Priority **high**, security.

1. Load a file that uses names such as __proto__ and constructor

Expected: The program works as before.

Automatic: `[PRJ-04]`

### PRJ-05 Unusual project names

Priority **high**, unusual.

1. Name projects with tags, quotes, emoji, 300 characters and only spaces
2. Restart the program

Expected: Names are shown as plain text and are still there.

Automatic: `[PRJ-05]`

### PRJ-06 A duplicate is independent of its original

Priority **high**, normal.

1. Duplicate a project
2. Change the copy

Expected: The original does not change.

Automatic: `[PRJ-06]`

### PRJ-07 Nothing is lost when the program is closed right after a change

Priority **critical**, unusual.

1. Add a brick
2. Close at once
3. Open the program again

Expected: The brick is there.

Automatic: `[PRJ-07]`

### PRJ-08 Create, save, close and open a project

Priority **critical**, normal.

1. Open the program
2. Press "New project"
3. Place parts, save, go to all projects
4. Open the project again

Expected: The project is listed with a picture and opens complete.

Automatic: `e2e:create, save, close and open again`, `unit:project store > saves and loads the same project`

### PRJ-09 A new name typed while the program is saving is kept

Priority **high**, unusual.

1. Press Ctrl+S and change the name in the same moment
2. Leave the project and restart

Expected: The new name is on the card and in the project.

Automatic: `[PRJ-09]`

### PRJ-10 Rename, duplicate, sort into folders, search and delete

Priority **critical**, normal.

1. Use every entry of the project menu
2. Search for a name
3. Delete one project

Expected: Only the chosen project changes; deleting asks first.

Automatic: `e2e:rename, duplicate, folder, search and delete`, `unit:project store > duplicates, renames and deletes without touching others`

### PRJ-11 A damaged project falls back to the last good version

Priority **critical**, unusual.

1. Damage the stored file
2. Open the project

Expected: The last good version opens and a message says so.

Automatic: `e2e:a damaged project file falls back to the last good version`, `unit:project store > rebuilds a lost list entry`, `unit:project store > recovers the last good version`, `unit:files on disk > recovers a project whose file was cut off`

### PRJ-12 Earlier versions can be restored

Priority **high**, normal.

1. Save several versions
2. Restore an old one

Expected: The old model comes back; the newer one stays in the list.

Automatic: `e2e:earlier versions can be restored`, `unit:project store > limits history and restores from it`

### PRJ-13 Many saves at the same time do not mix

Priority **high**, unusual.

1. Save quickly several times

Expected: The last state wins, nothing is damaged.

Automatic: `unit:project store > serialises overlapping saves`, `unit:files on disk > keeps the newest of many quick writes and leaves no half files`, `unit:files on disk > stores, lists and deletes entries with any name`

### PRJ-14 Requirements stay with the project and are measured

Priority **high**, normal.

1. Give limits for parts, cost and size in a sentence
2. Close and open the project
3. Change the model

Expected: The limits are kept and compared with the model; wishes in words are never called fulfilled.

Automatic: `unit:requirements >`, `e2e:keeps requirements with the project`

### PRJ-15 Nothing of one project stays on the screen in the next

Priority **high**, unusual.

1. Open one set model
2. Open another

Expected: All panels show the second model.

Automatic: `e2e:going from one set to the next`, `unit:the version of a model is never that of another`

## Parts library, search and filters (`library`)

### LIB-01 Every row of the parts database is complete

Priority **high**, normal.

1. Read all rows

Expected: Name, category, size and weight are there and no number appears twice.

Automatic: `[LIB-01]`

### LIB-02 A part that is not in the database is never made up

Priority **critical**, unusual.

1. Ask for invented and misspelled numbers

Expected: They are reported as missing.

Automatic: `[LIB-02]`

### LIB-03 Search finds the right part first

Priority **medium**, normal.

1. Search by number, name and size, also with typing errors in the spacing ("2x4")

Expected: The plain part with that name is the first result.

Automatic: `[LIB-03]`

### LIB-04 Known bricks have their real size

Priority **high**, normal.

1. Compare common parts with their real measures

Expected: The same size in LDraw units.

Automatic: `[LIB-04]`

### LIB-05 Parts from the whole database can be opened

Priority **high**, normal.

1. Open an even sample of the database

Expected: Every part has a closed, finite shape of the size in its row.

Automatic: `[LIB-05]`

### LIB-06 Known bricks weigh what they weigh on a scale

Priority **low**, normal.

1. Compare the weight of common bricks with published weights

Expected: Within 12 percent.

Automatic: `[LIB-06]`

### LIB-07 Search field, categories, favourites and "nothing found"

Priority **high**, normal.

1. Open the program
2. Press "New project"
3. Search, clear, choose categories, mark a favourite, search for nonsense

Expected: The list follows at once; an empty result is explained.

Automatic: `[LIB-07]`

### LIB-08 The part you type is the first one on the screen

Priority **medium**, normal.

1. Open the program
2. Press "New project"
3. Type "brick 2x4", "plate 2x3", "tile 1x2" and others into the search field

Expected: The first picture is the part with that name.

Automatic: `[LIB-08]`

### LIB-09 Own part files

Priority **medium**, unusual.

1. Add an LDraw part file
2. Place the part, restart

Expected: The part is added and still there; an unusable file is explained.

Automatic: `e2e:own part file is added and can be used after a restart`, `unit:own parts >`

### LIB-10 The database holds the full official library

Priority **critical**, normal.

1. Count the parts, follow renamed numbers, check sizes and weights

Expected: All parts are there and correct.

Automatic: `unit:parts database >`

### LIB-11 An element number picks the part in its colour

Priority **medium**, normal.

1. Type an element number as printed in instructions

Expected: The part and its colour are chosen; an unknown number says so.

Automatic: `e2e:an element number picks the part`, `unit:a parts list > an element number`

### LIB-12 Parts are found with Polish words

Priority **medium**, normal.

1. Search for "klocek 2x4", "belka", "zębatka"

Expected: The same parts come up as with the English words.

Automatic: `unit:search in Polish > finds the same parts`

## 3D editor: placing, turning, undo (`editor`)

### EDT-01 Undo and redo after 500 random changes

Priority **critical**, unusual.

1. Make 500 random changes
2. Undo all, redo all

Expected: Exactly the start, then exactly the end.

Automatic: `[EDT-01]`

### EDT-02 Keyboard: move, turn, lift, delete

Priority **high**, normal.

1. Open the program
2. Press "New project"
3. Place a brick and use the keys

Expected: The position after every key is exact.

Automatic: `[EDT-02]`

### EDT-03 A hundred fast key presses

Priority **high**, unusual.

1. Open the program
2. Press "New project"
3. Press editing keys in random order without a pause

Expected: The editor keeps working, nothing throws.

Automatic: `[EDT-03]`

### EDT-04 Take a part, place it and stack another on its studs

Priority **critical**, normal.

1. Open the program
2. Press "New project"
3. Drag a part into the view
4. Put a second one on top

Expected: The second brick sits exactly on the studs and is connected.

Automatic: `e2e:take a part from the library, place it, stack another on its studs`

### EDT-05 Undo and redo step through every change

Priority **critical**, normal.

1. Open the program
2. Press "New project"
3. Change the model in several ways
4. Undo and redo step by step

Expected: Every step goes back and forth exactly.

Automatic: `e2e:undo and redo step through every change`, `unit:model document >`

### EDT-06 Colour, copy, paste, duplicate, group, mirror, hide

Priority **high**, normal.

1. Open the program
2. Press "New project"
3. Use each command on a selection

Expected: Each does what it says.

Automatic: `e2e:colour, copy, paste, duplicate, group, mirror, hide`

### EDT-07 Building symmetrically

Priority **medium**, normal.

1. Open the program
2. Press "New project"
3. Switch on symmetry and place parts

Expected: The mirrored part appears too.

Automatic: `e2e:building symmetrically adds the mirrored part`

### EDT-08 All tools, views and panels

Priority **high**, normal.

1. Open the program
2. Press "New project"
3. Use every tool, every view and every panel

Expected: All can be used; no errors.

Automatic: `e2e:all tools, views and panels can be used`

### EDT-09 Exact position and turning of a selected part

Priority **medium**, normal.

1. Open the program
2. Press "New project"
3. Type a position
4. Use the turning buttons

Expected: The part stands exactly there.

Automatic: `e2e:selected part: exact position and turning`

### EDT-10 ROZŁÓŻ KONSTRUKCJĘ takes a model apart and puts it back unchanged

Priority **critical**, normal.

1. Open a car and press the button
2. Look at the assemblies and their names
3. Press it again

Expected: Every part is in exactly one named assembly; the assemblies glide apart without crossing; afterwards the model is the same as before.

Automatic: `e2e:DISASSEMBLE INTO COMPONENTS takes a car apart`, `unit:taking a model apart >`

### EDT-11 Assemblies can be chosen, hidden and left in place; nothing can be edited by mistake

Priority **high**, unusual.

1. Take a car apart
2. Hide one assembly, leave one in place, click one in the picture
3. Press the keys that edit, then leave the screen

Expected: Only the chosen assemblies move; keys that edit do nothing; leaving the screen puts the model together.

Automatic: `e2e:assemblies can be chosen`, `e2e:a click in the picture chooses an assembly`

### EDT-12 Groups work as layers and can be renamed

Priority **medium**, normal.

1. Hide, lock, select and rename a group

Expected: Hidden parts are not shown, locked ones cannot be moved, a new name is one step of undo.

Automatic: `e2e:groups work as layers`, `unit:a group gets a new name in one step`

### EDT-13 A part inside a finished model can be replaced by a similar one

Priority **high**, normal.

1. Select a beam in the middle of a model
2. Choose a replacement

Expected: It takes the same place, keeps every neighbour and touches nothing; parts that are too short are not offered.

Automatic: `e2e:replaces a part inside a finished model`, `unit:a similar part in the same place >`

### EDT-14 Selected parts are lined up in one step

Priority **medium**, normal.

1. Select several parts
2. Line them up by an edge and by the middle, then undo

Expected: All have the same edge or middle, groups stay together, one undo brings everything back.

Automatic: `e2e:lines selected parts up in one step`, `unit:a similar part in the same place > lines parts up`

## Connections and snapping (`snapping`)

### SNP-01 Every promised connection is real

Priority **critical**, unusual.

1. Make 600 random placements with the pointer
2. Search the connections independently

Expected: Every connection shown to the user exists.

Automatic: `[SNP-01]`

### SNP-02 A placement shown as free never overlaps another brick

Priority **critical**, normal.

1. Make random placements
2. Search overlaps with the exact shapes

Expected: No overlap.

Automatic: `[SNP-02]`

### SNP-03 Wrong neighbours are not joined

Priority **high**, unusual.

1. Put bricks off the grid, too high, beside each other

Expected: No connection is reported.

Automatic: `[SNP-03]`

### SNP-04 Overlapping bricks are always noticed

Priority **high**, unusual.

1. Put bricks into each other, also one completely inside another

Expected: The overlap is reported.

Automatic: `[SNP-04]`

### SNP-05 All kinds of connections: studs, pins, axles, tyres

Priority **critical**, normal.

1. Join each kind of parts correctly and wrongly

Expected: Right ones hold, wrong ones do not.

Automatic: `unit:connections >`, `unit:clashes >`

### SNP-06 Snapping follows the pointer

Priority **high**, normal.

1. Point at studs, holes, axles, side studs and the empty ground

Expected: The part goes to the nearest fitting place.

Automatic: `unit:snapping >`

### SNP-07 Whatever is offered as fitting or as a replacement really fits

Priority **critical**, random.

1. Pick random parts of three models
2. Add each part that is offered, and make each exchange that is offered

Expected: Each addition is joined to the part, each exchange keeps all neighbours, and no new overlap appears.

Automatic: `[SNP-07]`, `unit:what fits on a part >`

### SNP-08 Fitting parts and free places are shown while building

Priority **medium**, normal.

1. Select a part and look at what fits on it
2. Hold a part over the model

Expected: The parts that fit are shown where they would go; free holes light up, used ones do not.

Automatic: `e2e:offers parts that fit on the selected one`, `e2e:a held part shows where it fits`, `unit:where a held part fits >`

## AI construction (`ai`)

### AIC-01 Fifteen wishes in English and Polish give sound models

Priority **critical**, normal.

1. Describe a car, truck, tank, excavator, crane, robot, house, castle, bridge, plane, ship, gearbox, windmill...

Expected: Only real parts, one connected piece, nothing overlaps, the right kind of model.

Automatic: `[AIC-01]`

### AIC-02 Strange wishes

Priority **high**, unusual.

1. Enter nothing, one letter, 5,000 characters, tags, emoji, nonsense

Expected: No crash; the program says that it did not understand.

Automatic: `[AIC-02]`

### AIC-03 Building can be stopped at once

Priority **high**, unusual.

1. Start a build and stop it

Expected: It stops without a half model.

Automatic: `[AIC-03]`

### AIC-04 The same wish and number give the same model

Priority **medium**, normal.

1. Build twice with the same number, once with another

Expected: Same, same, different.

Automatic: `[AIC-04]`

### AIC-05 Stopping a build leaves an existing model alone

Priority **high**, unusual.

1. Open the program
2. Press "New project"
3. Place a brick, start a build, stop it
4. Undo

Expected: The old model is unchanged and undo works.

Automatic: `[AIC-05]`

### AIC-06 Describe a model on the first page and get it built

Priority **critical**, normal.

1. Type a description on the start screen
2. Press "Build it"

Expected: The model appears step by step and is saved as a project.

Automatic: `e2e:describe a model on the first page and get it built`

### AIC-07 Change a finished model, make another version, undo

Priority **high**, normal.

1. Build a model
2. Ask for a change
3. Ask for another version, undo

Expected: The change is made and can be taken back.

Automatic: `e2e:change a finished model, make another version, undo`

### AIC-08 Stop, reload and continue a build

Priority **medium**, unusual.

1. Stop a build in the middle
2. Reload the program
3. Continue

Expected: It continues and finishes.

Automatic: `e2e:stop a build, reload the program and continue it`

### AIC-09 A wish that cannot be fulfilled is answered honestly

Priority **high**, normal.

1. Ask for something the builder does not know

Expected: It says so instead of showing something else as if it were right.

Automatic: `e2e:a wish it cannot fulfil is answered honestly`, `unit:offline planner >`

### AIC-10 All kinds of buildings and machines are one sound piece

Priority **high**, normal.

1. Build every kind the planner knows

Expected: Connected, without overlaps, strong enough.

Automatic: `unit:AI builder: buildings and shapes >`, `unit:AI builder: machines >`

### AIC-11 Planning with Claude and a real key

Priority **medium**, normal. Needs: key.

1. Desktop program: store an Anthropic key in Settings, Online services
2. Describe a model with "Let Claude plan the model" on

Expected: The plan comes from Claude; a wrong key gives a clear message.

By hand: Needs a real, paid API key. Never ask for one in chat: the person types it into the program.

### AIC-12 Turning upper parts of new models are free

Priority **high**, normal.

1. Build a tank, a robot and a mech with the AI builder
2. Turn the upper part all the way round

Expected: No part of the upper piece touches the lower piece.

Automatic: `[AIC-12]`

### AIC-13 Mechanical wishes in Polish and English are understood

Priority **critical**, normal.

1. Describe drives, suspensions, steering, colours and sizes in both languages

Expected: The plan holds what was asked for, also with Polish accents and endings; "niezależne" is not read as its opposite.

Automatic: `unit:mechanics in plain words >`

### AIC-14 Wishes that cannot be fulfilled are named

Priority **high**, unusual.

1. Ask for a MacPherson suspension, air suspension, tracks on a car and an exact length

Expected: The program says which wishes it cannot fulfil and what it does instead; it does not stay silent.

Automatic: `unit:mechanics in plain words > names every wish`, `unit:mechanics in plain words > sets a length`

### AIC-15 A vague wish is answered with questions, a clear one is built at once

Priority **high**, normal.

1. Type "samochód", answer the questions, build
2. Type a full description

Expected: Questions come only when the main choice is open; nothing is built before the answer; the plan follows the answers.

Automatic: `unit:questions before building >`, `e2e:the program speaks Polish, asks about a vague wish`

### AIC-16 Improvements are shown beside the original and change it only when told to

Priority **critical**, normal.

1. Open a model with weak places
2. Look at an improvement, then refuse it, then take it

Expected: What is promised is measured in the simulation; the original stays untouched until the improvement is accepted.

Automatic: `unit:improvements >`, `e2e:describes a model, shows an improvement`

### AIC-17 What is known about a model is measured, not guessed

Priority **high**, normal.

1. Look at the weight on the wheels, the symmetry and the reach of moving parts

Expected: The numbers fit the model.

Automatic: `unit:what is known about a model >`

### AIC-18 Real vehicles: dimensions with a source, and none is made up

Priority **critical**, normal.

1. Search a vehicle by name, make, year and Polish nickname
2. Search one that does not exist
3. Build one

Expected: Every entry names its source; the model has the proportions of the original, differences are said; unknown vehicles are not invented.

Automatic: `unit:real vehicles >`, `e2e:shows a real vehicle`

## AI Manager (`manager`)

### MAN-01 The same order in English and Polish

Priority **high**, normal.

1. Give the same orders in both languages

Expected: The same action is chosen.

Automatic: `[MAN-01]`

### MAN-02 Strange messages never start something destructive

Priority **high**, unusual.

1. Send nonsense, very long and hostile messages

Expected: No crash and no deletion.

Automatic: `[MAN-02]`

### MAN-03 Tags in a message stay text

Priority **high**, security.

1. Send a message with HTML tags

Expected: It is shown as text.

Automatic: `[MAN-03]`

### MAN-04 Answers come from the real model and orders change it

Priority **high**, normal.

1. Open a model
2. Ask how it is, what is wrong, what it costs, order a change

Expected: Numbers match the model; the change happens and can be undone.

Automatic: `e2e:answers from the real model and changes it`, `unit:manager: understanding >`

### MAN-05 Calculated speed, pull and gear ratios

Priority **medium**, normal.

1. Ask for gears, speed and lifting power of a car

Expected: The numbers follow from motors, gears and wheels.

Automatic: `unit:manager: mechanics >`

### MAN-06 The manager understands Polish

Priority **high**, normal.

1. Ask in Polish to remember a requirement, to find a cause, to improve and to take the model apart

Expected: Each request does what was asked, and the model changes only after agreement.

Automatic: `e2e:the manager is told in Polish`, `unit:search in Polish > translates answers`

### MAN-07 The manager finds sets and constructions and tells what fits

Priority **medium**, normal.

1. Ask for a set, for a construction and for what fits on the selected part

Expected: The right window opens or the right answer is given.

Automatic: `e2e:the manager finds sets and constructions`

## Physics (`physics`)

### PHY-01 Falling follows real gravity

Priority **critical**, normal.

1. Drop a brick from several heights
2. Compare position and speed with the formula

Expected: Within 2 percent.

Automatic: `[PHY-01]`

### PHY-02 A brick comes to rest on the floor

Priority **critical**, normal.

1. Drop a brick
2. Wait

Expected: It lies on the floor: not in it, not above it, not trembling.

Automatic: `[PHY-02]`

### PHY-03 Bricks piled on each other do not sink into each other

Priority **high**, normal.

1. Pile 4 and 8 loose bricks

Expected: Every brick keeps its height within 0.15 cm.

Automatic: `[PHY-03]`

### PHY-04 A fast brick does not pass through a wall

Priority **high**, unusual.

1. Shoot a brick at a thin wall at 10 to 60 m/s

Expected: It stays on its side.

Automatic: `[PHY-04]`

### PHY-05 A collision keeps the momentum and creates no energy

Priority **high**, normal.

1. Let two bricks collide in empty space

Expected: Momentum is kept, energy does not grow.

Automatic: `[PHY-05]`

### PHY-06 Nothing floats without a connection

Priority **critical**, normal.

1. Put a part in the air next to a model
2. Start the physics

Expected: The part falls.

Automatic: `[PHY-06]`

### PHY-07 The same start gives the same result

Priority **medium**, normal.

1. Run the same scene twice

Expected: Identical positions.

Automatic: `[PHY-07]`

### PHY-08 Standing models stand still

Priority **high**, normal.

1. Put each example model on the floor
2. Watch for ten seconds

Expected: No break, no sinking, less than 0.05 cm of bouncing.

Automatic: `[PHY-08]`

### PHY-09 Weight, friction, floating, motors and power

Priority **high**, normal.

1. Slide on a slope, float in water, run motors with and without a battery

Expected: As the formulas and part data say.

Automatic: `unit:physics >`

### PHY-10 Strength of structures

Priority **high**, normal.

1. Load beams, towers and joints

Expected: More studs carry more; longer arms carry less; forces balance.

Automatic: `unit:structure >`

### PHY-12 Every ready construction and example model falls when it is let go

Priority **critical**, unusual.

1. Hold each ready construction and each example model 5 m above the ground
2. Let go and measure for 0.2 s

Expected: Each one falls as gravity demands, within 5%; none hangs in the air.

Automatic: `[PHY-12]`

## Mechanical systems: gears, joints, suspension (`mechanics`)

### MEC-01 Gears turn the right way at the right speed

Priority **critical**, normal.

1. Turn an 8-tooth gear that meshes with a 40-tooth one

Expected: The big one turns backwards at a fifth of the speed.

Automatic: `[MEC-01]`

### MEC-02 Locked gears are reported

Priority **high**, unusual.

1. Mesh three gears in a ring

Expected: The program says that they are locked.

Automatic: `[MEC-02]`

### MEC-03 Machines made by the builder are free of jammed gears

Priority **high**, normal.

1. Analyse every example machine

Expected: One piece, no overlaps, no jam.

Automatic: `[MEC-03]`

### MEC-04 Rigid and moving joints

Priority **high**, normal.

1. Analyse frames, linkages, worm gears and gearboxes

Expected: What is free moves, what is locked does not; worm gears are 40:1.

Automatic: `unit:rigid analysis >`, `unit:mechanical modules >`

### MEC-05 An arm on a free pin falls and hangs down

Priority **low**, normal.

1. Hold an arm level on a friction-free pin
2. Let go

Expected: It swings down, comes to rest hanging and never rises above its start.

Automatic: `[MEC-05]`

### MEC-06 Arms stop before they hit their own machine

Priority **high**, normal.

1. Excavator and crane: hold each arm lever in one direction for 12 s
2. Measure in the real shape of the parts whether moving pieces are inside each other
3. Turn the lever round

Expected: The arm moves, stops before the touch, nothing breaks, and it comes back at once.

Automatic: `[MEC-06]`

### MEC-07 Upper parts turn all the way round

Priority **high**, normal.

1. Excavator, crane, tank, robot: turn the upper part more than 360 degrees, both ways

Expected: It turns freely and touches nothing.

Automatic: `[MEC-07]`

### MEC-08 Changing orders to all arms at once

Priority **high**, unusual.

1. Excavator and crane: random orders to slew, boom and stick for 20 s

Expected: Nothing passes through the machine and nothing breaks.

Automatic: `[MEC-08]`

### MEC-09 Every chassis drives forwards and backwards at the speed its gears give

Priority **high**, normal.

1. Put every ready chassis on the floor
2. Drive forwards, stop, drive backwards

Expected: It moves in the right direction; backwards is as fast as forwards; four, front, rear and solid axle drive reach the same speed within 10%.

Automatic: `[MEC-09]`, `unit:truck chassis with a swinging solid axle > the motor turns the wheels`, `unit:truck chassis with a swinging solid axle > carries a whole truck`

### MEC-10 Ready constructions are real: one piece, moving, nothing inside anything else

Priority **critical**, normal.

1. Build every construction of the library from its parts
2. Check connections, overlaps and moving joints

Expected: All parts exist in the database and hold together; what should turn turns; nothing overlaps.

Automatic: `unit:built-in constructions >`, `unit:wishbone chassis >`, `unit:truck chassis with a swinging solid axle > is one piece`

### MEC-11 Every machine turns to the side that was pressed

Priority **critical**, normal.

1. Let the AI build LEGO Technic machines on wheels and on tracks
2. Drive forwards and steer to the right, then to the left

Expected: The machine goes to its right when the right side is pressed and to its left for the left; the controls and groups named left and right are on that side.

Automatic: `[MEC-11]`

### SUS-01 A shock absorber without load is calm

Priority **high**, normal.

1. Fit a shock absorber between a frame and a lever
2. Wait

Expected: The lever stays where it was built.

Automatic: `[SUS-01]`

### SUS-02 A shock absorber gives way by its spring rate

Priority **high**, normal.

1. Load the lever with a known weight
2. Take the weight away

Expected: It sinks by weight divided by spring rate and comes back.

Automatic: `[SUS-02]`

### SUS-03 A car from a Polish sentence has the running gear that was asked for

Priority **high**, normal.

1. Describe an off-road car with independent suspension and four-wheel drive in Polish
2. Drive one wheel over a block

Expected: It has wishbones, springs and a differential on each axle; one wheel climbs while the others stay on the ground.

Automatic: `unit:off-road car from a Polish sentence >`

### SUS-04 The suspension follows the kind of vehicle, and limits are said openly

Priority **medium**, normal.

1. Describe cars, off-road cars and trucks with and without a wish for a suspension

Expected: Trucks get a swinging solid rear axle, cars wishbones; what is not built, such as solid axles on a car, is said in words.

Automatic: `unit:suspension by kind of vehicle >`

### SUS-05 The load on the springs can be watched, on the correct side

Priority **medium**, normal.

1. Load one side of a car
2. Read the four gauges while driving and with the bodywork taken off

Expected: The loaded side shows more travel and force; left and right are not mixed up.

Automatic: `unit:left, right and the springs >`, `e2e:the suspension can be watched while driving`

### SUS-06 A truck stands on all four tyres when one of them is in a hole

Priority **high**, limit.

1. Put the truck chassis on four blocks and lower one of them by 0.8 and 1.6 cm
2. Repeat for every wheel

Expected: Every tyre touches its block, with no more than 2.5 mm of air.

Automatic: `[SUS-06]`, `unit:truck chassis with a swinging solid axle > comes down`, `unit:truck chassis with a swinging solid axle > keeps all wheels`

### SUS-07 Shock absorbers and drive shafts are drawn where their ends are

Priority **high**, unusual.

1. Drop a car with wishbones from 12 cm and compare every drawn end with its joint
2. Throw it to the ground so that it breaks

Expected: Shock absorbers stay within 1 mm of their joints, shafts slide no more than 2.5 mm; after a break no part is left without a place.

Automatic: `[SUS-07]`

### SUS-08 The common shock absorbers have the strength builders measured

Priority **high**, normal.

1. Press the grey 6.5L shock absorber (76138) and the yellow one (76537) together

Expected: The grey one gives way completely under 430 to 650 g, the yellow one under 1,050 to 1,350 g, as measured by builders and published at Eurobricks (topics 41909 and 103445).

Automatic: `[SUS-08]`

### SUS-09 A model whose wheels are not all at the same height leans onto them

Priority **medium**, boundary.

1. Check a cart whose front wheels end 5 mm above the rear ones, with its weight between them

Expected: The check says that it stands, and how far it leans. It does not claim that it falls over.

Automatic: `[SUS-09]`

## Vehicles and controls (`vehicles`)

### VEH-01 Vehicles drive forward, backward and stop

Priority **critical**, normal.

1. Car, tank, excavator, robot: full power forward, backward, release

Expected: They move in the right direction and stand still afterwards.

Automatic: `[VEH-01]`

### VEH-02 Vehicles turn the way they are steered

Priority **high**, normal.

1. Steer left and right for the same time

Expected: Right is right, left is left, both by about the same angle.

Automatic: `[VEH-02]`

### VEH-03 Thirty seconds of changing orders at full power

Priority **high**, unusual.

1. Change drive and steering at random

Expected: Nothing breaks and no value becomes invalid.

Automatic: `[VEH-03]`

### VEH-04 Vehicles keep their direction when nobody steers

Priority **high**, normal.

1. Drive forward and backward without steering

Expected: They turn by no more than 15 degrees in two seconds of full power.

Automatic: `[VEH-04]`

### VEH-05 Driving on the screen

Priority **critical**, normal.

1. Load the car, go to the world
2. Drive, steer, stop

Expected: The car follows the keys.

Automatic: `e2e:a car drives, steers and stops`, `unit:generated vehicles in physics >`

### VEH-06 Special machines: crane, excavator, tank, robot

Priority **high**, normal.

1. Lift a crate, move the arm, turn the upper part

Expected: Each movement works.

Automatic: `e2e:the crane lifts a crate with its hook`, `e2e:the excavator moves its arm`, `e2e~drives, turns and swings its upper part`

### VEH-07 Keys, gamepad mapping and channels

Priority **high**, normal.

1. Bind keys twice, use pedals, several devices

Expected: The strongest device wins; double bindings are solved.

Automatic: `unit:control channels >`

### VEH-08 A real gamepad

Priority **medium**, normal. Needs: gamepad.

1. Connect a gamepad and drive

Expected: Sticks, triggers and buttons work.

By hand: Needs a real gamepad on a computer with a screen.

### VEH-09 The force of the motors arrives at the wheels

Priority **critical**, normal.

1. Drive ten machines up a slope: cars, trucks with a swinging axle, three axles, tracks, bricks
2. Compare the work of the motors with the work that lifts the machine

Expected: Between 75% and 105% of the work of the motors lifts the machine. The simulation has no other losses on asphalt than slipping tyres.

Automatic: `[VEH-09]`

## Virtual world (`world`)

### WLD-01 Keys drive the car on the screen

Priority **critical**, normal.

1. Hold W, release

Expected: It drives while the key is held and stops afterwards.

Automatic: `[WLD-01]`

### WLD-02 Going from screen to screen while driving

Priority **high**, unusual.

1. Drive and change the screen again and again

Expected: No error, no lost model.

Automatic: `[WLD-02]`

### WLD-03 Every place can be visited

Priority **high**, normal.

1. Go to each place in the menu

Expected: The model stands there in one piece.

Automatic: `e2e:every place can be visited without the model breaking`

### WLD-04 Cameras, pause, slow motion, map, repair, sound switch

Priority **high**, normal.

1. Use every button of the world bar

Expected: Each works.

Automatic: `e2e:cameras, pause, slow motion, map, repair and sound`

### WLD-05 The on-screen stick and the mouse

Priority **medium**, normal.

1. Drive with the stick
2. Pull the model with the mouse

Expected: The model follows.

Automatic: `e2e:the on-screen stick drives the model`, `e2e:the mouse pulls the model along`

### WLD-06 Water and gravel

Priority **medium**, normal.

1. Put a ship into the water
2. Drive the excavator into the gravel

Expected: The ship floats; the gravel moves.

Automatic: `e2e:a ship floats`, `e2e:the excavator pushes the gravel heap`

### WLD-07 An empty project in the world

Priority **medium**, unusual.

1. Open the program
2. Press "New project"
3. Go to the world

Expected: It explains what to do.

Automatic: `e2e:an empty project explains what to do`

### WLD-08 Sound can be heard

Priority **low**, normal. Needs: sound.

1. Drive, crash, click bricks together

Expected: Fitting sounds, not too loud, off with the switch.

By hand: Needs loudspeakers and somebody who listens.

## Destruction laboratory (`lab`)

### LAB-01 All tests end with sound numbers

Priority **high**, normal.

1. Run every test on a small wall

Expected: A verdict, a reason and numbers. A test that does not suit the model says so instead of calling it a failure.

Automatic: `[LAB-01]`

### LAB-02 A harder test never does less damage

Priority **high**, normal.

1. Drop from 5 cm and from 5 m

Expected: More force and more damage from higher up.

Automatic: `[LAB-02]`

### LAB-03 The same test twice gives the same result

Priority **medium**, normal.

1. Drop the house twice

Expected: The same verdict, force and time.

Automatic: `[LAB-03]`

### LAB-04 A test on the screen does not change the model

Priority **high**, normal.

1. Run a test
2. Go back to Build

Expected: A verdict is shown; the model is as before.

Automatic: `[LAB-04]`

### LAB-05 Drop test with report, file and weak points

Priority **critical**, normal.

1. Run a drop test
2. Save the report
3. Show weak points in Build

Expected: All three work.

Automatic: `e2e:drop test: report, saved file, weak points shown in Build, earlier tests`

### LAB-06 Stop a test and start another one

Priority **high**, unusual.

1. Start, stop, start another test

Expected: The second one runs normally.

Automatic: `e2e:a test can be stopped and another one started`

### LAB-07 Laboratory physics

Priority **high**, normal.

1. Compare tipping angle, energy and earthquake scale with calculations

Expected: They agree.

Automatic: `unit:test laboratory >`

### LAB-08 Crash test: the whole track is driven

Priority **critical**, normal.

1. Crash test with 5, 10, 20 and 50 m to the wall
2. Follow the place of the model at every step

Expected: The nose starts on the line, the model is never moved by hand, the blow comes at the end of the track at the speed that was set.

Automatic: `[LAB-08]`

### LAB-09 Energy and damage fit the speed

Priority **high**, normal.

1. Crash a house at 1 and at 4 m/s

Expected: The energy is half the mass times the speed squared; the faster crash opens more connections.

Automatic: `[LAB-09]`

### LAB-10 Collision of two models

Priority **high**, normal.

1. Head-on with a twin at 2 m/s
2. Compare with a steel wall at 2 m/s

Expected: Twice the energy in all and the same order of damage for each model.

Automatic: `[LAB-10]`

### LAB-11 The flood covers the whole hall

Priority **critical**, normal.

1. Each of the five kinds of flood
2. Measure the depth all over the floor

Expected: Dry before the front comes, then water in every corner at the depth that was set.

Automatic: `[LAB-11]`, `e2e:flood: the water covers the whole floor of the hall and stands at the depth that was set`

### LAB-12 Water and obstacles

Priority **high**, normal.

1. Put a block into the stream
2. Leave a hall with still water alone

Expected: The water piles up before the block and flows round it; still water comes to rest at the depth that was set.

Automatic: `[LAB-12]`

### LAB-13 Models float and sink

Priority **high**, normal.

1. Flood a house that is tight and one that leaks

Expected: The tight one floats, the leaking one fills up and sinks.

Automatic: `[LAB-13]`

### LAB-14 Nothing falls out of the world

Priority **critical**, unusual.

1. Every test in the hall and outdoors
2. Look at every loose body all the time

Expected: Nothing goes through the floor or behind a wall.

Automatic: `[LAB-14]`

### LAB-15 Suspension test of a stiff model

Priority **medium**, normal.

1. Drive a model without shock absorbers over the bumps

Expected: The report says that it has no suspension.

Automatic: `[LAB-15]`

### LAB-16 Durability

Priority **high**, normal.

1. Load a house again and again with 0.5 kg and with 50 kg

Expected: The small load does no harm, the big one does.

Automatic: `[LAB-16]`

### LAB-17 The report shows what the simulation computed

Priority **critical**, normal.

1. Crash a model
2. Compare speed and charts with the bodies in the simulation

Expected: The same numbers.

Automatic: `[LAB-17]`

### LAB-18 Water against the exact solution

Priority **high**, normal.

1. Break a dam of 20 cm
2. Compare the profile with the solution of Ritter

Expected: The mean error is below 0.6 cm and nothing runs faster than theory allows.

Automatic: `[LAB-18]`

### LAB-19 Crash test on the screen: preview, replay, cameras, comparison

Priority **critical**, normal.

1. Set 10 m and 4 m/s
2. Run
3. Replay from the start
4. All seven cameras
5. Run at 2 m/s and compare

Expected: The model stands on the start line before the test. The replay shows the way to the wall. The cameras stay in the hall. Both tests stand side by side.

Automatic: `e2e:crash test: preview, the whole way to the wall, replay, cameras, comparison`

### LAB-20 Load on a pitched roof

Priority **high**, unusual.

1. Load test of a house with a gable roof

Expected: The plate is guided and stays on the roof while the weight grows.

Automatic: `[LAB-20]`

### LAB-21 No reported force is higher than physics allows

Priority **high**, unusual.

1. Drive the off-road vehicle into the wall at 4 m/s, drop the tank from 1 m
2. Compare the highest force with the momentum of the model

Expected: The force stays below twice the momentum taken away within one step of the simulation, plus the weight, also while broken pieces are wedged between wall and floor.

Automatic: `[LAB-21]`

## Import and export (`files`)

### IOX-01 Every example model survives LDraw export and import

Priority **critical**, normal.

1. Export, import, compare

Expected: The same parts, colours and positions.

Automatic: `[IOX-01]`

### IOX-02 Parts with a wrong colour in a file are not lost

Priority **medium**, unusual.

1. Import a file with impossible colour numbers
2. Save and open the project

Expected: All parts are still there with a usable colour.

Automatic: `[IOX-02]`

### IOX-03 Unknown parts are counted and named

Priority **high**, unusual.

1. Import a file with invented parts

Expected: They are listed, not replaced.

Automatic: `[IOX-03]`

### IOX-04 Files inside files inside files cannot freeze the program

Priority **high**, security.

1. Import a small file that names its sub-files twice on 26 levels

Expected: It ends within three seconds.

Automatic: `[IOX-04]`

### IOX-05 A file that contains itself

Priority **high**, unusual.

1. Import it

Expected: It is read to the end.

Automatic: `[IOX-05]`

### IOX-06 A whole model out as .ldr and back on the screen

Priority **high**, normal.

1. Export with the menu
2. Import the file

Expected: The same number of parts.

Automatic: `[IOX-06]`

### IOX-07 Strange files

Priority **high**, unusual.

1. Import an empty file, a picture, a huge line, a wrong ending

Expected: A message; the program keeps working.

Automatic: `[IOX-07]`

### IOX-08 Own format and LDraw through the menus

Priority **critical**, normal.

1. Export and import both kinds

Expected: Complete models come back.

Automatic: `e2e:export and import: own format and LDraw`, `e2e:bad files are refused and change nothing`

## Building instructions (`manual`)

### INS-01 Every part appears in exactly one step

Priority **critical**, normal.

1. Make the instructions of every example model
2. Count

Expected: No part is missing or appears twice.

Automatic: `[INS-01]`

### INS-02 Nothing, one part, two separate piles

Priority **high**, unusual.

1. Make instructions for each

Expected: They are made or the reason is given.

Automatic: `[INS-02]`

### INS-03 The manual counts the same parts as the model

Priority **high**, normal.

1. Open the manual
2. Go to the last step

Expected: Total and last step agree with the model.

Automatic: `[INS-03]`

### INS-04 Steps, parts, cost and every export on the screen

Priority **critical**, normal.

1. Go through the steps
2. Save PDF, Excel, CSV and wanted list

Expected: All files are made and can be read.

Automatic: `e2e:steps, parts, cost and every export`

### INS-05 Buildable order

Priority **high**, normal.

1. Check the order of the steps

Expected: From the bottom up; every part can be put on.

Automatic: `unit:building instructions >`

## Parts counting and cost (`cost`)

### CNT-01 The parts list holds exactly the parts of the model

Priority **critical**, normal.

1. Count parts of every example by kind and colour

Expected: The same numbers.

Automatic: `[CNT-01]`

### CNT-02 Costs add up in every currency

Priority **high**, normal.

1. Compare the total with quantity times price

Expected: They agree; estimates are marked as estimates.

Automatic: `[CNT-02]`

### CNT-03 CSV, Excel and wanted list agree with the model

Priority **high**, normal.

1. Read the files back

Expected: The same parts and numbers.

Automatic: `[CNT-03]`

### CNT-04 Prices, currencies and savings

Priority **high**, normal.

1. Convert both ways, look for cheaper colours and parts

Expected: Correct and sensible.

Automatic: `unit:parts list and prices >`, `unit:price services >`

### CNT-05 Real shop offers

Priority **medium**, normal. Needs: key.

1. Store BrickLink and Rebrickable access
2. Ask for current offers

Expected: Current prices with their source.

By hand: Needs real access keys, which the person types into the program.

## Settings and interface (`settings`)

### SET-01 Every tab and switch of the settings

Priority **high**, normal.

1. Use each one
2. Restart

Expected: Each works and is kept.

Automatic: `[SET-01]`

### SET-02 Theme, quality, keys and layout are kept

Priority **high**, normal.

1. Change them, restart

Expected: They are as chosen.

Automatic: `e2e:theme, quality, keys and layout are kept`

### SET-03 Window sizes from small to large

Priority **high**, normal.

1. Use small and large windows

Expected: Nothing is cut off.

Automatic: `e2e~nothing is cut off at`

### SET-04 Keyboard help

Priority **low**, normal.

1. Open it

Expected: All keys are listed.

Automatic: `e2e:keyboard help opens`

### SET-05 A computer without 3D graphics

Priority **high**, unusual.

1. Start without WebGL

Expected: The program says so and projects stay reachable.

Automatic: `e2e:without 3D graphics the program says so`

## Visual quality (`visual`)

### VIS-01 Screen "start": nothing covered, cut off or without a name

Priority **high**, visual.

1. Open the screen in both themes and three window sizes
2. Measure every control
3. Save pictures in results/screens

Expected: No overlap, no cut text, no unnamed button, no broken picture.

Automatic: `[VIS-01]`

### VIS-02 Screen "projects": nothing covered, cut off or without a name

Priority **high**, visual.

1. Open the screen in both themes and three window sizes
2. Measure every control
3. Save pictures in results/screens

Expected: No overlap, no cut text, no unnamed button, no broken picture.

Automatic: `[VIS-02]`

### VIS-03 Screen "build": nothing covered, cut off or without a name

Priority **high**, visual.

1. Open the screen in both themes and three window sizes
2. Measure every control
3. Save pictures in results/screens

Expected: No overlap, no cut text, no unnamed button, no broken picture.

Automatic: `[VIS-03]`

### VIS-04 Screen "AI build": nothing covered, cut off or without a name

Priority **high**, visual.

1. Open the screen in both themes and three window sizes
2. Measure every control
3. Save pictures in results/screens

Expected: No overlap, no cut text, no unnamed button, no broken picture.

Automatic: `[VIS-04]`

### VIS-05 Screen "Manager": nothing covered, cut off or without a name

Priority **high**, visual.

1. Open the screen in both themes and three window sizes
2. Measure every control
3. Save pictures in results/screens

Expected: No overlap, no cut text, no unnamed button, no broken picture.

Automatic: `[VIS-05]`

### VIS-06 Screen "world": nothing covered, cut off or without a name

Priority **high**, visual.

1. Open the screen in both themes and three window sizes
2. Measure every control
3. Save pictures in results/screens

Expected: No overlap, no cut text, no unnamed button, no broken picture.

Automatic: `[VIS-06]`

### VIS-07 Screen "test lab": nothing covered, cut off or without a name

Priority **high**, visual.

1. Open the screen in both themes and three window sizes
2. Measure every control
3. Save pictures in results/screens

Expected: No overlap, no cut text, no unnamed button, no broken picture.

Automatic: `[VIS-07]`

### VIS-08 Screen "manual": nothing covered, cut off or without a name

Priority **high**, visual.

1. Open the screen in both themes and three window sizes
2. Measure every control
3. Save pictures in results/screens

Expected: No overlap, no cut text, no unnamed button, no broken picture.

Automatic: `[VIS-08]`

### VIS-09 Screen "settings": nothing covered, cut off or without a name

Priority **high**, visual.

1. Open the screen in both themes and three window sizes
2. Measure every control
3. Save pictures in results/screens

Expected: No overlap, no cut text, no unnamed button, no broken picture.

Automatic: `[VIS-09]`

### VIS-10 The 3D view really shows the model

Priority **critical**, visual.

1. Place four bricks in four colours
2. Look at the picture and at every shape in the scene

Expected: All four colours are visible; no missing material, texture or broken shape.

Automatic: `[VIS-10]`

### VIS-11 The start screen looks like the approved picture

Priority **medium**, visual.

1. Compare with baseline/screens

Expected: At most 1 percent of the points differ.

Automatic: `[VIS-11]`

### VIS-12 The settings looks like the approved picture

Priority **medium**, visual.

1. Compare with baseline/screens

Expected: At most 1 percent of the points differ.

Automatic: `[VIS-12]`

### VIS-13 The empty Build screen looks like the approved picture

Priority **medium**, visual.

1. Compare with baseline/screens

Expected: At most 1 percent of the points differ.

Automatic: `[VIS-13]`

### VIS-14 All text can be read

Priority **medium**, visual.

1. Measure the contrast of every text in both themes

Expected: At least 4.5 to 1 (3 to 1 for large text).

Automatic: `[VIS-14]`

### VIS-15 A look at all screens by eye

Priority **high**, visual.

1. Open every picture in results/screens
2. Look for bad light, crude models, flicker, uneven spacing, mixed styles

Expected: It looks like one finished product.

By hand: The tester must open the pictures and look. Note what was seen as evidence.

### VIS-16 Screen "Find" is laid out properly

Priority **medium**, normal.

1. Open Find with a set, in both themes and three sizes

Expected: Nothing is covered, cut off or without a name.

Automatic: `[VIS-16]`

### VIS-17 The model taken apart is laid out properly

Priority **medium**, normal.

1. Take a car apart, in both themes and three sizes

Expected: Labels and panels are not covered or cut off.

Automatic: `[VIS-17]`

### VIS-18 Fitting parts and replacements are laid out properly

Priority **medium**, normal.

1. Select a beam and look for replacements, in both themes and three sizes

Expected: Nothing is covered, cut off or without a name.

Automatic: `[VIS-18]`

## Performance (`performance`)

### PRF-01 Physics keeps up with real time

Priority **high**, performance.

1. Simulate every example model without drawing

Expected: Faster than real time, and no single step above 60 ms.

Automatic: `[PRF-01]`

### PRF-02 Start

Priority **high**, performance.

1. Measure the start with an empty cache

Expected: Ready within 8 s.

Automatic: `[PRF-02]`

### PRF-03 Small project (150 parts)

Priority **high**, performance.

1. Measure editing, saving, opening, memory, draw calls

Expected: Within config/budgets.json.

Automatic: `[PRF-03]`

### PRF-04 Medium project (about 1,000 parts)

Priority **high**, performance.

1. The same

Expected: Within config/budgets.json.

Automatic: `[PRF-04]`

### PRF-05 Large project (more than 10,000 parts)

Priority **high**, performance.

1. The same

Expected: Within config/budgets.json.

Automatic: `[PRF-05]`

### PRF-06 Smooth pictures while building and driving

Priority **high**, performance. Needs: gpu.

1. Measure frame rate, 95th percentile and spikes

Expected: Within the "gpu" limits. Counts only with a real graphics card.

Automatic: `[PRF-06]`

### PRF-07 No memory leak

Priority **high**, performance.

1. Six rounds through all screens

Expected: Memory and shapes do not grow.

Automatic: `[PRF-07]`

### PRF-08 No errors during the measurements

Priority **high**, performance.

1. Collect all errors

Expected: None.

Automatic: `[PRF-08]`

### PRF-09 Nothing got much slower than before

Priority **medium**, performance.

1. Compare with baseline/perf.json of the same machine
2. Measure a second time if something looks slower

Expected: Nothing more than 1.6 times slower in both measurements.

Automatic: `[PRF-09]`

### PRF-10 Ten thousand parts on the screen

Priority **high**, performance.

1. Draw, edit, undo, save and open them

Expected: Every action below 1.5 s.

Automatic: `e2e:ten thousand parts: draw, edit, undo, save and open again`

### PRF-11 World, lab and manual give their memory back

Priority **high**, performance.

1. Open and leave them four times

Expected: Memory does not grow.

Automatic: `e2e:opening and leaving the world, lab and manual gives the memory back`

## Stability (`stability`)

### STB-01 A minute of random use of the screen Build

Priority **high**, unusual.

1. Click and type at random for a minute
2. Restart

Expected: No error, no freeze, the project still opens.

Automatic: `[STB-01]`

### STB-02 A minute of random use of the screen Manual

Priority **high**, unusual.

1. Click and type at random for a minute
2. Restart

Expected: No error, no freeze, the project still opens.

Automatic: `[STB-02]`

### STB-03 A minute of random use of the screen Test lab

Priority **high**, unusual.

1. Click and type at random for a minute
2. Restart

Expected: No error, no freeze, the project still opens.

Automatic: `[STB-03]`

## Security (`security`)

### SEC-01 No contact with other computers

Priority **critical**, security.

1. Use all screens and watch every request

Expected: No request leaves the computer.

Automatic: `[SEC-01]`

### SEC-02 Code in a project file never runs

Priority **critical**, security.

1. Open a project whose names and notes hold scripts
2. Visit all screens

Expected: They are shown as text.

Automatic: `[SEC-02]`

### SEC-03 The page forbids foreign scripts

Priority **critical**, security.

1. Add a script, run text as code, call another computer

Expected: All three are blocked.

Automatic: `[SEC-03]`

### SEC-04 The browser edition stores no secret keys

Priority **high**, security.

1. Look at the settings and everything stored

Expected: No key field and no key.

Automatic: `[SEC-04]`

### SEC-05 A prepared LDraw file cannot freeze the program

Priority **high**, security.

1. Import it on the screen

Expected: The page answers within ten seconds.

Automatic: `[SEC-05]`

### SEC-07 Text from a file cannot become a formula or a tag in a table

Priority **high**, security.

1. Export names that begin with = + - @

Expected: Spreadsheets show them as text.

Automatic: `[SEC-07]`

### SEC-08 The desktop program is sealed off

Priority **critical**, security.

1. Look at what the page can reach
2. Ask for unknown key names
3. Watch the network

Expected: No system access, unknown names refused, no traffic.

Automatic: `desktop:starts sealed off from the system and without using the network`, `desktop:keys: unknown names are refused, services without a key say so`, `unit:Claude requests >`

### SEC-10 Settings of the desktop window

Priority **critical**, security.

1. Read electron/main.ts

Expected: Isolated, sandboxed, no Node in the page, navigation guarded.

Automatic: `[SEC-10]`

### SEC-11 Page policy

Priority **critical**, security.

1. Read the policy in index.html and dist/index.html

Expected: Only own scripts, no eval, no plug-ins.

Automatic: `[SEC-11]`

### SEC-12 No secret keys in source or build

Priority **critical**, security.

1. Search all files for key patterns

Expected: None.

Automatic: `[SEC-12]`

### SEC-13 No functions that run text as code

Priority **high**, security.

1. Search the source for eval, innerHTML and similar

Expected: None.

Automatic: `[SEC-13]`

### SEC-14 Only known services are named

Priority **medium**, security.

1. List all addresses in the source

Expected: Only the documented ones, all encrypted.

Automatic: `[SEC-14]`

### SEC-15 Libraries without known serious holes

Priority **high**, security.

1. Run npm audit for shipped libraries

Expected: No high or critical entry.

Automatic: `[SEC-15]`

## Windows and Linux program (`desktop`)

### DSK-01 A change made right before closing is there next time

Priority **critical**, normal.

1. Change a project in the desktop program
2. Close the window at once
3. Start again

Expected: The change is there.

Automatic: `desktop:a change made right before closing is there next time`

### DSK-02 A project file opens when it is started

Priority **high**, normal.

1. Save a project to disk
2. Start the file

Expected: The project opens.

Automatic: `desktop:a project saved to disk opens when its file is started`

### DSK-03 A damaged file at the start

Priority **high**, unusual.

1. Start a damaged file

Expected: It is refused; the program works.

Automatic: `desktop:a damaged file given at the start is refused and the program still works`

### DSK-04 Install and start on a real Windows computer

Priority **critical**, normal. Needs: windows.

1. Run Brick-Universe-Setup-<version>.exe
2. Start the program from the Start menu
3. Make a project, close, start again
4. Install the same version again, then uninstall

Expected: It installs without errors, starts, keeps projects, and uninstalls cleanly.

By hand: Needs a real Windows 10 or 11 computer. Emulation such as Wine does not count.

## Web edition (`web`)

### WEB-01 The web edition builds and comes back later

Priority **high**, normal.

1. Describe, build, leave, return

Expected: The model is still there.

Automatic: `web:describe, build, come back later`, `web:works where the browser keeps nothing, and says so`

### WEB-02 Files in the web edition

Priority **high**, normal.

1. Save and open files, manual, parts list; refuse a file

Expected: All work; refusing is not an error.

Automatic: `web:files go through Claude with endings it accepts, and open again`, `web:the manual, the parts list and the wanted list can be saved`, `web:saying no to a file is not an error`

### WEB-03 Install button, theme and world of the web edition

Priority **medium**, normal.

1. Install from the first page
2. Change the theme
3. Drive

Expected: All work.

Automatic: `web:can be installed from the first page`, `web:the theme stays the one chosen in the program`, `web:drives in the world`

## Source code (`code`)

### TSC-01 The source has no type errors

Priority **critical**, normal.

1. Check the program and the tester's own tests with the TypeScript compiler

Expected: No errors.

Automatic: `[TSC-01]`

## Official sets, real vehicles and ready constructions (`sets`)

### SFC-01 Official sets are found by number, name, subject and year

Priority **critical**, normal.

1. Search 42115, "Porsche 911 GT3 RS", "żółta koparka 2021" and K7896

Expected: The right set is first. The source and its date are shown.

Automatic: `unit:the list of sets >`, `e2e:finds a set, lays its parts out`

### SFC-02 Parts lists agree with the stated number of pieces

Priority **critical**, random.

1. Take a hundred sets at random
2. Add up their parts lists

Expected: They agree within 2% for at least 95 sets, and no part is named that is not in the database.

Automatic: `[SFC-02]`, `unit:a parts list > of 42115`, `unit:a parts list > every part named`, `unit:a parts list > of 42173`

### SFC-03 A set that is not in the list is not made up

Priority **critical**, error.

1. Search 42998, which does not exist, and nonsense

Expected: The program says it is not in the list and how old the list is; it shows no invented parts.

Automatic: `e2e:says when a set is not in the list`, `unit:the list of sets > says so when a set is not in it`

### SFC-04 All parts of a set can be laid out and compared with a model

Priority **high**, normal.

1. Lay out the parts of a set
2. Compare a model with the set

Expected: Every piece lies on the ground in its own place; pieces are counted once; it is said that this is no 3D file of the finished set.

Automatic: `unit:a parts list > is laid out`, `unit:a parts list > comparing with a model`, `e2e:finds a set, lays its parts out`

### SFC-05 Newer sets come from Rebrickable only with the person's own key

Priority **medium**, unusual.

1. Look up a newer set with and without a key
2. Enter a strange number

Expected: Without a key nothing is sent; strange numbers are refused; the answer follows the same rules as the list.

Automatic: `unit:newer sets from Rebrickable >`

### SFC-06 Constructions can be kept, used in another project and exchanged as a file

Priority **high**, normal.

1. Save an assembly with its motors
2. Add it to another project, undo
3. Export, import, and import a damaged file

Expected: It arrives complete, in one step, with its own controls; damaged files are refused with a message.

Automatic: `e2e:a construction goes from one project into another`, `unit:constructions in a file >`, `unit:adding a construction to a model >`

### SFC-07 A search on the wrong tab leads to the right one

Priority **medium**, unusual.

1. Open Find in a project and type a set number among the constructions
2. Search for constructions with Polish words

Expected: The window says where it was found and goes there with one click.

Automatic: `e2e:a number typed among the constructions`, `unit:looking for a construction by words >`

## Polish and English (`language`)

### LNG-01 Every text of the program has a Polish one

Priority **critical**, normal.

1. Compare all texts in the source with the dictionary

Expected: None is missing, and each has one translation.

Automatic: `unit:Polish > knows every text`, `unit:Polish > has one translation`, `unit:Polish > translates texts made of pieces`, `unit:Polish > leaves what it does not know`

### LNG-02 Numbers, plurals, parts and colours are written the Polish way

Priority **medium**, limit.

1. Look at 1, 2, 5, 12, 22 parts, at 1957.5 and at names of parts and colours

Expected: "2 części", "5 części", "1 957,5"; parts and colours have Polish names.

Automatic: `unit:Polish > picks the form`, `unit:Polish > writes numbers`, `unit:Polish > names parts and colours`

### LNG-03 The language follows the computer and can be changed at any time

Priority **high**, normal.

1. Start on a Polish computer
2. Change to English in the settings and start again

Expected: It starts in Polish, changes at once and remembers the choice.

Automatic: `unit:Polish > follows the setting`, `e2e:the language can be changed`

### LNG-04 Every screen in Polish fits a small window

Priority **high**, limit.

1. Open all screens, panels and windows in Polish at 1024 and 1366 pixels
2. Run a crash test and open its report

Expected: No English text is left; nothing is covered, cut off or sticks out of its panel.

Automatic: `[LNG-04]`

### LNG-05 Every laboratory test speaks Polish from start to finish

Priority **medium**, normal.

1. Run all tests with a small wall and, where wheels matter, with an off-road vehicle
2. Collect every live message, label, setting and line of the report
3. Compare each word with the words of the English texts
4. Read the kinds of parts, all colours and the parts of the built-in models

Expected: No English word is left.

Automatic: `[LNG-05]`, `unit:Polish > names the parts and colours in the lines of a list`, `unit:Polish > leaves no text half in English`, `unit:Polish > uses every translation that has a gap for something`

### LNG-06 The manager understands and answers every kind of question in Polish

Priority **medium**, normal.

1. Open an off-road vehicle
2. Ask the manager some 40 questions in Polish, one for each thing it can do
3. Compare each word of the answers with the words of the English texts

Expected: Every question is understood and no English word is left, apart from names of sets and rare parts.

Automatic: `[LNG-06]`

## LEGO Technic only, engineering and knowledge (`technic`)

### TEC-01 Every machine asked for in Polish is made of LEGO Technic alone

Priority **critical**, normal.

1. Ask in Polish for fourteen kinds of vehicles and machines of LEGO Technic
2. Look up the official name of every part and the sets it is in

Expected: No brick, plate, tile or slope. Every number is an element of official sets. The mechanical elements the machine needs are there, and it is one piece.

Automatic: `[TEC-01]`, `unit:constructions made only of Technic >`

### TEC-02 LEGO TECHNIC ONLY on the first page gives a tracked excavator without a brick

Priority **critical**, normal.

1. Switch the mode on
2. Type the long Polish sentence about an excavator
3. Look at the controls and make the engineering report

Expected: Six motors with controls of their own, no fault in the report, no part that is not Technic.

Automatic: `e2e:LEGO TECHNIC ONLY on the first page`

### TEC-03 Nothing but Technic gets into a Technic model

Priority **critical**, normal.

1. Add, paste, replace and import bricks in the mode
2. Search the library
3. Save, reload, undo

Expected: They are refused with a message, by hand and in files. Switching the mode on asks first and can be undone.

Automatic: `e2e:in a Technic model the library shows Technic only`, `unit:a model that takes LEGO Technic only >`, `unit:what belongs to LEGO Technic >`

### TEC-04 Polish and English requests for Technic are understood, others are refused openly

Priority **high**, normal.

1. Ask for fourteen machines, a house, a plane and a ship

Expected: The right kind of machine; what has no Technic design is refused instead of built from bricks; open requests lead to a question.

Automatic: `unit:requests for LEGO Technic >`

### TEC-05 Technic sets by kind, year and element number, with every inventory intact

Priority **high**, normal.

1. Filter by product line, kind and year
2. Look for 42115, 42173, 42100, 42082 and 8880
3. Ask for the sets with a part

Expected: Found; the quantities agree with the parts lists.

Automatic: `unit:sets of LEGO Technic >`, `unit:one part in many sets >`, `e2e:official Technic sets are found by kind and year`

### TEC-06 A parts list is never shown as a finished model

Priority **critical**, normal.

1. Open a set, build it from its parts, open a digital model of it

Expected: The program says what it has: a list, a file made by a builder, or a design of its own; and it counts how complete the model is.

Automatic: `unit:how much of a set is in a model >`, `e2e:official Technic sets are found by kind and year`, `e2e:a digital model from BrickLink Studio opens`

### TEC-07 Digital models from BrickLink Studio and LDraw open

Priority **high**, normal.

1. Open .io and .ldr files, a locked, an empty and a damaged one

Expected: Good ones open part by part; the others are refused with a reason.

Automatic: `unit:digital models >`, `e2e:a digital model from BrickLink Studio opens`, `e2e:a model from a file can be changed`

### TEC-08 A changed version never touches the original

Priority **critical**, normal.

1. Change a finished model from a Polish sentence
2. Compare, show and open the original

Expected: The change is a project of its own with a comparison; the original is the same to the last part.

Automatic: `e2e:a changed version is a project of its own`, `unit:changing a finished model >`, `unit:what a sentence asks to change >`, `unit:what the changes say >`, `e2e:a model from a file can be changed`

### TEC-09 The engineering report finds faults and admits what it did not test

Priority **high**, normal.

1. Make the report for good and for faulty models

Expected: Unknown parts and bricks in a Technic model are faults; without the simulation nothing about the running gear is called good.

Automatic: `unit:the engineering report >`, `e2e:the engineering report answers every question`

### TEC-10 Assemblies of the library move as described and are checked before they are added

Priority **high**, normal.

1. Switch on the motor of the worm gear, the reduction, the differential, the turntable and the cylinder
2. Offer assemblies to a Technic model

Expected: Ratios 24:1, 3:1 and 28:20; the cylinder moves only with a pump; what does not fit is named.

Automatic: `unit:assemblies of the library in motion >`, `unit:does an assembly fit this model >`, `e2e:before an assembly is added`

### TEC-11 The knowledge base answers in Polish and can be extended

Priority **medium**, normal.

1. Ask ten questions
2. Export and import notes of one's own, also damaged ones

Expected: The first answer is about the subject; every note is there in Polish; own notes stay marked as own.

Automatic: `unit:the knowledge base >`, `unit:notes of your own >`

### TEC-12 The card of a part shows verified values only

Priority **medium**, normal.

1. Open the card of gears, motors, pins and beams

Expected: Teeth, distances, connection points and matching parts agree with the part; Technic parts are matched with Technic parts.

Automatic: `unit:the card of a part >`

### TEC-13 A model comes apart into assemblies step by step and goes back together

Priority **high**, normal.

1. Take a car apart in steps, put one assembly on the bench, put everything back

Expected: Every step can be undone; at the end the model is exactly as before.

Automatic: `e2e:step by step: one assembly after another`, `e2e:DISASSEMBLE INTO COMPONENTS`, `unit:LEGO Technic models >`, `unit:one step at a time >`

### TEC-14 Digital models of official sets are what they say they are

Priority **high**, normal.

1. Look at every model that comes with the program
2. Count its parts against the parts list
3. Open 8880, 42082, 42100 and 42115

Expected: Every model belongs to a set, names its builder and date, and the count beside it is right. All its parts exist. 42173 has none, and the program says so.

Automatic: `unit:digital models of official sets >`, `e2e:the finished model of an official set opens`

### TEC-15 What belongs together in a set model is joined

Priority **high**, normal.

1. Look at chains, tracks, pistons, wheels and joints of the set models

Expected: Chains and tracks are closed loops, pistons sit on their crankshafts, tyres on their rims. Less than 1.5 % of the pairs of parts count as overlaps.

Automatic: `unit:what holds together in them >`

### TEC-16 A set model drives off whole

Priority **high**, normal.

1. Open 8880
2. World

Expected: Nothing breaks or falls out, the program says how many parts the file joins to nothing, and the model is cheap enough to follow.

Automatic: `unit:a digital model in the world >`, `e2e:in the world a set drives off whole`

### TEC-17 Files made in other programs

Priority **medium**, normal.

1. Import a file with groups, parts inside the file, old part numbers and joints drawn in pieces

Expected: Groups are kept, old numbers find the part, joints in pieces work.

Automatic: `unit:model files >`, `unit:other numbers of the same part >`

### TEC-18 The suspension of a set model works

Priority **high**, normal.

1. Open 8880 or 42115
2. World
3. Watch the wheels, then the Check panel

Expected: The shock absorbers push the wheels down until they carry the car. The springs are those of the parts list. Wheel hubs turn in their bearings and are driven by their shafts.

Automatic: `unit:shock absorbers that a file has in pieces >`, `unit:wheel hubs turn in their bearings`, `unit:a tile or a small rim on its pin stays there`, `unit:steering links and push rods hold at both ends`, `unit:a link that points a little past its ball`, `unit:the engineering report tries the suspension of a set model`

## The AI as a team of LEGO Technic engineers (`engineers`)

### ENG-01 Every combination of systems makes a sound machine

Priority **critical**, normal.

1. Build every design the AI can choose: carrier, body or platform, tool, suspension, gearbox, drive, number of stations
2. Look at parts, connections and moving pieces

Expected: Only LEGO Technic parts, no part inside another, one piece, every moving piece is stiff in itself and turns only where it should.

Automatic: `unit:every combination of systems`

### ENG-02 Ten tasks of rising difficulty, from an engine to a factory

Priority **critical**, normal.

1. Give the AI ten tasks in Polish, each harder than the one before
2. Build each one, turn every motor both ways, drive the vehicles

Expected: Technic only, no clashes, one piece, nothing breaks, every motor moves something, no moving piece passes through another, vehicles drive.

Automatic: `[ENG-02]`

### ENG-03 A conversation in everyday Polish changes one machine

Priority **critical**, normal.

1. Zrób mi terenówkę
2. Chcę, żeby miał skrętną tylną oś.
3. Dodaj mu skrzynię biegów
4. Zbuduj most

Expected: Each sentence changes only what it is about, the versions before are kept, a new subject starts a new model.

Automatic: `unit:understanding everyday Polish`, `unit:a conversation about one machine`, `e2e:a conversation in Polish changes one machine step by step`

### ENG-04 Creative, Engineering and Extreme detail

Priority **high**, normal.

1. Build a car in Engineering
2. Switch to Extreme detail and design it again
3. Switch back

Expected: The project stays the same one. What was asked for is kept in every mode; back in Engineering it is the first car again.

Automatic: `unit:modes >`, `e2e:the mode can be switched without losing the project`

### ENG-05 What the engineers report is what a tester measures

Priority **critical**, normal.

1. Let the AI try out a vehicle
2. Measure the same way in a simulation of your own

Expected: Both distances agree to within 15%.

Automatic: `[ENG-05]`

### ENG-06 Nothing is called tried out without a trial that went well

Priority **critical**, normal.

1. Design with and without trials
2. Read every reason, result and note of the knowledge base

Expected: "Simulated" and "verified" stand only where a trial ran and passed.

Automatic: `[ENG-06]`, `unit:the team of engineers > without a simulation nothing is called tried out`, `unit:learning from trials`

### ENG-07 A design can be stopped in the middle of its trials

Priority **high**, normal.

1. Start a large design with trials
2. Stop it

Expected: It stops within three seconds and leaves the open model as it was.

Automatic: `[ENG-07]`, `unit:the team of engineers > stops when it is told to`

### ENG-08 The figures of the explanation are true

Priority **high**, normal.

1. Read the speed in the explanation
2. Measure it on the road
3. Read the turning circle of a car, a car that steers with all wheels and a tractor
4. Drive the circle and measure it
5. Look how far the compared springs got on the bumps

Expected: The speed and the measured circle agree with the tester's own measurement. The driven circle is larger than the calculated one, by less than half. Springs with which the car gets stuck do not win.

Automatic: `[ENG-08]`, `unit:the team of engineers > explains the machine in plain words and with numbers`

### ENG-09 A hall of more than 3,000 parts

Priority **high**, performance.

1. Fabryka z ośmioma stanowiskami
2. Save and open it

Expected: Designed in less than 30 seconds, saved and opened again without a change.

Automatic: `[ENG-09]`

### ENG-10 A report of trials that was changed in the file

Priority **high**, security.

1. Change the results of the trials in a project file
2. Open it

Expected: The report is dropped, the model stays.

Automatic: `[ENG-10]`, `unit:the team of engineers > the study survives a file`

### ENG-11 What is not built is said openly

Priority **critical**, normal.

1. Ask for MacPherson struts, a multi-link suspension, pneumatic cylinders on a digger, a road roller, a backhoe loader, a truck with six speeds, a truck with four axles, a long wheelbase

Expected: The AI builds the nearest thing and says what it left out and why, or refuses. It never shows it as if it were there.

Automatic: `[ENG-11]`, `unit:learning from trials > suspensions that are not built are marked as such`, `unit:understanding everyday Polish > says openly when only the nearest machine can be built`

### ENG-12 The engineers speak Polish

Priority **high**, normal.

1. Set the program to Polish
2. Build a car with a gearbox with trials
3. Open every decision, then the explanation in plain words and with numbers

Expected: No English word is left.

Automatic: `[ENG-12]`

### ENG-13 The panel shows what the engineers did

Priority **high**, normal.

1. Build a car with a gearbox with trials
2. Read trials, decisions, compared designs and the explanation
3. Remove a part by hand

Expected: All trials are listed with their results, and after a change by hand the panel says that they belong to the design as it was.

Automatic: `e2e:a car with a gearbox is tried out before it is shown`, `unit:the team of engineers`

### ENG-14 One lever for a whole gearbox

Priority **high**, normal.

1. Build a gearbox with six speeds
2. Go through the speeds with one lever, then let it shift by itself

Expected: Every speed turns the output as its teeth say. The program says that it is the one who shifts, not a mechanism.

Automatic: `unit:one lever for a whole gearbox`

### ENG-15 The slopes and speeds in the report are possible

Priority **high**, normal.

1. Read the largest slope that the engineers name for a car, a truck, a tractor and a bus
2. Lean gravity by 5 degrees less and by 6 degrees more and drive
3. Drive up the ramp of the laboratory at both angles
4. Read every figure of eight machines

Expected: It climbs the smaller slope and not the larger one, on the ramp too. No speed of 0, no endless force, no axle of length 0.

Automatic: `[ENG-15]`
