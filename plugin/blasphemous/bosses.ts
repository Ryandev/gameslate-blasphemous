import type { Catalogue } from '@gameslate/sdk';
import { need } from '../unity/need.js';
import type { GameNames } from './names.js';

/*
 * The bosses the save records as beaten: each by the flag the game sets when its fight ends. Which
 * flag is whose was read from the fights' own scenes (files.test.ts holds it): a flag is named after a room the
 * fight has since left. The two last fights share one flag, so they are not listed.
 * Their names are the game's, built from the player's files as the missions' labels.
 */

export interface Boss {
    readonly id: string;
    readonly flag: string;
    /** the game's own term for its name, `Bosses/<term>_NAME` */
    readonly term: string;
    /** one of those the game counts to its completion; else one off the main way */
    readonly isMain: boolean;
    /** the game's id for them in their fight; null for the five sisters, who share one */
    readonly kind: string | null;
}

const boss = (
    term: string,
    flag: string,
    isMain: boolean,
    kind: string | null = null,
): Boss => ({
    id: `boss_${term.toLowerCase()}`,
    flag,
    term,
    isMain,
    kind,
});

export const BOSSES: readonly Boss[] = [
    boss('ELDERBROTHER', 'D17Z01_BOSSDEAD', true, 'BS13'),
    boss('PIETY', 'D01Z06S01_BOSSDEAD', true, 'BS01'),
    boss('BURNTFACE', 'D02Z05S01_BOSSDEAD', true, 'BS03'),
    boss('ANGUISH', 'D03Z04S01_BOSSDEAD', true, 'BS04'),
    boss('ESDRAS', 'D08Z01S01_BOSSDEAD', true, 'BS12'),
    boss('BEJEWELED', 'D04Z04S01_BOSSDEAD', true, 'BS05'),
    boss('BLINDBABY', 'D05Z01S13_BOSSDEAD', true, 'BS06'),
    boss('QUIRCE', 'D09Z01S03_BOSSDEAD', true, 'BS14'),
    boss('CRISANTA', 'D06Z01S25_BOSSDEAD', true, 'BS16'),
    boss('ISIDORA', 'D01BZ08S01_BOSSDEAD', false, 'BS201'),
    boss('SIERPES', 'D20Z02S08_BOSSDEAD', false, 'BS202'),
    boss('AMANECIDA1', 'SANTOS_AMANECIDA_AXE_DEFEATED', false),
    boss('AMANECIDA2', 'SANTOS_AMANECIDA_BOW_DEFEATED', false),
    boss('AMANECIDA3', 'SANTOS_AMANECIDA_FACCATA_DEFEATED', false),
    boss('AMANECIDA4', 'SANTOS_AMANECIDA_LANCE_DEFEATED', false),
    boss('LAUDES', 'SANTOS_LAUDES_DEFEATED', false),
];

const BY_FLAG = new Map(BOSSES.map(b => [b.flag, b.id]));
/** The boss a set flag says is beaten; null for any other flag. */
export const bossOfFlag = (flag: string): string | null => BY_FLAG.get(flag) ?? null;

/** Their names, by mission. */
export const bossLabels = (names: Pick<GameNames, 'boss'>): Record<string, string> =>
    Object.fromEntries(BOSSES.map(({ id, term }) => [id, names.boss(term)]));

export const BOSS_MISSIONS: Catalogue['missions'] = BOSSES.map(({ id, isMain }, i) => ({
    id,
    title: `Boss ${i + 1}`,
    group: isMain ? ('main' as const) : ('side' as const),
    section: isMain ? 'Bosses' : 'Other bosses',
    done: { flag: id },
    /* its name would say who waits */
    revealWhen: { flag: id },
}));

/** Where a boss is fought: a room whose scene has something that stands in the fight's own ground. */
export interface Arena {
    readonly id: string;
    readonly room: string;
    /** the scene's own name for it */
    readonly object: string;
    readonly boss: Boss;
    /** the flag that says the fight can come about, where it can't from the start */
    readonly opens?: string;
}

const arena = (term: string, room: string, object: string): Arena => {
    const fought = need(BOSSES.find(b => b.term === term), () => `no boss is ${term}`);
    return { id: `arena_${fought.id}`, room, object, boss: fought };
};

const TOMB = 'ACT_AMANECIDAS_TOMB';

/* Isidora's place is known, but no door on the map leads straight to it (world.ts leaves it unplaced).
 * The four sisters' tombs each rise in a room of their own, and each tomb's script has its number, by which
 * it asks whether it has risen and looks for one sister's flag. */
export const ARENAS: readonly Arena[] = [
    arena('ELDERBROTHER', 'D17Z01S11', 'BossFight'),
    arena('PIETY', 'D01Z04S18', 'PietyMonster'),
    arena('BURNTFACE', 'D02Z03S20', 'BossFight'),
    arena('ANGUISH', 'D03BZ01S01', 'BossFight'),
    arena('ESDRAS', 'D08Z01S01', 'BossFight'),
    arena('BEJEWELED', 'D04Z02S22', 'BejeweledBeamsManager'),
    arena('BLINDBABY', 'D05Z02S14', 'BossFight'),
    arena('QUIRCE', 'D09Z01S03', 'QuirceBossFightConfig'),
    arena('CRISANTA', 'D06Z01S25', 'BossFight'),
    arena('ISIDORA', 'D01BZ08S01', 'BossManager'),
    arena('SIERPES', 'D20Z02S08', 'BossManager'),
    { ...arena('AMANECIDA1', 'D03Z01S03', TOMB), opens: 'SANTOS_AMANECIDA_LOCATION1_ACTIVATED' },
    { ...arena('AMANECIDA2', 'D02Z02S14', TOMB), opens: 'SANTOS_AMANECIDA_LOCATION2_ACTIVATED' },
    { ...arena('AMANECIDA3', 'D04Z01S04', TOMB), opens: 'SANTOS_AMANECIDA_LOCATION3_ACTIVATED' },
    { ...arena('AMANECIDA4', 'D09Z01S01', TOMB), opens: 'SANTOS_AMANECIDA_LOCATION4_ACTIVATED' },
    { ...arena('LAUDES', 'D08Z03S03', 'LaudesBossTrigger'), opens: 'SANTOS_LAUDES_ACTIVATED' },
];
const ARENA_BY_ID = new Map(ARENAS.map(a => [a.id, a]));
export const arenaOf = (id: string): Arena => need(ARENA_BY_ID.get(id), () => `no arena is ${id}`);
