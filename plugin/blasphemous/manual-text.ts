/*
 * The text of Reference's manual, in our own words; manual.ts says when each part shows. No text of
 * the game's is here, only names. The buttons are those the game's own pad settings and the players'
 * guides agree on; where they don't (which button opens the map), the row is left out.
 */

export interface ManualText {
    readonly title: string;
    readonly summary: string;
    readonly notes: readonly string[];
}

export const BACKSTORY = {
    cvstodia: {
        title: 'A land of guilt',
        summary: 'In Cvstodia, guilt and grief take shape, and walk about.',
        notes: [
            'People call the power behind it the Miracle. It hears their prayers, and answers with a gift or a curse as it pleases.',
            'Whoever it touches is never the same again: some are worshipped for it, some have turned into monsters.',
        ],
    },
    sword: {
        title: 'The sword',
        summary: 'Mea Culpa was made by the Miracle, out of one woman’s remorse.',
        notes: [
            'It killed her, and all that was left of her was a statue with a sword in it.',
        ],
    },
    penitent: {
        title: 'Who you play',
        summary: 'The Brotherhood of the Silent Sorrow took a vow never to speak. You are the only one of them left.',
        notes: ['The Brotherhood had set itself against the head of Cvstodia’s Church.'],
    },
} as const satisfies Record<string, ManualText>;

/* The name of a boss is in the notes: the page of a boss opens before the part of the story that tells of beating
 * them, and the sdk's check wants one gate for a name and for the first words that say it. */
export const STORY_TEXT = {
    awakening: {
        title: 'Awake among the dead',
        summary: 'All your brothers have been killed. The Miracle has sent you back, and nobody else.',
        notes: ['Take up your sword, and look for the way out of the Brotherhood’s halls.'],
    },
    warden: {
        title: 'Out of the Brotherhood',
        summary: 'A giant with a candlestick stood between you and the door, and fell.',
        notes: ['He was the Warden of the Silent Sorrow.', 'Your pilgrimage starts on the road outside.'],
    },
    witness: {
        title: 'What the witness asks',
        summary: 'Three trials lie ahead, in whatever order you like. Each is worth one Holy Wound.',
        notes: [
            'Without all three Wounds, the great church called the Mother of Mothers stays shut, and so does the way to its relic, the Cradle of Affliction.',
            'You have this from Deogracias, along with a thorn. Guilt makes it grow, and how far it has grown matters at the very end.',
        ],
    },
    attrition: {
        title: 'The Wound of Attrition',
        summary: 'You won the fight in Mercy Dreams, and met one of the golden Visages in a dream.',
        notes: ['It was Ten Piedad you beat.', 'Each Visage guards one Holy Wound. This one gave you Attrition.'],
    },
    contrition: {
        title: 'The Wound of Contrition',
        summary: 'You won the fight under Grievance Ascends, and dreamt of a Visage.',
        notes: ['It was the Tres Angustias you beat.', 'Its Holy Wound is Contrition.'],
    },
    compunction: {
        title: 'The Wound of Compunction',
        summary: 'The lady of the convent lost to you in her own halls, and you dreamt of a Visage.',
        notes: ['She was Our Lady of the Charred Visage.', 'Its Holy Wound is Compunction.'],
    },
    bridge: {
        title: 'Over the Three Calvaries',
        summary: 'Esdras held the bridge to the Mother of Mothers for the Anointed Legion, and lost it to you.',
        notes: ['His Holiness Escribar has his throne in the church on the far side.'],
    },
    masks: {
        title: 'Masks for the lift',
        summary: 'You have beaten at least one of the three who guard a mask.',
        notes: [
            'All three masks belong in the great lift of the Archcathedral Rooftops. Each lets it climb one floor more.',
        ],
    },
    legion: {
        title: 'The Legion’s commander',
        summary: 'The last guard of the rooftops is beaten, but not dead.',
        notes: ['She is Crisanta of the Wrapped Agony, and leads the Legion.', 'Only His Holiness is left now.'],
    },
    throne: {
        title: 'His Holiness falls',
        summary: 'Escribar fell twice: once as His Holiness, and again as what the Miracle had made of him.',
        notes: [
            'That was the Last Son of the Miracle.',
            'The mountain of ash behind his hall is what is left of him: the Miracle had made him a tree, and the tree burned.',
            'Your last climb goes up it, to the throne.',
        ],
    },
    climb: {
        title: 'The next Father',
        summary: 'The Penitent One takes Escribar’s place, by dying on his throne.',
        notes: [
            'This is the ending with the thorn full grown: Cvstodia has its next Father, and nothing about the Miracle has changed.',
            'But somebody comes for Mea Culpa: Crisanta.',
        ],
    },
    sink: {
        title: 'The ending without it',
        summary: 'Many penitents have tried this mountain, and it kept them all. It keeps you too.',
        notes: [],
    },
    wills: {
        title: 'The ending of the fourth wound',
        summary: 'It costs you your life, which was the Miracle’s to give.',
        notes: [
            'But there is no Miracle any more: you and Crisanta have killed the High Wills, who made it.',
        ],
    },
    visage: {
        title: 'The brother who was shut away',
        summary: 'A fourth golden Visage is locked away, and it is blind: its eyes are elsewhere in Cvstodia.',
        notes: ['Take both of them to it, if you want what its brothers would rather keep quiet.'],
    },
    dawn: {
        title: 'The horn and the sleepers',
        summary: 'Jibrael’s horn can wake four women sealed in glass: the Amanecidas.',
        notes: [
            'Look for him again in four other places. Each time he plays, one of the tombs rises somewhere in Cvstodia.',
        ],
    },
    laudes: {
        title: 'The first Amanecida',
        summary: 'Laudes came first. The other four sisters came out of her devotion.',
        notes: ['With Laudes beaten none of the five is left asleep, and Jibrael’s errand is over.'],
    },
    miriam: {
        title: 'A traveller from elsewhere',
        summary: 'Miriam was on her way through another world when the Miracle dragged her into this one.',
        notes: ['What would take her home is a mirror, and it is broken: go through the portals, and run the courses there to get the pieces.'],
    },
} as const satisfies Record<string, ManualText>;

