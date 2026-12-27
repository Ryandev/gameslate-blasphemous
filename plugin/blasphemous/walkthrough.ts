import type { Catalogue, Condition } from '@gameslate/sdk';
import { STORY } from './story.js';
import { LOCATION_ID } from './game-id.js';
import { metFlag, PEOPLE } from './people.js';
import { portraitOf } from './portraits.js';
import { STEP_PINS, type StepName } from './step-places.js';

/*
 * The main way through the game, which Missions says the next step of: the fights the save records, in
 * the order the ways open. Trials that can be done in any order are a chapter each: the app takes a chapter
 * for done with its last step. Each step says first where its way starts, then what opens it, as the regions
 * join (blasphemous.wiki.gg) and two guides go (gamerwalkthroughs.com, holdtoreset.com). None names whoever
 * waits there (bosses.ts holds that back), nor has the title of an entry of Reference: the app hides such a
 * title for as long as the entry is hidden. The words are ours.
 */

type Walkthrough = NonNullable<Catalogue['walkthrough']>;
type Step = Walkthrough['chapters'][number]['steps'][number];

const beaten = (boss: string): Condition => ({ flag: `boss_${boss}` });

/* What a step is about, by pictures the pack builds: the Holy Wound or the mask to be won, what somebody
 * gives, or the Penitent One where it is his own way. Next draws it before the player has got there, so it is
 * never who waits. */
const ABOUT: Readonly<Record<StepName, Step['shows']>> = {
    elderbrother: [{ icon: portraitOf('penitent') }],
    witness: [{ item: 'QI31' }],
    piety: [{ item: 'QI38' }],
    anguish: [{ item: 'QI39' }],
    burntface: [{ item: 'QI40' }],
    /* somebody waits there, and nothing is won */
    esdras: undefined,
    bejeweled: [{ item: 'QI60' }],
    blindbaby: [{ item: 'QI62' }],
    quirce: [{ item: 'QI61' }],
    crisanta: undefined,
    last: undefined,
    climb: [{ icon: portraitOf('penitent') }],
};

const step = (
    id: StepName,
    title: string,
    text: string,
    done: Condition,
    revealWhen?: Condition,
): Step => ({
    id: `step_${id}`,
    title,
    text,
    done,
    pinId: STEP_PINS[id],
    ...(ABOUT[id] ? { shows: ABOUT[id] } : {}),
    ...(revealWhen ? { revealWhen } : {}),
});
const fight = (boss: StepName, title: string, text: string, or: Condition[] = []): Step =>
    step(boss, title, text, or.length > 0 ? { any: [beaten(boss), ...or] } : beaten(boss));

const chapter = (id: string, title: string, steps: Step[]) => ({ id: `way_${id}`, title, locationId: LOCATION_ID, steps });

const HUMILIATIONS = ['piety', 'anguish', 'burntface'];
/* the witness's scene can't be missed, but nothing after it should wait on one flag */
const PAST_THE_WITNESS: Condition = {
    any: [
        { flag: STORY.witness.id },
        ...PEOPLE.filter(p => p.met !== null).map(p => ({ flag: metFlag(p.id) })),
        ...HUMILIATIONS.map(beaten),
    ],
};

/* the end of the game: a "?" until the way to it is open */
const AT_THE_END = beaten('crisanta');
const THRONE_WON: Condition = { any: [{ flag: STORY.last.id }, { flag: STORY.climb.id }] };

const ANY_ORDER = 'The three Humiliations can be done in any order.';
const eitherMask = (other: string) => `This mask and the one of ${other} can be won in either order.`;

