// What happens on a flight (js/flight-world/wonders/moments.js; docs/fly-worlds-plan.md, "Moments"): over thousands of flights, a small surprise
// on most, a rare moment on about one in eight, a legend on about one in a hundred; each where and when it may be, one at a time, called by the
// music; and always the same for the same flight.
import { tubeOf } from '/js/flight-world/tube-way.js';
import { castFor, TRAIN_AHEAD } from '/js/flight-world/life/cast.js';
import { BOOKS, numbered, picked } from '/js/flight-world/books.js';
import { layOfTheLand } from '/js/flight-world/lay.js';
import { morningFor } from '/js/flight-world/mornings.js';
import { unitOf } from '/js/flight-frame.js';
import { NATURE } from '/js/flight-world/places.js';
import { AIRS, FARTHER, wanderFor } from '/js/flight-world/wander.js';
import { aheadOf, bestOf, drawOf, flightWith, happens, lightsOf, MOMENTS, momentsFor, momentsOf, ODDS, stageFor, waitsFor } from '/js/flight-world/wonders/moments.js';
import { spanOf } from '/js/flight-world/wonders/when.js';
import { hourAt, journeyFor, worldFor, WORLDS } from '/js/flight-world/worlds.js';
import { courseFrom, tuneOf } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const template = fetch('/templates/amazing-grace.json').then((r) => r.json());
const seeds = (n) => Array.from({ length: n }, (_, i) => Math.imul(i + 1, 2654435761) >>> 0);
const songs = async () => {
    const short = await template;
    const longer = { ...short, tempo: (short.tempo ?? 80) / 3 }; // the same tune, three times as long to sing
    return [courseFrom(short), courseFrom(longer)];
};

test('flight moments: every one says when, where, how long and what paints it, and keeps the rules of respect', () => {
    const calls = ['peak', 'held', 'breath', 'last', 'dawn', 'tube'];
    for (const [name, one] of Object.entries(MOMENTS)) {
        assert(one.tier in ODDS, `${name}: ${one.tier}`);
        assert(['sky', 'land'].includes(one.stage), `${name} is in the sky or on the land`);
        assert(one.calls.length && one.calls.every((call) => calls.includes(call)), `${name} is called by ${one.calls}`);
        assert(one.calls.includes('dawn') ? one.calls.length === 1 : one.hours[0] >= 0 && one.hours[0] < one.hours[1] && one.hours[1] <= 1, `${name}: ${one.hours}`);
        assert(one.lead >= 0 && one.lasts > 0, `${name}: how long`);
        assert((one.ahead ?? 0) >= 0 && (one.ahead ?? 0) <= 120, `${name}: how far ahead`);
        assert(one.house ? !one.draw : typeof one.draw === 'function', `${name} has something to paint it`);
        for (const world of [...(one.worlds ?? []), ...(one.not ?? [])]) assert(WORLDS[world], `${name}: ${world} is a world`);
        for (const air of one.airs ?? []) assert(AIRS[air], `${name}: ${air} is a weather`);
        if (one.built && one.worlds) assert(!one.worlds.some((world) => WORLDS[world].wild), `${name}: nothing made in a world of land and light alone`);
    }
});

test('flight moments: a number draws a rare one about one time in eight, a legend one in a hundred, a small surprise most times', () => {
    const drawn = seeds(20000).map((seed) => drawOf(numbered(seed)));
    const share = (is) => drawn.filter(is).length / drawn.length;
    assert(Math.abs(share(({ tier }) => tier === 'rare') - ODDS.rare) < 0.008, `rare ${share(({ tier }) => tier === 'rare')}`);
    assert(Math.abs(share(({ tier }) => tier === 'legend') - ODDS.legend) < 0.003, `legend ${share(({ tier }) => tier === 'legend')}`);
    assert(Math.abs(share(({ tier }) => tier === 'gift') - ODDS.gift) < 0.006, `a gift ${share(({ tier }) => tier === 'gift')}`);
    assert(Math.abs(share(({ often }) => often) - ODDS.often) < 0.015, `often ${share(({ often }) => often)}`);
});

