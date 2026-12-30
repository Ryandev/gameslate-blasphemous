import type { GameMemory } from '@mabelguide/sdk/plugin';
import { Unread } from './objects.js';

/** This many polls (five seconds) from a failed look, with none finished since, are no longer the
 * game moving. More than a whole look takes when it is spread over polls. */
export const MOST_UNFINISHED = 25;

/** What one poll's look came to. */
export interface Look<T> {
    /** what to show now */
    readonly value: T | null;
    /** false part of the way through a look spread over polls, which may yet fail */
    readonly isFinished: boolean;
}

export const finished = <T>(value: T | null): Look<T> => ({ value, isFinished: true });
export const unfinished = <T>(value: T | null): Look<T> => ({ value, isFinished: false });

/**
 * One part of what is read of the game, apart from the others: when it can't be read it keeps what
 * it last said, the game having moved underneath. When that goes on, it says nothing, and the
 * plugin's log says why. What moves about (`isMoving`) isn't kept: where it was is no longer true.
 */
export class Steady<T> {
    private last: T | null = null;
    /* polls since the first failure after the last finished look; 0 with none */
    private polls = 0;
    private why = '';

    constructor(
        private readonly what: string,
        private readonly memory: Pick<GameMemory, 'log' | 'refreshMappings'>,
        private readonly look: () => Look<T>,
        private readonly isMoving = false,
    ) {}

    read(): T | null {
        try {
            const { value, isFinished } = this.look();
            /* once given up on, only a finished look is believed */
            if (isFinished || this.polls < MOST_UNFINISHED) this.last = value;
            if (isFinished) this.polls = 0;
            else if (this.polls > 0) this.countPoll();
        } catch (e) {
            if (!(e instanceof Unread)) throw e;
            /* Recovered: the next poll looks again, in memory the game has taken since too. */
            this.memory.refreshMappings();
            this.why = e.message;
            if (this.isMoving) this.last = null;
            this.countPoll();
        }
        return this.last;
    }

    private countPoll(): void {
        this.polls++;
        if (this.polls !== MOST_UNFINISHED) return;
        this.last = null;
        this.memory.log?.(`${this.what} can't be read: ${this.why}`);
    }
}
