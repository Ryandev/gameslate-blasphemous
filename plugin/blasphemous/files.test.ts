import fs from 'node:fs';
import path from 'node:path';
import {
    actorFilterEntryProblems,
    ActorNotesFileSchema,
    guard,
    isValidAssetOutput,
    type AssetOutput,
    type InputFile,
} from '@mabelguide/sdk';
import { beforeAll, describe, expect, it } from 'vitest';
import { componentsOf, UnityGame } from '../unity/game-files.js';
import { need } from '../unity/need.js';
import { readCellMap, zoneOf } from './cell-map.js';
import { blasphemousExtractor } from './extractor.js';
import type { ByteReader } from '../unity/byte-reader.js';
import { Scene } from '../unity/scene.js';
import { CLASS, type SerializedFile } from '../unity/serialized-file.js';
import { readSpriteRenderer } from '../unity/sprite-renderer.js';
import { Sprites } from '../unity/sprite.js';
import { AREAS } from './areas.js';
import { ENEMIES } from './enemies.js';
import { ENEMY_LIST } from './enemy-list.js';
import { enemyNotes, NOWHERE_BY_ITSELF, readEnemyZones, scriptsOfSpawn, startOf } from './enemy-notes.js';
import { ARENAS, BOSSES } from './bosses.js';
import { GATES } from './gates.js';
import { CHERUBS } from './cherubs.js';
import { CARRIED, itemIds } from './items.js';
import { PEOPLE, STANDS } from './people.js';
import { SHRINES } from './shrines.js';
import { isBoss } from './manual.js';
import { BOSS_TEXT, LAST_BOSSES } from './manual-text.js';
import { ID, IN_CORNERS } from './foes.js';
import { DRAWN, POSES } from './sight.js';
import { readNames } from './names.js';
import { PORTRAITS } from './portraits.js';
import { buildSpriteIcons } from './sprite-icons.js';
import { SCENES, STEP_PINS, TOMB, TOMB_CELL, TOMB_WALL } from './step-places.js';
import { SAVE_MARKS } from './quest-marks.js';
import { fitTo, VIEW } from './frame.js';
import { drawMap } from './map-picture.js';
import { buildWorldMap, WHOLE_MAP_ID } from './map.js';
import { regionPins } from './pins.js';
import { groundOf } from './room-ground.js';
import { readContents, roomScenes } from './rooms.js';
import { slotNearest } from './slots.js';
import { readWorld, type World } from './world.js';

/*
 * The player's own files, when BLASPHEMOUS_DATA names their data.unity3d. No count, place or name
 * from the game is written here: what is expected comes from another part of the same files.
 */
const DATA = process.env.BLASPHEMOUS_DATA;
/* a real archive of gigabytes on a loaded machine: room, not a budget */
const FILES_TIMEOUT_MS = 240_000;

function fileOnDisk(file: string): InputFile {
    const fd = fs.openSync(file, 'r');
    return {
        name: 'Blasphemous_Data/data.unity3d',
        size: fs.fstatSync(fd).size,
        read: (offset, length) => {
            const out = new Uint8Array(length);
            const got = fs.readSync(fd, out, 0, length, offset);
            guard(got === length, 'the file ends early');
            return out;
        },
    };
}

/* the whole name, not the start of a longer one */
const hasName = (text: string, name: string): boolean =>
    new RegExp(`(?<![A-Z0-9_])${name}(?!_)`).test(text);

