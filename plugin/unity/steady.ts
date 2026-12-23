import type { GameMemory } from '@gameslate/sdk/plugin';
import { Unread } from './objects.js';

/** This many failed looks in a row (two seconds of polls) are no longer the game moving. */
export const MOST_FAILURES = 10;

/**
 * One part of what is read of the game, apart from the others: when it can't be read it keeps what
 * it last said, the game having moved underneath. When that goes on, it says nothing, and the
 * plugin's log says why.
 */
export class Steady<T> {
    private last: T | null = null;
    private failures = 0;

    constructor(
        private readonly what: string,
        private readonly memory: Pick<GameMemory, 'log' | 'refreshMappings'>,
        private readonly look: () => T | null,
    ) {}

    read(): T | null {
        try {
            this.last = this.look();
            this.failures = 0;
        } catch (e) {
            if (!(e instanceof Unread)) throw e;
            /* Recovered: the next poll looks again, in memory the game has taken since too. */
            this.memory.refreshMappings();
            this.failures++;
            if (this.failures === MOST_FAILURES) {
                this.last = null;
                this.memory.log?.(`${this.what} can't be read: ${e.message}`);
            }
        }
        return this.last;
    }
}
