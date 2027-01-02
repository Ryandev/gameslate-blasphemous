# Blasphemous

<!-- mabel:game-support:start -->

| Game | Builds | Map & Layers | Camera | Live on Map | Pins & Wayfind | Inventory & Missions | Ref & AI |
|---|---|---|---|---|---|---|---|
| [Blasphemous](README.md) | `c25a070b…` (unit), `8ef8e2a9…` (unit) | 2D surfaces · single | pan/zoom, 2D rotate | player (heading), enemies (dots), NPCs (dots) | exits, items, objectives, POIs, auto-hide, wayfind, notes | items (full)+game icons; missions (main+side+collectibles) | ref (10), chips, wayfind UI |

**3.5 stars: 76%**

Map 19 of 25, Items 5 of 8, Missions 5 of 8, Manual 9 of 14, Chat 2 of 3

Not in this game: 3D tilt (The game is seen from the side, so there is nothing to tilt); Height shading (The game is seen from the side, so height is up the map already); Switch floors (Each region is one drawing from top to bottom, with no floors); Floor names as in the game (Regions have no floors to name); Other floors shown faintly (Regions have no floors to show); Rivals and other players (Nobody races or fights beside you); Tap a stair to change floor (Regions have no floors to change); Level and experience (The game has no levels to gain)

<!-- mabel:game-support:end -->

## Start here

1. **Build the maps once**: open the cog on the PC or a paired device, find Blasphemous under Plugins, tap Review
   files, then Allow and build. The outline comes first and the drawn rooms after it, a few regions at a time.
2. **Start the game through Mabel**, or nothing of your play is read: in Steam, set Blasphemous' launch options
   to `~/.local/bin/mabel run -- %command%`. The first time, Mabel asks "Read
   Blasphemous?": answer Allow, on the PC or a paired device. The maps and Reference's backstory work without it.
3. **After an update that adds places to the Map**, build the maps again from the cog: the pins of Main Quests
   and Reference's enemies are built with them, so until then neither is there.

## Builds & Asset Extraction

Two versions work, both Steam's 4.0.67 (Unity 2017.4.40f1), on Linux:

- the native Linux one (build `c25a070b…`);
- the Windows one run through Proton (build `8ef8e2a9…`), as when Proton is picked in the game's Compatibility
  settings. It needs a Mabel that knows its Mono and its Unity (core MONO-30, MONO-31).

Changing from one to the other asks for no new build of the maps: everything built came out the same from both
versions' files. The maps, the pictures and most
names (all but the enemies') are built on the player's PC from their own
`Blasphemous_Data/data.unity3d`, with the cog's build button:

- **The map**, from the game's own cell map (`new maps/cvstodiadlc3`, the one the game loads) and
  each room's `_LAYOUT` and `_LOGIC` scenes.
- **Its pictures**, one for each region and one for the whole world, from each room's `_DECO` scene.
  Each is a part of its own: the outline is there first, and a picture shows as it is built, started in the
  order of the game's own region numbers.
  The slowest, the whole map, takes about 2 minutes by itself, or 2 min 40 s when it has to read the
  world first; the slowest region takes under 80 s (one thread of a busy laptop, 2026-12-24). The app
  stops a part at 10 minutes of its own time.
- **The logo** in the header, from the title screen.
- **The items' pictures**, from the sheet the game's own inventory draws them from.
- **The enemies' pictures**, a sprite of each standing, from the game's shared files, and the regions each waits in, from
  the points in the rooms' scenes that make one (`enemy-notes.ts`; **untested on the game's own files**).
- **The people's and the bosses' pictures**, a sprite of each, from the same files or those of the room they
  are in (`portraits.ts`).
- **The names** of regions, items and bosses, from the game's English text tables. The enemies' names
  aren't built: the game has none to show, so the pack holds them (Reference, below).

