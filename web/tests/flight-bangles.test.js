// The rings caught, worn on the plane's tail till they go up and are counted (js/flight-bangles.js).
import * as THREE from 'three';
import { flightBangles, looseIn, placesOf } from '/js/flight-bangles.js';
import { washOf } from '/js/kite-watercolor.js';
import { assert, test } from './harness.js';

const never = () => false;
const always = () => true;

test('bangles: the newest is nearest the plane, a line that is over is one hoop, and there is air between two', () => {
    const lines = [0, 0, 0, 0, 1, 1, 1, 1, 2, 2];
    const { at } = placesOf(lines, (line) => line < 2, 9);
    assert(at.every((x, i) => !i || x <= at[i - 1]), `older ones further down: ${at}`);
    assert(at[0] === at[3] && at[4] === at[7] && at[3] - at[4] > 0.2, `one in each place: ${at}`);
    assert(at[8] - at[9] > 0.1, 'the line being sung hangs loose');
});

test('bangles: however many there are, they go in the room there is, all of them', () => {
    for (const many of [0, 1, 4, 24, 54, 190]) {
        const { at, long } = placesOf(Array.from({ length: many }, (_, i) => Math.floor(i / 6)), always, 1.4);
        assert(at.length === many && long <= 1.4 + 0.3 + 1e-9 && at.every(Number.isFinite), `${many}: ${long}`);
    }
});

