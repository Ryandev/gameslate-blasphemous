import { getMonoStatic, type EnemyActor, type MonoFound, type MonoQuery } from '@mabelguide/sdk';
import type { GameMemory } from '@mabelguide/sdk/plugin';
import { LIST, LIST_CLASS, NO_OBJECT, Objects, Unread } from '../unity/objects.js';
import { need } from '../unity/need.js';
import { finished, type Look } from '../unity/steady.js';
import type { Point } from '../unity/scene.js';
import { CELL_HEIGHT, CELL_WIDTH } from './cell-map.js';
import { enemyKey, findEnemy } from './enemies.js';
import { FoePlaces } from './foe-places.js';
import { bossOfKind } from './manual.js';
import { BOSS_REACH, headingOf, placeInRoom } from './place.js';
import { DRAWN, isSeen, mayBeSeen, type Glimpse } from './sight.js';
import { behind, GAME, LEFT, managers, MOST_UNITS, type LiveMap } from './running.js';

/*
 * The enemies in the rooms the game has loaded, each with its health. The game keeps one list of
 * every living thing: the player, people, shots and enemies alike. Only an enemy has an id there
 * (files.test.ts holds it against the player's own files), and only an enemy's fields are read as one's.
 * Where one stands: foe-places.ts. Which are in sight, and so sent: sight.ts.
 */

const entities = (name: string) => ({
    assembly: GAME,
    namespace: 'Gameplay.GameControllers.Entities',
    name,
});

const SPRITE = behind('SpriteRenderer');
const ENTITY_PARTS = { Id: 8, m_CachedPtr: 8, OnDamaged: 8, [SPRITE]: 8 };
const ENEMY_PARTS = {
    Stats: 8,
    Status: 8,
    [behind('Controller')]: 8,
    [behind('IsChasing')]: 1,
    DamageByContact: 1,
};
const LIFE_PARTS = { _currentValue: 4, _maxValue: 4, _finalValue: 4 };
const STATUS_PARTS = { [behind('Dead')]: 1, [behind('Orientation')]: 4 };

export const FOES_QUERY: MonoQuery = {
    core: { ...managers('Core'), statics: [behind('LevelManager')] },
    levels: { ...managers('LevelManager'), fields: [behind('InsideChangeLevel')] },
    entity: {
        ...entities('Entity'),
        fields: Object.keys(ENTITY_PARTS),
        statics: ['livingEntities'],
    },
    enemy: { ...entities('Enemy'), fields: Object.keys(ENEMY_PARTS) },
    status: {
        assembly: GAME,
        namespace: 'Framework.FrameworkCore',
        name: 'EntityStatus',
        fields: Object.keys(STATUS_PARTS),
    },
    stats: { ...entities('EntityStats'), fields: [behind('Life')] },
    stat: {
        assembly: GAME,
        namespace: 'Framework.FrameworkCore.Attributes.Logic',
        name: 'VariableAttribute',
        fields: Object.keys(LIFE_PARTS),
    },
    controller: {
        assembly: `${GAME}-firstpass`,
        namespace: 'CreativeSpore.SmartColliders',
        name: 'PlatformCharacterController',
        fields: ['m_prevPos'],
    },
    /* the bar the game draws for the boss being fought */
    screen: {
        assembly: GAME,
        namespace: 'Gameplay.UI',
        name: 'UIController',
        fields: ['bossHealth'],
        statics: ['instance'],
    },
    bossBar: {
        assembly: GAME,
        namespace: 'Gameplay.UI.Others.UIGameLogic',
        name: 'BossHealth',
        fields: ['target'],
    },
    [LIST]: LIST_CLASS,
};

/* well past what a room holds, and far short of a misread number: each is a read or two a poll */
const MOST_ENTITIES = 1000;
/* past any boss of the game's, and far short of a misread number */
const MOST_HEALTH = 1e6;
/* the game's ids: EN01, EV27, BS101, EV_DMK02 */
export const ID = /^[A-Z]{2}(_DMK)?\d{1,3}$/;
const ID_CHARS = 12;