This repo holds none of the game's art, maps or text. What it holds of the game is ids (its own words
for items, flags, scenes, sprites, their sheets, classes and fields), the names of enemies, people, bosses and places,
and a manual in our own words (`manual-text.ts`). `plugin/unity/` reads Unity's formats and knows nothing of this game; `plugin/blasphemous/` knows the game.

Decomp search (2026-12-23): no decomp of the game on GitHub, only mods and a modding API. Nothing
was taken from them, and no reader of Unity's or Odin's formats was ported: `plugin/unity/` was
written for this plugin. Class and field names come from the game's own assemblies. So do a few rules of
how it behaves, learnt by reading what those assemblies do, disassembled: how a background drifts with
the camera (`parallax.ts`), when the save marks an enemy as killed (`enemies.ts`), when it writes a room down
and by what name (`opened.ts`), when a player made anew has back what they had (`vitals.ts`), and when an enemy
can be seen (`sight.ts`). When somebody is in a room
was learnt the same way from the rooms' own state machines, which the game's files hold as data: which
flags and items each asks for before it shows them. They are put in
our own words and written anew; none of the game's code is here.

## Map

- **Whole map** shows all of Cvstodia with the name of each region you have been to, and one pin: where Main Quests says to go next
  (**unproved in play**).
- **Each region** is a map of its own: floors and walls, one-way platforms and ladders, from the
  shapes the game collides with. Walls and floors are pale stone, platforms you can jump up through
  orange, ladders light blue.
- **Drawn** shows the rooms as the game draws them, and is what the map opens on once it is built;
  **Outline** shows the shapes above. The picture is the game's own art, layer by layer (`room-picture.ts`,
  `map-picture.ts`), without its fog, people, enemies or things to pick up. A far background goes with
  the game's camera: in a long room it starts again at each screen, as the camera would show it there,
  unless it was painted as long as the room (`parallax.ts`). A region is drawn at the
  game's own size down to 1/8 of it, by how far it stretches, at most 4096 pixels a side; the whole map
  is at 1/15.
- **Dark regions are lifted**: the game has no light of its own in these scenes, only dark paint. A
  region whose darkest rooms couldn't be read on a phone has its shadows raised by one curve worked out
  from its own rooms (`readable.ts`); what is bright stays as painted.
- Every room stands where the game's own map screen puts it. The game keeps rooms as separate
  scenes that overlap in its world, so there is no other arrangement in which they all fit; a room
  bigger than its cell on that screen is squeezed into it.
- **Pins**: Prie Dieus (those the game's map marks), items (chests say so), the Ossuary's bones,
  Children of Moonlight, the people, the shrines, the gates and lifts, where bosses are fought, and the ways to other regions. A room the game's map leaves out has its
  things pinned at the door that leads to it.
- **People**: twenty of them, from Tirso in Albero on, each pinned where their room has them and
  named once you have talked to them (or, for the five the game keeps no mark of talking to, once you
  have been there). Deogracias is "Somebody waits here" on The Holy Line until his scene there is played. Many come and go: their pin is there only while the save says they are, by what the
  room itself asks of it (`people.ts`), so none of those shows while the game isn't running
  (**unproved in play**).
- **Shrines**: the Lady of the Six Sorrows, the fonts for fervour and for flasks, the Mea Culpa altars,
  the confessor statues and the portals. The Lady's shrines, the fonts for fervour, the altars and the confessors'
  trials tick themselves once done (**unproved in play**); the fonts for flasks and the portals don't.
- **Gates and lifts**: the shortcut gates that open from one side, those that open once a riddle or an
  ambush is over, a sealed door, a lever, and the lifts between floors. Each says how it opens, and ticks itself
  as "Opened" once the save records it (`gates.ts`; **unproved in play**).
- **Gates, ladders and levers the save remembers by their room** (`opened.ts`): 21 gates, 13 ladders to let down
  and 8 levers that set a platform moving. Each ticks itself once you leave its room, or rest at a Prie Dieu,
  since that is when the game writes it down (**unproved in play**).
- **Bosses**: where fifteen of the sixteen the save records one by one are fought (`bosses.ts`), each as "Boss". Tap one for its name once their
  fight has begun. The four Amanecidas' tombs and the hall of the fifth are there only once the horn that wakes
  them has been played for each (**unproved in play**).
- **You**: an arrow follows you, points the way you face and opens your region's map.
- **Enemies**: those alive in your room, each where it stands, with a bar of its health under it
  (`foes.ts`; **unproved in play**). One is called "Enemy" until you have killed one of its kind, as in Reference;
  the few kinds the game doesn't count stay "Enemy".
  One further than a screen from you shows only where the game's own map does.
- **A boss's bar**, with its name and health, while the game draws its own (**unproved in play**): Ten Piedad,
  the Warden of the Silent Sorrow, Esdras, Crisanta, Escribar, the Charred Visage, Melquíades, Expósito, Quirce and
  Sierpes. The last Amanecida, Laudes, has one too, named "Boss": the game has one id for all five.
- **What you haven't explored** is held back until the game's own map shows it, unless spoilers are
  set to show everything.

- **Hidden places** aren't drawn or pinned until you have found them: rooms no open way leads to (the
  game's map shows them once you've been there), and corners of a room behind a wall or a floor to
  break. A way that has to be opened first has no pin until you've been on both sides of it.

