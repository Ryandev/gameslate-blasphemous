import type { Catalogue, Condition } from '@gameslate/sdk';
import { STORY } from './story.js';
import { metFlag, PEOPLE } from './people.js';

/*
 * The main way through the game, which Missions says the next step of: the fights the save records, in
 * the order the ways open. Trials that can be done in any order are a chapter each: the app takes a chapter
 * for done with its last step. No step names whoever waits there (bosses.ts holds that back), and none
 * gives a way that only the player's own map can show. No title is one of Reference's: the app hides a title
 * for as long as the entry of that name is hidden. The words are ours.
 */

type Walkthrough = NonNullable<Catalogue['walkthrough']>;
type Step = Walkthrough['chapters'][number]['steps'][number];

const beaten = (boss: string): Condition => ({ flag: `boss_${boss}` });

/* No step has a pin. Its "Show on map" would write the name the pin holds back (BLAS-33) over the way there:
 * give each fight `arena_boss_<id>` once the app routes to a pin without naming it. */
const step = (id: string, title: string, text: string, done: Condition): Step => ({
    id: `step_${id}`,
    title,
    text,
    done,
});
const fight = (boss: string, title: string, text: string): Step =>
    step(boss, title, text, beaten(boss));

const chapter = (id: string, title: string, steps: Step[]) => ({ id: `way_${id}`, title, steps });

const HUMILIATIONS = ['piety', 'anguish', 'burntface'];
/* the witness's scene can't be missed, but nothing after it should wait on one flag */
const PAST_THE_WITNESS: Condition = {
    any: [
        { flag: STORY.witness.id },
        ...PEOPLE.filter(p => p.met !== null).map(p => ({ flag: metFlag(p.id) })),
        ...HUMILIATIONS.map(beaten),
    ],
};

const ON_THE_MAP = 'Pick it at the top of the Map to see it: each way out says which region it leads to.';
const ANY_ORDER = 'The three Humiliations can be done in any order.';
const ANY_MASK = 'The three masks can be won in any order.';

export const WALKTHROUGH: Walkthrough = {
    chapters: [
        chapter('out', 'The Brotherhood of the Silent Sorrow', [
            fight(
                'elderbrother',
                'Leave the Brotherhood',
                'A giant keeps the way out. Kneel at the Prie Dieu before you go in to him: it heals you and fills your flasks.',
            ),
            step(
                'witness',
                'Take the road through The Holy Line',
                'Somebody waits for you on the road, with a gift and a task: three Humiliations, each worth a Holy Wound.',
                PAST_THE_WITNESS,
            ),
        ]),
        chapter('attrition', 'The trial of Mercy Dreams', [
            fight(
                'piety',
                'Win the Holy Wound of Mercy Dreams',
                `Find Mercy Dreams, and win the fight there. ${ON_THE_MAP} ${ANY_ORDER}`,
            ),
        ]),
        chapter('contrition', 'The trial of Grievance Ascends', [
            fight(
                'anguish',
                'Win the Holy Wound of Grievance Ascends',
                `Find Grievance Ascends. The fight is behind a door at the bottom of it. ${ON_THE_MAP} ${ANY_ORDER}`,
            ),
        ]),
        chapter('compunction', 'The trial of the convent', [
            fight(
                'burntface',
                'Win the Holy Wound of the convent',
                `Find the Convent of Our Lady of the Charred Visage, and win the fight there. ${ON_THE_MAP} ${ANY_ORDER}`,
            ),
        ]),
        chapter('bridge', 'The Three Calvaries', [
            fight(
                'esdras',
                'Cross the Bridge of the Three Calvaries',
                'All three Holy Wounds open the way to the great church. The bridge to it is held by a soldier.',
            ),
        ]),
        chapter('mask_mother', 'The mask of the Mother of Mothers', [
            fight(
                'bejeweled',
                'Win the mask of the Mother of Mothers',
                `The fight is inside the great church itself. ${ANY_MASK}`,
            ),
        ]),
        chapter('mask_canvases', 'The mask of the Canvases', [
            fight(
                'blindbaby',
                'Win the mask of The Sleeping Canvases',
                `Find The Sleeping Canvases, and win the fight there. ${ON_THE_MAP} ${ANY_MASK}`,
            ),
        ]),
        chapter('mask_wall', 'The mask of the Wall', [
            fight(
                'quirce',
                'Win the mask of the Wall of the Holy Prohibitions',
                `Find the Wall of the Holy Prohibitions, and win the fight there. ${ON_THE_MAP} ${ANY_MASK}`,
            ),
        ]),
        chapter('throne', 'The throne', [
            fight(
                'crisanta',
                'Climb the Archcathedral Rooftops',
                'Put the three masks in the great lift: each lets it go one floor higher. One last guard waits above.',
            ),
            step(
                'last',
                'Go before His Holiness',
                'He is in the Deambulatory. There are two fights, one right after the other.',
                { any: [{ flag: STORY.last.id }, { flag: STORY.climb.id }] },
            ),
            step(
                'climb',
                'Climb the mountain of ash',
                'The throne is at the top. How the climb ends hangs on the thorn you were given at the start, which guilt makes grow.',
                { flag: STORY.climb.id },
            ),
        ]),
    ],
};
