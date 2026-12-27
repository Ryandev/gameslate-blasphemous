import {
    createEvaluationContext,
    evaluate,
    findNextStep,
    type Catalogue,
    type GameState,
} from '@gameslate/sdk';
import { BOSSES } from './bosses.js';
import { CHERUB_COUNTER } from './cherubs.js';
import { BOSS_TEXT, LAST_BOSSES } from './manual-text.js';
import { isBoss } from './manual.js';
import { metFlag, PEOPLE } from './people.js';
import { PAST_THE_LAST_GUARD, STORY } from './story.js';

/*
 * What the chat is told of the save beside the lists it is sent already. The app drops a line that names
 * something the player hasn't seen, so what is ahead is a line of its own: losing one loses no other.
 */

/** A save is being played: in the menu the counts of finds aren't sent (source.ts). */
const isPlayed = (state: GameState): boolean => state.counters?.[CHERUB_COUNTER.id] !== undefined;

const MARKS: ReadonlyArray<readonly [keyof typeof STORY, string]> = [
    ['witness', 'was given three Humiliations to do, by Deogracias'],
    ['offering', 'has left a first gift before Altasgracias'],
    ['moonchild', 'has met Jocinero'],
    ['chapel', 'crossed the bridge without its fight'],
    ['freed', 'set the last guard of the rooftops free'],
    ['last', 'has won the last two fights'],
    ['climb', 'has climbed to the throne with the thorn full grown'],
];

const TRIALS = {
    Humiliations: ['boss_piety', 'boss_anguish', 'boss_burntface'],
    /* none of the save's marks says that a mask is held for good */
    'fights that lead to a mask': ['boss_bejeweled', 'boss_blindbaby', 'boss_quirce'],
} as const;

const listed = (what: string, names: readonly string[]): string[] =>
    names.length > 0 ? [`${what}: ${names.join('; ')}`] : [];

function behind(state: GameState): string[] {
    const isSet = (flag: string) => state.flags[flag] === true;
    const isOver = isSet(STORY.last.id) || isSet(STORY.climb.id);
    const beaten = [
        ...BOSSES.flatMap(({ id }) => (isSet(id) && isBoss(id) ? [BOSS_TEXT[id].title] : [])),
        ...(isOver ? LAST_BOSSES.map(b => b.title) : []),
    ];
    const done = Object.entries(TRIALS).map(
        ([what, fights]) => `${fights.filter(isSet).length} of 3 ${what}`,
    );
    return [
        ...listed('story so far, the player', MARKS.filter(([id]) => isSet(STORY[id].id)).map(([, said]) => said)),
        `won so far: ${done.join(', ')}`,
        ...listed('people met', PEOPLE.filter(p => isSet(metFlag(p.id))).map(p => p.name)),
        ...listed('bosses beaten', beaten),
    ];
}

/* The region is named after who waits in it, so the app would drop the whole line until she is beaten. */
const NAMED_AFTER_A_BOSS = 'the Convent of Our Lady of the Charred Visage';
export const wayOf = ({ text = '' }: { readonly text?: string | undefined }): string =>
    text.replaceAll(NAMED_AFTER_A_BOSS, 'the convent at the top of the peaks');

function ahead(state: GameState, catalogue: Catalogue): string[] {
    const { walkthrough } = catalogue;
    const next = walkthrough && findNextStep(walkthrough, state, createEvaluationContext(catalogue, state));
    return [
        ...(evaluate(PAST_THE_LAST_GUARD, state) === 'met'
            ? []
            : ['the end of the game isn’t open yet: say nothing of how it ends, or of who waits there']),
        ...(next
            ? [`Main Quests’ next step: "${next.step.title}"`, `the way to that step: ${wayOf(next.step)}`]
            : []),
    ];
}

export function describeSave(state: GameState, catalogue: Catalogue): string[] {
    if (!isPlayed(state)) return [];
    return [
        ...(state.position === null
            ? ['where the player stands can’t be read now: ask, or answer for any place']
            : []),
        ...behind(state),
        ...ahead(state, catalogue),
        'items are listed by GameSlate’s own numbers, not the game’s names: never guess which item a number is',
    ];
}
