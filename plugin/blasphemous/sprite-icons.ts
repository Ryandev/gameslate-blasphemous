import { guard, type AssetOutput } from '@mabelguide/sdk';
import type { UnityGame } from '../unity/game-files.js';
import { need } from '../unity/need.js';
import type { SerializedFile } from '../unity/serialized-file.js';
import { Sprites, trimmed } from '../unity/sprite.js';
import { roomScenes } from './rooms.js';

/** Pictures for Reference, each one sprite as the game draws it: small pixel art, every pixel kept. */

const ICON = { format: 'webp', lossless: true } as const;

/** A picture, and the one sprite it is. */
export interface SpriteIcon {
    /** what the app knows the picture by */
    readonly icon: string;
    readonly sprite: string;
    /** the scene whose file has the sprite; null: the file every scene shares */
    readonly scene: string | null;
    /** the sheet it is cut from, where another has a sprite of that name (in other colours, for some) */
    readonly sheet?: string;
}

/* the file with what only one scene loads is numbered as the scene is */
function fileWith(game: UnityGame, scenes: ReadonlyMap<string, number>, { scene }: SpriteIcon) {
    if (scene === null) return game.file('resources.assets');
    const level = need(scenes.get(scene), () => `the game has no scene ${scene}`);
    return game.file(`sharedassets${level}.assets`);
}

/** `purpose`: 'actor' for those the list of enemies draws. */
export function buildSpriteIcons(
    game: UnityGame,
    icons: readonly SpriteIcon[],
    purpose: 'icon' | 'actor' = 'icon',
): AssetOutput[] {
    const sprites = new Sprites(game);
    const scenes = roomScenes(game);
    const byFile = new Map<SerializedFile, SpriteIcon[]>();
    for (const icon of icons) {
        const file = fileWith(game, scenes, icon);
        byFile.set(file, [...(byFile.get(file) ?? []), icon]);
    }
    return [...byFile].flatMap(([file, wanted]) => {
        const found = sprites.named(file, new Set(wanted.map(w => w.sprite)));
        return wanted.map(({ icon, sprite, sheet }): AssetOutput => {
            const all = (found.get(sprite) ?? []).map(id => ({ file, id }));
            const [picture, another] = all.filter(
                s => sheet === undefined || sprites.find(s).sheet.name === sheet,
            );
            guard(picture !== undefined, () => `no sprite ${sprite}`);
            guard(another === undefined, () => `more than one sprite ${sprite}`);
            const { width, height, pixels } = trimmed(sprites.read(picture));
            return { kind: 'image', id: icon, purpose, width, height, pixels, encoding: ICON };
        });
    });
}
