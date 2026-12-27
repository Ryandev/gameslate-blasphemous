import { need } from '../unity/need.js';

/*
 * The people of Cvstodia who stand in a room, and when. A room's scene holds a person's place
 * always; whether they are there is worked out by the scene as the room loads, from the save's
 * flags and what is held. What each scene asks was read there and is put here in our own words
 * (files.test.ts holds that every flag named here is one its scene asks for). Somebody who only
 * passes through, or fights there, isn't listed.
 */

/** What a room asks of the save. */
export interface Save {
    has(flag: string): boolean;
    /** a quest item in the bag now */
    holds(item: string): boolean;
    /** whether this is a New Game Plus */
    readonly isPlus: boolean;
}

export interface Person {
    readonly id: string;
    readonly name: string;
    readonly context: string;
    /** the flag the game sets once the player has talked to them; null where it keeps none */
    readonly met: string | null;
}

/** A person's place in one room. */
export interface Stand {
    readonly id: string;
    readonly person: Person;
    readonly room: string;
    /** the scene's own name for them */
    readonly object: string;
    /** what they do there, where it isn't the usual */
    readonly context?: string;
    /** whether they are there; left out for one who always is */
    readonly here?: (save: Save) => boolean;
}

type Where = Pick<Stand, 'room' | 'here' | 'context'>;
interface PersonSpec extends Omit<Person, 'id'> {
    readonly object: string;
    readonly stands: readonly Where[];
}

const noneOf = (flags: readonly string[]) => (s: Save) => !flags.some(f => s.has(f));

/* the penitent's pilgrimage: Deogracias waits by the door of each wound while it is carried */
const carrying = (wound: string, done: string) => (s: Save) => s.holds(wound) && !s.has(done);
const WOUNDS = ['QI38', 'QI39', 'QI40'];
const WOUND_BOSSES = ['D01Z06S01_BOSSDEAD', 'D02Z05S01_BOSSDEAD', 'D03Z04S01_BOSSDEAD'];

/* she waits before a fight until it is won, and not while she is at the player's side */
const beforeBoss = (room: string, bossDead: string): Where => ({
    room,
    here: noneOf(['VIRIDIANA_DEAD', 'VIRIDIANA_IS_HELPING', bossDead]),
});

const REDENTO_MOVED = [2, 3, 4, 5].map(n => `REDENTO_LOCATION_${n}`);
const redentoAt = (n: number) => (s: Save) =>
    s.has(`REDENTO_LOCATION_${n}`) && !s.has('REDENTO_DEAD');

/* he goes about once met, and leaves a place when he has woken the one who sleeps there */
const jibraelAt = (n: number, beaten: string) => (s: Save) =>
    s.isPlus &&
    s.has('SANTOS_FIRSTCONVERSATION_DONE') &&
    !s.has(`SANTOS_AMANECIDA_LOCATION${n}_ACTIVATED`) &&
    !s.has(beaten);

const isMiriamBack = (s: Save) =>
    s.has('MIRIAM_FIRSTENCOUNTER_DONE') && s.has('MIRIAM_CHALLENGE_1');

