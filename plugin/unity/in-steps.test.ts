import { expect, it } from 'vitest';
import { InSteps, pieces } from './in-steps.js';

it('gives the result with the last piece, then looks again', () => {
    let at = 0;
    const look = new InSteps(function* () {
        const from = at;
        yield;
        return from;
    });
    expect(look.step()).toBeNull();
    at = 5;
    expect(look.step()).toEqual({ value: 0 });
    expect(look.step()).toBeNull();
    expect(look.step()).toEqual({ value: 5 });
});

it('starts over after a piece that throws, and when told to', () => {
    let starts = 0;
    let isBroken = true;
    const look = new InSteps(function* () {
        starts++;
        yield;
        if (isBroken) throw new Error('moved');
        return starts;
    });
    look.step();
    expect(() => look.step()).toThrow('moved');
    isBroken = false;
    look.step();
    look.restart();
    expect(look.step()).toBeNull();
    expect(look.step()).toEqual({ value: 3 });
});

it('cuts a list into pieces that hold all of it', () => {
    expect([...pieces([1, 2, 3, 4, 5], 2)]).toEqual([[1, 2], [3, 4], [5]]);
    expect([...pieces([], 2)]).toEqual([]);
});
