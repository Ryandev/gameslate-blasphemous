import fs from 'node:fs';
import { evaluate, GameManifestSchema, namesMatcher, reachedAreas, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { AREAS, isReached, REACHED_SET, reachedSet, regionPlaceId } from './areas.js';
import { LOCATION_ID } from './game-id.js';
import { pack } from './pack.js';

const { locations } = GameManifestSchema.parse(
    JSON.parse(fs.readFileSync(new URL('../registry/games/blasphemous/manifest.json', import.meta.url), 'utf8')),
);
const stateAfter = (zones: readonly string[]): GameState => ({
    phase: 'in_stage',
    provenance: { source: 'ram', asOf: 0 },
    locationId: LOCATION_ID,
    position: null,
    objectives: {},
    flags: {},
    flagSets: { [REACHED_SET]: reachedSet(zones) },
});

describe('the regions as places of the manifest (BLAS-58)', () => {
    it('are all there, each reached as the pack has it', () => {
        const wanted = AREAS.map(({ zone, name }) => [regionPlaceId(zone), { name: `${name} (region)`, reachedWhen: isReached(zone) }]);
        expect(locations).toEqual({ [LOCATION_ID]: { name: 'Cvstodia' }, ...Object.fromEntries(wanted) });
    });

    it('count as been to once the game’s map shows some of them, and no sooner', () => {
        expect(reachedAreas(locations, stateAfter([]), {})).toEqual([]);
        expect(reachedAreas(locations, stateAfter(['D01Z02', 'D03Z02']), {})).toEqual(['region_d01z02', 'region_d03z02']);
        expect(evaluate(isReached('D07Z01'), stateAfter(['D01Z02']))).toBe('unmet');
    });

    /* the app holds back any text with the name of a place not been to: Next says a region's name to send the
     * player there */
    it('have names that no text of the pack has', () => {
        const isNamed = namesMatcher(AREAS.map(({ zone }) => locations[regionPlaceId(zone)]?.name ?? ''));
        expect(isNamed('Albero (region)')).toBe(true);
        expect(isNamed(JSON.stringify(pack.catalogue))).toBe(false);
        expect(AREAS.filter(({ name }) => isNamed(`Go on to ${name}, and rest.`))).toEqual([]);
    });
});
