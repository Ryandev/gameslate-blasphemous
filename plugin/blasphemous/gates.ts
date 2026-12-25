import { need } from '../unity/need.js';

/*
 * What opens a way: gates, ladders to let down, levers, and the lifts. One is here only when the save
 * says that it was opened: by the flag a room's own scene sets or asks for, or by what it remembers of
 * the thing itself (opened.ts). files.test.ts holds both. Not here: one that can be switched back,
 * one that shuts for a fight, and the other side of a gate that is.
 */

interface WayKind {
    readonly label: string;
}

const KINDS = {
    gate: { label: 'Gate' },
    door: { label: 'Sealed door' },
    lever: { label: 'Lever' },
    ladder: { label: 'Ladder' },
    lift: { label: 'Lift' },
} as const satisfies Record<string, WayKind>;
type KindId = keyof typeof KINDS;

export interface Gate extends WayKind {
    readonly id: string;
    readonly kind: KindId;
    readonly room: string;
    /** the scene's own name for it */
    readonly object: string;
    readonly context: string;
    /** the flag the game sets once it is open */
    readonly flag: string | null;
    /** the scene's own id for it, for one with no flag that the save remembers by that; a lift that
     * always runs has neither */
    readonly saved: string | null;
}

interface Spec {
    readonly room: string;
    readonly object: string;
    readonly flag?: string;
    readonly saved?: string;
    readonly context: string;
    /** where a room has two */
    readonly nth?: string;
}
const gate = (kind: KindId, { room, object, flag, saved, context, nth }: Spec): Gate => ({
    ...KINDS[kind],
    kind,
    id: `${kind}_${room}${nth ?? ''}`,
    room,
    object,
    context,
    flag: flag ?? null,
    saved: saved ?? null,
});

const from = (side: string) => `A shortcut: it opens only from its ${side} side.`;
const RIDDLE = 'Opens once the riddle of this place is solved.';
const BACK_WAY = 'The back way out of a fight: it opens once that is won.';
const mechanism = (where: string) => `Opens with the mechanism ${where}.`;
const EAST = mechanism('to its east');
const WEST = mechanism('to its west');
const BELOW = mechanism('below it');
const LEVER_HERE = 'Opens with the lever in this room.';
const FROM_ABOVE = 'Drops down once the lever at its top is pulled.';
const KICKED = 'Unfolds once it is struck from the top.';
const PLATFORM = 'Sets a platform nearby moving.';
const RUNS = 'Goes up and down this shaft.';

