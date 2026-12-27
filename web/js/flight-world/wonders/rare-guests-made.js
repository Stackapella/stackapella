// Three things people made, and never the people (rare-guests.js): a `balloon` you come up on as it rises, close enough to feel its flame; a long
// string of painted `kite`s crossing the sky; and, once in a hundred flights, a night when little paper boats come down the river (`paperboats`), a light in each.
// They're only paper boats: nobody's feast, and nothing is written on them.

import * as THREE from 'three';
import { Shapes } from '../build.js';
import { heightOfStep, heightsOf, staffIn } from '../../flight-frame.js';
import { nowNext } from '../../flight-next.js';
import { LAND } from '../life/landmap.js';
import { besideRings, clamp, ease, inPicture, inTheClear, keeper, mix, outOfWords, painted, pigment, put } from './rare-guests-kit.js';

const SILKS = [[0xd8432f, 0xfbeccb], [0x2f7f9e, 0xf8e3b0], [0xeaa22c, 0xb93a34], [0x5a4f9e, 0xf6b98a], [0xf6efdc, 0xd8566a]];

const LIT = `float burn = uBurn * (1.12 - 0.62 * smoothstep(0.0, 0.95, (vAt.y - 1.2) / 5.75));
    if (vAt.y < 1.1) { lit = mix(vec3(0.6, 0.41, 0.28), vec3(0.42, 0.27, 0.19), step(0.5, fract(vAt.y * 9.0 + floor(vAt.x * 9.0) * 0.5)) * 0.6); glow = vec3(0.5, 0.24, 0.08) * uBurn * step(0.4, vAt.y) * 0.5; }
    else {
        float a = atan(vAt.x, vAt.z) / 6.28318 + 0.5, h = (vAt.y - 1.2) / 5.75;
        float bands = smoothstep(0.47, 0.5, abs(fract(h * 2.0 + 0.32 + abs(fract(a * 8.0) - 0.5) * 0.36) - 0.5) * 2.0);
        lit = mix(uSilk, uTrim, bands); lit = mix(lit, uTrim, smoothstep(0.9, 0.92, h)); lit = mix(lit, uSilk * 0.8, smoothstep(0.09, 0.07, h));
        lit *= 1.0 - smoothstep(0.45, 0.5, abs(fract(a * 16.0) - 0.5)) * 0.16;
        through = 0.9; glow = (lit * vec3(1.25, 0.8, 0.42) + vec3(0.2, 0.08, 0.01)) * burn * (0.16 + 0.84 * clamp(uNight + uDusk * 0.6, 0.0, 1.0));
    }`;

