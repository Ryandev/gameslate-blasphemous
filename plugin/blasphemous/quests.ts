import type { Catalogue, Condition } from '@gameslate/sdk';
import { arenaOf } from './bosses.js';
import { CHERUB_COUNTER } from './cherubs.js';
import { foundFlag } from './found-flag.js';
import { LOCATION_ID } from './game-id.js';
import { metFlag, standOf } from './people.js';
import { QUEST, type Gift } from './quest-marks.js';

/*
 * Side Quests: what the people of Cvstodia want, and what is spread all over it. A row opens once its
 * person is met, and ticks by the gift that ends it (the game marks a relic, a prayer or a bead as found for good)
 * or by the mark their own room asks for. No step rests on a quest item, whose mark goes with it when it is given.
 * Somebody whose errand leaves neither has no row; Reference has them. What is where, and which id is which gift, was
 * checked at a wiki (blasphemous.wiki.gg); the words are ours. None names somebody whom another row or Reference may still
 * hold back.
 */

type Mission = Catalogue['missions'][number];
type Pins = NonNullable<Mission['pins']>;

export const PEOPLE_SECTION = 'People to help';
export const SPREAD_SECTION = 'Spread all over Cvstodia';

const flag = (id: string): Condition => ({ flag: id });
const has = (gift: Gift): Condition => flag(foundFlag(gift));
const any = (...of: Condition[]): Condition => ({ any: of });
const both = (one: Condition, other: Condition): Condition => ({ all: [one, other] });
const not = (of: Condition): Condition => ({ not: of });
const met = (person: string): Condition => flag(metFlag(person));
const beaten = (boss: string): Condition => flag(`boss_${boss}`);

const to = (pinId: string, when?: Condition): Pins[number] => ({
    pinId,
    locationId: LOCATION_ID,
    ...(when ? { when } : {}),
});
const person = (stand: string, when?: Condition) => to(standOf(stand).id, when);
const fight = (boss: string, when?: Condition) => to(arenaOf(`arena_boss_${boss}`).id, when);

const RELIC_OF_THE_STATUE = has('RE03');
/* the furthest place he is known to have got to, or what lies past it */
const REDENTO = [QUEST.redento2, QUEST.redento3, QUEST.redento4, QUEST.redento5].map(({ id }) => flag(id));
const redentoPast = (places: number): Condition => ({
    any: [...REDENTO.slice(places), flag(QUEST.statue.id), RELIC_OF_THE_STATUE],
});

const EGG_GONE = has('RE10');
const CLEOFAS_THANKS = has('PR11');
const SHE_IS_AT_PEACE = any(flag(QUEST.healed.id), flag(QUEST.killed.id));
const ON_THE_LEDGE = any(flag(QUEST.ledge.id), flag(QUEST.ledgeToo.id));

const FIRST_GIFT = 20;
const BONES = 44;

const HORNS = [
    { mark: QUEST.horn1, stand: 'jibrael_D20Z01S05', boss: 'amanecida1', from: 'Echoes of Salt', tomb: 'the Mountains of the Endless Dusk, above Jondo' },
    { mark: QUEST.horn2, stand: 'jibrael_D02Z03S23', boss: 'amanecida2', from: 'The convent on the peaks', tomb: 'the Graveyard of the Peaks' },
    { mark: QUEST.horn3, stand: 'jibrael_D06Z01S18', boss: 'amanecida3', from: 'The Archcathedral Rooftops', tomb: 'the Patio of the Silent Steps' },
    { mark: QUEST.horn4, stand: 'jibrael_D09BZ01S01', boss: 'amanecida4', from: 'The Wall of the Holy Prohibitions', tomb: 'the same region, near its entrance' },
] as const;

type Quest = Omit<Mission, 'group' | 'section'>;