A pin ticks itself when you find the thing (**unproved in play** but for a Child of Moonlight), or can be marked done by hand. At
the spoiler level "What's left, not what it is" items are named, as in every Mabel game; "Only
what I've found" hides them until they're marked done.

## Vitals, Inventory, Missions & Reference

- **Health and fervour** are bars, against the most the game's own bars show. **Tears of Atonement**,
  **Bile Flasks** (left, and of how many) and **guilt** are counted under them (guilt **unproved in play**).
- **What you carry**: relics, rosary beads, prayers, Mea Culpa hearts, bones and quest items, each with
  its picture (**unproved in play**). Tap a count at the top for the list with the names, and the
  region each is found in when the map pins it.
- **Children of Moonlight**: how many of the 38 are freed, and a list by region.
- **Missions**: Main Quests says where to go next, from the way out of the Brotherhood to the end of the game, and
  the places already behind you (`walkthrough.ts`; **unproved in play**). Each step says where its way starts, and has "Show on map" and a picture of what it is about
  (`step-places.ts`; **unproved in play**). It names places, never who waits there. The three
  Humiliations can be done in any order, and so can the first two masks: it says the first one you haven't. The Wall
  opens once one of them is in the great lift; the key won there runs a lift to the third mask. A guard you got past without a
  fight counts as passed (**unproved in play**). The last steps stay "?" until you have climbed the rooftops.
- **Side Quests** (`quests.ts`, `boss-missions.ts`; **unproved in play**): the Children of Moonlight and the bones, by their count;
  eleven errands people have for you, each with where, what it needs and gives, its steps, and "Show on map" to where to go now;
  and the seven bosses off the main way that the save records as beaten, each with where it is fought and what opens the fight, from when you have been in
  its region. An errand opens once you have met its person, and ticks by the gift that ends it or by the marks their rooms ask for. One that can't be ended any more says Failed, and why.
  An unbeaten boss is "A boss in" its region, whatever the spoilers are set to; with them set to show everything, Reference has the
  names of all.

- **Reference** is the game's manual, a page for each part (`manual.ts`, `manual-text.ts`; **unproved in play**):
  **Story**, the backstory and then each part as your save reaches it; **Characters**, each once you have met them, and
  **Bosses**, each from when their fight begins, with their pictures and, for most, how to beat them; **Controls**, an Xbox or a PlayStation pad with what
  each button does; **How to play**; **Relics**, what each you have found does; **What opens the way**, what each kind of
  barrier needs and whether you have it; and, once the rooftops' last guard is behind you, **How it ends**. The endings
  Mabel can't tell stay "?" until you reveal them.
