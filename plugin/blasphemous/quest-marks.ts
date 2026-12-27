import { STORY_MARKS, type StoryMark } from './story.js';

/*
 * Marks the game sets as somebody's errand goes on, by which Side Quests ticks its steps. Each is one a
 * room's own scene asks for before it shows them there (people.ts, bosses.ts), and files.test.ts holds that.
 */

const mark = (id: string, flag: string, room: string): StoryMark => ({ id: `quest_${id}`, flag, room });

export const QUEST = {
    /* where the pilgrim is on his way: one place after the other */
    redento2: mark('redento_2', 'REDENTO_LOCATION_2', 'D17Z01S04'),
    redento3: mark('redento_3', 'REDENTO_LOCATION_3', 'D01Z03S06'),
    redento4: mark('redento_4', 'REDENTO_LOCATION_4', 'D04Z01S04'),
    redento5: mark('redento_5', 'REDENTO_LOCATION_5', 'D04Z02S20'),
    statue: mark('statue', 'REDENTO_STATUE_DISCOVERED', 'D04Z02S20'),
    /** the banging has stopped, and there is a gift for it */
    quiet: mark('quiet', 'SERENO_REWARD_READY', 'D05Z01S03'),
    /** the first of the five portals */
    portal: mark('portal', 'MIRIAM_CHALLENGE_1', 'D04Z04S02'),
    portals: mark('portals', 'MIRIAM__QUEST_COMPLETED', 'D04Z04S02'),
    /* how her suffering ended: by the offering, or by the sword */
    healed: mark('healed', 'SOCORRO_STATE_GONE', 'D04Z02S10'),
    killed: mark('killed', 'SOCORRO_STATE_KILLED', 'D04Z02S10'),
    /* he is on the rooftops, after the one and after the other */
    ledge: mark('ledge', 'CLEOFAS_BURYING', 'D06Z01S18'),
    ledgeToo: mark('ledge_too', 'CLEOFAS_CORRUPTED_PATH', 'D06Z01S18'),
    joined: mark('joined', 'CLEOFAS_JOINED_ORDER', 'D01BZ04S01'),
    /** the bridge's guard, let by without a fight, has given the wooden key */
    key: mark('key', 'ESDRAS_KEY_REWARD', 'D17Z01S15'),
    /* he had the oil in time, and went to the cave; or he was left too long, and is part of the tree */
    cave: mark('cave', 'GEMINO_CAVE', 'D02Z01S01'),
    tree: mark('tree', 'GEMINO_TREE_ENDING', 'D02Z01S01'),
    knots: mark('knots', 'JAILED_QUEST_COMPLETED', 'D17Z01S09'),
    /* the horn was played there, and a tomb rose */
    horn1: mark('horn_1', 'SANTOS_AMANECIDA_LOCATION1_ACTIVATED', 'D20Z01S05'),
    horn2: mark('horn_2', 'SANTOS_AMANECIDA_LOCATION2_ACTIVATED', 'D02Z03S23'),
    horn3: mark('horn_3', 'SANTOS_AMANECIDA_LOCATION3_ACTIVATED', 'D06Z01S18'),
    horn4: mark('horn_4', 'SANTOS_AMANECIDA_LOCATION4_ACTIVATED', 'D09BZ01S01'),
} as const satisfies Record<string, StoryMark>;

export const QUEST_MARKS: readonly StoryMark[] = Object.values(QUEST);
/* What ends an errand: a relic, a prayer, a bead or a heart the game never takes back, so one not found is
 * known to be missing. */
export const GIFTS = ['RE03', 'RE05', 'RE10', 'PR03', 'PR04', 'PR05', 'PR08', 'PR11', 'PR201', 'RB10', 'RB203', 'HE201'] as const;
export type Gift = (typeof GIFTS)[number];
/** Every mark sent as a flag of its own. */
export const SAVE_MARKS: readonly StoryMark[] = [...STORY_MARKS, ...QUEST_MARKS];
