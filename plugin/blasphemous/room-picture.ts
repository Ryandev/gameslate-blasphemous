import type { UnityGame } from '../unity/game-files.js';
import { Canvas, copySmaller, reachOfSprite, type Reach, type Window } from '../unity/canvas.js';
import { type Point, Scene, type SceneSprite, type SceneSurface } from '../unity/scene.js';
import type { SheetPicture, Sprites } from '../unity/sprite.js';
import { extent } from '@mabelguide/sdk';
import type { Rect } from './cell-map.js';
import { readParallax, type Parallax } from './parallax.js';
import { COVER_SCRIPTS } from './rooms.js';

/*
 * A room as the game draws it: the sprites and plain surfaces of its `_DECO` scene, and what covers
 * its hidden places, from `_LOGIC`. No light, fog, people, enemies or things to pick up.
 */

/** Pixels a unit, as the game's own pictures are drawn. */
export const PER_UNIT = 32;

interface RoomSprite extends SceneSprite {
    readonly picture: SheetPicture;
    readonly isCover: boolean;
    /** the background it moves with, if any */
    readonly background: number | null;
}

export interface RoomArt {
    readonly sprites: readonly RoomSprite[];
    /** the furthest first */
    readonly surfaces: readonly SceneSurface[];
    readonly parallax: Parallax;
    /** the backgrounds drawn, in every cell, where the camera there would have them */
    readonly following: ReadonlySet<number>;
}

export function readRoomArt(
    game: UnityGame,
    pictures: Sprites,
    { deco, logic, cells }: { deco: number; logic: number; cells: readonly Rect[] },
): RoomArt {
    const decoFile = game.scene(deco);
    const scene = new Scene(decoFile);
    const parallax = readParallax(game, decoFile, scene);
    const sprites = scene.sprites().map(
        (s): RoomSprite => ({
            ...s,
            picture: pictures.find(game.follow(decoFile, s.sprite)),
            isCover: false,
            background: scene.rootAmong(s.gameObject, parallax.layers),
        }),
    );
    const logicFile = game.scene(logic);
    const things = new Scene(logicFile);
    const covers = new Set(things.scripts(game, COVER_SCRIPTS).map(s => s.gameObject));
    if (covers.size > 0)
        for (const s of things.sprites())
            if (things.isUnder(s.gameObject, covers)) {
                const picture = pictures.find(game.follow(logicFile, s.sprite));
                sprites.push({ ...s, picture, isCover: true, background: null });
            }
    const surfaces = scene.surfaces(game).sort((a, b) => b.depth - a.depth);
    return {
        sprites: inDrawingOrder(sprites, surfaces),
        surfaces,
        parallax,
        following: backgroundsThatFollow(sprites, parallax, cells),
    };
}

/* a background that moves by at least this part of the camera's own move is a far one */
const FAR = 0.5;
/* a far one that stops this short of the room's end still runs the length of it */
const NEARLY = 1;

/*
 * A far background is painted a screen or two wide, and goes with the camera. Drawn where it
 * stands it would end in the middle of a cell; one painted as long as the room needs no moving.
 */
function backgroundsThatFollow(
    sprites: readonly RoomSprite[],
    parallax: Parallax,
    cells: readonly Rect[],
): Set<number> {
    const room = reachOfAll(
        cells.map(c => ({ left: c.x, right: c.x + c.w, bottom: c.y, top: c.y + c.h })),
    );
    const isShort = (layer: number): boolean => {
        const own = sprites.filter(s => s.background === layer);
        if (own.length === 0) return false;
        const reach = reachOfAll(own.map(s => reachOfSprite(s.picture, s)));
        const [from, to] = [parallax.moved(layer, [0, 0]), parallax.moved(layer, [1, 1])];
        const [across, up] = [to[0] - from[0], to[1] - from[1]];
        return (
            (across >= FAR &&
                (reach.left > room.left + NEARLY || reach.right < room.right - NEARLY)) ||
            (up >= FAR && (reach.bottom > room.bottom + NEARLY || reach.top < room.top - NEARLY))
        );
    };
    return new Set([...parallax.layers].filter(isShort));
}

