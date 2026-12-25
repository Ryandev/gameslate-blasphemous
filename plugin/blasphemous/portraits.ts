import { need } from '../unity/need.js';
import type { SpriteIcon } from './sprite-icons.js';

/*
 * The pictures of the people and the bosses in Reference: a sprite each of theirs, as they stand.
 * Lvdovico is never seen, so his is the window he speaks from; the four sisters look alike but for
 * their colours, so each has the weapon she is known by.
 */

const portrait = (
    id: string,
    sprite: string,
    scene: string | null = null,
    sheet?: string,
): SpriteIcon => ({
    icon: `portrait_${id}`,
    sprite,
    scene,
    ...(sheet === undefined ? {} : { sheet }),
});

export const PORTRAITS: readonly SpriteIcon[] = [
    portrait('penitent', 'penintent_idle_anim_0'),
    portrait('deogracias', 'Deosgracias_idle_0', 'D01Z01S01_LOGIC'),
    portrait('tirso', 'woundKisser7_0', 'D01Z02S02_LOGIC', 'woundKisser_tirso'),
    portrait('lvdovico', 'village-sprite-sheet_21', 'D01Z02S03_LOGIC'),
    portrait('undertaker', 'undertaker_nosand_idle_0', 'D01BZ06S01_LOGIC'),
    portrait('candelaria', 'ladrona_death_anim_0', 'D01BZ02S01_LOGIC'),
    portrait('nacimiento', 'nacimientoIdle_0', 'D01Z05S27_LOGIC'),
    portrait('jailed_ghost', 'soledad-idle-anim_0', 'D17Z01S09_LOGIC'),
    portrait('gemino', 'Gemino_idle_state1_0', 'D02Z01S01_LOGIC'),
    portrait('altasgracias', 'altasGracias_idle_egg_0', 'D03Z03S10_LOGIC'),
    portrait('socorro', 'socorro_idle_0', 'D04Z02S10_LOGIC'),
    portrait('cleofas', 'cleofas_idle_0', 'D01BZ04S01_LOGIC'),
    portrait('diosdado', 'sereno_idle_anim_0', 'D05Z01S03_LOGIC'),
    portrait('viridiana', 'viridiana_joven_idle_0', 'D03Z03S11_LOGIC'),
    portrait('redento', 'pilgrim_long_idlev2_anim_0', 'D01Z02S01_LAYOUT'),
    portrait('jocinero', 'cemetery-relics-spritesheet_55', 'D05Z02S10_LOGIC'),
    portrait('fourth_visage', 'fourthFace_0', 'D04Z03S02_LOGIC'),
    portrait('miriam', 'MiriamIdleAnim_0', 'D02Z03S24_LOGIC'),
    portrait('jibrael', 'Jibrael_Idle_0', 'D02Z03S23_LOGIC'),
    portrait('boss_elderbrother', 'elderBrother_idle_0', 'D17Z01S11_LOGIC'),
    portrait('boss_piety', 'pietat_idle_anim_0'),
    portrait('boss_burntface', 'burntFace_idle_0', 'D02Z03S20_LOGIC'),
    portrait('boss_anguish', 'threeAnguisSmallIdle_1', 'D03BZ01S01_LOGIC'),
    portrait('boss_esdras', 'Esdras_idle_anim_1', 'D01Z03S05_LOGIC', 'Esdras_idle_anim 1'),
    portrait('boss_bejeweled', 'BS05_head_idle_to_divineBeam_6'),
    portrait('boss_blindbaby', 'babyBoss_execution_0', 'D05Z02S14_LOGIC', 'babyBoss_execution'),
    portrait('boss_quirce', 'quirce_idle_0', 'D09Z01S03_LOGIC'),
    portrait('boss_crisanta', 'crisanta_idle_bandages_0', 'D06Z01S25_LOGIC'),
    portrait('boss_isidora', 'Isidora_castSequenceFinal_0'),
    portrait('boss_sierpes', 'SnakeHead-Sheet440x340-Sheet 2_5'),
    portrait('boss_amanecida1', 'Amanecida_hurtAxe_0'),
    portrait('boss_amanecida2', 'Amanecida_hurtBow_0'),
    portrait('boss_amanecida3', 'Amanecida_hurtFalcata_0'),
    portrait('boss_amanecida4', 'Amanecida_horizontalAttackLance_0'),
    portrait('boss_laudes', 'Laudes_idleV2_0'),
];

const ICONS = new Set(PORTRAITS.map(p => p.icon));
export const portraitOf = (id: string): string =>
    need([`portrait_${id}`].find(icon => ICONS.has(icon)), () => `${id} has no portrait`);
