import { need } from '../unity/need.js';

/*
 * The places that make the penitent stronger, or carry them across the land: each stands in its
 * room from the start, and all but the fonts for flasks and the portals say in the save that they
 * were used (a confessor, that its trial is over), by the flag their own scene sets (files.test.ts holds it).
 */

interface ShrineKind {
    readonly label: string;
    readonly context: string;
    /** the scene's own name for it */
    readonly object: string;
}

const KINDS = {
    lady: {
        label: 'Lady of the Six Sorrows',
        context: 'Gives you more health, once.',
        object: 'DaggerLady',
    },
    fervour: {
        label: 'Fervour font',
        context: 'Gives you more fervour, once.',
        object: 'ACT_BAPTISMAL_FONT',
    },
    altar: {
        label: 'Mea Culpa altar',
        context: 'Makes your sword stronger, once, and teaches it new moves for Tears of Atonement.',
        object: 'ACT_MeaCulpaAltar',
    },
    flask: {
        label: 'Bile font',
        context: 'Turns an Empty Bile Vessel into one more Bile Flask, for Tears of Atonement.',
        object: 'Flask Font',
    },
    confessor: {
        label: 'Confessor statue',
        context: 'Takes away your guilt, for Tears of Atonement. Broken, it opens onto a trial.',
        object: 'ACT_ConfessorStatue',
    },
    portal: {
        label: 'Portal',
        context: 'Carries you to any other portal you have found.',
        object: 'ACT_Teleport',
    },
} as const satisfies Record<string, ShrineKind>;
type KindId = keyof typeof KINDS;

export interface Shrine extends ShrineKind {
    readonly id: string;
    readonly room: string;
    /** the flag the game sets once it is used */
    readonly flag: string | null;
}

const shrine = (kind: KindId, room: string, flag: string | null = null): Shrine => ({
    ...KINDS[kind],
    id: `${kind}_${room}`,
    room,
    flag,
});
const lady = (room: string, n: number) => shrine('lady', room, `DAGGER_ENCOUNTER_${n}_DONE`);
const fervour = (room: string, n: number) => shrine('fervour', room, `BAPTISMAL_0${n}_USED`);
const altar = (room: string, n: number) => shrine('altar', room, `SWORD_UPGRADED_MC0${n}`);
const confessor = (room: string, n: number) =>
    shrine('confessor', room, `CONFESSOR_${n}_ARENACOMPLETED`);

export const SHRINES: readonly Shrine[] = [
    lady('D01Z05S22', 1),
    lady('D02Z03S15', 2),
    lady('D02Z02S12', 3),
    lady('D01Z05S26', 4),
    lady('D06Z01S24', 5),
    lady('D05Z01S14', 6),
    fervour('D02Z02S10', 1),
    fervour('D03Z03S13', 2),
    fervour('D04Z02S14', 3),
    fervour('D05Z01S19', 4),
    fervour('D01Z05S07', 5),
    fervour('D09Z01S12', 6),
    altar('D17Z01S08', 1),
    altar('D01Z02S06', 2),
    altar('D02Z03S13', 3),
    altar('D04Z02S12', 4),
    altar('D05Z01S13', 5),
    altar('D06Z01S11', 6),
    altar('D01Z05S24', 7),
    ...['D01Z05S18', 'D02Z02S09', 'D03Z02S14', 'D03Z03S03', 'D04Z02S13', 'D05Z01S12', 'D20Z01S08'].map(
        room => shrine('flask', room),
    ),
    confessor('D01Z04S17', 1),
    confessor('D02Z02S06', 2),
    confessor('D03Z03S14', 3),
    confessor('D17Z01S12', 4),
    confessor('D04Z02S17', 5),
    confessor('D05Z01S17', 6),
    confessor('D09Z01S13', 7),
    ...[
        'D01Z02S07',
        'D01Z04S02',
        'D02Z03S22',
        'D03Z03S18',
        'D04Z02S25',
        'D05Z01S16',
        'D06Z01S05',
        'D08Z02S02',
        'D17Z01S06',
        'D20Z01S12',
    ].map(room => shrine('portal', room)),
];

const BY_ID = new Map(SHRINES.map(s => [s.id, s]));
export const shrineOf = (id: string): Shrine => need(BY_ID.get(id), () => `no shrine is ${id}`);

const BY_FLAG = new Map(SHRINES.flatMap(s => (s.flag === null ? [] : [[s.flag, s.id] as const])));
/** The shrine a set flag says was used; null for any other flag. */
export const shrineOfFlag = (flag: string): string | null => BY_FLAG.get(flag) ?? null;
