// A new land each flight (docs/fly-worlds-plan.md, "A new land each flight"). The song's world stays its own; a flight's number draws the
// country itself: what stands along the sky, how wide the valley is and which side of it is high, how the water wanders, which
// places the song passes through, the air of the day, how far the season has gone and who is met. What happens on it: wonders/moments.js.
// Pure, unit-tested over hundreds of flights (tests/flight-wander.test.js). Without a number it's `SAME`: the song's own land, every time.
//
// Chance is kept to what looks well: a great peak stands clear of the sun, a high wall never on the peak's side nor before the sunset,
// open water where the sun goes down. Respect is worldFor's: nothing here adds a building, a crop, snow or a fir to a world that has none.

import { bookOf } from './books.js';
import { dice } from './worlds.js';

/** The song's own land: every number as it is in worlds.js, places.js and range.js. */
export const SAME = {
    own: false,
    book: bookOf(), // of chances (books.js)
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
    weather: null, // the day's, by name (AIRS)
    air: null, // and what it is
    mood: null, // the sunset's colors (light.js), from the world's own few
    meet: null, // a number for who is met (life/cast.js)
    moon: 1,
    scatter: 0,
    through: [], // what the land may take you through (passes.js), likeliest first
    canyon: false, // and whether a long canyon is part of it
    red: false, // and that's the Red Canyon
    rock: null, // with these in it: `{ tall, low, first }`, by name, and which has its place first (canyon.js)
};

// What a flight's land is drawn from is in its book (books/1.js). `skylines`, what may stand along the sky, drawn for a sun that goes down on the left (range.js turns it
// all round for one on the right). Peaks: `[how far across, how far off in kilometers, how high, how wide]`, each a range to draw from; `ridge`, how high the folded rock
// between stands; `gap`, where the ranges either side begin and are whole; `fold`, how big their folds are; `hands`, the left's and the right's. Mountains keep their great
// peak, for the morning that breaks over its shoulder. `through`: a bridge only where something's built; rock, trees and water anywhere they belong. `canyon`: red rock, ice
// in the snow, sea cliffs, a wooded ravine; never a farmland's, a fair's or a town's. `settled`: the worlds with houses to put in them.
/** Those of today's book. */
export const { farther: FARTHER, through: THROUGH, canyon: CANYON } = bookOf();

/** The day's weather: `clouds`, more or less of them; `towers`, `[how many, how big]` the cumulus stand; `mist`, how thick the morning's lies; `far`, how far you see; `streaks`, high thin cloud; `rain`, a shower that goes over. */
export const AIRS = {
    clear: { clouds: -0.12, towers: [4, 0.65], mist: 0, far: 1.25, streaks: 0.4, rain: 0 },
    heaped: { clouds: 0.02, towers: [11, 1.4], mist: 0, far: 1.05, streaks: 0.6, rain: 0 },
    misty: { clouds: -0.04, towers: [6, 0.9], mist: 0.62, far: 0.42, streaks: 0.8, rain: 0 },
    high: { clouds: -0.09, towers: [3, 0.6], mist: 0, far: 1.1, streaks: 2.3, rain: 0 },
    shower: { clouds: 0.07, towers: [9, 1.15], mist: 0.12, far: 0.85, streaks: 0.8, rain: 1 },
    fair: { clouds: 0, towers: [9, 1], mist: 0, far: 1, streaks: 1, rain: 0 },
};

/** The places a flight's journey may also visit (`journeyFor`), as its book has them. */
export function fartherOf(world, flight = null) {
    const { farther } = bookOf(flight);
    return farther[world] ?? farther.valley;
}

/** This flight's land. */
export function wanderFor(world, seed) {
    const book = bookOf(seed);
    const roll = dice(seed ^ 0x3ae5);
    const between = (a, b) => a + (b - a) * roll();
    const pick = (list) => list[Math.floor(roll() * list.length)];

    const name = pick(book.sky[world] ?? book.sky.valley);
    const line = book.skylines[name];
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

    const settled = book.settled.includes(world);
    const hamlets = settled ? Array.from({ length: Math.floor(between(0, 3.4)) }, () => ({ at: between(0.16, 0.86), side: roll() < 0.5 ? -1 : 1, away: between(30, 58), many: 2 + Math.floor(roll() * 5), seed: Math.floor(roll() * 4294967295) })) : [];
    const seasons = book.seasons[world] ?? book.seasons.valley;
    const evenings = book.evenings[world] ?? [];
    const draw = dice(own ^ 0x1c3f);
    const open = draw() < book.nothing;
    const through = open ? [] : Object.entries(book.through[world] ?? book.through.valley).map(([kind, likely]) => [draw() ** (1 / likely), kind]).sort((a, b) => b[0] - a[0]).map(([, kind]) => kind);
    const canyon = dice(own ^ 0x5134)() < (book.canyon[world] ?? 0);
    const red = canyon && dice(own ^ 0x6c3b)() < (book.red?.[world] ?? 0);
    const stone = dice(own ^ 0x2f71);
    const one = (list) => list[Math.floor(stone() * list.length)];
    const today = {
        ...SAME,
        own: true,
        book,
        through,
        canyon,
        red,
        rock: red ? { tall: one(book.rocks.tall), low: one(book.rocks.low), first: one(['tall', 'tall', 'low']) } : null,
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
        weather: pick(book.skies[world] ?? book.weathers),
        mood: roll() < 0.6 ? pick(evenings) : null,
        meet: [roll(), Math.floor(roll() * 4294967295)][1], // the first was for something else once: the land of a number stays as it was
        moon: roll() < 0.2 ? between(1.4, 1.9) : between(0.85, 1.15),
        scatter: Math.floor(roll() * 997),
    };
    return { ...today, air: AIRS[today.weather] };
}