function reachOfAll(all: readonly Reach[]): Reach {
    const none = 'nothing reaches anywhere';
    return {
        left: extent(all.map(r => r.left), none).min,
        right: extent(all.map(r => r.right), none).max,
        bottom: extent(all.map(r => r.bottom), none).min,
        top: extent(all.map(r => r.top), none).max,
    };
}

/* A surface is solid, and the engine draws nothing through it: what is behind it goes first,
 * whatever its layer. */
const surfacesBehind = (surfaces: readonly SceneSurface[], depth: number): number =>
    surfaces.filter(s => s.depth >= depth).length;

function inDrawingOrder(sprites: RoomSprite[], surfaces: readonly SceneSurface[]): RoomSprite[] {
    const band = new Map(sprites.map(s => [s, surfacesBehind(surfaces, s.depth)]));
    return sprites.sort(
        (a, b) =>
            (band.get(a) ?? 0) - (band.get(b) ?? 0) ||
            a.layer - b.layer ||
            a.order - b.order ||
            b.depth - a.depth,
    );
}

interface View {
    readonly window: Window;
    readonly isHidden: boolean;
    readonly camera: Point;
    /** every background where the camera has it, not only the far ones */
    readonly allFollow: boolean;
}

function drawRoom(art: RoomArt, canvas: Canvas, { window, isHidden, camera, allFollow }: View): void {
    let next = 0;
    const fillUpTo = (count: number) => {
        for (; next < count; next++) {
            const surface = art.surfaces[next];
            if (surface) canvas.fill(surface.triangles, surface.colour, window);
        }
    };
    for (const sprite of art.sprites) {
        fillUpTo(surfacesBehind(art.surfaces, sprite.depth));
        /* a hidden place shows once it is found: its cover is gone by then */
        if (isHidden && sprite.isCover) continue;
        const { background } = sprite;
        if (background === null || !(allFollow || art.following.has(background))) {
            canvas.draw(sprite.picture, sprite, window);
            continue;
        }
        const [x, y] = art.parallax.moved(background, camera);
        const at = { ...sprite.at, e: sprite.at.e + x, f: sprite.at.f + y };
        canvas.draw(sprite.picture, { ...sprite, at }, window);
    }
    fillUpTo(art.surfaces.length);
}

/* Each pixel of the picture is the mean of this many of the game's, across and up. Fewer loses a
 * ladder's rungs; more shows no better, and takes the biggest maps minutes. */
const MOST_SAMPLES = 4;

/** Draws one of the room's cells on the picture of its map. */
export function drawCell(
    art: RoomArt,
    from: Rect,
    { on, box, by, isHidden }: { on: Canvas; box: Rect; by: number; isHidden: boolean },
): void {
    const samples = Math.min(by, MOST_SAMPLES);
    const cell = new Canvas(box.w * samples, box.h * samples);
    const view: View = {
        window: {
            left: from.x,
            top: from.y + from.h,
            acrossUnit: cell.width / from.w,
            upUnit: cell.height / from.h,
        },
        isHidden,
        camera: [from.x + from.w / 2, from.y + from.h / 2],
        allFollow: false,
    };
    drawRoom(art, cell, view);
    cell.putBehind(behind(art, cell, view));
    copySmaller(cell, on, { x: box.x, y: box.y, by: samples });
}

/* The nearer backgrounds are drawn where they stand, so that they run on from one cell to the next.
 * That leaves gaps at a room's ends, where the camera would have moved them: those show what it
 * would. */
function behind(art: RoomArt, cell: Canvas, view: View): Canvas | null {
    if (!cell.hasGaps()) return null;
    const under = new Canvas(cell.width, cell.height);
    drawRoom(art, under, { ...view, allFollow: true });
    return under;
}
