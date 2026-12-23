/*
 * A long look at the running game, a piece a poll: the sandbox switches a plugin off when one call
 * runs over its time, and a slow or busy PC takes several times as long over the same work.
 */

/** A look that rests at each `yield`, and is redone from its start when a piece of it throws. */
export class InSteps<T> {
    private going: Generator<undefined, T> | null = null;

    constructor(private readonly start: () => Generator<undefined, T>) {}

    /** The next piece; the look's result once it was the last. */
    step(): { readonly value: T } | null {
        this.going ??= this.start();
        const piece = this.next(this.going);
        if (!piece.done) return null;
        this.going = null;
        return { value: piece.value };
    }

    restart(): void {
        this.going = null;
    }

    private next(going: Generator<undefined, T>): IteratorResult<undefined, T> {
        let isWhole = false;
        try {
            const piece = going.next();
            isWhole = true;
            return piece;
        } finally {
            if (!isWhole) this.restart();
        }
    }
}

/** `all` in pieces of `size`. */
export function* pieces<T>(all: readonly T[], size: number): Generator<T[]> {
    for (let from = 0; from < all.length; from += size) yield all.slice(from, from + size);
}
