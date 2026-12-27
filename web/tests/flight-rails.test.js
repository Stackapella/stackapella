// The railway beside the way (js/flight-world/rails.js; Hillel, 2026-12-22: "can we have the train track bend around ... so it makes sense
// physically"): over many flights and songs it comes out of a hill and bends away into another, smoothly, clear of everything that goes by.
import { numbered } from '/js/flight-world/books.js';
import { unitOf } from '/js/flight-frame.js';
import { layOfTheLand } from '/js/flight-world/lay.js';
import { train } from '/js/flight-world/life/train.js';
import { morningFor } from '/js/flight-world/mornings.js';
import { NATURE } from '/js/flight-world/places.js';
import { HALF, OVER, railway } from '/js/flight-world/rails.js';
import { FARTHER, wanderFor } from '/js/flight-world/wander.js';
import { wondersFor } from '/js/flight-world/wonders/when.js';
import { journeyFor, WORLDS } from '/js/flight-world/worlds.js';
import { courseFrom, pathX, ringBeat } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const BEAT = 3.5;
const IDS = ['amazing-grace', 'michael-row', 'are-you-sleeping'];
const songs = Promise.all(IDS.map((id) => fetch(`/templates/${id}.json`).then((r) => r.json()))).then((list) => list.map((t) => courseFrom(t)));
/** How much open water there is across the valley, at each beat the line and its hills go by. */
const wetness = (lay, line) => Array.from({ length: Math.ceil((line.to - line.from + 24) / 2) }, (_, i) => {
    const beat = line.from - 12 + 2 * i;
    let wide = 0;
    for (let dx = -48; dx <= 48; dx += 1) if (lay.shore(lay.path(beat) + dx, beat) < 0) wide += 1;
    return wide;
});
/** And lands looked at by number, whatever the newest book is: here a mound stands in the river's bed, and a hill lay over the sliver of water beside it (2026-12-27). */
const NAMED = [['spring', 'are-you-sleeping', 33628347432]];
/** Lands with a railway laid in them, its hills raised and its cuttings made; `none`, how many had no room for one. */
const laid = songs.then((courses) => {
    const [all, count] = [[], { none: 0 }];
    for (const [k, course] of courses.entries()) for (const world of Object.keys(WORLDS).filter((name) => !WORLDS[name].wild && name !== 'sea')) for (const seed of [...Array.from({ length: 6 }, (_, i) => (i % 2 ? numbered : (chance) => chance)(Math.imul(i * 131 + k * 17 + 3, 2654435761) >>> 0)), ...NAMED.filter(([land, id]) => land === world && id === IDS[k]).map(([, , number]) => number)]) {
        const today = wanderFor(world, seed);
        const avoid = wondersFor(world, course, today.rare).map(({ beat }) => beat);
        const lay = layOfTheLand({ course, journey: journeyFor(world, course, seed, FARTHER[world]), seed, nature: NATURE[world], morning: morningFor(world, seed, true), today, avoid, BEAT, UNIT: unitOf(course) });
        const line = railway({ lay, course, BEAT, wanted: course.beats * 0.8 });
        if (!line) { count.none += 1; continue; }
        const wet = wetness(lay, line);
        for (const hill of line.hills) lay.knoll(hill);
        lay.cut(line.cap);
        all.push({ name: `${world} ${seed}, ${course.beats} beats`, course, lay, line, wet });
    }
    return { all, ...count };
});

test('flight rails: it bends once out of one hill and once into another, wide and with no kink, away from the way', async () => {
    const { all } = await laid;
    assert(all.length > 20, `${all.length} railways to look at`);
    for (const { name, line } of all) {
        const aside = ([x, z], [a, c], [dx, dz]) => line.side * ((x - a) * -dz + (z - c) * dx);
        const [middle, start, end] = [line.at((line.near + line.bend) / 2), line.at(0), line.at(line.long)];
        const run = [middle[2], middle[3]];
        assert(aside(end, middle, run) > 10 && aside(start, middle, run) > 6, `${name}: its ends are ${aside(start, middle, run).toFixed(1)} and ${aside(end, middle, run).toFixed(1)} aside`);
        const heads = Array.from({ length: Math.floor(line.long) }, (_, u) => { const [, , dx, dz] = line.at(u); return Math.atan2(line.side * (dx * -run[1] + dz * run[0]), dx * run[0] + dz * run[1]); });
        assert(heads.at(-1) > 0.9, `${name}: it turns ${heads.at(-1).toFixed(2)} at the last`);
        for (let u = 1; u < heads.length; u++) assert(heads[u] > heads[u - 1] - 1e-6 && heads[u] - heads[u - 1] < 1 / 14, `${name}: ${(heads[u] - heads[u - 1]).toFixed(3)} in a unit at ${u}`);
    }
});

