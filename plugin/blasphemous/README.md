---
gameId: blasphemous
title: Blasphemous
builds:
  - id: 'c25a070b81b5c2cfe297457cf768cd9f8ee1862e'
    label: Steam, native Linux
    verification: unit_only
map:
  status: partial
  assetSource: local_files
  geometry: vector_surfaces
  layers: single
  controls:
    panZoom: true
    rotate2d: true
    tilt3d: false
  player:
    position: true
    heading: true
    roomOrFloor: true
  actors:
    enemies: none
    npcs: none
    rivalsOrPlayers: none
  pins:
    exits: true
    collectiblesOrItems: true
    objectives: false
    pointsOfInterest: true
    autoHideCollected: true
    customNotes: true
    wayfinding: true
panels:
  vitals: [health, fervour, flasks, tears, guilt]
  inventory:
    items: none
    equipment: false
    counters: true
    icons: rom
  missions:
    main: false
    side: false
    collectibles: false
  reference: []
  timelines: false
  ai:
    stateFacts: false
    chips: false
    curatedHints: false
    wayfindNudges: false
---

# Blasphemous

## Builds & Asset Extraction

The Steam version for Linux (build `c25a070b…`, Unity 2017.4.40f1). Everything drawn is built on the
player's PC from their own `Blasphemous_Data/data.unity3d`, with the cog's build button:

- **The map**, from the game's own cell map (`new maps/cvstodiadlc3`, the one the game loads) and
  each room's `_LAYOUT` and `_LOGIC` scenes.
- **The logo** in the header, from the title screen.
- **The names** of regions and items, from the game's English text tables.

Nothing of the game's is in this repo. `plugin/unity/` reads Unity's formats and knows nothing of
this game; `plugin/blasphemous/` knows the game.

Decomp search (2026-12-23): no decomp of the game on GitHub, only mods and a modding API. Nothing
was taken from them, and no reader of Unity's or Odin's formats was ported: `plugin/unity/` was
written for this plugin. Class and field names come from the game's own assemblies.

## Map

- **Whole map** shows all of Cvstodia with each region's name, and no pins.
- **Each region** is a map of its own: floors and walls, one-way platforms and ladders, from the
  shapes the game collides with. Walls and floors are pale stone, platforms you can jump up through
  orange, ladders light blue.
- Every room stands where the game's own map screen puts it. The game keeps rooms as separate
  scenes that overlap in its world, so there is no other arrangement in which they all fit; a room
  bigger than its cell on that screen is squeezed into it.
- **Pins**: Prie Dieus (those the game's map marks), items (chests say so), the Ossuary's bones,
  Children of Moonlight, and the ways to other regions. A room the game's map leaves out has its
  things pinned at the door that leads to it.

- **You**: an arrow follows you, points the way you face and opens your region's map (**unproved in
  play**, see Verification).
- **What you haven't explored** is held back until the game's own map shows it, unless spoilers are
  set to show everything (**unproved in play**).

A pin ticks itself when you find the thing (**unproved in play**), or can be marked done by hand. At
the spoiler level "What's left, not what it is" items are named, as in every GameSlate game; "Only
what I've found" hides them until they're marked done.

## Vitals, Inventory, Missions & Reference

- **Health and fervour** are bars, against the most the game's own bars show. **Tears of Atonement**,
  **Bile Flasks** (left, and of how many) and **guilt** are counted under them (**unproved in play**).

No Missions or Reference yet.

## Limitations

- **Not tracked:** where you are in a room the game's own map leaves out. The arrow goes until you
  are back on the map.
- **Not tracked:** where you are, and what you've explored, when the game runs the map of an older set
  of chapters: this map is of the last one. The plugin's log says so.
- **Not shown:** things no place could be proved for: the bone "Jaw of Ashgan, the Inquisitor", and
  some Children of Moonlight. Their rooms are off the game's map, with no certain door to them. Nor are the
  Prie Dieus in rooms the game's map leaves out.
- **Not shown:** items people give or sell you, or bosses leave; things that aren't there until
  something else happens in the game; breakable walls, levers, people and enemies.
- **Not shown:** what the player carries, quests and the AI's hints.
- **Not shown:** gates, lifts and the walls that cover hidden places; the hidden places themselves are
  drawn as open rooms.
- **Can be wrong:** a quest item's pin unticks when you give the item away: the game keeps no mark of
  having found it.
- **Can be wrong:** a platform that moves, comes and goes, or needs a relic to stand on is drawn
  where it is when the room loads.
- **Can be wrong:** a way that is closed until you open it is drawn as the room is before you have
  been there.
- **Can be wrong:** the app takes the game as being played from its title screen on: the map shows
  there too, and starting the game counts as playing it.
- **Not supported:** another version of the game than the one listed: GameSlate reads only the game
  code this was checked on. When GameSlate can't read the running game's Mono, the map still opens
  with no arrow, and only the plugin's log says why.
- **Not supported:** the Windows version (also through Proton) and Blasphemous 2. Names are in
  English only.

## Verification

- Unit tests on made-up Unity files (`plugin/unity/`, `plugin/blasphemous/*.test.ts`), and the whole
  build in the core's asset sandbox (`plugin/assets.sandbox.test.ts`).
- `files.test.ts` against the player's own file (2026-12-23): every room of the game's map is drawn
  with something solid in it, and every Prie Dieu the game's map marks stands inside the very cell it
  marks. Those come from two different parts of the file.
- The built maps were looked at in the app's own rendering, at phone and tablet size (2026-12-23).
- **Unproved in play:** the arrow, the explored cells, the pins that tick themselves and the vitals. They pass on
  a made-up game (`source.test.ts`), and on a test program running the game's own Mono with objects
  of known values (2026-12-23), but nobody has played with them. `docs/probe.md` is that check.
  Until it passes, no version with them is released.