- **Chat** knows the region you are in, by the map; your health, fervour and counts; how far the story has got, whom you
  have met and beaten; and what Main Quests says is next, with the way to it (`facts.ts`). It offers to be asked what the
  save makes useful: which Humiliation first, how to lose your guilt, the way to the next place, how to get stronger, and what
  to finish before the end (`chips.ts`). It is told of nobody you haven't met or beaten (**unproved in play**).
- **Enemies** is a page of Reference too: the 51 kinds of enemy the game counts for its achievement for killing one of each,
  with their pictures and the regions each waits in. Pick a region you have been to, to see those you know there. One is named once the save says you
  have killed one (**unproved in play**), or with spoilers set to show everything. The game shows no names for them: these
  are the words its own files use.

## What is missing, most useful first

What would help a player most, in that order. Nothing here is begun.

1. **How to beat an enemy**, on its card and its page: all 51 kinds say where they live and none how to fight them. A boss’s card on the Map could say what the boss’s page says.
2. **What each thing does**: the beads, the prayers, the sword’s hearts and the quest items. Only the 7 relics say it.
3. **What you wear**, told from what you only carry.
4. **The sword’s moves and the prayers**: what each does, and its buttons.
5. **The way from one region to the next as a line**: the app draws a straight one.
6. **Enemies seen in recorded play**: they are built and tested on a made-up game, and only the first boss has been watched on a real one.
7. **Where to get what nobody left lying about**: what people give or sell, and what bosses leave.
8. **Whether you have what an errand needs.**
9. **The last buttons**: the map, the inventory, pause, and letting go of a ledge.
10. **A picture of the game’s screen** with each part explained, hints in steps, the lines over the picture, and the boss rush’s best times.

## Limitations

- **Not tracked:** where you are in a room the game's own map leaves out, the boss rush's among them. The arrow
  goes, and no enemy or boss's bar shows, until you are back on the map.
- **Not tracked:** where you are, and what you've explored, when the game runs the map of an older set
  of chapters: this map is of the last one. The plugin's log says so.
- **Not tracked:** any ending but the one with the thorn full grown. The save is believed to keep no mark of the
  others, which hasn't been proved: only the last room's own scene was read. Missions' last step stays open after them.
- **Not tracked:** whether you hold a mask: a step ticks by the fight, or by the lift to it, so Main Quests can go on
  before you have picked the mask up. The step that needs all three says where each is.
- **Not shown:** the way from one region to the next as a line: Main Quests says it in words, and its pin is where
  the step ends.
- **Not shown:** which corners behind a breakable wall you have opened: they stay drawn as rock, or under
  their cover on Drawn. The save says which walls are broken, but the app can't draw one part of a room
  differently without fog, or a gap, giving the place away before then. A thing in one is pinned once you
  have found it.
- **Not shown:** things no place could be proved for: the bone "Jaw of Ashgan, the Inquisitor", and
  some Children of Moonlight. Their rooms are off the game's map, with no certain door to them. Nor are the
  Prie Dieus in rooms the game's map leaves out.
- **Not shown:** items people give or sell you, or bosses leave; things that aren't there until
  something else happens in the game; breakable walls.
- **Not shown:** people whose place no flag settles: Esdras and Perpetva on the road, Miriam at the
  portals between her errands, Cleofas once dead, and those met in dreams (the golden visages and the
  Blessed Lord of the Salty Shores), whose rooms are on no map.
- **Not shown:** two that can't be killed (the drowned and the golden corpses): the game hides
  them where they lie, and their mark would give them away. In four rooms an enemy that waits in a hidden corner, and
  others of its kind there, show only once hurt.
- **Not shown:** Tizona, which comes and goes unseen: no play has shown yet that what Mabel reads says
  when it is in sight. The few helpers a boss calls aren't either, and a Child of Moonlight has
  its pin.
