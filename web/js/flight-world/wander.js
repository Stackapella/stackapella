// A new land each flight (docs/fly-worlds-plan.md, "A new land each flight"). The song's world stays its own; a flight's number draws the
// country itself: what stands along the sky, how wide the valley is and which side of it is high, how the water wanders, which
// places the song passes through, the air of the day, how far the season has gone, who is met, and now and then something rare.
// Pure, unit-tested over hundreds of flights (tests/flight-wander.test.js). Without a number it's `SAME`: the song's own land, every time.
//
// Chance is kept to what looks well: a great peak stands clear of the sun, a high wall never on the peak's side nor before the sunset,
// open water where the sun goes down. Respect is worldFor's: nothing here adds a building, a crop, snow or a fir to a world that has none.

import { dice } from './worlds.js';

/** The song's own land: every number as it is in worlds.js, places.js and range.js. */
export const SAME = {
    own: false,
    skyline: null, // range.js's own two peaks
    range: {},
    valley: null, // what each place's numbers are times (`legOf`)
    gulf: 1, // how far the land falls away at the brink, and how long it takes to climb back
    rise: 1,
    woods: 1,
    eyots: 0, // islands in the river, how often
    hamlets: [], // little groups of houses off to the side: `{ at, side, away, many }`, `at` a share of the song
    bridges: 0, // little humped ones
    isles: 1, // how big islands are, at sea
    season: null, // `{ name, much }`
    air: null, // the day's weather
    mood: null, // the sunset's colors (light.js), from the world's own few
    rare: null, // a wonder from another world, once in a while
    meet: null, // a number for who is met (life/cast.js)
    moon: 1,
    scatter: 0,
    through: [], // what the land may take you through (passes.js), likeliest first
    canyon: false, // and whether a long canyon is part of it
};

// What may stand along the sky, drawn for a sun that goes down on the left (range.js turns it all round for one on the right). Peaks:
// `[how far across, how far off in kilometers, how high, how wide]`, each a range to draw from; `ridge`, how high the folded rock between
// stands; `gap`, where the ranges either side begin and are whole; `fold`, how big their folds are; `hands`, the left's and the right's.
const SKYLINES = {
    great: { peaks: [[[0.13, 0.2], [9.4, 12], [0.86, 1], [3, 4.2]], [[-0.6, -0.42], [9.5, 12], [0.5, 0.85], [2.6, 3.4]]], ridge: [0.8, 1.1] },
    twins: { peaks: [[[0.07, 0.1], [11, 13], [0.72, 0.86], [2.2, 2.8]], [[0.2, 0.24], [10, 12], [0.9, 1], [2.6, 3.2]]], ridge: [0.6, 0.9] },
    row: { peaks: [[[0.25, 0.29], [8.6, 9.6], [0.85, 0.95], [2.6, 3.2]], [[0.15, 0.17], [11, 12], [0.8, 0.95], [2.3, 2.8]], [[0.07, 0.09], [14, 15], [0.8, 0.95], [2.3, 2.8]], [[-0.02, 0.02], [17, 19], [0.7, 0.85], [2.3, 2.8]]], ridge: [0.4, 0.6] },
    sisters: { peaks: [[[0.02, 0.05], [15, 17], [0.85, 1], [2.4, 3]], [[0.12, 0.15], [14, 16], [0.95, 1], [2.6, 3.2]], [[0.22, 0.26], [15, 17], [0.8, 0.95], [2.4, 3]]], ridge: [0.35, 0.6], gap: [[0.1, 0.2], [0.5, 0.7]] },
    giant: { peaks: [[[0.24, 0.31], [8.8, 9.6], [0.94, 1], [3.6, 4.2]]], ridge: [0.5, 0.8], hands: [[0.5, 0.8], [1, 1]] },
    wall: { peaks: [], ridge: [1.12, 1.36], gap: [[0.05, 0.1], [0.2, 0.3]], fold: [0.26, 0.34], hands: [[0.55, 0.8], [1, 1.1]] },
    teeth: { peaks: [], ridge: [0.92, 1.12], gap: [[0.02, 0.06], [0.24, 0.34]], fold: [0.42, 0.5] },
    far: { peaks: [], ridge: [0.42, 0.6], gap: [[0.02, 0.06], [0.3, 0.5]], fold: [0.3, 0.46] },
    left: { peaks: [[[-0.46, -0.36], [8.4, 9.6], [0.85, 1], [3.4, 4.4]], [[0.2, 0.26], [15, 17], [0.55, 0.7], [2.4, 3]]], ridge: [0.6, 0.85], hands: [[1.1, 1.3], [0.4, 0.7]] },
};
// Land standing off along one side of the sea, and open water on the other.
SKYLINES.coast = { peaks: [], ridge: [2.1, 2.7], gap: [[0.05, 0.12], [0.2, 0.36]], fold: [0.3, 0.5], hands: [[0.05, 0.25], [1, 1.2]] };
SKYLINES.lee = { ...SKYLINES.coast, hands: [[0.8, 1], [0.05, 0.25]] };
// Each world's own, a few of them twice for being likelier. Mountains keep their great peak, for the morning that breaks over its shoulder.
const SKY = {
    valley: ['great', 'twins', 'row', 'sisters', 'giant', 'wall', 'teeth', 'far', 'left'], harvest: ['far', 'great', 'wall', 'sisters', 'teeth', 'left'], winter: ['great', 'twins', 'row', 'sisters', 'giant', 'wall', 'teeth'],
    river: ['far', 'far', 'wall', 'teeth', 'left'], hills: ['far', 'wall', 'teeth', 'left'], sea: ['far', 'coast', 'coast', 'lee', 'wall'], evening: ['far', 'great', 'sisters', 'wall', 'left', 'row'], highlands: ['wall', 'great', 'far', 'left', 'giant'],
    mountains: ['great', 'twins', 'giant', 'row'], prairie: ['great', 'sisters', 'row', 'wall', 'far', 'twins', 'left'], spring: ['great', 'twins', 'row', 'sisters', 'giant', 'far', 'left'], blossom: ['great'], fair: ['far', 'wall', 'teeth', 'left', 'great'], town: ['far', 'wall', 'teeth', 'left', 'great'],
};