const PEOPLE_SPECS: Readonly<Record<string, PersonSpec>> = {
    deogracias: {
        name: 'Deogracias',
        context: 'The witness who tells the story of the Miracle.',
        met: null,
        object: 'Deosgracias',
        stands: [
            /* until his first scene is played the way through the game has a pin there, that says only that
             * somebody waits */
            { room: 'D01Z01S07', here: s => s.has('DEOSGRACIAS_CUTSCENE_PLAYED') && !WOUNDS.some(w => s.holds(w)) },
            { room: 'D01Z05S19', here: carrying('QI38', 'DEOSGRACIAS_ATTRITION_DONE') },
            { room: 'D03Z03S17', here: carrying('QI39', 'DEOSGRACIAS_CONTRITION_DONE') },
            { room: 'D02Z03S02', here: carrying('QI40', 'DEOSGRACIAS_COMPUNCTION_DONE') },
            {
                room: 'D08Z01S01',
                here: s =>
                    !WOUND_BOSSES.every(b => s.has(b)) ||
                    (s.isPlus &&
                        s.has('SANTOS_LAUDES_DEFEATED') &&
                        !s.has('DEOSGRACIAS_LAUDES_DONE')),
            },
            {
                room: 'D04Z01S01',
                here: s => s.has('D08Z01S01_BOSSDEAD') && !s.has('DEOSGRACIAS_BROTHERS_DONE'),
            },
            {
                room: 'D09Z01S05',
                here: s => s.has('D09Z01S03_BOSSDEAD') && !s.has('DEOSGRACIAS_QUIRCE_DONE'),
            },
            {
                room: 'D01Z01S01',
                here: s =>
                    s.isPlus &&
                    s.has('SANTOS_FIRSTCONVERSATION_DONE') &&
                    !s.has('DEOSGRACIAS_SANTOS_DONE'),
            },
            { room: 'D04Z03S01' },
            { room: 'D07Z01S03' },
        ],
    },
    tirso: {
        name: 'Tirso',
        context: 'Tends the sick of Albero. Takes what he can make medicine of.',
        met: 'TIRSO_FIRSTCONVERSATION_DONE',
        object: 'Tirso',
        stands: [{ room: 'D01Z02S02', here: noneOf(['TIRSO_TIRSO_DEAD']) }],
    },
    lvdovico: {
        name: 'Lvdovico',
        context: 'Speaks from a window in Albero. Takes the remains of the forgotten dead.',
        met: 'PENITENT_MET_LVDOVICO',
        object: 'Lvdovico',
        stands: [{ room: 'D01Z02S03' }],
    },
    undertaker: {
        name: 'The Undertaker',
        context: 'Keeps the Ossuary. Takes the bones you find.',
        met: 'UNDERTAKER_FIRST_CONVERSATION',
        object: 'Undertaker',
        stands: [{ room: 'D01BZ06S01' }],
    },
    candelaria: {
        name: 'Candelaria',
        context: 'A merchant. Sells for Tears of Atonement.',
        met: 'CANDELARIA_FIRST_CONVERSATION_DONE',
        object: 'Candelaria',
        stands: [{ room: 'D01BZ02S01' }, { room: 'D02BZ02S01' }, { room: 'D05BZ02S01' }],
    },
    nacimiento: {
        name: 'Nacimiento',
        context: 'Makes your Bile Flasks heal more, for quicksilver and Tears of Atonement.',
        met: 'NACIMIENTO_FIRST_CONVERSATION',
        object: 'Nacimiento',
        stands: [{ room: 'D01Z05S27', here: noneOf(['NACIMIENTO_DEAD']) }],
    },
    jailed_ghost: {
        name: 'The jailed ghost',
        context: 'Turns a Knot of Rosary Rope into room for one more bead.',
        met: 'JAILED_FIRSTCONVERSATION_DONE',
        object: 'Jailed Ghost',
        stands: [{ room: 'D17Z01S09', here: noneOf(['JAILED_QUEST_COMPLETED']) }],
    },
    gemino: {
        name: 'Gemino',
        context: 'Shut inside a metal statue out in the cold.',
        met: 'GEMINO_FIRST_CONVERSATION_DONE',
        object: 'Gemino',
        stands: [{ room: 'D02Z01S01', here: noneOf(['GEMINO_CAVE', 'GEMINO_TREE_ENDING']) }],
    },
    altasgracias: {
        name: 'Altasgracias',
        context: 'An egg of hair, with three plates for offerings before it.',
        met: null,
        object: 'Martyr Altasgracias',
        stands: [
            {
                room: 'D03Z03S10',
                here: s =>
                    !(
                        s.has('LOTL_1OFFERING_DONE') &&
                        (s.has('ALTASGRACIAS_EGG_BROKEN') || s.has('ALTASGRACIAS_LAST_REWARD'))
                    ),
            },
        ],
    },
    socorro: {
        name: 'Socorro',
        context: 'Suffers in the place of the condemned.',
        met: 'PENITENT_MET_CLEOFAS',
        object: 'Socorro',
        stands: [{ room: 'D04Z02S10', here: noneOf(['SOCORRO_STATE_KILLED', 'SOCORRO_STATE_GONE']) }],
    },
    cleofas: {
        name: 'Cleofas',
        context: 'A brother who left the Order of the True Burial.',
        met: 'PENITENT_MET_CLEOFAS',
        object: 'Cleofas',
        stands: [
            {
                room: 'D04Z02S10',
                here: noneOf(['CLEOFAS_QUEST_FINISHED', 'SOCORRO_STATE_KILLED', 'SOCORRO_STATE_GONE']),
            },
            {
                room: 'D01BZ04S01',
                here: s => s.has('CLEOFAS_JOINED_ORDER') && !s.has('CLEOFAS_QUEST_FINISHED'),
            },
            {
                room: 'D09BZ01S01',
                here: s =>
                    s.has('SOCORRO_STATE_KILLED') &&
                    noneOf(['CLEOFAS_CORRUPTED_PATH', 'CLEOFAS_QUEST_FINISHED'])(s),
            },
            {
                room: 'D06Z01S18',
                here: s =>
                    (s.has('CLEOFAS_BURYING') || s.has('CLEOFAS_CORRUPTED_PATH')) &&
                    noneOf(['CLEOFAS_DEAD', 'CLEOFAS_SUICIDAL', 'CLEOFAS_QUEST_FINISHED'])(s),
            },
        ],
    },
    diosdado: {
        name: 'Diosdado',
        context: 'The keeper of the library’s keys.',
        met: 'SERENO_FIRSTCONVERSATION_DONE',
        object: 'Sereno',
        stands: [
            { room: 'D05Z01S03', here: noneOf(['SERENO_REWARD_READY']) },
            { room: 'D05Z01S11', here: s => s.has('SERENO_REWARD_READY') },
        ],
    },
    viridiana: {
        name: 'Viridiana',
        context: 'Offers to heal you in the fight ahead.',
        met: 'VIRIDIANA_FIRSTCONVERSATION_DONE',
        object: 'Viridiana',
        stands: [
            beforeBoss('D01Z04S12', 'D01Z06S01_BOSSDEAD'),
            beforeBoss('D02Z03S09', 'D02Z05S01_BOSSDEAD'),
            beforeBoss('D03Z03S11', 'D03Z04S01_BOSSDEAD'),
            beforeBoss('D04Z02S21', 'D04Z04S01_BOSSDEAD'),
            beforeBoss('D05Z02S06', 'D05Z01S13_BOSSDEAD'),
            {
                room: 'D07Z01S01',
                context: 'Can’t come any further, but has a prayer for you.',
                here: noneOf(['VIRIDIANA_DEAD']),
            },
        ],
    },
    redento: {
        name: 'Redento',
        context: 'A pilgrim bent to the ground, who needs his way cleared.',
        met: 'REDENTO_FIRSTCONVERSATION_DONE',
        object: 'Redento',
        stands: [
            { room: 'D03Z01S03', here: noneOf(['REDENTO_DEAD', ...REDENTO_MOVED]) },
            { room: 'D17Z01S04', here: redentoAt(2) },
            { room: 'D01Z03S06', here: redentoAt(3) },
            { room: 'D04Z01S04', here: redentoAt(4) },
            {
                room: 'D04Z02S20',
                here: s => redentoAt(5)(s) && !s.has('REDENTO_STATUE_DISCOVERED'),
            },
        ],
    },
    jocinero: {
        name: 'Jocinero',
        context: 'The painting leads to him. Rewards you for freeing Children of Moonlight.',
        met: null,
        object: 'ACT_MoonchildPortrait',
        stands: [{ room: 'D05Z02S10' }],
    },
    fourth_visage: {
        name: 'The Fourth Visage',
        context: 'A golden face that waits for its eyes.',
        met: 'ABNEGATION_FIRST_CONVERSATION',
        object: 'FourthVisage',
        stands: [{ room: 'D04Z03S02' }],
    },
    miriam: {
        name: 'Miriam',
        context: 'A traveller from another world. Asks for the shards of her mirror.',
        met: 'MIRIAM_FIRSTENCOUNTER_DONE',
        object: 'Miriam',
        stands: [
            {
                room: 'D04Z04S02',
                here: s => !isMiriamBack(s) && !s.has('MIRIAM__QUEST_COMPLETED'),
            },
            {
                room: 'D04Z04S01',
                here: s => isMiriamBack(s) && !s.has('MIRIAM__QUEST_COMPLETED'),
            },
        ],
    },
    esdras: {
        name: 'Esdras',
        context: 'Come to the chapel of the Brotherhood.',
        met: null,
        object: 'EsdrasNPC',
        stands: [{ room: 'D17Z01S15', here: s => s.has('ESDRAS_CHAPEL') }],
    },
    crisanta: {
        name: 'Crisanta',
        context: 'Come to the chapel of the Brotherhood.',
        met: null,
        object: 'CrisantaNPC',
        stands: [
            {
                room: 'D17Z01S15',
                here: s => s.has('CRISANTA_LIBERATED') || s.has('D06Z01S25_BOSSDEAD'),
            },
        ],
    },
    jibrael: {
        name: 'Jibrael',
        context: 'Carries the horn that wakes the Amanecidas.',
        met: 'SANTOS_FIRSTCONVERSATION_DONE',
        object: 'Santos',
        stands: [
            {
                room: 'D01BZ07S01',
                here: s => s.isPlus && !s.has('SANTOS_FIRSTCONVERSATION_DONE'),
            },
            { room: 'D20Z01S05', here: jibraelAt(1, 'SANTOS_AMANECIDA_AXE_DEFEATED') },
            { room: 'D02Z03S23', here: jibraelAt(2, 'SANTOS_AMANECIDA_BOW_DEFEATED') },
            { room: 'D06Z01S18', here: jibraelAt(3, 'SANTOS_AMANECIDA_FACCATA_DEFEATED') },
            { room: 'D09BZ01S01', here: jibraelAt(4, 'SANTOS_AMANECIDA_LANCE_DEFEATED') },
            {
                room: 'D08Z03S01',
                here: s =>
                    s.isPlus && s.has('SANTOS_LAUDES_DEFEATED') && !s.has('SANTOS_DEAD'),
            },
        ],
    },
};

const built = Object.entries(PEOPLE_SPECS).map(([id, { stands, object, ...rest }]) => {
    const person: Person = { id, ...rest };
    return {
        person,
        stands: stands.map(
            (where): Stand => ({ ...where, id: `${id}_${where.room}`, person, object }),
        ),
    };
});

export const PEOPLE: readonly Person[] = built.map(b => b.person);
export const STANDS: readonly Stand[] = built.flatMap(b => b.stands);

/** The pack's flag for having talked to somebody. */
export const metFlag = (person: string): string => `met_${person}`;

const BY_ID = new Map(STANDS.map(s => [s.id, s]));
export const standOf = (id: string): Stand => need(BY_ID.get(id), () => `nobody is ${id}`);
