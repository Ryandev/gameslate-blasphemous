import { ByteWriter } from './archive.fixtures.js';
import { script, type FakeThing } from './game.fixtures.js';

/** A prefab carrying a made-up I2 language table: Spanish first, then English. */
export function languages(
    terms: Readonly<Record<string, string>>,
    fields = languageFields(terms),
): FakeThing {
    return { components: [script('Other'), script('I2.Loc.LanguageSource', fields)] };
}

function languageFields(terms: Readonly<Record<string, string>>): ByteWriter {
    const w = new ByteWriter().string('').string('').string('').string('').i32(0, 0);
    const all = Object.entries(terms);
    w.i32(all.length);
    for (const [term, english] of all) {
        w.string(term).i32(0).string('');
        w.i32(2).string(`es:${english}`).string(english);
        w.i32(0).i32(2).bytes([0, 0]).align();
    }
    w.i32(2);
    for (const name of ['Spanish', 'English']) w.string(name).string('').u8(0).align();
    return w;
}
