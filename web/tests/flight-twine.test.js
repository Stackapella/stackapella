// Two streamers winding round each other in harmony (js/flight-twine.js): under the lower plane, never over a wing, and never with a jump.
import * as THREE from 'three';
import { flightPlanes } from '/js/flight-plane.js';
import { flightTwine } from '/js/flight-twine.js';
import { assert, test } from './harness.js';

const BEAT = 3.5;
const DISTANCE = 14;
const DT = 1 / 60;

/** Two planes `apart`, at `heights(t)`, in harmony as `on(t)` says; `seen({ t, wound, lines, wings })` each frame, as the camera sees them. */
function duet({ heights, on = () => 1, apart = 1.45, eye = 1.2, still = false, seconds = 6 }, seen) {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 0.5, 0.1, 200);
    let seed = 7;
    const planes = flightPlanes({ uTime: { value: 0 } }, { scene, keep: (thing) => thing, BEAT, still, roll: () => (seed = (seed * 16807) % 2147483647) / 2147483647 });
    const both = [planes.make(), planes.make({ tint: 0x5fc4bc, light: true })];
    both[1].side = apart;
    const twine = flightTwine({ still });
    const feet = both.map(() => new THREE.Vector3());
    const ribbons = scene.children.filter((mesh) => mesh.geometry.attributes.aUnder);
    const corners = [[0, 0, -0.95], [-0.5, 0, 0.42], [0.5, 0, 0.42]].map((p) => new THREE.Vector3(...p));
    const at = (v) => [v.x * camera.aspect, v.y].map((x) => x * DISTANCE * Math.tan(Math.PI / 7.2)); // in units, at the planes
    for (let i = 0; i < seconds / DT; i++) {
        const t = i * DT;
        const beat = t / 0.75;
        camera.position.set(0, eye, -beat * BEAT + DISTANCE);
        camera.updateMatrixWorld();
        heights(t).forEach((y, w) => {
            both[w].fly({ x: 0, y, beat, dt: DT, aim: y, camera, distance: DISTANCE });
            both[w].tied(feet[w]);
            both[w].mesh.updateMatrixWorld();
        });
        twine.step({ feet, eye: camera.position, on: on(t), dt: DT });
        both.forEach((plane, w) => plane.trail({ beat, dt: DT, count: 8, weave: twine.weave(w), clear: w ? 1 : -1, camera }));
        const lines = ribbons.map(({ geometry: { attributes: { position: p } } }) => Array.from({ length: p.count / 2 }, (_, j) => at(new THREE.Vector3(...['getX', 'getY', 'getZ'].map((get) => (p[get](2 * j) + p[get](2 * j + 1)) / 2)).project(camera))));
        seen({ t, wound: twine.on, lines, wings: both.map(({ mesh }) => corners.map((v) => at(v.clone().applyMatrix4(mesh.matrixWorld).project(camera)))) });
    }
}
const within = (p, [a, b, c]) => {
    const side = (u, v) => Math.sign((v[0] - u[0]) * (p[1] - u[1]) - (v[1] - u[1]) * (p[0] - u[0]));
    return side(a, b) === side(b, c) && side(b, c) === side(c, a);
};
const after = (...steps) => (t) => steps.findLast(([from]) => t >= from)[1];

test('flight twine: wound together, neither streamer is ever over a wing, whoever is the higher and as they change places', () => {
    const flights = {
        'a third above': () => [1, 3.1], 'a third below': () => [3.1, 1], 'nearly an octave': () => [1, 7], level: () => [2, 2],
        crossing: (t) => [1 + t * 0.7, 5 - t * 0.5], 'changing places at once': (t) => [after([0, 1], [3, 5])(t), after([0, 4], [3, 2])(t)],
    };
    for (const [name, heights] of Object.entries(flights)) for (const apart of [1.45, 2.4]) for (const eye of [-1.5, 1.2, 5]) {
        let over = 0;
        duet({ heights, apart, eye }, ({ wound, lines, wings }) => {
            if (wound > 0.98) lines.forEach((line, w) => (over += line.filter((p, i) => wings.some((wing, k) => (k !== w || i > line.length * 0.09) && within(p, wing))).length));
        });
        assert(over === 0, `${name}, ${apart} apart, seen from ${eye}: ${over} points over a wing`);
    }
});

test('flight twine: they come together and let go with no jump, and a breath lets them go', () => {
    let was = null;
    let most = 0;
    const wound = [];
    duet({ heights: (t) => [2, after([0, 4], [2, 5], [4, 3])(t)], on: after([0, 0], [1, 1], [3, 0], [3.6, 1], [5, 0]) }, ({ t, wound: now, lines }) => {
        if (was && t > 0.6) lines.forEach((line, w) => line.forEach((p, i) => (most = Math.max(most, Math.hypot(p[0] - was[w][i][0], p[1] - was[w][i][1]) / DT))));
        was = lines;
        wound.push([t, now]);
    });
    assert(most < 45, `the quickest point went ${most.toFixed(0)} units a second`);
    const at = (t) => wound.find(([then]) => then >= t)[1];
    assert(at(0.9) === 0 && at(2.5) > 0.98 && at(5.95) < 0.2, `${[0.9, 2.5, 5.95].map(at)}`);
});

test('flight twine: they hang under the lower plane, and cross on the way down', () => {
    let crossings = 0;
    duet({ heights: () => [1, 3.8], seconds: 3 }, ({ t, lines: [mine, theirs], wings }) => {
        if (t < 2.9) return;
        const foot = Math.min(...wings[0].map(([, y]) => y));
        assert(mine.at(-1)[1] < foot - 1 && theirs.at(-1)[1] < foot - 1, 'both end well under it');
        const [a, b] = [mine, theirs].map((line) => (y) => line.reduce((near, p) => (Math.abs(p[1] - y) < Math.abs(near[1] - y) ? p : near))[0]);
        let side = 0;
        for (let y = foot - 0.7; y > foot - 2.2; y -= 0.05) {
            const now = Math.sign(a(y) - b(y));
            if (side && now && now !== side) crossings++;
            side = now || side;
        }
    });
    assert(crossings >= 2, `${crossings} crossings`);
});
