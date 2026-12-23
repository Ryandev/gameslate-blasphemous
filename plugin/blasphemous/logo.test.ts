import { describe, expect, it } from 'vitest';
import { ByteWriter, fakeSerializedFile } from '../unity/archive.fixtures.js';
import { UnityGame } from '../unity/game-files.js';
import { blasphemousExtractor } from './extractor.js';
import { cropped, readLogo } from './logo.js';
import { pack } from './pack.js';
import { FakeGame } from '../unity/game.fixtures.js';
import { fakeWorld } from './world.fixtures.js';

const RED = [200, 0, 0, 255];
const CLEAR = [200, 0, 0, 0];

const texture = (name: string) => ({
    classId: 28,
    data: new ByteWriter()
        .string(name)
        .i32(0, 0, 2, 2, 16, 4, 1, 0)
        .bytes(new Uint8Array(40))
        /* bottom row first */
        .i32(16)
        .bytes([...CLEAR, ...CLEAR, ...CLEAR, ...RED])
        .done(),
});
const logoObject = { id: 1, ...texture('PressAnybutton') };
const gameWith = (...names: string[]) => {
    const objects = names.map((n, i) => ({ id: i + 1, ...texture(n) }));
    return new UnityGame(
        fakeWorld().file('sharedassets0.assets', fakeSerializedFile(objects)).build(),
    );
};

describe('the title logo (BLAS-08)', () => {
    it('is the title scene’s own picture, cut to what it draws', () => {
        const { width, height, pixels } = readLogo(gameWith('other', 'PressAnybutton'));
        expect({ width, height, pixels }).toEqual({
            width: 1,
            height: 1,
            pixels: Uint8Array.from(RED),
        });
    });

    it('is the picture the header asks for', () => {
        const [output] = blasphemousExtractor().buildAsset('logo', [
            fakeWorld()
                .file('sharedassets0.assets', fakeSerializedFile([logoObject]))
                .build(),
        ]);
        expect(output?.id).toBe(pack.theme?.logo);
    });

    it('is looked for beside the title scene, wherever that is in the list', () => {
        const game = new FakeGame()
            .scene('Assets/Intro.unity')
            .scene('Assets/#Design/Scenes/UI/Landing.unity')
            .file('sharedassets1.assets', fakeSerializedFile([logoObject]));
        expect(readLogo(new UnityGame(game.build())).width).toBe(1);
    });

    it('fails loud when the picture is gone', () => {
        expect(() => readLogo(gameWith('other'))).toThrow('no texture PressAnybutton');
    });

    it('fails loud when it draws nothing', () => {
        const clear = { name: 'x', width: 1, height: 1, pixels: Uint8Array.from(CLEAR) };
        expect(() => cropped(clear)).toThrow('x draws nothing');
    });
});
