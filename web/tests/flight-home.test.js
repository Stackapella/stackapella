// The little house by the water (js/flight-world/home.js): one in a flight, where the plane comes home to, on dry ground by the water, on
// the right, and never passed on the way.
import { unitOf } from '/js/flight-frame.js';
import { Shapes, washOf } from '/js/flight-world/build.js';
import { cottage, homeOf } from '/js/flight-world/home.js';
import { layOfTheLand } from '/js/flight-world/lay.js';
import { morningFor } from '/js/flight-world/mornings.js';
import { NATURE } from '/js/flight-world/places.js';
import { journeyFor, seedOf } from '/js/flight-world/worlds.js';
import { courseFrom } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const BEAT = 3.5;
const LANDS = ['valley', 'harvest', 'winter', 'evening', 'highlands', 'mountains', 'spring', 'blossom', 'fair', 'town'];

/** `homeOf` with nothing built: what it put where. */
function settle(world, course, id, aspect = 0.56) {
    const seed = seedOf(id);
    const morning = morningFor(world, seed);
    const lay = layOfTheLand({ course, journey: journeyFor(world, course, seed), seed, nature: NATURE[world], morning, BEAT, UNIT: unitOf(course) });
    const shapes = new Shapes();
    const stood = [];
    const nothing = () => {};
    const place = homeOf({ aspect, lay, course, BEAT, morning, winter: false, shapes, roll: () => 0.5, clear: () => false, grow: { add: nothing }, lamp: nothing, spill: nothing, boat: nothing, taken: nothing, lotFor: nothing, chimney: ([x, y, z, beat]) => stood.push({ x, y, z, beat }) });
    return { lay, place, stood, morning, shapes };
}

test('flight home: its walls and roof are whole, and it is crooked but standing', () => {
    const s = new Shapes().at(0, 0, 0);
    const { lights, smoke } = cottage(s);
    assert(s.position.length > 3000 && s.position.every(Number.isFinite) && s.normal.every(Number.isFinite), `${s.position.length}`);
    assert(lights.length === 4 && smoke[1] > 6, `${lights.length} lights, smoke at ${smoke[1]}`);
});

test('flight home: one in a flight, always ahead, by the water on the right and on dry ground', async () => {
    const course = courseFrom(await fetch('/templates/amazing-grace.json').then((r) => r.json()));
    let found = 0;
    for (const world of LANDS) for (const [id, aspect, aside] of [['a', 0.56, 0.15], ['b', 0.46, 0.15], ['c', 1.78, 0.38], ['d', 1.6, 0.38]]) {
        const { lay, place, stood, morning, shapes } = settle(world, course, `${world}-${id}`, aspect);
        assert(shapes.position.every(Number.isFinite), `${world} ${id}: whole`);
        assert(stood.length === (place ? 1 : 0), `${world} ${id}: ${stood.length} houses`);
        for (const { x, beat } of stood) {
            assert(beat > course.beats + 8, `${world} ${id}: never flown past, at ${beat}`);
            assert(lay.shore(x, beat) > 1 && lay.height(x, beat) > lay.water(beat) + 0.3, `${world} ${id}: dry at ${beat}`);
        }
        if (!place) continue;
        found += 1;
        assert(lay.height(place.x, -place.z / BEAT) > lay.water(-place.z / BEAT) + 0.05, `${world} ${id}: the plane comes down on dry ground`);
        const across = Math.atan2(place.x - lay.path(course.beats + 1), -place.z - (course.beats + 1) * BEAT + 14) - morning.az * 0.47;
        assert(across > 0 && across < (aspect > 1.2 ? 0.52 : 0.42 * aspect), `${world} ${id}: in the picture, ${across.toFixed(2)}`);
    }
    assert(found >= LANDS.length * 4 * 0.6, `${found} of ${LANDS.length * 4} flights have a house to come home to`);
});

test('flight home: no two houses side by side in a village have the same roof or the same walls', () => {
    const stood = [];
    for (let i = 0; i < 60; i++) {
        const [x, z] = [(i * 37) % 60, -((i * 53) % 110)];
        const before = [...stood].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).filter((one) => Math.hypot(one.x - x, one.z - z) < 30);
        const { wall, tile } = washOf(x, z, stood, () => 0.3); // dice that always fall the same way
        assert(wall !== undefined && tile !== undefined, `house ${i} has its colors`);
        assert(wall !== before[0]?.wall && !before.slice(0, 2).some((one) => one.tile === tile), `house ${i} is unlike its neighbors`);
        stood.push({ x, z, wall, tile });
    }
});