export function balloon({ scene, U, keep, phone, still, roll, lay, beat, BEAT, spb, pace, high, clear, taken, lead, lasts }) {
    const s = new Shapes();
    s.at(0, 0, 0).turned([[0.42, 1.25], [0.62, 1.42], [1.05, 1.98], [1.55, 2.6], [1.98, 3.3], [2.25, 4.1], [2.33, 4.85], [2.2, 5.55], [1.8, 6.2], [1.15, 6.68], [0.5, 6.9], [0, 6.95]], phone ? 24 : 32);
    s.box(0.62, 0.46, 0.62);
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) s.box(0.028, 0.9, 0.028, { x: x * 0.29, y: 0.45, z: z * 0.29 });
    s.box(0.2, 0.16, 0.2, { y: 1.02 });
    const geometry = keep(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(s.position, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(s.normal, 3));
    geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(new Float32Array(s.position.length).fill(1), 3));
    const [silk, trim] = SILKS[Math.floor(roll() * SILKS.length)];
    const burn = { value: 0 };
    const material = painted({ U, keep }, { uniforms: { uSilk: { value: pigment(silk) }, uTrim: { value: pigment(trim) }, uBurn: burn }, head: 'uniform vec3 uSilk, uTrim; uniform float uBurn;', look: LIT });
    const mesh = put(scene, geometry, material, -3.4);
    const size = phone ? 0.78 : 1;
    const out = phone ? 3.9 : 5.6;
    const slow = 0.62; // of your own pace: the wind has it, and you come up on it
    const near = 9; // units ahead of you on its note
    const at = (t) => beat + (t * pace * slow + near) / BEAT;
    // From whichever side has a field to rise from.
    const first = roll() < 0.5 ? -1 : 1;
    const dry = (side) => Math.min(...[-lead, -lead / 2, 0].map((t) => lay.shore(lay.path(at(t)) + side * (out + 2), at(t)))) - (clear(lay.path(at(-lead)) + side * (out + 2), at(-lead), 2) ? 1.5 : 0);
    const side = dry(first) >= dry(-first) - 0.6 ? first : -first;
    for (let t = -lead; t < 4; t += 0.6) taken(lay.path(at(t)) + side * out, at(t), 2.6);
    const ground = Math.max(lay.height(lay.path(at(-lead)) + side * (out + 2.2), at(-lead)), lay.water(at(-lead)) + 0.3);
    let own = null;
    const clearOf = keeper(U);
    return {
        things: [mesh],
        rest: () => { own = null; },
        run(t, now, camera, plane, dt = 0) {
            const time = still ? 0 : U.uTime.value;
            const k = still ? 0 : t;
            const b = still ? now + near / BEAT : at(k);
            // Up from the grass, quicker as the flame has it, to look you in the eye as you come by.
            own ??= plane ? plane.y : high / 2;
            if (plane) own = mix(own, plane.y, 0.012);
            const goal = own - 2.6 * size;
            const up = still ? 1 : ease((k + lead) / (lead + 1.6));
            material.uniforms.uIn.value = still ? 1 : ease((k + lead) / 0.9) * (1 - ease((k - lasts + 0.6) / 0.6));
            const swing = Math.sin(time * 0.9) * 0.035 + Math.sin(time * 0.53 + 1) * 0.03;
            mesh.position.set(lay.path(b) + side * (out + 2.2 * (1 - up)) + 0.3 * Math.sin(time * 0.4), mix(ground, goal, up) + 0.55 * Math.max(0, k), -b * BEAT);
            const { x, y, z } = mesh.position;
            mesh.position.y = mix(y, clearOf(camera, x, y + 3.6 * size, z, 3.4 * size, still ? 0 : dt) - 3.6 * size, up); // up in the air, never behind the words
            mesh.rotation.set(swing * 0.7, time * 0.07, swing);
            mesh.scale.setScalar(size);
            // A long burn to climb, a breath, and another as you're beside it.
            const flame = (from, to) => ease((k - from) / 0.35) * (1 - ease((k - to) / 0.9));
            burn.value = still ? 0.5 : 0.1 + 0.9 * Math.max(flame(-lead + 0.5, -lead + 2.1), flame(-0.25, 1.5), flame(3.1, 4.2)) * (0.92 + 0.08 * Math.sin(time * 9));
        },
    };
}

/**
 * How high the notes about reach, as a function of the beat: each from when it comes into the picture till it's sung, and a second either way, gently
 * from one to the next. For what may cross the sky over them.
 */
function skyOver(course, spb) {
    const [at, { shownFrom }] = [heightsOf(course), nowNext(course)];
    const notes = course.notes.map((note, i) => ({ from: Math.max(shownFrom[i], -course.countIn) * spb, to: (note.beat + note.length) * spb + 0.1, y: Math.max(...(note.slide ?? [note]).map(({ midi }) => at(midi))) + RING }));
    const [STEP, WIDE] = [0.1, 7]; // seconds, and steps to either side
    const low = Math.min(...notes.map(({ y }) => y));
    const most = Array.from({ length: Math.ceil((course.beats * spb + 30) / STEP) }, (_, i) => { // over a window as wide as what it's smoothed by, so it's never under a note
        const t = i * STEP - 10;
        return notes.reduce((y, note) => (note.from - WIDE * STEP <= t && t <= note.to + WIDE * STEP ? Math.max(y, note.y) : y), low);
    });
    const soft = most.map((_, i) => { let [sum, all] = [0, 0]; for (let k = -WIDE; k <= WIDE; k++) { const w = 1 + Math.cos((k / (WIDE + 1)) * Math.PI); sum += w * (most[i + k] ?? most[i]); all += w; } return sum / all; });
    return (beat) => {
        const i = clamp((beat * spb + 10) / STEP, 0, soft.length - 1.001);
        return mix(soft[Math.floor(i)], soft[Math.floor(i) + 1], i % 1);
    };
}
const RING = 1; // how far over its note a ring reaches at the most

