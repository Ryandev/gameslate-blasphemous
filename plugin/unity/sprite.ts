import { guard } from '@mabelguide/sdk';
import type { FoundObject, UnityGame } from './game-files.js';
import { CLASS, type SerializedFile } from './serialized-file.js';
import { readTexture, type Texture } from './texture.js';

/** A sprite: a rectangle of a sheet of pictures, as the game draws it whole. */

const PIXEL_BYTES = 4;
/* after its place on the sheet: its offset and its border */
const OFFSET_AND_BORDER_BYTES = 8 + 16;
/* what its picture is known by */
const RENDER_KEY_BYTES = 24;

/** Where a sprite is on its sheet, and how big it is drawn. */
export interface SheetPicture {
    readonly name: string;
    readonly sheet: Texture;
    /** its left column and its top row on the sheet, whose top row is first */
    readonly x: number;
    readonly top: number;
    readonly width: number;
    readonly height: number;
    /** pixels a unit of the game's world */
    readonly perUnit: number;
    /** the point of it that stands where its object does, from its bottom left, 0 to 1 */
    readonly pivot: readonly [x: number, y: number];
}

/** A picture without the empty rows and columns around it. */
export function trimmed({ name, width, height, pixels }: Texture): Texture {
    const isEmpty = (x: number, y: number) => pixels[(y * width + x) * PIXEL_BYTES + 3] === 0;
    let [left, top, right, bottom] = [width, height, 0, 0];
    for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
            if (isEmpty(x, y)) continue;
            [left, right] = [Math.min(left, x), Math.max(right, x + 1)];
            [top, bottom] = [Math.min(top, y), Math.max(bottom, y + 1)];
        }
    guard(right > left, () => `${name}: a picture with nothing on it`);
    const kept = new Uint8Array((right - left) * (bottom - top) * PIXEL_BYTES);
    for (let y = top; y < bottom; y++) {
        const row = pixels.subarray((y * width + left) * PIXEL_BYTES, (y * width + right) * PIXEL_BYTES);
        kept.set(row, (y - top) * (right - left) * PIXEL_BYTES);
    }
    return { name, width: right - left, height: bottom - top, pixels: kept };
}

/** Reads sprites, each sheet once. */
export class Sprites {
    private readonly sheets = new Map<string, Texture>();
    private readonly found = new Map<string, SheetPicture>();

    constructor(private readonly game: UnityGame) {}

    /** A sprite cut out of its sheet. */
    read(found: FoundObject): Texture {
        const { name, sheet, x, top, width, height } = this.find(found);
        const pixels = new Uint8Array(width * height * PIXEL_BYTES);
        for (let row = 0; row < height; row++) {
            const from = ((top + row) * sheet.width + x) * PIXEL_BYTES;
            pixels.set(
                sheet.pixels.subarray(from, from + width * PIXEL_BYTES),
                row * width * PIXEL_BYTES,
            );
        }
        return { name, width, height, pixels };
    }

    find({ file, id }: FoundObject): SheetPicture {
        const key = `${file.name}:${id}`;
        const held = this.found.get(key) ?? this.look({ file, id });
        this.found.set(key, held);
        return held;
    }

    /** The sprites of a file that go by these names: their ids there, more than one where a name is
     * used again. */
    named(file: SerializedFile, names: ReadonlySet<string>): Map<string, number[]> {
        const found = new Map<string, number[]>();
        for (const id of file.idsOf(CLASS.sprite)) {
            const name = file.reader(id).string();
            if (names.has(name)) found.set(name, [...(found.get(name) ?? []), id]);
        }
        return found;
    }

    private look({ file, id }: FoundObject): SheetPicture {
        guard(file.classOf(id) === CLASS.sprite, () => `${file.name}: ${id} is no sprite`);
        const r = file.reader(id);
        const name = r.string();
        const [x, y, width, height] = [r.f32(), r.f32(), r.f32(), r.f32()];
        r.skip(OFFSET_AND_BORDER_BYTES);
        const perUnit = r.f32();
        const pivot = [r.f32(), r.f32()] as const;
        r.u32();
        r.bool();
        r.align();
        r.skip(RENDER_KEY_BYTES);
        for (let tags = r.i32(); tags > 0; tags--) r.string();
        /* one packed into an atlas is somewhere else on it, and may be turned */
        guard(r.ref().id === 0, () => `${name}: a sprite in an atlas isn't read`);
        const sheet = this.sheet(this.game.follow(file, r.ref()));
        guard(
            [x, y, width, height].every(n => Number.isInteger(n) && n >= 0) &&
                width > 0 &&
                height > 0 &&
                x + width <= sheet.width &&
                y + height <= sheet.height,
            () => `${name}: ${width}×${height} at ${x},${y} isn't on its sheet`,
        );
        /* its place counts from the sheet's bottom; the sheet is read top row first */
        const top = sheet.height - y - height;
        return { name, sheet, x, top, width, height, perUnit, pivot };
    }

    private sheet(found: FoundObject): Texture {
        const key = `${found.file.name}:${found.id}`;
        const sheet = this.sheets.get(key) ?? readTexture(found);
        this.sheets.set(key, sheet);
        return sheet;
    }
}
