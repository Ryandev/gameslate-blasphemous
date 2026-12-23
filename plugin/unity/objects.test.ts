import { describe, expect, it } from 'vitest';
import { FakeGame } from '../blasphemous/running.fixtures.js';
import { LIST, Objects, Unread } from './objects.js';

const MOST = 40;

describe('texts', () => {
    const game = new FakeGame();
    const objects = new Objects(game.memory, game.found);
    const wrong = game.text('RE01');
    game.setLength(wrong, -1);

    it.each<[string, bigint, string | null]>([
        ['a short one with more after it', game.text('RE01'), 'RE01'],
        ['a short one, the last thing in memory', game.text('RE02', true), 'RE02'],
        ['one longer than the piece read first', game.text('R'.repeat(MOST)), 'R'.repeat(MOST)],
        ['an empty one', game.text(''), ''],
        ['letters past the first 256', game.text('Peña ☩'), 'Peña ☩'],
        ['one longer than asked for', game.text('R'.repeat(MOST + 1)), null],
        ['one of a length below nothing', wrong, null],
        ['no string', 0n, null],
    ])('%s', (_, at, text) => {
        /* beside another, so each is read from its own place */
        const other = game.text('QI20');
        expect(objects.texts([other, at, other], MOST)).toEqual(['QI20', text, 'QI20']);
    });
});

it.each([-1, 11])('a list of %i is a misread', size => {
    const game = new FakeGame();
    const list = game.object(LIST, { _size: size });
    const objects = new Objects(game.memory, game.found);
    expect(() => objects.held(list, 10)).toThrow(Unread);
});
