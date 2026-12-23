// Which world a song flies through (docs/fly-worlds-plan.md), and its journey: pure, unit-tested (tests/flight-worlds.test.js).
// Chosen from what the song's file already says (its genres), with a small map by name only where the genres can't say. The
// same song is always the same world and the same journey (seeded by its id).
//
// Respect, as rules the tests keep:
// - snow and lit winter windows only for a song whose own genres say Christmas;
// - a Jewish or Yiddish song gets golden hills, groves, water and stars: never snow, never a building;
// - a spiritual or the blues gets a wide river, woods and stars: never a farm, a field of crops or a building;
// - no symbol of any faith, no people and no text in any world.

import { bookOf } from './books.js';

/**
 * Each world, what's chosen from in its book (books/1.js) and here what it looks like: the places its journey may visit (places.js), where it opens (`first`) and the place after it (`then`, if it matters), where the sunset finds it (open water
 * to mirror it) and where night falls; `wild`, land and light alone, nothing built; `sky`, a palette over the day's own (light.js); `land`, its pigments (places.js);
 * `from`, the hour it starts at (0 the afternoon, 1 the night), or `hours`, how its day goes by (light.js); `way`, its places in their order, a choice of a few for each phrase
 * or two (in place of `first` and `places`); `stars`, whether its night is the great sky (sky.js); `strokes`, how much of a brush there is in it (brush.js); `moonless`, so nothing raises a moon in it; `moon`, how big its moon is and its color; `openings`, its first pictures (opening.js); `moods`, the colors its sunset and sunrise may take (light.js); `weather` (weather.js).
 */
const LOOKS = {
    valley: { land: 'green' },
    harvest: { land: 'autumn', sky: 'harvest', weather: 'leaves', moon: [1.5, 0xffca92] },
    winter: { land: 'snow', sky: 'winter', weather: 'snow' },
    river: { land: 'river', sky: 'river' },
    hills: { land: 'gold', sky: 'hills' },
    sea: { land: 'isle', sky: 'sea' },
    evening: { land: 'soft', sky: 'evening' },
    highlands: { land: 'heather', sky: 'highlands' },
    mountains: { land: 'alpine', sky: 'mountains' },
    prairie: { land: 'dry', sky: 'prairie' },
    spring: { land: 'fresh', sky: 'spring', weather: 'petals' },
    blossom: { land: 'fresh', sky: 'blossom', moon: [1.35, 0xffe6dc], weather: 'petals' },
    // Twinkle's: one river from an orchard at the golden hour to the stars. The first star is out from the first note.
    starlit: { land: 'starlit', sky: 'starlit', stars: true, strokes: 0.45, moonless: true },
    fair: { land: 'fresh', sky: 'fair' },
    town: { land: 'green', sky: 'town' },
};

const whole = new Map();
/** Every world as a flight's book has it: what it's chosen from (books/) and what it looks like. */
export function worldsOf(flight = null) {
    const book = bookOf(flight);
    if (!whole.has(book)) whole.set(book, Object.fromEntries(Object.entries(book.worlds).map(([name, chances]) => [name, { openings: book.openings, ...LOOKS[name], ...chances }])));
    return whole.get(book);
}
export const WORLDS = worldsOf(); // as they are today

/** The hour at a share of the song in a world (0 the afternoon, 1 the night): evenly from the one it starts at, or as its own `hours` say, `[share of the song, hour]`. */
export function hourAt({ from = 0, hours = null }, p) {
    const share = Math.min(1, Math.max(0, p));
    if (!hours) return from + (1 - from) * share;
    const i = Math.max(1, hours.findIndex(([to]) => to >= share));
    const [[p0, h0], [p1, h1]] = [hours[i - 1], hours[i]];
    return h0 + ((h1 - h0) * (share - p0)) / (p1 - p0);
}

