import type { Triangle } from './flat-mesh.js';
import { apply, type Affine } from './scene.js';
import type { SheetPicture } from './sprite.js';
import type { DrawMode, SpriteRow } from './sprite-renderer.js';

/*
 * Draws sprites as the engine's own sprite shader does: the nearest pixel of the picture, times the
 * renderer's tint, over what is there. The canvas is a window on the scene's world; it has no light.
 * Its colours are kept times their alpha until something is put behind them.
 */

export interface Window {
    /** the world's left and top edges */
    readonly left: number;
    readonly top: number;
    /** pixels a unit, across and up */
    readonly acrossUnit: number;
    readonly upUnit: number;
}

export interface Drawn extends Pick<SpriteRow, 'tint' | 'flipX' | 'flipY' | 'mode' | 'size'> {
    readonly at: Affine;
}

const BYTES = 4;
const FULL = 255;

/* A sprite's box in its own units, and how a place in it reads the picture: `u` and `v` count
 * pictures across and up from its bottom left. */
interface Quad {
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
    readonly across: number;
    readonly up: number;
}

function quadOf(picture: SheetPicture, mode: DrawMode, size: readonly [number, number]): Quad {
    const own = [picture.width / picture.perUnit, picture.height / picture.perUnit] as const;
    const [w, h] = mode === 'whole' ? own : size;
    const [across, up] = mode === 'tiled' ? [w / own[0], h / own[1]] : [1, 1];
    const [px, py] = picture.pivot;
    return { x: -px * w, y: -py * h, w, h, across, up };
}

/** From a canvas pixel's middle to the picture: p = p0 + column · px + row · py. */
interface Lookup {
    readonly u0: number;
    readonly ux: number;
    readonly uy: number;
    readonly v0: number;
    readonly vx: number;
    readonly vy: number;
}

export class Canvas {
    readonly pixels: Uint8Array;
    /* the same, a pixel at a time */
    private readonly whole: Uint32Array;

    constructor(
        readonly width: number,
        readonly height: number,
    ) {
        this.pixels = new Uint8Array(width * height * BYTES);
        this.whole = wholePixels(this.pixels);
    }

    /** Whether anything behind it would show. */
    hasGaps(): boolean {
        const { whole } = this;
        const count = whole.length;
        for (let i = 0; i < count; i++) if ((whole[i] ?? 0) >>> 24 !== FULL) return true;
        return false;
    }

    /** Puts `under` behind what is drawn, where that lets it through, and black behind both. */
    putBehind(under: Canvas | null): void {
        const { pixels } = this;
        for (let i = 0; i < pixels.length; i += BYTES) {
            const rest = 1 - (pixels[i + 3] ?? 0) / FULL;
            if (rest === 0) continue;
            if (under)
                for (let c = i; c < i + 3; c++)
                    pixels[c] = (pixels[c] ?? 0) + (under.pixels[c] ?? 0) * rest + 0.5;
            pixels[i + 3] = FULL;
        }
    }

    /** Fills triangles of the world with one opaque colour. */
    fill(triangles: readonly Triangle[], colour: readonly number[], window: Window): void {
        for (const triangle of triangles) {
            const corners = triangle.map(([x, y]) => [
                (x - window.left) * window.acrossUnit,
                (window.top - y) * window.upUnit,
            ]);
            const ys = corners.map(([, y = 0]) => y);
            const first = Math.max(0, Math.ceil(Math.min(ys[0] ?? 0, ys[1] ?? 0, ys[2] ?? 0) - 0.5));
            const last = Math.min(this.height, Math.ceil(Math.max(ys[0] ?? 0, ys[1] ?? 0, ys[2] ?? 0) - 0.5));
            for (let row = first; row < last; row++) this.fillRow(corners, row, colour);
        }
    }

