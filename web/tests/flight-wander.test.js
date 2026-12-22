// A new land each flight (js/flight-world/wander.js; docs/fly-worlds-plan.md): over hundreds of flights, the way stays open under every
// ring, each world keeps to itself and its rules of respect, the sun has its place in the sky, and no two flights are the same country.
import { unitOf } from '/js/flight-frame.js';
import { castFor } from '/js/flight-world/life/cast.js';
import { layOfTheLand } from '/js/flight-world/lay.js';
import { morningFor } from '/js/flight-world/mornings.js';
import { openingFor } from '/js/flight-world/opening.js';
import { LANDS, NATURE, PLACES, seasoned } from '/js/flight-world/places.js';
import { FARTHER, RARE, SAME, wanderFor } from '/js/flight-world/wander.js';
import { WONDERS, wondersFor } from '/js/flight-world/wonders/when.js';
import { journeyFor, seedOf, WORLDS } from '/js/flight-world/worlds.js';
import { courseFrom, pathX, ringBeat } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const BEAT = 3.5;
const template = fetch('/templates/amazing-grace.json').then((r) => r.json());
/** The same tune sung `n` times over, for a long song. */
const long = (course, n) => ({
    ...course,
    beats: course.beats * n,
    notes: Array.from({ length: n }, (_, k) => course.notes.map((note) => ({ ...note, beat: note.beat + k * course.beats }))).flat(),
    phrases: Array.from({ length: n }, (_, k) => course.phrases.map(([a, b]) => [a + k * course.beats, b + k * course.beats])).flat(),
});
const seeds = (n, from = 1) => Array.from({ length: n }, (_, i) => Math.imul(i + from, 2654435761) >>> 0);
const landOf = (world, course, seed) => {
    const today = wanderFor(world, seed);
    const morning = morningFor(world, seed, true);
    const journey = journeyFor(world, course, seed, FARTHER[world]);
    return { today, morning, journey, lay: layOfTheLand({ course, journey, seed, nature: NATURE[world], morning, today, BEAT, UNIT: unitOf(course) }) };
};

test('flight wander: a song with no flight\'s number has the land it always had, and a flight\'s number always the same one', async () => {
    const course = courseFrom(await template);
    const seed = seedOf('amazing-grace');
    assert(!SAME.own && !SAME.skyline && !SAME.valley && !SAME.rare && !SAME.hamlets.length, 'nothing of its own');
    assert(journeyFor('valley', course, seed).map((leg) => leg.place).join() === 'meadow,farm,lake,village', 'the meadow, the farm, the lake, the village');
    assert(JSON.stringify(wanderFor('valley', 7)) === JSON.stringify(wanderFor('valley', 7)), 'the same number, the same land');
    const heights = (land) => [3, 14, 25, 33].map((beat) => land.lay.height(12, beat).toFixed(4)).join();
    assert(heights(landOf('valley', course, 7)) === heights(landOf('valley', course, 7)), 'to the last hill');
});

test('flight wander: no ground comes near a ring on any flight, in any world', async () => {
    const short = courseFrom(await template);
    for (const world of Object.keys(WORLDS)) for (const [course, many] of [[short, 60], [long(short, 5), 6]]) for (const seed of seeds(many)) {
        const { lay } = landOf(world, course, seed);
        for (const note of course.notes) {
            const beat = ringBeat(note);
            const rim = course.tolerance * unitOf(course) + 0.62;
            for (const dx of [-rim, 0, rim]) {
                const under = (note.midi - course.low) * unitOf(course) - rim - lay.height(pathX(beat) + dx, beat);
                assert(under > 0.5, `${world} ${seed}, ${course.beats} beats: ground ${under.toFixed(1)} under the rim at ${beat}`);
            }
        }
        // And past the last one, where the view comes to rest.
        for (let beat = course.beats + 1; beat < course.beats + 20; beat += 3) assert(lay.height(lay.path(beat), beat) < -1, `${world} ${seed}: the last view is open at ${beat}`);
    }
});

test('flight wander: the first picture holds on any flight: the plane and the animals on dry ground, and no ground near a ring', async () => {
    const course = courseFrom(await template);
    for (const world of Object.keys(WORLDS)) for (const aspect of [390 / 844, 16 / 9]) for (const seed of seeds(40)) {
        const today = wanderFor(world, seed);
        const morning = morningFor(world, seed, true);
        const sea = WORLDS[world].land === 'isle';
        const opening = openingFor({ seed, course, aspect, flip: morning.flip, sea, BEAT });
        const lay = layOfTheLand({ course, journey: journeyFor(world, course, seed, FARTHER[world]), seed, nature: NATURE[world], morning, opening, today, BEAT, UNIT: unitOf(course) });
        const where = `${world} ${seed} ${opening.name} ${aspect.toFixed(2)}`;
        const dry = lay.shore(opening.rest.x, opening.rest.beat);
        assert(dry > 0.4, `${where}: the plane is dry: ${dry.toFixed(2)}`);
        if (!sea) opening.herd.forEach((one, i) => assert(lay.shore(one.x, one.beat) > 0, `${where}: animal ${i} is dry: ${lay.shore(one.x, one.beat).toFixed(2)}`));
        for (const note of course.notes) for (const dx of [-1.5, 0, 1.5]) {
            const beat = ringBeat(note);
            const under = (note.midi - course.low - course.tolerance) * unitOf(course) - 0.62 - lay.height(pathX(beat) + dx, beat);
            assert(under > 0.5, `${where}: ground ${under.toFixed(1)} under the rim at ${beat}`);
        }
    }
});

