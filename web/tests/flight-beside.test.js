// The planes beside the one that leads (js/flight-beside.js, js/flight-frame.js, js/flight-plane.js): each voice's own paint, told from the others by any
// eyes, and all of every plane and its streamer in the picture, out from under its buttons, however far apart the voices are.
import * as THREE from 'three';
import { planesFor, TINTS } from '/js/flight-beside.js';
import { abreast, asideOfGroup, ceilingAt, distanceOf, frameOf, leaning, shiftOf, staffIn, viewOf } from '/js/flight-frame.js';
import { clefTo, startOf } from '/js/flight-notes.js';
import { flightPlanes } from '/js/flight-plane.js';
import { LENS } from '/js/flight-world/passes.js';
import { courseFrom, pathX } from '/js/kite-game.js';
import { assert, test } from './harness.js';

// Machado and others, 2009: what is seen without the long, the middle or the short cones, in linear light.
const EYES = {
    any: [1, 0, 0, 0, 1, 0, 0, 0, 1],
    'red-blind': [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
    'green-blind': [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
    'blue-blind': [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
};
/** A paint as those eyes see it, in OKLab: its lightness first, 0 to 1. */
function seenBy(eyes, color) {
    const light = [16, 8, 0].map((by) => ((color >> by) & 255) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    const [r, g, bl] = [0, 3, 6].map((row) => Math.max(0, Math.min(1, light.reduce((sum, v, i) => sum + v * EYES[eyes][row + i], 0))));
    const [l, m, s] = [[0.41222, 0.53633, 0.05145], [0.2119, 0.6807, 0.1074], [0.0883, 0.28172, 0.62998]].map(([x, y, z]) => Math.cbrt(x * r + y * g + z * bl));
    return [0.21045 * l + 0.79362 * m - 0.00407 * s, 1.978 * l - 2.42859 * m + 0.45059 * s, 0.0259 * l + 0.78277 * m - 0.80868 * s];
}
/** How far apart two paints look to those eyes, in hundredths of that lightness: 2 is just seen side by side. */
function between(one, two, eyes) {
    const [a, b] = [one, two].map((color) => seenBy(eyes, color));
    return 100 * Math.hypot(...a.map((v, i) => v - b[i]));
}

test('planes beside: each voice has its own paint, told from every other, the singer’s, the rings and the gold by any eyes', () => {
    const planes = planesFor(3);
    assert(new Set(planes.map(({ tint }) => tint)).size === 3, 'three paints');
    const others = { 'the singer’s red': 0xd9583b, 'the rings’ violet': 0x5a2fb8, 'a caught note’s gold': 0xf0b14a };
    for (const eyes of Object.keys(EYES)) TINTS.forEach((tint, i) => {
        for (const [name, color] of [...Object.entries(others), ...TINTS.slice(i + 1).map((color, k) => [`voice ${i + k + 2}`, color])]) {
            const far = between(tint, color, eyes);
            assert(far > 8.5, `voice ${i + 1} and ${name}, ${eyes}: ${far.toFixed(1)}`);
        }
    });
    TINTS.forEach((tint, i) => assert(seenBy('any', tint)[0] > 0.64, `voice ${i + 1} is light enough for the night`)); // 0x3f8f88, at 0.6, was nearly black
    assert(planesFor(2, [1, 0]).map(({ tint }) => tint).join() === [TINTS[1], TINTS[0]].join(), 'the first sung keeps its paint, whoever leads');
});

const BEAT = 3.5;
const DT = 1 / 60;
const SCREENS = [[320, 568], [360, 800], [390, 844], [430, 932], [844, 390], [768, 1024], [1440, 900]];

test('planes beside: two, three and four, their voices far apart and past the song’s ends, are whole in the picture with their streamers, and never under a button', async () => {
    const wrong = [];
    for (const song of ['amazing-grace', 'twinkle-twinkle-little-star']) {
        const course = courseFrom(await fetch(`/templates/${song}.json`).then((r) => r.json()));
        const frame = frameOf(course);
        for (const [width, height] of SCREENS) for (const count of [1, 2, 3]) {
            const lens = width < height ? LENS.tall : LENS.wide;
            const view = viewOf(frame, { width, height, lens, top: 76, words: height < 500 ? 59 : width > 700 ? 89 : 83 });
            const buttons = [{ left: 0, right: 60, bottom: 56 }, { left: width - 112, right: width, bottom: 56 }];
            view.corners = [{ left: 0, right: width, bottom: 0 }, ...buttons];
            const sides = planesFor(count).map(({ side }) => side);
            const free = { from: clefTo({ width, height }, staffIn(course)), start: startOf({ width, height }) };
            const { apart, middle } = abreast(view, sides, free);
            const scene = new THREE.Scene();
            const camera = new THREE.PerspectiveCamera(lens, width / height, 0.1, 500);
            let seed = 7;
            const U = { uTime: { value: 0 } };
            const planes = flightPlanes(U, { scene, keep: (thing) => thing, BEAT, roll: () => (seed = (seed * 16807) % 2147483647) / 2147483647 });
            const all = [0, ...sides].map((side) => Object.assign(planes.make(side ? { tint: TINTS[0], light: true } : {}), { side: side * apart }));
            const ribbons = scene.children.filter((mesh) => mesh.geometry.attributes.aUnder);
            const at = new THREE.Vector3();
            const seen = () => (at.project(camera), [(at.x / 2 + 0.5) * width, (0.5 - at.y / 2) * height]);
            const saw = (what, i) => {
                const [x, y] = seen();
                if (x < 0 || y < 0 || x > width || y > height || buttons.some((b) => x > b.left && x < b.right && y < b.bottom)) wrong.push(`${song}, ${width} by ${height}, ${count} beside: ${what} of ${i} at ${x.toFixed(0)}, ${y.toFixed(0)}`);
            };
            for (let n = 0; n < 24 / DT; n++) {
                const t = (U.uTime.value = n * DT);
                const beat = t / course.secondsPerBeat;
                const x = pathX(beat) * 0.85 + pathX(beat + 3) * 0.15;
                const deep = distanceOf(view, lens);
                const turn = Math.atan2((pathX(beat + 4) - x) * 0.5, deep + 14);
                camera.position.set(x, frame.middle + LENS.up, -beat * BEAT + (deep - (pathX(beat) - x) * Math.sin(turn)) / Math.cos(turn));
                camera.rotation.set(0, -turn, 0);
                camera.updateMatrixWorld();
                camera.updateProjectionMatrix();
                camera.projectionMatrix.elements[9] = -shiftOf(view, frame, camera.position.y);
                const to = width < height ? asideOfGroup({ ...free, width, middle: middle * view.pixels, x: (at.set(pathX(beat), frame.middle, -beat * BEAT).project(camera).x / 2 + 0.5) * width }) : 0;
                camera.projectionMatrix.elements[8] = (2 * to) / width;
                camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
                all.forEach((plane, i) => {
                    const want = i % 2 ? frame.high + 4 + 5 * Math.sin(t * 0.7 + i) : frame.middle + (frame.reach + 6) * Math.sin(t * 0.8 + i * 2);
                    at.set(plane.mesh.position.x, want, plane.mesh.position.z);
                    const nose = 0.1 + Math.max(0.5, 1.33 * Math.sin(plane.pitch.x));
                    const y = leaning(view, frame, want, ceilingAt(view, seen()[0], view.corners, nose));
                    plane.fly({ x: pathX(beat), y, beat, dt: DT, state: { heard: 60, wave: null, glow: false }, aim: y, wanted: true, camera, distance: deep });
                    plane.mesh.updateMatrixWorld();
                });
                all.forEach((plane, i) => plane.trail({ beat, dt: DT, count: 8, clear: i ? sides[i - 1] : -sides[0], camera, view }));
                if (t < 2) continue;
                all.forEach((plane, i) => {
                    for (const corner of [[0, 0, -0.95], [-0.55, 0.07, 0.42], [0.55, 0.07, 0.42]]) {
                        at.set(...corner).applyMatrix4(plane.mesh.matrixWorld);
                        saw('a wing', i);
                    }
                    const { position } = ribbons[i].geometry.attributes;
                    for (let k = 0; k < position.count; k++) {
                        at.fromBufferAttribute(position, k);
                        saw('the streamer', i);
                    }
                });
            }
        }
    }
    assert(!wrong.length, `${wrong.length}: ${wrong.filter((_, i) => i % Math.ceil(wrong.length / 6) === 0).join('; ')}`);
});
