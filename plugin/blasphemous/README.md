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
    position: false
    heading: false
    roomOrFloor: false
  actors:
    enemies: none
    npcs: none
    rivalsOrPlayers: none
  pins:
    exits: true
    collectiblesOrItems: true
    objectives: false
    pointsOfInterest: true
    autoHideCollected: false
    customNotes: true
    wayfinding: false
panels:
  vitals: []
  inventory:
    items: none
    equipment: false
    counters: false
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

A pin can be marked done by hand. At the spoiler level "What's left, not what it is" items are
named, as in every GameSlate game; "Only what I've found" hides them until they're marked done.

## Vitals, Inventory, Missions & Reference

None yet: they need the running game to be read (see Limitations).

## Limitations

- **Not tracked:** where you are. The map doesn't follow you, and opens on the Whole map. The
  game's state is reached through Mono, which waits for the core's reader (Ryandev/gameslate#297).
- **Not tracked:** what you've found. No pin ticks itself, and the map can't hide what you haven't
  explored yet.
- **Not shown:** things no place could be proved for: the bone "Jaw of Ashgan, the Inquisitor", and
  some Children of Moonlight. Their rooms are off the game's map, with no certain door to them. Nor are the
  Prie Dieus in rooms the game's map leaves out.
- **Not shown:** items people give or sell you, or bosses leave; things that aren't there until
  something else happens in the game; breakable walls, levers, people and enemies.
- **Not shown:** the inventory, prayers, health, quests and the AI's hints. Those tabs are empty.
- **Not shown:** gates, lifts and the walls that cover hidden places; the hidden places themselves are
  drawn as open rooms.
- **Can be wrong:** a platform that moves, comes and goes, or needs a relic to stand on is drawn
  where it is when the room loads.
- **Can be wrong:** a way that is closed until you open it is drawn as the room is before you have
  been there.
- **Can be wrong:** the app takes the game as being played from its title screen on, since it reads
  nothing from it: the map shows there too, and starting the game counts as playing it.
- **Not supported:** the Windows version (also through Proton) and Blasphemous 2. Names are in
  English only.

## Verification

- Unit tests on made-up Unity files (`plugin/unity/`, `plugin/blasphemous/*.test.ts`), and the whole
  build in the core's asset sandbox (`plugin/assets.sandbox.test.ts`).
- `files.test.ts` against the player's own file (2026-12-23): every room of the game's map is drawn
  with something solid in it, and every Prie Dieu the game's map marks stands inside the very cell it
  marks. Those come from two different parts of the file.
- The built maps were looked at in the app's own rendering, at phone and tablet size (2026-12-23).
- Not checked against the game on screen. Whether the player's position and the explored cells can be
  read is what `docs/probe.md` is for.
