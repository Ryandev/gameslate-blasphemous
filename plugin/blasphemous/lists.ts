import { guard, type AssetOutput, type CollectibleEntry } from '@mabelguide/sdk';
import type { UnityGame } from '../unity/game-files.js';
import { Sprites } from '../unity/sprite.js';
import { bossLabels } from './bosses.js';
import { CHERUB_SET, CHERUBS } from './cherubs.js';
import { CARRIED, itemIcon, itemIds, LISTS, type Carried } from './items.js';
import { readNames, type GameNames } from './names.js';
import { foundFlag } from './found-flag.js';
import type { World } from './world.js';

/*
 * What the lists of Inventory and Missions show of the game's own: each item's picture and name,
 * the region it is in when the map pins it, and the bosses' names.
 */

/* small pixel art, every pixel kept */
const ICON = { format: 'webp', lossless: true } as const;
const NO_PLACE = 'Not on the map';

/* the item's own prefab: its id, three terms, then its picture */
function readPicture(game: UnityGame, sprites: Sprites, kind: Carried, id: string) {
    const prefab = game.resource(`inventory/${kind.kind.toLowerCase()}/${id.toLowerCase()}`);
    const item = game.component(prefab, s => s === `Framework.Inventory.${kind.kind}`);
    const r = game.fields(item);
    const own = r.string();
    guard(own === id, () => `the game's prefab for ${id} is "${own}"`);
    for (let term = 0; term < 3; term++) r.string();
    return sprites.read(game.follow(item.file, r.ref()));
}

function pictures(game: UnityGame): AssetOutput[] {
    const sprites = new Sprites(game);
    return CARRIED.flatMap(kind =>
        itemIds(kind).map((id): AssetOutput => {
            const { width, height, pixels } = readPicture(game, sprites, kind, id);
            return { kind: 'image', id: itemIcon(id), purpose: 'icon', width, height, pixels, encoding: ICON };
        }),
    );
}

/* the region each thing is pinned in, in the regions' order */
function placesOf(world: World): Map<string, string> {
    const places = new Map<string, string>();
    for (const region of world.regions)
        for (const room of region.rooms)
            for (const { id } of [...room.contents.things, ...room.behindDoors.map(b => b.thing)])
                places.set(id, region.name);
    return places;
}

/* the regions in the map's order, and what has no place last */
function rows(entries: readonly CollectibleEntry[], places: ReadonlyMap<string, string>) {
    const order = [...new Set(places.values())];
    const placed = entries.map((entry): CollectibleEntry => {
        const region = places.get(entry.id);
        if (region === undefined) return { ...entry, locationName: NO_PLACE };
        return { ...entry, locationName: region, pinId: entry.id };
    });
    const rank = ({ locationName = NO_PLACE }: CollectibleEntry) =>
        locationName === NO_PLACE ? order.length : order.indexOf(locationName);
    return placed.sort((a, b) => rank(a) - rank(b));
}

/** The rows of each checklist, by its id. */
export function readLists(
    world: World,
    itemName: GameNames['item'],
): Record<string, CollectibleEntry[]> {
    const places = placesOf(world);
    const lists: Record<string, CollectibleEntry[]> = {};
    for (const kind of CARRIED)
        lists[kind.id] = rows(
            itemIds(kind).map(id => ({
                id,
                name: itemName(kind.kind, id),
                icon: itemIcon(id),
                collectedBy: { has: id },
                revealWhen: { flag: foundFlag(id) },
            })),
            places,
        );
    const cherubs = CHERUBS.map((id, i) => ({
        id,
        name: `${CHERUB_SET.noun} ${i + 1}`,
        collectedBy: { flag: foundFlag(id) },
        revealWhen: { flag: foundFlag(id) },
    }));
    lists[CHERUB_SET.id] = rows(cherubs, places);
    return lists;
}

export function buildLists(game: UnityGame, world: World): AssetOutput[] {
    return [
        ...pictures(game),
        { kind: 'notes', id: LISTS, json: JSON.stringify(readLists(world, world.itemName)) },
        { kind: 'labels', id: 'bosses', missions: bossLabels(readNames(game)) },
    ];
}