// What each world may take you through (passes.js), and how likely each is: a bridge only where something's built; rock, trees and water anywhere
// they belong.
export const THROUGH = {
    valley: { bridge: 3, gorge: 3, arch: 2, avenue: 2, skim: 2 }, harvest: { avenue: 3, bridge: 2, skim: 2 }, winter: { bridge: 3, gorge: 3, avenue: 2, arch: 1 },
    river: { gorge: 3, arch: 2, skim: 2 }, hills: { arch: 2, avenue: 2, gorge: 2, skim: 2 }, sea: { arch: 3, stacks: 3 }, evening: { skim: 3, avenue: 2, bridge: 1 },
    highlands: { gorge: 2, skim: 2, arch: 2, bridge: 2 }, mountains: { gorge: 3, arch: 2, bridge: 2 }, prairie: { gorge: 3, arch: 3, skim: 2 },
    spring: { avenue: 3, bridge: 2, skim: 2 }, blossom: { avenue: 2, gorge: 2, skim: 2, bridge: 1 }, fair: { bridge: 2, avenue: 3, skim: 2 }, town: { bridge: 3, skim: 2, avenue: 2 },
};
/** How often a flight goes down a canyon as well: red rock, ice in the snow, sea cliffs, a wooded ravine. Never a farmland's, a fair's or a town's. */
export const CANYON = { valley: 0.3, winter: 0.3, river: 0.3, hills: 0.25, sea: 0.3, highlands: 0.35, mountains: 0.4, prairie: 0.5, blossom: 0.2 };
const NOTHING = 0.1; // and now and then a flight has none: just the open valley

/** The places a world's journey may also visit, and where its sunset and its night may fall, past worlds.js's own. Never anything built or farmed in a `wild` world. */
export const FARTHER = {
    valley: { places: ['orchard', 'meadow', 'bridge', 'marsh', 'balloons'], sunset: ['marsh', 'riverbend'], night: ['bridge', 'farm'] },
    harvest: { places: ['meadow', 'bridge', 'lavender'], sunset: ['riverbend', 'farm'], night: ['farm', 'bridge'] },
    winter: { places: ['bridge', 'marsh', 'woods'], sunset: ['riverbend', 'marsh'], night: ['pines', 'bridge'] },
    river: { places: ['blossom', 'lake'], sunset: ['marsh', 'riverbend'], night: ['riverbend'] },
    hills: { places: ['lake', 'canyon'], sunset: ['riverbend'], night: ['riverbend', 'meadow'] },
    sea: { places: ['sails', 'islands'], sunset: ['islands', 'coast'], night: [] },
    evening: { places: ['lavender', 'orchard', 'blossom'], sunset: ['marsh', 'riverbend'], night: ['meadow', 'riverbend'] },
    highlands: { places: ['woods', 'marsh', 'alps'], sunset: ['marsh'], night: ['pines'] },
    mountains: { places: ['woods', 'marsh', 'lake'], sunset: ['marsh', 'riverbend'], night: ['riverbend'] },
    prairie: { places: ['marsh', 'meadow'], sunset: ['marsh', 'riverbend'], night: ['riverbend', 'canyon'] },
    spring: { places: ['blossom', 'marsh', 'farm', 'tulips'], sunset: ['marsh', 'riverbend'], night: ['blossom'] },
    blossom: { places: ['meadow', 'gorge', 'marsh'], sunset: ['riverbend', 'marsh'], night: ['marsh'] },
    fair: { places: ['orchard', 'riverbend', 'lavender'], sunset: ['riverbend', 'balloons'], night: ['balloons'] },
    town: { places: ['bridge', 'riverbend', 'tulips', 'lavender'], sunset: ['riverbend', 'bridge'], night: ['bridge'] },
};

