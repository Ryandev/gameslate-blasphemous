import { guard } from '@mabelguide/sdk';
import type { FoundObject, UnityGame } from './game-files.js';
import { need } from './need.js';

/*
 * I2 Localization's term table (a LanguageSource on a prefab): each term's text in every language,
 * in the order of the languages listed after the terms.
 */

const LANGUAGE_SOURCE = 'I2.Loc.LanguageSource';

/** The English text of every term that has one. */
export function readTerms(game: UnityGame, prefab: FoundObject): ReadonlyMap<string, string> {
    const r = game.fields(game.component(prefab, s => s === LANGUAGE_SOURCE));
    /* the Google sheet it is written from: three strings of ids and one of a version, then how
     * often it updates and after how long */
    for (let i = 0; i < 4; i++) r.string();
    r.skip(8);
    const terms = Array.from({ length: r.i32() }, () => {
        const term = r.string();
        r.i32();
        r.string();
        const texts = Array.from({ length: r.i32() }, () => r.string());
        for (let touch = r.i32(); touch > 0; touch--) r.string();
        r.skip(r.i32());
        r.align();
        return { term, texts };
    });
    const languages = Array.from({ length: r.i32() }, () => {
        const name = r.string();
        r.string();
        r.u8();
        r.align();
        return name;
    });
    const at = languages.indexOf('English');
    guard(at >= 0, 'the game lists no English');
    const english = new Map<string, string>();
    for (const { term, texts } of terms) {
        const text = need(texts[at], () => `the term ${term} has no English slot`).trim();
        if (text !== '') english.set(term, text);
    }
    return english;
}