/** The world for a song (`{ id, genre }`, a template or a catalogue entry): its key in WORLDS. As a flight's book has it, or today's. */
export function worldFor(song, flight = null) {
    const { songs, genres: known, world } = bookOf(flight);
    const slug = String(song?.id ?? '').replace(/-uk$/, '');
    if (songs[slug]) return songs[slug];
    const genres = [song?.genre ?? []].flat().map((name) => String(name).trim().toLowerCase());
    return known.find(([, names]) => names.some((name) => genres.includes(name)))?.[0] ?? world;
}

/** A seed from a song's id (FNV-1a), so the same song is always the same world. */
export function seedOf(id) {
    let h = 2166136261;
    for (const c of String(id ?? '')) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return h >>> 0;
}

/** What a flight's first picture is drawn from: each world its own, so one number isn't the same tree and stream in every world. */
export const pictureSeed = (world, flight) => (world === 'valley' ? flight >>> 0 : ((flight >>> 0) ^ seedOf(world)) >>> 0);

/** Numbers from 0 to 1 from a seed, always the same ones (mulberry32). */
export function dice(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export const SUNSET_AT = 0.64; // how far through the song the sunset is at its height

/**
 * The song's phrases gathered into legs, each a place: `[{ start, stop, place, side, seed }]` in beats. A leg is eight
 * seconds or more (a long song's up to sixteen), so the scenery changes with the music and never hurries. The leg at the
 * sunset's height gets the world's sunset place, the last its night, and no place follows itself. `farther`: more places for a
 * flight with a land of its own (wander.js).
 */
export function journeyFor(world, course, seed, farther = null) {
    const own = worldsOf(seed)[world] ?? worldsOf(seed)[bookOf(seed).world];
    const { first } = own;
    const then = farther ? null : own.then;
    // A flight with a land of its own goes farther afield (wander.js, FARTHER), its world's own places the likelier for its sunset and night.
    const [places, sunset, night] = farther ? [[...new Set([...own.places, ...farther.places])], [...own.sunset, ...own.sunset, ...farther.sunset], [...own.night, ...own.night, ...farther.night]] : [own.places, own.sunset, own.night];
    const roll = dice(seed);
    const pick = (list) => list[Math.floor(roll() * list.length)];
    const total = course.beats * course.secondsPerBeat;
    const least = own.way ? Math.min(16, Math.max(5, (total / own.way.length) * 0.8)) : Math.min(16, Math.max(8, total / 6)) * 0.9;
    const legs = [];
    for (const [start, stop] of course.phrases) {
        const leg = legs.at(-1);
        if (leg && (leg.stop - leg.start) * course.secondsPerBeat < least) leg.stop = stop;
        else legs.push({ start, stop });
    }
    const end = legs.at(-1);
    if (legs.length > 1 && (end.stop - end.start) * course.secondsPerBeat < least * 0.6) legs.splice(-2, 2, { start: legs.at(-2).start, stop: end.stop });
    end.stop = Math.max(end.stop, course.beats);
    legs[0].start = Math.min(0, legs[0].start);
    const ordered = own.way && legs.length <= own.way.length + 1;
    // The middle places come from a shuffled deck, dealt again once they've all been seen.
    let deck = [];
    const deal = (before) => {
        if (!deck.length) deck = places.map((place) => [roll(), place]).sort((a, b) => a[0] - b[0]).map(([, place]) => place);
        const at = Math.max(0, deck.findIndex((place) => place !== before));
        return deck.splice(at, 1)[0];
    };
    const golden = legs.findIndex((leg) => leg.stop > course.beats * SUNSET_AT);
    return legs.map((leg, i) => {
        let place;
        if (ordered) place = pick(own.way[Math.round((i * (own.way.length - 1)) / Math.max(1, legs.length - 1))]);
        else if (i === legs.length - 1 && legs.length > 1) place = pick(night);
        else if (i === golden && i > 0) place = pick(sunset);
        else if (i === 0) place = pick(first);
        else if (i === 1 && then) place = then;
        else place = deal(leg.before);
        if (legs[i + 1]) legs[i + 1].before = place;
        return { start: leg.start, stop: legs[i + 1]?.start ?? leg.stop, place, side: roll() < 0.5 ? -1 : 1, seed: Math.floor(roll() * 4294967295) };
    });
}
