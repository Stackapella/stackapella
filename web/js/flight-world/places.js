// The places a journey visits (docs/fly-worlds-plan.md), as numbers: the lay of each one's land and what grows there. A few
// places done well. lay.js shapes them, trees.js and
// life/meadow.js plant them, build.js puts up what people made (never the people).

/**
 * A place: `drop`, how far under the tune its floor lies; `wide`, the level floor either side of the way; `steep`, how the
 * hills rise from it, and `wall`, how high (1, the world's own); `rough`, the ground's roll; `river`, half its width (a lake's or the
 * sea's too), and `wind`, how far it wanders; `pools`, whether water lies in its grass; `isles`, whether a lake has islands; `woods`, how wooded; what the ground is painted with, 0 to 1: `fields` (a patchwork),
 * `rows` (lavender, tulips), `flowers`, `heath` (heather, scrub); `trees` standing about in the open:
 * `[kind, how many in 100 units, nearest, farthest, height]`; and its landmark, `build`.
 */
export const PLACES = {
    meadow: { drop: 9, wide: 20, steep: 0.55, woods: 0.3, rough: 1.4, river: 2.1, wind: 7, flowers: 1, trees: [['round', 13, 14, 60, 5], ['poplar', 4, 18, 46, 7.5], ['bush', 10, 9, 40, 1.8]] },
    riverbend: { drop: 9, wide: 18, steep: 0.5, woods: 0.55, rough: 1.2, river: 6, wind: 13, flowers: 0.6, trees: [['willow', 9, 12, 30, 5.5], ['round', 15, 20, 66, 5.2], ['reed', 26, 7, 22, 1.7]], build: 'mooring' },
    farm: { drop: 12.5, wide: 26, steep: 0.42, woods: 0.34, rough: 1.1, river: 2.4, wind: 9, fields: 1, trees: [['round', 9, 16, 70, 4.8], ['poplar', 7, 20, 60, 7.5], ['bush', 12, 14, 60, 1.7]], build: 'farm' },
    orchard: { drop: 9, wide: 18, steep: 0.5, woods: 0.35, rough: 1, river: 2.2, wind: 7, fields: 0.35, flowers: 0.35, trees: [['orchard', 46, 12, 44, 3], ['poplar', 4, 26, 60, 7]], build: 'hay' },
    bridge: { drop: 13, wide: 26, steep: 0.95, woods: 0.62, rough: 1.4, river: 6.5, wind: 5, flowers: 0.2, trees: [['round', 26, 17, 62, 5], ['pine', 8, 24, 66, 6.5]], build: 'viaduct' },
    lake: { drop: 9, wide: 46, steep: 0.62, woods: 0.62, rough: 1, river: 38, wind: 6, flowers: 0.1, trees: [['round', 16, 44, 82, 5.4], ['pine', 14, 46, 90, 7], ['reed', 16, 38, 48, 1.8]], build: 'boats' },
    marsh: { drop: 7.5, wide: 32, steep: 0.35, woods: 0.4, rough: 0.8, river: 13, wind: 15, flowers: 0.25, trees: [['willow', 7, 16, 48, 5.6], ['reed', 60, 9, 40, 1.9], ['round', 9, 34, 76, 5]] },
    gorge: { drop: 12, wide: 19, steep: 1.5, wall: 1.35, woods: 0.85, rough: 2, river: 6.5, wind: 4, flowers: 0.1, trees: [['pine', 34, 17, 66, 6.8], ['bush', 9, 12, 34, 1.8]], build: 'falls' },
    woods: { drop: 10, wide: 18, steep: 0.6, woods: 0.95, rough: 1.5, river: 2.8, wind: 6, flowers: 0.45, trees: [['birch', 44, 11, 50, 6.8], ['round', 22, 22, 74, 6], ['bush', 14, 8.5, 40, 1.7]] },
    pines: { drop: 10, wide: 18, steep: 0.72, woods: 0.95, rough: 1.8, river: 3, wind: 6, flowers: 0.1, trees: [['pine', 74, 12, 74, 6.8], ['bush', 8, 9, 34, 1.6]] },
    village: { drop: 11, wide: 24, steep: 0.62, woods: 0.36, rough: 1.1, river: 4.2, wind: 8, fields: 0.2, flowers: 0.15, trees: [['round', 14, 13, 64, 4.8], ['poplar', 5, 20, 54, 7.2]], build: 'village' },
    lavender: { drop: 9.5, wide: 24, steep: 0.44, woods: 0.34, rough: 1.1, river: 6, wind: 9, rows: 1, flowers: 0.3, trees: [['poplar', 6, 24, 60, 8], ['round', 9, 20, 70, 4.6], ['willow', 4, 11, 26, 4.8], ['bush', 9, 9, 40, 1.6]], build: 'hay' },
    tulips: { drop: 9.5, wide: 28, steep: 0.36, woods: 0.25, rough: 0.8, river: 2.8, wind: 8, rows: 1, flowers: 0.35, trees: [['poplar', 7, 28, 66, 8], ['bush', 6, 20, 60, 1.8]], build: 'mill' },
    moor: { drop: 10, wide: 20, steep: 0.62, woods: 0.3, rough: 2.6, river: 3, wind: 11, heath: 1, trees: [['pine', 7, 20, 60, 6.4], ['birch', 5, 16, 50, 5.4], ['bush', 16, 9, 60, 1.5]] },
    alps: { drop: 10, wide: 22, steep: 0.72, woods: 0.6, rough: 1.8, river: 3.2, wind: 9, flowers: 0.75, trees: [['pine', 30, 20, 74, 7], ['bush', 6, 10, 40, 1.6]] },
    coast: { drop: 11, wide: 60, steep: 0.4, woods: 0, rough: 1.4, river: 400, wind: 0, heath: 0.35, sea: 1, trees: [['pine', 10, 0, 0, 5.5]], build: 'cliffs' },
    islands: { drop: 10, wide: 60, steep: 0, woods: 0, rough: 1, river: 400, wind: 0, sea: 1, trees: [['pine', 14, 0, 0, 5]], build: 'islands' },
    sails: { drop: 9, wide: 60, steep: 0, woods: 0, rough: 1, river: 400, wind: 0, sea: 1, trees: [], build: 'sails' },
    lighthouse: { drop: 9, wide: 60, steep: 0, woods: 0, rough: 1, river: 400, wind: 0, sea: 1, trees: [], build: 'lighthouse' },
    grove: { drop: 9.5, wide: 20, steep: 0.62, woods: 0.4, rough: 1.9, river: 2.2, wind: 8, heath: 0.3, flowers: 0.3, trees: [['olive', 34, 12, 60, 3.6], ['cypress', 11, 15, 60, 7.4], ['bush', 12, 9, 44, 1.4]] },
    blossom: { drop: 9, wide: 20, steep: 0.55, woods: 0.6, rough: 1.3, river: 3, wind: 8, flowers: 0.6, trees: [['blossom', 40, 11, 46, 4.6], ['round', 7, 30, 70, 5]] },
    prairie: { drop: 9, wide: 40, steep: 0.3, wall: 0.6, woods: 0.2, rough: 1.8, river: 2.6, wind: 12, heath: 0.2, flowers: 0.55, trees: [['round', 5, 16, 66, 4.8], ['bush', 9, 10, 60, 1.4]] },
    canyon: { drop: 13, wide: 19, steep: 1.5, wall: 1.15, woods: 0.3, rough: 1.6, river: 4.4, wind: 6, heath: 0.5, trees: [['bush', 18, 11, 50, 1.7], ['round', 5, 13, 24, 4.4]] },
    // A river in its orchards, with an old mill on the bank, a bridge of three arches, and at the end still water with lit windows round it.
    applebank: { drop: 9, wide: 20, steep: 0.5, woods: 0.4, rough: 1.2, river: 5.6, wind: 8, flowers: 1.5, trees: [['blossom', 24, 11, 42, 4.4], ['orchard', 16, 13, 48, 3.4], ['poplar', 5, 22, 60, 7.4], ['bush', 8, 9, 40, 1.7]] },
    millstream: { drop: 9.5, wide: 21, steep: 0.5, woods: 0.45, rough: 1.1, river: 5, wind: 7, fields: 0.2, flowers: 1.2, trees: [['willow', 8, 12, 34, 5.4], ['orchard', 18, 13, 48, 3.3], ['poplar', 7, 20, 60, 7.6], ['round', 10, 24, 70, 5]], build: 'watermill' },
    oldbridge: { drop: 9.5, wide: 21, steep: 0.55, woods: 0.55, rough: 1.3, river: 4.6, wind: 8, fields: 0.3, flowers: 0.6, trees: [['round', 16, 14, 62, 5], ['willow', 5, 12, 34, 5.2], ['poplar', 5, 20, 56, 7.4], ['bush', 9, 10, 40, 1.7]], build: 'oldbridge' },
    lanterns: { drop: 9, wide: 34, steep: 0.5, woods: 0.55, rough: 1, river: 21, wind: 6, flowers: 0.2, trees: [['round', 12, 28, 70, 5], ['cypress', 4, 23, 30, 16], ['cypress', 9, 25, 44, 11.5], ['willow', 5, 24, 40, 5.4], ['reed', 14, 20, 34, 1.8]], build: 'lanterns' },
    // Four kinds of room to fly in: a river lost in its own wet meadows; still water inside a ring of white trunks; the land from high up, all of it at once; and
    // a straight canal between poplars, with nothing in it but the far end.
    watermeadow: { drop: 7.5, wide: 34, steep: 0.3, woods: 0.3, rough: 0.7, river: 5, wind: 9, pools: 1, flowers: 1.1, trees: [['willow', 9, 13, 46, 5.6], ['reed', 46, 9, 40, 1.8], ['birch', 7, 18, 60, 6], ['round', 7, 30, 76, 5]] },
    birchlake: { drop: 8.5, wide: 38, steep: 0.55, woods: 0.8, rough: 1.1, river: 26, wind: 9, isles: true, flowers: 0.3, trees: [['birch', 60, 11.5, 48, 7.2], ['birch', 44, 11, 21, 4.6], ['pine', 8, 36, 80, 7], ['reed', 16, 26, 38, 1.8], ['bush', 8, 29, 50, 1.6]] },
    overlook: { drop: 19, wide: 32, steep: 0.8, wall: 1.15, woods: 0.7, rough: 2.2, river: 6, wind: 18, flowers: 0.4, trees: [['round', 22, 14, 70, 5.4], ['pine', 14, 22, 76, 7], ['bush', 10, 10, 60, 1.7]] },
    canal: { drop: 8.5, wide: 32, steep: 0.3, wall: 0.6, woods: 0.25, rough: 0.5, river: 5, wind: 0, fields: 0.55, flowers: 0.6, trees: [['poplar', 40, 10.5, 13, 8.4], ['round', 6, 30, 70, 5], ['reed', 12, 6.5, 10, 1.4]], build: 'mill' },
    balloons: { drop: 10, wide: 20, steep: 0.5, woods: 0.35, rough: 1.4, river: 2.8, wind: 9, fields: 0.35, flowers: 0.7, trees: [['round', 14, 15, 66, 5], ['poplar', 5, 22, 60, 7.4]], build: 'balloons' },
};

