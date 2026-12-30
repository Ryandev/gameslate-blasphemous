import { CollectibleEntrySchema, isValidAssetOutput, type CollectibleEntry } from '@mabelguide/sdk';
import { applyMissionLabels } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { UnityGame } from '../unity/game-files.js';
import { need } from '../unity/need.js';
import { CARRIED, itemIcon, itemIds } from './items.js';
import { buildLists } from './lists.js';
import { pack } from './pack.js';
import { readWorld } from './world.js';
import { script } from '../unity/game.fixtures.js';
import { ByteWriter } from '../unity/archive.fixtures.js';
import {
    CELLAR,
    CELLS,
    fakeWorld,
    MILL_EAST,
    PICTURE,
    ROOMS,
    shadeOf,
    WEIR,
} from './world.fixtures.js';

/* the made-up world with things of the catalogue's in two of its regions */
const item = (kind: number, id: string) =>
    script('Framework.Inventory.InteractableInvAdd', new ByteWriter().i32(kind).string(id).i32(1));
const cherub = script(
    'CherubCaptorPersistentObject',
    new ByteWriter().i32(0).string('RESCUED_CHERUB_07'),
);
const PLACES: Readonly<Record<string, readonly [number, number]>> = {
    [WEIR]: [110, 5],
    [MILL_EAST]: [125, 2],
    [CELLAR]: [6, 0],
};
const add = (room: string, ...components: Array<ReturnType<typeof script>>) => {
    const [layout, logic] = need(ROOMS[room], room);
    const at = need(PLACES[room], room);
    return [layout, [...logic, ...components.map(c => ({ at, components: [c] }))]] as const;
};
const rooms = {
    ...ROOMS,
    [MILL_EAST]: add(MILL_EAST, item(0, 'RE02'), cherub),
    [WEIR]: add(WEIR, item(0, 'RE01')),
    /* on no map, so pinned at the mill's door to it */
    [CELLAR]: add(CELLAR, item(3, 'QI44')),
};
const game = new UnityGame(
    fakeWorld(
        CELLS,
        Object.fromEntries(Object.entries(rooms).map(([k, [a, b]]) => [k, [[...a], [...b]]])),
    ).build(),
);
const outputs = buildLists(game, readWorld(game));
const listsOf = (): Record<string, CollectibleEntry[]> => {
    const notes = need(
        outputs.find(o => o.kind === 'notes'),
        'no notes',
    );
    return z.record(z.string(), z.array(CollectibleEntrySchema)).parse(JSON.parse(notes.json));
};

describe('the lists built from the player’s files (BLAS-18)', () => {
    it('are outputs the core takes', () => {
        expect(outputs.filter(o => !isValidAssetOutput(o))).toEqual([]);
    });

    it('give every checklist of the pack its rows', () => {
        const lists = listsOf();
        for (const set of pack.catalogue.collectibles) {
            expect(outputs).toContainEqual(
                expect.objectContaining({ kind: 'notes', id: 'lists' }),
            );
            expect(set.localSource?.file).toBe('notes/lists.json');
            expect(lists[set.localSource?.key ?? '']?.length).toBeGreaterThan(0);
        }
        for (const kind of CARRIED)
            expect(lists[kind.id]?.map(e => e.id).sort()).toEqual(itemIds(kind).sort());
        expect(lists.cherubs).toHaveLength(38);
    });

    it('name an item, and say which region the map pins it in, the map’s regions first', () => {
        const [first, second, third] = need(listsOf().relics, 'no relics');
        expect(first).toEqual({
            id: 'RE02',
            name: 'Made-up RE02',
            icon: 'item_re02',
            locationName: 'Windmill',
            pinId: 'RE02',
            collectedBy: { has: 'RE02' },
            revealWhen: { flag: 'found_RE02' },
        });
        expect(second).toMatchObject({ id: 'RE01', locationName: 'Abbey' });
        expect(third).toMatchObject({ id: 'RE03', locationName: 'Not on the map' });
        expect(third?.pinId).toBeUndefined();
    });

    it('place an item behind a door where the map pins it', () => {
        const row = listsOf().questItems?.find(e => e.id === 'QI44');
        expect(row).toMatchObject({ locationName: 'Windmill', pinId: 'QI44' });
    });

    it('stop at an item whose own id is another’s', () => {
        const wrong = fakeWorld(CELLS, ROOMS, id => (id === 'RE01' ? 'RE02' : id));
        const other = new UnityGame(wrong.build());
        expect(() => buildLists(other, readWorld(other))).toThrow('prefab for RE01 is "RE02"');
    });

    it('list the Children of Moonlight by number, with their region', () => {
        expect(listsOf().cherubs?.[0]).toEqual({
            id: 'cherub_07',
            name: 'Child of Moonlight 7',
            locationName: 'Windmill',
            pinId: 'cherub_07',
            collectedBy: { flag: 'found_cherub_07' },
            revealWhen: { flag: 'found_cherub_07' },
        });
    });

    it('draw each item with its own picture', () => {
        const ids = CARRIED.flatMap(itemIds);
        const images = outputs.filter(o => o.kind === 'image');
        expect(images.map(o => o.id)).toEqual(pack.catalogue.items.map(i => i.icon));
        images.forEach(({ id, width, height, pixels }, n) => {
            expect(id).toBe(itemIcon(ids[n] ?? ''));
            expect([width, height]).toEqual([PICTURE, PICTURE]);
            expect(new Set(pixels)).toEqual(new Set([shadeOf(n)]));
        });
    });
});

it('names the bosses as the game does (BLAS-19)', () => {
    const labels = need(
        outputs.find(o => o.kind === 'labels'),
        'no labels',
    );
    const { missions } = applyMissionLabels(pack.catalogue, labels.missions);
    const bosses = missions.filter(m => m.id.startsWith('boss_'));
    expect(bosses).toHaveLength(16);
    for (const { id, title } of bosses)
        expect(title).toBe(`Made-up ${id.slice('boss_'.length).toUpperCase()}`);
});
