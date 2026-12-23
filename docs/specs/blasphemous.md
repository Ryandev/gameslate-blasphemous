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

- **BLAS-09** The game running through GameSlate opens its map, and the app claims nothing about
  where the player is or what they have found.