test('flight rails: clear of the plane, its rings and every look at them, on ground of its own, with a real hill over its tunnel', async () => {
    const { all } = await laid;
    for (const { name, course, lay, line, wet } of all) {
        const beatOf = (z) => -z / BEAT;
        for (let u = 0; u <= line.long; u += 1) for (const v of [-HALF, 0, HALF]) {
            const [x, z] = line.at(u, v);
            const beat = beatOf(z);
            const { left, right } = lay.needed.sides(beat);
            assert(line.side > 0 ? x > right + 0.6 : x < left - 0.6, `${name}: in the way at ${beat.toFixed(1)}`);
            for (const note of course.notes) assert(Math.hypot(x - pathX(ringBeat(note)), z + ringBeat(note) * BEAT) > course.tolerance * unitOf(course) + 1.5, `${name}: by the ring at ${ringBeat(note)}`);
            assert(lay.height(x, beat) < line.deck - 0.2, `${name}: the ground is over its bed at ${u}`);
            if (u > 2) assert(!lay.stone(x, beat, 0), `${name}: in what you fly through at ${u}`); // before that it is under its hill
        }
        for (const [on, over] of [[6, OVER], [11, OVER + 3]]) {
            const [x, z] = line.at(line.long + on);
            assert(lay.height(x, beatOf(z)) > line.deck + over, `${name}: ${(lay.height(x, beatOf(z)) - line.deck).toFixed(1)} of hill, ${on} into its tunnel`);
        }
        for (const [back, over] of [[5, 1.2], [10, 5]]) {
            const [x, z] = line.at(-back);
            assert(lay.height(x, beatOf(z)) > line.deck + over, `${name}: it comes from nowhere: ${(lay.height(x, beatOf(z)) - line.deck).toFixed(1)} of hill, ${back} back`);
        }
        assert(line.to < course.beats - 3, `${name}: still there at the sunrise`);
        // And the river still runs, wherever it did.
        wetness(lay, line).forEach((wide, i) => assert(wide > 0 || wet[i] <= 1, `${name}: the river stops at ${(line.from - 12 + 2 * i).toFixed(1)}`));
    }
});

test('flight rails: every car stands on the rails by its own wheels, all the way round', async () => {
    const { all } = await laid;
    const { line } = all[0];
    const U = new Proxy({}, { get: (own, name) => (own[name] ??= { value: 0 }) });
    let whole = null;
    const act = train({ add: (group) => { whole = group; } }, U, { line, side: line.side, lay: null, air: { throw() {} }, roll: () => 0.5, seconds: 1, still: false, snow: false, BEAT, keep: (thing) => thing });
    let turned = 0;
    let last = null;
    for (let beat = act.from; beat < line.to; beat += 0.25) {
        act.update(beat);
        if (!whole.visible) break;
        const cars = whole.children.filter((mesh) => !mesh.isInstancedMesh);
        for (const [i, half] of [1.45, 0.65, 1.85, 1.85].entries()) for (const end of [-half, half]) {
            const { position, rotation } = cars[i];
            const [x, z] = [position.x + Math.cos(rotation.y) * end, position.z - Math.sin(rotation.y) * end];
            const off = Math.min(...Array.from({ length: 700 }, (_, k) => { const [a, c] = line.at(k * 0.15 - 10); return Math.hypot(a - x, c - z); }));
            assert(off < 0.12, `car ${i} is ${off.toFixed(2)} off the rails at ${beat}`);
        }
        turned = Math.max(turned, Math.abs(cars[0].rotation.y - cars[3].rotation.y));
        if (last !== null) assert(Math.hypot(cars[0].position.x - last[0], cars[0].position.z - last[1]) < BEAT * 0.3, 'it never jumps');
        last = [cars[0].position.x, cars[0].position.z];
    }
    assert(turned > 0.4, `its cars turn one after another: ${turned.toFixed(2)}`);
});

test('flight rails: a building in the way of the line or its hills, and there is none there', async () => {
    const { all } = await laid;
    for (const { name, course, lay, line } of all.slice(0, 6)) {
        const [x, z] = line.at(line.bend);
        const again = railway({ lay, course, BEAT, wanted: course.beats * 0.8, clear: (a, beat, r) => Math.hypot(a - x, beat * BEAT + z) < r + 3 });
        if (again) for (let u = 0; u < again.long; u += 1) { const [a, c] = again.at(u); assert(Math.hypot(a - x, c - z) > 3, `${name}: through a house`); }
        assert(railway({ lay, course, BEAT, wanted: course.beats * 0.8, housed: () => true }) === null, `${name}: a hill over a house`);
    }
});
