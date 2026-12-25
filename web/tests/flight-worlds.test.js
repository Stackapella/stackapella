// The world a song flies through (js/flight-world/worlds.js; docs/fly-worlds-plan.md): chosen from the song's own genres, the
// same one every time, and the rules of respect: Christmas scenery only for Christmas songs, nothing built or farmed in a
// spiritual's or a Jewish song's world.
import { numbered, picked } from '/js/flight-world/books.js';
import { FIRST_LANDS } from '/js/flight-choice.js';
import { DAWNS, gardenAt, MORNINGS, morningFor } from '/js/flight-world/mornings.js';
import { LANDS, PLACES } from '/js/flight-world/places.js';
import { dice, journeyFor, seedOf, SUNSET_AT, worldFor, WORLDS } from '/js/flight-world/worlds.js';
import { courseFrom } from '/js/kite-game.js';
import { assert, test } from './harness.js';

/** Every place a world's flight can visit. */
const everywhere = (world) => [...new Set([...WORLDS[world].first, ...WORLDS[world].places, ...WORLDS[world].sunset, ...WORLDS[world].night])];
/** A course of `n` phrases of `beats` each, for journeyFor. */
const course = (n, beats, secondsPerBeat = 1) => ({ beats: n * beats, secondsPerBeat, phrases: Array.from({ length: n }, (_, i) => [i * beats, (i + 1) * beats]) });

test('flight worlds: a song\'s genres choose its world', () => {
    const cases = [
        [['carol', 'christmas'], 'winter'], [['hymn', 'christmas'], 'winter'], [['classical', 'sacred', 'choral', 'christmas'], 'winter'], [['folk', 'christmas'], 'winter'],
        [['spiritual', 'gospel'], 'river'], [['spiritual', 'gospel', 'choral'], 'river'], [['blues'], 'river'],
        [['jewish', 'hanukkah', 'traditional'], 'hills'], [['yiddish', 'lullaby', 'folk'], 'hills'],
        [['sea shanty', 'folk', 'traditional'], 'sea'], [['lullaby', 'art song'], 'evening'], [['scottish', 'folk', 'new year'], 'highlands'], [['folk', 'irish'], 'highlands'],
        [['hymn', 'easter'], 'spring'], [['hymn', 'thanksgiving'], 'harvest'], [['round', "children's", 'folk'], 'fair'], [['barbershop', 'waltz', 'american'], 'town'],
        [['folk', 'american', 'waltz'], 'prairie'], [['classical', 'sacred', 'choral'], 'mountains'], [['hymn', 'gospel'], 'valley'], [[], 'valley'],
    ];
    for (const [genre, world] of cases) assert(worldFor({ id: 'a-song', genre }) === world, `${genre.join(', ') || 'none'}: ${worldFor({ id: 'a-song', genre })}, not ${world}`);
    assert(worldFor({ id: 'shenandoah', genre: ['folk', 'sea shanty'] }) === 'river', 'Shenandoah is a river');
    assert(worldFor(null) === 'valley' && worldFor({}) === 'valley', 'no song named: the valley');
});

test('flight worlds: a song placed by name never gets Christmas scenery either', () => {
    for (const id of ['shall-we-gather', 'lift-every-voice', 'skye-boat-song', 'the-water-is-wide', 'la-paloma', 'asleep-in-the-deep', 'with-cat-like-tread', 'abide-with-me', 'all-through-the-night', 'caro-mio-ben', 'now-is-the-month-of-maying', 'auld-lang-syne', 'maoz-tzur']) {
        const world = worldFor({ id, genre: ['folk'] });
        assert(WORLDS[world] && world !== 'winter', `${id}: ${world}`);
    }
});

test('flight worlds: only the winter world has snow; nothing is built or farmed in the river\'s or the hills\'', () => {
    for (const [name, world] of Object.entries(WORLDS)) {
        assert((world.weather === 'snow') === (name === 'winter') && (world.land === 'snow') === (name === 'winter'), `${name}: snow only in winter`);
        for (const place of everywhere(name)) assert(PLACES[place], `${name}: ${place} is a place`);
    }
    assert(LANDS[WORLDS.hills.land].instead.pine === 'cypress', 'no pine in the hills\' world');
    // Their worlds are `wild`: a place that has something built elsewhere (a riverbend's jetty) leaves it out there.
    for (const name of ['river', 'hills']) {
        assert(WORLDS[name].wild === true, `${name}: land and light alone`);
        for (const place of everywhere(name)) {
            const { build = null, fields = 0, rows = 0 } = PLACES[place];
            assert([null, 'falls', 'boats', 'mooring'].includes(build), `${name}: nothing built in ${place} (${build})`);
            assert(!fields && !rows, `${name}: no crops in ${place}`);
        }
    }
});