    private fillRow(corners: readonly number[][], row: number, colour: readonly number[]): void {
        const y = row + 0.5;
        const cuts: number[] = [];
        corners.forEach(([ax = 0, ay = 0], i) => {
            const [bx = 0, by = 0] = corners.at(i - 1) ?? [];
            if (ay > y !== by > y) cuts.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
        });
        const [one = 0, other = 0] = cuts;
        const from = Math.max(0, Math.ceil(Math.min(one, other) - 0.5));
        const to = Math.min(this.width, Math.ceil(Math.max(one, other) - 0.5));
        for (let x = from; x < to; x++) {
            const at = (row * this.width + x) * BYTES;
            for (let c = 0; c < 3; c++) this.pixels[at + c] = (colour[c] ?? 0) * FULL + 0.5;
            this.pixels[at + 3] = FULL;
        }
    }

    draw(picture: SheetPicture, sprite: Drawn, window: Window): void {
        const quad = quadOf(picture, sprite.mode, sprite.size);
        const reach = reachOf(quad, sprite);
        /* the pixels whose middles it covers */
        const across = (x: number) => Math.ceil((x - window.left) * window.acrossUnit - 0.5);
        const down = (y: number) => Math.ceil((window.top - y) * window.upUnit - 0.5);
        const [left, right] = [Math.max(0, across(reach.left)), Math.min(this.width, across(reach.right))];
        const [top, bottom] = [Math.max(0, down(reach.top)), Math.min(this.height, down(reach.bottom))];
        if (left >= right || top >= bottom) return;
        const look = lookupOf(quad, sprite, window);
        if (!look) return;
        const from = new Int32Array(right - left);
        const isUpright = look.uy === 0 && look.vx === 0;
        /* most sprites stand upright: where each column reads is the same in every row */
        if (isUpright)
            for (let i = 0; i < from.length; i++)
                from[i] = columnAt(picture, quad, look.u0 + (left + i) * look.ux);
        for (let row = top; row < bottom; row++) {
            const start = row * this.width + left;
            if (isUpright) {
                const line = rowAt(picture, quad, look.v0 + row * look.vy);
                if (line >= 0) this.blendRow(picture.sheet.pixels, { from, line, start }, sprite.tint);
                continue;
            }
            for (let i = 0; i < from.length; i++) {
                const u = look.u0 + (left + i) * look.ux + row * look.uy;
                const v = look.v0 + (left + i) * look.vx + row * look.vy;
                const [column, line] = [columnAt(picture, quad, u), rowAt(picture, quad, v)];
                from[i] = column < 0 || line < 0 ? -1 : line + column;
            }
            this.blendRow(picture.sheet.pixels, { from, line: 0, start }, sprite.tint);
        }
    }

    /* `from` holds where on the sheet's line each pixel is read, or -1; all are counted in pixels */
    private blendRow(
        sheet: Uint8Array,
        { from, line, start }: { from: Int32Array; line: number; start: number },
        tint: Drawn['tint'],
    ): void {
        const { whole } = this;
        const read = wholePixels(sheet);
        const [red, green, blue, alpha] = tint;
        const isPlain = red === 1 && green === 1 && blue === 1 && alpha === 1;
        const count = from.length;
        for (let i = 0; i < count; i++) {
            const column = from[i] ?? -1;
            if (column < 0) continue;
            const pixel = read[line + column] ?? 0;
            const opacity = pixel >>> 24;
            if (opacity === 0) continue;
            if (isPlain && opacity === FULL) whole[start + i] = pixel;
            else this.blend((start + i) * BYTES, pixel, tint);
        }
    }

    private blend(to: number, pixel: number, [red, green, blue, alpha]: Drawn['tint']): void {
        const { pixels } = this;
        const a = ((pixel >>> 24) * alpha) / FULL;
        const rest = 1 - a;
        pixels[to] = (pixel & FULL) * red * a + (pixels[to] ?? 0) * rest + 0.5;
        pixels[to + 1] = ((pixel >> 8) & FULL) * green * a + (pixels[to + 1] ?? 0) * rest + 0.5;
        pixels[to + 2] = ((pixel >> 16) & FULL) * blue * a + (pixels[to + 2] ?? 0) * rest + 0.5;
        pixels[to + 3] = FULL * a + (pixels[to + 3] ?? 0) * rest + 0.5;
    }
}

