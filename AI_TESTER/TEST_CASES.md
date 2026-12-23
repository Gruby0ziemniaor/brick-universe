# Test cases

> Written from `cases.json` by `npm run qa -- check`. Change the cases there.

197 cases: 41 critical, 100 high, 38 medium, 18 low. 191 run automatically, 6 are done by hand.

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

### PRJ-14 Bringing back an earlier version keeps unsaved work

Priority **high**, unusual.

1. Settings: switch off "Save automatically"
2. Save a model of one brick with Ctrl+S, then add three bricks without saving
3. Menu, "Earlier versions", Restore
4. Bring back every version of the list and count the bricks

Expected: As the message promises, the version with four bricks is in the list; no work is lost.

Automatic: `[PRJ-14]`

### PRJ-15 A new name given during a build stays

Priority **medium**, unusual.

1. Start a build from the start screen
2. Go back to "All projects" while it runs, rename the project there
3. Wait until the build is ready, look at the start screen

Expected: The project keeps the name the person gave it.

Automatic: `[PRJ-15]`

### PRJ-16 Times in the project list are written correctly

Priority **low**, unusual.

1. Look at a project saved 3 hours, 30 hours and 75 hours ago

Expected: "3 h ago", "1 day ago", "3 days ago".

Automatic: `[PRJ-16]`

### PRJ-17 A search that is no longer shown does not hide projects

Priority **medium**, unusual.

1. Have five projects, search for one of them
2. Delete the one that was found

Expected: The four other projects can be seen, or the search field is still there and can be emptied.

Automatic: `[PRJ-17]`

### PRJ-18 A double click on "New project" makes one project

Priority **low**, unusual.

1. Double-click "New project"
2. Go back to the start screen

Expected: One new project.

Automatic: `[PRJ-18]`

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

### LIB-11 Old part numbers are found

Priority **medium**, normal.

1. Search for every old number the database knows

Expected: The part of today appears, as it does when a file with the old number is imported.

Automatic: `[LIB-11]`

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

### EDT-10 "Mirror a copy" does not put the copy into the original

Priority **medium**, unusual.

1. Put three bricks in a row, select the middle one
2. Press "Mirror a copy"

Expected: No two equal bricks at the same place; a copy that has no room is put aside or refused with a message.

Automatic: `[EDT-10]`

### EDT-11 Building symmetrically makes no overlapping bricks

Priority **medium**, unusual.

1. Switch on "Mirror left and right"
2. Place a brick that reaches over the middle, but is not centred

Expected: The program refuses or leaves the mirrored brick out, like at any other overlap.

Automatic: `[EDT-11]`

### EDT-12 A copied motor goes away with one undo

Priority **low**, unusual.

1. Copy a motor that has a control, place it
2. Ctrl+Z once

Expected: Parts and controls are as before.

Automatic: `[EDT-12]`

### EDT-13 The joint slider shows the chosen joint

Priority **low**, unusual.

1. Turn a joint to 90 degrees with the slider
2. Select a part on another joint
3. Go back to the first and undo

Expected: The other joint shows 0; after undo the first shows 0 again.

Automatic: `[EDT-13]`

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

### AIC-12 Polish colours and sizes are used

Priority **medium**, normal.

1. Describe models with a colour or size in Polish, also with ż, ł, ą, ę at the edge of the word

Expected: Same colour and size as with the English word.

Automatic: `[AIC-12]`

### AIC-13 "Without" is respected

Priority **medium**, normal.

1. Describe a car without a spoiler and a house without a chimney, in English and Polish

Expected: The part is not built.

Automatic: `[AIC-13]`

### AIC-14 Subjects of two words are recognised

Priority **medium**, normal.

1. Ask for a school bus, firefighter truck, tower crane, warship, battleship and "I am building a castle"

Expected: The right kind of model, or the honest message that the subject is not known.

Automatic: `[AIC-14]`

### AIC-15 The number of floors is understood in Polish

Priority **low**, normal.

1. Ask for houses with 2 to 5 floors in the usual Polish forms

Expected: The house has that many floors.

Automatic: `[AIC-15]`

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

### MAN-06 Polish orders are understood like English ones

Priority **medium**, normal.

1. Give eight everyday orders in English and in Polish with Polish letters

Expected: Each pair starts the same tool.

Automatic: `[MAN-06]`

### MAN-07 Questions about weight, parts and size work in Polish

Priority **medium**, normal.

1. Ask how heavy, how tall and how many parts, and whether it is stable, in both languages

Expected: Same answer in both languages.

Automatic: `[MAN-07]`

### MAN-08 "From red to blue" becomes blue

Priority **medium**, normal.

1. Say "change red to blue" and three similar sentences to a red model

Expected: The colour named as the goal is used.

Automatic: `[MAN-08]`

### MAN-09 An order for bricks of one colour leaves the others alone

Priority **medium**, normal.

1. Four bricks: red, blue, yellow, white
2. "paint the red bricks green", undo, "remove the red bricks"

Expected: Only the red brick changes, or the manager says that it cannot do that.

Automatic: `[MAN-09]`

### MAN-10 Parts of the model are found by Polish names

Priority **low**, normal.

1. Open the supercar
2. "Gdzie są silniki?", "Pokaż koła"

Expected: The same parts are marked as for "Where are the motors?" and "Show the wheels".

Automatic: `[MAN-10]`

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

### VEH-09 Arrow keys respect the limits of the motor power

Priority **low**, unusual.

1. Set the power of a motor to 100, press arrow up
2. Set it to 5, press arrow down

Expected: The value stays between 5 and 100, as when it is typed.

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

### LAB-01 All thirteen tests end with sound numbers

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

### IOX-09 The name of an LDraw model comes from its title lines

Priority **low**, unusual.

1. Import files with only "0 Name:", with ROTSTEP and with CLEAR

Expected: The name of the file line, never an order for the viewer.

Automatic: `[IOX-09]`

### IOX-10 Every kind of line end is read, parts of size zero are not

Priority **low**, unusual.

1. Import the same model with Linux, Windows and old Mac line ends
2. Import a part whose matrix is all zero

Expected: One brick each time; the part without a size is left out and counted.

Automatic: `[IOX-10]`

### IOX-11 Polish letters of the name stay in exported files

Priority **low**, normal.

1. Name the project "Żółty dźwig"
2. Export as .brick and .ldr

Expected: File names and the title line contain the full name.

Automatic: `[IOX-11]`

### IOX-12 Own parts travel with an exported project

Priority **medium**, unusual.

1. Add an own part, use it, "Export project"

Expected: The part is in the file, or the program says that it is missing there.

Automatic: `[IOX-12]`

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

### CNT-06 One part is called "part"

Priority **low**, normal.

1. Model with one brick of a rare colour
2. Cost, "Find savings"

Expected: "1 visible part".

Automatic: `[CNT-06]`

### CNT-07 Escape leaves a price as it was

Priority **low**, normal.

1. Click a price, type 99, press Escape

Expected: The old price.

Automatic: `[CNT-07]`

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

### VIS-16 The mark around the chosen colour is complete

Priority **low**, visual.

1. Choose the first, the sixth and the twelfth colour of the palette

Expected: The ring can be seen on all four sides.

Automatic: `[VIS-16]`

### VIS-17 Sliders look right in the light theme

Priority **low**, visual.

1. Test lab in the dark and in the light theme, look at the height slider

Expected: The empty part of the track is quieter than the filled part.

Automatic: `[VIS-17]`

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
