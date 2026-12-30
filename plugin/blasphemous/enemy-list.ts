import type { Catalogue } from '@mabelguide/sdk';
import { AREA_FILTER, areaId, AREAS, ENEMY_NOTES, isReached } from './areas.js';

/* a choice's label has 40 letters at most, and this one's whole name is a boss's */
const SHORTER: Readonly<Record<string, string>> = { D02Z03: 'Convent of the Charred Visage' };

/** Reference's list of the enemies, from the file the player's build writes (enemy-notes.ts). */
export const ENEMY_LIST = {
    file: `notes/${ENEMY_NOTES}.json`,
    reference: {
        id: 'enemies',
        title: 'Enemies',
        intro: 'Each is named once you have killed one. Pick a region for the ones you know there.',
        filters: [
            {
                id: AREA_FILTER,
                label: 'Region',
                /* all 28 at once are a wall of buttons above the pictures */
                choices: AREAS.map(({ zone, name }) => ({
                    id: areaId(zone),
                    label: SHORTER[zone] ?? name,
                    revealWhen: isReached(zone),
                })),
            },
        ],
    },
} satisfies Catalogue['actorNotes'];