/* Never sent: the game hides them where they lie, and nothing read here says when. The
 * drowned and the golden corpses can't be killed, they lie down again. */
const LIE_HIDDEN: ReadonlySet<string> = new Set(['EN203', 'EV20']);

/** Rooms where one of this kind waits in a hidden corner (covered.ts): its mark would give the corner
 * away, so there the kind shows only once hurt, when the player has found it. */
export const IN_CORNERS: Readonly<Record<string, string>> = {
    D01Z03S01: 'EN15',
    D01Z04S05: 'EN01',
    D05Z01S08: 'EN15',
    D09Z01S10: 'EV19',
};

/** An enemy alive in the running game. */
export interface Foe {
    /** a number of ours, its own for as long as it lives */
    readonly id: number;
    /** the game's id for its kind */
    readonly kind: string;
    /** in the room's own world */
    readonly at: Point;
    readonly facesLeft: boolean;
    readonly health: { readonly left: number; readonly full: number };
    /** the game draws its bar for this one: the fight is on */
    readonly isBoss: boolean;
    /** seen in the room, fight or none */
    readonly isInSight: boolean;
}

interface Body {
    readonly object: bigint;
    readonly kind: string;
    /** the game has begun to move it: it hangs its small health bar on it then, which listens for its hurts */
    readonly isStarted: boolean;
    /** its sprite's renderer */
    readonly sprite: bigint;
}
/* one with all its parts made */
interface Whole extends Body {
    readonly key: string;
    readonly life: bigint;
    readonly status: bigint;
    readonly controller: bigint;
    readonly isChasing: boolean;
    readonly isTouching: boolean;
}

export class Foes {
    private readonly objects: Objects;
    private readonly places: FoePlaces;
    private readonly living: bigint;
    private readonly levels: bigint;
    private readonly screen: bigint;
    /* an address says something of the player's PC: a number goes out in its place */
    private numbers: ReadonlyMap<string, number> = new Map();
    private next = 1;
    /* those that have come off the wall: what says so goes again when they lose the player */
    private awake: ReadonlySet<string> = new Set();

    constructor(memory: GameMemory, classes: MonoFound) {
        this.objects = new Objects(memory, classes);
        this.places = new FoePlaces(memory, classes.native);
        this.living = getMonoStatic(classes, 'entity', 'livingEntities');
        this.levels = getMonoStatic(classes, 'core', behind('LevelManager'));
        this.screen = getMonoStatic(classes, 'screen', 'instance');
    }

    /** Null while a room loads: the next one's are made before the game says the player is in it. */
    read(): Look<readonly Foe[]> {
        if (this.isLoading()) return finished<readonly Foe[]>(null);
        const bodies = this.bodies();
        const boss = bodies.length > 0 ? this.fought() : NO_OBJECT;
        const numbers = new Map<string, number>();
        const all = this.alive(bodies, boss).map(({ key, ...foe }): Foe => {
            const id = this.numbers.get(key) ?? this.next++;
            numbers.set(key, id);
            return { ...foe, id };
        });
        this.numbers = numbers;
        return finished(all);
    }

    private isLoading(): boolean {
        const levels = this.objects.objectAt(this.levels);
        if (levels === NO_OBJECT) return true;
        const [change] = this.objects.each([levels], 'levels', behind('InsideChangeLevel'), 1);
        return change?.readUInt8() !== 0;
    }

    /* every enemy the game has made and not destroyed, by its id */
    private bodies(): Body[] {
        const all = this.objects.listedAt(this.living, MOST_ENTITIES);
        const { at: place, read } = this.objects.parts(all, 'entity', ENTITY_PARTS);
        const kinds = this.objects.texts(
            read.map(r => r.readBigUInt64LE(place('Id'))),
            ID_CHARS,
        );
        return all.flatMap((object, i): Body[] => {
            const kind = kinds[i];
            /* a destroyed Unity object stays in memory with its last values, its engine half gone */
            const isThere = read[i]?.readBigUInt64LE(place('m_CachedPtr')) !== NO_OBJECT;
            const isStarted = read[i]?.readBigUInt64LE(place('OnDamaged')) !== NO_OBJECT;
            const sprite = read[i]?.readBigUInt64LE(place(SPRITE)) ?? NO_OBJECT;
            const isEnemy = isThere && kind && ID.test(kind) && !LIE_HIDDEN.has(kind);
            return isEnemy ? [{ object, kind, isStarted, sprite }] : [];
        });
    }

