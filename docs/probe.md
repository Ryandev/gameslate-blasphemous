# The probe: can the running game be read?

A small program that starts Blasphemous and, while you play, writes down four things the game
itself keeps: where the player is, which room they are in, which cell of the map, and which cells
are revealed. It answers one question, before anything is built on it: do those read correctly in
a real playthrough?

- It only reads. The game's memory is opened for reading, and no file of the game or its saves is
  touched.
- The log holds those four things, a time in seconds since the start, and why a read failed if one
  did. No path, name or account, and nothing from memory that isn't shaped like one of the four.
- The game comes first: if the probe fails, the game still runs.
- It has to be in the game's launch options, since Linux lets a program read the memory of a game
  only if it started that game. GameSlate itself isn't needed for this.

## Put it on the PC

```bash
yarn probe:build
ssh <pc> mkdir -p .local/share/gameslate-dev/blasphemous-probe
scp dist/probe/blasphemous-probe.mjs <pc>:.local/share/gameslate-dev/blasphemous-probe/
```

## Play

1. In Steam: Blasphemous → Properties → General → Launch Options. Note what's there now, then put
   this, on one line:

   ```
   ~/.local/share/gameslate/node/bin/node ~/.local/share/gameslate-dev/blasphemous-probe/blasphemous-probe.mjs %command%
   ```

2. Start the game from Steam and load a save.
3. Play for about five minutes: walk through at least four or five rooms, and go somewhere the map
   doesn't show yet if you can. Open the game's map once near the end.
4. Quit the game from its own menu.
5. Put the launch options back as they were.

## Read the result

The log is the newest `run-<time>.jsonl` in the probe's folder on the PC. Copy it into
`private/` here (git-ignored: a log is traced from the game, and is never committed), then:

```bash
BLASPHEMOUS_DATA=<data.unity3d> yarn probe:compare private/<run>.jsonl
```

It holds the log against the player's own map file, which the running game's memory knows nothing
of. Each line should pass nearly all it was asked; a few misses while a room loads are expected.

| Log | Meaning |
|---|---|
| `names-found`, and samples | the reading works; the comparison says how well |
| `names-not-found` | the game never used the classes named in `why` |
| `unknown-mono` | another build of the game: nothing was read, the reader has to be checked on it first |
| `reads-refused` | the system didn't allow it: were the launch options as above? |
| `no-game-found` | the game ended early, or runs under another name |

## Checked so far (2026-12-23)

- Against a test program running the game's own Mono with objects of known values: all four read
  back right.
- On the gaming PC, against a copy of the game with no Steam, network or saves: it found the game,
  opened its memory and found every class by name. That copy quits by itself before its menu, so no
  position or cell was read there.