/**
 * A world's pigments. `lit` and `shade`: the ground in the light and out of it; `dry`: the second wash it's broken with; `rock`: cliffs
 * and shores; `heath` and `flower` (three): what grows on it; `crop` (four): the fields; `row` (two): rows; `hills`: the far ones; `deep`: the
 * water's own color; `leaves`: tints by kind of tree. `instead`: a tree
 * that grows there in another's place. `second`: how much of a sunny bank has a second wash over it, `wash`: what that wash leaves of the light (a green one, unless it says). `snow` covers it all.
 */
const GREEN = {
    lit: 0xc9d587, shade: 0x6f9c78, dry: 0xe6d79a, rock: 0xc7b79c, heath: 0xa786ab, flower: [0xf3f0e2, 0xf0b84a, 0xd9698a], crop: [0xe9d48a, 0x9fbf6a, 0xd8b36c, 0xb9cf86], row: [0x9f8ccb, 0xe4d09a], hills: 0x7596ae, deep: 0x3f86a0,
    leaves: { round: [0x8fb25a, 0x6f9c58, 0xa9bd62, 0x5f8f62], poplar: [0x7ba65a, 0x669a5c], pine: [0x3f7566, 0x4d8269, 0x376a66], birch: [0xb5c565, 0x9dbb62, 0xc9c96a], willow: [0xa5bf6e, 0x8fb06a], bush: [0x7fa35c, 0x94b066], reed: [0xb6b56a, 0x9fae62], orchard: [0x86ad5a, 0x9abb62], blossom: [0xf6c3cf, 0xf9dbe0, 0xeda9bd], olive: [0xa3b08a, 0x8fa27e], cypress: [0x4c7560, 0x42695a] },
    snow: 0,
};
const land = (over) => ({ ...GREEN, ...over, leaves: { ...GREEN.leaves, ...over.leaves } });
export const LANDS = {
    green: GREEN,
    fresh: land({ second: 1, lit: 0xb9cc88, shade: 0x6b9d80, dry: 0xd3c998, flower: [0xfdf6ec, 0xf28fa6, 0xf6cf5a], row: [0xe8697c, 0xf4c65a] }),
    // Greens with blue in them, so the gold of the hour and the night both sit well on them; its flowers white and butter yellow, with a coral one here and there to warm them.
    starlit: land({ lit: 0xc3d58c, shade: 0x5f9684, dry: 0xe8dba2, rock: 0xc9bca6, flower: [0xfffaf0, 0xf8cf52, 0xec7f6c], crop: [0xecd892, 0xa4c47c, 0xdcc084, 0xbfd494], row: [0xf1ead2, 0xa9c07a], hills: 0x7298bc, deep: 0x3787a4 }),
    autumn: land({ second: 0.8, lit: 0xdccb80, shade: 0x8f9a72, dry: 0xeac27c, crop: [0xf0cd74, 0xc7b768, 0xd99f58, 0xe8dca0], leaves: { round: [0xdc8b3c, 0xc96a38, 0xe5b04c, 0xa9a552], poplar: [0xe8bd4e, 0xd9a044], birch: [0xefc85c, 0xe5b352], willow: [0xd0b95e, 0xbfae5c], bush: [0xb9904e, 0xa89a56], orchard: [0xa8ad58, 0xc79a4c] }, hills: 0x8b93ad }),
    river: land({ second: 0.6, lit: 0xbccd8a, shade: 0x62917c, dry: 0xddd6a4, deep: 0x3b7c94, hills: 0x6f8fae }),
    gold: land({ second: 0.8, instead: { pine: 'cypress' }, lit: 0xe6d597, shade: 0xa1a081, dry: 0xf0dcae, rock: 0xdcc19a, flower: [0xf6efe0, 0xd96b56, 0xeebf56], heath: 0xb99a92, row: [0xa08cc4, 0xe8d3a0], hills: 0x9a94ae, deep: 0x3f8ea0, leaves: { round: [0xa3a866, 0x8e9c62] } }),
    isle: land({ lit: 0xc6d08c, shade: 0x6d957e, rock: 0xc2b8a8, hills: 0x7fa3b6, deep: 0x2a90aa }),
    soft: land({ second: 0.8, lit: 0xc5cf98, shade: 0x6d9088, dry: 0xe2d3ae, flower: [0xf5eef0, 0xb79ad6, 0xf0c884], row: [0xa998d2, 0xdccba6], hills: 0x7f8cb4 }),
    heather: land({ second: 0.8, wash: [0.76, 0.64, 0.84], lit: 0xb9bf7e, shade: 0x6c8874, dry: 0xcfae7c, rock: 0xa9a7a6, heath: 0xa9729f, hills: 0x6a86ae, deep: 0x34729a, flower: [0xf2ecdc, 0xb57ab0, 0xe8c95c], leaves: { bush: [0xa8945c, 0x8a9460] } }),
    alpine: land({ second: 1, lit: 0xa9c388, dry: 0xcbc79a, shade: 0x5f9a7e, rock: 0xb9bac2, hills: 0x6c8cba, deep: 0x3498aa }),
    dry: land({ second: 0.8, lit: 0xd3bd8a, shade: 0x988f70, dry: 0xdfc48c, rock: 0xd88f66, heath: 0xa7a86f, flower: [0xf8f0dc, 0xf0b23c, 0xc9739a], hills: 0xa58ba6, leaves: { bush: [0x9aa36a, 0xa9a06a] } }),
    snow: land({ lit: 0xfdfaf4, shade: 0xa3bdec, dry: 0xf4eee4, rock: 0x8c92a8, heath: 0xb5a6a8, flower: [0xffffff, 0xffffff, 0xffffff], crop: [0xfbf8f2, 0xe8eef6, 0xf5efe2, 0xeaf0f4], row: [0xdfe6f0, 0xf7f5f0], hills: 0x9db4d4, deep: 0x4a86ac, snow: 1,
        leaves: { round: [0x9a8f92, 0xa89a98], poplar: [0x9c9294, 0x8f8a90], birch: [0xb9adaa, 0xc7b9b2], pine: [0x2c5f5e, 0x376c66, 0x26525c], willow: [0xa89c98, 0x9a9294], bush: [0x8f8a90, 0xa39a98], reed: [0xc9b58e, 0xb9a98c], orchard: [0x988e90, 0xa89c9a] } }),
};

