// The first picture (js/flight-world/opening.js; docs/fly-worlds-plan.md, "The opening"): chosen by the seed, the same each time for one seed,
// the plane large and on dry ground of its own, the animals dry, apart and inside the picture, and no ground in the way of the first rings.
import { unitOf } from '/js/flight-frame.js';
import { layOfTheLand } from '/js/flight-world/lay.js';
import { morningFor } from '/js/flight-world/mornings.js';
import { frameOf, OPENINGS, openingFor, rayAt } from '/js/flight-world/opening.js';
import { NATURE } from '/js/flight-world/places.js';
import { journeyFor, seedOf, WORLDS } from '/js/flight-world/worlds.js';
import { courseFrom, pathX, ringBeat } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const BEAT = 3.5;
const SHEETS = [390 / 844, 16 / 9];
const grace = () => fetch('/templates/amazing-grace.json').then((r) => r.json());
const setFor = (world, course, seed, aspect, name = null) => {
    const morning = morningFor(world, seed);
    const sea = WORLDS[world].land === 'isle';
    const opening = openingFor({ seed, course, aspect, flip: morning.flip, name, sea, BEAT });
    return { opening, sea, lay: layOfTheLand({ course, journey: journeyFor(world, course, seed), seed, nature: NATURE[world], morning, opening, BEAT, UNIT: unitOf(course) }) };
};
/** Where a place in the land is seen on the picture: x from -1 to 1, y from 0 to 1. */
const seen = ({ eye, frame }, x, beat) => {
    const [dx, dz] = [x - eye.x, -beat * BEAT - eye.z];
    const [c, s] = [Math.cos(eye.yaw), Math.sin(eye.yaw)];
    const ahead = dx * s - dz * c;
    const n = Math.hypot(1, eye.drop);
    const depth = (ahead + eye.up * eye.drop) / n;
    return [(dx * c + dz * s) / depth / frame.wide, 0.5 - (ahead * eye.drop - eye.up) / n / depth / frame.half / 2];
};

test('flight opening: one seed always opens on the same picture, and the seeds between them on every one', async () => {
    const course = courseFrom(await grace());
    const names = new Set();
    for (let seed = 1; seed <= 60; seed++) {
        const one = openingFor({ seed, course, BEAT });
        assert(JSON.stringify(one) === JSON.stringify(openingFor({ seed, course, BEAT })), `seed ${seed} twice`);
        names.add(one.name);
    }
    assert(names.size === OPENINGS.length, `all of them: ${[...names]}`);
});

test('flight opening: a place on the picture lies where it was composed', () => {
    for (const aspect of SHEETS) {
        const frame = frameOf(aspect);
        const eye = { x: 3, z: 20, up: 3, yaw: 0.4, drop: frame.half * (1 - 2 * frame.horizon) };
        const [a, b, c] = rayAt(eye, frame, 0.3, 0.7);
        const t = -eye.up / b;
        const [x, y] = seen({ eye, frame }, eye.x + a * t, -(eye.z + c * t) / BEAT);
        assert(Math.abs(x - 0.3) < 1e-6 && Math.abs(y - 0.7) < 1e-6, `${x}, ${y}`);
    }
});

test('flight opening: in every world the plane waits on dry ground, on the song\'s own way, and the animals stand dry and apart in the picture', async () => {
    const course = courseFrom(await grace());
    for (const world of Object.keys(WORLDS)) for (const aspect of SHEETS) for (const name of OPENINGS) for (const id of ['a', 'b', 'c']) {
        const { opening, lay, sea } = setFor(world, course, seedOf(`${world}-${id}`), aspect, name);
        const where = `${world} ${name} ${id} ${aspect.toFixed(2)}`;
        const { rest, herd } = opening;
        assert(rest.x === pathX(rest.beat), `${where}: on the way`);
        assert(lay.shore(rest.x, rest.beat) > 0.4, `${where}: the plane is dry: ${lay.shore(rest.x, rest.beat).toFixed(2)}`);
        const [px, py] = seen(opening, rest.x, rest.beat);
        assert(Math.abs(px) < 0.6 && py > 0.68 && py < 0.86, `${where}: the plane at ${px.toFixed(2)}, ${py.toFixed(2)}`);
        if (sea) continue;
        herd.forEach((one, i) => {
            const [x, y] = seen(opening, one.x, one.beat);
            assert(Math.abs(x) < 1 && y > 0.4 && y < 0.62, `${where}: animal ${i} at ${x.toFixed(2)}, ${y.toFixed(2)}`);
            assert(lay.shore(one.x, one.beat) > 0, `${where}: animal ${i} is dry: ${lay.shore(one.x, one.beat).toFixed(2)}`);
            for (const other of herd.slice(0, i)) assert(Math.hypot(one.x - other.x, (one.beat - other.beat) * BEAT) > 1.4, `${where}: animal ${i} stands apart`);
        });
    }
});

test('flight opening: its own ground never comes near a ring', async () => {
    const course = courseFrom(await grace());
    for (const world of Object.keys(WORLDS)) for (const aspect of SHEETS) for (const id of ['a', 'b', 'c']) {
        const { lay } = setFor(world, course, seedOf(`${world}-${id}`), aspect);
        for (const note of course.notes) {
            const beat = ringBeat(note);
            for (const dx of [-1.5, 0, 1.5]) {
                const under = (note.midi - course.low - course.tolerance) * unitOf(course) - 0.62 - lay.height(pathX(beat) + dx, beat);
                assert(under > 0.5, `${world} ${id}: ground ${under.toFixed(1)} under the rim at ${beat}`);
            }
        }
    }
});