const FOR_PEOPLE: readonly Quest[] = [
    {
        id: 'quest_viridiana',
        title: 'Viridiana’s prayer',
        where: 'In the room before each of five boss fights, then in the Deambulatory of His Holiness',
        needsText: 'Three fights with her at your side; or fewer, and she waits for you in the last region',
        reward: 'A prayer that puts two turning shields round you',
        detail: 'Her help costs her years of her life each time, even if she never has to heal you. A third fight kills her: she gives you the prayer first.',
        done: has('PR08'),
        revealWhen: met('viridiana'),
        pins: [
            person('viridiana_D01Z04S12', not(beaten('piety'))),
            person('viridiana_D03Z03S11', not(beaten('anguish'))),
            person('viridiana_D02Z03S09', not(beaten('burntface'))),
            person('viridiana_D04Z02S21', not(beaten('bejeweled'))),
            person('viridiana_D05Z02S06', not(beaten('blindbaby'))),
            person('viridiana_D07Z01S01'),
        ],
    },
    {
        id: 'quest_lvdovico',
        title: 'Lvdovico’s forgotten dead',
        where: 'The hatch in the wall of Albero’s church',
        needsText: 'What remains of Tentudía, in three parts: in the Wasteland of the Buried Churches, under the way to Mercy Dreams; in Where Olive Trees Wither, in the room below the way to the graveyard; and in the Graveyard of the Peaks, at the top right',
        reward: 'Tears for the first two, and a prayer for the third: a pillar of light round you',
        detail: 'The first needs the relic that makes blood bear your weight. The last needs that one and the relic that grows roots from walls.',
        done: has('PR03'),
        revealWhen: met('lvdovico'),
        pins: [person('lvdovico_D01Z02S03')],
    },
    {
        id: 'quest_gemino',
        title: 'Gemino’s last wish',
        where: 'Where Olive Trees Wither',
        needsText: 'The thimble he gives you, filled with hot oil from the cup past the boss of the convent on the peaks',
        reward: 'A rosary bead, then a prayer',
        detail: 'Hurry: once another boss falls, he can’t be saved. You still get the bead, but the tomb stays shut until you have the relic for deadly falls.',
        done: has('PR04'),
        revealWhen: met('gemino'),
        steps: [
            { id: 'oil', label: 'Bring him the oil, leave, and come back for a bead at the foot of the tree', done: any(has('RB10'), has('PR04')) },
            { id: 'tomb', label: 'Take the dried flowers he leaves to the tomb behind the end wall of the cave to the west', done: has('PR04') },
        ],
        pins: [person('gemino_D02Z01S01', not(has('RB10')))],
    },
    {
        id: 'quest_redento',
        title: 'Redento’s pilgrimage',
        where: 'Five places, one after the other',
        reward: 'Three rosary beads, and a relic that lets you walk freely through mud',
        detail: 'Talk to him again each time his way is clear, or he won’t go on.',
        done: RELIC_OF_THE_STATUE,
        revealWhen: met('redento'),
        steps: [
            { id: 'jondo', label: 'Mountains of the Endless Dusk: a lever on Jondo’s west side gives him a way across', done: redentoPast(0) },
            { id: 'wall', label: 'Brotherhood of the Silent Sorrow: break the wall in front of him', done: redentoPast(1) },
            { id: 'trunk', label: 'Wasteland of the Buried Churches: cut down the tree, for a bridge', done: redentoPast(2) },
            { id: 'patio', label: 'Patio of the Silent Steps: kill what bars his way', done: redentoPast(3) },
            { id: 'statue', label: 'Mother of Mothers: wear his three beads at the statue, and go in behind it for the relic', done: RELIC_OF_THE_STATUE },
        ],
        pins: [
            person('redento_D04Z02S20', flag(QUEST.redento5.id)),
            person('redento_D04Z01S04', flag(QUEST.redento4.id)),
            person('redento_D01Z03S06', flag(QUEST.redento3.id)),
            person('redento_D17Z01S04', flag(QUEST.redento2.id)),
            person('redento_D03Z01S03'),
        ],
    },
    {
        id: 'quest_altasgracias',
        title: 'The egg of black hair',
        where: 'Grievance Ascends, then the Mountains of the Endless Dusk, then Albero',
        needsText: 'Three gifts: a bride’s ribbon, sold in the shop of the Graveyard of the Peaks for 800 Tears; melted gold coins, high in Grievance Ascends; and a black veil, behind a gate with a lever in the Desecrated Cistern',
        reward: 'A relic that grows roots out of walls, for you to climb',
        detail: 'Afterwards, look in the empty shell for a rosary bead. The coins need the relic that makes blood bear your weight.',
        done: EGG_GONE,
        /* the save has no mark of seeing her; a gift left is the first one */
        revealWhen: flag('story_offering'),
        steps: [
            { id: 'gift', label: 'Leave the first gift on a plate', done: any(flag('story_offering'), EGG_GONE) },
            { id: 'egg', label: 'Leave the other two and take the egg. Put it in the tree struck by lightning, before the way down to Jondo, and come back once it has hatched. Then take it to the fountain in Albero', done: EGG_GONE },
        ],
        pins: [person('altasgracias_D03Z03S10', not(any({ has: 'QI13' }, { has: 'QI14' })))],
    },
    {
        id: 'quest_socorro',
        title: 'Socorro’s pain',
        where: 'Mother of Mothers, then the Archcathedral Rooftops, then Albero',
        needsText: 'Three Marks of Refuge, each from a soldier in a closed fight on the Archcathedral Rooftops; or your sword',
        reward: 'A prayer that keeps you from all harm for eight seconds',
        detail: 'Before you talk to her guard on the rooftops, take word of him to the church in Albero: it has a cord for him, and without it he jumps. If you use the sword, he is first in a locked cell of the Wall of the Holy Prohibitions, and needs the cord there and the three Marks after. If he does jump, look for his body far down in the Patio of the Silent Steps: it has the prayer.',
        done: CLEOFAS_THANKS,
        revealWhen: met('socorro'),
        steps: [
            { id: 'peace', label: 'Put an end to her pain', done: any(SHE_IS_AT_PEACE, CLEOFAS_THANKS) },
            { id: 'cord', label: 'Fetch the cord from Albero, then see her guard through', done: any(flag(QUEST.joined.id), CLEOFAS_THANKS) },
            { id: 'thanks', label: 'Take his thanks, inside the church in Albero', done: CLEOFAS_THANKS },
        ],
        pins: [
            person('cleofas_D01BZ04S01', flag(QUEST.joined.id)),
            person('cleofas_D06Z01S18', ON_THE_LEDGE),
            person('cleofas_D09BZ01S01', flag(QUEST.killed.id)),
            person('socorro_D04Z02S10', not(SHE_IS_AT_PEACE)),
        ],
    },
    {
        id: 'quest_jailed_ghost',
        title: 'Knots for your rosary',
        where: 'Low down in the Brotherhood of the Silent Sorrow: go in from the western end of the Mountains of the Endless Dusk',
        needsText: 'Six Knots of Rosary Rope: from Albero, Jondo, The Holy Line, Grievance Ascends, the Graveyard of the Peaks and the Mother of Mothers',
        reward: 'Room for one more rosary bead with each knot, up to eight',
        done: flag(QUEST.knots.id),
        revealWhen: met('jailed_ghost'),
        pins: [person('jailed_ghost_D17Z01S09')],
    },
    {
        id: 'quest_diosdado',
        title: 'The noise in the library',
        where: 'Library of the Negated Words, at the top of the shaft down to The Sleeping Canvases',
        reward: 'A rosary bead that makes you walk faster',
        done: has('RB203'),
        revealWhen: met('diosdado'),
        steps: [
            { id: 'quiet', label: 'Strike the ghost that bangs on the wall, and go into the room it opens', done: any(flag(QUEST.quiet.id), has('RB203')) },
            { id: 'bead', label: 'Come out again: the keeper waits outside with the bead', done: has('RB203') },
        ],
        pins: [person('diosdado_D05Z01S11', flag(QUEST.quiet.id))],
    },
    {
        id: 'quest_miriam',
        title: 'Miriam’s mirror',
        where: 'All the Tears of the Sea, off the Mother of Mothers',
        needsText: 'The shard at the end of each of five portals: beside her, in the Library of the Negated Words, in Grievance Ascends, in the convent on the peaks and on the Archcathedral Rooftops',
        reward: 'A prayer that calls her to strike beside you',
        detail: 'The portals are all jumping, and no fighting. They don’t count towards finishing the game.',
        done: any(flag(QUEST.portals.id), has('PR201')),
        revealWhen: met('miriam'),
        steps: [
            { id: 'first', label: 'Run the first course, in the portal beside her', done: any(flag(QUEST.portal.id), flag(QUEST.portals.id), has('PR201')) },
            { id: 'rest', label: 'Run the other four, and go back to her', done: any(flag(QUEST.portals.id), has('PR201')) },
        ],
        pins: [person('miriam_D04Z04S02', not(flag(QUEST.portal.id))), person('miriam_D04Z04S01')],
    },
    {
        id: 'quest_eyes',
        title: 'Two golden eyes',
        where: 'A hidden door in the Library of the Negated Words, which its keeper opens for a wooden key',
        needsText: 'Both eyes: one under the Ossuary in Albero, whose keeper opens the way for thirty bones; one in Mourning and Havoc, past the Echoes of Salt',
        reward: 'The sword heart that leads to another ending',
        detail: 'The key is from the guard of the bridge to the Mother of Mothers, if he let you by without a fight. Wear the heart when you fight the last guard of the Archcathedral Rooftops: once that fight is won it is too late.',
        done: has('HE201'),
        /* either eye can be won before the face that lost it is found */
        revealWhen: any(met('fourth_visage'), beaten('isidora'), beaten('sierpes'), has('HE201')),
        steps: [
            { id: 'bones', label: 'Win the eye under the Ossuary', done: any(beaten('isidora'), has('HE201')) },
            { id: 'sea', label: 'Win the eye in Mourning and Havoc', done: any(beaten('sierpes'), has('HE201')) },
            { id: 'face', label: 'Bring both to the golden face behind the hidden door', done: has('HE201') },
        ],
        pins: [
            person('undertaker_D01BZ06S01', not(beaten('isidora'))),
            fight('sierpes', not(beaten('sierpes'))),
            person('fourth_visage_D04Z03S02'),
        ],
    },
    {
        id: 'quest_jibrael',
        title: 'Jibrael’s horn',
        where: 'Four places in any order, then the Hall of the Dawning',
        needsText: 'A second pilgrimage: he isn’t there on the first',
        detail: 'Find him in each place and have him play. A tomb rises somewhere else: win the fight there. After the fourth, the Hall of the Dawning opens for the last.',
        done: beaten('laudes'),
        revealWhen: met('jibrael'),
        steps: [
            ...HORNS.map(({ boss, from, tomb }) => ({ id: boss, label: `${from}: the tomb rises in ${tomb}`, done: beaten(boss) })),
            { id: 'last', label: 'The Hall of the Dawning: win the last fight', done: beaten('laudes') },
        ],
        pins: [
            /* a tomb already risen comes before a horn not played */
            ...HORNS.map(({ mark, boss }) => fight(boss, both(flag(mark.id), not(beaten(boss))))),
            ...HORNS.map(({ mark, boss, stand }) => person(stand, both(not(flag(mark.id)), not(beaten(boss))))),
            fight('laudes'),
        ],
    },
];