/** How a flight's season leans (wander.js), within a world's own pigments: each named one a step toward these. Never snow. */
const SEASONS = {
    early: { deep: 0x2c9a9c, lit: 0xd2e27e, shade: 0x66a482, dry: 0xe4e09a, crop: [0xcfd98a, 0x8cc070, 0xe6df9a, 0xa4cf80], leaves: { round: [0xa6cc62, 0x86b862, 0xbcd46e, 0x74a868], poplar: [0x94c062, 0x7fb066], birch: [0xc8dc6c, 0xb2d068], bush: [0x94b862, 0xa8c46c], willow: [0xb8d274, 0xa2c26e] }, forest: { bloom: 0.16 } },
    high: {},
    late: { deep: 0x2f6796, lit: 0xdcd488, shade: 0x84997a, dry: 0xeed08a, crop: [0xf0ca6c, 0xc8bd6a, 0xe2a95e, 0xd8cf8a], leaves: { round: [0x9aa85a, 0x84965a, 0xb2ae60, 0x738a5e], poplar: [0xa2a85a, 0x8a9a5c], birch: [0xd2c25e, 0xbcb45e], bush: [0x98985a, 0xa8a264], willow: [0xb8b66a, 0xa2a86a] }, forest: { larch: 0.08 } },
    turning: { lit: 0xd6cd84, shade: 0x86967a, dry: 0xeac084, crop: [0xeac26c, 0xc0b066, 0xd49c5a, 0xe0d298], leaves: { round: [0xd8953e, 0xbf7440, 0xdfb04e, 0x9aa556], poplar: [0xe2b850, 0xcfa24a], birch: [0xecca60, 0xe0b356], bush: [0xb08c50, 0xa09658], willow: [0xc8b662, 0xb4aa60] }, forest: { larch: 0.18 } },
};
/** A world's pigments and its nature with this flight's season in them. */
export function seasoned(pigments, nature, { name, much }) {
    const { forest = {}, leaves = {}, ...ground } = SEASONS[name];
    const mix = (a, b, k) => [16, 8, 0].reduce((sum, bits) => sum + (Math.round(((a >> bits) & 255) * (1 - k) + ((b >> bits) & 255) * k) << bits), 0);
    const lean = (own, to, k) => (Array.isArray(own) ? own.map((c, i) => mix(c, to[i % to.length], k)) : mix(own, to, k));
    const made = { ...pigments, leaves: { ...pigments.leaves } };
    for (const [part, to] of Object.entries(ground)) made[part] = lean(made[part], to, 0.6 * much);
    for (const [kind, to] of Object.entries(leaves)) made.leaves[kind] = lean(made.leaves[kind], to, 0.8 * much);
    const own = nature.forest ?? {};
    return { pigments: made, nature: { ...nature, forest: own.instead ? own : { ...own, ...Object.fromEntries(Object.entries(forest).filter(([part]) => own[part] === undefined).map(([part, k]) => [part, k * much])) } } };
}