const DYES = [0xd8402f, 0xe9772b, 0xf2b431, 0x7fa845, 0x2f9c8f, 0x2f74ad, 0x5a4fa3, 0xb5488f];

/**
 * A long string of painted kites, every color of the box: it comes by your shoulder, one kite after another, crosses the sky ahead of you like a slow
 * dragon, hangs there on the wind, and is drawn up into the light. Where one kite has been the next one goes, so the whole string bends as one.
 */
export function kite({ scene, U, keep, phone, still, lay, course, beat, BEAT, spb, high, sunSide, lead, lasts }) {
    const n = phone ? 14 : 18;
    const gap = 3.7;
    const position = [];
    const color = []; // how much of the cream, how bright, and whether it's a ribbon
    const face = (points, ...c) => { for (const q of points) { position.push(...q); color.push(...c); } };
    const [top, left, right, low, mid] = [[0, 1.05, 0], [-0.8, 0.25, -0.08], [0.8, 0.25, -0.08], [0, -1.15, 0], [0, 0.25, 0.14]];
    face([top, left, mid], 0, 1, 0); face([mid, right, top], 1, 1, 0); face([mid, left, low], 1, 0.94, 0); face([mid, low, right], 0, 0.92, 0);
    for (const x of [-1, 1]) for (let k = 0; k < 9; k++) {
        const [a, b] = [-1.1 - k * 0.24, -1.1 - (k + 1) * 0.24];
        const [w, v] = [0.075 * (1 - k / 14), 0.075 * (1 - (k + 1) / 14)];
        const [p, q] = [x * 0.05 * k, x * 0.05 * (k + 1)];
        face([[p - w, a, 0], [q - v, b, 0], [p + w, a, 0]], x > 0 ? 1 : 0, 1, 1); face([[p + w, a, 0], [q - v, b, 0], [q + v, b, 0]], x > 0 ? 1 : 0, 1, 1);
    }
    const geometry = keep(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(color, 3));
    geometry.computeVertexNormals();
    const uniforms = { uIn: { value: 0 } };
    const cloth = painted({ U, keep }, {
        uniforms,
        place: `float loose = aColor.b * (-p.y - 1.1), beat = instanceMatrix[3].z * 0.37 + position.x * 3.0;
    p.x += loose * 0.2 * sin(p.y * 2.3 + beat + (uStill > 0.5 ? 0.0 : uTime * 4.2)); p.z += loose * 0.3;
    w = instanceMatrix * vec4(p, 1.0); n = mat3(instanceMatrix) * n; vColor = mix(instanceColor, vec3(0.97, 0.92, 0.79), aColor.r) * aColor.g;`,
        look: 'through = 0.8;',
    });
    const kites = new THREE.InstancedMesh(geometry, cloth, n);
    kites.frustumCulled = false;
    kites.renderOrder = -3.4;
    for (let i = 0; i < n; i++) kites.setColorAt(i, pigment(DYES[i % DYES.length]));
    scene.add(kites);
    // The string they're all on: a ribbon of points along the same way, and its loose end after the last.
    const bits = n * 5 + 6;
    const line = keep(new THREE.BufferGeometry());
    const at = new Float32Array((bits + 1) * 6);
    line.setAttribute('position', new THREE.BufferAttribute(at, 3).setUsage(THREE.DynamicDrawUsage));
    line.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: (bits + 1) * 2 }, () => [0, 0.5, 0.86]).flat(), 3));
    line.setAttribute('aColor', new THREE.Float32BufferAttribute(new Float32Array((bits + 1) * 6).fill(0.5), 3));
    line.setIndex(Array.from({ length: bits }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]).flat());
    const string = put(scene, line, painted({ U, keep }, { uniforms, place: 'w = vec4(p, 1.0);' }), -3.45);

    const side = -sunSide; // toward the light, so it shines through them
    const [here, next, turn, tip, size] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Quaternion(), new THREE.Euler(), new THREE.Vector3()];
    const matrix = new THREE.Matrix4();
    let [x0, y0, z0, time] = [0, 0, 0, 0];
    let [eye, you] = [null, null];
    const spot = new THREE.Vector3();
    const bigAt = (a) => 1.25 + (phone ? 0.4 : 1.75) * clamp(a / 62);
    // The way they go, `a` along it: by your shoulder, up over the rings, and across.
    const over = (a, out) => {
        const u = a / 62;
        const wave = 0.5 + 1.1 * clamp(u);
        return out.set(
            x0 + side * (7.5 - 27 * ease(u) + 9 * Math.max(0, u - 0.75)) + 0.5 * wave * Math.sin(a * 0.16 - time * 0.8),
            y0 + 1.2 + (high - y0 + 8) * ease((a - 2) / 26) + 9 * Math.max(0, u - 0.2) ** 1.3 + wave * Math.sin(a * 0.21 - time * 1.25) + 30 * Math.max(0, u - 1.15) ** 2,
            z0 - a,
        );
    };
    // On a phone the notes have the left and the rings the middle, so there they climb the sky at the right, winding, and only over the highest note
    // about do they cross, as far as there's sky for them: a great arch over a low line, folded back up before a high one comes.
    const sky = phone ? skyOver(course, spb) : null;
    const far = 7 + (n - 1) * gap;
    const signs = phone ? staffIn(course).signature.map(({ step }) => heightOfStep(course)(step)) : [];
    const [clef, octave] = phone ? [heightOfStep(course)(staffIn(course).clef === 'bass' ? 6 : 2), heightOfStep(course)(7) - heightOfStep(course)(0)] : [0, 0];
    const FOLDS = 1.6; // seconds
    const CLIMB = 13; // how much of the way they climb before they cross
    // The highest of the notes and the plane, from -1 to 1 up the picture, how far they've unfurled over it, and where they stop, short of the clef and its signs, unless they're over the `marks`' top.
    let [floor, open, stops, marks] = [0, 0, 0, 0];
    let [aspect, unfurled, last] = [0, 0, Infinity];
    const beside = (a, out) => {
        const deep = 13 + Math.min(a, 8) + 0.35 * Math.max(0, a - 8);
        const size = bigAt(a);
        const wave = Math.sin(a * 0.21 - time * 1.25);
        const top = (high - eye.position.y) / 13; // the highest ring, as a slope
        out.set(x0, eye.position.y + deep * (top * (0.05 + 0.023 * a) + 0.012 * wave), z0 + 13 - deep);
        const across = 0.5 + 0.28 * clamp(a / 14) * Math.sin(a * 0.15 - time * 0.6);
        out.x = inTheClear(eye, x0, out.y, out.z, across);
        const u = (a - CLIMB) / (far - CLIMB);
        if (open > 0 && a > 0) {
            const [wide, tall] = [eye.projectionMatrix.elements[0], eye.projectionMatrix.elements[5]];
            const least = floor + (3.4 * size * tall) / deep; // their ribbons hang under them
            const crown = Math.max(least, 0.95 - (1.05 * size * tall) / deep);
            const angle = Math.PI * 0.9 * clamp(u);
            const past = Math.max(0, u - 1);
            const arch = u > 0 ? least + (crown - least) * Math.sin(angle) ** 0.8 + 2.4 * past : least + 0.05 * (a - CLIMB);
            // Up first, and only then across: nothing leaves the right till it's over the notes.
            const y = mix(spot.copy(out).project(eye).y, arch + 0.02 * (1 + wave), ease(open * 2) * ease(a / CLIMB));
            inPicture(eye, 0, y, deep, out);
            out.x = inTheClear(eye, out.x, out.y, out.z, across);
            const free = ease(open * 2 - 1);
            if (u > 0 && free > 0) {
                out.x = besideRings(eye, you, out.x, out.y, out.z, 0.85 * size, false);
                const right = spot.copy(out).project(eye).x;
                const left = mix(stops, -0.98, ease((floor + 0.35 * (crown - least) - marks) / 0.1)) + (0.85 * size * wide) / deep;
                return inPicture(eye, mix(right, mix(right, left, 0.5 - 0.5 * Math.cos(angle)), free), y, deep, out);
            }
        }
        out.x = besideRings(eye, you, out.x, out.y, out.z, 0.85 * size, false);
        return out;
    };
    const flies = phone ? beside : over;
    const way = (a, out) => { flies(a, out); out.y = outOfWords(U, eye, out.x, out.y, out.z, 1.3 * bigAt(a)); return out; }; // over the words, never behind them
    return {
        things: [kites, string],
        rest: () => { kites.visible = string.visible = false; },
        run(t, now, camera, plane) {
            kites.visible = string.visible = true;
            time = still ? 0 : U.uTime.value;
            [eye, you] = [camera, plane];
            [x0, y0, z0] = [lay.path(now), plane ? plane.y : high / 2, -now * BEAT];
            if (phone && camera.projectionMatrix && plane) {
                const top = (y) => spot.set(plane.x, y, plane.z).project(camera).y;
                floor = Math.max(top(sky(now)), top(plane.y + 0.75), 0) + 0.03;
                if (aspect !== camera.aspect) {
                    // The signs stand by the clef, or by the Back button where they're as high as that (flight-notes.js): so many px across, on a small phone.
                    aspect = camera.aspect;
                    const [wide, tall] = aspect < 1 ? [360, 640] : [667, 340];
                    stops = -1 + (2 * (signs.some((y) => top(y) > 1 - 156 / tall) ? 104 : 78)) / wide;
                    marks = Math.max(...signs.flatMap((y) => [y, y - octave]).map((y) => top(y)).filter((y) => y < 1.05).map((y) => y + 50 / tall), top(clef) + 110 / tall);
                }
                // They unfurl in their own time, and begin to fold a moment before a high note comes: the song is known, only the plane isn't.
                const room = (under) => clamp((0.95 - under - 0.22) / 0.2);
                unfurled = Math.min(room(floor), t < last ? 0 : unfurled + (t - last) / 2);
                for (let soon = 0.2; soon < FOLDS; soon += 0.2) unfurled = Math.min(unfurled, room(top(sky(now + soon / spb)) + 0.03) + soon / FOLDS);
                [open, last] = [unfurled, t];
            }
            // The first of them: past you quickly, then hardly gaining on you, then away.
            const rest = 7 + (n - 1) * gap;
            const first = mix(-9, rest, 1 - (1 - clamp((t + lead) / (lead + 3.5))) ** 2) + 1.2 * Math.max(0, t - 2) + (phone ? 12 : 7) * Math.max(0, t - lasts + (phone ? 2.3 : 3)) ** 2;
            uniforms.uIn.value = still ? 1 : ease((t + lead) / 0.6) * (1 - ease((t - lasts + 1) / 1));
            for (let i = 0; i < n; i++) {
                const a = first - i * gap;
                way(a, here);
                way(a + 1, next);
                const sway = Math.sin(a * 0.21 - time * 1.25 + 0.9);
                tip.set(-0.32 + 0.2 * sway, clamp((next.x - here.x) * -0.35, -0.7, 0.7), clamp((next.x - here.x) * -0.4, -0.5, 0.5) + 0.16 * sway, 'YXZ');
                kites.setMatrixAt(i, matrix.compose(here, turn.setFromEuler(tip), size.setScalar(bigAt(a))));
            }
            kites.instanceMatrix.needsUpdate = true;
            for (let i = 0; i <= bits; i++) {
                const a = first - (i * gap) / 5;
                way(a, here);
                const past = Math.max(0, i - (n - 1) * 5) / 6;
                const wide = 0.018 + 0.0011 * Math.max(0, a);
                at.set([here.x - wide, here.y + 0.2 - past * past * 1.6 - wide, here.z - 0.06, here.x + wide, here.y + 0.2 - past * past * 1.6 + wide, here.z - 0.06], i * 6);
            }
            line.attributes.position.needsUpdate = true;
        },
    };
}

