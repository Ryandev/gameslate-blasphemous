import fs from 'node:fs';
import { guard } from '@mabelguide/sdk';
import { readCellMap } from '../../plugin/blasphemous/cell-map.js';
import { UnityGame } from '../../plugin/unity/game-files.js';
import { compareLog, readLog } from './compare.js';

/* yarn probe:compare <run.jsonl>, with BLASPHEMOUS_DATA naming the player's data.unity3d */
const [logFile] = process.argv.slice(2);
const dataFile = process.env.BLASPHEMOUS_DATA;
if (logFile === undefined || dataFile === undefined) {
    console.error('usage: BLASPHEMOUS_DATA=<data.unity3d> yarn probe:compare <run.jsonl>');
    process.exitCode = 1;
} else {
    const fd = fs.openSync(dataFile, 'r');
    const game = new UnityGame({
        name: 'data.unity3d',
        size: fs.fstatSync(fd).size,
        read: (offset, length) => {
            const out = new Uint8Array(length);
            const got = fs.readSync(fd, out, 0, length, offset);
            guard(got === length, 'the file ends early');
            return out;
        },
    });
    const { samples, others } = readLog(fs.readFileSync(logFile, 'utf8'));
    for (const line of others) console.log(line);
    console.log(`${samples.length} samples`);
    for (const { question, passed, asked } of compareLog(samples, readCellMap(game)))
        console.log(`${passed} of ${asked}: ${question}`);
}
