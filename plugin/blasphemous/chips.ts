import type { Catalogue, Condition } from '@mabelguide/sdk';
import { CHERUB_COUNTER } from './cherubs.js';
import { PAST_THE_LAST_GUARD, STORY } from './story.js';

/*
 * What the chat offers to ask, by the save. Each names only what the app has shown by then, and asks that the
 * answer do the same. The app shows four at most, its own among them: the most pressing come first.
 */

/* in the menu the counts of finds aren't sent */
const IN_PLAY: Condition = { counter: CHERUB_COUNTER.id, gte: 0 };
const IS_OVER: Condition = { any: [{ flag: STORY.last.id }, { flag: STORY.climb.id }] };
const HUMILIATIONS = ['boss_piety', 'boss_anguish', 'boss_burntface'];

const UNSEEN = 'Name no boss or person I haven’t met yet.';

export const CHIPS: Catalogue['chips'] = [
    {
        id: 'before_the_end',
        label: 'Anything to do before the end?',
        prompt: `In Blasphemous I have got past the last guard of the Archcathedral Rooftops, but not gone on into the Deambulatory of His Holiness. What should I finish first, given what my save says is done and not done, and does it change the ending? ${UNSEEN}`,
        when: { all: [IN_PLAY, PAST_THE_LAST_GUARD, { not: IS_OVER }] },
    },
    {
        id: 'lose_guilt',
        label: 'How do I lose my guilt?',
        prompt: `In Blasphemous I am in {location} with {counter:guilt} guilt. What does it cost me, and what is the best way to get rid of it from here? ${UNSEEN}`,
        when: { all: [IN_PLAY, { counter: 'guilt', gte: 1 }] },
    },
    {
        id: 'which_humiliation',
        label: 'Which Humiliation first?',
        prompt: `In Blasphemous I am in {location} and have none of the three Humiliations done. They can go in any order: which is the easiest to start with, and which way is it from here? ${UNSEEN}`,
        when: {
            all: [IN_PLAY, { flag: STORY.witness.id }, { not: { any: HUMILIATIONS.map(flag => ({ flag })) } }],
        },
    },
    {
        id: 'the_way_there',
        label: 'How do I get there from here?',
        prompt: `In Blasphemous I am in {location}. Main Quests says where to go next. Which regions do I go through from here to get there, and what has to be open on the way? ${UNSEEN}`,
        when: { all: [IN_PLAY, { not: IS_OVER }] },
    },
    {
        id: 'get_stronger',
        label: 'How do I get stronger?',
        prompt: `In Blasphemous I am in {location} with {counter:healthMax} full health and {counter:tears} Tears of Atonement. What would make me stronger soonest: more health, more flasks, the sword, or beads? Say where, near here if you can. ${UNSEEN}`,
        when: IN_PLAY,
    },
];
