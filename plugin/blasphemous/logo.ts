import { guard } from '@mabelguide/sdk';
import type { UnityGame } from '../unity/game-files.js';
import { CLASS } from '../unity/serialized-file.js';
import { readTexture, type Texture } from '../unity/texture.js';

/** The title screen's "Blasphemous", for the app's header, cut to its drawn part. */

export const LOGO_ICON_ID = 'title_logo';

const TITLE_SCENE = 'Assets/#Design/Scenes/UI/Landing.unity';
/* the developers' own name for the logo's texture */
const LOGO_TEXTURE = 'PressAnybutton';
const PIXEL_BYTES = 4;
const ALPHA = 3;

export function readLogo(game: UnityGame): Texture {
    const level = game.scenes.indexOf(TITLE_SCENE);
    guard(level >= 0, 'the game has no title scene');
    const file = game.file(`sharedassets${level}.assets`);
    for (const id of file.idsOf(CLASS.texture))
        if (file.reader(id).string() === LOGO_TEXTURE) return cropped(readTexture({ file, id }));
    throw new Error(`the title scene has no texture ${LOGO_TEXTURE}`);
}

/** The picture without its clear edges. */
export function cropped(picture: Texture): Texture {
    const { name, width, height, pixels } = picture;
    let [left, top, right, bottom] = [width, height, -1, -1];
    for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
            if (pixels[(y * width + x) * PIXEL_BYTES + ALPHA] === 0) continue;
            left = Math.min(left, x);
            right = Math.max(right, x);
            top = Math.min(top, y);
            bottom = Math.max(bottom, y);
        }
    guard(right >= 0, () => `${name} draws nothing`);
    const [w, h] = [right - left + 1, bottom - top + 1];
    const out = new Uint8Array(w * h * PIXEL_BYTES);
    for (let y = 0; y < h; y++) {
        const from = ((top + y) * width + left) * PIXEL_BYTES;
        out.set(pixels.subarray(from, from + w * PIXEL_BYTES), y * w * PIXEL_BYTES);
    }
    return { name, width: w, height: h, pixels: out };
}
