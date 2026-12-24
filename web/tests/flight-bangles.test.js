// The rings caught, worn on the plane's tail till they go up and are counted (js/flight-bangles.js).
import * as THREE from 'three';
import { flightBangles, placesOf } from '/js/flight-bangles.js';
import { assert, test } from './harness.js';

const never = () => false;
const always = () => true;

test('bangles: the newest is nearest the plane, a line that is over is one bangle, and there is air between two', () => {
    const lines = [0, 0, 0, 0, 1, 1, 1, 1, 2, 2];
    const { at } = placesOf(lines, (line) => line < 2, 9);
    assert(at.every((x, i) => !i || x < at[i - 1]), `older ones further down: ${at}`);
    const inside = at[0] - at[3];
    const between = at[3] - at[4];
    assert(inside <= 0.2 + 1e-9 && between > (inside / 3) * 1.5, `${inside} wide, ${between} apart`);
    assert(at[8] - at[9] > inside / 3, 'the line being sung hangs looser');
});

test('bangles: however many there are, they go in the room there is, all of them', () => {
    for (const many of [0, 1, 4, 24, 54, 190]) {
        const { at, long } = placesOf(Array.from({ length: many }, (_, i) => Math.floor(i / 6)), always, 1.4);
        assert(at.length === many && long <= 1.4 + 0.3 + 1e-9 && at.every(Number.isFinite), `${many}: ${long}`);
    }
});

test('bangles: where there is little room each line closes up into one hoop before the air between them goes', () => {
    const lines = Array.from({ length: 24 }, (_, i) => Math.floor(i / 4));
    const wide = placesOf(lines, always, 9);
    const less = placesOf(lines, always, 1.6);
    const least = placesOf(lines, always, 0.7);
    const [inside, air] = [({ at }) => at[0] - at[3], ({ at }) => at[3] - at[4]];
    assert(!wide.one && wide.tight === 1, JSON.stringify(wide));
    assert(less.one > 0.3 && less.tight === 1 && inside(less) < inside(wide) * 0.7 && Math.abs(air(less) - air(wide)) < 1e-9, `${inside(less)} ${air(less)}`);
    assert(least.one === 1 && least.tight < 0.7 && air(least) > inside(least) * 2, `${inside(least)} ${air(least)}`);
    assert(placesOf(lines, always, 9, 0.012).one === 1, 'too few pixels to tell them apart: one, whatever room there is');
});

test('bangles: one missed leaves no gap', () => {
    const all = placesOf([0, 0, 0], never, 9).at;
    const some = placesOf([0, 0], never, 9).at; // the middle one was never caught
    assert(Math.abs(some[0] - some[1] - (all[0] - all[1])) < 1e-9, `${all} ${some}`);
});

test('bangles: each goes on once and leaves from where it hung, and none are left', () => {
    for (const still of [false, true]) {
        const camera = new THREE.PerspectiveCamera(50, 0.5, 0.1, 100);
        camera.position.set(0, 0, 10);
        camera.updateMatrixWorld();
        const U = { uNoise: { value: null }, uNight: { value: 0 }, uTime: { value: 0 }, uStill: { value: 0 } };
        const bangles = flightBangles(U, { scene: new THREE.Scene(), keep: (x) => x, still, most: 5 });
        const along = (k, into) => into.set(0, -2.4 * k, 1.2 * k);
        const run = (seconds) => { for (let t = 0; t < seconds; t += 1 / 60) bangles.update({ along, reaches: 1, camera, dt: 1 / 60 }); };
        const keys = [{}, {}, {}, {}, {}];
        keys.forEach((key, i) => {
            bangles.wear(key, i < 3 ? 0 : 1, { at: new THREE.Vector3(0, 0, 0), radius: 1 });
            run(0.7);
        });
        bangles.shine(0);
        run(3);
        assert(bangles.count === 5 && keys.every((key) => bangles.has(key)) && bangles.long > 0.3 && bangles.long <= 1, `${still}: ${bangles.count}, ${bangles.long}`);
        const left = keys.map((key) => bangles.lift(key));
        assert(left.every(({ at, radius }) => at.y < 0 && at.y > -2.5 && radius > 0.1 && radius < 0.3), `${still}: ${JSON.stringify(left)}`);
        assert(left[0].at.y < left[4].at.y, 'the first caught hung furthest down');
        run(0.1);
        assert(!bangles.count && bangles.lift(keys[0]) === null, 'none are left');
    }
});
