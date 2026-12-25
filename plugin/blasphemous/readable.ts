import type { Canvas } from '../unity/canvas.js';
import type { Rect } from './cell-map.js';

/*
 * Some regions are painted almost black: right on a television in a dark room, and unreadable on a
 * phone. Their shadows are lifted by one curve for the whole region, worked out from its own
 * rooms. A region that reads as it is painted is left alone, and so is anything bright.
 */

const BYTES = 4;
const LEVELS = 256;
/* anything as bright as this stays as painted */
const BRIGHT = 160;
/* how bright the lit parts of a region's darkest rooms come out */
const READABLE = 64;
/* more than this turns the painted shadows to flat grey */
const MOST = 8;
/* one cell in ten may be darker still: a room with no light in it at all doesn't set the curve */
const DARKEST_ROOMS = 0.1;
const LIT = 0.9;
const SHADOW = 0.05;
/* what is a little darker than the shadows goes to black, which keeps the ground apart from them */
const BELOW_SHADOW = 0.8;
/* counting every pixel says no more than counting these */
const COUNTED = 3;

export interface Lift {
    /** what is this dark is drawn black */
    readonly black: number;
    /** how many times brighter the darkest shadows get; 1 leaves the region as painted */
    readonly strength: number;
}

/* the value that this part of them, 0 to 1, doesn't pass */
function quantile(counts: Uint32Array, part: number): number {
    const total = counts.reduce((sum, n) => sum + n, 0);
    let seen = 0;
    const at = counts.findIndex(n => (seen += n) > total * part);
    return Math.max(at, 0);
}

/* a pixel is as bright as its brightest colour */
function brightnessIn({ pixels, width }: Canvas, box: Rect): Uint32Array {
    const counts = new Uint32Array(LEVELS);
    for (let y = box.y; y < box.y + box.h; y += COUNTED)
        for (let x = box.x; x < box.x + box.w; x += COUNTED) {
            const at = (y * width + x) * BYTES;
            const level = Math.max(pixels[at] ?? 0, pixels[at + 1] ?? 0, pixels[at + 2] ?? 0);
            counts[level] = (counts[level] ?? 0) + 1;
        }
    return counts;
}

const lowOf = (levels: number[]): number =>
    levels.sort((a, b) => a - b)[Math.floor(levels.length * DARKEST_ROOMS)] ?? BRIGHT;

/** How much to lift a region, from where its cells are on the picture. */
export function liftFor(picture: Canvas, cells: readonly Rect[]): Lift {
    const counts = cells.map(cell => brightnessIn(picture, cell));
    const lit = lowOf(counts.map(c => quantile(c, LIT)));
    if (lit >= READABLE) return { black: 0, strength: 1 };
    const black = Math.floor(lowOf(counts.map(c => quantile(c, SHADOW))) * BELOW_SHADOW);
    const from = Math.max(lit - black, 1) / (BRIGHT - black);
    const to = READABLE / BRIGHT;
    return { black, strength: Math.min(MOST, (to * (1 - from)) / (from * (1 - to))) };
}

/** How bright a level comes out. */
export function lifted(level: number, { black, strength }: Lift): number {
    if (level >= BRIGHT || strength === 1) return level;
    const part = Math.max(level - black, 0) / (BRIGHT - black);
    return (BRIGHT * strength * part) / (1 + (strength - 1) * part);
}

/** Lifts these parts of the picture, each colour as it was but brighter. */
export function lift(picture: Canvas, cells: readonly Rect[], by: Lift): void {
    if (by.strength === 1) return;
    /* by a pixel's brightness, then by the level of the colour */
    const table = new Uint8Array(BRIGHT * LEVELS);
    for (let level = 1; level < BRIGHT; level++) {
        const times = lifted(level, by) / level;
        for (let colour = 0; colour <= level; colour++)
            table[level * LEVELS + colour] = colour * times + 0.5;
    }
    const { pixels, width } = picture;
    for (const { x, y, w, h } of cells)
        for (let row = y; row < y + h; row++)
            for (let at = (row * width + x) * BYTES, end = at + w * BYTES; at < end; at += BYTES) {
                const [r, g, b] = [pixels[at] ?? 0, pixels[at + 1] ?? 0, pixels[at + 2] ?? 0];
                const level = r > g ? (r > b ? r : b) : g > b ? g : b;
                if (level >= BRIGHT) continue;
                pixels[at] = table[level * LEVELS + r] ?? 0;
                pixels[at + 1] = table[level * LEVELS + g] ?? 0;
                pixels[at + 2] = table[level * LEVELS + b] ?? 0;
            }
}
