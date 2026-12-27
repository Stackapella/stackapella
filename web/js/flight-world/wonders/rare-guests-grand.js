// The grand ones (rare-guests.js), once in a hundred flights: they fill the picture. `swanlake`: a whole lake of swans goes up before you, each doubled
// in the water. `dawnballoons`: with the new sun, balloons rise all round you.

import * as THREE from 'three';
import { Shapes } from '../build.js';
import { TAU } from '../life/rig.js';
import { DROP, RIPPLE } from '../life/spray.js';
import { clamp, ease, eyeAt, halfWide, mix, painted, pigment, put } from './rare-guests-kit.js';
import { beating, flock } from './rare-guests-swans.js';

export function swanlake({ scene, U, keep, later, phone, still, roll, lay, beat, BEAT, spb, pace, high, sunSide, taken, air, lead, lasts, whole }) {
    const want = phone ? 58 : 92;
    const birds = [];
    for (let i = 0; i < 1300 && birds.length < want; i++) {
        const [far, off, a, c, d] = [roll(), roll(), roll(), roll(), roll()];
        const ahead = 15 + 62 * far ** 0.8; // few near, many far
        const b = beat + ahead / BEAT;
        const x = lay.path(b) + (off - 0.5) * 2 * (6 + ahead * (phone ? 0.2 : 0.4));
        const near = Math.abs(x - lay.path(b));
        if (lay.shore(x, b) > -0.8 || lay.stone(x, b, 1) || (ahead < 30 && near < 2.3)) continue;
        if (birds.some((one) => Math.hypot(one.x - x, one.z + b * BEAT) < (ahead < 32 ? 4 : 2.2))) continue;
        // The far end of the lake goes first, and it comes toward you: when your note sounds the first are a line in the light, and the near ones only starting.
        const leave = mix(1.5, -2.3, clamp((ahead - 14) / 50)) + (a - 0.5) * 1.1;
        birds.push({ x, z: -b * BEAT, ahead, leave, own: a, other: c, rate: 1.35 + 0.55 * d, size: 1.3 + 0.34 * c, side: x < lay.path(b) ? -1 : 1, near, climbs: 0.7 + 0.6 * d, stepped: -1 });
    }
    // Where the lake lies out of the picture the rest come up from it over the land, already on the wing.
    for (let i = 0; i < 200 && birds.filter((one) => one.near < halfWide(phone, one.ahead + 10)).length < want * 0.6; i++) {
        const [far, off, a, c, d] = [roll(), roll(), roll(), roll(), roll()];
        const ahead = 20 + 50 * far;
        const b = beat + ahead / BEAT;
        const x = lay.path(b) + (off - 0.5) * 2 * (5 + ahead * (phone ? 0.2 : 0.4));
        if (birds.some((one) => Math.hypot(one.x - x, one.z + b * BEAT) < 2.4)) continue;
        birds.push({ x, z: -b * BEAT, ahead, leave: -lead - 1.4 - 2 * a, own: a, other: c, rate: 1.35 + 0.55 * d, size: 1.3 + 0.34 * c, side: x < lay.path(b) ? -1 : 1, near: Math.abs(x - lay.path(b)), climbs: 0.75 + 0.5 * d, floor: lay.height(x, b) + 1, stepped: -1 });
    }
    const n = birds.length;
    const water = lay.water(beat + 6);
    const apart = whole && phone;
    const herd = flock({ scene, U, keep, later, phone }, { count: n, level: water, strong: 0.36 });
    birds.sort((one, other) => one.z - other.z); // the furthest is painted first
    birds.forEach((one) => taken(one.x, -one.z / BEAT, 1));
    /** Where one is `at` seconds from the note, seen from `eye` (its z), from `from` and `toward` (across). */
    function placeOf(one, at, eye, from, toward) {
        const s = at - one.leave;
        const running = ease((s + 1.1) / 0.5); // a swan runs a long way over the water before it's up
        const aloft = Math.max(0, s);
        const run = Math.max(0, s + 1.1);
        const z = one.z - pace * (0.95 + 0.3 * one.other) * (run < 1 ? (run * run) / 2 : run - 0.5);
        const far = Math.max(8, eye - z);
        const b = -z / BEAT;
        const middle = from + far * toward;
        // From wherever it sat into one loose line, on a phone up the right of the picture where there's room; the near ones part for the plane, as birds do.
        const line = lay.path(b) + sunSide * halfWide(phone, far) * (mix(0.05, 0.8, clamp((one.ahead - 12) / 62)) + 0.24 * (one.other - 0.5));
        const x = apart ? mix(one.x, middle + far * (0.07 + 0.25 * clamp((one.ahead - 12) / 62) + 0.09 * (one.other - 0.5)), ease(aloft / 3.4)) : mix(one.x, line, ease(aloft / 5) * clamp((far - 16) / 14)) + one.side * 0.14 * aloft ** 1.6 * clamp((34 - far) / 14);
        const lift = (0.75 * aloft * ease(aloft / 0.9) + 0.33 * aloft * aloft) * one.climbs;
        return { s, x, z, far, running, aloft, lift, y: Math.max(water, one.floor ?? water) + 0.18 + 0.16 * running + lift };
    }
    const sights = [];
    for (let at = -1.5; whole && at < lasts; at += 1.5) {
        const eye = eyeAt({ lay, high, BEAT }, beat + at / spb);
        for (const one of birds) {
            const { x, y, z } = placeOf(one, at, eye.z, eye.x, eye.turn);
            sights.push({ eye, x, y, z, r: one.size });
        }
    }
    return {
        things: herd.things,
        sights,
        rest: () => herd.commit(0),
        run(t, now, camera, plane) {
            const time = still ? 3 : U.uTime.value;
            const at = still ? 1.6 : t;
            herd.u.uIn.value = still ? 1 : ease((t + lead) / 1.2) * (1 - ease((t - lasts + 1) / 1));
            herd.u.uOwn.value = 0.35 + 0.4 * Math.max(U.uNight.value, 0.7 * U.uDusk.value);
            const eye = camera ? camera.position.z : -beat * BEAT + 12;
            const from = lay.path(now) * 0.85 + lay.path(now + 3) * 0.15; // where you look from, and which way (kite-watercolor.js, cameraFollow)
            const toward = (lay.path(now + 4) - from) / 54;
            birds.forEach((one, i) => {
                const { s, x, z, far, running, aloft, lift, y } = placeOf(one, at, eye, from, toward);
                const flap = (s + 0.6) * one.rate * 0.7; // its first beat as its wings are up
                herd.put(i, {
                    x, z, y: y + (lift > 0.3 ? 0.06 * Math.cos(flap * TAU) : 0.02 * Math.sin(time * 1.4 + one.own * 20)), size: one.size * (apart ? 1.05 : 0.82),
                    side: apart ? 1 : sunSide, lean: mix(0.24, 0.12, ease(aloft / 1.5)) * running, frame: beating(flap, running),
                });
                // Each foot slaps the water behind the last.
                const step = Math.floor(s * 5.5 + one.own * 5);
                if (!still && running > 0.5 && aloft < 0.35 && step !== one.stepped && far < 46) {
                    one.stepped = step;
                    const p = [x + (step % 2 ? 0.16 : -0.16), water + 0.06, z + 0.4];
                    for (let q = 0; q < 3; q++) air.throw(DROP, p, [(roll() - 0.5) * 2, 1.2 + roll() * 1.8, 0.4 - roll()], 0.6 + 0.2 * roll(), 0.2, 0.05, 6.5);
                    if (step % 2) air.throw(RIPPLE, p, [0, 0, 0], 2.2, 0.4, 3, 0);
                }
            });
            herd.commit(n);
        },
    };
}

