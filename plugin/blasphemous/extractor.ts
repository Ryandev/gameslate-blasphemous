import { guard, type AssetOutput, type InputFile } from '@gameslate/sdk';
import type { AssetExtractor } from '@gameslate/sdk/plugin';
import { isUnityArchive } from '../unity/bundle.js';
import { UnityGame } from '../unity/game-files.js';
import { DATA_FILE, gameFileIn } from './cell-map.js';
import { buildLists } from './lists.js';
import { LOGO_ICON_ID, readLogo } from './logo.js';
import { buildWorldMap, LOCATION_ID } from './map.js';
import { readWorld } from './world.js';

/** What is built from the player's own `data.unity3d`: the map, the title's logo, and what the
 * lists show of the game's own. */

const MAP = 'map';
const LOGO = 'logo';
const ITEMS = 'items';

function buildMap(game: UnityGame): AssetOutput[] {
    const { drawings, location } = buildWorldMap(readWorld(game));
    return [
        ...drawings.map(({ id, drawing }): AssetOutput => ({ kind: 'floorplan', id, drawing })),
        { kind: 'location', id: LOCATION_ID, location },
    ];
}

function buildLogo(game: UnityGame): AssetOutput[] {
    const { width, height, pixels } = readLogo(game);
    return [{ kind: 'image', id: LOGO_ICON_ID, purpose: 'icon', width, height, pixels }];
}

export function blasphemousExtractor(): AssetExtractor {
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
                ],
                notes: [],
            };
        },
        buildAsset: (id, inputs: readonly InputFile[]) => {
            const file = gameFileIn(inputs);
            guard(file !== undefined, `no ${DATA_FILE} here`);
            const game = new UnityGame(file);
            if (id === MAP) return buildMap(game);
            if (id === ITEMS) return buildLists(game, readWorld(game));
            guard(id === LOGO, () => `there is no asset "${id}"`);
            return buildLogo(game);
        },
    };
}
