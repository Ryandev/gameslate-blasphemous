/*
 * Marks the game sets once at a point of its story, which Reference opens its parts by, beside the
 * bosses beaten and the people met. Each was read in the scene that sets it (files.test.ts holds it).
 */

export interface StoryMark {
    /** the pack's flag for it */
    readonly id: string;
    readonly flag: string;
    /** a room whose scene sets it */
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
} as const satisfies Record<string, StoryMark>;

export const STORY_MARKS: readonly StoryMark[] = Object.values(STORY);