test('flight wander: every flight keeps its world\'s rules of respect', async () => {
    const course = long(courseFrom(await template), 4);
    for (const world of Object.keys(WORLDS)) for (const seed of seeds(300)) {
        const today = wanderFor(world, seed);
        const journey = journeyFor(world, course, seed, FARTHER[world]);
        const wild = WORLDS[world].wild;
        for (const [i, leg] of journey.entries()) {
            const place = PLACES[leg.place];
            assert(place, `${world}: ${leg.place} is a place`);
            assert((place.sea > 0) === (world === 'sea'), `${world}: ${leg.place}`);
            if (i) assert(leg.place !== journey[i - 1].place || i >= journey.length - 2 || leg.stop > course.beats * 0.6, `${world}: ${leg.place} twice running`);
            if (wild) assert([undefined, 'falls', 'boats', 'mooring'].includes(place.build) && !place.fields && !place.rows, `${world}: nothing built or farmed in ${leg.place}`);
        }
        if (wild) {
            assert(!today.hamlets.length && !today.bridges, `${world}: nobody lives here`);
            assert(!castFor(world, journey, [], today.meet).some((show) => ['sheep', 'steam'].includes(show)), `${world}: nothing of a farm's`);
            assert(!['ship', 'castle', 'balloons', 'fireworks'].includes(today.rare), `${world}: ${today.rare}`);
        }
        if (world === 'winter') assert(!castFor(world, journey, [], today.meet).includes('sheep'), 'no sheep in the snow');
        assert(today.rare !== 'aurora', 'the northern lights are winter\'s');
    }
    for (const rare of Object.values(RARE).flat()) assert(!['aurora', 'ship', 'castle', 'fireworks', 'balloons', 'tide'].includes(rare), `${rare} stays at home`);
    assert(Object.entries(RARE).every(([world, list]) => world === 'winter' || !list.includes('halo')), 'ice in the air only in winter');
});

test('flight wander: a season never brings snow, nor a fir to the hills', () => {
    for (const world of Object.keys(WORLDS)) for (const seed of seeds(40)) {
        const { season } = wanderFor(world, seed);
        const own = LANDS[WORLDS[world].land];
        const { pigments, nature } = seasoned(own, NATURE[world], season);
        assert(pigments.snow === own.snow && nature.snowline === NATURE[world].snowline, `${world}: snow as it was`);
        if (own.instead) assert(!nature.forest.larch && nature.forest.instead === NATURE[world].forest.instead, 'olive and cypress');
        if (world === 'winter') assert(pigments.lit === own.lit, 'winter is winter');
        for (const value of [pigments.lit, pigments.dry, ...pigments.crop, ...pigments.leaves.round]) assert(Number.isInteger(value) && value >= 0 && value <= 0xffffff, `${world}: a color, ${value}`);
    }
});

test('flight wander: the sun goes down into open sky, and no wall stands before it', async () => {
    const course = courseFrom(await template);
    for (const world of Object.keys(WORLDS)) for (const seed of seeds(200)) {
        const { today, lay } = landOf(world, course, seed);
        for (const [x, z, high] of today.skyline.peaks) {
            const az = Math.atan2(x, z);
            assert(high < 0.5 || Math.abs(az + 0.15) > 0.1, `${world} ${seed} (${today.skyline.name}): a peak at ${az.toFixed(2)}, on the sun`);
        }
        const { left, right } = lay.now(course.beats * 0.7);
        assert(left <= 1.02 && right <= 1.02, `${world} ${seed}: a wall of ${left.toFixed(1)}, ${right.toFixed(1)} before the sunset`);
    }
});

test('flight wander: twenty flights, twenty countries; and something rare about one time in six', async () => {
    const course = courseFrom(await template);
    const told = seeds(20).map((seed) => { const { today, journey, morning } = landOf('valley', course, seed); return `${today.skyline.name} ${today.valley.lie} ${journey.map((leg) => leg.place)} ${today.season.name} ${today.air.towers} ${morning.sky} ${morning.head}`; });
    assert(new Set(told).size === 20, told.join('\n'));
    const skies = new Set(seeds(60).map((seed) => wanderFor('valley', seed).skyline.name));
    assert(skies.size >= 8, `${[...skies]}`);
    const rare = seeds(1000).filter((seed) => wanderFor('valley', seed).rare).length;
    assert(rare > 120 && rare < 230, `${rare} in a thousand`);
});

test('flight wander: a rare thing never crowds a world\'s own wonder', async () => {
    const course = courseFrom(await template);
    for (const [world, list] of Object.entries(RARE)) for (const rare of list) {
        const found = wondersFor(world, course, rare);
        assert(found.some(({ name }) => name === rare) && found.length === (WONDERS[world]?.length ?? 0) + 1, `${world} meets ${rare}`);
        found.forEach(({ name, beat }, i) => {
            assert(beat > 0 && beat < course.beats, `${world}: ${name} at ${beat}`);
            if (i) assert(beat - found[i - 1].beat >= 0.2 * course.beats - 1e-6, `${world}: ${name} waits its turn`);
        });
    }
});