export const PEOPLE_TEXT = {
    penitent: {
        title: 'The Penitent One',
        summary: 'The one you play: a masked swordsman who never says a word.',
        notes: ['Mea Culpa is his only weapon. It gets stronger at its altars, and each altar has more moves to teach.'],
    },
    deogracias: {
        title: 'Deogracias',
        summary: 'A giant in ropes and a green hood, who sees everything and tells it.',
        notes: ['The voice that tells the story is his.'],
    },
    tirso: {
        title: 'Tirso',
        summary: 'Nurses the sick of Albero, with a few others of his order.',
        notes: ['Bring him the herbs you find, and before a boss rather than after: patients die while he has none.'],
    },
    lvdovico: {
        title: 'Lvdovico',
        summary: 'A voice behind a wooden hatch in the wall of Albero’s church.',
        notes: ['His order buries those whom everyone else forgot. He is looking for what remains of one Tentudía.'],
    },
    undertaker: {
        title: 'The Undertaker',
        summary: 'Up to the waist in sand and jars, under Albero.',
        notes: ['Hand over the bones you find in the Ossuary. The more there are, the better the rewards.'],
    },
    candelaria: {
        title: 'Candelaria',
        summary: 'An old trader, bent under a huge pot of wares.',
        notes: ['Each of her three shops sells different things.'],
    },
    nacimiento: {
        title: 'Nacimiento',
        summary: 'The one to see when your flasks heal too little.',
        notes: ['He asks for quicksilver and Tears, and keeps one flask each time.'],
    },
    jailed_ghost: {
        title: 'The jailed ghost',
        summary: 'An arm reaching out of a cage that hangs from the ceiling.',
        notes: ['Every Knot of Rosary Rope you give makes room for one more rosary bead.'],
    },
    gemino: {
        title: 'Gemino',
        summary: 'Locked in a metal statue and left out in the snow.',
        notes: ['Don’t put off helping him: one more boss beaten can be one too many.'],
    },
    altasgracias: {
        title: 'Altasgracias',
        summary: 'Something alive, inside a huge egg of black hair.',
        notes: ['There are three plates before the egg, for three gifts.'],
    },
    socorro: {
        title: 'Socorro',
        summary: 'Bound to a throne, where she suffers what condemned prisoners should.',
        notes: [
            'She prayed for it herself, out of pity for them.',
            'Three Marks of Refuge would free her. So would your sword.',
        ],
    },
    cleofas: {
        title: 'Cleofas',
        summary: 'Left the order that buries the dead, to watch over one who suffers.',
        notes: ['What you do for her decides what becomes of him. Talk to Lvdovico about him too, before you look for him again.'],
    },
    diosdado: {
        title: 'Diosdado',
        summary: 'Carries the keys to every shelf of the forbidden library.',
        notes: ['Something in there keeps banging, and he would like you to stop it.'],
    },
    viridiana: {
        title: 'Viridiana',
        summary: 'If you let her, she heals you in some of the boss fights.',
        notes: ['Every fight she helps in makes her older. Three is the most she can bear.'],
    },
    redento: {
        title: 'Redento',
        summary: 'You keep running into him on the road, and each time something is in his way.',
        notes: ['See him past it, and most times he has a gift for you.'],
    },
    jocinero: {
        title: 'Jocinero',
        summary: 'Let his kin out of their cages, and he thanks you for it, twice.',
        notes: ['The first gift is at twenty, the second when no cage is left. He is one of them himself.'],
    },
    fourth_visage: {
        title: 'The Fourth Visage',
        summary: 'A golden face without eyes, among roots, through a door in the library.',
        notes: [],
    },
    miriam: {
        title: 'Miriam',
        summary: 'A fighter from another world, stranded in this one.',
        notes: ['Find the shards for her, and you can call on her in a fight, by a prayer.'],
    },
    jibrael: {
        title: 'Jibrael',
        summary: 'He can wake the Amanecidas, with a horn that has him by both arms.',
        notes: ['You meet him only on a second pilgrimage.'],
    },
} as const satisfies Record<string, ManualText>;

