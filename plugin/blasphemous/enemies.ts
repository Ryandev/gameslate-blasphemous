import { type Catalogue } from '@gameslate/sdk';
import type { SpriteIcon } from './sprite-icons.js';

/*
 * The kinds of enemy the game itself keeps count of, for its achievement for killing one of each: the
 * save has a flag for each kind once one is killed, and keeps it into a new game with the old one's things.
 * The game shows no names for them. These are the words its files call them by, spelled out.
 * Where one's name is in another's, what follows the comma tells them apart, and is ours.
 * files.test.ts holds the list, the words and the pictures against the player's own file.
 */

export interface Enemy {
    /** the game's own id for it */
    readonly id: string;
    readonly name: string;
    /** the sprite it is pictured by */
    readonly sprite: string;
    /** the scene whose file has the sprite; null: the file every scene shares */
    readonly scene: string | null;
    /** the sheet it is cut from, where another has a sprite of that name (in other colours, for two) */
    readonly sheet?: string;
}

const enemy = (id: string, name: string, sprite: string, scene: string | null = null): Enemy => ({
    id,
    name,
    sprite,
    scene,
});

export const ENEMIES: readonly Enemy[] = [
    { ...enemy('EN01', 'Flagellant', 'flagellant_idle_anim_0'), sheet: 'flagellant_idle_anim 1' },
    enemy('EN02', 'Acolyte, first kind', 'acolite_idle_anim_0'),
    enemy('EN03', 'Esquilon', 'bellcarrier_idle_anim_0'),
    enemy('EN04', 'Cimbalillo', 'ghost_idle_anim_0'),
    enemy('EN05', 'Damned', 'stoner_idle_anim_0'),
    enemy('EN07', 'Tizona', 'foil_lady_idle_anim_0'),
    enemy('EN08', 'Lazarino', 'explodingEnemy_idle_anim_0'),
    enemy('EN09', 'Headless Chamberlain', 'headthrower_idle_anim_0'),
    enemy('EN10', 'Macabre', 'floating_head_idle_0'),
    enemy('EN11', 'Wakeful Alcove, first kind', 'rangedWallEnemy_attack_0'),
    { ...enemy('EN12', 'Sister of the Charred Visage', 'nun_idle_0'), sheet: 'nun_idle 1' },
    enemy('EN13', 'Crucified', 'crosscrawler_idle_0'),
    enemy('EN14', 'Spear of the Cathedra', 'Bishop_idle_patrol_0'),
    enemy('EN15', 'Guardainfante', 'menina_idle_0'),
    enemy('EN16', 'Amargura, first kind', 'processioner_walkForward_0'),
    enemy('EN17', 'Aserrado, first kind', 'sawed_idle_0'),
    enemy('EN18', 'Bellman', 'reekLeader_idle_0'),
    { ...enemy('EN20', 'Phalaris', 'bigbull_rolling_sequence_0'), sheet: 'bigbull_rolling_sequence 1' },
    enemy('EN21', 'Blazing Icon', 'slowFireThrower_idle_0'),
    enemy('EN22', 'Percheron, first kind', 'jumper_idle_0'),
    enemy('EN23', 'Captive in the Canvas', 'picture_unhook_0'),
    enemy('EN24', 'Shieldmaiden', 'shieldandsword_idle_0'),
    enemy('EN26', 'Guardian of the Stained Glass', 'viciousdasher_idle_0'),
    { ...enemy('EN27', 'Wax Baroness', 'meltedLady_idle_0'), sheet: 'meltedLady_idle' },
    enemy('EN28', 'Restless Bones', 'undergroundSwimmer_jump_9'),
    { ...enemy('EN29', 'Monfrake', 'cowardtrapper_idle_0'), sheet: 'cowardtrapper_idle 1' },
    enemy('EN31', 'Seraph, free', 'lanceAngel_idle_1'),
    enemy('EN32', 'Bellido', 'botijera_idle_0'),
    enemy('EN33', 'Lunatic', 'runner_idle_0'),
    enemy('EN34', 'Soldier of the Anointed Legion', 'Legionary_walk_animWIP_0'),
    { ...enemy('EV01', 'Desollado', 'lasher_stun_redblink_0'), sheet: 'lasher_stun_redblink 1' },
    enemy('EV02', 'Acolyte, second kind', 'sacrist_get_hit_0', 'D04Z02S02_LOGIC'),
    enemy('EV03', 'Wraith', 'wraith_idle_0', 'D01BZ01S01_LOGIC'),
    enemy('EV05', 'Mortuoria', 'flying_explosive_head_idlefloating_anim_0'),
    enemy('EV08', 'Forgotten Wail', 'Mudcrawler_walk_0', 'D01Z01S02_LOGIC'),
    enemy('EV10', 'Zealot', 'YellowCartwheel_idle_0'),
    enemy('EV11', 'Proselyte', 'fool_idle_knife_0'),
    enemy('EV12', 'Sickening Wail', 'sewercrawler_death_0', 'D01Z05S03_LOGIC'),
    enemy('EV13', 'Brass Ringer', 'Chimeringer_idle_0'),
    enemy('EV14', 'Novice of the Charred Visage', 'cauldronNun_idle_0'),
    enemy('EV15', 'Wakeful Alcove, second kind', 'wallbeing_2_attack_anim_0', 'D02Z02S01_LOGIC'),
    { ...enemy('EV17', 'Winged Face', 'patrollingFlyingEnemy_0'), sheet: 'patrollingFlyingEnemy 1' },
    enemy('EV18', 'Forsaken Words', 'Inklady_shooting_9'),
    enemy('EV19', 'Herculean Gaoler', 'Lionhead_idle_anim_0', 'D09Z01S07_LOGIC'),
    enemy('EV21', 'Wandering Sepulcher', 'walkingtomb_walk_0'),
    enemy('EV22', 'Aserrado, second kind', 'Bookthrower_idle_0', 'D05Z01S02_LOGIC'),
    enemy('EV23', 'Amargura, second kind', 'processioner_walkForward_0', 'D06Z01S13_LOGIC'),
    enemy('EV24', 'Percheron, second kind', 'jumper_idle_0', 'D04Z02S09_LOGIC'),
    enemy('EV26', 'Sleepless Sepulcher', 'isabel_idle_0', 'D05Z02S01_LOGIC'),
    enemy('EV27', 'Chained Seraph', 'JailedAngel_idle_0'),
    enemy('EV29', 'Winged Choir', 'bigpatrollinFlyingEnemy_idle_0', 'D06Z01S04_LOGIC'),
];

