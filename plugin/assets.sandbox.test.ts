import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isValidAssetOutput } from '@mabelguide/sdk';
import { buildPlugin } from '@mabelguide/sdk/build';
import { AssetSandbox, InputSet, loadQuickJs, readPluginManifest } from '@mabelguide/sdk/host';
import { expect, it } from 'vitest';
import assets from './assets.js';
import { ENEMIES, enemyKey } from './blasphemous/enemies.js';
import { CARRIED_ITEMS } from './blasphemous/items.js';
import { withEnemies } from './blasphemous/world.fixtures.js';
import { ByteWriter, fakeSerializedFile, inputOf } from './unity/archive.fixtures.js';

/* Building the bundle and starting the sandbox ran past vitest's 5 s default under load in
 * mabelguide-n64 (2026-12-06): this test gets room for its own work. */
const BUILD_AND_SANDBOX_TIMEOUT_MS = 60_000;
/*
 * A clock that never moves: this test isn't about the sandbox's time budgets, and on the real
 * clock a load slow on a loaded machine was cut off as over its budget (2026-12-18). The core
 * holds each budget with its own test.
 */
const stillClock = (): number => 0;

const DATA_FILE = 'Blasphemous_Data/data.unity3d';

/* the made-up world, with a one-pixel logo */
const archive = () => {
    const logo = new ByteWriter().string('PressAnybutton').i32(0, 0, 1, 1, 4, 4, 1, 0);
    logo.bytes(new Uint8Array(40)).i32(4).bytes([9, 9, 9, 255]);
    const file = fakeSerializedFile([{ id: 1, classId: 28, data: logo.done() }]);
    const input = withEnemies().file('sharedassets0.assets', file).build();
    return input.read(0, input.size);
};
const OUTPUTS = [
    'floorplan:whole-map',
    'floorplan:d32z04',
    'floorplan:d31z01',
    'location:cvstodia',
    'image:title_logo',
    ...CARRIED_ITEMS.map(item => `image:${item.icon}`),
    'notes:lists',
    'labels:bosses',
    /* file by file: the shared one's, then each scene's */
    ...[...ENEMIES.filter(e => e.scene === null), ...ENEMIES.filter(e => e.scene !== null)].map(
        e => `image:${enemyKey(e)}`,
    ),
    'notes:enemies',
    /* each picture brings the place again, so that the app looks for it (BLAS-27) */
    'location:cvstodia',
    'image:d31z01',
    'location:cvstodia',
    'image:d32z04',
    'location:cvstodia',
    'image:whole-map',
];
const PARTS = [
    'map',
    'logo',
    'items',
    'enemies',
    'people',
    'picture-d31z01',
    'picture-d32z04',
    'picture-whole-map',
];

/* the made-up world hasn't the real rooms these are cut from: manual.test.ts builds them, by the
 * code the enemies' go through here */
const isBuilt = ({ id }: { readonly id: string }): boolean => id !== 'people';

it(
    'lists and builds the map, the logo, the lists, then the pictures in the sandbox (BLAS-27)',
    async () => {
        const out = fs.mkdtempSync(path.join(os.tmpdir(), 'blasphemous-assets-'));
        await buildPlugin({ srcDir: path.resolve(__dirname), outDir: out, testedWith: ['test'] });
        const read = readPluginManifest(out);
        if ('problem' in read) throw new Error(read.problem);
        const assetsFile = read.manifest.assets?.file;
        if (assetsFile === undefined) throw new Error('the build made no assets bundle');

        const gameDir = fs.mkdtempSync(path.join(os.tmpdir(), 'blasphemous-files-'));
        const dataPath = path.join(gameDir, DATA_FILE);
        fs.mkdirSync(path.dirname(dataPath));
        fs.writeFileSync(dataPath, archive());
        const inputs = new InputSet([dataPath], gameDir);
        const sandbox = new AssetSandbox(await loadQuickJs(), {
            name: 'blasphemous',
            code: fs.readFileSync(path.join(out, assetsFile), 'utf8'),
            inputs,
            log: () => {},
            now: stillClock,
        });
        try {
            expect(sandbox.games()).toEqual(['blasphemous']);
            const { assets: listed } = sandbox.list('blasphemous', 'folder');
            expect(listed.map(a => a.id)).toEqual(PARTS);
            const outputs = listed.filter(isBuilt).flatMap(a => sandbox.build('blasphemous', a.id).outputs);
            expect(outputs.map(o => `${o.kind}:${o.id}`)).toEqual(OUTPUTS);
        } finally {
            sandbox.dispose();
            inputs.close();
        }
    },
    BUILD_AND_SANDBOX_TIMEOUT_MS,
);

const extractorOf = () => {
    const extractor = assets.extractors.get('blasphemous')?.();
    if (extractor === undefined) throw new Error('no extractor for the game');
    return extractor;
};

it('builds what the core takes', () => {
    const input = [inputOf(DATA_FILE, archive())];
    const outputs = PARTS.filter(id => isBuilt({ id })).flatMap(id =>
        extractorOf().buildAsset(id, input),
    );
    expect(outputs.map(isValidAssetOutput)).toEqual(OUTPUTS.map(() => true));
    expect(() => extractorOf().buildAsset('other', input)).toThrow('no asset "other"');
    expect(() => extractorOf().buildAsset('picture-other', input)).toThrow('no map "other"');
    /* the core takes one format for all of a game's images */
    const formats = outputs.map(o => (o.kind === 'image' ? o.encoding?.format : 'webp'));
    expect(new Set(formats)).toEqual(new Set(['webp']));
    /* every part of the build: room, not a budget */
}, BUILD_AND_SANDBOX_TIMEOUT_MS);

it.each([
    ['no such file', 'other.bin', 'no data.unity3d here'],
    ['a file that is something else', DATA_FILE, "data.unity3d isn't a Unity archive"],
])('says why it builds nothing from %s', (_, name, note) => {
    const input = inputOf(name, new Uint8Array(300));
    expect(extractorOf().listAssets([input], 'folder')).toEqual({ assets: [], notes: [note] });
});
