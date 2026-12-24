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
- **BLAS-04** The Map opens on the whole world with each region named on it, and offers each region
  on its own, under the name the game shows for it.
- **BLAS-05** A region's map pins its prie-dieus, items, bones, Children of Moonlight and the ways
  to other regions, each where it stands.
- **BLAS-06** Something in a room the game's map leaves out is pinned at the door that leads to it,
  and only when that door is certain. Something with no certain place gets no pin.
- **BLAS-07** What can be found is held back at the spoiler level "Only what I've found", and can be
  marked done by hand.

## Its look

- **BLAS-08** The header shows the title screen's own logo, from the player's files.

## While the game runs

Read from the running game through the core's Mono reader (Ryandev/gameslate#297). Held by tests on a
made-up game and a run on the game's own Mono; **unproved in play** until the probe's five minutes
(`docs/probe.md`), and not released before.

- **BLAS-09** The game running through GameSlate opens its map. While the game can't be read (it is
  still starting, or its Mono is one GameSlate doesn't know) the app claims nothing about where the
  player is or what they have found.
- **BLAS-10** In play, an arrow on the map stands where the player stands, points the way they face,
  and opens their region's map.
- **BLAS-11** No place is shown when there is none to trust: nobody plays, the room isn't on the
  game's map, or the player isn't in the room the game names.
- **BLAS-12** At the spoiler levels that hold back, the map shows a cell once the game's own map
  does. With that unread, it holds nothing back: for the first two seconds or so, while the game's
  thousand cells are read a piece at a time, and always in a game whose map is of an older set of
  chapters (the plugin's log says so).
- **BLAS-13** The pin of an item, a bone or a Child of Moonlight ticks itself once it is found, and
  stays ticked when the item is given away; a quest item's only while it is held, since the game
  keeps no mark of it.
- **BLAS-14** When a part of the game (the player's place, the map, what was found) can't be read,
  the app keeps what it last showed of it for five seconds, then shows nothing of it and the
  plugin's log says why; the other parts go on. Each look
  is short however much the game holds, so the sandbox never switches the plugin off for it.

## How the player is doing

Asked for by the maintainer (2026-12-23): what the player has and how they're doing. Read as the map's
live parts are, and as **unproved in play**.

- **BLAS-15** Inventory opens with health and fervour as bars, against the most the game's own bars
  show, then Tears of Atonement, Bile Flasks (left, and of how many) and guilt, each as the game
  itself counts it. Tears are left out in the boss rush, where the game hides them.
- **BLAS-16** With nobody to play, or when they can't be read, these are left out, never shown as
  nought; the map goes on.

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
  the save records them, under the game's own names. A boss not beaten yet isn't named below the
  spoiler level that shows everything.
- **BLAS-20** In the main menu, or when the save can't be read, none of this is said to be missing:
  it is not known.