test('flight moments: each only where and when it may be, one at a time, clear of the world\'s own wonder and of the ending', async () => {
    for (const course of await songs()) for (const world of Object.keys(WORLDS)) for (const seed of seeds(1500)) {
        const { moments, own } = happens(world, course, seed);
        const where = `${world} ${seed}, ${Math.round(course.beats * course.secondsPerBeat)} s: ${moments.map(({ name, beat }) => `${name} ${beat}`).join(', ')}`;
        const spb = course.secondsPerBeat;
        moments.forEach((one, i) => {
            const about = MOMENTS[one.name];
            assert((!about.worlds || about.worlds.includes(world)) && !about.not?.includes(world) && !(about.built && WORLDS[world].wild), where);
            assert(!about.airs || about.airs.includes(wanderFor(world, seed).weather), `${where}: the weather`);
            if (one.dawn) return;
            const hour = hourAt(WORLDS[world], one.beat / course.beats);
            assert(hour >= about.hours[0] && hour <= about.hours[1], `${where}: its hour`);
            assert(one.from * spb >= 5 && one.to <= course.beats + 3 / spb, `${where}: not in the first picture nor in the fireworks`);
            for (const other of [...moments.slice(i + 1), ...own.filter(({ name }) => !about.beside?.includes(name)).map((its) => spanOf(its, course))]) assert(other.dawn && other.from >= course.beats ? true : one.from >= other.to || one.to <= other.from, `${where}: two at once`);
            const called = [course.calls.peak, course.calls.last, ...course.calls.held, ...course.phrases.map(([start]) => start)];
            assert(called.includes(one.beat) || (one.name === 'lighttube' && tubeOf(course).from === one.beat), `${where}: the music calls it`);
        });
        assert(moments.filter(({ tier }) => tier !== 'often').length <= 1, `${where}: one rare one at most`);
    }
});

test('flight moments: no bridge, canyon or gorge while one is there, and no train in sight of one on the land', async () => {
    const [course] = await songs();
    for (const world of Object.keys(WORLDS)) for (const seed of seeds(60)) {
        const today = wanderFor(world, seed);
        const journey = journeyFor(world, course, seed, FARTHER[world]);
        const stage = stageFor(world, course, seed);
        const lay = layOfTheLand({ course, journey, seed, nature: NATURE[world], morning: morningFor(world, seed, true), today, avoid: stage.avoid, BEAT: 3.5, UNIT: unitOf(course) });
        const cast = castFor(world, journey, stage.busy, today.meet);
        for (const one of stage.moments.filter(({ dawn }) => !dawn)) {
            for (const pass of lay.passes) assert(pass.from > one.to + aheadOf(one.name) / 3.5 || pass.to < one.from || (pass.kind === 'skim' && one.stage === 'sky') || (['skim', 'avenue'].includes(pass.kind) && one.tier === 'often'), `${world} ${seed}: a ${pass.kind} at ${pass.beat} with ${one.name} at ${one.beat}`);
            journey.forEach((leg, i) => {
                assert(one.stage === 'sky' || cast[i] !== 'steam' || one.from >= leg.stop + 8 || one.to <= leg.start - TRAIN_AHEAD, `${world} ${seed}: the train in sight of ${one.name}`);
                if (one.from >= leg.stop || one.to <= leg.start) return;
                assert(one.stage === 'sky' ? cast[i] !== 'whale' : cast[i] === null, `${world} ${seed}: ${cast[i]} with ${one.name}`);
            });
        }
    }
});

test('flight moments: the same flight always has the same ones, whichever part of the song is flown and in whatever key', async () => {
    const song = await template;
    const course = courseFrom(song);
    for (const seed of seeds(400)) {
        const was = JSON.stringify(happens('valley', course, seed));
        assert(JSON.stringify(happens('valley', courseFrom(song), seed)) === was, `${seed}: again`);
        for (const part of song.parts) for (const shift of [-5, 3]) assert(JSON.stringify(happens('valley', courseFrom(song, { line: part.key, shift, harmony: part === tuneOf(song) }), seed)) === was, `${seed}: ${part.key}, ${shift}`);
    }
    assert(momentsFor('valley', course, null).length === 0, 'none without a number: a song\'s own land has only what is always there');
});