- **Not shown:** some kinds until they are in sight: Cimbalillo and Wraith while they are faded out, Restless Bones, Forgotten Wail and
  Sickening Wail while they are under the ground, Captive in the
  Canvas until it comes off the wall, and Damned, both kinds of Wakeful Alcove and a turret of Mourning and Havoc until hurt.
- **Not shown:** the bars of Tres Angustias, Isidora, four of the Amanecidas and the Last Son of the Miracle: their
  rooms are on no map, so there is nowhere to draw them.
- **Not shown:** in Reference, an enemy's health, the few enemies the game doesn't count, and the region of a kind that no room
  makes by itself, such as one another enemy throws: its card says none, and picking a region leaves it out.
- **Not shown:** in Reference, a relic by its own name (it is "Relic 1", as in Inventory), and a picture of the game's screen
  with its parts explained.
- **Not shown:** the errands of Tirso and Nacimiento, and which bones or remains you have handed over: no mark of
  the save's is proved to say how far they are. Reference tells of them once you have met them, and Tirso's herbs
  are best brought before each boss.
- **Not shown:** a picture beside a side quest; what is
  equipped, the bile vessels given up for flasks, and boss keys.
- **Not shown:** that a wall can be broken; levers that can be switched back; gates that open and shut for a
  fight; and one gate in the sewers that stands past the edge of the game's own map. Where one lever opens
  two gates or drops three ladders, one of them is pinned.
- **Not shown:** the small lifts inside the prison's riddle rooms.
- **Not shown:** how to beat the four Amanecidas and Laudes: their pages in Reference say only who they are and where.
- **Not shown:** where Isidora is fought: no door on the map leads straight to that room. A tomb the horn hasn't raised yet has no
  pin either, so its boss's row has no "Show on map" until then.
- **Not shown:** in Controls, the buttons for the map, the inventory and the pause menu, and for letting go of
  a ledge: the game's own pad settings and the players' guides don't agree on them. A keyboard's keys aren't there either.
- **Not shown:** on the Outline, a hidden place's walls and floors, even once you've found it or with
  spoilers set to show everything. The app has no way yet to hold ground back without drawing fog where
  it is. Drawn has them.
- **Not shown:** pins in hidden places, with spoilers set to show everything, until you've been there.
- **Not shown:** an item's name when you tap its picture; its list has it. The app takes the names of items
  from the plugin only, and the game's aren't in this repo.
- **Not shown:** the last two bosses by name in Missions and on the Map, where one "Boss" pin stands for both: the save
  has one flag between them. Reference opens
  each as its fight begins and both by the flag, without a picture. The game takes the flag back when you go in to them again, and they close
  until you win or have done the climb.
- **Not shown:** health as the row of drops one of the penitences makes of it; the bar is right.
- **Can be wrong:** what the chat says of an item: it is told only Mabel's number for each, since the names are in the
  lists built on your PC, and is asked not to guess.
- **Can be wrong:** the card of an enemy you have killed names every region its kind waits in, also those you haven't been
  to: the app can't hold back one line of a card.
- **Can be wrong:** "Two golden eyes" says Failed when the bridge's guard is marked beaten without the mark he leaves when he
  lets you by. Both marks were read in the game's scenes, neither way seen in play.
- **Can be wrong:** in a second pilgrimage, an errand whose gift you carried over is ticked from the start.
- **Can be wrong:** the egg of black hair's pin leads back to its plates for as long as the egg is in the tree, hatching.
- **Can be wrong:** the pins of the last two steps stand in the middle of the top of their rooms, not at a thing in them.
- **Can be wrong:** a New Game Plus starts on The Holy Line, but Main Quests says to leave the Brotherhood until you have
  met the witness there.
- **Can be wrong:** in the main menu, or while the save can't be read, Main Quests says "Every step the game tracks is
  done." It is the app's line for no next step; nothing is lost, and it goes once you are in your save.
- **Can be wrong:** for a moment, the place of Wax Baroness and Forsaken Words, which melt away and come up elsewhere: the mark
  waits where one vanished, and moves as it comes up.
