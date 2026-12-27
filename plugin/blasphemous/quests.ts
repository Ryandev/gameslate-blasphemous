import type { Catalogue, Condition } from '@gameslate/sdk';
import { arenaOf } from './bosses.js';
import { isPlaceCovered, isThingCovered } from './covered.js';
import { CHERUB_COUNTER } from './cherubs.js';
import { foundFlag } from './found-flag.js';
import { LOCATION_ID } from './game-id.js';
import { metFlag, standOf } from './people.js';
import { QUEST, type Gift } from './quest-marks.js';
import { SCENES, TOMB_CELL } from './step-places.js';
import { PAST_THE_LAST_GUARD, STORY } from './story.js';

/*
 * Side Quests: what the people of Cvstodia want, and what is spread all over it. A row opens once its
 * person is met, and ticks by the gift that ends it (the game marks a relic, a prayer or a bead as found for good)
 * or by the mark their own room asks for. No step rests on a quest item, whose mark goes with it when it is given.
 * Somebody whose errand leaves neither has no row; Reference has them. What is where, and which id is which gift, was
 * checked at public sources; the words are ours, in an order of our own. None names somebody whom another row or Reference may still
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
/* A row that takes another's place asks a covered bit, which is there while nothing can be read: of the two, one
 * always is. */
const isWon = (boss: string): Condition => not(isThingCovered(`boss_${boss}`));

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

/* the door to the face, opened: she has been met behind it, or there is the key for it */
const DOOR_OPENS = any(flag(QUEST.key.id), met('fourth_visage'), has('HE201'));
/* either eye can be won before the face that lost it is found */
const EYES_KNOWN = any(met('fourth_visage'), beaten('isidora'), beaten('sierpes'), has('HE201'));
/* the guard counts as beaten too when he lets the player by; only then is he in the chapel afterwards */
const KEY_LOST = both(isWon('esdras'), both(EYES_KNOWN, not(any(flag(STORY.chapel.id), DOOR_OPENS))));
const HEART_LOST = both(isWon('crisanta'), both(EYES_KNOWN, not(any(KEY_LOST, has('HE201')))));

/* How it went with Gemino: he had the oil and is gone from the tree, or he was left too long. A row each, as
 * what one says would be wrong in the others. */
const HE_IS_LOST = not(isThingCovered(QUEST.tree.id));
const HE_LEFT = both(isThingCovered(QUEST.tree.id), any(not(isThingCovered(QUEST.cave.id)), not(isThingCovered('RB10'))));
const HE_WAITS = { all: [QUEST.tree.id, QUEST.cave.id, 'RB10'].map(isThingCovered) };
const TOMB_SEEN = not(isPlaceCovered(TOMB_CELL));

const freed = (gte: number): Condition => ({ counter: CHERUB_COUNTER.id, gte });
const FIRST_GIFT = 20;
const BONES = 44;

const HORNS = [
    { mark: QUEST.horn1, stand: 'jibrael_D20Z01S05', boss: 'amanecida1', from: 'Echoes of Salt', tomb: 'the Mountains of the Endless Dusk, above Jondo' },
    { mark: QUEST.horn2, stand: 'jibrael_D02Z03S23', boss: 'amanecida2', from: 'The convent on the peaks', tomb: 'the Graveyard of the Peaks' },
    { mark: QUEST.horn3, stand: 'jibrael_D06Z01S18', boss: 'amanecida3', from: 'The Archcathedral Rooftops', tomb: 'the Patio of the Silent Steps' },
    { mark: QUEST.horn4, stand: 'jibrael_D09BZ01S01', boss: 'amanecida4', from: 'The Wall of the Holy Prohibitions', tomb: 'the same region, near its entrance' },
] as const;

type Quest = Omit<Mission, 'group' | 'section'>;

const GEMINO = { title: 'Gemino’s last wish', done: has('PR04'), revealWhen: met('gemino') };
/* it can go wrong in two ways, and the row says which */
const EYES = {
    title: 'Two golden eyes',
    where: 'A hidden door in the Library of the Negated Words, which its keeper opens for a wooden key',
    done: has('HE201'),
    revealWhen: EYES_KNOWN,
};
const AGAIN = 'It is over for this pilgrimage; the next, after an ending, is another chance.';