const SILKS = [[0xe4604e, 0xf9ebcf], [0xf1b63f, 0xe4604e], [0x3f8fae, 0xf6efdc], [0xe884a0, 0xfbe6d8], [0x5aa77f, 0xf7e08a], [0x7f74c2, 0xf6c9a2], [0xf0803c, 0xfbe9b8], [0xf6efdf, 0xd8566a]];
/** With the first light they come up out of the valley on every hand, near ones and far, each with its flame. */
export function dawnballoons({ scene, U, keep, phone, still, roll, lay, course, beat, BEAT, UNIT, pace, high, lasts }) {
    const s = new Shapes();
    s.at(0, 0, 0).turned([[0.42, 1.25], [1.05, 1.98], [1.98, 3.3], [2.33, 4.85], [2.1, 5.8], [1.15, 6.68], [0, 6.95]], phone ? 14 : 20);
    s.box(0.62, 0.5, 0.62);
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) s.box(0.03, 0.9, 0.03, { x: x * 0.29, y: 0.45, z: z * 0.29 });
    const geometry = keep(new THREE.InstancedBufferGeometry());
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(s.position, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(s.normal, 3));
    geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(new Float32Array(s.position.length).fill(1), 3));
    const [spot, own, silk, trim] = [[], [], [], []];
    for (let i = 0; i < 34; i++) {
        const [far, off, late, a, k] = [roll(), roll(), roll(), roll(), roll()];
        const depth = 14 + 120 * far ** 1.15;
        const side = i % 2 ? 1 : -1;
        const half = depth * (phone ? 0.25 : 0.72);
        // To the sides, the near ones most: the sky between is the sun's, and the singer's own.
        spot.push(side * (depth < 40 ? mix(half * 0.92, half * 1.25, off) : mix(half * 0.3, half, off)), depth, late * 3.4 + far * 1.2, 0.62 + 0.4 * a);
        own.push(a, off, Math.floor(late * 3), 5 + 9 * (1 - late) * (0.6 + far));
        const two = SILKS[Math.floor(k * SILKS.length)].map(pigment);
        silk.push(...two[0].toArray());
        trim.push(...two[1].toArray());
    }
    for (const [name, data, size] of [['aSpot', spot, 4], ['aOwn', own, 4], ['aSilk', silk, 3], ['aTrim', trim, 3]]) geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(data), size));
    geometry.instanceCount = 34;
    const uniforms = { uT: { value: 0 }, uEye: { value: new THREE.Vector4() }, uMiddle: { value: high * 0.5 } };
    const material = painted({ U, keep }, {
        uniforms,
        head: 'attribute vec4 aSpot, aOwn; attribute vec3 aSilk, aTrim; uniform float uT, uMiddle; uniform vec4 uEye; varying vec3 vSilk, vTrim; varying vec4 vOwn;',
        place: /* glsl */ `vSilk = aSilk; vTrim = aTrim; vOwn = aOwn; float go = uStill > 0.5 ? 0.0 : 1.0, s = max(uT - aSpot.z, 0.0), a = aOwn.x * 6.3 + uTime * 0.05 * go, tip = 0.04 * sin(uTime * 0.7 + aOwn.x * 30.0) * go;
    p.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xz; n.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * n.xz; p.xy = mat2(cos(tip), sin(tip), -sin(tip), cos(tip)) * p.xy;
    float low = uEye.y - 9.0 - min(aSpot.y * 0.6, 12.0 + aSpot.y * 0.12), top = uEye.y - 3.5 + (aOwn.y - 0.35) * 0.62 * (6.0 + aSpot.y * 0.8);
    float up = 1.0 - exp(-s * s * (0.022 + aSpot.y * 0.0003) - s * 0.05);
    w = vec4(uEye.x + aSpot.x + 0.5 * sin(uTime * 0.2 + aOwn.x * 20.0) * go, mix(low, top, up), uEye.z - aSpot.y, 1.0); w.xyz += p * aSpot.w;`,
        look: /* glsl */ `if (vAt.y < 1.1) lit = vec3(0.55, 0.38, 0.27); else {
        float q = atan(vAt.x, vAt.z) / 6.28318 + 0.5, h = (vAt.y - 1.2) / 5.75;
        float mark = vOwn.z < 0.5 ? step(0.5, fract(q * 6.0)) : vOwn.z < 1.5 ? step(0.5, fract(h * 2.6 + 0.1)) : step(0.5, fract(h * 2.2 + abs(fract(q * 8.0) - 0.5) * 0.7));
        lit = mix(vSilk, vTrim, mark) * (1.0 - smoothstep(0.45, 0.5, abs(fract(q * 12.0) - 0.5)) * 0.15); through = 1.0;
        float burn = uStill > 0.5 ? 0.6 : smoothstep(0.1, 0.9, sin(uTime * 0.9 + vOwn.x * 40.0));
        glow = (lit * vec3(1.05, 0.72, 0.42) + vec3(0.1, 0.045, 0.01)) * burn * (1.1 - 0.75 * h) * clamp(0.8 - uDawn * 0.72, 0.08, 1.0); lit *= 0.75 + 0.25 * uDawn; }`,
    });
    const mesh = put(scene, geometry, material, -3.5);
    let floor = null;
    return {
        things: [mesh],
        rest() { floor = null; },
        run(t, now, camera) {
            uniforms.uT.value = still ? 7 : t;
            floor ??= camera.position.y;
            uniforms.uEye.value.set(camera.position.x, camera.position.y, camera.position.z, 0);
            material.uniforms.uIn.value = lasts === Infinity || still ? 1 : 1 - ease((t - lasts + 1.5) / 1.5);
        },
    };
}
