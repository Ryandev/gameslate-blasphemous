import fs from 'node:fs';
import path from 'node:path';
import { guard, isValidAssetOutput, type AssetOutput, type InputFile } from '@gameslate/sdk';
import { beforeAll, describe, expect, it } from 'vitest';
import { UnityGame } from '../unity/game-files.js';
import { readCellMap, zoneOf } from './cell-map.js';
import { blasphemousExtractor } from './extractor.js';
import { BOSSES } from './bosses.js';
import { CHERUBS } from './cherubs.js';
import { CARRIED, itemIds } from './items.js';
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

    it('hold just the items the catalogue has', () => {
        for (const kind of CARRIED) {
            const folder = `inventory/${kind.kind.toLowerCase()}/`;
            const held = game.resourceNames(folder).map(n => n.slice(folder.length).toUpperCase());
            expect(held.filter(n => n.startsWith(kind.prefix)).sort()).toEqual(
                itemIds(kind).sort(),
            );
        }
    });

    it('free just the Children of Moonlight that are counted', () => {
        const flags = [...roomScenes(game)]
            .filter(([scene]) => scene.endsWith('_LOGIC'))
            .flatMap(([scene, level]) => readContents(game, level, scene).things)
            .filter(thing => thing.kind === 'cherub');
        expect([...new Set(flags.map(c => c.id))].sort()).toEqual([...CHERUBS]);
    }, FILES_TIMEOUT_MS);

    it('set each boss’s flag where that boss is fought', () => {
        /* the scripts of a scene that hold a text, as raw text: a fight's own logic is in
         * PlayMaker's format, which nothing here reads */
        const texts = (level: number) => {
            const file = game.scene(level);
            return [...file.idsOf(114)].map(id => Buffer.from(file.data(id)).toString('latin1'));
        };
        const scenes = [...roomScenes(game)].filter(([s]) => s.endsWith('_LOGIC'));
        const flagsOf = new Map<string, Set<string>>();
        let fights = '';
        for (const [scene, level] of scenes) {
            /* the boss rush has rooms of its own */
            if (scene.startsWith('D22')) continue;
            const all = texts(level);
            const spawner = all.find(t => t.includes('Bosses/AMANECIDA1_NAME'));
            if (spawner !== undefined) {
                fights = spawner;
                continue;
            }
            const term = /Bosses\/(\w+)_NAME/.exec(all.join('\n'))?.[1];
            if (term === undefined) continue;
            const ends = all.filter(t => t.includes('BossFightManager'));
            for (const [flag] of ends.join('\n').matchAll(/D\w+_BOSSDEAD/g))
                flagsOf.set(term, (flagsOf.get(term) ?? new Set()).add(flag));
        }
        for (const { term, flag } of BOSSES.filter(b => b.flag.endsWith('_BOSSDEAD')))
            expect([term, ...(flagsOf.get(term) ?? [])]).toEqual([term, flag]);
        /* the Amanecidas share a room: its list of fights is in the order of the game's
         * AMANECIDAS_FIGHTS (LANCE, AXE, FALCATA, BOW, LAUDES) */
        const order = [...fights.matchAll(/Bosses\/(\w+)_NAME/g)].map(([, term]) => term);
        const flagNamed = (word: string) => BOSSES.find(b => b.flag.includes(`_${word}_`))?.term;
        expect(order).toEqual(['LANCE', 'AXE', 'FACCATA', 'BOW', 'LAUDES'].map(flagNamed));
    }, FILES_TIMEOUT_MS);
});