const FOR_PEOPLE: readonly Quest[] = [
    {
        id: 'quest_viridiana',
        title: 'Viridiana’s prayer',
        where: 'In the room before each of five boss fights, then in the last region',
        needsText: 'Say yes to her three times. If it was fewer, look for her in the last region',
        reward: 'A prayer that puts two turning shields round you',
        detail: 'Each yes makes her older, whether you needed her or not. Three is the most she can bear, so choose your fights.',
        done: has('PR08'),
        revealWhen: met('viridiana'),
        pins: [
            person('viridiana_D01Z04S12', not(beaten('piety'))),
            person('viridiana_D03Z03S11', not(beaten('anguish'))),
            person('viridiana_D02Z03S09', not(beaten('burntface'))),
            person('viridiana_D04Z02S21', not(beaten('bejeweled'))),
            person('viridiana_D05Z02S06', not(beaten('blindbaby'))),
            /* the last region is named to nobody before its door is open */
            person('viridiana_D07Z01S01', PAST_THE_LAST_GUARD),
        ],
    },
    {
        id: 'quest_lvdovico',
        title: 'Lvdovico’s forgotten dead',
        where: 'The hatch in the wall of Albero’s church',
        needsText: 'Three remains of one woman, Tentudía. Where Olive Trees Wither has one, below the way to the graveyard; the graveyard itself another, high up in the east; and the Wasteland of the Buried Churches the third, under the road to Mercy Dreams',
        reward: 'A prayer that stands a pillar of light round you, once he has all three. Before that, some Tears each time',
        detail: 'Two of them need relics: in the wasteland the one that makes blood bear your weight, and in the graveyard that one and the one that grows roots from walls.',
        done: has('PR03'),
        revealWhen: met('lvdovico'),
        pins: [person('lvdovico_D01Z02S03')],
    },
    {
        ...GEMINO,
        id: 'quest_gemino',
        where: 'Where Olive Trees Wither',
        needsText: 'The thimble he gives you, filled with hot oil from the cup past the boss of the convent on the peaks',
        reward: 'A rosary bead, then a prayer',
        detail: 'Bring the oil straight back. Beat any other boss first, and he is past saving.',
        when: HE_WAITS,
        pins: [person('gemino_D02Z01S01')],
    },
    {
        ...GEMINO,
        id: 'quest_gemino_left',
        where: 'A cave west of his tree',
        reward: 'A prayer',
        when: HE_LEFT,
        steps: [
            { id: 'bead', label: 'Take the rosary bead by his tree', done: any(has('RB10'), has('PR04')) },
            { id: 'tomb', label: 'Lay his dried flowers in a tomb: he has them in the cave, and its last wall breaks', done: has('PR04') },
        ],
        pins: [to(SCENES.tomb, TOMB_SEEN), to(SCENES.tombWall)],
    },
    {
        ...GEMINO,
        id: 'quest_gemino_lost',
        where: 'His tree, then a tomb under the cave west of it',
        needsText: 'The relic that lets you live through a deadly fall, to get into the tomb',
        reward: 'A rosary bead and a prayer',
        detail: 'The oil came too late for him, but what he leaves is still yours.',
        when: HE_IS_LOST,
        steps: [
            { id: 'bead', label: 'Take the rosary bead and the dried flowers at the foot of his tree', done: any(has('RB10'), has('PR04')) },
            { id: 'tomb', label: 'Drop into the pit west of the tree, and lay the flowers in the tomb at its far end', done: has('PR04') },
        ],
        pins: [to(SCENES.tomb, TOMB_SEEN)],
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
            { id: 'statue', label: 'Mother of Mothers: the relic is in a room behind the statue, which opens only while you wear all three of his beads', done: RELIC_OF_THE_STATUE },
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
        needsText: 'Three gifts: a black veil, from behind a lever’s gate in the Desecrated Cistern; melted gold coins, from high up in Grievance Ascends itself; and a bride’s ribbon, 800 Tears in the shop of the Graveyard of the Peaks',
        reward: 'A relic that grows roots out of walls, for you to climb',
        detail: 'Afterwards, look in the empty shell for a rosary bead. The coins need the relic that makes blood bear your weight.',
        done: EGG_GONE,
        /* the save has no mark of seeing her; a gift left is the first one */
        revealWhen: flag('story_offering'),
        steps: [
            { id: 'gift', label: 'Leave the first gift on a plate', done: any(flag('story_offering'), EGG_GONE) },
            { id: 'egg', label: 'With all three on their plates the egg is yours. It hatches in the split tree above the way down to Jondo, while you are elsewhere; what comes out belongs in Albero’s fountain', done: EGG_GONE },
        ],
        pins: [person('altasgracias_D03Z03S10', not(any({ has: 'QI13' }, { has: 'QI14' })))],
    },
    {
        id: 'quest_socorro',
        title: 'Socorro’s pain',
        where: 'Mother of Mothers, then the Archcathedral Rooftops, then Albero',
        needsText: 'Three Marks of Refuge, each from a soldier in a closed fight on the Archcathedral Rooftops; or your sword',
        reward: 'A prayer that keeps you from all harm for eight seconds',
        detail: 'Her guard ends up on the edge of the rooftops, and jumps if you talk to him without a cord. The church in Albero gives you one, once it has heard about him from you. Used the sword? Then he is in a locked cell of the Wall of the Holy Prohibitions first: he needs the cord there, and the three Marks after it. And if he did jump, his body has the prayer, far down in the Patio of the Silent Steps.',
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
        needsText: 'Six Knots of Rosary Rope: one each in The Holy Line, Albero, the Graveyard of the Peaks, Jondo, Grievance Ascends and the Mother of Mothers',
        reward: 'Room for one more rosary bead with each knot, up to eight',
        done: flag(QUEST.knots.id),
        revealWhen: met('jailed_ghost'),
        pins: [person('jailed_ghost_D17Z01S09')],
    },
    {
        id: 'quest_diosdado',
        title: 'The noise in the library',
        where: 'Library of the Negated Words, over the way down to The Sleeping Canvases',
        reward: 'A rosary bead that makes you walk faster',
        done: has('RB203'),
        revealWhen: met('diosdado'),
        steps: [
            { id: 'quiet', label: 'Hit whoever is knocking there: a wall gives way. Look inside', done: any(flag(QUEST.quiet.id), has('RB203')) },
            { id: 'bead', label: 'Leave again: he has come to the door with your bead', done: has('RB203') },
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
        ...EYES,
        id: 'quest_eyes',
        when: not(any(KEY_LOST, HEART_LOST)),
        needsText: 'Both eyes: one under the Ossuary in Albero, whose keeper opens the way for thirty bones; one in Mourning and Havoc, past the Echoes of Salt',
        reward: 'The sword heart that leads to another ending',
        detail: 'The guard of the bridge to the Mother of Mothers has the key, and gives it only if you never fought him: he lets you by if you carry the scapular from The Resting Place of the Sister. Beat him instead, and the door stays shut for this pilgrimage. Wear the heart when you fight the last guard of the Archcathedral Rooftops: once that fight is won it is too late.',
        steps: [
            { id: 'bones', label: 'Win the eye under the Ossuary', done: any(beaten('isidora'), has('HE201')) },
            { id: 'sea', label: 'Win the eye in Mourning and Havoc', done: any(beaten('sierpes'), has('HE201')) },
            { id: 'key', label: 'Get past the bridge’s guard without a fight. Later he has the key for you, in the chapel of the Brotherhood of the Silent Sorrow', done: DOOR_OPENS },
            { id: 'face', label: 'Bring both to the golden face behind the hidden door', done: has('HE201') },
        ],
        pins: [
            person('undertaker_D01BZ06S01', not(beaten('isidora'))),
            fight('sierpes', not(beaten('sierpes'))),
            person('esdras_D17Z01S15', both(flag(STORY.chapel.id), not(DOOR_OPENS))),
            person('fourth_visage_D04Z03S02', DOOR_OPENS),
        ],
    },
    {
        ...EYES,
        id: 'quest_eyes_no_key',
        detail: `The door will stay shut: you fought the guard of the bridge to the Mother of Mothers, and he gives the key only to someone he let by. ${AGAIN}`,
        failed: KEY_LOST,
        when: KEY_LOST,
    },
    {
        ...EYES,
        id: 'quest_eyes_no_heart',
        detail: `The sword heart was for the fight with the last guard of the Archcathedral Rooftops, and you have won that without it. ${AGAIN}`,
        failed: HEART_LOST,
        when: HEART_LOST,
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
        detail: 'Both gifts are behind the painting in The Sleeping Canvases. This stays open until you have fetched the second.',
        done: has('PR05'),
        /* the first one freed names them */
        revealWhen: any(freed(1), has('PR05')),
        progress: { counter: CHERUB_COUNTER.id, target: CHERUB_COUNTER.max },
        pins: [person('jocinero_D05Z02S10', any(both(freed(FIRST_GIFT), not(has('RE05'))), both(freed(CHERUB_COUNTER.max), not(has('PR05')))))],
    },
    {
        id: 'find_bones',
        title: 'Bones for the Ossuary',
        where: 'All over Cvstodia: the Map has them. For the Ossuary, go to the bottom of Albero’s hospice and hit the right-hand wall',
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
