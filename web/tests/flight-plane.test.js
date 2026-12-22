// Fly the Song's paper airplane (js/flight-plane.js): up to four at once, each with all its own state, and a streamer that never stands up
// over the wings in a drop.
import * as THREE from 'three';
import { flightPlanes } from '/js/flight-plane.js';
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

test('flight plane: friends share the shape and keep the rest to themselves', () => {
    const s = sky();
    const own = s.planes.make();
    const friend = s.planes.make({ tint: 0x3f8f88, light: true, side: 1.6 });
    fly(s, own, () => 1);
    fly(s, friend, () => 3);
    assert(own.mesh.geometry === friend.mesh.geometry, 'one shape');
    close(own.mesh.position.x, 0, 1e-9);
    close(friend.mesh.position.x, 1.6, 1e-9);
    assert(friend.height.x - own.height.x > 1.5, 'each at its own height');
    assert(friend.links.length * 2 === own.links.length, "half the streamer's links");
    assert(own.mesh.material.uniforms.uAccent.value.getHex() === 0xd9583b, "the singer's own is never tinted");
    const before = s.scene.children.length;
    friend.dispose();
    assert(s.scene.children.length === before - 2, 'one can leave alone');
});