test('flight worlds: a journey follows the phrases, the sunset\'s and the night\'s places in their time, and is the same every time', () => {
    const grace = course(4, 12, 0.75); // Amazing Grace's shape: four phrases of nine seconds
    const legs = journeyFor('valley', grace, seedOf('amazing-grace'));
    assert(legs.length === 4, `a place a phrase: ${legs.length}`);
    assert(legs.every((leg, i) => leg.start === i * 12), 'each change on a phrase');
    assert(JSON.stringify(legs) === JSON.stringify(journeyFor('valley', grace, seedOf('amazing-grace'))), 'the same song, the same journey');
    assert(WORLDS.valley.sunset.includes(legs[2].place) && WORLDS.valley.night.includes(legs[3].place), 'the sunset over its place, the night over its own');
    for (const [n, beats, spb] of [[1, 8, 0.5], [2, 4, 0.4], [15, 4, 0.5], [46, 9, 0.9]]) {
        const c = course(n, beats, spb);
        for (const world of Object.keys(WORLDS)) {
            const found = journeyFor(world, c, seedOf(world + n));
            assert(found[0].start <= 0 && found.at(-1).stop >= c.beats, `${world}, ${n} phrases: from the first note to the last`);
            found.slice(1).forEach((leg, i) => assert(leg.start === found[i].stop, 'no gap between places'));
            if (n > 10) assert(found.every((leg, i) => (leg.stop - leg.start) * spb >= (i === found.length - 1 ? 4 : WORLDS[world].way ? 5 : 7)), `${world}: no place in a hurry`); // a `way` has a place a line, in a short song too
        }
    }
    assert(SUNSET_AT > 0.5 && SUNSET_AT < 0.8, 'the sunset late in the song');
});

test('flight worlds: two songs, two journeys', () => {
    const songs = ['deep-river', 'swing-low', 'wade-in-the-water', 'steal-away', 'balm-in-gilead'];
    const journeys = songs.map((id) => JSON.stringify(journeyFor('river', course(16, 6, 1), seedOf(id))));
    assert(new Set(journeys).size === songs.length, 'no two alike');
    const roll = dice(7);
    assert(Array.from({ length: 1000 }, roll).every((v) => v >= 0 && v < 1), 'numbers from 0 to 1');
});

test('flight worlds: a course carries its song, for its world', async () => {
    const template = await fetch('/templates/amazing-grace.json').then((r) => r.json());
    assert(courseFrom(template).song.id === template.id, 'the song\'s id');
    assert(worldFor(courseFrom(template).song) === 'valley', 'Amazing Grace: the valley');
});

test('flight worlds: every world has a morning of its own, the same one for the same song, and Amazing Grace keeps the great fall', () => {
    const seen = new Map();
    for (const world of Object.keys(WORLDS)) {
        assert(DAWNS[world]?.length, `${world} has a morning`);
        for (const name of DAWNS[world]) {
            assert(MORNINGS[name], `${name} is a morning`);
            assert(!seen.has(name), `${name} is ${world}'s and ${seen.get(name)}'s`);
            seen.set(name, world);
        }
        assert(JSON.stringify(morningFor(world, 7)) === JSON.stringify(morningFor(world, 7)), 'the same every time');
    }
    const grace = morningFor('valley', seedOf('amazing-grace'));
    assert(grace.name === 'falls' && !grace.flip, `${grace.name} ${grace.flip}`);
    assert(new Set(Array.from({ length: 30 }, (_, i) => `${morningFor('valley', i * 977).name}${morningFor('valley', i * 977).flip}`)).size > 2, 'two songs of one world differ');
});

test('flight worlds: the small orange sun over the lilies came on about one flight in four, never on a flight picked by eye, and never after the northern lights', () => {
    const FLIGHTS = 2000;
    for (const world of Object.keys(WORLDS)) {
        const many = Array.from({ length: FLIGHTS }, (_, i) => gardenAt(world, i)).filter(Boolean).length / FLIGHTS;
        if (world === 'winter' || PLACES[WORLDS[world].first[0]].sea) assert(many === 0, `${world}: no lilies on ice or at sea`);
        else assert(many === 0 || (many > 0.2 && many < 0.3), `${world}: ${many}`);
        for (let i = 0; i < 200; i++) assert(!gardenAt(world, numbered(i)) && !gardenAt(world, picked(i)), `${world} ${i}: a whole morning after the lights`);
        assert(!gardenAt(world, null), `${world}: the song's own land keeps its golden sunrise`);
    }
    for (const [song, flight] of Object.entries(FIRST_LANDS)) assert(!gardenAt(worldFor({ id: song, genre: ['spiritual'] }), flight), `${song}: the golden sunrise the first time`);
});