const SPREAD: readonly Quest[] = [
    {
        id: 'free_cherubs',
        title: 'Free the Children of Moonlight',
        where: 'In cages all over Cvstodia: the Map has them',
        reward: [
            { count: FIRST_GIFT, text: 'A relic that saves you from a deadly fall' },
            { count: CHERUB_COUNTER.max, text: 'A prayer that calls seven of them to shoot for you' },
        ],
        detail: 'Both gifts are behind the painting in The Sleeping Canvases.',
        done: { counter: CHERUB_COUNTER.id, gte: CHERUB_COUNTER.max },
        /* the first one freed names them */
        revealWhen: { counter: CHERUB_COUNTER.id, gte: 1 },
        progress: { counter: CHERUB_COUNTER.id, target: CHERUB_COUNTER.max },
        pins: [person('jocinero_D05Z02S10', both({ counter: CHERUB_COUNTER.id, gte: FIRST_GIFT }, not(has('RE05'))))],
    },
    {
        id: 'find_bones',
        title: 'Bones for the Ossuary',
        where: 'All over Cvstodia: the Map has them. The Ossuary is under Albero, behind the wall on the right of the lowest floor of its hospice',
        reward: 'Tears as they add up; thirty handed over also open the way to a fight',
        detail: 'GameSlate counts the bones you have found, not those you have handed over.',
        done: { counter: 'bones', gte: BONES },
        revealWhen: any({ counter: 'bones', gte: 1 }, met('undertaker')),
        progress: { counter: 'bones', target: BONES },
        pins: [person('undertaker_D01BZ06S01')],
    },
];

const under = (section: string) => (quest: Quest): Mission => ({ ...quest, group: 'side', section });
export const QUESTS: readonly Mission[] = [
    ...SPREAD.map(under(SPREAD_SECTION)),
    ...FOR_PEOPLE.map(under(PEOPLE_SECTION)),
];

export const QUEST_SECTIONS: NonNullable<Catalogue['missionSections']> = [
    { section: SPREAD_SECTION, note: 'Count up as you find them, wherever you are.' },
    {
        section: PEOPLE_SECTION,
        note: 'Each opens once you have met them. A few people’s errands leave no mark in the save, so they aren’t here: see Characters in Reference.',
    },
];
