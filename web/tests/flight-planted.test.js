// What stands on the land stands on it as it's seen (js/flight-world/lay.js, `rises`). A gorge's walls aren't there from far off: they come up out of the haze
// as you come to them (land.js). A house built on them hung in the sky till then, over the hill it was to stand on (2026-12-24), and grass by their foot with it.
import * as THREE from 'three';
import { unitOf } from '/js/flight-frame.js';
import { ALOFT, building, Shapes } from '/js/flight-world/build.js';
import { unrisen } from '/js/flight-world/land.js';
import { BEFORE, layOfTheLand } from '/js/flight-world/lay.js';
import { landMap } from '/js/flight-world/life/landmap.js';
import { morningFor } from '/js/flight-world/mornings.js';
import { openingFor } from '/js/flight-world/opening.js';
import { LANDS, NATURE } from '/js/flight-world/places.js';
import { growth } from '/js/flight-world/trees.js';
import { fartherOf, wanderFor } from '/js/flight-world/wander.js';
import { stageFor } from '/js/flight-world/wonders/moments.js';
import { dice, journeyFor, pictureSeed, WORLDS } from '/js/flight-world/worlds.js';
import { FOUR_SONGS } from '/js/flight-songs.js';
import { courseFrom } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const BEAT = 3.5;
const [OVER, UNDER] = [1.2, 5]; // world units a thing's foot may be over its ground, or under it, as in the side of a hill or a castle's rock
const templates = Promise.all(FOUR_SONGS.map((id) => fetch(`/templates/${id}.json`).then((r) => r.json())));

/** A flight's land, as index.js lays it: `[lay, morning, today]`. */
function laid(world, course, seed) {
    const today = wanderFor(world, seed);
    const UNIT = unitOf(course);
    const morning = morningFor(world, seed, today.own);
    const opening = openingFor({ seed: pictureSeed(world, seed), course, aspect: 1.6, flip: morning.flip, sea: WORLDS[world].land === 'isle', BEAT });
    return [layOfTheLand({ course, journey: journeyFor(world, course, seed, today.own ? fartherOf(world, seed) : null), seed, nature: NATURE[world], morning, opening, today, avoid: stageFor(world, course, seed).avoid, BEAT, UNIT }), morning, today];
}
const walled = ([lay]) => lay.passes.some(({ kind }) => kind === 'gorge' || kind === 'canyon');

/** And with everything built and grown on it, with no picture: `{ lay, set, trees }`. */
function land(world, course, seed, sown) {
    const UNIT = unitOf(course);
    const [lay, morning, today] = laid(world, course, seed);
    const spots = [];
    const taken = (x, beat, r) => spots.push([x, beat * BEAT, r]);
    const clear = (x, beat, r) => spots.some(([a, z, s]) => Math.hypot(a - x, z - beat * BEAT) < s + r);
    const scene = new THREE.Scene();
    const keep = (thing) => thing;
    const pigments = { ...LANDS[WORLDS[world].land], ...NATURE[world].pigments };
    const bake = { sheet: (width, height) => new THREE.WebGLRenderTarget(width, height), wash() {}, draw() {}, read: ({ width, height }) => new Uint8Array(width * height * 4) };
    const grow = growth(scene, {}, { bake, lay, course, BEAT, UNIT, pigments, keep, clear, forest: NATURE[world].forest });
    const works = building(scene, {}, { wild: !!WORLDS[world].wild, castle: !!NATURE[world].castle, prosper: world !== 'prairie', aspect: 1.6, morning, today, lay, course, BEAT, UNIT, pigments, keep, taken, clear, grow });
    const set = [];
    const { at, dress } = Shapes.prototype;
    Shapes.prototype.at = function (x, y, z, turn) {
        set.push({ x, y, beat: -z / BEAT });
        return at.call(this, x, y, z, turn);
    };
    Shapes.prototype.dress = function (hex, kind, seed) {
        if (set.length) set.at(-1).kind ??= kind;
        return dress.call(this, hex, kind, seed);
    };
    let tracks = [];
    try {
        for (const leg of lay.all) {
            const [start, stop] = leg.phrase && leg.place !== 'dawn' ? leg.phrase : [leg.start, leg.stop];
            works.raise({ ...leg, start, stop }, dice(leg.seed), leg.build);
        }
        works.settle();
        ({ tracks } = works.finish({ pixels: { value: 1000 } }));
    } finally {
        Object.assign(Shapes.prototype, { at, dress });
    }
    if (sown) for (const leg of lay.all) grow.sow(leg, dice(leg.seed ^ 0x2f));
    const trees = sown ? grow.build().map(({ mesh }) => mesh.geometry.attributes) : [];
    // A balloon is aloft, a railway has a bank of its own, and what's put down all in one piece isn't anywhere yet.
    const onLand = set.filter(({ x, beat, kind }) => kind !== ALOFT && (x || beat) && !tracks.some(({ spots }) => spots.some(([a, z]) => Math.hypot(a - x, z + beat * BEAT) < 9)));
    return { lay, set: onLand, trees, scene };
}

