import { expect, it } from 'vitest';
import { ByteWriter } from './archive.fixtures.js';
import { FakeGame } from './game.fixtures.js';
import { UnityGame } from './game-files.js';
import { readTerms } from './localization.js';
import { languages } from './localization.fixtures.js';

const read = (fields: ByteWriter | undefined, terms: Record<string, string>) => {
    const built = new FakeGame().resource('names', languages(terms, fields)).build();
    const game = new UnityGame(built);
    return [...readTerms(game, game.resource('names'))];
};

it('gives each term its English, whatever place English has, and no empty one', () => {
    expect(read(undefined, { 'Map/A': 'The Mill ', 'Map/B': '' })).toEqual([['Map/A', 'The Mill']]);
});

it('says so when there is no English', () => {
    const none = new ByteWriter().string('').string('').string('').string('').i32(0, 0, 0, 0);
    expect(() => read(none, {})).toThrow('no English');
});