/** A boss: who they are, and where they are fought. */
export interface BossText {
    readonly title: string;
    readonly summary: string;
    readonly where: string;
    /** how to win, for the fight itself; none for those no public source tells of */
    readonly notes?: readonly string[];
}

export const BOSS_TEXT = {
    boss_elderbrother: {
        title: 'Warden of the Silent Sorrow',
        summary: 'A crouching giant, who swings a golden candlestick.',
        where: 'The Brotherhood of the Silent Sorrow',
        notes: [
            'When he swings the candlestick, slide past him and strike from behind.',
            'When he jumps, get out from under him.',
        ],
    },
    boss_piety: {
        title: 'Ten Piedad',
        summary: 'Horned, and all bark and bone. Claws, stamps, and makes roots shoot up.',
        where: 'Mercy Dreams',
        notes: [
            'Stay close to him: after a swipe he is open for a moment.',
            'Fists in the air mean roots all round him: run for the edge of the room.',
            'He also throws seeds that leave thorns. You can cut those down.',
        ],
    },
    boss_burntface: {
        title: 'Our Lady of the Charred Visage',
        summary: 'Everyone admired her face, until she burned it herself and became a nun.',
        /* the region is named after her, and Missions says this beside a name it holds back */
        where: 'The convent at the top of the peaks',
        notes: [
            'Only her forehead can be hurt, so strike as you jump.',
            'Knock her orange balls back at her with your sword. The beams and the fire have to be dodged.',
            'At half her health a second hand joins in: keep moving.',
        ],
    },
    boss_anguish: {
        title: 'Tres Angustias',
        summary: 'Three sorrows in long robes, who fight you together.',
        where: 'Behind a door at the bottom of Grievance Ascends',
        notes: [
            'Fire rises from below, so fight your way up the ledges. The side walls can be climbed.',
            'They are easiest to hit when they fly close together.',
            'When the three become one, get clear of the beam.',
        ],
    },
    boss_esdras: {
        title: 'Esdras, of the Anointed Legion',
        summary: 'A soldier in red with a heavy iron ball.',
        where: 'The Bridge of the Three Calvaries',
        notes: [
            'A spin along the bridge leaves lightning behind it: jump over him, then stand between the bolts.',
            'He takes his time over the heavy blow. Parry it, and hit back.',
            'Late in the fight somebody comes flying to his side. Go on striking him.',
        ],
    },
    boss_bejeweled: {
        title: 'Melquíades, The Exhumed Archbishop',
        summary: 'A dead archbishop in all his jewels, carried by many hands.',
        where: 'The Mother of Mothers',
        notes: [
            'Strike the arms that carry him until he drops, then go for his head.',
            'Stand between the pillars of light.',
            'Past half his health he hurries from side to side.',
        ],
    },
    boss_blindbaby: {
        title: 'Expósito, Scion of Abjuration',
        summary: 'An enormous infant with covered eyes, nursed by a figure of woven cane.',
        where: 'The Sleeping Canvases',
        notes: [
            'Keep moving. The child grabs whoever stands still for long, and that is death at once.',
            'What you strike is the long creature on the ledge. While it spits fire, stand right under it.',
            'A ring on the floor round you means that its tail is coming up there.',
        ],
    },
    boss_quirce: {
        title: 'Quirce, Returned By The Flames',
        summary: 'Burned once already. Vanishes, and throws a sword of fire.',
        where: 'The Wall of the Holy Prohibitions',
        notes: [
            'Fire springs up behind him when he dashes.',
            'His sword flies through the room and bounces. Thrown from the ceiling, it goes all along the walls.',
            'The second half brings more fire.',
        ],
    },
    boss_crisanta: {
        title: 'Crisanta of the Wrapped Agony',
        summary: 'Leads the Anointed Legion, and fights a good deal like you.',
        where: 'The Archcathedral Rooftops',
        notes: [
            'Parry her cuts, and strike while she reels.',
            'If she waits with her sword up, she wants you to hit it. Parry the blow she gives back.',
            'Later she vanishes, and comes back at one side to charge. Jump over her, or parry.',
        ],
    },
    boss_isidora: {
        title: 'Isidora, Voice of the Dead',
        summary: 'Sings among the bones, with a long scythe.',
        where: 'Below the Ossuary, in Albero',
        notes: [
            'She is quick, but most of her scythe’s blows can be parried.',
            'Look out for her pillars of fire.',
        ],
    },
    boss_sierpes: {
        title: 'Sierpes',
        summary: 'A sea serpent in a golden collar, with lightning at its call.',
        where: 'Mourning and Havoc',
        notes: [
            'Her mouth is where she can be hurt. Strike while it is open, and step back before it shuts.',
            'She begins with a lunge across the whole place: run from it.',
            'Crouch when lightning from her tail comes after you.',
        ],
    },
    boss_amanecida1: {
        title: 'Amanecida of the Golden Blades',
        summary: 'Fights with a golden axe.',
        where: 'The Mountains of the Endless Dusk, above Jondo, once the horn has been played in the Echoes of Salt',
    },
    boss_amanecida2: {
        title: 'Amanecida of the Bejeweled Arrow',
        summary: 'Fights with a golden bow.',
        where: 'The Graveyard of the Peaks, once the horn has been played in the convent',
    },
    boss_amanecida3: {
        title: 'Amanecida of the Chiselled Steel',
        summary: 'Fights with a curved golden sword.',
        where: 'The Patio of the Silent Steps, once the horn has been played on the rooftops',
    },
    boss_amanecida4: {
        title: 'Amanecida of the Molten Thorn',
        summary: 'Fights with a golden lance.',
        where: 'The Wall of the Holy Prohibitions, once the horn has been played there',
    },
    boss_laudes: {
        title: 'Laudes, the first of the Amanecidas',
        summary: 'Fights with the weapons of all four others.',
        where: 'The Hall of the Dawning',
    },
} as const satisfies Record<string, BossText>;