describe.runIf(DATA)("the player's files", () => {
    let input: InputFile;
    let game: UnityGame;
    let world: World;
    let outputs: AssetOutput[];

    beforeAll(() => {
        input = fileOnDisk(DATA ?? '');
        game = new UnityGame(input);
        world = readWorld(game);
        const extractor = blasphemousExtractor();
        const { assets } = extractor.listAssets([input], 'folder');
        /* the pictures are drawn one at a time below: together they are gigabytes */
        const parts = assets.filter(a => !a.id.startsWith('picture-'));
        outputs = parts.flatMap(a => extractor.buildAsset(a.id, [input]));
    }, FILES_TIMEOUT_MS);

    it('build outputs the core takes', () => {
        expect(outputs.filter(o => !isValidAssetOutput(o))).toEqual([]);
        expect(outputs.map(o => o.kind)).toContain('image');
    });

    it('draw every room of the game’s map, each with something solid', () => {
        const cells = readCellMap(game);
        const rooms = world.regions.flatMap(r => r.rooms);
        expect(new Set(rooms.map(r => r.name))).toEqual(new Set(cells.map(c => c.room)));
        expect(new Set(world.regions.map(r => r.zone))).toEqual(
            new Set(cells.map(c => zoneOf(c.room))),
        );
        expect(rooms.filter(r => !r.shapes.some(s => s.kind === 'solid'))).toEqual([]);
    });

    it('draw something in every cell of every map’s picture, and nothing round them (BLAS-24)', () => {
        const blank: string[] = [];
        for (const region of world.regions) {
            const { pixels, width, height } = drawMap(game, [region]);
            expect(width).toBe(height);
            const slots = region.rooms.flatMap(r => r.slots);
            const fit = fitTo(slots.map(s => s.to));
            const at = (units: number) => Math.round((units * width) / VIEW);
            for (const { cell, to } of slots) {
                const left = at(to.x * fit.scale + fit.dx);
                const right = at((to.x + to.w) * fit.scale + fit.dx);
                const top = at(fit.dy - (to.y + to.h) * fit.scale);
                const bottom = at(fit.dy - to.y * fit.scale);
                let [clear, painted] = [0, 0];
                for (let y = top; y < bottom; y++)
                    for (let i = (y * width + left) * 4; i < (y * width + right) * 4; i += 4) {
                        if (pixels[i + 3] !== 255) clear++;
                        if (pixels[i] || pixels[i + 1] || pixels[i + 2]) painted++;
                    }
                if (clear > 0 || painted === 0) blank.push(`${cell.room} ${cell.column},${cell.row}`);
            }
            expect(pixels[3], region.name).toBe(0);
        }
        expect(blank).toEqual([]);
    }, FILES_TIMEOUT_MS);

    it('put every prie-dieu the game’s map marks inside the very cell it marks', () => {
        const marked = readCellMap(game).filter(c => c.hasPrieDieu);
        const rooms = new Map(world.regions.flatMap(r => r.rooms).map(r => [r.name, r]));
        const strays = marked.filter(({ room, world: w }) => {
            const spots = rooms.get(room)?.contents.things.filter(t => t.kind === 'prieDieu') ?? [];
            return !spots.some(
                ({ at: [x, y] }) => x >= w.x && x <= w.x + w.w && y >= w.y && y <= w.y + w.h,
            );
        });
        expect(marked.length).toBeGreaterThan(0);
        expect(strays).toEqual([]);
    });

    it('hold back the way under The Holy Line, on both sides (BLAS-22)', () => {
        const ways = world.regions
            .flatMap(r => regionPins(r, world))
            .filter(p => /^exit_D01Z0[16]S01_/.test(p.id));
        const between = ways.filter(p => ['To Petrous', 'To The Holy Line'].includes(p.label));
        expect(between.map(p => p.hiddenWhen !== undefined)).toEqual([true, true]);
    });

    it('never pin two things on one spot', () => {
        for (const region of world.regions) {
            const spots = regionPins(region, world).map(p => p.world.join());
            expect(new Set(spots).size, region.name).toBe(spots.length);
        }
    });

    it('lose no item, bone or cherub: each is pinned, or named in the README as not shown', () => {
        const readme = fs.readFileSync(path.join(__dirname, 'README.md'), 'utf8');
        const unsaid = world.unplaced.filter(id => {
            if (id.startsWith('arena_')) return !readme.includes('Isidora');
            if (id.startsWith('cherub_')) return !readme.includes('some Children of Moonlight');
            if (id.startsWith('prie_dieu_')) return !readme.includes('Prie Dieus in rooms');
            const kind = id.startsWith('CO') ? 'CollectibleItem' : null;
            return kind === null || !readme.includes(world.itemName(kind, id));
        });
        expect(unsaid).toEqual([]);
        const pins = new Set(world.regions.flatMap(r => regionPins(r, world)).map(p => p.id));
        const everything = [...roomScenes(game)]
            .filter(([scene]) => scene.endsWith('_LOGIC'))
            .flatMap(([scene, level]) => readContents(game, level, scene.slice(0, -6)).things)
            .filter(t => t.kind !== 'prieDieu')
            .map(t => t.id);
        expect(everything.filter(id => !pins.has(id) && !world.unplaced.includes(id))).toEqual([]);
    });

    it('pin every found thing once, or say it has no certain place', () => {
        const pins = world.regions.flatMap(r => regionPins(r, world)).map(p => p.id);
        expect(new Set(pins).size).toBe(pins.length);
        expect(pins.filter(id => world.unplaced.includes(id))).toEqual([]);
    });

    it('hold just the items the catalogue has', () => {
        for (const kind of CARRIED) {
            const folder = `inventory/${kind.kind.toLowerCase()}/`;
            const held = game.resourceNames(folder).map(n => n.slice(folder.length).toUpperCase());
            expect(held.filter(n => n.startsWith(kind.prefix)).sort()).toEqual(
                itemIds(kind).sort(),
            );
        }
    });

    it('free just the Children of Moonlight that are counted', () => {
        const flags = [...roomScenes(game)]
            .filter(([scene]) => scene.endsWith('_LOGIC'))
            .flatMap(([scene, level]) => readContents(game, level, scene).things)
            .filter(thing => thing.kind === 'cherub');
        expect([...new Set(flags.map(c => c.id))].sort()).toEqual([...CHERUBS]);
    }, FILES_TIMEOUT_MS);

    /* everything a scene's objects hold, as raw text */
    const textOf = (room: string): string => {
        const level = roomScenes(game).get(`${room}_LOGIC`);
        guard(level !== undefined, () => `no ${room}`);
        const file = game.scene(level);
        return [...file.idsOf(114)].map(id => Buffer.from(file.data(id)).toString('latin1')).join('\n');
    };

    it('ask, in each room somebody comes to and goes from, for the very flags the pack does (BLAS-30)', () => {
        const unasked = STANDS.flatMap(({ id, room, here }) => {
            const asked = new Set<string>();
            const note = (name: string, answer: boolean) => (asked.add(name), answer);
            /* every answer, so that no question is skipped for the one before it */
            for (let n = 0; here && n < 256; n++) {
                let turn = 0;
                const next = () => ((n >> turn++) & 1) === 1;
                const isPlus = next();
                here({ has: f => note(f, next()), holds: i => note(i, next()), isPlus });
            }
            const text = textOf(room);
            return [...asked].filter(name => !hasName(text, name)).map(name => `${id}: ${name}`);
        });
        expect(unasked).toEqual([]);
    }, FILES_TIMEOUT_MS);

    it('note that somebody was talked to, or a shrine used, by the flags the pack reads (BLAS-29, BLAS-31)', () => {
        for (const { id, met } of PEOPLE) {
            if (met === null) continue;
            const rooms = STANDS.filter(s => s.person.id === id).map(s => textOf(s.room));
            expect(rooms.some(text => hasName(text, met)), id).toBe(true);
        }
        const unlike = SHRINES.filter(s => s.flag !== null && !hasName(textOf(s.room), s.flag));
        expect(unlike.map(s => s.id)).toEqual([]);
    }, FILES_TIMEOUT_MS);

    it('ask, where a gate stands, for the flag that says it is open (BLAS-32)', () => {
        const unlike = GATES.filter(g => g.flag !== null && !hasName(textOf(g.room), g.flag));
        expect(unlike.map(g => g.id)).toEqual([]);
    }, FILES_TIMEOUT_MS);

    it('hold, for a gate with no flag, the id the save remembers it by, and that it is remembered (BLAS-37)', () => {
        const LEVER = 'Tools.Level.Interactables.Lever';
        const scripts = { gate: 'Tools.Level.Actionables.Gate', ladder: 'Tools.Level.Actionables.ActionableLadder', lever: LEVER };
        const ID = 'Framework.Util.UniqueId';
        const scenes = roomScenes(game);
        const said = GATES.flatMap(({ id, kind, room, object, saved }) => {
            if (saved === null) return [];
            const file = game.scene(need(scenes.get(`${room}_LOGIC`), () => `no ${room}`));
            const scene = new Scene(file);
            const things = scene.named(new Set([object])).map(o => o.gameObject);
            const script = kind === 'gate' || kind === 'ladder' || kind === 'lever' ? scripts[kind] : '';
            const own = scene.scripts(game, new Set([ID, script])).filter(s => things.includes(s.gameObject));
            const fieldsOf = (name: string) =>
                game.fields({ file, id: need(own.find(s => s.script === name), () => `${id} is no ${name}`).id });
            const r = fieldsOf(script);
            /* no other thing of the room goes by its id */
            const ids = scene.scripts(game, new Set([ID])).map(s => game.fields({ file, id: s.id }).string());
            expect(ids.filter(i => i === saved), id).toHaveLength(1);
            const isIgnored = r.i32() !== 0;
            /* a gate or a ladder: its two parts, whether it starts open, and whether that is saved */
            if (script !== LEVER) {
                r.ref();
                r.ref();
                return [{ id, saved: fieldsOf(ID).string(), isIgnored, starts: r.i32(), isSaved: r.i32() }];
            }
            return [{ id, saved: fieldsOf(ID).string(), isIgnored, starts: 0, isSaved: 1 }];
        });
        expect(said.length).toBeGreaterThan(0);
        expect(said).toEqual(
            GATES.flatMap(({ id, saved }) =>
                saved === null ? [] : [{ id, saved, isIgnored: false, starts: 0, isSaved: 1 }],
            ),
        );
    }, FILES_TIMEOUT_MS);

    it('leave every pin of a region a spot of its own (BLAS-29, BLAS-32)', () => {
        const covering = world.regions.flatMap(region => {
            const all = regionPins(region, world);
            return all.flatMap((a, i) =>
                all
                    .slice(i + 1)
                    .filter(b => !(a.kind === 'exit' && b.kind === 'exit'))
                    .filter(b => Math.hypot(a.world[0] - b.world[0], a.world[2] - b.world[2]) < 2)
                    .map(b => `${a.id} ${b.id}`),
            );
        });
        expect(covering).toEqual([]);
    }, FILES_TIMEOUT_MS);

    it('set, or ask for, each mark of the story and of an errand in the room it is told in (BLAS-35, BLAS-52)', () => {
        const unlike = SAVE_MARKS.filter(m => !hasName(textOf(m.room), m.flag));
        expect(unlike.map(m => m.id)).toEqual([]);
    }, FILES_TIMEOUT_MS);

    it('have each boss’s own fight in the room it is pinned in (BLAS-33)', () => {
        const unlike = ARENAS.filter(a => !hasName(textOf(a.room), a.boss.flag));
        expect(unlike.map(a => a.id)).toEqual([]);
        /* a tomb asks whether it has risen itself; a hall's gate asks in the region's first room */
        const shut = ARENAS.filter(
            ({ room, opens }) =>
                opens !== undefined &&
                ![room, `${zoneOf(room)}S01`].some(asks => hasName(textOf(asks), opens)),
        );
        expect(shut.map(a => a.id)).toEqual([]);
    }, FILES_TIMEOUT_MS);

    it('have the place of every step of the walkthrough on its region’s map, once, and on the whole one (BLAS-47)', () => {
        const layers = buildWorldMap(world).location.map?.layers ?? [];
        const whole = layers.find(l => l.id === WHOLE_MAP_ID)?.landmarks ?? [];
        const regional = layers.filter(l => l.id !== WHOLE_MAP_ID).flatMap(l => l.landmarks);
        /* an errand's, which waits for its room */
        expect(regional.filter(p => p.id === SCENES.tomb).map(p => p.hiddenWhen !== undefined)).toEqual([true]);
        /* an errand's pin in a hidden place has to be there by the time its row leads to it */
        const kept = regional.filter(p => JSON.stringify(p.hiddenWhen)?.startsWith('{"all"')).map(p => p.id);
        expect(kept).toEqual(['fourth_visage_D04Z03S02']);
        /* the wall's pin gives way to the tomb's by one cell's record, written into the pack */
        const tomb = need(world.regions.flatMap(r => r.rooms).find(r => r.name === TOMB.room), 'no tomb');
        const { at } = need(tomb.contents.things.find(t => t.id === SCENES.tomb), 'no offering');
        const { slot } = slotNearest(tomb.slots, at);
        expect(slot.cell).toMatchObject(TOMB_CELL);
        expect(['GEMINO_ENTRANCE_OPEN', 'GEMINO_CAVE', 'GEMINO_TREE_ENDING'].filter(name => !hasName(textOf(TOMB_WALL.room), name))).toEqual([]);
        expect(['PR04', 'GEMINO_OFFERING_DONE'].filter(name => !hasName(textOf(TOMB.room), name))).toEqual([]);
        for (const [step, id] of Object.entries(STEP_PINS)) {
            expect(regional.filter(p => p.id === id).map(p => p.hiddenWhen), step).toEqual([undefined]);
            expect(whole.filter(p => p.goal?.pinId === id), step).toHaveLength(1);
        }
    }, FILES_TIMEOUT_MS);

    it('set each boss’s flag where that boss is fought', () => {
        /* the scripts of a scene that hold a text, as raw text: a fight's own logic is in
         * PlayMaker's format, which nothing here reads */
        const texts = (level: number) => {
            const file = game.scene(level);
            return [...file.idsOf(114)].map(id => Buffer.from(file.data(id)).toString('latin1'));
        };
        const scenes = [...roomScenes(game)].filter(([s]) => s.endsWith('_LOGIC'));
        const flagsOf = new Map<string, Set<string>>();
        let fights = '';
        for (const [scene, level] of scenes) {
            /* the boss rush has rooms of its own */
            if (scene.startsWith('D22')) continue;
            const all = texts(level);
            const spawner = all.find(t => t.includes('Bosses/AMANECIDA1_NAME'));
            if (spawner !== undefined) {
                fights = spawner;
                continue;
            }
            const term = /Bosses\/(\w+)_NAME/.exec(all.join('\n'))?.[1];
            if (term === undefined) continue;
            const ends = all.filter(t => t.includes('BossFightManager'));
            for (const [flag] of ends.join('\n').matchAll(/D\w+_BOSSDEAD/g))
                flagsOf.set(term, (flagsOf.get(term) ?? new Set()).add(flag));
        }
        for (const { term, flag } of BOSSES.filter(b => b.flag.endsWith('_BOSSDEAD')))
            expect([term, ...(flagsOf.get(term) ?? [])]).toEqual([term, flag]);
        /* the Amanecidas share a room: its list of fights is in the order of the game's
         * AMANECIDAS_FIGHTS (LANCE, AXE, FALCATA, BOW, LAUDES) */
        const order = [...fights.matchAll(/Bosses\/(\w+)_NAME/g)].map(([, term]) => term);
        const flagNamed = (word: string) => BOSSES.find(b => b.flag.includes(`_${word}_`))?.term;
        expect(order).toEqual(['LANCE', 'AXE', 'FACCATA', 'BOW', 'LAUDES'].map(flagNamed));
    }, FILES_TIMEOUT_MS);

    it('count the enemies Reference lists, by those names (BLAS-28)', () => {
        const r = game.fields(game.resource('achievements/ac39_enemies_data'));
        /* what Odin keeps of it: nothing */
        r.skip(40);
        const counted = Array.from({ length: r.i32() }, () => {
            const [id, name] = [r.string(), r.string()];
            r.bool();
            r.align();
            r.string();
            return [id, name.replace(/_VARIATION$/, '').replaceAll('_', '')];
        });
        const squashed = (name: string) =>
            name.replace(/, .*/, '').replaceAll(' ', '').toUpperCase();
        expect(ENEMIES.map(e => [e.id, squashed(e.name)])).toEqual(counted);
    });

    it('have each boss of Reference in the region they are pinned in (BLAS-35)', () => {
        const names = readNames(game);
        const plain = (text: string) => text.toLowerCase();
        const elsewhere = ARENAS.filter(({ boss, room }) => {
            const where = plain(isBoss(boss.id) ? BOSS_TEXT[boss.id].where : '');
            const zone = room.slice(0, 6);
            /* a side room (D03BZ01) is a region the game has no name for */
            return !zone.includes('B') && !where.includes(plain(names.zone(zone)));
        });
        /* her region has her name in it, so her page calls it the convent at the top of the peaks */
        expect(elsewhere.map(a => a.id)).toEqual(['arena_boss_burntface']);
        expect(names.zone('D02Z03')).toContain('Convent');
    });

    it('have a sprite for everybody pictured in Reference (BLAS-36)', () => {
        const built = buildSpriteIcons(game, PORTRAITS);
        expect(built.length).toBe(PORTRAITS.length);
        /* a scrap of dust, or a sheet cut wrong, is smaller */
        const specks = built.filter(o => o.kind === 'image' && (o.width < 15 || o.height < 40));
        expect(specks.map(o => (o.kind === 'image' ? o.id : ''))).toEqual([]);
    }, FILES_TIMEOUT_MS);

    it('give an id to enemies alone of all that lives, and each boss the one we know them by (BLAS-38, BLAS-41)', () => {
        const others = new Set(LIVING_NOT_ENEMIES);
        const files = [
            game.file('resources.assets'),
            ...game.scenes.flatMap((_, i) => [game.scene(i), game.file(`sharedassets${i}.assets`)]),
        ];
        const terms = new Map<string, Set<string>>();
        const [wrong, seen] = [new Set<string>(), new Set<string>()];
        for (const file of files)
            for (const at of file.idsOf(CLASS.monoBehaviour)) {
                const script = file.scriptOf(at) === null ? null : game.scriptName(file, at);
                const name = script?.split('.').at(-1) ?? '';
                if (others.has(name)) {
                    seen.add(name);
                    if (game.fields({ file, id: at }).string() !== '') wrong.add(name);
                } else if (script?.includes('.Bosses.')) {
                    const r = game.fields({ file, id: at });
                    /* its id, a name for its makers, and the term of the name shown */
                    const [id, , term] = [startOf(r), startOf(r), startOf(r)];
                    if (!id || !ID.test(id) || term === null) continue;
                    terms.set(id, (terms.get(id) ?? new Set()).add(term));
                }
            }
        expect([...wrong]).toEqual([]);
        expect(LIVING_NOT_ENEMIES.filter(name => !seen.has(name))).toEqual([]);
        const named = BOSSES.flatMap(({ kind, term }) => (kind === null ? [] : [[kind, term] as const]));
        const last = LAST_BOSSES.map(({ kind }, i) => [kind, i === 0 ? 'PONTIFF' : 'PONTIFF2'] as const);
        for (const [kind, term] of [...named, ...last])
            expect([kind, ...(terms.get(kind) ?? [])]).toEqual([kind, `Bosses/${term}_NAME`]);
    }, FILES_TIMEOUT_MS);

    it('have no enemy in a hidden corner but those we hold back (BLAS-39)', () => {
        const scenes = roomScenes(game);
        const corners = world.regions.flatMap(({ rooms }) =>
            rooms.flatMap(room => {
                const level = need(scenes.get(`${room.name}_LOGIC`), `no scene of ${room.name}`);
                const file = game.scene(level);
                const ground = groundOf(room, world.ways);
                return new Scene(file)
                    .scripts(game, new Set(['Tools.Level.Layout.EnemySpawnPoint']))
                    .filter(p => ground.isCovered(p.at))
                    .flatMap(({ id }) => {
                        const enemy = enemyOf(game, file, id);
                        return enemy === null ? [] : [`${room.name} ${enemy.kind}`];
                    });
            }),
        );
        const held = Object.entries(IN_CORNERS).map(([room, kind]) => `${room} ${kind}`);
        expect([...new Set(corners)].sort()).toEqual(held.sort());
    }, FILES_TIMEOUT_MS);

    it('make no enemy that nothing walks but those we have decided on (BLAS-44)', () => {
        const kinds = new Set<string>();
        for (const level of roomScenes(game).values()) {
            const file = game.scene(level);
            for (const { id } of new Scene(file).scripts(game, new Set(['Tools.Level.Layout.EnemySpawnPoint']))) {
                const enemy = enemyOf(game, file, id);
                if (enemy && !enemy.isWalked) kinds.add(enemy.kind);
            }
        }
        const unplaced = [...kinds].filter(kind => !(kind in FLOATERS) && kind !== NESTED);
        /* `Tizona`, which fades in and out, the Children of Moonlight, and one of a chapter off the game's map */
        expect(unplaced.sort()).toEqual(['EN07', 'EV09', 'EV_DMK01']);
        /* the nested one, one the game no longer uses, the heads one of them throws, and
         * the Restless Bones, which a controller walks */
        const thrown = Object.keys(FLOATERS).filter(kind => !kinds.has(kind));
        expect(thrown.sort()).toEqual(['EN06', 'EN10', 'EN28', 'EV05', 'EV27']);
    }, FILES_TIMEOUT_MS);

    it('make every enemy that shows by its sprite with that sprite on and solid (BLAS-44)', () => {
        const levels = [...roomScenes(game).values()].map(level => `sharedassets${level}.assets`);
        const found = new Set<string>();
        const unseen = new Set<string>();
        for (const file of ['resources.assets', ...new Set(levels)].map(name => game.file(name))) {
            const roots = new Map<number, string>();
            for (const id of file.idsOf(CLASS.monoBehaviour)) {
                if (file.scriptOf(id) === null) continue;
                const kind = startOf(game.fields({ file, id }));
                if (kind && kind in DRAWN) roots.set(file.reader(id).ref().id, kind);
            }
            if (roots.size === 0) continue;
            const scene = new Scene(file);
            for (const id of file.idsOf(CLASS.spriteRenderer)) {
                const { gameObject, enabled, tint } = readSpriteRenderer(file.reader(id));
                /* an enemy's own sprite is the one its animator is on */
                const isMoved = componentsOf(file.reader(gameObject)).some(
                    c => c.file === 0 && file.classOf(c.id) === CLASS.animator,
                );
                const root = isMoved ? scene.rootAmong(gameObject, new Set(roots.keys())) : null;
                if (root === null) continue;
                const kind = need(roots.get(root), 'no kind');
                found.add(kind);
                if (!enabled || tint[3] !== 1) unseen.add(kind);
            }
        }
        expect([...unseen]).toEqual([]);
        expect([...found].sort()).toEqual(Object.keys(DRAWN).sort());
    }, FILES_TIMEOUT_MS);

    it('hold no other listener for an enemy’s hurts before it is switched on (BLAS-44)', () => {
        const levels = [...roomScenes(game).values()].map(level => `sharedassets${level}.assets`);
        const early = new Set<string>();
        let stuns = 0;
        for (const file of ['resources.assets', ...new Set(levels)].map(name => game.file(name))) {
            const scripts = [...file.idsOf(CLASS.monoBehaviour)].filter(id => file.scriptOf(id) !== null);
            const roots = new Map<number, string>();
            for (const id of scripts) {
                const kind = startOf(game.fields({ file, id }));
                if (kind && kind in FLOATERS) roots.set(file.reader(id).ref().id, kind);
            }
            const scene = new Scene(file);
            for (const id of scripts.filter(id => game.scriptName(file, id)?.endsWith('.EnemyHitStun'))) {
                stuns++;
                const root = scene.rootAmong(file.reader(id).ref().id, new Set(roots.keys()));
                if (root !== null) early.add(need(roots.get(root), 'no kind'));
            }
        }
        expect(stuns).toBeGreaterThan(0);
        expect([...early]).toEqual([]);
    }, FILES_TIMEOUT_MS);

    it('put each enemy in regions the list offers, all but those nothing makes by itself (BLAS-55)', () => {
        const zones = readEnemyZones(game);
        const offered = new Set(AREAS.map(a => a.zone));
        expect([...zones.values()].flatMap(z => [...z]).filter(z => !offered.has(z))).toEqual([]);
        const without = ENEMIES.filter(e => !zones.has(e.id)).map(e => e.id);
        expect(without).toEqual([...NOWHERE_BY_ITSELF]);
        const file = ActorNotesFileSchema.parse(enemyNotes(zones));
        expect(actorFilterEntryProblems(ENEMY_LIST.reference.filters, file)).toEqual([]);
    }, FILES_TIMEOUT_MS);

    it('call each region what the list does (BLAS-55)', () => {
        const names = readNames(game);
        expect(AREAS.map(a => names.zone(a.zone).toLowerCase())).toEqual(
            AREAS.map(a => a.name.toLowerCase()),
        );
        const zones = new Set(readCellMap(game).map(c => zoneOf(c.room)));
        expect([...zones].sort()).toEqual(AREAS.map(a => a.zone).sort());
    }, FILES_TIMEOUT_MS);

    it('draw each enemy by its own sheet of sprites (BLAS-28)', () => {
        /* its prefab's sprite and its picture are poses of one thing, so named alike */
        const kindOf = (sprite: string) => sprite.split('_')[0];
        const scenes = roomScenes(game);
        const sprites = new Sprites(game);
        const unlike = ENEMIES.filter(({ id, sprite, scene, sheet }) => {
            const level = scene === null ? null : scenes.get(scene);
            const file = game.file(level === null ? 'resources.assets' : `sharedassets${level}.assets`);
            const prefab = [...file.idsOf(CLASS.monoBehaviour)].find(
                at =>
                    file.scriptOf(at) !== null &&
                    game.scriptName(file, at)?.includes('.Enemies.') &&
                    isNamed(game.fields({ file, id: at }), id),
            );
            guard(prefab !== undefined, () => `no prefab for ${id}`);
            const root = new Set([file.reader(prefab).ref().id]);
            const drawn = new Scene(file)
                .sprites()
                .filter(s => new Scene(file).isUnder(s.gameObject, root))
                .map(s => sprites.find(game.follow(file, s.sprite)));
            /* the very sheet its prefab is drawn from, where the name alone would do for another */
            for (const own of drawn.filter(s => s.name === sprite && sheet !== undefined))
                expect([id, own.sheet.name]).toEqual([id, sheet]);
            return !drawn.some(s => kindOf(s.name) === kindOf(sprite));
        });
        /* these two prefabs hold no sprite until they move: theirs is the one their Animator's idle
         * clip starts with, looked up by hand (2026-12-24) */
        expect(unlike.map(e => e.id)).toEqual(['EN03', 'EN07']);
    }, FILES_TIMEOUT_MS);
});

