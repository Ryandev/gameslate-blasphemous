import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkCatalogue, progressCountProblems, spoilerProblems } from '@mabelguide/sdk';
import { buildPlugin } from '@mabelguide/sdk/build';
import { inspectPlugin, loadQuickJs, readPluginManifest } from '@mabelguide/sdk/host';
import type { GameMemory } from '@mabelguide/sdk/plugin';
import { expect, it } from 'vitest';
import { COVERED_SET, coveredSet } from './blasphemous/covered.js';
import { FakeGame } from './blasphemous/running.fixtures.js';

/*
 * Building the bundle and loading it in QuickJS took 4.1-4.4 s for mabelguide-n64 at a load average
 * of 30-50, and ran past vitest's 5 s default twice at about 27 (2026-12-06): this test gets room
 * for its own work, not a raised global default.
 */
const BUILD_AND_SANDBOX_TIMEOUT_MS = 30_000;
/*
 * A clock that never moves: this test isn't about the sandbox's time budgets, and on the real
 * clock a first poll slow on a loaded machine was cut off as over its 250 ms budget (2026-12-18).
 * The core holds each budget with its own test. Your guest here must end by itself.
 */
const stillClock = (): number => 0;

/* the plugin as the core runs it: built, checked and loaded in the core's own sandbox */
async function inSandbox() {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'blasphemous-'));
    await buildPlugin({ srcDir: path.resolve(__dirname), outDir: out, testedWith: ['test'] });
    const read = readPluginManifest(out);
    if ('problem' in read) throw new Error(read.problem);
    const plugin = inspectPlugin(await loadQuickJs(), out, read.manifest, {
        coreVersion: 'test',
        log: () => {},
        now: stillClock,
    });
    if (typeof plugin === 'string') throw new Error(plugin);
    return plugin;
}

it(
    'opens the map in the sandbox, and claims no place or finds while the game can’t be read (BLAS-09)',
    async () => {
        const plugin = await inSandbox();
        const touched: string[] = [];
        const memory: GameMemory = {
            buildId: 'c25a070b81b5c2cfe297457cf768cd9f8ee1862e',
            commandLine: [],
            moduleBase: 0n,
            read: () => {
                touched.push('read');
                return null;
            },
            isValidRange: () => true,
            resolveSymbol: () => {
                touched.push('resolveSymbol');
                return null;
            },
            refreshMappings: () => {},
            mono: { find: () => ({ kind: 'waiting', for: ['the game to start'] }) },
        };
        const state = plugin.live.sources[0]?.createSession(memory)?.poll();
        /* the whole of it: a flag, an item or a place in here would be a claim nothing read */
        expect(state).toEqual({
            phase: 'in_stage',
            provenance: { source: 'ram', asOf: expect.any(Number) },
            locationId: 'cvstodia',
            position: null,
            objectives: {},
            flags: {},
            /* what is hidden stays so */
            flagSets: { [COVERED_SET]: coveredSet([], []) },
        });
        /* nothing is found yet, so there is nowhere it could look */
        expect(touched).toEqual([]);
        /* the pack contract: every condition, slot and counter names something the catalogue has */
        for (const pack of plugin.live.packs) expect(checkCatalogue(pack.catalogue)).toEqual([]);
        /* always-drawn text (a chip, a title) names nothing the pack gates with revealWhen: the
         * core's spoiler level would hold the gated thing back and the text would give it away */
        for (const pack of plugin.live.packs) expect(spoilerProblems(pack.catalogue)).toEqual([]);
        /* design rule 12: a count toward a whole opens the checklist of what's left */
        for (const pack of plugin.live.packs)
            expect(progressCountProblems(pack.catalogue)).toEqual([]);
    },
    BUILD_AND_SANDBOX_TIMEOUT_MS,
);

it(
    'follows a running game through the sandbox (BLAS-10, BLAS-13, BLAS-15)',
    async () => {
        const plugin = await inSandbox();
        const game = new FakeGame();
        const room = 'D31Z01S01';
        const world = { x: 0, y: 0, w: 20, h: 11 };
        game.play({
            room,
            at: [10, 5.5],
            cells: [{ column: 5, row: 9, room, hasPrieDieu: false, world, revealed: true }],
            held: ['QI20'],
            flags: { RB101_OWNED: true },
        });
        const session = plugin.live.sources[0]?.createSession(game.memory);
        for (let n = 0; n < 5; n++) session?.poll();
        expect(session?.poll()).toMatchObject({
            position: { x: 110, z: 104.5, headingDeg: 90, roomId: 3101 },
            flags: { found_QI20: true, found_RB101: true },
            counters: { health: 80.5, healthMax: 120, tears: 1234 },
        });
        expect(game.said).toEqual([]);
    },
    BUILD_AND_SANDBOX_TIMEOUT_MS,
);
