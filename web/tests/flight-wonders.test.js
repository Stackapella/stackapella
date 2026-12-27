// Each world's own wonder (js/flight-world/wonders/when.js; docs/fly-worlds-plan.md): one that belongs only there, called by the song, one at
// a time, with nothing else on the stage; and the rules of respect.
import { bookOf, numbered, picked } from '/js/flight-world/books.js';
import { heightsOf, unitOf } from '/js/flight-frame.js';
import { castFor } from '/js/flight-world/life/cast.js';
import { layOfTheLand } from '/js/flight-world/lay.js';
import { morningFor } from '/js/flight-world/mornings.js';
import { NATURE } from '/js/flight-world/places.js';
import { lifting, wonderUniforms } from '/js/flight-world/wonders/index.js';
import { happens } from '/js/flight-world/wonders/moments.js';
import { tideLevel, WONDERS, wondersFor } from '/js/flight-world/wonders/when.js';
import { journeyFor, seedOf, WORLDS } from '/js/flight-world/worlds.js';
import { courseFrom, ringBeat } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const course = (peak) => ({ beats: 96, secondsPerBeat: 0.75, phrases: Array.from({ length: 8 }, (_, i) => [i * 12, i * 12 + 12]), peak: { beat: peak, length: 1 } });

test('flight wonders: every world has its own, and no two worlds share one but the fireflies', () => {
    // Twinkle's banks answer its stars with fireflies as the river's do.
    const all = Object.entries(WONDERS).filter(([world]) => world !== 'starlit').flatMap(([world, list]) => list.map(([name]) => [name, world]));
    assert(new Set(all.map(([name]) => name)).size === all.length, 'each belongs to one world');
    for (const world of Object.keys(WORLDS)) assert(WONDERS[world]?.length, `${world} has a wonder`);
    for (const world of Object.keys(WONDERS)) assert(WORLDS[world], `${world} is a world`);
});

test('flight wonders: the highest note calls one, or a phrase does, and two never come together', () => {
    assert(wondersFor('hills', course(35))[0].beat === 35, 'the highest note, when it falls near');
    assert(wondersFor('hills', course(90))[0].beat === 36, 'else a phrase\'s start');
    assert(wondersFor('valley', { beats: 48, secondsPerBeat: 0.75 })[0].beat === 0.42 * 48, 'and with neither, its own hour');
    for (const world of Object.keys(WONDERS)) for (const peak of [0, 11, 34, 50, 70, 95]) {
        const found = wondersFor(world, course(peak));
        found.forEach(({ name, beat }, i) => {
            assert(beat > 0 && beat < 96, `${name} within the song: ${beat}`);
            if (i) assert(beat - found[i - 1].beat >= 0.2 * 96, `${name} waits its turn`);
        });
    }
    assert(wondersFor('valley', course(38))[0].beat === 38, 'the valley\'s mist gets up on the highest note');
    for (const flight of [26, picked(26), numbered(26) - 2 ** 32]) assert(wondersFor('valley', course(38), bookOf(flight)).length === 0, 'and no flight from before the eighth book has it');
});

test('flight wonders: nothing built or farmed in the spirituals\' and the Jewish songs\' worlds, and only Christmas has the lights in the snow', () => {
    const made = ['ship', 'castle', 'balloons', 'fireworks'];
    for (const world of ['river', 'hills']) assert(!WONDERS[world].some(([name]) => made.includes(name)), `${world}: land and light alone`);
    assert(!NATURE.river.castle && !NATURE.hills.castle, 'no castle there');
    for (const [world, list] of Object.entries(WONDERS)) assert(world === 'winter' || !list.some(([name]) => name === 'aurora'), `${world} has no northern lights`);
});

