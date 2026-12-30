import { guard, type AssetDescriptor, type AssetOutput, type InputFile } from '@mabelguide/sdk';
import type { AssetExtractor } from '@mabelguide/sdk/plugin';
import { isUnityArchive } from '../unity/bundle.js';
import { UnityGame } from '../unity/game-files.js';
import { DATA_FILE, gameFileIn, readCellMap, zoneOf } from './cell-map.js';
import { ENEMY_ICONS } from './enemies.js';
import { buildEnemyNotes } from './enemy-notes.js';
import { PORTRAITS } from './portraits.js';
import { buildSpriteIcons } from './sprite-icons.js';
import { buildLists } from './lists.js';
import { LOGO_ICON_ID, readLogo } from './logo.js';
import { readNames } from './names.js';
import { drawMap } from './map-picture.js';
import { LOCATION_ID } from './game-id.js';
import { buildWorldMap, regionMapId, WHOLE_MAP_ID, type WorldMap } from './map.js';
import { readWorld, type World } from './world.js';

/** What is built from the player's own `data.unity3d`: the map, its rooms as the game draws them,
 * the title's logo, and what the lists show of the game's own. */

const MAP = 'map';
const LOGO = 'logo';
const ITEMS = 'items';
const ENEMIES = 'enemies';
const PEOPLE = 'people';
/* a map's picture is a part of its own: the outline is there in seconds, all of these in minutes */
const PICTURE = 'picture-';

/* every image of a game has one format */
const PAINTED = { format: 'webp', quality: 90 } as const;
const SMALL = { format: 'webp', lossless: true } as const;

/** The game's files opened once for all the parts one run builds. */
class Source {
    readonly game: UnityGame;
    private read: { world: World; map: WorldMap } | undefined;

    constructor(readonly file: InputFile) {
        this.game = new UnityGame(file);
    }

    get world(): World {
        return this.whole().world;
    }
    get map(): WorldMap {
        return this.whole().map;
    }

    private whole() {
        if (this.read) return this.read;
        const world = readWorld(this.game);
        this.read = { world, map: buildWorldMap(world) };
        return this.read;
    }
}

const placeOf = ({ map }: Source): AssetOutput => ({
    kind: 'location',
    id: LOCATION_ID,
    location: map.location,
});

const buildMap = (source: Source): AssetOutput[] => [
    ...source.map.drawings.map(
        ({ id, drawing }): AssetOutput => ({ kind: 'floorplan', id, drawing }),
    ),
    placeOf(source),
];

/* The place comes again, the same as the map's own: the app looks for a new picture only when a
 * part writes a place. */
function buildPicture(source: Source, id: string): AssetOutput[] {
    const { regions } = source.world;
    const wanted = id === WHOLE_MAP_ID ? regions : regions.filter(r => regionMapId(r) === id);
    guard(wanted.length > 0, () => `there is no map "${id}"`);
    const { width, height, pixels } = drawMap(source.game, wanted);
    return [
        placeOf(source),
        { kind: 'image', id, purpose: 'map', width, height, pixels, encoding: PAINTED },
    ];
}

function buildLogo(game: UnityGame): AssetOutput[] {
    const { width, height, pixels } = readLogo(game);
    return [
        { kind: 'image', id: LOGO_ICON_ID, purpose: 'icon', width, height, pixels, encoding: SMALL },
    ];
}

/* in the order of the game's own numbers, which is about how a player comes to them */
function listPictures(game: UnityGame): AssetDescriptor[] {
    const names = readNames(game);
    const zones = [...new Set(readCellMap(game).map(cell => zoneOf(cell.room)))].sort();
    return [
        ...zones.map(zone => ({
            id: `${PICTURE}${regionMapId({ zone })}`,
            label: `${names.zone(zone)}: picture`,
        })),
        { id: `${PICTURE}${WHOLE_MAP_ID}`, label: 'Whole map: picture' },
    ];
}

export function blasphemousExtractor(): AssetExtractor {
    let opened: Source | undefined;
    const open = (file: InputFile): Source => {
        if (opened?.file !== file) opened = new Source(file);
        return opened;
    };
    return {
        listAssets: inputs => {
            const file = gameFileIn(inputs);
            if (!file) return { assets: [], notes: [`no ${DATA_FILE} here`] };
            if (!isUnityArchive(file))
                return { assets: [], notes: [`${DATA_FILE} isn't a Unity archive`] };
            return {
                assets: [
                    { id: MAP, label: 'The map of Cvstodia', locations: [LOCATION_ID] },
                    { id: LOGO, label: 'The title logo' },
                    { id: ITEMS, label: 'What you can carry, and the bosses’ names' },
                    { id: ENEMIES, label: 'The enemies’ pictures, and where they are' },
                    { id: PEOPLE, label: 'The people’s and the bosses’ pictures' },
                    ...listPictures(open(file).game),
                ],
                notes: [],
            };
        },
        buildAsset: (id, inputs: readonly InputFile[]) => {
            const file = gameFileIn(inputs);
            guard(file !== undefined, `no ${DATA_FILE} here`);
            const source = open(file);
            if (id === MAP) return buildMap(source);
            if (id === ITEMS) return buildLists(source.game, source.world);
            if (id === ENEMIES)
                return [
                    ...buildSpriteIcons(source.game, ENEMY_ICONS, 'actor'),
                    buildEnemyNotes(source.game),
                ];
            if (id === PEOPLE) return buildSpriteIcons(source.game, PORTRAITS);
            if (id === LOGO) return buildLogo(source.game);
            guard(id.startsWith(PICTURE), () => `there is no asset "${id}"`);
            return buildPicture(source, id.slice(PICTURE.length));
        },
    };
}