/* the game's classes of living things that aren't enemies, from its assemblies (2026-12-25) */
const LIVING_NOT_ENEMIES = [
    'AcceleratedProjectile',
    'AlliedCherub',
    'AreaAttackDummyEntity',
    'BoomerangProjectile',
    'BouncingProjectile',
    'BulletTimeProjectile',
    'CrawlerProjectile',
    'CurvedProjectile',
    'Familiar',
    'FloatingWeapon',
    'GuardianPrayer',
    'HomingProjectile',
    'MiriamPortalPrayer',
    'NPC',
    'OscillatingProjectile',
    'ParriableProjectile',
    'Penitent',
    'Projectile',
    'QuirceSwordBehaviour',
    'SplineFollowingProjectile',
    'StraightProjectile',
    'TargetedProjectile',
];

/* the kinds no controller walks that can show */
const FLOATERS = { ...DRAWN, ...POSES };
/* the chained seraph (EV27), whose own object hangs inside the one that is made */
const NESTED = 'nested';

/* the kind of enemy a spawn point makes, and whether a controller walks it; null where it makes none */
function enemyOf(
    game: UnityGame,
    file: SerializedFile,
    spawn: number,
): { kind: string; isWalked: boolean } | null {
    const parts = scriptsOfSpawn(game, file, spawn);
    if (parts === null) return null;
    const isWalked = parts.some(p => p.script.endsWith('.PlatformCharacterController'));
    const ids = parts.map(p => startOf(game.fields(p.part))).filter(id => id && ID.test(id));
    return { kind: ids[0] ?? NESTED, isWalked };
}

/* an enemy's own fields start with its id */
function isNamed(r: ByteReader, id: string): boolean {
    if (r.bytes.length - r.at < 4 + id.length) return false;
    return r.i32() === id.length && Buffer.from(r.take(id.length)).toString('latin1') === id;
}
