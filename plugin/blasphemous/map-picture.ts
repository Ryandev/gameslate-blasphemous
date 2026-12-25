import { Canvas } from '../unity/canvas.js';
import type { UnityGame } from '../unity/game-files.js';
import { need } from '../unity/need.js';
import { Sprites } from '../unity/sprite.js';
import type { Rect } from './cell-map.js';
import { type Fit, fitTo, VIEW } from './frame.js';
import { lift, liftFor } from './readable.js';
import { drawCell, PER_UNIT, readRoomArt } from './room-picture.js';
import { roomScenes } from './rooms.js';
import type { Region, Room } from './world.js';

/** A map's rooms as the game draws them, in the frame of the map's drawing. */

/* the most a side: opened, it takes four bytes a pixel of a phone's memory */
const MOST_ON_A_SIDE = 4096;

interface Frame {
    readonly fit: Fit;
    /** the picture's side, in its own pixels */
    readonly side: number;
    /** how many of the game's pixels make one of the picture's, across and up */
    readonly by: number;
}

/* the game's pixels shrink by whole numbers only: anything between blurs some and not others */
function frameOf(places: readonly Rect[]): Frame {
    const fit = fitTo(places);
    const whole = (VIEW / fit.scale) * PER_UNIT;
    const by = Math.ceil(whole / MOST_ON_A_SIDE);
    return { fit, side: Math.round(whole / by), by };
}

/* whole pixels, each cell up to where the next begins */
function boxOn({ fit, side }: Frame, { x, y, w, h }: Rect): Rect {
    const across = (at: number) => Math.round(((at * fit.scale + fit.dx) * side) / VIEW);
    const down = (at: number) => Math.round(((fit.dy - at * fit.scale) * side) / VIEW);
    const [left, top] = [across(x), down(y + h)];
    return { x: left, y: top, w: across(x + w) - left, h: down(y) - top };
}

/** One picture of the regions' rooms, each region made readable by itself. */
export function drawMap(game: UnityGame, regions: readonly Region[]): Canvas {
    const frame = frameOf(regions.flatMap(r => r.rooms.flatMap(room => room.slots.map(s => s.to))));
    const picture = new Canvas(frame.side, frame.side);
    const scenes = roomScenes(game);
    const level = (scene: string) => need(scenes.get(scene), () => `the game has no ${scene}`);
    for (const { rooms } of regions) {
        /* a region's rooms share their sheets of pictures, and few of them with other regions */
        const pictures = new Sprites(game);
        for (const room of rooms) drawRoomOn(room, pictures);
        const cells = rooms.flatMap(room => room.slots.map(slot => ({ room, slot })));
        const boxes = (kept: typeof cells) => kept.map(({ slot }) => boxOn(frame, slot.to));
        const open = cells.filter(({ room, slot }) => !room.isHidden(slot));
        lift(picture, boxes(cells), liftFor(picture, boxes(open)));
    }
    return picture;

    function drawRoomOn({ name, slots, isHidden }: Room, pictures: Sprites): void {
        const art = readRoomArt(game, pictures, {
            deco: level(`${name}_DECO`),
            logic: level(`${name}_LOGIC`),
            cells: slots.map(s => s.from),
        });
        for (const slot of slots)
            drawCell(art, slot.from, {
                on: picture,
                box: boxOn(frame, slot.to),
                by: frame.by,
                isHidden: isHidden(slot),
            });
    }
}