/* one pin for a gate two rooms share, in the room the player finds it shut from */
export const GATES: readonly Gate[] = [
    gate('gate', { room: 'D01Z04S09', object: 'GateClosed', flag: 'D01Z05S12_SHORTCUTGATESEWERS', context: from('west') }),
    gate('gate', { room: 'D05Z02S06', object: 'GateClosed', flag: 'D05Z02S06_GATESTATE', context: from('east') }),
    gate('gate', { room: 'D09Z01S08', object: 'GateWallPathClosed', flag: 'D09Z01S08_WALLDESTROYED', context: from('west') }),
    gate('gate', { room: 'D01Z02S06', object: 'ClosedGate', flag: 'D01Z02S07_TELEPORT_ALBERO', context: from('west') }),
    gate('gate', { room: 'D20Z01S04', object: 'GateClosed', flag: 'D01Z05S24_SHORTCUTGATESEWERS', context: from('east') }),
    gate('gate', { room: 'D17Z01S05', object: 'GateClosed', flag: 'D17Z01S04_SHORTCUT', context: from('lower') }),
    gate('gate', { room: 'D20Z01S06', object: 'Gate', flag: 'D20Z01S06_ECHOESGATE', context: 'Opens with the mechanism beside it, on either side.' }),
    gate('gate', { room: 'D02Z02S13', object: 'Gate2', flag: 'D04Z02S15_BLOODGATE', context: RIDDLE }),
    gate('gate', { room: 'D09Z01S02', object: 'RiddleGate', flag: 'D09Z01S02_GATERIDDLE', context: RIDDLE }),
    gate('gate', { room: 'D01Z05S23', object: 'Gate', flag: 'D01Z05S23_CHALICEPUZZLE', context: RIDDLE }),
    gate('gate', { room: 'D01Z04S11', object: 'Gate', flag: 'D01Z04S11_CHESTTRIGGER', context: 'Opens once the ambush here is beaten.' }),
    gate('gate', { room: 'D03Z03S15', object: 'RightGate', flag: 'D03Z04S01_GATEISOPEN', context: 'Opens by itself soon after you first come in.' }),
    gate('gate', { room: 'D08Z03S01', object: 'AlboresGate', flag: 'SANTOS_GATE_OPENED', context: 'Shut until a quest of its own is nearly done.' }),
    gate('gate', { room: 'D01Z05S19', object: 'SafetyGate', flag: 'D01Z06S01_BOSSDEAD', context: BACK_WAY }),
    gate('gate', { room: 'D01Z05S25', object: 'SafetyGate', flag: 'D03Z04S01_BOSSDEAD', context: BACK_WAY }),
    gate('door', { room: 'D01Z06S01', object: 'ACT_JibraelDoor', flag: 'SANTOS_DOOR_OPENED', context: 'Opens to somebody who carries the right thing.' }),
    gate('lever', { room: 'D01Z05S20', object: 'ACT_Lever', flag: 'D01Z05S02_ELEVATORPATHOPENED', context: 'Lets down the ladder beside it, and opens the way above.' }),
    gate('lift', { room: 'D09Z01S06', object: 'ACT_ElevatorKeyCheck', flag: 'D09Z01S10_ELEVATORUSED', context: 'Runs once you have brought its key.' }),
    gate('lift', { room: 'D06Z01S01', object: 'ACT_BridgeElevator', flag: 'ELEVATOR_FULL_UNLOCKED', context: 'Goes one floor higher for each of the three masks you bring it.' }),
    gate('lift', { room: 'D02Z02S11', object: 'ACT_Elevator1', nth: '_1', context: RUNS }),
    gate('lift', { room: 'D02Z02S11', object: 'ACT_Elevator2', nth: '_2', flag: 'D01Z02S03_ELEVATOR', context: 'Goes down to Albero. It has to be taken from up here first.' }),
    gate('lift', { room: 'D01Z02S03', object: 'ACT_Elevator', flag: 'D01Z02S03_ELEVATOR', context: 'Goes up to the Graveyard of the Peaks, once it has been taken from up there.' }),
    gate('lift', { room: 'D04Z02S24', object: 'ACT_Elevator', context: RUNS }),
    gate('lift', { room: 'D01Z05S25', object: 'ACT_Elevator', context: RUNS }),
    gate('lift', { room: 'D05Z01S21', object: 'ACT_ELEvator', context: RUNS }),
    gate('gate', { room: 'D01Z03S02', object: 'Gate', saved: '6f7ed359-8963-451b-a503-cf60be7d7cbf', context: EAST }),
    gate('gate', { room: 'D01Z04S01', object: 'Gate', saved: '1cbf1da0-c0b9-4745-bde0-77d41a27463b', context: EAST }),
    gate('gate', { room: 'D01Z04S13', object: 'Gate', saved: '1a0f3713-ea34-4595-b408-c2efdaae2a3a', context: EAST }),
    gate('gate', { room: 'D01Z05S25', object: 'Gate', nth: '_2', saved: '682b61ba-cd0b-4752-a45f-273a89a63701', context: EAST }),
    gate('gate', { room: 'D02Z03S05', object: 'RewardGate', saved: 'fe8cc8d5-6402-4ab9-9c7a-0e7e548aa84f', context: WEST }),
    gate('gate', { room: 'D03Z02S02', object: 'Gate', nth: '_1', saved: '738d2218-61ae-476a-8634-34c8f81ee7d5', context: EAST }),
    gate('gate', { room: 'D03Z02S02', object: 'Gate (1)', nth: '_2', saved: '52edfe26-7a19-4c1e-a202-71e8188b3dbc', context: EAST }),
    gate('gate', { room: 'D03Z02S06', object: 'Gate', saved: '8799a0a6-8a2c-49ef-9e2f-9b5c3eb7ec1e', context: BELOW }),
    gate('gate', { room: 'D03Z02S09', object: 'Gate', saved: '4ef67c25-2675-4ce7-93f2-9f704b60abcb', context: BELOW }),
    gate('gate', { room: 'D03Z02S12', object: 'Gate', saved: '65492adb-e7bd-44a7-8d0e-7d95132f82c4', context: WEST }),
    gate('gate', { room: 'D05Z01S11', object: 'Gate4', saved: '470518ad-5c02-43bb-b913-51c49a73b2fc', context: WEST }),
    gate('gate', { room: 'D06Z01S04', object: 'Gate', saved: '2ac29ac0-4bda-4a14-9364-be3e95d9d24a', context: BELOW }),
    gate('gate', { room: 'D06Z01S15', object: 'Gate', saved: '8cca34d9-036f-4280-96bd-9013991eadb3', context: BELOW }),
    gate('gate', { room: 'D09Z01S07', object: 'Gate', saved: 'b2dd5145-5ce0-4824-98f1-4de886712bbc', context: WEST }),
    gate('gate', { room: 'D09Z01S08', object: 'Gate', nth: '_2', saved: '4f18233a-16fd-4f0b-b829-90c877e909f0', context: BELOW }),
    gate('gate', { room: 'D09Z01S11', object: 'Gate', saved: '18f597f8-043a-453f-9d0a-3dd4d94a9560', context: WEST }),
    gate('gate', { room: 'D17Z01S03', object: 'Gate', saved: '5add17e9-f2d9-416e-a0e9-925d32ac4798', context: WEST }),
    gate('gate', { room: 'D01Z05S02', object: 'Gate', saved: 'bb43b53c-3ee7-464e-9130-2cc318debec4', context: LEVER_HERE }),
    gate('gate', { room: 'D01Z05S08', object: 'Gate', saved: '57b57842-5b31-4d8f-99f3-b8ace711aa70', context: LEVER_HERE }),
    gate('gate', { room: 'D01Z05S13', object: 'Gate (1)', saved: 'ff5594f9-4206-4ede-9f6c-fb3f9666fa15', context: LEVER_HERE }),
    gate('gate', { room: 'D03Z02S07', object: 'Gate', saved: '1c681fb6-d77f-4093-b841-ffae3e8a7435', context: LEVER_HERE }),
    gate('ladder', { room: 'D02Z03S02', object: 'ACT_Ladder', saved: '0a073b19-8957-4e01-b681-60f9a25931fe', context: FROM_ABOVE }),
    gate('ladder', { room: 'D02Z03S08', object: 'ACT_Ladder', saved: '274ffa9b-6fe0-46db-830d-cfcd77397c3d', context: FROM_ABOVE }),
    gate('ladder', { room: 'D02Z03S11', object: 'ACT_Ladder', saved: '75b8be0e-08a6-4d43-b048-1c265a4996ea', context: FROM_ABOVE }),
    gate('ladder', { room: 'D04Z01S06', object: 'ACT_Ladder', saved: '1a0f3713-ea34-4595-b408-c2efdaae2a3a', context: FROM_ABOVE }),
    gate('ladder', { room: 'D04Z02S01', object: 'ACT_Ladder', saved: '877f73fa-f753-4971-b069-243da3ad574e', context: FROM_ABOVE }),
    gate('ladder', { room: 'D04Z02S02', object: 'ACT_Ladder', saved: '564e5041-0177-4222-b136-548b24ab8bbd', context: FROM_ABOVE }),
    gate('ladder', { room: 'D04Z02S04', object: 'ACT_Ladder', saved: '3a2b8e90-8688-4647-9f80-b47f67b15e1b', context: FROM_ABOVE }),
    gate('ladder', { room: 'D04Z02S06', object: 'ACT_Ladder', saved: '81f82e36-cd57-4d0b-b6f7-cf7fcf3337fa', context: FROM_ABOVE }),
    gate('ladder', { room: 'D04Z02S07', object: 'ACT_Ladder', saved: 'cb3266c7-220a-4dcf-84a7-b72ecf517fe0', context: FROM_ABOVE }),
    gate('ladder', { room: 'D06Z01S23', object: 'ACT_Ladder', saved: '9f138023-3ded-414e-abc5-1baf87b82fe1', context: FROM_ABOVE }),
    gate('ladder', { room: 'D20Z02S04', object: 'ACT_Ladder', saved: 'cae6fabb-27de-48e3-b44a-f1fad9c14d3a', context: KICKED }),
    gate('ladder', { room: 'D20Z02S06', object: 'ACT_Ladder', saved: '5c3ea9bd-e2f1-4d72-86ce-b4ad02fbd97e', context: KICKED }),
    gate('ladder', { room: 'D20Z02S11', object: 'ACT_Ladder', saved: '1a0f3713-ea34-4595-b408-c2efdaae2a3a', context: KICKED }),
    gate('lever', { room: 'D03Z01S03', object: 'ACT_Lever', saved: '2b3ad147-ab35-46fe-a3dc-f11b7f44117d', context: PLATFORM }),
    gate('lever', { room: 'D03Z02S01', object: 'ACT_Lever', saved: '6c91560b-1f58-4de0-a037-ad9f81b7f921', context: PLATFORM }),
    gate('lever', { room: 'D03Z02S02', object: 'ACT_Lever', nth: '_1', saved: 'cf89f21c-6d3d-4a3a-9c53-69b9709a2882', context: PLATFORM }),
    gate('lever', { room: 'D03Z02S02', object: 'ACT_Lever (1)', nth: '_2', saved: '11ffaece-ed38-4850-9702-15a2fcda3dc4', context: PLATFORM }),
    gate('lever', { room: 'D03Z02S03', object: 'ACT_Lever', saved: '168cb04f-b812-4426-98e5-0daedb36da82', context: PLATFORM }),
    gate('lever', { room: 'D03Z02S08', object: 'ACT_Lever', saved: '7e52698a-57bb-40c1-868a-c65271eb996c', context: PLATFORM }),
    gate('lever', { room: 'D03Z02S11', object: 'ACT_Lever (1)', nth: '_1', saved: '2d0ec12e-b183-49ac-bc26-a4c9706df99e', context: PLATFORM }),
    gate('lever', { room: 'D03Z02S11', object: 'ACT_Lever', nth: '_2', saved: '291ad3e5-693c-4dd8-a0fa-87890aefb456', context: PLATFORM }),
];

const BY_ID = new Map(GATES.map(g => [g.id, g]));
export const gateOf = (id: string): Gate => need(BY_ID.get(id), () => `no gate is ${id}`);

/** The gates a set flag says are open. */
export const gatesOfFlag = (flag: string): string[] =>
    GATES.filter(g => g.flag === flag).map(g => g.id);