export const WALKTHROUGH: Walkthrough = {
    chapters: [
        chapter('out', 'The Brotherhood of the Silent Sorrow', [
            fight(
                'elderbrother',
                'Leave the Brotherhood',
                'You wake in the Brotherhood of the Silent Sorrow, and a giant keeps its door. Kneel at the Prie Dieu before you go in to him: it heals you and fills your flasks. Past him, break the jar that holds the gate shut.',
                /* a New Game Plus starts on the road, with him never fought */
                [{ flag: STORY.witness.id }],
            ),
            step(
                'witness',
                'Take the road through The Holy Line',
                'From the door of the Brotherhood of the Silent Sorrow, follow the road into The Holy Line. Somebody waits there with a gift and a task: three Humiliations, each worth a Holy Wound.',
                PAST_THE_WITNESS,
            ),
        ]),
        chapter('attrition', 'The trial of Mercy Dreams', [
            fight(
                'piety',
                'Win the Holy Wound of Mercy Dreams',
                `From The Holy Line, go on through Albero to the Wasteland of the Buried Churches. Mercy Dreams is on its far side. ${ANY_ORDER}`,
            ),
        ]),
        chapter('contrition', 'The trial of Grievance Ascends', [
            fight(
                'anguish',
                'Win the Holy Wound of Grievance Ascends',
                `From the Desecrated Cistern, cross the Mountains of the Endless Dusk and climb down into Jondo. Break the statue that holds the great bell’s chain on each side, then strike the one in the middle: the floor gives way over Grievance Ascends. ${ANY_ORDER}`,
            ),
        ]),
        chapter('compunction', 'The trial of the convent', [
            fight(
                'burntface',
                'Win the Holy Wound of the convent',
                `From the Wasteland of the Buried Churches, climb through Where Olive Trees Wither and the Graveyard of the Peaks to the Convent of Our Lady of the Charred Visage. ${ANY_ORDER}`,
            ),
        ]),
        chapter('bridge', 'The Three Calvaries', [
            fight(
                'esdras',
                'Cross the Bridge of the Three Calvaries',
                'From the Wasteland of the Buried Churches, go to the gate of the bridge: the three Holy Wounds open it. A soldier holds the way across to the great church.',
            ),
        ]),
        chapter('mask_mother', 'The mask of the Mother of Mothers', [
            fight(
                'bejeweled',
                'Win the mask of the Mother of Mothers',
                `From the Bridge of the Three Calvaries, go through the Patio of the Silent Steps to the great church. The fight is inside. ${eitherMask('The Sleeping Canvases')}`,
            ),
        ]),
        chapter('mask_canvases', 'The mask of the Canvases', [
            fight(
                'blindbaby',
                'Win the mask of The Sleeping Canvases',
                `From the Mother of Mothers, go through the Library of the Negated Words: The Sleeping Canvases are behind it. ${eitherMask('the Mother of Mothers')}`,
            ),
        ]),
        chapter('mask_wall', 'The mask of the Wall', [
            fight(
                'quirce',
                'Win the mask of the Wall of the Holy Prohibitions',
                'From the Mother of Mothers, climb to the Archcathedral Rooftops, and put a mask in the great lift: it opens the way up to the Wall of the Holy Prohibitions. The keys to its cells are inside.',
            ),
        ]),
        chapter('rooftops', 'The Archcathedral Rooftops', [
            fight(
                'crisanta',
                'Climb the Archcathedral Rooftops',
                'From the foot of the Archcathedral Rooftops, take the great lift with all three masks in it: each lets it go one floor higher. One last guard waits above.',
            ),
        ]),
        {
            ...chapter('throne', 'The throne', [
                step(
                    'last',
                    'Go before His Holiness',
                    'From the top of the Archcathedral Rooftops, go on into the Deambulatory of His Holiness. There are two fights, one right after the other.',
                    THRONE_WON,
                    AT_THE_END,
                ),
                step(
                    'climb',
                    'Climb the mountain of ash',
                    'From the last fight, climb to the throne at the top. The save marks only the ending with the thorn full grown: with any other, this stays open.',
                    { flag: STORY.climb.id },
                    THRONE_WON,
                ),
            ]),
            revealWhen: AT_THE_END,
        },
    ],
};