    /* whom the game's bar is or was last for: it isn't cleared when the bar goes */
    private fought(): bigint {
        const screen = this.objects.objectAt(this.screen);
        if (screen === NO_OBJECT) return NO_OBJECT;
        const bar = this.objects.followOne(screen, 'screen', 'bossHealth');
        return bar === NO_OBJECT ? NO_OBJECT : this.objects.followOne(bar, 'bossBar', 'target');
    }

    /* those with all their parts: the rest are still being made */
    private whole(bodies: readonly Body[]): Whole[] {
        const { at, read } = this.objects.parts(
            bodies.map(b => b.object),
            'enemy',
            ENEMY_PARTS,
        );
        const made = bodies.flatMap((body, i) => {
            const own = need(read[i], 'an enemy with no answer');
            const stats = own.readBigUInt64LE(at('Stats'));
            const status = own.readBigUInt64LE(at('Status'));
            if (stats === NO_OBJECT || status === NO_OBJECT) return [];
            const controller = own.readBigUInt64LE(at(behind('Controller')));
            const isChasing = own.readUInt8(at(behind('IsChasing'))) !== 0;
            const key = `${body.object} ${body.kind}`;
            const isTouching = own.readUInt8(at('DamageByContact')) !== 0 || this.awake.has(key);
            return [{ ...body, key, stats, status, controller, isChasing, isTouching }];
        });
        const lives = this.objects.follow(made.map(b => b.stats), 'stats', behind('Life'));
        return made.flatMap((b, i) => {
            const life = lives[i] ?? NO_OBJECT;
            return life === NO_OBJECT ? [] : [{ ...b, life }];
        });
    }

    /* the living in sight, and the boss being fought, each where it stands */
    private alive(bodies: readonly Body[], boss: bigint): Array<Omit<Foe, 'id'> & { key: string }> {
        const whole = this.whole(bodies);
        this.awake = new Set(whole.filter(b => b.isStarted && b.isTouching).map(b => b.key));
        const healths = this.healths(whole.map(b => b.life));
        const status = this.objects.parts(whole.map(b => b.status), 'status', STATUS_PARTS);
        const walked = this.walked(whole);
        const shown = whole.flatMap((b, i) => {
            const health = need(healths[i], 'an enemy with no health');
            const now = need(status.read[i], 'an enemy with no status');
            const isDead = now.readUInt8(status.at(behind('Dead'))) !== 0;
            const isBoss = b.object === boss;
            const glimpse: Glimpse = {
                ...b,
                isWalker: b.controller !== NO_OBJECT,
                hasWalked: walked.has(b.key),
                isHurt: health.left < health.full,
            };
            if (isDead || health.left === 0 || !(mayBeSeen(glimpse) || isBoss)) return [];
            const facesLeft = now.readInt32LE(status.at(behind('Orientation'))) === LEFT;
            const { key, kind, object } = b;
            const sprite = kind in DRAWN ? b.sprite : null;
            const asked = { key, kind, object, sprite, walked: walked.get(key) ?? null };
            return [{ asked, glimpse, foe: { key, kind, facesLeft, health, isBoss } }];
        });
        const places = this.places.of(shown.map(s => s.asked));
        return shown.flatMap(({ glimpse, foe }, i) => {
            const place = places[i];
            if (!place) return [];
            const isInSight = isSeen(glimpse, place.sight);
            return isInSight || foe.isBoss ? [{ ...foe, at: place.at, isInSight }] : [];
        });
    }