export const LAST_BOSSES: ReadonlyArray<
    BossText & {
        readonly id: string;
        /** the game's id for them in their fight */
        readonly kind: string;
    }
> = [
    {
        id: 'escribar',
        kind: 'BS07',
        title: 'His Holiness Escribar',
        summary: 'The head of the Church, still on his throne.',
        where: 'The Deambulatory of His Holiness',
        notes: [
            'Strike until he puts up his shield, dodge what he sends out, then slide back to him.',
        ],
    },
    {
        id: 'last_son',
        kind: 'BS17',
        title: 'The Last Son of the Miracle',
        summary: 'What the Miracle made of him.',
        where: 'The Deambulatory of His Holiness, right after',
        notes: [
            'Beat down the flying sword first: the mask opens only then.',
            'Jump up the ledges and strike until the mask shuts. Then the sword is back, and it starts again.',
        ],
    },
];

interface HowTo {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly notes?: readonly string[];
}

export const HOW_TO: readonly HowTo[] = [
    {
        id: 'parry',
        title: 'Parrying',
        summary: 'Press parry just before a blow lands, and hit back while the enemy reels.',
        notes: [
            'The answering blow does more harm than a plain one.',
            'Not every attack can be parried. Dodge those, or jump.',
        ],
    },
    {
        id: 'fervour',
        title: 'Fervour and prayers',
        summary: 'Every blow you land brings some fervour back, and prayers use it up.',
        notes: ['Some of the sword’s special moves use it too.'],
    },
    {
        id: 'healing',
        title: 'Healing and saving',
        summary: 'Kneel at a Prie Dieu to save, heal and refill your flasks.',
        notes: [
            'It also brings back the enemies you have killed, but not the bosses.',
            'If you die, you get up again at the last one you knelt at.',
            'Drinking a flask takes a moment, so step away from the fight first.',
        ],
    },
    {
        id: 'guilt',
        title: 'Guilt',
        summary: 'Dying leaves a piece of your guilt where you fell.',
        notes: [
            'Until you pick it up, you hold less fervour and earn fewer Tears.',
            'Confessor statues charge Tears, and clear all of it at once, wherever you left it.',
        ],
    },
    {
        id: 'tears',
        title: 'Tears of Atonement',
        summary: 'Your money. Enemies leave it when they die.',
        notes: ['Spend it at Mea Culpa altars on new moves, and with the traders.'],
    },
    {
        id: 'equipment',
        title: 'What you wear',
        summary: 'Rosary beads, relics, one prayer and one sword heart at a time.',
        notes: [
            'Beads make you stronger in small ways. Relics change what you can do or where you can go.',
            'A sword heart gives with one hand and often takes with the other.',
        ],
    },
    {
        id: 'again',
        title: 'Starting again',
        summary: 'After an ending, the same save can go round again: what you carried comes along, and enemies hit harder.',
        notes: ['Some people, and some fights, are only there from the second time on.'],
    },
];

