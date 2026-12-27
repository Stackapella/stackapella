// Where an animal stands (js/flight-world/life/footing.js): on ground it could stand on, in every world, on every flight; or it isn't there.
import { numbered } from '/js/flight-world/books.js';
import * as THREE from 'three';
import { unitOf } from '/js/flight-frame.js';
import { alongside } from '/js/flight-world/close.js';
import { layOfTheLand } from '/js/flight-world/lay.js';
import { canStand, isDry, STANDS, steepAt } from '/js/flight-world/life/footing.js';
import { life } from '/js/flight-world/life/life.js';
import { listening } from '/js/flight-world/life/listen.js';
import { morningFor } from '/js/flight-world/mornings.js';
import { openingFor } from '/js/flight-world/opening.js';
import { NATURE } from '/js/flight-world/places.js';
import { dryLand, sweepOf } from '/js/flight-world/wonders/index.js';
import { stageFor } from '/js/flight-world/wonders/moments.js';
import { FARTHER, wanderFor } from '/js/flight-world/wander.js';
import { journeyFor, WORLDS } from '/js/flight-world/worlds.js';
import { courseFrom } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const BEAT = 3.5;

/** Everything that stands still somewhere along one flight. */
function standing(world, course, seed, still) {
    const today = wanderFor(world, seed);
    const journey = journeyFor(world, course, seed, today.own ? FARTHER[world] ?? FARTHER.valley : null);
    const morning = morningFor(world, seed, today.own);
    const opening = openingFor({ seed, course, aspect: 390 / 844, flip: morning.flip, sea: WORLDS[world].land === 'isle', BEAT });
    const UNIT = unitOf(course);
    const lay = layOfTheLand({ course, journey, seed, nature: NATURE[world], morning, opening, today, BEAT, UNIT });
    const made = [];
    const keep = (thing) => { made.push(thing); return thing; };
    const U = Object.fromEntries(['uTime', 'uDusk', 'uNight', 'uDawn'].map((name) => [name, { value: 0 }]));
    U.uPlane = { value: new THREE.Vector3() };
    const listen = listening(U, { course, BEAT, before: 14, after: 90, still, keep });
    const { stood } = life(new THREE.Scene(), U, { lay, journey, opening, course, world, phone: true, still, pixels: { value: 1000 }, seed, BEAT, UNIT, keep, taken() {}, clear: () => false, listen, snow: WORLDS[world].land === 'winter', cross: morning.cross, today });
    made.forEach((thing) => thing.dispose?.());
    return { lay, stood };
}

test('flight footing: level ground and a gentle rise will do, a steep bank and the edge of a drop won\'t', () => {
    const land = (height) => ({ height: (x) => height(x) });
    assert(canStand(land(() => 4), 0, 3, BEAT), 'level');
    assert(canStand(land((x) => x * 0.3), 0, 3, BEAT), 'a gentle rise');
    assert(!canStand(land((x) => x * 0.8), 0, 3, BEAT), 'a steep bank');
    assert(!canStand(land((x) => (x > 0.5 ? -6 : 0)), 0, 3, BEAT), 'a drop a step away');
    assert(STANDS < 0.5, 'and it stays under a slope of one in two');
});

test('flight footing: whatever grazes, looks up or drinks stands where it could, on every flight', async () => {
    const course = courseFrom(await fetch('/templates/amazing-grace.json').then((r) => r.json()));
    const kinds = new Set();
    for (const world of Object.keys(WORLDS)) for (const seed of [1, 2, 3, 26, ...[1, 2, 3, 4].map(numbered)]) for (const still of [false, true]) {
        const { lay, stood } = standing(world, course, seed, still);
        for (const { kind, x, beat } of stood) {
            kinds.add(kind);
            assert(canStand(lay, x, beat, BEAT), `${world} ${seed}${still ? ' still' : ''}: a ${kind} at ${beat.toFixed(1)} on a slope of ${steepAt(lay, x, beat, BEAT).toFixed(2)}`);
        }
    }
    for (const kind of ['horse', 'deer', 'sheep', 'watchers']) assert(kinds.has(kind), `some flight still has its ${kind}`);
});

