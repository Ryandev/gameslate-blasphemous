import type { Catalogue } from '@gameslate/sdk';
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
}

const boss = (term: string, flag: string, isMain: boolean): Boss => ({
    id: `boss_${term.toLowerCase()}`,
    flag,
    term,
    isMain,
});

export const BOSSES: readonly Boss[] = [
    boss('ELDERBROTHER', 'D17Z01_BOSSDEAD', true),
    boss('PIETY', 'D01Z06S01_BOSSDEAD', true),
    boss('BURNTFACE', 'D02Z05S01_BOSSDEAD', true),
    boss('ANGUISH', 'D03Z04S01_BOSSDEAD', true),
    boss('ESDRAS', 'D08Z01S01_BOSSDEAD', true),
    boss('BEJEWELED', 'D04Z04S01_BOSSDEAD', true),
    boss('BLINDBABY', 'D05Z01S13_BOSSDEAD', true),
    boss('QUIRCE', 'D09Z01S03_BOSSDEAD', true),
    boss('CRISANTA', 'D06Z01S25_BOSSDEAD', true),
    boss('ISIDORA', 'D01BZ08S01_BOSSDEAD', false),
    boss('SIERPES', 'D20Z02S08_BOSSDEAD', false),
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