/** What a button does, and which it is on each pad (the core's ids for them). */
interface Button {
    readonly label: string;
    readonly detail: string;
    readonly xbox: string;
    readonly ps: string;
}

export const BUTTONS: readonly Button[] = [
    { label: 'Jump', detail: 'Off the ground, and up through the thin ledges.', xbox: 'A', ps: 'Cross' },
    { label: 'Attack', detail: 'Strikes with Mea Culpa, your sword.', xbox: 'X', ps: 'Square' },
    { label: 'Dodge', detail: 'Slides you along the ground, out of a blow’s way.', xbox: 'RT', ps: 'R2' },
    { label: 'Parry', detail: 'Press it just before a blow lands.', xbox: 'RB', ps: 'R1' },
    { label: 'Drink a Bile Flask', detail: 'Heals you, but takes a moment.', xbox: 'LB', ps: 'L1' },
    { label: 'Say a prayer', detail: 'The one you wear, for some of your fervour.', xbox: 'LT', ps: 'L2' },
    { label: 'Ranged attack', detail: 'Once you have learnt it.', xbox: 'B', ps: 'Circle' },
    { label: 'Talk, kneel, open', detail: 'Whatever is in front of you.', xbox: 'Y', ps: 'Triangle' },
];

/** What each relic does, by the game's id; told once it is found. The number is what Inventory calls it by. */
export const RELIC_TEXT = {
    RE01: { title: 'Relic 1: ground of blood', summary: 'Red spots that float in the air become ledges to stand on.' },
    RE02: { title: 'Relic 2: the bell for secrets', summary: 'You hear a chime in a room with a hidden place.' },
    RE03: { title: 'Relic 3: sure feet in mud', summary: 'You walk through mud as if it were firm ground.' },
    RE04: { title: 'Relic 4: words of the dead', summary: 'You can listen to the bodies that lie about Cvstodia.' },
    RE05: { title: 'Relic 5: a soft fall', summary: 'You can drop into a pit and live: you land in the room below.' },
    RE07: { title: 'Relic 7: safe breath', summary: 'Poisonous fog does you no harm.' },
    RE10: { title: 'Relic 10: roots that wake', summary: 'Sleeping roots grow as you come near, to climb or to cross by.' },
} as const satisfies Record<string, { title: string; summary: string }>;