/** The land of one flight. */
function landOf(world, course, seed) {
    const today = wanderFor(world, seed);
    const journey = journeyFor(world, course, seed, today.own ? FARTHER[world] ?? FARTHER.valley : null);
    return { lay: layOfTheLand({ course, journey, seed, nature: NATURE[world], morning: morningFor(world, seed, today.own), today, BEAT, UNIT: unitOf(course) }) };
}

test('flight footing: from the eighth book on whatever stands beside the river is on dry ground, and what waits at the landing is whole in a phone\'s last picture', async () => {
    const songs = await Promise.all(['amazing-grace', 'happy-birthday'].map((id) => fetch(`/templates/${id}.json`).then((r) => r.json())));
    let flights = 0;
    let within = 0;
    for (const song of songs) for (const world of ['valley', 'prairie', 'mountains']) for (let i = 0; i < 6; i++) {
        const course = courseFrom(song);
        const seed = numbered(i * 131 + 26);
        const { lay, stood } = standing(world, course, seed, false);
        const late = stood.filter(({ kind, beat }) => (kind === 'horse' || kind === 'deer') && beat > course.beats + 9);
        for (const { kind, x, beat } of [...late, ...stood.filter((one) => one.kind === 'sheep' || one.kind === 'watchers')]) assert(isDry(lay, x, beat, BEAT), `${song.id} ${world} ${seed}: a ${kind} at ${beat.toFixed(1)} is ${lay.shore(x, beat).toFixed(2)} up from the water`);
        assert(late.length, `${song.id} ${world} ${seed}: nothing waits at the landing`);
        const from = course.beats - 3.4;
        flights += 1;
        if (late.every(({ x, beat }) => Math.abs((x - lay.path(from)) / ((beat - from) * BEAT) - Math.tan(morningFor(world, seed, true).az * 0.47)) < 0.27)) within += 1;
    }
    assert(within >= flights * 0.9, `whole in ${within} of ${flights}`);
});

test('flight footing: from the eighth book on a herd that runs beside the river never has a foot in it, nor runs into the rock of what the way goes through', async () => {
    const course = courseFrom(await fetch('/tests/templates/home-on-the-range.json').then((r) => r.json()));
    let herds = 0;
    const bends = [];
    for (let i = 0; i < 16; i++) {
        const seed = numbered(i * 97 + 26);
        const { wonders, avoid, herds: kept } = stageFor('prairie', course, seed);
        const its = wonders.find(({ name }) => name === 'bison');
        if (!its) continue;
        herds += 1;
        const lay = layOfTheLand({ course, journey: journeyFor('prairie', course, seed, FARTHER.prairie), seed, nature: NATURE.prairie, morning: morningFor('prairie', seed, true), today: wanderFor('prairie', seed), avoid, herds: kept, BEAT, UNIT: unitOf(course) });
        const ground = dryLand(lay, 1, its.beat - 8, its.beat + 90);
        const sweeps = sweepOf(lay, 1, ground, its.beat);
        bends.push(sweeps(its.beat + 9.5));
        for (let b = its.beat; b < Math.min(course.beats, its.beat + 40); b += 0.7) for (const across of [0.5, 4, 8, 12]) {
            const x = lay.path(b) + ground(b) + sweeps(b) + across;
            assert(lay.shore(x, b) > 0 && !lay.stone(x, b, 0.5), `${seed} at ${b.toFixed(1)}, ${across} out: ${lay.shore(x, b).toFixed(2)}`);
        }
    }
    assert(herds > 5, `${herds} herds`);
    assert(bends.filter((wide) => wide > 5).length > herds / 2, `most run in wide bends: ${bends.join(', ')}`);
});

