import { describe, expect, it } from 'vitest';
import { STANDS, type Save } from './people.js';

/* Who is where at a few moments of the story, written out apart from the table under test. */

const save = (flags: string[], items: string[] = [], isPlus = false): Save => ({
    has: flag => flags.includes(flag),
    holds: item => items.includes(item),
    isPlus,
});
const whereIs = (person: string, now: Save) =>
    STANDS.filter(s => s.person.id === person && (s.here?.(now) ?? true)).map(s => s.room);

/* he is always at the ends of two late regions */
const LATE = ['D04Z03S01', 'D07Z01S03'];
const BEATEN = ['D01Z06S01_BOSSDEAD', 'D02Z05S01_BOSSDEAD', 'D03Z04S01_BOSSDEAD'];
const MET = 'SANTOS_FIRSTCONVERSATION_DONE';

describe('who is where (BLAS-30)', () => {
    it.each<[string, string, Save, string[]]>([
        /* in his first room he is only "somebody" until his scene there is played (BLAS-47) */
        ['deogracias', 'at first', save([]), ['D08Z01S01', ...LATE]],
        ['deogracias', 'once met', save(['DEOSGRACIAS_CUTSCENE_PLAYED']), ['D01Z01S07', 'D08Z01S01', ...LATE]],
        ['deogracias', 'with a wound', save(['DEOSGRACIAS_CUTSCENE_PLAYED'], ['QI39']), ['D03Z03S17', 'D08Z01S01', ...LATE]],
        ['deogracias', 'with a wound told of', save(['DEOSGRACIAS_CONTRITION_DONE'], ['QI39']), ['D08Z01S01', ...LATE]],
        ['deogracias', 'with all three', save(BEATEN, ['QI38']), ['D01Z05S19', ...LATE]],
        ['deogracias', 'in New Game Plus', save([...BEATEN, MET], ['QI40'], true), ['D02Z03S02', 'D01Z01S01', ...LATE]],
        ['redento', 'at first', save([]), ['D03Z01S03']],
        ['redento', 'moved on', save(['REDENTO_LOCATION_3']), ['D01Z03S06']],
        ['redento', 'dead', save(['REDENTO_LOCATION_3', 'REDENTO_DEAD']), []],
        ['cleofas', 'at first', save([]), ['D04Z02S10']],
        ['cleofas', 'after a death', save(['SOCORRO_STATE_KILLED']), ['D09BZ01S01']],
        ['cleofas', 'set free', save(['SOCORRO_STATE_KILLED', 'CLEOFAS_CORRUPTED_PATH']), ['D06Z01S18']],
        ['cleofas', 'back in Albero', save(['SOCORRO_STATE_GONE', 'CLEOFAS_JOINED_ORDER']), ['D01BZ04S01']],
        ['cleofas', 'done with', save(['CLEOFAS_JOINED_ORDER', 'CLEOFAS_QUEST_FINISHED']), []],
        ['viridiana', 'with one boss beaten', save(['D01Z06S01_BOSSDEAD']), ['D02Z03S09', 'D03Z03S11', 'D04Z02S21', 'D05Z02S06', 'D07Z01S01']],
        ['viridiana', 'dead', save(['VIRIDIANA_DEAD']), []],
        ['miriam', 'at first', save([]), ['D04Z04S02']],
        ['miriam', 'after her first errand', save(['MIRIAM_FIRSTENCOUNTER_DONE', 'MIRIAM_CHALLENGE_1']), ['D04Z04S01']],
        ['miriam', 'gone home', save(['MIRIAM__QUEST_COMPLETED']), []],
        ['jibrael', 'in a first game', save([MET]), []],
        ['jibrael', 'in New Game Plus', save([], [], true), ['D01BZ07S01']],
        ['jibrael', 'met', save([MET, 'SANTOS_AMANECIDA_LOCATION2_ACTIVATED'], [], true), ['D20Z01S05', 'D06Z01S18', 'D09BZ01S01']],
        ['altasgracias', 'the egg broken, but not yet away', save(['ALTASGRACIAS_EGG_BROKEN']), ['D03Z03S10']],
        ['altasgracias', 'away', save(['ALTASGRACIAS_EGG_BROKEN', 'LOTL_1OFFERING_DONE']), []],
        ['diosdado', 'with a reward', save(['SERENO_REWARD_READY']), ['D05Z01S11']],
        ['esdras', 'before he comes', save([]), []],
        ['crisanta', 'after her fight', save(['D06Z01S25_BOSSDEAD']), ['D17Z01S15']],
    ])('%s, %s', (person, _, now, rooms) => {
        expect(whereIs(person, now)).toEqual(rooms);
    });
});