/** What bars a way, and what it takes: a relic, or something in the words' own. */
interface Barrier {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly notes?: readonly string[];
    readonly relic?: keyof typeof RELIC_TEXT;
    readonly needsText?: string;
}

export const BARRIERS: readonly Barrier[] = [
    {
        id: 'blood',
        title: 'Red spots in the air',
        summary: 'Ledges, for whoever wears the right relic. It lies where you woke, in the Brotherhood, behind a locked door.',
        notes: ['A trader in Mercy Dreams sells the key to that door.'],
        relic: 'RE01',
    },
    {
        id: 'fog',
        title: 'Poisonous fog',
        summary: 'It eats at your health while you stand in it. The relic against it is in Grievance Ascends.',
        relic: 'RE07',
    },
    {
        id: 'roots',
        title: 'Roots on a wall',
        summary: 'With the right relic they grow into something to climb, or a bridge.',
        notes: ['It is the reward of an errand, for somebody in Grievance Ascends who asks for three gifts.'],
        relic: 'RE10',
    },
    {
        id: 'mud',
        title: 'Deep mud',
        summary: 'It slows you to a crawl. A pilgrim you meet on the road can lead you to the relic for it.',
        relic: 'RE03',
    },
    {
        id: 'pits',
        title: 'Pits with no floor',
        summary: 'A fall kills you, unless you wear the relic you get for freeing twenty Children of Moonlight.',
        relic: 'RE05',
    },
    {
        id: 'gates',
        title: 'Gates, ladders and levers',
        summary: 'Many are shortcuts that only open from the far side: go round once, and the way back is short.',
        notes: ['Most have a pin on the Map once you have been near, and its card says how each opens.'],
        needsText: 'Its own lever, or the other side',
    },
    {
        id: 'walls',
        title: 'Walls that break',
        summary: 'Some hide a room or a thing to find. Hit whatever looks cracked or out of place.',
        needsText: 'Your sword',
    },
];
