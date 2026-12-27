// Fly the Song's paper airplane (js/flight-plane.js): up to four at once, each with all its own state, and a streamer that never stands up
// over the wings in a drop.
import * as THREE from 'three';
import { flightPlanes, IDLE, idleAt, widthAt } from '/js/flight-plane.js';
import { assert, close, test } from './harness.js';

const BEAT = 3.5;
const DISTANCE = 9;

function sky() {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 100);
    const kept = [];
    const planes = flightPlanes({ uTime: { value: 0 } }, { scene, keep: (thing) => (kept.push(thing), thing), BEAT });
    return { scene, camera, kept, planes };
}

/** Flies `plane` for two beats at `height(beat)`, a still camera behind it, and calls `seen` at each frame. */
function fly({ camera }, plane, height, seen = () => {}) {
    for (let beat = 0; beat < 2; beat += 1 / 40) {
        camera.position.set(0, 1.5, -beat * BEAT + DISTANCE);
        camera.updateMatrixWorld();
        plane.fly({ x: 0, y: height(beat), beat, dt: 1 / 60, camera, distance: DISTANCE });
        plane.trail({ beat, dt: 1 / 60, count: 8, camera });
        plane.mesh.updateMatrixWorld();
        seen(plane, camera);
    }
}

test('flight plane: in a drop the streamer stays off the wings, as the camera sees them', () => {
    const s = sky();
    const plane = s.planes.make();
    const [nose, left, right] = [[0, 0, -0.9], [-0.5, 0, 0.42], [0.5, 0, 0.42]].map((p) => new THREE.Vector3(...p));
    const inside = (p, a, b, c) => {
        const side = (u, v) => Math.sign((v.x - u.x) * (p.y - u.y) - (v.y - u.y) * (p.x - u.x));
        return side(a, b) === side(b, c) && side(b, c) === side(c, a);
    };
    let on = 0;
    fly(s, plane, (beat) => (beat < 0.5 ? 4 : 0), ({ mesh, links }, camera) => {
        const wing = [nose, left, right].map((v) => v.clone().applyMatrix4(mesh.matrixWorld).project(camera));
        on += links.slice(2).filter(({ p }) => inside(p.clone().project(camera), ...wing)).length;
    });
    assert(on === 0, `${on} links seen over the wings`);
});

test('flight plane: flying level, the streamer hangs straight behind', () => {
    const s = sky();
    const plane = s.planes.make();
    fly(s, plane, () => 1);
    assert(plane.links.every((link) => link.out === 0), 'no link goes round the wings');
});

test('flight plane: it is on a new note soon, sets off gently, never goes past it, and the same on a slow phone', () => {
    const s = sky();
    for (const fps of [30, 60, 120]) {
        const plane = s.planes.make();
        const state = { heard: 60, wave: null, glow: false };
        const to = (y) => plane.fly({ x: 0, y, beat: 0, dt: 1 / fps, state, wanted: true, camera: s.camera, distance: DISTANCE });
        for (let n = 0; n < fps; n++) to(1);
        const went = [];
        for (let n = 1; n <= fps / 2; n++) went.push((to(3), (plane.height.x - 1) / 2)); // a leap of 2 world units, how much of it
        const after = (seconds) => went[Math.round(seconds * fps) - 1];
        assert(after(0.1) > 0.78, `${fps} a second, a tenth of a second on: ${after(0.1)}`);
        assert(after(1 / 30) < 0.3, `and it doesn't snap: ${after(1 / 30)}`);
        assert(went.every((k, i) => k <= 1.0001 && k >= (went[i - 1] ?? 0)), 'one way, and no further');
    }
});

test('flight plane: friends share the shape and keep the rest to themselves', () => {
    const s = sky();
    const own = s.planes.make();
    const friend = s.planes.make({ tint: 0x3f8f88, light: true, side: 1.6 });
    fly(s, own, () => 1);
    fly(s, friend, () => 3);
    assert(own.mesh.geometry === friend.mesh.geometry, 'one shape');
    close(own.mesh.position.x, 0, 0.11); // the wind's own drift (flight-air.js, WIND)
    close(friend.mesh.position.x, 1.6, 0.11);
    assert(friend.height.x - own.height.x > 1.5, 'each at its own height');
    assert(friend.links.length * 2 === own.links.length, "half the streamer's links");
    assert(own.mesh.material.uniforms.uAccent.value.getHex() === 0xd9583b, "the singer's own is never tinted");
    const before = s.scene.children.length;
    friend.dispose();
    assert(s.scene.children.length === before - 2, 'one can leave alone');
});

