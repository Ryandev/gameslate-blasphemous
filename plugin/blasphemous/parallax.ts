import type { ByteReader } from '../unity/byte-reader.js';
import type { UnityGame } from '../unity/game-files.js';
import type { Point, Scene } from '../unity/scene.js';
import type { SerializedFile } from '../unity/serialized-file.js';

/*
 * A room can have backgrounds that drift with the camera, to look far away. Each keeps up with some
 * share of the camera's travel, counted from where the room's ParallaxController stands: all of it
 * for a sky, little for the trees near by, less than none for what is before the player. A share is
 * a whole number of the game's fine steps, the odd part dropped, and a room can weaken all its
 * shares, across and up apart.
 */

const CONTROLLER = new Set(['Gameplay.GameControllers.Environment.ParallaxController']);

export interface Parallax {
    /** the GameObjects that move, with all that hangs from them */
    readonly layers: ReadonlySet<number>;
    /** How far a layer has moved when the camera is at `camera`. */
    moved(layer: number, camera: Point): Point;
}

type Share = readonly [across: number, up: number];

const inSteps = (share: number, stepsAUnit: number): number =>
    Math.floor(share * stepsAUnit) / stepsAUnit;

/* a controller's own fields: the camera (found as the game runs, so unset), the steps to a unit,
 * each background with its share, then how much of every share the room keeps */
function readShares(r: ByteReader): Array<{ layer: number; share: Share }> {
    r.ref();
    const stepsAUnit = r.i32();
    const layers = Array.from({ length: r.i32() }, () => [r.ref().id, r.f32()] as const);
    const [keptAcross, keptUp] = [r.f32(), r.f32()];
    return layers
        .filter(([layer]) => layer !== 0)
        .map(([layer, share]) => {
            const own = inSteps(share, stepsAUnit);
            return { layer, share: [own * keptAcross, own * keptUp] };
        });
}

export function readParallax(game: UnityGame, file: SerializedFile, scene: Scene): Parallax {
    const drifting = new Map<number, { rest: Point; share: Share }>();
    for (const { id, at: rest, on } of scene.scripts(game, CONTROLLER))
        if (on)
            for (const { layer, share } of readShares(game.fields({ file, id })))
                drifting.set(layer, { rest, share });
    return {
        layers: new Set(drifting.keys()),
        moved: (layer, camera) => {
            const drift = drifting.get(layer);
            if (!drift) return [0, 0];
            const { rest, share } = drift;
            return [(camera[0] - rest[0]) * share[0], (camera[1] - rest[1]) * share[1]];
        },
    };
}
