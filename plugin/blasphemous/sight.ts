import type { UnityPlace } from '@mabelguide/sdk';

/*
 * Whether an enemy can be seen. The game's list of the living holds those it has made and switched
 * off, waiting for an ambush, and those that lie hidden: a mark would give them away.
 */

/** What the engine says of an enemy's sprite; `unknown` is neither. */
export type Sight = 'shown' | 'hidden' | 'unknown';

/** What the game's own fields say, in the kind's own terms:
 * - `started`: it has begun to move it;
 * - `chasing`: it comes for the player;
 * - `touching`: it could hurt by touch, once at least;
 * - `hurt`: it has lost health;
 * - `never`: they don't say. */
type Sign = 'started' | 'chasing' | 'touching' | 'hurt' | 'never';

/** The kinds that are in sight just while their sprite is drawn, and what says so in its place while
 * the engine doesn't: the ghosts fade in and out (EN04, EV03), as
 * the Restless Bones do under the ground (EN28), the crawlers' sprite is switched on as
 * they rise out of the ground (EN06, EV08, EV12), and the rest are drawn from their first moment.
 * Two of those melt away and come up elsewhere (EN27, EV18), which only their pictures show: their mark
 * waits where they went, and moves as they come up. */
export const DRAWN: Readonly<Record<string, Sign>> = {
    EN04: 'chasing',
    EN06: 'never',
    EN09: 'started',
    EN10: 'started',
    EN18: 'started',
    EN27: 'started',
    EN28: 'chasing',
    EN31: 'started',
    EV03: 'chasing',
    EV05: 'started',
    EV08: 'never',
    EV12: 'never',
    EV13: 'started',
    EV14: 'started',
    EV17: 'started',
    EV18: 'started',
    EV27: 'started',
    EV29: 'started',
};

/** The kinds whose sprite is on while they hide, so the game's own fields say: under the ground
 * (EN05), a statue in its alcove (EN11, EV15), among the pictures on the wall (EN23), or on with no
 * picture yet (EN202). */
export const POSES: Readonly<Record<string, Sign>> = {
    EN05: 'hurt',
    EN11: 'hurt',
    EN23: 'touching',
    EN202: 'hurt',
    EV15: 'hurt',
};

/* Any other kind that no controller walks isn't sent, unless its boss's bar is up: `Tizona` (EN07),
 * whose fading no play has shown yet, and EV09, a Child of Moonlight, which has its pin. */

/** What is asked of one enemy. */
export interface Glimpse {
    readonly kind: string;
    readonly isStarted: boolean;
    readonly isWalker: boolean;
    /** its controller has noted its place: from its first step */
    readonly hasWalked: boolean;
    readonly isChasing: boolean;
    readonly isTouching: boolean;
    readonly isHurt: boolean;
}

/** Whether one may be in sight, whatever the engine says: the rest aren't worth asking it about. */
export function mayBeSeen(foe: Glimpse): boolean {
    if (foe.isWalker) return foe.hasWalked;
    const pose = POSES[foe.kind];
    return foe.isStarted && (foe.kind in DRAWN || (pose !== undefined && hasSign(pose, foe)));
}

/** Whether one is in sight, by what the engine says and, where it doesn't, by the game's own fields. */
export function isSeen(foe: Glimpse, sight: Sight): boolean {
    if (!mayBeSeen(foe) || sight === 'hidden') return false;
    const sign = DRAWN[foe.kind];
    return sign === undefined || sight === 'shown' || hasSign(sign, foe);
}

function hasSign(sign: Sign, foe: Glimpse): boolean {
    switch (sign) {
        case 'started':
            return foe.isStarted;
        case 'chasing':
            return foe.isChasing;
        case 'touching':
            return foe.isTouching || foe.isHurt;
        case 'hurt':
            return foe.isHurt;
        case 'never':
            return false;
    }
}

/* the game itself lets a ghost be hit only past this */
const SOLID = 0.5;

/** What the engine says of an enemy, by its own object and its sprite's renderer, null for a
 * kind whose sprite says nothing. A walker's doesn't: another one takes its place while it is stunned. */
export function sightOf(own: UnityPlace, sprite: UnityPlace | null): Sight {
    if (own.kind !== 'at') return 'unknown';
    if (own.seen.active === 'off') return 'hidden';
    if (sprite === null) return own.seen.active === 'on' ? 'shown' : 'unknown';
    if (sprite.kind !== 'at') return 'unknown';
    const { active, renderer, alpha } = sprite.seen;
    if (active === 'off' || renderer === 'off') return 'hidden';
    /* a renderer with no alpha read, or no renderer at all, is no answer */
    if (alpha === null) return 'unknown';
    if (alpha <= SOLID) return 'hidden';
    return active === 'on' && renderer === 'on' ? 'shown' : 'unknown';
}