test("flight plane: a voice's vibrato runs down the streamer from the plane, and with less motion it stays smooth", () => {
    const waved = (options, wave) => {
        const s = sky();
        const plane = flightPlanes({ uTime: { value: 0 } }, { scene: s.scene, keep: (thing) => thing, BEAT, roll: () => 0.5, ...options }).make();
        const at = [];
        for (let i = 0; i < 90; i++) {
            const beat = i / 60;
            s.camera.position.set(0, 1.5, -beat * BEAT + DISTANCE);
            s.camera.updateMatrixWorld();
            plane.fly({ x: 0, y: 1, beat, dt: 1 / 60, camera: s.camera, distance: DISTANCE });
            plane.trail({ beat, dt: 1 / 60, count: 8, camera: s.camera, wave: wave && { at: (ago) => (ago < beat ? 0.5 * Math.sin(2 * Math.PI * 5.5 * (beat - ago)) : 0), flow: () => 0 } });
            const p = plane.ribbon.geometry.attributes.position.array;
            at.push(Array.from({ length: p.length / 6 }, (_, k) => [(p[k * 6] + p[k * 6 + 3]) / 2, (p[k * 6 + 1] + p[k * 6 + 4]) / 2]));
        }
        return at;
    };
    const [smooth, sung] = [waved({}, false), waved({}, true)];
    const off = (i, k) => Math.hypot(sung[i][k][0] - smooth[i][k][0], sung[i][k][1] - smooth[i][k][1]);
    const most = (i) => Math.max(...sung[i].map((_, k) => off(i, k)));
    assert(most(89) > 0.05 && most(89) < 0.24, `seen, and no wilder than that (${most(89)})`);
    assert(sung.every((_, i) => off(i, 0) < 1e-4), 'tied where it starts');
    const end = smooth[0].length - 1;
    const first = (k) => sung.findIndex((_, i) => off(i, k) > 0.01);
    assert(first(12) >= 0 && first(12) < first(end) && first(end) < 60, `at the plane first (${first(12)}), then at its end (${first(end)})`);
    let jump = 0;
    for (let i = 1; i < 90; i++) for (let k = 0; k <= end; k++) jump = Math.max(jump, Math.abs(off(i, k) - off(i - 1, k)));
    assert(jump < 0.13, `and never from one side to the other at once (${jump})`);
    const [calm, still] = [waved({ still: true }, false), waved({ still: true }, true)];
    assert(JSON.stringify(calm) === JSON.stringify(still), 'reduced motion: the same smooth tail');
});

test('flight plane: its streamer keeps to its side of the staff whichever way it is thrown, tied where it was and never in a corner', () => {
    const s = sky();
    const [plane, free] = [s.planes.make(), s.planes.make()];
    const seen = new THREE.Matrix4();
    const x = 0.22;
    const edges = (one, camera) => {
        const at = one.ribbon.geometry.attributes.position;
        return Array.from({ length: at.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(at, i).project(camera).x);
    };
    let [most, loose] = [-1, -1];
    for (let beat = 0; beat < 6; beat += 1 / 40) {
        const height = 2 + 2.4 * Math.sign(Math.sin(beat * 3));
        s.camera.position.set(Math.sin(beat) * 1.2, 1.5, -beat * BEAT + DISTANCE);
        s.camera.updateMatrixWorld();
        seen.multiplyMatrices(s.camera.projectionMatrix, s.camera.matrixWorldInverse);
        for (const [one, within] of [[plane, { seen: seen.elements, x }], [free, null]]) {
            one.fly({ x: Math.sin(beat) * 1.2, y: height, beat, dt: 1 / 60, camera: s.camera, distance: DISTANCE });
            one.trail({ beat, dt: 1 / 60, count: 8, clear: 1, within, camera: s.camera });
        }
        if (beat < 0.5) continue;
        most = Math.max(most, ...edges(plane, s.camera));
        loose = Math.max(loose, ...edges(free, s.camera));
        const [a, b] = edges(plane, s.camera);
        assert(Math.abs((a + b) / 2 - plane.tied(new THREE.Vector3()).project(s.camera).x) < 2e-3, `${beat}: tied where it was`);
    }
    assert(loose > x + 0.02, `left alone it would cross: ${loose}`);
    assert(most <= x + 0.004, `it does not: ${most}`);
});

test('flight plane: its tail is never a straight stick: a slow wave of its own, a tenth of the plane wide at most, that starts at nothing and runs down', () => {
    const line = (time) => Array.from({ length: 27 }, (_, i) => idleAt(i * 0.115, time));
    for (let time = 0; time < 30; time += 0.1) {
        const at = line(time);
        assert(at[0] === 0, 'it is tied');
        assert(Math.max(...at) - Math.min(...at) > IDLE.most, `straight at ${time.toFixed(1)}`);
        assert(at.every((x) => Math.abs(x) <= IDLE.most + 1e-9), 'too wide');
        const next = line(time + 1 / 60);
        assert(at.every((x, i) => Math.abs(x - next[i]) < 0.012), 'it jumps');
    }
    assert(widthAt(0) < 0.65 && widthAt(0.34) === 1 && widthAt(1) === 1, 'narrow where it is tied, whole after a third');
});

test('flight plane: with reduced motion its tail has no wave of its own', () => {
    const drawn = [0, 0.7, 1.4].map((time) => {
        const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 100);
        const planes = flightPlanes({ uTime: { value: time } }, { scene: new THREE.Scene(), keep: (thing) => thing, still: true, BEAT });
        const plane = planes.make();
        fly({ camera }, plane, () => 3);
        return [...plane.ribbon.geometry.attributes.position.array].map((x) => x.toFixed(4)).join();
    });
    assert(drawn[0] === drawn[1] && drawn[1] === drawn[2], 'it moved');
});