/* a pixel at a time, not a byte: red is the lowest byte (every machine this runs on is
 * little-endian, as the sandbox's own is) */
const wholePixels = (bytes: Uint8Array): Uint32Array =>
    new Uint32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / BYTES);

/** How far a sprite reaches in the world. */
export interface Reach {
    readonly left: number;
    readonly right: number;
    readonly bottom: number;
    readonly top: number;
}

function reachOf({ x, y, w, h }: Quad, { at, flipX, flipY }: Pick<Drawn, 'at' | 'flipX' | 'flipY'>): Reach {
    let [left, right, bottom, top] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const cx of [x, x + w])
        for (const cy of [y, y + h]) {
            const [px, py] = apply(at, [flipX ? -cx : cx, flipY ? -cy : cy]);
            left = Math.min(left, px);
            right = Math.max(right, px);
            bottom = Math.min(bottom, py);
            top = Math.max(top, py);
        }
    return { left, right, bottom, top };
}

export const reachOfSprite = (picture: SheetPicture, sprite: Omit<Drawn, 'tint'>): Reach =>
    reachOf(quadOf(picture, sprite.mode, sprite.size), sprite);

function lookupOf(quad: Quad, { at, flipX, flipY }: Drawn, window: Window): Lookup | null {
    const det = at.a * at.d - at.b * at.c;
    if (det === 0) return null;
    /* the canvas pixel's middle in the world, then in the sprite's own units, then in its box */
    const [sx, sy] = [1 / window.acrossUnit, -1 / window.upUnit];
    const x0 = window.left + 0.5 * sx - at.e;
    const y0 = window.top + 0.5 * sy - at.f;
    const [mx, my] = [(flipX ? -1 : 1) / det / quad.w, (flipY ? -1 : 1) / det / quad.h];
    return {
        u0: (at.d * x0 - at.b * y0) * mx - quad.x / quad.w,
        ux: at.d * sx * mx,
        uy: -at.b * sy * mx,
        v0: (at.a * y0 - at.c * x0) * my - quad.y / quad.h,
        vx: -at.c * sx * my,
        vy: at.a * sy * my,
    };
}

/* the column on the sheet, or -1 beside the sprite */
function columnAt(picture: SheetPicture, { across }: Quad, u: number): number {
    if (u < 0 || u >= 1) return -1;
    return picture.x + Math.floor(((u * across) % 1) * picture.width);
}

/* the first pixel of the row on the sheet, or -1 above or below the sprite */
function rowAt(picture: SheetPicture, { up }: Quad, v: number): number {
    if (v < 0 || v >= 1) return -1;
    const row = picture.height - 1 - Math.floor(((v * up) % 1) * picture.height);
    return (picture.top + row) * picture.sheet.width;
}

/** Every `by` × `by` pixels as one, their mean, laid on `to` with its corner at `x`, `y`. */
export function copySmaller(
    from: Canvas,
    to: Canvas,
    { x, y, by }: { x: number; y: number; by: number },
): void {
    const [width, height] = [Math.floor(from.width / by), Math.floor(from.height / by)];
    const count = by * by;
    const columns = Math.min(width, to.width - x);
    for (let row = 0; row < Math.min(height, to.height - y); row++) {
        const start = ((y + row) * to.width + x) * BYTES;
        if (by === 1) {
            const at = row * from.width * BYTES;
            to.pixels.set(from.pixels.subarray(at, at + columns * BYTES), start);
            continue;
        }
        for (let i = 0; i < columns * BYTES; i++) {
            const channel = i & 3;
            const left = (((i >> 2) * by) << 2) + channel;
            let sum = count >> 1;
            for (let r = 0; r < by; r++) {
                const line = (row * by + r) * from.width * BYTES + left;
                for (let c = 0; c < by; c++) sum += from.pixels[line + c * BYTES] ?? 0;
            }
            to.pixels[start + i] = sum / count;
        }
    }
}