    /* where the controllers have those they walk. One notes its place as it starts: an enemy kept
     * asleep for an ambush has none yet */
    private walked(foes: readonly Whole[]): ReadonlyMap<string, Point> {
        const walkers = foes.filter(f => f.controller !== NO_OBJECT);
        const places = this.objects.each(walkers.map(f => f.controller), 'controller', 'm_prevPos', 8);
        return new Map(
            walkers.flatMap(({ key }, i): Array<[string, Point]> => {
                const place = need(places[i], 'a walker with no place');
                const at: Point = [place.readFloatLE(0), place.readFloatLE(4)];
                if (!at.every(n => Math.abs(n) <= MOST_UNITS))
                    throw new Unread(`an enemy at ${at.join()}`);
                return at.some(n => n !== 0) ? [[key, at]] : [];
            }),
        );
    }

    /* in whole numbers, rounded up: what is left of the living is never 0 */
    private healths(lives: readonly bigint[]): Array<Foe['health']> {
        const { at, read } = this.objects.parts(lives, 'stat', LIFE_PARTS);
        return read.map(life => {
            const left = life.readFloatLE(at('_currentValue'));
            /* the game holds a life down to the least of the two */
            const full = Math.min(
                life.readFloatLE(at('_finalValue')),
                life.readFloatLE(at('_maxValue')),
            );
            if (!(full > 0 && full <= MOST_HEALTH && left <= MOST_HEALTH))
                throw new Unread(`an enemy's health of ${left} out of ${full}`);
            return { left: Math.max(0, Math.ceil(left)), full: Math.ceil(full) };
        });
    }
}

const UNKNOWN = 'Enemy';
const UNKNOWN_BOSS = 'Boss';

/* the most the game's screen can show of a room to one side of the player */
const isOnScreen = ([x, y]: Point, player: Point): boolean =>
    Math.abs(x - player[0]) <= CELL_WIDTH && Math.abs(y - player[1]) <= CELL_HEIGHT;

/* An enemy is named as Reference names it: once one was killed. A boss is named in the fight, as the
 * game itself writes the name over its bar. */
function labelOf({ kind, isBoss }: Foe, killed: ReadonlySet<string>): string {
    if (isBoss) return bossOfKind(kind) ?? UNKNOWN_BOSS;
    const enemy = findEnemy(kind);
    return enemy && killed.has(enemyKey(enemy)) ? enemy.name : UNKNOWN;
}

interface Around {
    readonly room: string;
    /** where the player is in it */
    readonly player: Point;
    readonly map: LiveMap;
    /** the enemies killed, a kind once (found.ts) */
    readonly killed: readonly string[];
    /** the game takes its boss's bar away when the player dies */
    readonly hasDied: boolean;
}

/**
 * The enemies as the app draws them, in the player's room. One in a part of it the game's map doesn't
 * show yet is held back, as that part's ground is, until the game's screen can show it: the map
 * can be half a minute behind the player (their play of 2026-12-24).
 */
export function foesOnMap(foes: readonly Foe[], { room, player, map, killed, hasDied }: Around): EnemyActor[] {
    const known = new Set(killed);
    const explored = new Set(map.explored);
    return foes.flatMap((read): EnemyActor[] => {
        const foe = { ...read, isBoss: read.isBoss && !hasDied };
        if (!foe.isBoss && !foe.isInSight) return [];
        const isHurt = foe.health.left < foe.health.full;
        if (IN_CORNERS[room] === foe.kind && !isHurt) return [];
        const place = placeInRoom(map, room, foe.at, foe.isBoss ? BOSS_REACH : undefined);
        if (!place) return [];
        if (!foe.isBoss && !explored.has(place.cell) && !isOnScreen(foe.at, player)) return [];
        return [
            {
                id: `foe_${foe.id}`,
                label: labelOf(foe, known),
                ...place.placed,
                headingDeg: headingOf(foe.facesLeft),
                health: foe.health,
                ...(foe.isBoss ? { boss: true as const } : {}),
            },
        ];
    });
}