/** What the app knows one by: its place in the list, its flag and its picture. */
export const enemyKey = ({ id }: Pick<Enemy, 'id'>): string => `enemy_${id.toLowerCase()}`;

const BY_FLAG = new Map(ENEMIES.map(e => [`${e.id}_KILLED`, enemyKey(e)]));
/** The enemy a set flag says was killed; null for any other flag. */
export const enemyOfFlag = (flag: string): string | null => BY_FLAG.get(flag) ?? null;

const BY_ID = new Map(ENEMIES.map(e => [e.id, e]));
/** The enemy the game counts by this id of its own; undefined for one it doesn't count. */
export const findEnemy = (id: string): Enemy | undefined => BY_ID.get(id);

/** Each enemy's picture, as the game draws it standing. */
export const ENEMY_ICONS: readonly SpriteIcon[] = ENEMIES.map(e => ({
    icon: enemyKey(e),
    sprite: e.sprite,
    scene: e.scene,
    ...(e.sheet === undefined ? {} : { sheet: e.sheet }),
}));

export const ENEMY_GUIDE: Catalogue['reference'][number] = {
    id: 'enemies',
    title: 'Enemies',
    intro: 'Each is named once you have killed one.',
    slots: { columns: 4 },
    entries: ENEMIES.map(e => ({
        id: enemyKey(e),
        title: e.name,
        icon: enemyKey(e),
        revealWhen: { flag: enemyKey(e) },
        /* in colour once killed, where spoilers show them all */
        done: { flag: enemyKey(e) },
    })),
};
