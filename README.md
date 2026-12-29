# gameslate-blasphemous

[![CI](https://github.com/Ryandev/gameslate-blasphemous/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Ryandev/gameslate-blasphemous/actions/workflows/ci.yml?query=branch%3Amain) [![Release](https://github.com/Ryandev/gameslate-blasphemous/actions/workflows/release.yml/badge.svg)](https://github.com/Ryandev/gameslate-blasphemous/actions/workflows/release.yml)

A [GameSlate](https://www.npmjs.com/package/@gameslate/sdk) plugin for Blasphemous (Steam, on Linux: the
native version, or the Windows one through Proton): the whole map of Cvstodia, drawn on your PC from your own game files, with the people, the items,
the gates and the bosses pinned. As you play, an arrow follows you, your health and what you carry are
kept up, and a manual fills in as you go. What it does and what it can't: the game's
[README](plugin/blasphemous/README.md).

```bash
yarn install     # `init` made this a git repository with its files staged and the hook on;
                 # in a fresh clone, install points git at .githooks: a commit runs the check
yarn run check   # typecheck, lint caps, tests (in the core's own sandbox), build, validate, support,
                 # once the machine is quiet: no other GameSlate check running, load below 16
yarn check-and-commit -m "feat(game): what changed" <path>...   # the check, then a commit of only those paths
yarn audit:deps  # known advisories and licences of every locked package (needs the network; CI runs it)
```

`plugin/blasphemous/` is the game: its map, pins and look. `plugin/unity/` reads Unity's archives,
scenes, textures and text tables, and knows nothing of any game. `docs/probe.md` is a developer's
tool that checks what can be read from the running game. Agents start at `AGENTS.md`: the skills in
`.claude/skills/` are the how-to, `.claude/rules/` the rules they cite, and `.claude/commands/review.md`
the review every release gets.

## Support matrix

What each game gets, from its `plugin/<game>/README.md` (or `plugin/README.md` in a plugin of one
game). `yarn support` checks every one against the built code and fails when this table is out of
date; `yarn gameslate-plugin support plugin --built dist/blasphemous --write` rewrites it.

<!-- gameslate:support-table:start -->

| Game | Builds | Map & Layers | Camera | Live on Map | Pins & Wayfind | Inventory & Missions | Ref & AI |
|---|---|---|---|---|---|---|---|
| [Blasphemous](plugin/blasphemous/README.md) | `c25a070b…` (unit), `8ef8e2a9…` (unit) | 2D surfaces · single | pan/zoom, 2D rotate | player (heading+room), enemies (dots), NPCs (dots) | exits, items, objectives, POIs, auto-hide, wayfind, notes | items (partial)+game icons; missions (main+side+collectibles) | ref (10), chips |

<!-- gameslate:support-table:end -->

## Themes

Each game's look comes from four seed colours sampled from its own screens (`themeFromSeeds` in
`@gameslate/sdk`). `plugin/theme.test.ts` holds every game's text to 4.5:1, its base dark, its
accent out of the done green, and every two games apart.

## Maps and assets from the player's files

Nothing derived from a game is committed: maps, icons and text are built on the player's PC by
`plugin/assets.ts`, from their own files, when they press Build in GameSlate's settings (the cog).
What may be committed is in `.claude/rules/data-licensing.md`. Code ported from another project
is named in `THIRD_PARTY_NOTICES.md`.

## Tests against your own files

Tests that need a game's files (a ROM, an executable, snapshots) run only when their variable is
set, and the normal check skips them. `.env.local.example` lists every variable the repo reads:
copy it to `.env.local` (git-ignored) and fill in your paths.

## Verify routes

`verify/` holds routes that run the game to a known moment and check what GameSlate reports
(`gameslate-plugin verify verify/<route>.json`); `verify/README.md` describes the files.

## Release

Bump the version in `package.json` and `plugin/manifest.json`, then push a `vX.Y.Z` tag. The release
workflow runs the whole check, then uploads `blasphemous-X.Y.Z.zip`, its `.sha256` and `manifest.json`.
Players add the plugin in GameSlate's settings (the cog, "Add plugin") with
`https://github.com/Ryandev/gameslate-blasphemous/releases/latest/download/manifest.json`, and GameSlate
checks that URL for updates.

## Licence

This plugin is free software under the GNU General Public License, version 3 or later (`LICENSE`).
Releases up to 0.3.0 stay under the MIT licence they came with. GameSlate itself is under the same
licence, with an added permission that lets a plugin carry any licence
([PLUGIN-EXCEPTION.md](https://github.com/Ryandev/gameslate/blob/main/PLUGIN-EXCEPTION.md)).

## Disclaimer

GameSlate is an unofficial, free, open source project. It is not made, endorsed or sponsored by, or
affiliated with, any game's publisher or developer, or any console maker. Game and console names
are trademarks of their owners and are used only to say what GameSlate works with. This repository
contains no games, ROMs, or artwork or audio copied from them: maps and pictures are built on your
own PC from your own copy of the game.

If you hold rights in something you think this repository contains, please
[open an issue](https://github.com/Ryandev/gameslate-blasphemous/issues/new) saying what and where, and
it will be looked at promptly.