test('flight moments: a shared flight\'s page, a friend and a video have the same ones: the song as the server gives it is enough', async () => {
    const song = await template;
    // App\\Support\\Sharing\\Flight::song: what a flight's page is given.
    const only = (from, keys) => Object.fromEntries(Object.entries(from).filter(([key]) => keys.includes(key)));
    const given = JSON.parse(JSON.stringify({
        ...only(song, ['id', 'tempo', 'timeSignature', 'genre', 'chords']), sections: (song.sections ?? []).map((section) => only(section, ['phrases'])),
        parts: song.parts.map((part) => ({ ...only(part, ['key', 'name', 'melody', 'range']), guide: { notes: part.guide.notes.map((note) => only(note, ['beat', 'length', 'pitch', 'lyric'])) } })),
    }));
    for (const seed of seeds(400)) assert(JSON.stringify(happens('valley', courseFrom(given), seed)) === JSON.stringify(happens('valley', courseFrom(song), seed)), `${seed}`);
});

test('flight moments: a flight is remembered by its rare one at its best, while it\'s there, and never by a small one', async () => {
    for (const course of await songs()) for (const world of ['valley', 'starlit', 'river']) for (const seed of seeds(1500)) {
        const rare = momentsFor(world, course, seed).find(({ tier }) => tier !== 'often');
        const best = bestOf(world, course, seed);
        assert(best?.name === rare?.name, `${world} ${seed}: ${best?.name}, not ${rare?.name}`);
        if (rare?.dawn) assert(best.beat === course.beats && best.seconds >= 0, `${world} ${seed}: after first light`);
        else if (rare) assert(best.beat >= rare.from && best.beat <= rare.to && !best.seconds, `${world} ${seed}: ${rare.name} at ${best.beat}, there from ${rare.from} to ${rare.to}`);
    }
    assert(bestOf('valley', (await songs())[0], null) === null, 'a song\'s own land has none');
});

test('flight moments: in the third book the northern lights came on about one flight in fifteen, over any night dark and clear enough, alone in the sky, and rise with the last note', async () => {
    for (const course of await songs()) for (const world of Object.keys(WORLDS)) {
        const flights = seeds(4000).map((seed) => 2 * 2 ** 32 + seed);
        const spb = course.secondsPerBeat;
        let met = 0;
        for (const flight of flights) {
            const { moments, own } = happens(world, course, flight);
            const lights = moments.find(({ name }) => name === 'northern');
            const told = `${world} ${flight}: ${JSON.stringify(moments)}`;
            assert(waitsFor(world, course, flight) === (lights ? 4 : 0) && stageFor(world, course, flight).waits === (lights ? 4 : 0), `${told}: the morning waits for them, and for nothing else`);
            if (!lights) continue;
            met += 1;
            assert(lights.beat === course.calls.last && lights.to === course.beats && !lights.dawn, `${told}: with the last note, till the end`);
            assert(hourAt(WORLDS[world], lights.beat / course.beats) >= 0.8, `${told}: at night`);
            assert(!own.some(({ name }) => name === 'aurora') && moments.filter(({ tier }) => tier !== 'often').length === 1, `${told}: never with the winter's own, nor another rare one`);
            assert(moments.every((one) => one === lights || momentsOf(2 * 2 ** 32).northern.beside.includes(one.name) || one.to <= lights.from), `${told}: nothing in their way`);
            const best = bestOf(world, course, flight);
            assert(best.name === 'northern' && best.beat === course.beats && best.seconds > -2 && best.seconds < 1, `${told}: remembered just as the light comes`);
        }
        const share = met / flights.length;
        assert(['winter', 'highlands', 'prairie'].includes(world) ? met === 0 : Math.abs(share - 1 / 15) < 0.014, `${world}, ${Math.round(course.beats * spb)} s: ${share}`);
    }
});

test('flight moments: a number from before the northern lights never has them, and has all it had', async () => {
    const [course] = await songs();
    for (let book = 0; book < 2; book++) {
        assert(!momentsOf(book * 2 ** 32).northern && !BOOKS[book].odds.gift, `book ${book + 1} has no such chance`);
        for (const world of Object.keys(WORLDS)) for (const seed of seeds(300)) {
            const flight = book * 2 ** 32 + seed;
            assert(!momentsFor(world, course, flight).some(({ name }) => name === 'northern') && drawOf(flight).tier !== 'gift' && waitsFor(world, course, flight) === 0, `${world} ${flight}`);
        }
    }
    // And the same chance in the third book is the same flight as in the second, but for them.
    for (const world of ['valley', 'starlit', 'winter']) for (const seed of seeds(1500)) {
        if (drawOf(2 * 2 ** 32 + seed).tier === 'gift') continue;
        assert(JSON.stringify(happens(world, course, 2 * 2 ** 32 + seed)) === JSON.stringify(happens(world, course, 2 ** 32 + seed)), `${world} ${seed}`);
    }
});

