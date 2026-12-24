import { guard } from '@gameslate/sdk';
import type { FoundObject, UnityGame } from './game-files.js';
import { CLASS } from './serialized-file.js';
import { readTexture, type Texture } from './texture.js';

/** A sprite: a rectangle of a sheet of pictures, as the game draws it whole. */

const PIXEL_BYTES = 4;
/* after its place on the sheet: its offset, border, pixels a unit, pivot and how far it is widened */
const BEFORE_POLYGON_BYTES = 8 + 16 + 4 + 8 + 4;
/* what its picture is known by */
const RENDER_KEY_BYTES = 24;

/** Reads sprites, each sheet once. */
export class Sprites {
    private readonly sheets = new Map<string, Texture>();

    constructor(private readonly game: UnityGame) {}

    read({ file, id }: FoundObject): Texture {
        guard(file.classOf(id) === CLASS.sprite, () => `${file.name}: ${id} is no sprite`);
        const r = file.reader(id);
        const name = r.string();
        const [x, y, width, height] = [r.f32(), r.f32(), r.f32(), r.f32()];
        r.skip(BEFORE_POLYGON_BYTES);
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
        const pixels = new Uint8Array(width * height * PIXEL_BYTES);
        /* its place counts from the sheet's bottom; the sheet is read top row first */
        const top = sheet.height - y - height;
        for (let row = 0; row < height; row++) {
            const from = ((top + row) * sheet.width + x) * PIXEL_BYTES;
            pixels.set(
                sheet.pixels.subarray(from, from + width * PIXEL_BYTES),
                row * width * PIXEL_BYTES,
            );
        }
        return { name, width, height, pixels };
    }

    private sheet(found: FoundObject): Texture {
        const key = `${found.file.name}:${found.id}`;
        const sheet = this.sheets.get(key) ?? readTexture(found);
        this.sheets.set(key, sheet);
        return sheet;
    }
}