- **Can be wrong:** the heads a Headless Chamberlain throws swing up to two tiles round their mark.
- **Can be wrong:** Sierpes is marked where its body hangs, not at the head that is out.
- **Can be wrong:** an enemy off the screen stands where it last was: the game stops it there.
- **Can be wrong:** somebody who comes or goes while you are in their room: the pin follows the save at
  once, the room only when it next loads.
- **Can be wrong:** a gate, ladder or lever with no flag of its own reads as not opened until you leave its
  room or save.
- **Can be wrong:** a room that changes as the story goes on is drawn as it is when it first loads, and
  one that the game's later chapters add to is drawn with them.
- **Can be wrong:** in the longest regions (Mourning and Havoc most of all) the picture is blurred up close:
  every map shares one square, and theirs is mostly empty.
- **Can be wrong:** in a list, "Show on map" for a thing in a hidden place, once you've revealed its "?",
  leads to that place though you haven't found it.
- **Can be wrong:** the manual says "you" did it by what the save has: in a second pilgrimage the story closes and
  opens again as you go.
- **Can be wrong:** Esdras and Crisanta in the chapel under the Brotherhood: the game keeps no mark of talking to them,
  so if you had been in that room before they came, their pin has the name from the moment they do.
- **Can be wrong:** a hidden region's name is in the list of regions, as every region's is.
- **Can be wrong:** a quest item given away counts as not found again (its pin, its picture and its
  row): the game keeps no mark of having found it. So do the few beads the game leaves out of its
  completion. In a hidden place such an item's pin goes again once the item is given away.
- **Can be wrong:** the headings over the Rosary Beads and Quest Items grids count out of all there are,
  though some are given up for others and all are never held at once.
- **Can be wrong:** a platform that moves, comes and goes, or needs a relic to stand on is drawn
  where it is when the room loads.
- **Can be wrong:** a way that is closed until you open it is drawn as the room is before you have
  been there.
- **Can be wrong:** the app takes the game as being played from its title screen on: the map shows
  there too, and starting the game counts as playing it.
- **Can be wrong:** an enemy killed in a version of the game from before these counts stays unnamed until
  the next kill of any that is counted, when the game brings the old save up to date.
- **Not supported:** another version of the game than the two listed: Mabel reads only the game
  code this was checked on, and says so when it finds another. When Mabel can't read the running game's Mono, the map still opens
  with no arrow, and only the plugin's log says why.
- **Not supported:** the game on Windows itself (its Windows version is read through Proton on Linux only), and
  Blasphemous 2. Names are in
  English only.

## Verification

- Unit tests on made-up Unity files (`plugin/unity/`, `plugin/blasphemous/*.test.ts`), and the whole
  build in the core's asset sandbox (`plugin/assets.sandbox.test.ts`).
- `files.test.ts` against the player's own file (2026-12-23): every room of the game's map is drawn
  with something solid in it, and every Prie Dieu the game's map marks stands inside the very cell it
  marks. Those come from two different parts of the file.
- The same test holds that the catalogue has just the items the game has, and that each boss's flag is
  the one set in the room that boss is fought in (2026-12-24). One flag is matched by its name only:
  the game spells the third Amanecida's weapon `FACCATA` in the flag and `FALCATA` in the fight.
- The same test holds that Reference lists just the enemies the game counts, by the game's own words, and
  that each is pictured by its own sprites (2026-12-24); two, whose files hold no sprite until they move,
  were looked up by hand.
- Every region's picture was built from the player's own file, with something drawn in every cell
  (`files.test.ts`), and looked at beside the outline (2026-12-24). None has been compared with the
  game's own screen side by side.
- The same test holds that each mark of the story is in the scene of a room it is told in, that everybody's
  picture is found, and that each boss is said to be in the region they are pinned in (2026-12-24). The pictures
  were looked at beside the names. Which tomb is whose was read in the tombs' own scripts. The pad's
  buttons were read from the settings the game ships with.