test('flight moments: since the fourth book every flight has the northern lights, whatever else it has, and is the flight it would have been', async () => {
    for (const course of await songs()) for (const world of Object.keys(WORLDS)) for (const seed of seeds(300)) {
        const [first, now] = [picked(seed), numbered(seed)];
        for (const flight of [first, now]) {
            const { waits } = lightsOf(flight);
            assert(waits > 2 && waitsFor(world, course, flight) === waits && stageFor(world, course, flight).lights === lightsOf(flight), `${world} ${flight}: the morning waits for them`);
            assert(drawOf(flight).tier !== 'gift' && !happens(world, course, flight).moments.some(({ name }) => name === 'northern'), `${world} ${flight}: and they're no gift`);
        }
        assert(JSON.stringify(happens(world, course, first)) === JSON.stringify(happens(world, course, seed)), `${world} ${seed}: as in the first book`);
        // The valley has a wonder of its own from the eighth: what's small makes room for it, what's rare is as it was.
        const rare = (flight) => JSON.stringify(happens(world, course, flight).moments.filter(({ name, tier }) => tier !== 'often' && !momentsOf(now)[name].open));
        if (world === 'valley') { if (drawOf(2 * 2 ** 32 + seed).tier !== 'gift') assert(rare(now) === rare(2 * 2 ** 32 + seed), `${world} ${seed}: its rare ones as in the third`); }
        else if (drawOf(2 * 2 ** 32 + seed).tier !== 'gift') assert(JSON.stringify(happens(world, course, now)) === JSON.stringify(happens(world, course, 2 * 2 ** 32 + seed)) || happens(world, course, now).moments.some(({ name }) => momentsOf(now)[name].open), `${world} ${seed}: as in the third`);
    }
    for (const flight of [null, 7, 2 ** 32 + 7, 2 * 2 ** 32 + 7]) assert(lightsOf(flight) === null, `${flight}: none before`);
});

test('flight moments: one asked for is found on a real flight, wherever it may be', async () => {
    const [short, long] = await songs();
    for (const [name, { worlds, not = [], built }] of Object.entries(MOMENTS)) {
        const world = (worlds ?? Object.keys(WORLDS)).find((one) => !not.includes(one) && !(built && WORLDS[one].wild));
        const asked = name === 'lighttube' ? [short, long].map((course) => ({ ...course, song: { id: 'a-tune-of-its-own', genre: ['folk'] } })) : [short, long]; // never in a hymn
        const found = asked.map((course) => [course, flightWith(name, course, { world, most: 20000 })]).find(([, flight]) => flight !== null);
        assert(found, `${name} can be seen in the ${world}`);
        assert(momentsFor(world, found[0], found[1]).some((one) => one.name === name), `${name} at ${found[1]}`);
    }
    assert(flightWith('nothing', short) === null, 'nothing there is');
});

test('flight moments: from the eighth book on the greatest of the sky come in where the tune about them is low, as often as before', async () => {
    const course = courseFrom(await template);
    const top = (beat) => Math.max(...course.notes.filter((note) => note.beat < beat + 5 / course.secondsPerBeat && note.beat + (note.length ?? 1) > beat - 1 / course.secondsPerBeat).map(({ midi }) => midi));
    const EACH = 2 ** 32;
    let met = 0;
    for (const name of ['eclipse', 'starwhale', 'harvestmoon', 'ringedworld']) for (let i = 0, from = 7 * EACH; i < 2; i++) {
        const seed = flightWith(name, course, { from, most: 40000 });
        if (seed === null) break;
        from = seed + 1;
        const [now, before] = [seed, seed - EACH].map((flight) => happens(worldFor(course.song, flight), course, flight).moments.find((one) => one.name === name));
        assert(now && before, `${name}, flight ${seed}: in both books`);
        assert(top(now.beat) <= top(before.beat), `${name}, flight ${seed}: ${top(now.beat)} over it, ${top(before.beat)} before`);
        met += 1;
    }
    assert(met > 3, `${met} looked at`);
});
