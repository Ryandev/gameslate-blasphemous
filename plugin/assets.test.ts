import path from 'node:path';
import { build } from 'esbuild';
import { expect, it } from 'vitest';

/* The app asks every player to build the maps again when this code changes at all, which takes minutes. */
it('takes none of the app’s words into the map builder, which a change of one would make new', async () => {
    const { metafile } = await build({
        entryPoints: [path.resolve(__dirname, 'assets.ts')],
        bundle: true,
        write: false,
        metafile: true,
        logLevel: 'silent',
    });
    const files = Object.keys(metafile.inputs).map(f => path.basename(f));
    expect(files).toContain('extractor.ts');
    const words = ['pack.ts', 'manual-text.ts', 'manual.ts', 'walkthrough.ts', 'boss-missions.ts', 'enemy-list.ts'];
    expect(files.filter(f => words.includes(f))).toEqual([]);
});
