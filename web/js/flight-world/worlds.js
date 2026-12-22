// Which world a song flies through (docs/fly-worlds-plan.md), and its journey: pure, unit-tested (tests/flight-worlds.test.js).
// Chosen from what the song's file already says (its genres), with a small map by name only where the genres can't say. The
// same song is always the same world and the same journey (seeded by its id).
//
// Respect, as rules the tests keep:
// - snow and lit winter windows only for a song whose own genres say Christmas;
// - a Jewish or Yiddish song gets golden hills, groves, water and stars: never snow, never a building;
// - a spiritual or the blues gets a wide river, woods and stars: never a farm, a field of crops or a building;
// - no symbol of any faith, no people and no text in any world.

/** Songs whose genres can't say where they belong, and why. */
const SONGS = {
    shenandoah: 'river', // a river song, tagged a shanty
    'shall-we-gather': 'river', // "at the river"
    'lift-every-voice': 'river', // landscape and light alone, as the spirituals
    'skye-boat-song': 'sea', // "over the sea to Skye"
    'the-water-is-wide': 'sea',
    'la-paloma': 'sea', // sung from a ship leaving Havana
    'asleep-in-the-deep': 'sea',
    'with-cat-like-tread': 'sea', // The Pirates of Penzance
    'abide-with-me': 'evening', // "fast falls the eventide"
    'all-through-the-night': 'evening',
    'o-sacred-head-now-wounded': 'evening', // tagged Easter, but sung for the Passion: quiet water, not a spring of butterflies
    'when-i-survey-the-wondrous-cross': 'evening',
    'caro-mio-ben': 'hills', // an Italian love song
    'now-is-the-month-of-maying': 'spring',
};

/** The first of these that one of the song's genres names decides. Order matters: faith and origin before form. */
const GENRES = [
    ['hills', ['jewish', 'yiddish']],
    ['winter', ['christmas', 'carol']],
    ['river', ['spiritual', 'blues']],
    ['sea', ['sea shanty']],
    ['evening', ['lullaby']],
    ['highlands', ['scottish', 'irish']],
    ['blossom', ['japanese']],
    ['spring', ['easter']],
    ['harvest', ['thanksgiving']],
    ['fair', ['birthday', 'celebration', 'round', "children's"]],
    ['town', ['barbershop', 'parlor song', 'early popular song']],
    ['mountains', ['classical', 'choral', 'art song', 'comic opera']],
    ['prairie', ['american']],
];
const DEFAULT_WORLD = 'valley';

/**
 * Each world: the places its journey may visit (places.js), where it opens (`first`) and the place after it (`then`, if it matters), where the sunset finds it (open water
 * to mirror it) and where night falls; `wild`, land and light alone, nothing built; `sky`, a palette over the day's own (light.js); `land`, its pigments (places.js);
 * `from`, the hour it starts at (0 the afternoon, 1 the night); `moods`, the colors its sunset and sunrise may take (light.js); `weather` (weather.js).
 */
