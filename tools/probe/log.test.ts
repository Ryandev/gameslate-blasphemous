import { expect, it } from 'vitest';
import type { MapCell } from '../../plugin/blasphemous/cell-map.js';
import { compareLog, readLog } from './compare.js';
import { NOT_A_ROOM, UNLISTED, type Sample } from './game-reader.js';
import { SampleLog, whyOf } from './log.js';

const sample = (over: Partial<Sample> = {}): Sample => ({
    position: [5, 5],
    room: 'D31Z01S01',
    cell: '0,0',
    revealed: ['0,0'],
    ...over,
});
const cell = (column: number, room: string): MapCell => ({
    column,
    row: 0,
    room,
    hasPrieDieu: false,
    world: { x: column * 20, y: 0, w: 20, h: 11 },
});
const CELLS = [cell(0, 'D31Z01S01'), cell(1, 'D31Z01S01'), cell(2, 'D31Z01S02')];

it('writes a line only when something changed, with the cells that did', () => {
    const log = new SampleLog();
    expect(log.line(1, sample())).toMatchObject({ s: 1, revealed: 1, added: ['0,0'] });
    expect(log.line(2, sample())).toBeNull();
    expect(log.line(3, sample({ position: [6, 5] }))).toMatchObject({ added: [], removed: [] });
    expect(log.line(4, sample({ position: [6, 5], revealed: ['1,0'] }))).toMatchObject({
        added: ['1,0'],
        removed: ['0,0'],
    });
});

it('says nothing of the cells while no map is loaded', () => {
    const log = new SampleLog();
    log.line(1, sample());
    expect(log.line(2, sample({ revealed: null }))).toMatchObject({
        revealed: null,
        added: [],
        removed: [],
    });
    expect(log.line(3, sample())).toMatchObject({ revealed: 1, added: [] });
});

it('keeps a system error’s path out of the log', () => {
    const e = Object.assign(new Error('ENOENT: no such file, /home/user/x'), { code: 'ENOENT' });
    expect(whyOf(e)).toBe('ENOENT');
    expect(whyOf(new Error('no field x'))).toBe('no field x');
});

const passes = (samples: Sample[]) => {
    const log = new SampleLog();
    const text = samples.map((s, i) => JSON.stringify(log.line(i, s))).join('\n');
    return compareLog(readLog(text).samples, CELLS).map(s => `${s.passed}/${s.asked}`);
};
const walk = [
    sample(),
    sample({ position: [25, 5], cell: '1,0', revealed: ['0,0', '1,0'] }),
    sample({ position: [45, 5], cell: '2,0', room: 'D31Z01S02', revealed: ['0,0', '1,0', '2,0'] }),
];

it('finds a true log holds together with the map file', () => {
    expect(passes(walk)).toEqual(['3/3', '3/3', '3/3', '3/3', '2/2']);
});

it.each<[string, Partial<Sample>, string[]]>([
    ['position', { position: [500, 5] }, ['3/3', '2/3', '2/3', '3/3', '2/2']],
    ['room', { room: 'D31Z01S01' }, ['3/3', '2/3', '3/3', '3/3', '2/2']],
    ['cell', { cell: '0,0' }, ['3/3', '3/3', '2/3', '3/3', '1/2']],
    ['revealed cells', { revealed: ['0,0', '1,0', '9,9'] }, ['3/3', '3/3', '3/3', '2/3', '1/2']],
    ['room as none of the map’s', { room: NOT_A_ROOM }, ['2/3', '2/3', '3/3', '3/3', '2/2']],
    ['cell as none of the map’s', { cell: UNLISTED }, ['3/3', '3/3', '2/3', '3/3', '1/2']],
])('shows a misread %s', (_, wrong, scores) => {
    expect(passes([...walk.slice(0, 2), { ...sample(walk[2]), ...wrong }])).toEqual(scores);
});

it('keeps the log’s troubles for the reader', () => {
    const { others } = readLog('{"s":1,"note":"started"}\n{"s":2,"trouble":"x","why":"y"}\n');
    expect(others).toHaveLength(2);
});
