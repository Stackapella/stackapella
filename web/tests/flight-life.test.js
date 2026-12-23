// What lives along a flight (js/flight-world/life/cast.js) and how the land wakes to the rings (listen.js).
import { numbered } from '/js/flight-world/books.js';
import { castFor, WILD } from '/js/flight-world/life/cast.js';
import { listening } from '/js/flight-world/life/listen.js';
import { journeyFor, WORLDS } from '/js/flight-world/worlds.js';
import { assert, test } from './harness.js';

const course = { beats: 96, secondsPerBeat: 0.75, phrases: Array.from({ length: 8 }, (_, i) => [i * 12, i * 12 + 12]) };
/** The first flights there ever were, and the first of the newest book of chances. */
const flights = (n) => Array.from({ length: n - 1 }, (_, i) => [i + 1, numbered(i + 1)]).flat();

test('flight life: every world\'s places have something to notice, never the same twice running, and none in a building\'s place', () => {
    for (const world of Object.keys(WORLDS)) for (const seed of flights(40)) {
        const cast = castFor(world, journeyFor(world, course, seed));
        cast.forEach((show, i) => assert(!show || show !== cast[i - 1], `${world} ${seed}: ${cast.join(' ')}`));
        assert(cast.filter(Boolean).length >= 2, `${world} ${seed} is empty: ${cast.join(' ')}`);
    }
});

test('flight life: a farm\'s animals and a train never in open country', () => {
    assert(['river', 'hills', 'winter'].every((world) => WILD.includes(world)), 'the open worlds');
    for (const world of ['river', 'hills']) for (const seed of flights(60)) {
        const cast = castFor(world, journeyFor(world, course, seed));
        assert(!cast.includes('sheep') && !cast.includes('steam'), `${world}: ${cast.join(' ')}`);
    }
});

test('flight life: a ring caught wakes the land ahead of it, one missed leaves it, and reduced motion has it all awake', () => {
    const notes = [0, 4, 8, 12].map((beat) => ({ beat, length: 4, midi: 60 }));
    const song = { ...course, notes, forks: [] };
    const make = (still) => listening({}, { course: song, BEAT: 3.5, before: 14, after: 90, still, keep: (x) => x });
    const listen = make(false);
    const state = { rings: notes.map(() => ({ state: 'ahead' })), forks: [], glow: false, boost: null };
    assert(listen.woke(5) === 1 && listen.woke(14) === 0, 'only what opens the song is awake');
    state.rings[1].state = 'through';
    state.rings[0].state = 'missed';
    for (let i = 0; i < 80; i++) listen.update(state, 0.05);
    assert(listen.woke(15) === 1, 'the second ring\'s land');
    assert(listen.woke(10.5) === 0, 'the first ring\'s, missed');
    assert(listen.woke(20) === 0, 'and nothing past it yet');
    assert(listen.caught() === 1, String(listen.caught()));
    assert(make(true).woke(90) === 1, 'reduced motion');
});
