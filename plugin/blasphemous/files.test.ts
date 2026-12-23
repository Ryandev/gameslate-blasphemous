import fs from 'node:fs';
import path from 'node:path';
import { guard, isValidAssetOutput, type AssetOutput, type InputFile } from '@gameslate/sdk';
import { beforeAll, describe, expect, it } from 'vitest';
import { UnityGame } from '../unity/game-files.js';
import { readCellMap, zoneOf } from './cell-map.js';
import { blasphemousExtractor } from './extractor.js';
import { regionPins } from './pins.js';
import { readContents, roomScenes } from './rooms.js';
import { readWorld, type World } from './world.js';

/*
 * The player's own files, when BLASPHEMOUS_DATA names their data.unity3d. No count, place or name
 * from the game is written here: what is expected comes from another part of the same files.
 */
const DATA = process.env.BLASPHEMOUS_DATA;
/* a real archive of gigabytes on a loaded machine: room, not a budget */
const FILES_TIMEOUT_MS = 240_000;

function fileOnDisk(file: string): InputFile {
    const fd = fs.openSync(file, 'r');
    return {
        name: 'Blasphemous_Data/data.unity3d',
        size: fs.fstatSync(fd).size,
        read: (offset, length) => {
            const out = new Uint8Array(length);
            const got = fs.readSync(fd, out, 0, length, offset);
            guard(got === length, 'the file ends early');
            return out;
        },
    };
}

describe.runIf(DATA)("the player's files", () => {
    let input: InputFile;
    let game: UnityGame;
    let world: World;
    let outputs: AssetOutput[];

    beforeAll(() => {
        input = fileOnDisk(DATA ?? '');
        game = new UnityGame(input);
        world = readWorld(game);
        const extractor = blasphemousExtractor();
        const { assets } = extractor.listAssets([input], 'folder');
        outputs = assets.flatMap(a => extractor.buildAsset(a.id, [input]));
    }, FILES_TIMEOUT_MS);

    it('build outputs the core takes', () => {
        expect(outputs.filter(o => !isValidAssetOutput(o))).toEqual([]);
        expect(outputs.map(o => o.kind)).toContain('image');
    });

    it('draw every room of the game’s map, each with something solid', () => {
        const cells = readCellMap(game);
        const rooms = world.regions.flatMap(r => r.rooms);
        expect(new Set(rooms.map(r => r.name))).toEqual(new Set(cells.map(c => c.room)));
        expect(new Set(world.regions.map(r => r.zone))).toEqual(
            new Set(cells.map(c => zoneOf(c.room))),
        );
        expect(rooms.filter(r => !r.shapes.some(s => s.kind === 'solid'))).toEqual([]);
    });

    it('put every prie-dieu the game’s map marks inside the very cell it marks', () => {
        const marked = readCellMap(game).filter(c => c.hasPrieDieu);
        const rooms = new Map(world.regions.flatMap(r => r.rooms).map(r => [r.name, r]));
        const strays = marked.filter(({ room, world: w }) => {
            const spots = rooms.get(room)?.contents.things.filter(t => t.kind === 'prieDieu') ?? [];
            return !spots.some(
                ({ at: [x, y] }) => x >= w.x && x <= w.x + w.w && y >= w.y && y <= w.y + w.h,
            );
        });
        expect(marked.length).toBeGreaterThan(0);
        expect(strays).toEqual([]);
    });

    it('never pin two things on one spot', () => {
        for (const region of world.regions) {
            const spots = regionPins(region, world).map(p => p.world.join());
            expect(new Set(spots).size, region.name).toBe(spots.length);
        }
    });

    it('lose no item, bone or cherub: each is pinned, or named in the README as not shown', () => {
        const readme = fs.readFileSync(path.join(__dirname, 'README.md'), 'utf8');
        const unsaid = world.unplaced.filter(id => {
            if (id.startsWith('cherub_')) return !readme.includes('some Children of Moonlight');
            if (id.startsWith('prie_dieu_')) return !readme.includes('Prie Dieus in rooms');
            const kind = id.startsWith('CO') ? 'CollectibleItem' : null;
            return kind === null || !readme.includes(world.itemName(kind, id));
        });
        expect(unsaid).toEqual([]);
        const pins = new Set(world.regions.flatMap(r => regionPins(r, world)).map(p => p.id));
        const everything = [...roomScenes(game)]
            .filter(([scene]) => scene.endsWith('_LOGIC'))
            .flatMap(([scene, level]) => readContents(game, level, scene.slice(0, -6)).things)
            .filter(t => t.kind !== 'prieDieu')
            .map(t => t.id);
        expect(everything.filter(id => !pins.has(id) && !world.unplaced.includes(id))).toEqual([]);
    });

    it('pin every found thing once, or say it has no certain place', () => {
        const pins = world.regions.flatMap(r => regionPins(r, world)).map(p => p.id);
        expect(new Set(pins).size).toBe(pins.length);
        expect(pins.filter(id => world.unplaced.includes(id))).toEqual([]);
    });
});