export const WORLDS = {
    valley: { first: ['meadow'], then: 'farm', places: ['woods', 'farm', 'gorge', 'lavender', 'riverbend'], sunset: ['lake'], night: ['village'], land: 'green', moods: ['gold'] },
    harvest: { first: ['orchard'], then: 'farm', places: ['riverbend', 'farm', 'orchard', 'woods'], sunset: ['lake'], night: ['village'], land: 'autumn', weather: 'leaves', from: 0.12, moods: ['ember', 'gold'] },
    winter: { first: ['meadow'], then: 'pines', places: ['farm', 'gorge', 'pines', 'riverbend'], sunset: ['lake'], night: ['village'], land: 'snow', sky: 'winter', weather: 'snow', from: 0.2, moods: ['ice'] },
    river: { first: ['riverbend'], places: ['woods', 'marsh', 'gorge', 'meadow', 'riverbend'], sunset: ['lake'], night: ['marsh', 'lake'], wild: true, land: 'river', moods: ['clear', 'ember'] },
    hills: { first: ['grove'], places: ['blossom', 'gorge', 'meadow', 'grove', 'riverbend'], sunset: ['lake', 'grove'], night: ['grove', 'lake'], wild: true, land: 'gold', sky: 'gold', from: 0.1, moods: ['apricot', 'ember'] },
    sea: { first: ['coast'], places: ['islands', 'sails', 'coast', 'islands'], sunset: ['sails'], night: ['lighthouse'], land: 'isle', sky: 'sea', moods: ['aqua', 'ember'] },
    evening: { first: ['lavender', 'meadow'], places: ['woods', 'riverbend', 'marsh', 'meadow'], sunset: ['lake'], night: ['marsh', 'lake'], land: 'soft', from: 0.36, moods: ['lilac', 'rose'] },
    highlands: { first: ['moor'], places: ['gorge', 'pines', 'bridge', 'riverbend', 'moor'], sunset: ['lake'], night: ['lake', 'moor'], land: 'heather', moods: ['violet'] },
    mountains: { first: ['alps'], places: ['gorge', 'pines', 'bridge', 'riverbend', 'alps'], sunset: ['lake'], night: ['lake', 'pines'], land: 'alpine', moods: ['alpine', 'rose'] },
    prairie: { first: ['prairie'], places: ['riverbend', 'canyon', 'woods', 'prairie'], sunset: ['prairie', 'canyon'], night: ['prairie'], land: 'dry', sky: 'gold', moods: ['storm'] },
    spring: { first: ['blossom'], places: ['meadow', 'riverbend', 'orchard', 'woods', 'gorge'], sunset: ['lake'], night: ['lake', 'meadow'], land: 'fresh', weather: 'petals', moods: ['rose', 'candy'] },
    blossom: { first: ['blossom'], places: ['riverbend', 'alps', 'woods', 'blossom'], sunset: ['lake'], night: ['blossom', 'lake'], land: 'fresh', weather: 'petals', moods: ['petal'] },
    fair: { first: ['balloons'], places: ['farm', 'tulips', 'balloons', 'meadow'], sunset: ['lake'], night: ['village'], land: 'fresh', moods: ['candy', 'clear'] },
    town: { first: ['riverbend'], places: ['farm', 'orchard', 'balloons', 'meadow'], sunset: ['lake'], night: ['village'], land: 'green', moods: ['ember', 'rose'] },
};

/** The world for a song (`{ id, genre }`, a template or a catalogue entry): its key in WORLDS. */
export function worldFor(song) {
    const slug = String(song?.id ?? '').replace(/-uk$/, '');
    if (SONGS[slug]) return SONGS[slug];
    const genres = [song?.genre ?? []].flat().map((name) => String(name).trim().toLowerCase());
    return GENRES.find(([, names]) => names.some((name) => genres.includes(name)))?.[0] ?? DEFAULT_WORLD;
}

/** A seed from a song's id (FNV-1a), so the same song is always the same world. */
export function seedOf(id) {
    let h = 2166136261;
    for (const c of String(id ?? '')) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return h >>> 0;
}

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
    const own = WORLDS[world] ?? WORLDS[DEFAULT_WORLD];
    const { first } = own;
    const then = farther ? null : own.then;
    // A flight with a land of its own goes farther afield (wander.js, FARTHER), its world's own places the likelier for its sunset and night.
    const [places, sunset, night] = farther ? [[...new Set([...own.places, ...farther.places])], [...own.sunset, ...own.sunset, ...farther.sunset], [...own.night, ...own.night, ...farther.night]] : [own.places, own.sunset, own.night];
    const roll = dice(seed);
    const pick = (list) => list[Math.floor(roll() * list.length)];
    const total = course.beats * course.secondsPerBeat;
    const least = Math.min(16, Math.max(8, total / 6)) * 0.9;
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
        if (i === legs.length - 1 && legs.length > 1) place = pick(night);
        else if (i === golden && i > 0) place = pick(sunset);
        else if (i === 0) place = pick(first);
        else if (i === 1 && then) place = then;
        else place = deal(leg.before);
        if (legs[i + 1]) legs[i + 1].before = place;
        return { start: leg.start, stop: legs[i + 1]?.start ?? leg.stop, place, side: roll() < 0.5 ? -1 : 1, seed: Math.floor(roll() * 4294967295) };
    });
}
