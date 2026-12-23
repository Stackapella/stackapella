// Where an animal stands (js/flight-world/life/footing.js): on ground it could stand on, in every world, on every flight; or it isn't there.
import { numbered } from '/js/flight-world/books.js';
import * as THREE from 'three';
import { unitOf } from '/js/flight-frame.js';
import { layOfTheLand } from '/js/flight-world/lay.js';
import { canStand, STANDS, steepAt } from '/js/flight-world/life/footing.js';
import { life } from '/js/flight-world/life/life.js';
import { listening } from '/js/flight-world/life/listen.js';
import { morningFor } from '/js/flight-world/mornings.js';
import { openingFor } from '/js/flight-world/opening.js';
import { NATURE } from '/js/flight-world/places.js';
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