/** The day's weather: `clouds`, more or less of them; `towers`, `[how many, how big]` the cumulus stand; `mist`, how thick the morning's lies; `far`, how far you see; `streaks`, high thin cloud; `rain`, a shower that goes over. */
export const AIRS = {
    clear: { clouds: -0.12, towers: [4, 0.65], mist: 0, far: 1.25, streaks: 0.4, rain: 0 },
    heaped: { clouds: 0.02, towers: [11, 1.4], mist: 0, far: 1.05, streaks: 0.6, rain: 0 },
    misty: { clouds: -0.04, towers: [6, 0.9], mist: 0.62, far: 0.42, streaks: 0.8, rain: 0 },
    high: { clouds: -0.09, towers: [3, 0.6], mist: 0, far: 1.1, streaks: 2.3, rain: 0 },
    shower: { clouds: 0.07, towers: [9, 1.15], mist: 0.12, far: 0.85, streaks: 0.8, rain: 1 },
    fair: { clouds: 0, towers: [9, 1], mist: 0, far: 1, streaks: 1, rain: 0 },
};
const SKIES_OF = { winter: ['clear', 'fair', 'high', 'misty', 'heaped'], sea: ['clear', 'heaped', 'high', 'fair', 'shower'], prairie: ['clear', 'heaped', 'high', 'fair'] }; // the prairie has its own shower

/** How far the season has gone (light and leaf only, in the world's own pigments): places.js lends the colors. */
const SEASONS = {
    valley: ['early', 'high', 'late', 'turning'], harvest: ['high', 'turning', 'late'], river: ['early', 'high', 'late'], hills: ['early', 'high', 'late'], sea: ['early', 'high', 'late'], evening: ['early', 'high', 'late', 'turning'],
    highlands: ['early', 'high', 'turning'], mountains: ['early', 'high', 'late', 'turning'], prairie: ['early', 'high', 'late'], spring: ['early', 'high'], blossom: ['early', 'high'], fair: ['early', 'high', 'late'], town: ['early', 'high', 'late', 'turning'], winter: ['high'],
};

/** The sunset's colors, past each world's own (worlds.js, `moods`; light.js). */
const EVENINGS = {
    valley: ['rose', 'ember', 'clear', 'violet'], harvest: ['rose', 'storm'], winter: ['rose', 'violet'], river: ['gold', 'violet'], hills: ['gold', 'rose'], sea: ['gold', 'rose'], evening: ['violet'], highlands: ['rose', 'ember', 'clear'],
    mountains: ['violet', 'gold'], prairie: ['ember', 'gold'], spring: ['gold', 'clear'], blossom: ['rose', 'violet'], fair: ['gold', 'rose'], town: ['gold', 'violet'],
};

/** One flight in six or so meets something that belongs to another world (wonders/when.js): never made things in a wild world, never the snow's lights. */
export const RARE = {
    valley: ['starlings', 'butterflies', 'meteors', 'rainbow', 'fireflies'], harvest: ['rainbow', 'meteors', 'fireflies'], winter: ['halo'], river: ['rainbow', 'starlings'], hills: ['meteors', 'starlings'], sea: ['rainbow'],
    evening: ['starlings'], highlands: ['rainbow', 'starlings', 'butterflies'], mountains: ['meteors', 'rainbow'], prairie: ['meteors'], spring: ['rainbow', 'fireflies'], blossom: ['fireflies', 'meteors'], fair: ['rainbow'], town: ['starlings'],
};
const RARELY = 0.17;

/** Worlds with houses to put in them (cast.js's WILD, the sea and the open loch aside). */
const SETTLED = ['valley', 'harvest', 'winter', 'evening', 'mountains', 'spring', 'fair', 'town', 'highlands'];