- The same test holds that each gate's flag is in the scene of the room it stands in, and each boss's in the
  room they are pinned in (2026-12-24).
- The same test holds that each gate, ladder and lever with no flag has the id it is looked up by, alone in its
  room, and that each gate and ladder starts shut and is one the game saves (2026-12-24). That none of the levers
  can be switched back was looked up by hand. The game's own Mono, run by a test program with no game, was given
  a save's memory made of the game's own classes, its rooms keyed by the game's own function: all 42 read
  back right, opened, not opened or not said (2026-12-24). No real save has been read yet.
- The built maps were looked at in the app's own rendering, at phone and tablet size (2026-12-23).
- Five minutes of the maintainer's own play, recorded as the app was sent it (2026-12-24): the arrow
  through two regions, cells of the map coming in as they were walked into, health falling and a flask
  bringing it back, Tears and fervour, and a Child of Moonlight ticking itself when it was freed. The
  recording also showed a newly made player's numbers for a moment as a room loaded; they now stay as
  they were until the game has given the player back what they had (not played since).
- The maintainer tested it on the gaming PC (2026-12-25): the maps look good, and there are pictures in Inventory
  and Reference. Nothing was said of the live enemies, the bosses' bar or what ticks itself.
- That hidden places stay hidden hasn't been played either. The rule was held
  against the game's file: the way under The Holy Line has no pin on either side (`files.test.ts`).
- `files.test.ts` holds that, of all that lives in the game, only enemies have an id, and that each boss has the
  id the pack knows them by (2026-12-25). It holds too that every
  enemy that no controller walks has been decided on: which show, and what says they are in sight.
  200 living things, 40 of them enemies, took at most 22 ms a poll in the core's sandbox, and 200 enemies 79 ms, of the
  250 ms it allows (made-up game, 2026-12-25).
- Where the engine has an enemy was compared once with the running game (2026-12-25): the flying thing that carries
  the first room's Child of Moonlight circled close round the point the game's files make it at. No walking
  enemy has been compared yet.
- **The Windows version through Proton** (2026-12-29), a copy with no Steam and no network, in a new game played by
  recipe on the gaming PC and held against its own screen: the arrow, its facing and its height through the first four rooms,
  health, fervour and flasks as they rose and fell, a rest at a Prie Dieu, a save loaded again, cells of the map
  coming in room by room, and the first boss: the mark moving with each jump, its name and its bar down to a tenth, and that the
  fight had begun. **Not seen there:** an item picked up, Tears, a boss beaten, an ordinary enemy, or anything past the first boss.
- All 384 maps, pictures, lists and notes built from the Windows version's file are the same as from the Linux one's,
  `files.test.ts` passes on both, and the two versions' game code differs in one line of text (2026-12-29).
- **To check the enemies in play** (five minutes): walk into a room with a Flagellant or another that walks on the
  ground. A mark stands where it does and moves with it, named "Enemy" unless you've killed one. Hit it once without
  killing it: a bar under the mark drops. Kill it: the mark goes, and the next of its kind has its name. Then one that
  floats or is fixed to a wall: its mark stands where you see it. A ghost, or one that crawls out of the ground, has a mark
  while you can see it and none while you can't. Then a boss
  from the list above: its name and bar come as the game's own do, drop with them, and go when it dies.
- **Unproved in play:** the live enemies but for the first boss, whether one is marked just while it can be seen, and the other
  bosses' bars (the first's was seen, above); the pins of items that tick themselves, guilt, what is carried, the bosses' pins and the enemies' names, and the people and the story opening in Reference. They pass on
  a made-up game (`source.test.ts`), and on a test program running the game's own Mono with objects
  of known values (2026-12-23; the arrow, cells and pins only), but nobody has held them against the game's own screen yet. Released all the same: a value that can't be read is
  left out. `docs/probe.md` is a check of the arrow and the cells against the map's own file.