test('flight wonders: a wonder\'s place shows nothing else', () => {
    for (let seed = 1; seed < 30; seed++) {
        const journey = journeyFor('spring', course(40), seed);
        const cast = castFor('spring', journey, [40]);
        const at = journey.findIndex((leg) => leg.start - 2 <= 40 && leg.stop - 2 > 40);
        assert(cast[at] === null, `${seed}: ${cast.join(' ')}`);
    }
});

test('flight wonders: the flight stays clear above the land of every morning', async () => {
    const song = courseFrom(await fetch('/templates/amazing-grace.json').then((r) => r.json()));
    for (const world of Object.keys(WORLDS)) for (const id of ['a', 'b', 'c', 'd']) {
        const seed = seedOf(`${world}-${id}`);
        const morning = morningFor(world, seed);
        const lay = layOfTheLand({ course: song, journey: journeyFor(world, song, seed), seed, nature: NATURE[world], morning, BEAT: 3.5, UNIT: unitOf(song) });
        const end = song.beats + 1;
        for (let beat = end; beat < end + 20; beat += 2) assert(lay.height(lay.path(beat), beat) < -1, `${world} ${id}: the last view is open at ${beat}`);
        assert(lay.lips.some((lip) => lip.head) === (!!morning.head && !lay.sea), `${world}: ${morning.name}`);
    }
});

test('flight wonders: the tide of cloud never reaches a ring', async () => {
    const song = courseFrom(await fetch('/templates/amazing-grace.json').then((r) => r.json()));
    for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) {
        const seed = seedOf(id);
        const lay = layOfTheLand({ course: song, journey: journeyFor('mountains', song, seed), seed, nature: NATURE.mountains, morning: morningFor('mountains', seed), BEAT: 3.5, UNIT: unitOf(song) });
        for (const note of song.notes) for (let beat = ringBeat(note) - 14; beat <= ringBeat(note); beat += 2) {
            const under = heightsOf(song)(note.midi - song.tolerance) - 0.62 - (tideLevel(lay, beat, 1) + 3);
            assert(under > 0, `${id}: cloud ${(-under).toFixed(1)} into the ring at ${note.beat}, seen from ${beat}`);
        }
    }
});

test('flight wonders: the valley\'s mist gathers before its note, lifts after it and is gone by night; and no flight of Amazing Grace is without a surprise', async () => {
    const course = courseFrom(await fetch('/templates/amazing-grace.json').then((r) => r.json()));
    let came = 0;
    for (let i = 0; i < 300; i++) {
        const { moments, own } = happens('valley', course, numbered(i * 37 + 1));
        assert(moments.length + own.length, `${numbered(i * 37 + 1)} has nothing`);
        came += own.length;
    }
    assert(came > 150 && came < 250, `the mist on ${came} of 300`);
    const { beat } = wondersFor('valley', course)[0];
    const at = (beat * course.secondsPerBeat);
    assert(at > 11 && beat / course.beats < 0.5, `${at.toFixed(1)} s in, by day`);
    for (const still of [false, true]) {
        const U = Object.fromEntries(['uNight', 'uDawn', 'uRays', 'uDusk'].map((name) => [name, { value: 0 }]));
        wonderUniforms(U);
        const { run, early } = lifting(U, still);
        const seen = Array.from({ length: 200 }, (_, i) => { const t = -early + i * 0.1; U.uRays.value = 0; run(t); return { t, up: U.uLift.value.x, much: U.uLift.value.y, rays: U.uRays.value }; });
        assert(seen[0].much < 0.01 && seen.find(({ t }) => t > 0).much > 0.99 && seen.at(-1).much === 0, 'it gathers, and goes');
        assert(still ? new Set(seen.map(({ up }) => up)).size === 1 : seen.at(-1).up > 10, still ? 'with less motion it only comes and goes' : 'it gets up');
        assert(seen.every((one, i) => !i || Math.abs(one.much - seen[i - 1].much) < 0.06), 'and never jumps');
        U.uNight.value = 1;
        run(2);
        assert(U.uLift.value.y === 0, 'none by night');
    }
});
