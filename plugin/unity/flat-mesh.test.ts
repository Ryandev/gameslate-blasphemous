import { describe, expect, it } from 'vitest';
import { ByteReader } from './byte-reader.js';
import { materialOf, meshOf, type FakeMesh } from './flat-mesh.fixtures.js';
import { readMaterial, readTriangles } from './flat-mesh.js';
import { FakeGame, surface, type FakeThing } from './game.fixtures.js';
import { UnityGame } from './game-files.js';
import { Scene } from './scene.js';

const CORNERS = [[0, 0], [4, 0], [4, 2], [0, 2]] as const;
const read = (triangles: number[], look?: FakeMesh) =>
    readTriangles(new ByteReader(meshOf(CORNERS, triangles, look)));

describe('a flat mesh', () => {
    it.each([false, true])('is its triangles, corner by corner (wide indices: %s)', wide => {
        expect(read([0, 1, 2, 0, 2, 3], { wide })).toEqual([
            [[0, 0], [4, 0], [4, 2]],
            [[0, 0], [4, 2], [0, 2]],
        ]);
    });

    it.each<[string, number[], FakeMesh, string]>([
        ['lines', [0, 1, 2], { topology: 2 }, "isn't triangles"],
        ['packed corners', [0, 1, 2], { packed: true }, "a packed mesh isn't read"],
        ['bones or shapes', [0, 1, 2], { bones: 1 }, 'bones or shapes'],
        ['a corner it lacks', [0, 1, 9], {}, 'no such corner'],
    ])('is refused with %s', (_, triangles, look, problem) => {
        expect(() => read(triangles, look)).toThrow(problem);
    });
});

it('a material is its colour, and whether a picture is on it', () => {
    const plain = readMaterial(new ByteReader(materialOf([0.5, 0.25, 0, 1])));
    expect(plain).toEqual({ name: 'backgroundColor', colour: [0.5, 0.25, 0, 1], isPlain: true });
    expect(readMaterial(new ByteReader(materialOf([1, 1, 1, 1], 7))).isPlain).toBe(false);
});

it('a scene’s surfaces stand where their objects do, but for one with a picture or switched off', () => {
    const fake = new FakeGame();
    const mesh = fake.object(43, meshOf(CORNERS, [0, 1, 2]));
    const plain = fake.object(21, materialOf([1, 0, 0, 1]));
    const painted = fake.object(21, materialOf([1, 0, 0, 1], 7));
    const things: FakeThing[] = [
        { at: [10, 20], depth: 5, scale: [2, 1], components: surface(mesh, plain) },
        { components: surface(mesh, painted) },
        { off: true, components: surface(mesh, plain) },
    ];
    const game = new UnityGame(fake.scene('a.unity', things).build());
    const [only, ...others] = new Scene(game.scene(0)).surfaces(game);
    expect(others).toEqual([]);
    expect(only).toMatchObject({
        depth: 5,
        colour: [1, 0, 0, 1],
        triangles: [[[10, 20], [18, 20], [18, 22]]],
    });
});
