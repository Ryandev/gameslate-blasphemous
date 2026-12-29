# Blasphemous

Asked by the maintainer through the first Unity spike (2026-12-23, Ryandev/gameslate#297): the map
first, built from the player's own files, before anything is read from the running game.

## The map

- **BLAS-01** Every file the map needs is read from the player's own `data.unity3d`, whatever its
  size: what stands past 2 GB is read as well as what stands before it.
- **BLAS-02** A room is drawn from the solid shapes the game itself collides with (floors, walls,
  one-way platforms, ladders), where they stand when the room loads.
- **BLAS-03** Every room stands where the game's own map puts it, also one whose world overlaps
  another room's or is bigger than its place on that map.
- **BLAS-04** The Map opens on the whole world with each region the player has been to named on it, and offers each region
  on its own, under the name the game shows for it.
- **BLAS-05** A region's map pins its prie-dieus, items, bones, Children of Moonlight and the ways
  to other regions, each where it stands.
- **BLAS-06** Something in a room the game's map leaves out is pinned at the door that leads to it,
  and only when that door is certain. Something with no certain place gets no pin.
- **BLAS-07** What can be found is held back at the spoiler level "Only what I've found", and can be
  marked done by hand.

## The rooms as the game draws them

Asked for by the maintainer (2026-12-24), after first playing with the outline: "its drawn like an old
atari game, flat,pixely, colour pallette of 2".

- **BLAS-24** Every map, the whole world's too, has a picture of its rooms as the game draws them,
  each where the outline has it: the game's own art, layer by layer, without its light, fog, people,
  enemies or things to pick up. The app shows it first, with the outline a tap away. A background that
  moves with the game's camera is where the camera of that screen would have it, or where it stands
  when it runs the length of the room.
- **BLAS-25** The picture gives nothing away that BLAS-21 holds back: a hidden place shows once the game
  says it was found, then without what covered it. A corner hidden inside a room stays under its cover.
- **BLAS-26** A region the game paints too dark to read on a phone is lifted, by one rule worked out from
  its own rooms and the same all over it: what is bright, and a region that reads as painted, stays as
  painted.
- **BLAS-27** The outline doesn't wait for the pictures: each is a part of its own that comes in as it is
  built.

## Its look

- **BLAS-08** The header shows the title screen's own logo, from the player's files.

## While the game runs

Read from the running game through the core's Mono reader (Ryandev/gameslate#297). Held by tests on a
made-up game, a run on the game's own Mono, and five minutes of the maintainer's play (2026-12-24),
which showed the arrow, the explored cells and a Child of Moonlight; the rest of what is found is
**unproved in play** (`docs/probe.md`).

- **BLAS-09** The game running through GameSlate opens its map. While the game can't be read (it is
  still starting, or its Mono is one GameSlate doesn't know) the app claims nothing about where the
  player is or what they have found.
- **BLAS-60** Steam's Linux version and its Windows one, run through Proton on Linux, are both read, each known by its
  program and its own game code. Everything built from the player's files is the same for both (the maintainer, 2026-12-29).
- **BLAS-61** Another version of either is named to the player as one that isn't supported, never left unsaid
  (the maintainer, 2026-12-29).
- **BLAS-10** In play, an arrow on the map stands where the player stands, points the way they face,
  and opens their region's map.
- **BLAS-11** No place is shown when there is none to trust: nobody plays, the room isn't on the
  game's map, or the player isn't in the room the game names.
- **BLAS-12** At the spoiler levels that hold back, the map shows a cell once the game's own map
  does. With that unread, it holds nothing back: for the first two seconds or so, while the game's
  thousand cells are read a piece at a time, and always in a game whose map is of an older set of
  chapters (the plugin's log says so). Hidden places (BLAS-21) are the exception.
- **BLAS-13** The pin of an item, a bone or a Child of Moonlight ticks itself once it is found, and
  stays ticked when the item is given away; a quest item's only while it is held, since the game
  keeps no mark of it.
- **BLAS-14** When a part of the game (the player's place, the map, what was found) can't be read,
  the app keeps what it last showed of it for five seconds, then shows nothing of it and the
  plugin's log says why; the other parts go on. Each look
  is short however much the game holds, so the sandbox never switches the plugin off for it.

## The people, and the places that help

Asked for by the lead (2026-12-24): "Pin the characters who stay in a room", and one who comes and goes
only where a flag proves it.

- **BLAS-29** The Map pins the people who stand in a room, each where the room's own scene has them, or
  at the door to a room the game's map leaves out. One is named only once the player has talked to them,
  or, where the game keeps no mark of that, has been to where they stand.
- **BLAS-30** Somebody who comes and goes with the story is pinned only while the save says they are
  there, by the very flags their room's scene asks for. While the save can't be read, and in the main
  menu, they aren't on the map. Somebody whose coming and going no flag proves has no pin.
- **BLAS-31** The Map pins the shrines: what gives more health or fervour, strengthens the sword, adds
  flasks, takes away guilt or carries the player across the land. Those the save marks as used tick
  themselves.

Asked for by the lead (2026-12-24): "gates, lifts and levers that open a way, and boss arenas, where a
room's scene and the save's flags settle them: a gate reads open once opened."

- **BLAS-32** The Map pins the gates, the sealed door and the lever whose opening the save records, and the lifts between
  floors. Each says how it opens, and reads as opened once the save says so, never before; in the main
  menu neither is said. A gate whose opening can't be read has no pin.
- **BLAS-37** The gates, ladders and levers with no flag of their own are pinned too, each by what the save
  remembers of its room (`SnapShot`, looked up by the room, then by the thing's own id: one id is used in
  several rooms). One reads as opened once the save says so. The save hears of it when the player leaves the
  room or rests at a Prie Dieu, not at the moment, so until then it reads as not opened yet. In a room the
  save remembers without it, neither is said, nor of any before the game has first written such a thing down. One that can be switched back, or that opens and shuts for a
  fight, has no pin; where one lever opens two, one is pinned.
- **BLAS-33** The Map pins the places where bosses are fought, each as "Boss". Until a boss's fight has begun
  their pin doesn't name them; then its card does, and it ticks itself. The five whom Jibrael's horn wakes have no pin until
  the save says that one's place has opened. A fight no place can be proved for has none.

## Hidden places

Reported by the maintainer (2026-12-24): The Holy Line's map drew the ground under it, and pinned the
way from there to another region, before they had found it. A hidden place is ground no open way leads
to: cells of the game's own map cut off from the rest of it, or a part of a room behind a wall or
floor to break, or one that fades away.

- **BLAS-21** A hidden place is not drawn, nor hinted at, before the game says it was found: not
  its ground, its ledges and ladders, what covers it, nor fog where it would be. One inside a room is
  drawn as the rock round it. While the game can't be read, a hidden place stays hidden.
- **BLAS-22** Nothing names a hidden place before then: things in it have no pin, a way that is
  closed until the player opens it has none on either side, and a region that is all hidden has no
  name on the whole map. A thing in a hidden place inside a room is pinned once it is found.

## The enemies

Asked for by the maintainer (2026-12-24), who had played it: "no enemies" on the Map. Read from the
game's own list of what is alive.

- **BLAS-38** The Map shows the enemies alive in the player's room, each where it stands, facing its way,
  with the health it has left out of its full health. 50 of the 51 kinds the game counts are; the
  last, and any not in sight (BLAS-44), are left out. So a list of none doesn't say that the room is safe.
  People, shots and a boss's loose parts aren't enemies.
- **BLAS-39** An enemy in a part of the room the game's map doesn't show yet is held back, as that ground
  is, until it is within one screen of the player. One the game hides is left out: a kind that lies out of
  sight until the player is on it, and one waiting in a hidden corner until it is hurt.
- **BLAS-40** An enemy is named as Reference names it, once the save says one of its kind was killed;
  until then, and when the game doesn't count its kind, it is "Enemy".
- **BLAS-41** A boss is marked as one, and named, only while the game draws its own bar for it, which has
  the name over it, or, since the bar's going can't be read, until it or the player dies. Before that it
  is an enemy like any other; dead, it is none. A fight has one boss: whom the
  game's bar is for.
- **BLAS-42** When any of this can't be read, or a room is loading, the pack sends no list: neither where they
  were nor a room said to be empty. The rest of the map goes on. A crowded room is read in time.
- **BLAS-43** An enemy stands where the game's engine has it. One a controller walks stands where that has
  it when the engine's can't be read. One with no other place stays where it was for three polls, so that a
  boss's bar doesn't blink; then it is left out, never put at the world's middle. Where the two are more
  than a step apart, the log says so once for each kind: the kind and how far.
- **BLAS-44** An enemy no controller walks is sent only while it is in sight: switched on, and its sprite
  drawn and more than half solid. A kind that hides with its sprite on (a statue, one under the ground, one
  among the pictures) is sent once its own fields say it has woken. While the engine doesn't say, one stays as
  it was for two polls, then goes by its kind's own fields; the crawlers, which have none, are left out. One a
  controller walks is left out only while switched off or not yet started, but for the one that fades under the ground.
  A boss is never hidden so while its bar is up.
- **BLAS-45** A boss no controller walks shows only while its bar is up (BLAS-41): before that nothing says
  whether it is there yet. In its fight it keeps its bar where it leaves the room, drawn at the edge.

## How the player is doing

Asked for by the maintainer (2026-12-23): what the player has and how they're doing. Read as the map's
live parts are, and seen in the same play, but for guilt.

- **BLAS-15** Inventory opens with health and fervour as bars, against the most the game's own bars
  show, then Tears of Atonement, Bile Flasks (left, and of how many) and guilt, each as the game
  itself counts it. Tears are left out in the boss rush, where the game hides them.
- **BLAS-16** With nobody to play, or when they can't be read, these are left out, never shown as
  nought; the map goes on.

- **BLAS-23** While the game loads a room, these stay as they were before it: the game takes the
  player away and makes another, full of health and with nothing gathered, and only then gives them
  back what they had. When a save is loaded, they come once the game says the load is done.

## What the player has, and has done

- **BLAS-17** Inventory shows each relic, rosary bead, prayer, Mea Culpa heart, bone and quest item
  the player holds, and no other, counted by kind. A kind's count is out of all there are only where all
  can be held at once; its grid's heading counts every place in the grid. What isn't found yet is
  held back by the spoiler level; an item given away stays named when the game marks it as found
  (it marks no quest item, nor the few beads it doesn't count to its completion).
- **BLAS-18** Items have the game's own pictures, and lists that name each and say which region it
  is in when the map pins it. Pictures and names are built from the player's own files; none is in
  this repo.
- **BLAS-19** Missions says which bosses are beaten and how many Children of Moonlight are freed, as
  the save records them: those of the main way as steps of it (BLAS-46), the others under the game's own
  names, each with where it is fought. A boss not beaten yet isn't named below the spoiler level that
  shows everything.
- **BLAS-46** Missions says where to go next, from the first room to the end of the game, by the fights and
  scenes the save records. Of trials that can be done in any order (the three Humiliations, then the masks
  of the Mother of Mothers and The Sleeping Canvases) it says the first not done; the Wall of the Holy Prohibitions comes
  after, since a mask in the great lift opens it. A step names the place and what opens the way to it;
  neither it nor anything it opens names who waits there. The end of the game is a "?" until the way to
  it is open. Each step's first sentence says where its way starts. A step says where what it is for lies, where that is
  past the fight (the masks, the Wall's key). Any one mark missing from the save, or either guard got past without a fight, never holds
  Next back once something is done that can only come after.
- **BLAS-47** Every step has a place on the Map: a pin on its region's map, and one on the whole map that is
  there only while the step is Next. At no spoiler level but the one that shows everything does either, or the
  way to it, name a boss not beaten yet, and at the default level neither is a "?". The witness is "somebody"
  until his scene is played, and stands beside himself after. The places of the end are "?" until the last guard is out of the way. A step's pin is there even where no open way leads to it yet, since Missions has said to go.
- **BLAS-48** A step shows what it is about, by the pictures built from the player's files: the Holy Wound or the
  mask to be won, the gift, or the Penitent One. One that is about nobody but who waits there shows its place alone.
- **BLAS-49** The chat has the player in the region they stand in, by the game's name for it, as the Map opens it; where
  the place can't be read it says so and names none.
- **BLAS-50** The chat is told what the save says is behind the player (the story, the people met, the bosses beaten,
  the Humiliations and the fights for a mask) and what Main Quests says is next, with the way to it. It is told of nobody not met
  or not beaten, nothing of the end before it is near, and nothing at all in the main menu. No line of it is one the
  app would drop for naming something unseen.
- **BLAS-51** The chat offers questions by what the save says: the Humiliations while none is done, guilt while there is
  any, the end once the way to it is open. None names what is held back.
- **BLAS-52** Side Quests has a row for each errand whose end the save records: what the person wants, where, what it
  needs and gives, its steps, and "Show on map" to where to go now. A row stays kept back until its person is met, or a part of
  the errand is done; what it says when it opens names nobody still kept back. It ticks by the gift that ends it, which
  the game never takes back, or by the marks the rooms ask for; no step rests on a thing that is given away. The
  Children of Moonlight and the bones have a row each, by their count; the first is done once its last gift is fetched. A row
  already open says it failed when the save's marks say its end can't be had any more, and why. What a row says goes
  once it no longer holds: Gemino's asks for the oil only while he waits for it. An errand the save can't tell the end of has no row, and the section says where those are.
- **BLAS-56** A boss off the main way has a row that says its region, where it is fought, what its fight needs first and
  "Show on map" (a tomb's once it has risen), from when the game's own map shows some of that region. It has no name until the save says the boss is beaten,
  and the build's labels give it none; before the region is reached it stays "?".
- **BLAS-34** Reference is the game's manual, page by page, as the other games' are: Story (the backstory, then the
  story so far), Characters, Controls, How to play, Relics, Enemies, Bosses, What opens the way, How it ends. The backstory,
  the buttons, how to play and what opens the way are there from the start; the endings' page waits until the last guard
  is behind the player.
- **BLAS-53** Controls draws the pad with what each button does, an Xbox pad or a PlayStation one, whichever is picked:
  both have every button, at the same place.
- **BLAS-54** Relics says what each relic does, one only once it is held. What opens the way says what each kind of
  barrier needs, a relic by GameSlate's name for it once it is found and "?" before, and which are open to the player now.
- **BLAS-35** Each part of the story and person opens by the save's own mark of having got there or met
  them, and not before (a boss: BLAS-57); no heading, count or text that is always there names one. An
  ending the save has no mark of is left for the player to reveal. In the main menu none is open.
- **BLAS-57** A boss's page in Reference opens as the game draws the bar of their fight, and says how to win it, but for the
  five sisters. It stays open after a death, until the main menu, and for good once they are beaten. Next's step says the page is there.
- **BLAS-58** The whole map names a region from when the game's own map shows some of it, at every spoiler level but the one
  that shows everything. Missions can still name one to send the player there.
- **BLAS-59** The tomb of Gemino's errand is pinned once its room is on the game's map. Until then "Show on map" leads to the
  wall that breaks on the way to it, never to a spot where the map draws nothing.
- **BLAS-36** People and bosses have their pictures, each a sprite of the game's own, built from the player's
  files, and shown only where the entry itself is.
- **BLAS-28** Reference lists the enemies the game itself counts, each with its picture, built from the
  player's own files. Below the spoiler level that shows everything one is named, and pictured, only
  once the save says the player has killed one of its kind.
- **BLAS-55** Each says which regions it waits in, by the points in the rooms' own scenes that make one, and the
  list can be cut down to one region, of those the game's own map shows some of. One that nothing makes by itself says no region, rather than a guess. A layout the builder
  doesn't know, in which another kind has none, builds no list.
- **BLAS-20** In the main menu, or when the save can't be read, none of this is said to be missing:
  it is not known.