/**
 * What each world's country is made of: its mountains (`tall`; `snowline` in kilometers; `soft`, hills in place of peaks; `mesa`, tops
 * laid flat; `cone`, one great mountain by itself), how wooded (`woods`), how high its valley's sides stand and how far its spurs come down (`wall`, `spur`), how open its
 * floor is (`broad`), a least width of `river`, its rock's color and beds
 * (`strata`), terraces cut in its slopes, what its forest is made of (`forest`: the share of a kind, or one kind `instead` of
 * another), whether a `castle` stands in its water at the end of the way, and whether anything is `built` in it: never for a spiritual or a Jewish song (worlds.js says which songs those are).
 */
export const NATURE = {
    valley: { tall: 1.45, snowline: 0.95 },
    harvest: { tall: 1.2, snowline: 1.5, woods: 0.95, forest: { larch: 0.16 } },
    winter: { tall: 1.4, snowline: -0.6, woods: 0.72, broad: 1.1, forest: { fir: 0.86 } },
    // A great river, and it runs on to the horizon: nothing closes it.
    river: { built: false, tall: 0.5, snowline: 9, soft: 0.9, woods: 1.15, river: 11, wall: 15, spur: 14, broad: 1.3 },
    // Old terraced hills, olives and cypresses, gold.
    hills: { built: false, forest: { instead: { pine: 'cypress', scots: 'cypress', firs: 'copse', larch: 'cypress', birch: 'olive', round: 'olive' } }, tall: 0.62, snowline: 9, soft: 0.45, woods: 0.6, terrace: 1, wall: 24 },
    sea: { tall: 0.55, snowline: 9, soft: 0.6, woods: 0 },
    evening: { tall: 0.8, snowline: 1.2, soft: 0.3, woods: 0.9 },
    // One long loch between bare heather shoulders.
    highlands: { tall: 1.0, snowline: 1.9, soft: 0.25, woods: 0.5, river: 9, wall: 26, castle: true, pigments: { crag: 0x9c9aa0 } },
    mountains: { tall: 1.6, snowline: 0.8, woods: 1, wall: 24, forest: { fir: 0.8 } },
    // Red rock laid down in beds, and tables of it along the sky.
    prairie: { tall: 0.8, snowline: 9, mesa: 1, woods: 0.4, strata: 1, broad: 1.25, wall: 17, pigments: { crag: 0xd68a62 } },
    spring: { tall: 1.25, snowline: 1.1, forest: { bloom: 0.4 } },
    starlit: { tall: 1.3, snowline: 1.0, wall: 17, woods: 0.9, broad: 1.05, forest: { bloom: 0.2 } },
    blossom: { tall: 1.12, snowline: 1.25, cone: 1, woods: 0.95, forest: { bloom: 0.7 } },
    fair: { tall: 0.75, snowline: 1.3, soft: 0.2, wall: 15 },
    town: { tall: 0.7, snowline: 1.4, soft: 0.35, wall: 16 },
};
