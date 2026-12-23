import { expect, it } from 'vitest';
import { Unread } from './objects.js';
import { finished, MOST_UNFINISHED, Steady, unfinished, type Look } from './steady.js';

function steady(look: () => Look<string>) {
    const said: string[] = [];
    let refreshes = 0;
    const part = new Steady(
        'the map',
        { log: line => said.push(line), refreshMappings: () => refreshes++ },
        look,
    );
    return { part, said, refreshes: () => refreshes };
}

it('keeps what it last said over a failed look, and looks at the memory there is now', () => {
    let isMoving = false;
    const { part, said, refreshes } = steady(() => {
        if (isMoving) throw new Unread('a list');
        return finished('here');
    });
    expect(part.read()).toBe('here');
    isMoving = true;
    for (let n = 1; n < MOST_UNFINISHED; n++) expect(part.read()).toBe('here');
    expect(refreshes()).toBe(MOST_UNFINISHED - 1);
    expect(said).toEqual([]);
    /* a good look starts the count again */
    isMoving = false;
    part.read();
    isMoving = true;
    for (let n = 1; n < MOST_UNFINISHED; n++) expect(part.read()).toBe('here');
});

it('that goes on failing says nothing, and why, once', () => {
    let isMoving = false;
    const { part, said } = steady(() => {
        if (isMoving) throw new Unread('a list of -1');
        return finished('here');
    });
    part.read();
    isMoving = true;
    for (let n = 0; n < MOST_UNFINISHED * 3; n++) part.read();
    expect(part.read()).toBeNull();
    expect(said).toEqual(["the map can't be read: a list of -1"]);
});

it('gives up on a look that starts well and fails further on, every time', () => {
    let polls = 0;
    let isBroken = true;
    const { part, said } = steady(() => {
        polls++;
        if (!isBroken) return finished('there');
        if (polls % 3 === 0) throw new Unread('a cell');
        return unfinished('here');
    });
    const seen = Array.from({ length: MOST_UNFINISHED * 3 }, () => part.read());
    expect(seen[0]).toBe('here');
    /* the first failure is the third poll */
    expect(seen.lastIndexOf('here')).toBe(MOST_UNFINISHED);
    expect(seen.at(-1)).toBeNull();
    expect(said).toEqual(["the map can't be read: a cell"]);
    isBroken = false;
    expect(part.read()).toBe('there');
});

it('waits for a long look that has not failed', () => {
    const { part, said } = steady(() => unfinished('here'));
    for (let n = 0; n < MOST_UNFINISHED * 3; n++) expect(part.read()).toBe('here');
    expect(said).toEqual([]);
});

it('hides no fault of the code', () => {
    const { part } = steady(() => {
        throw new TypeError('a bug');
    });
    expect(() => part.read()).toThrow('a bug');
});