/** Little boats folded from paper, a light in each, all over the water: kindled from the far ones to the near. */
export function paperboats({ scene, U, keep, phone, still, roll, lay, beat, BEAT, pace, taken, lead, lasts }) {
    const most = 150;
    const want = phone ? 84 : 130;
    const spot = [];
    const own = [];
    const end = (lasts * pace + 60) / BEAT;
    const at = [];
    for (let i = 0; i < 900; i++) {
        const [far, off, seed, size] = [roll(), roll(), roll(), roll()];
        if (at.length >= want) continue;
        const b = beat + (5 + (lasts * pace + 42) * far) / BEAT;
        // Thickest along the river's own middle, which is where the water takes them.
        const x = mix(lay.path(b), lay.riverAt(b), 0.4) + (off - 0.5) * 2 * (5 + 0.24 * far * 60) * (0.35 + 0.65 * Math.abs(off - 0.5) * 2);
        if (b > beat + end || lay.shore(x, b) > -0.9 || lay.stone(x, b, 1) || at.some(([ax, ab]) => Math.hypot(ax - x, (ab - b) * BEAT) < 1.9)) continue;
        at.push([x, b]);
        spot.push(x, lay.water(b) + 0.02, -b * BEAT, 1.0 + 0.5 * size);
        own.push(seed, far, roll(), Math.floor(seed * 40) % 5);
    }
    if (!at.length || at.length > most) return { things: [], run() {} };
    for (const [x, b] of at) taken(x, b, 0.9);
    const s = [];
    const c = [];
    const tint = [];
    const face = (points, k) => { for (const p of points) { s.push(...p); c.push(1, 1, 1); tint.push(k); } };
    // The boat every child folds: two sides turned up to a point at each end, and the peak in the middle.
    const [bow, stern] = [[0, 0.52, -1], [0, 0.52, 1]];
    for (const x of [-1, 1]) {
        const [ka, kb] = [[0, 0, -0.52], [0, 0, 0.52]];
        const [ra, rb] = [[x * 0.34, 0.36, -0.3], [x * 0.34, 0.36, 0.3]];
        face([bow, ka, ra], 0); face([ka, rb, ra], 0); face([ka, kb, rb], 0); face([kb, stern, rb], 0);
        face([[x * 0.1, 0.12, -0.42], [x * 0.1, 0.12, 0.42], [0, 0.98, 0]], 1);
    }
    const geometry = keep(new THREE.InstancedBufferGeometry());
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(s, 3));
    geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(c, 3));
    geometry.setAttribute('aTint', new THREE.Float32BufferAttribute(tint, 1));
    geometry.computeVertexNormals();
    geometry.setAttribute('aSpot', new THREE.InstancedBufferAttribute(new Float32Array(spot), 4));
    geometry.setAttribute('aOwn', new THREE.InstancedBufferAttribute(new Float32Array(own), 4));
    geometry.instanceCount = at.length;
    const uT = { value: 0 };
    const shared = {
        head: /* glsl */ `attribute vec4 aSpot, aOwn; attribute float aTint; uniform float uT; varying vec4 vOwn; varying float vTint, vLitUp;`,
        place: /* glsl */ `vOwn = aOwn; vTint = aTint; float go = uStill > 0.5 ? 0.0 : 1.0, s = aOwn.x * 40.0;
    vLitUp = smoothstep(0.0, 0.9, uT + 2.0 - (1.0 - aOwn.y) * 1.9 - aOwn.z * 0.35);
    float a = 0.5 * sin(s) + 0.22 * sin(uTime * 0.37 + s) * go, tip = 0.09 * sin(uTime * 1.3 + s * 3.0) * go; p *= aSpot.w * (0.55 + 0.45 * vLitUp);
    p.xy = mat2(cos(tip), sin(tip), -sin(tip), cos(tip)) * p.xy; p.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xz; n.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * n.xz;
    w = vec4(aSpot.xyz + p + vec3(0.22 * sin(uTime * 0.31 + s), 0.035 * sin(uTime * 1.7 + s * 2.0), 0.55 * uT + 0.2 * sin(uTime * 0.23 + s)) * vec3(go), 1.0);`,
        look: /* glsl */ `if (vLitUp < 0.02) discard;
    lit = vOwn.w < 1.0 ? vec3(0.98, 0.95, 0.88) : vOwn.w < 2.0 ? vec3(0.95, 0.78, 0.72) : vOwn.w < 3.0 ? vec3(0.78, 0.87, 0.93) : vOwn.w < 4.0 ? vec3(0.97, 0.9, 0.68) : vec3(0.85, 0.9, 0.78);
    float low = smoothstep(0.95, 0.1, vAt.y) * (1.0 - 0.55 * smoothstep(0.35, 1.0, abs(vAt.z)));
    float burn = uStill > 0.5 ? 0.9 : 0.86 + 0.14 * sin(uTime * 2.3 + vOwn.x * 60.0);
    glow = lit * vec3(1.25, 0.76, 0.34) * (0.32 + 0.95 * low) * burn * vLitUp; lit *= 0.5; a = smoothstep(0.0, 0.4, vLitUp);`,
    };
    const material = painted({ U, keep }, { ...shared, uniforms: { uT } });
    material.transparent = true;
    const boats = put(scene, geometry, material, -3.3);
    const water = lay.water(beat + 8);
    const image = put(scene, geometry, painted({ U, keep }, { ...shared, uniforms: { uT }, mirror: water }), -4.85);
    // And the light each lays on the water round it, drawn out toward you.
    const pool = keep(new THREE.InstancedBufferGeometry());
    pool.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
    for (const name of ['aSpot', 'aOwn']) pool.setAttribute(name, geometry.getAttribute(name));
    pool.instanceCount = at.length;
    const shine = keep(new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { ...U, uT },
        vertexShader: /* glsl */ `
attribute vec4 aSpot, aOwn; uniform float uT; varying vec2 vUv; varying float vOn; varying vec3 vWorld;
${LAND.includes('uTime') ? '' : 'uniform float uTime, uStill;'}
void main() { vUv = position.xz; float go = uStill > 0.5 ? 0.0 : 1.0, s = aOwn.x * 40.0; vOn = smoothstep(0.0, 0.9, uT + 2.0 - (1.0 - aOwn.y) * 1.9 - aOwn.z * 0.35);
    vec3 w = aSpot.xyz + vec3(position.x * 1.9, 0.0, position.z * 4.4 + 2.2) + vec3(0.22 * sin(uTime * 0.31 + s), 0.0, 0.55 * uT + 0.2 * sin(uTime * 0.23 + s)) * go; vWorld = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
        fragmentShader: /* glsl */ `
varying vec2 vUv; varying float vOn; varying vec3 vWorld; uniform sampler2D uNoise; uniform float uTime, uNight;
void main() { float r = length(vUv); float broken = smoothstep(0.4, 0.6, texture2D(uNoise, vec2(vWorld.x * 0.05, vWorld.z * 0.32 + uTime * 0.03)).g + 0.12);
    gl_FragColor = vec4(vec3(1.0, 0.56, 0.2) * pow(max(1.0 - r, 0.0), 1.7) * mix(0.35, 1.0, broken) * vOn * 0.6 * (0.45 + 0.55 * uNight), 1.0); }`,
    }));
    const light = put(scene, pool, shine, -4.88);
    return {
        things: [light, image, boats],
        run(t) {
            uT.value = still ? 6 : t;
            const gone = still ? 1 : 1 - ease((t - lasts + 1) / 1);
            for (const one of [boats, image]) one.material.uniforms.uIn.value = gone;
        },
    };
}