test('bangles: with less room there is less air between them, the same between any two', () => {
    const lines = Array.from({ length: 24 }, (_, i) => Math.floor(i / 4));
    const [wide, less] = [placesOf(lines, always, 9), placesOf(lines, always, 0.7)];
    const air = ({ at }) => [4, 8, 12, 16, 20].map((i) => at[i - 1] - at[i]);
    assert(wide.tight === 1 && less.tight < 0.7 && less.long <= 1 + 1e-9, `${wide.tight} ${less.tight}`);
    for (const one of [wide, less]) assert(Math.max(...air(one)) - Math.min(...air(one)) < 1e-9 && air(one)[0] > 0.1, air(one).join());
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

test('bangles: drawn larger they are as much larger and further apart, and where the tail is folded over itself none lie in a knot', () => {
    const hung = (size, along) => {
        const camera = new THREE.PerspectiveCamera(48, 1.6, 0.1, 100);
        camera.position.set(0, 0, 14);
        camera.updateMatrixWorld();
        const U = { uNoise: { value: null }, uNight: { value: 0 }, uTime: { value: 0 }, uStill: { value: 0 } };
        const bangles = flightBangles(U, { scene: new THREE.Scene(), keep: (x) => x, still: true, most: 6 });
        bangles.size = size;
        const keys = [0, 1, 2, 3, 4, 5].map((line) => ({ line }));
        keys.forEach((key) => bangles.wear(key, key.line));
        for (let n = 0; n < 60; n += 1) bangles.update({ along: (k, into) => along(k, into).multiplyScalar(size), camera, dt: 1 / 60 });
        return keys.map((key) => bangles.lift(key));
    };
    const straight = (k, into) => into.set(0, -3.1 * k, 0);
    const [one, larger] = [1, 1.25].map((size) => hung(size, straight));
    one.forEach(({ at, radius }, i) => assert(Math.abs(larger[i].at.y / at.y - 1.25) < 0.02 && Math.abs(larger[i].radius / radius - 1.25) < 1e-6, `${i}: ${at.y} and ${larger[i].at.y}`));
    // Down, and back up right beside itself.
    const folded = (k, into) => into.set(k < 0.4 ? 0 : 0.1, k < 0.4 ? -3.1 * k : -3.1 * (0.8 - k), 0);
    const least = (all) => Math.min(...all.flatMap(({ at }, i) => all.slice(i + 1).map((other) => at.distanceTo(other.at))));
    const at = hung(1.25, folded);
    assert(least(at) > 0.2, `the nearest two are ${least(at)} apart`);
});

test('bangles: as the tail folds or swings at the eye they share what is left of it, never in a heap at its end, and nothing jumps', () => {
    const camera = new THREE.PerspectiveCamera(48, 1.6, 0.1, 100);
    camera.position.set(0, 0, 14);
    camera.updateMatrixWorld();
    const U = { uNoise: { value: null }, uNight: { value: 0 }, uTime: { value: 0 }, uStill: { value: 0 } };
    const scene = new THREE.Scene();
    const bangles = flightBangles(U, { scene, keep: (x) => x, most: 5 });
    const keys = [0, 1, 2, 3, 4].map((line) => ({ line }));
    keys.forEach((key) => bangles.wear(key, key.line));
    const spots = scene.children[0].geometry.attributes.position;
    const heights = () => keys.map((_, i) => [0, 1, 2, 3].reduce((sum, j) => sum + spots.getY(i * 4 + j) / 4, 0));
    let long = 3.1;
    const frame = () => bangles.update({ along: (k, into) => into.set(0, -long * k, 0), camera, dt: 1 / 60 });
    for (let n = 0; n < 180; n += 1) frame();
    let was = heights();
    for (let n = 0; n < 60; n += 1) {
        long = Math.max(0.9, long - 0.15); // seen this much shorter in a quarter of a second
        frame();
        const at = heights();
        at.forEach((y, i) => assert(!i || y - at[i - 1] > 0.08, `frame ${n}: ${i - 1} and ${i} are ${(y - at[i - 1]).toFixed(3)} apart`));
        assert(at.every((y, i) => Math.abs(y - was[i]) < 0.2), `frame ${n}: one jumped`);
        was = at;
    }
});

test('bangles: one on its way goes behind the plane, in a quick run small from where the tail is tied, and worn it is over the tail', () => {
    const camera = new THREE.PerspectiveCamera(48, 0.5, 0.1, 100);
    camera.position.set(0, 0, 14);
    camera.updateMatrixWorld();
    const U = { uNoise: { value: null }, uNight: { value: 0 }, uTime: { value: 0 }, uStill: { value: 0 } };
    const scene = new THREE.Scene();
    const bangles = flightBangles(U, { scene, keep: (x) => x, most: 2 });
    const { aBack, aSpot, position } = scene.children[0].geometry.attributes;
    let foot = 0;
    const frame = () => bangles.update({ along: (k, into) => into.set(0, foot - 3 * k, 0), camera, dt: 1 / 60 });
    bangles.wear({}, 0, { at: new THREE.Vector3(0, 0.6, 0), radius: 1 });
    bangles.wear({}, 0, { at: new THREE.Vector3(0, 0.6, 0), radius: 1, quick: true });
    frame();
    assert(aBack.getX(0) === 1 && aBack.getX(4) === 1, 'both behind the plane');
    assert(aSpot.getZ(0) > 0.9 && aSpot.getZ(4) < 0.4, `${aSpot.getZ(0)} and ${aSpot.getZ(4)}`);
    foot = 2; // the plane has gone on up, and the quick one with it
    frame();
    const middle = [4, 5, 6, 7].reduce((sum, i) => sum + position.getY(i) / 4, 0);
    assert(Math.abs(middle - foot) < 0.2, `${middle}`);
    for (let n = 0; n < 60; n += 1) frame();
    assert(aBack.getX(0) === 0 && aBack.getX(4) === 0, 'worn');
});

test('rings: in a quick run a caught one\'s paint is gone before the next is there', () => {
    assert(washOf(0.4, 0.28, false) <= 0.12 && washOf(0.28, 0.28, true) <= 0.12);
    assert(washOf(1, 1, false) === 0.45 && washOf(1, 1, true) === 0.24 && washOf(0.4, 0.4, false) > 0.3);
});

test('bangles: of many lines the oldest join in one cuff, which goes on growing', () => {
    const lines = Array.from({ length: 48 }, (_, i) => Math.floor(i / 4));
    const { at, joined } = placesOf(lines, (line) => line < 11, 9, 7);
    assert(at[0] === at[3] && at[40] === at[43], 'a line that is over is in one place');
    assert(at[44] - at[47] > 0.3, 'the one being sung still hangs loose');
    assert([...joined].join() === '0,1,2,3', [...joined].join());
    assert(at[0] === at[15] && at[12] - at[16] > 0.2, `one place, then ${at[12] - at[16]}`);
    const least = placesOf(lines, () => true, 0.7, 7);
    assert(least.long <= 1 + 1e-9 && least.at.every(Number.isFinite), `${least.long}`);
    const grown = [8, 9, 12, 16, 24, 40].map((many) => placesOf(Array.from({ length: many }, (_, i) => i), always, 9, 7).cuff);
    assert(grown.every((x, i) => !i || x > grown[i - 1] + 0.0002) && grown[0] === 0 && grown.at(-1) <= 0.05, `wider with every line, and never a sleeve: ${grown}`);
});

test('bangles: a line that is over is one hoop by day and by night, and the rest of it goes in no one frame', () => {
    const camera = new THREE.PerspectiveCamera(48, 0.5, 0.1, 100);
    camera.position.set(0, 0, 9);
    camera.updateMatrixWorld();
    const U = { uNoise: { value: null }, uNight: { value: 0 }, uTime: { value: 0 }, uStill: { value: 0 } };
    const scene = new THREE.Scene();
    const bangles = flightBangles(U, { scene, keep: (x) => x, most: 4 });
    const { aBack } = scene.children[0].geometry.attributes;
    const seen = () => [0, 1, 2, 3].map((i) => aBack.getY(i * 4));
    let was = null;
    const run = (seconds, each = () => {}) => {
        for (let t = 0; t < seconds; t += 1 / 60) {
            each(t / seconds);
            bangles.update({ along: (k, into) => into.set(0, -3 * k, 0), camera, dt: 1 / 60 });
            const now = seen();
            if (was) now.forEach((x, i) => assert(Math.abs(x - was[i]) < 0.45, `one went from ${was[i]} to ${x}`));
            was = now;
        }
    };
    [0, 1, 2, 3].forEach((key) => bangles.wear({ key }, 0));
    run(0.5);
    assert(seen().every((x) => x === 1), `loose, all are: ${seen()}`);
    bangles.shine(0);
    run(3);
    assert(seen().slice(0, 3).every((x) => x < 0.05) && seen()[3] === 1, `one is: ${seen()}`);
    run(2, (k) => (U.uNight.value = Math.min(1, k * 1.1)));
    assert(seen().slice(0, 3).every((x) => x < 0.05) && seen()[3] === 1, `and by night: ${seen()}`);
});

test('bangles: in a long run the oldest of its rings join its hoop while it is still sung, so there is air between those that hang loose, and nothing jumps', () => {
    assert(looseIn(9, 0) === 8 && looseIn(1.4, 7) === 3 && looseIn(2.3, 6) > 3, 'by the room there is');
    const camera = new THREE.PerspectiveCamera(48, 0.5, 0.1, 100);
    camera.position.set(0, 0, 14);
    camera.updateMatrixWorld();
    const U = { uNoise: { value: null }, uNight: { value: 0 }, uTime: { value: 0 }, uStill: { value: 0 } };
    const scene = new THREE.Scene();
    const bangles = flightBangles(U, { scene, keep: (x) => x, most: 30 });
    const { aBack, aLook, position } = scene.children[0].geometry.attributes;
    const height = (i) => [0, 1, 2, 3].reduce((sum, j) => sum + position.getY(i * 4 + j) / 4, 0);
    let was = [];
    let shone = 0;
    const run = (seconds) => {
        for (let t = 0; t < seconds; t += 1 / 60) {
            bangles.update({ along: (k, into) => into.set(0, -2.6 * k, 0), camera, dt: 1 / 60 });
            const now = Array.from({ length: bangles.count }, (_, i) => [aBack.getY(i * 4), height(i), aLook.getX(i * 4)]);
            was.forEach(([drawn, y, thick], i) => assert(Math.abs(now[i][0] - drawn) < 0.45 && Math.abs(now[i][1] - y) < 0.2 && Math.abs(now[i][2] - thick) < 0.02, `${i} jumped: ${was[i]} to ${now[i]}`));
            shone = Math.max(shone, Math.abs(aLook.getY(0)));
            was = now;
        }
    };
    for (let i = 0; i < 24; i += 1) {
        bangles.wear({ i }, 0);
        run(0.25);
        assert(aBack.getY(i * 4) === 1, 'the one just caught is always seen');
    }
    run(2);
    const seen = was.filter(([drawn]) => drawn > 0.5).map(([, y]) => y);
    assert(seen.length >= 4 && seen.length <= 9, `${seen.length} seen of 24`);
    assert(seen.every((y, i) => !i || y - seen[i - 1] > 0.12), `with air between: ${seen}`);
    bangles.shine(0);
    run(3);
    assert(was.filter(([drawn]) => drawn > 0.5).length === 1, 'and over, it is one');
});

test('bangles: when the tail of a long run swings at the eye, fewer of them are seen and not one gold cone, and all are back as it falls straight', () => {
    const camera = new THREE.PerspectiveCamera(48, 0.5, 0.1, 100);
    camera.position.set(0, 0, 14);
    camera.updateMatrixWorld();
    const U = { uNoise: { value: null }, uNight: { value: 0 }, uTime: { value: 0 }, uStill: { value: 0 } };
    const scene = new THREE.Scene();
    const bangles = flightBangles(U, { scene, keep: (x) => x, most: 30 });
    const { aBack, position } = scene.children[0].geometry.attributes;
    let long = 2.6;
    let was = null;
    const seen = () => Array.from({ length: bangles.count }, (_, i) => [aBack.getY(i * 4), [0, 1, 2, 3].reduce((sum, j) => sum + position.getY(i * 4 + j) / 4, 0)]);
    const run = (seconds, to = long) => {
        for (let t = 0; t < seconds; t += 1 / 60) {
            long += Math.max(-0.12, Math.min(0.12, to - long));
            bangles.update({ along: (k, into) => into.set(0, -long * k, 0), camera, dt: 1 / 60 });
            const now = seen();
            was?.forEach(([drawn], i) => assert(Math.abs(now[i][0] - drawn) < 0.6, `${i} came or went at once: ${drawn} to ${now[i][0]}`));
            was = now;
        }
    };
    const whole = () => seen().filter(([drawn]) => drawn > 0.5).map(([, y]) => y);
    for (let i = 0; i < 24; i += 1) {
        bangles.wear({ i }, 0);
        run(0.2);
    }
    run(1);
    const before = whole().length;
    run(0.3, 0.7);
    const heaped = whole();
    assert(heaped.length >= 2 && heaped.length < before, `${heaped.length} of ${before} as it swings`);
    assert(seen().at(-1)[0] === 1, 'the newest always');
    run(3, 2.6);
    assert(whole().length === before, `all ${before} back: ${whole().length}`);
});
