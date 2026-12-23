import type { GamePlugin } from '@gameslate/sdk/plugin';
import { LOCATION_ID } from './map.js';
import { GAME_ID } from './pack.js';

/*
 * Opens the map while the game runs, and reads nothing from it: no position, no room, nothing
 * found. The game keeps those as Mono objects, which take the core's own reader to follow
 * (Ryandev/gameslate#297); until then every state is the same.
 */
export const source: GamePlugin = {
    gameId: GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['map_2d'],
    supportedBuildIds: new Map([
        ['c25a070b81b5c2cfe297457cf768cd9f8ee1862e', { region: 'Steam, Linux' }],
    ]),
    executableHints: ['Blasphemous.x86_64'],
    createSession: () => ({
        poll: () => ({
            phase: 'in_stage',
            provenance: { source: 'ram', asOf: Date.now() },
            locationId: LOCATION_ID,
            position: null,
            objectives: {},
            flags: {},
        }),
        close: () => {},
    }),
};
