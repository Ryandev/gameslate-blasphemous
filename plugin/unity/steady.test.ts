import { expect, it } from 'vitest';
import { Unread } from './objects.js';
import { MOST_FAILURES, Steady } from './steady.js';

function steady(look: () => string | null) {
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
        return 'here';
    });
    expect(part.read()).toBe('here');
    isMoving = true;
    for (let n = 1; n < MOST_FAILURES; n++) expect(part.read()).toBe('here');
    expect(refreshes()).toBe(MOST_FAILURES - 1);
    expect(said).toEqual([]);
    /* a good look starts the count again */
    isMoving = false;
    part.read();
    isMoving = true;
    for (let n = 1; n < MOST_FAILURES; n++) expect(part.read()).toBe('here');
});

it('that goes on failing says nothing, and why, once', () => {
    let isMoving = false;
    const { part, said } = steady(() => {
        if (isMoving) throw new Unread('a list of -1');
        return 'here';
    });
    part.read();
    isMoving = true;
    for (let n = 0; n < MOST_FAILURES * 3; n++) part.read();
    expect(part.read()).toBeNull();
    expect(said).toEqual(["the map can't be read: a list of -1"]);
});

it('hides no fault of the code', () => {
    const { part } = steady(() => {
        throw new TypeError('a bug');
    });
    expect(() => part.read()).toThrow('a bug');
});