/** This flight's land. */
export function wanderFor(world, seed) {
    const roll = dice(seed ^ 0x3ae5);
    const between = (a, b) => a + (b - a) * roll();
    const pick = (list) => list[Math.floor(roll() * list.length)];

    const name = pick(SKY[world] ?? SKY.valley);
    const line = SKYLINES[name];
    const skyline = {
        name,
        peaks: line.peaks.map(([az, far, high, wide]) => { const a = between(...az); const d = between(...far); return [Math.sin(a) * d, Math.cos(a) * d, between(...high), between(...wide)]; }),
        turns: Array.from({ length: 4 }, () => roll() * 6.28),
        ridge: between(...line.ridge),
        gap: line.gap ? line.gap.map((r) => between(...r)) : [0.04, between(0.32, 0.5)],
        fold: line.fold ? between(...line.fold) : between(0.28, 0.42),
        hands: line.hands ? line.hands.map((r) => between(...r)) : [between(0.8, 1.15), between(0.8, 1.15)],
        cone: between(0.86, 1.12),
    };
    const peaked = ['great', 'twins', 'row', 'giant'].includes(name);

    // Which side of the valley is high: neither, one, or both; never the side the great peak stands on.
    const lie = pick(['even', 'even', 'low', 'left', 'left', 'gentle', peaked ? 'low' : 'right']);
    const HANDS = { even: [1, 1], low: [0.42, 0.5], gentle: [0.7, 0.3], left: [1.7, 0.4], right: [0.45, 1.6] }[lie];
    const lies = { wide: between(0.88, 1.5), hands: HANDS, wind: between(0.6, 1.9), river: between(0.75, 1.7), slow: between(0.7, 1.45), spur: between(0.5, 1.5), turn: between(0.72, 1.4) };
    const own = roll() * 4294967295;

    const settled = SETTLED.includes(world);
    const hamlets = settled ? Array.from({ length: Math.floor(between(0, 3.4)) }, () => ({ at: between(0.16, 0.86), side: roll() < 0.5 ? -1 : 1, away: between(30, 58), many: 2 + Math.floor(roll() * 5), seed: Math.floor(roll() * 4294967295) })) : [];
    const seasons = SEASONS[world] ?? SEASONS.valley;
    const evenings = EVENINGS[world] ?? [];
    const draw = dice(own ^ 0x1c3f);
    const open = draw() < NOTHING;
    const through = open ? [] : Object.entries(THROUGH[world] ?? THROUGH.valley).map(([kind, likely]) => [draw() ** (1 / likely), kind]).sort((a, b) => b[0] - a[0]).map(([, kind]) => kind);
    return {
        ...SAME,
        own: true,
        through,
        canyon: dice(own ^ 0x5134)() < (CANYON[world] ?? 0),
        skyline,
        valley: {
            ...lies,
            lie,
            /** The place's numbers, times these: `calm` for the sunset's and the night's, which keep the sky open and the water wide. */
            legOf(i, calm) {
                if (i === 0) return { wide: 1, river: 1, wind: 1, spur: 1, hands: lies.hands.map((h) => 0.5 + h * 0.5) }; // the opening is composed on its own
                const r = dice(own ^ (i * 0x9e3779b1));
                const some = (a, b) => a + (b - a) * r();
                const hands = lies.hands.map((h) => h * some(0.85, 1.15));
                return {
                    wide: lies.wide * some(0.85, 1.2), river: calm ? Math.max(1, lies.river * some(0.85, 1.15)) : lies.river * some(0.7, 1.35), wind: lies.wind * some(0.7, 1.3), spur: lies.spur,
                    hands: calm ? hands.map((h) => Math.min(1, h)) : hands,
                };
            },
        },
        gulf: between(0.72, 1.24),
        rise: between(0.8, 1.35),
        woods: between(0.5, 1.4),
        eyots: roll() < 0.55 ? between(0.4, 1) : 0,
        hamlets,
        bridges: settled ? Math.floor(between(0, 3.2)) : 0,
        isles: between(0.6, 1.7),
        season: { name: pick(seasons), much: between(0.55, 1) },
        air: AIRS[pick(SKIES_OF[world] ?? Object.keys(AIRS))],
        mood: roll() < 0.6 ? pick(evenings) : null,
        rare: roll() < RARELY ? pick(RARE[world] ?? RARE.valley) : null,
        meet: Math.floor(roll() * 4294967295),
        moon: roll() < 0.2 ? between(1.4, 1.9) : between(0.85, 1.15),
        scatter: Math.floor(roll() * 997),
    };
}
