import type { Condition } from '@mabelguide/sdk';

/*
 * Marks the game sets once at a point of its story, which Reference opens its parts by, beside the
 * bosses beaten and the people met. Each was read in the scene that sets it (files.test.ts holds it).
 */

export interface StoryMark {
    /** the pack's flag for it */
    readonly id: string;
    readonly flag: string;
    /** a room whose scene sets it, or asks for it */
    readonly room: string;
}

const mark = (id: string, flag: string, room: string): StoryMark => ({ id: `story_${id}`, flag, room });

export const STORY = {
    /** the witness's first scene, on the road out of the start */
    witness: mark('witness', 'DEOSGRACIAS_CUTSCENE_PLAYED', 'D01Z01S07'),
    /** the first thing left before the egg */
    offering: mark('offering', 'ALTASGRACIAS_FIRST_OFFERING', 'D03Z03S10'),
    /** the first talk with the biggest cherub, behind his painting */
    moonchild: mark('moonchild', 'MOONCHILD_FIRSTENCOUNTER_DONE', 'D18Z01S01'),
    /** the second of the two last fights won; the game takes it back before a rematch */
    last: mark('last', 'D07Z01S02_BOSSDEAD', 'D07Z01S05'),
    /** the climb after them, done with the thorn full grown */
    climb: mark('climb', 'D07Z01S03_ENDING_A', 'D07Z01S03'),
    /** the bridge's guard let the player by without a fight, and went to the chapel */
    chapel: mark('chapel', 'ESDRAS_CHAPEL', 'D17Z01S15'),
    /** the last guard of the rooftops set free, not only beaten */
    freed: mark('freed', 'CRISANTA_LIBERATED', 'D17Z01S15'),
} as const satisfies Record<string, StoryMark>;

/** The last guard is out of the way, so the end of the game may be told of. */
export const PAST_THE_LAST_GUARD: Condition = {
    any: [
        { flag: 'boss_crisanta' },
        ...[STORY.freed, STORY.last, STORY.climb].map(({ id }) => ({ flag: id })),
    ],
};

export const STORY_MARKS: readonly StoryMark[] = Object.values(STORY);