test('flight footing: from the eighth book on a fence is all there or not at all, and begins and ends well out from the way', async () => {
    const course = courseFrom(await fetch('/templates/amazing-grace.json').then((r) => r.json()));
    let fences = 0;
    for (const world of ['valley', 'prairie', 'river']) for (let i = 1; i < 9; i++) {
        const { lay } = landOf(world, course, numbered(i));
        for (const leg of lay.legs) {
            if (!leg.phrase) continue;
            const posts = [];
            const shapes = new Proxy({ box(w, h, d, { x, z }) { if (h === 1.55) posts.push({ x, b: -z / BEAT }); return this; } }, { get: (own, name) => own[name] ?? (() => shapes) });
            alongside({ leg, lay, course, clear: () => false, grow: { add() {} }, shapes, BEAT, UNIT: unitOf(course) }, { whole: true, pigments: { snow: 0, rock: 0, flower: [0, 0, 0] } });
            const runs = [];
            for (const post of posts) { const last = runs.at(-1)?.at(-1); if (last && Math.abs(post.b - last.b - 2.4 / BEAT) < 0.01) runs.at(-1).push(post); else runs.push([post]); }
            fences += runs.length;
            for (const run of runs) assert(run.length >= 8 && [run[0], run.at(-1)].every(({ x, b }) => Math.abs(x - lay.path(b)) > 6), `${world} ${i}: ${run.length} posts from ${run[0].b.toFixed(1)}, ${[run[0], run.at(-1)].map(({ x, b }) => (x - lay.path(b)).toFixed(1))} out`);
        }
    }
    assert(fences > 4, `and there are still fences: ${fences}`);
});

test('flight footing: from the eighth book on the birds of the sunrise cross the sky ahead, far off and side on', async () => {
    const course = courseFrom(await fetch('/templates/amazing-grace.json').then((r) => r.json()));
    const { lay } = landOf('valley', course, numbered(5));
    const U = Object.fromEntries(['uTime', 'uDusk', 'uNight', 'uDawn', 'uHeld', 'uWind'].map((name) => [name, { value: 0 }]));
    for (const one of ['uPlane', 'uMoon']) U[one] = { value: new THREE.Vector3() };
    const keep = (thing) => thing;
    const scene = new THREE.Scene();
    const listen = listening(U, { course, BEAT, before: 14, after: 90, still: false, keep });
    const alive = life(scene, U, { lay, journey: journeyFor('valley', course, numbered(5)), course, world: 'valley', phone: true, still: false, pixels: { value: 1000 }, seed: numbered(5), BEAT, UNIT: unitOf(course), keep, taken() {}, clear: () => false, listen, snow: false, cross: 'geese' });
    const camera = new THREE.PerspectiveCamera(58, 0.46, 0.1, 900);
    camera.position.set(2, 9, -(course.beats + 6) * BEAT);
    const flock = scene.children.find((mesh) => mesh.renderOrder === 6);
    let seen = 0;
    for (let t = 0; t < 20; t += 0.1) {
        alive.update({ beat: course.beats + 6, dt: 0.1, camera, plane: { x: 0, y: 6, z: camera.position.z - 20 }, grown: 1.2, lands: t > 12, full: true });
        const { aSpot } = flock.geometry.attributes;
        for (let i = 0; i < flock.geometry.instanceCount; i++) {
            const far = camera.position.z - aSpot.getZ(i);
            const [across, up] = [(aSpot.getX(i) - camera.position.x) / far, (aSpot.getY(i) - camera.position.y) / far];
            assert(far > 55 && up > 0.05 && up < 0.3, `${far.toFixed(0)} off, ${up.toFixed(2)} up`);
            assert(Math.abs(Math.sin(aSpot.getW(i))) > 0.99, 'side on');
            if (Math.abs(across) < 0.25) seen += 1;
        }
    }
    assert(seen > 300, `and they are in the picture: ${seen}`);
});