test('flight planted: nothing built stands off its ground, near or far, in any world on any flight', async () => {
    let gorges = 0;
    let stand = 0;
    for (const [i, template] of (await templates).entries()) {
        const course = courseFrom(template);
        for (const [k, world] of Object.keys(WORLDS).entries()) for (const from of [1 + i, 1000 * (i + 1) + k]) {
            // A flight with a gorge in it, where there's one among the next few.
            const near = Array.from({ length: 12 }, (_, n) => from + n);
            const seed = near.find((one) => walled(laid(world, course, one))) ?? from;
            const { lay, set } = land(world, course, seed, false);
            gorges += walled([lay]) ? 1 : 0;
            for (const { x, y, beat } of set) {
                stand += 1;
                const over = y - lay.height(x, beat);
                const far = over + lay.walls(x, beat);
                assert(Math.max(over, far) <= OVER && over > -UNDER, `${FOUR_SONGS[i]}, ${world} ${seed}: what stands at ${x.toFixed(1)}, beat ${beat.toFixed(1)}, is ${over.toFixed(1)} over its ground, and ${far.toFixed(1)} from far off`);
            }
        }
    }
    assert(gorges > 20 && stand > 3000, `there were gorges to stand on, and things to stand: ${gorges}, ${stand}`);
});

test('flight planted: what grows on a gorge\'s walls comes up with them, and no grass stands half way up', async () => {
    let up = 0;
    for (const [i, template] of (await templates).entries()) {
        const course = courseFrom(template);
        for (const seed of [2, 38, 41]) {
            const { lay, trees, scene } = land('valley', course, seed, true);
            scene.traverse(({ material }) => {
                const says = material?.vertexShader ?? '';
                assert(!/\bunrisen\(aAt/.test(says) || /float unrisen\(/.test(says), 'a shader asks how much of the walls is there, and is told');
            });
            for (const { aAt, aSize, aWalls } of trees) for (let n = 0; n < aWalls.count; n++) {
                const [x, y, beat, walls] = [aAt.getX(n), aAt.getY(n), -aAt.getZ(n) / BEAT, aWalls.getX(n)];
                const over = y - lay.height(x, beat);
                const far = over + lay.walls(x, beat) - walls;
                up += walls > 1 ? 1 : 0;
                assert(far <= OVER && (over <= OVER || walls > 5 * over), `${FOUR_SONGS[i]} ${seed}: a tree ${aSize.getY(n).toFixed(1)} tall at ${x.toFixed(1)}, beat ${beat.toFixed(1)}, is ${over.toFixed(1)} over its ground, and ${far.toFixed(1)} from far off`); // far more than it stands over: on a canyon's ledge, that comes with its rock
            }
            const U = { uLand: {}, uLandAt: { value: new THREE.Vector4() }, uBrook: {}, uBrookAt: { value: new THREE.Vector4() } };
            landMap(U, { lay, course, BEAT, before: BEFORE, after: 10, phone: true, keep: (thing) => thing });
            const { data, width, height } = U.uLand.value.image;
            for (let row = 0; row < height; row++) for (let col = 0; col < width; col++) {
                const [x, beat] = [((col + 0.5) / width - 0.5) / U.uLandAt.value.x, (U.uLandAt.value.z + (row + 0.5) / height / U.uLandAt.value.y) / BEAT];
                const off = THREE.DataUtils.fromHalfFloat(data[(row * width + col) * 4]) - (lay.height(x, beat) - lay.walls(x, beat));
                assert(Math.abs(off) < 0.05, `${FOUR_SONGS[i]} ${seed}: the grass at ${x.toFixed(1)}, beat ${beat.toFixed(1)}, is ${off.toFixed(1)} over the ground that's always there`);
            }
        }
    }
    assert(up > 50, `trees grew there: ${up}`);
});

test('flight planted: a gorge\'s walls aren\'t there from far off, and stand by the time you come to them', () => {
    assert(unrisen(-200, -50) === 1 && unrisen(-90, -50) === 0, 'far and near');
    assert(unrisen(-50, 9) > 0.9 && unrisen(-89, -30) < 0.4, 'and never in the first picture');
});
