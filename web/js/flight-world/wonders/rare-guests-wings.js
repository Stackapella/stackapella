// Those that fly with you a while (rare-guests.js): an `owl` at night, without a sound, that turns its face to see who sings; an `eagle` over the
// mountains by day, hardly moving a feather; a `hummingbird` that tries your plane's nose, in case it's a flower; and a `ladybug` that has been along all the time.

import * as THREE from 'three';
import { BIRDS, bird, FLAP, GLIDE } from '../life/birds.js';
import { bake, clamp, ease, mix, TAU } from '../life/rig.js';
import { OVER } from '../paint.js';
import { halfWide, painted, pigment, planeIn, put, softly, wholeIn } from './rare-guests-kit.js';

// Broad, blunt and soft: a barn owl. Its face is a pale heart with two dark eyes.
const OWL = {
    ...BIRDS.goose, body: [[-0.34, 0.03, 0.012, 0.1], [-0.26, 0.02, 0.07, 0.1], [-0.08, 0, 0.14, 0.14], [0.1, 0.0, 0.17, 0.165], [0.22, 0.02, 0.15, 0.15], [0.28, 0.03, 0.11, 0.115]],
    neck: 0.03, thick: 0.05, head: 0.001, bill: 0.001, span: 1.12, chord: 0.52, sweep: 0.02, tip: 0.25, up: 0.6, legs: 0.05,
};
function owlAt(ph, pose, yaw = 0) {
    const shape = bird(OWL, ph, pose);
    // Under its wings and its breast, the palest of buffs.
    for (let i = 0; i < 48; i++) if (shape.position[i * 3 + 1] < 0.0) shape.paint[i] = 1.8;
    // Barred across its wings and tail, the bars a darker buff.
    const wings = shape.paint.length - 42;
    for (let i = wings; i < shape.paint.length; i++) { const [row, c] = [Math.floor(((i - wings) % 21) / 3), (i - wings) % 3]; shape.paint[i] = c === 2 ? (row % 2 ? 0.85 : 0.45) : c === 1 ? (row % 2 ? 0.6 : 0.02) : row % 2 ? 0.1 : 0.3; }
    const from = shape.paint.length;
    const lift = shape.position[(5 * 8 + 2) * 3 + 1] - 0.14;
    shape.tube([[0.17, 0.11, 0.12], [0.25, 0.2, 0.21], [0.34, 0.215, 0.235], [0.385, 0.17, 0.19]].map(([f, up, across]) => [f, 0.07 + lift, up, across, 0, 0.12]), 12);
    // The face: a disc in a brown rim, and the ridge between its eyes.
    shape.tube([[0.375, 0.205, 0.225, 0.6], [0.392, 0.182, 0.2, 1.95], [0.4, 0.11, 0.13, 1.98], [0.402, 0.02, 0.02, 1.9]].map(([f, up, across, paint]) => [f, 0.07 + lift, up, across, 0, paint]), 12);
    shape.tube([[0.395, 0.1, 0.006], [0.425, 0.05, 0.014], [0.43, 0.015, 0.012], [0.415, -0.03, 0.005]].map(([f, y, r]) => [f, y + 0.05 + lift, r, r, 0, 1.6]), 5);
    for (const s of [-1, 1]) shape.tube([[0.39, 0.006], [0.41, 0.046], [0.418, 0.038], [0.42, 0.004]].map(([f, r]) => [f, 0.1 + lift, r, r, s * 0.086, 1]), 8);
    for (let i = from; yaw && i < shape.paint.length; i++) {
        const [s, f] = [shape.position[i * 3], -shape.position[i * 3 + 2] - 0.26];
        shape.position[i * 3] = s * Math.cos(yaw) + f * Math.sin(yaw);
        // And lifted as it comes about, for its back's to the sky and you're above it.
        const back = -(f * Math.cos(yaw) - s * Math.sin(yaw));
        const [tip, y] = [0.3 * Math.abs(yaw), shape.position[i * 3 + 1] - lift - 0.07];
        shape.position[i * 3 + 1] = lift + 0.07 + y * Math.cos(tip) + back * Math.sin(tip);
        shape.position[i * 3 + 2] = -0.26 + back * Math.cos(tip) - y * Math.sin(tip);
    }
    return shape;
}
// Its turn is a pose on the way round: the phase of the clip (0 to 1) how far, so both wings and head can be anywhere.
const [LEFT, RIGHT] = [2, 3];
const ABOUT = 2.85;
export const owlClips = () => [(ph) => owlAt(ph, {}), (ph) => owlAt(ph, { beat: 0.07 }), (ph) => owlAt(0, { beat: 0.07 }, -ABOUT * ph), (ph) => owlAt(0, { beat: 0.07 }, ABOUT * ph)];

const EAGLE = {
    ...BIRDS.goose, body: [[-0.44, 0.03, 0.014, 0.11], [-0.34, 0.02, 0.06, 0.09], [-0.12, 0, 0.115, 0.12], [0.08, 0, 0.135, 0.14], [0.24, 0.02, 0.1, 0.1], [0.32, 0.03, 0.07, 0.07]],
    neck: 0.12, thick: 0.058, head: 0.066, bill: 0.07, span: 1.42, chord: 0.46, sweep: 0.05, tip: 0.7, up: 0.5, legs: 0,
};
export function eagleAt(ph, pose) {
    const shape = bird(EAGLE, ph, pose);
    // Golden at the nape, and its hands spread to the tips: five fingers a side.
    for (let i = 48; i < 48 + 36; i++) shape.paint[i] = Math.max(shape.paint[i], 0) || 0;
    const wings = shape.paint.length - 2 * 7 * 3;
    for (const [w, side] of [[0, -1], [1, 1]]) {
        const at = (row, c) => { const i = (wings + w * 21 + row * 3 + c) * 3; return [-shape.position[i + 2], shape.position[i + 1], shape.position[i]]; };
        for (let k = 0; k < 5; k++) {
            const [a, b] = [at(6, 0), at(5, 2)];
            const u = k / 4;
            const base = [0, 1, 2].map((e) => mix(a[e], b[e], u));
            const turn = 0.25 - 0.72 * u;
            const long = 0.34 - 0.06 * Math.abs(u - 0.35);
            const tip = [base[0] + Math.sin(turn) * long, base[1] + 0.09 * (1 - u) + 0.03, base[2] + side * Math.cos(turn) * long];
            shape.sheet([[[base[0] + 0.05, base[1], base[2] - side * 0.05, 0.8], [base[0] - 0.05, base[1], base[2] - side * 0.05, 0.8]], [[tip[0] + 0.012, tip[1], tip[2], 1], [tip[0] - 0.02, tip[1], tip[2], 1]]]);
        }
    }
    return shape;
}
export const eagleClips = () => [(ph) => eagleAt(ph, {}), (ph) => eagleAt(ph, { beat: 0.05 })];

/** What flies beside you: comes in from its side, keeps by you as you rise and fall a moment behind, and goes. `pose` says what it does at `t`. */
function beside({ U, still, lay, BEAT, lead, lasts }, { side, out, ahead, up, from, slow, leave, wide }) {
    const own = { y: null, v: 0 };
    let was = null;
    return (t, now, plane, dt, camera) => {
        const come = still ? 1 : ease((t + lead) / Math.min(3.2, lead + 1.4));
        const go = still ? 0 : Math.max(0, t - (lasts - leave.long));
        const want = plane.y + up;
        if (own.y === null || still) own.y = want;
        const e = Math.exp(-slow * dt);
        const c = own.v + slow * (own.y - want);
        const y0 = own.y - want;
        own.y = want + (y0 + c * dt) * e;
        own.v = (own.v - slow * c * dt) * e;
        const time = still ? 0 : U.uTime.value;
        const d = ahead + (1 - come) * from[2] + leave.on * go * go;
        const line = lay.path(now + d / BEAT) + side * (out + (1 - come) * from[0] + leave.out * go * go) + 0.18 * Math.sin(time * 0.8);
        const y = own.y + (1 - come) * from[1] + leave.up * go * go - (leave.dip ?? 0) * Math.sin(Math.min(1, go / 1.1) * Math.PI) + 0.12 * Math.sin(time * 1.15);
        const x = mix(line, wholeIn(camera, line, y, plane.z - d, wide), come * (1 - ease(go / 1.2))); // whole in the picture while it's with you, whichever way the valley bends
        const at = { x, y, z: plane.z - d, come, go, vx: 0, vy: 0, seen: Math.atan2(y - camera.position.y, camera.position.z - plane.z + d) }; // `seen`: how far above the eye, so its back is always turned to us a little
        if (was && dt > 0) { at.vx = mix(was.vx, clamp((x - was.x) / dt, -5, 5), 1 - Math.exp(-5 * dt)); at.vy = mix(was.vy, clamp((y - was.y) / dt, -5, 5), 1 - Math.exp(-5 * dt)); }
        was = at;
        return at;
    };
}

export function owl(on) {
    const { scene, U, keep, phone, still, roll, beat, lead, lasts, spb } = on;
    const side = roll() < 0.5 ? -1 : 1;
    const size = phone ? 2 : 2.4;
    const herd = bake(U, owlClips(), { keep, pale: 1, glow: 0.78 }).herd(scene, 1, { shadow: false, order: 6 });
    const { wash } = softly(herd, { keep });
    herd.dress(0, pigment(0xfff3d6), pigment(0xa07a58));
    const fly = beside(on, { side, out: phone ? 3.7 : 4.8, ahead: phone ? 8.5 : 5.5, up: -1.5, wide: size * 1.3, from: [4, 1.6, 3], slow: 2.4, leave: { long: 2.1, out: 1.6, up: 0.75, on: 1.1, dip: 0.3 } });
    let gone = 0;
    return {
        things: [herd.mesh],
        rest: () => herd.commit(0),
        run(t, now, camera, plane, dt) {
            if (!plane) return;
            const at = fly(t, now, plane, dt, camera);
            wash.value = still ? 1 : ease((t + lead) / 0.5) * (1 - ease((t - lasts + 0.6) / 0.6));
            // Two slow beats, then a long glide; again as it goes.
            const beats = still ? 0 : Math.max(1 - ease((t + 0.6) / 0.5), ease((t - 3.1) / 0.3) * (1 - ease((t - 4.1) / 0.4)), ease(at.go / 0.3) * (1 - ease((at.go - 1) / 0.5)));
            gone += dt * mix(0.7, 1.5, beats);
            // It looks at you: the head comes round first, the rest of it never stirs.
            const look = still ? 1 : ease((t - 0.15) / 0.65) * (1 - ease((t - 2.7) / 0.45)) + 0;
            const turning = look > 0.002 && beats < 0.02;
            herd.put(0, {
                x: at.x, y: at.y, z: at.z, size, heading: -at.vx * 0.12, pitch: 0.62 + at.seen + clamp(at.vy * 0.07, -0.35, 0.4), roll: clamp(-at.vx * 0.26, -0.9, 0.9) - side * 0.12,
                clip: turning ? (side > 0 ? LEFT : RIGHT) : GLIDE, phase: turning ? look * (23 / 24) : gone, other: FLAP, over: turning ? 0 : beats,
            });
            herd.commit(1);
        },
    };
}

export function eagle(on) {
    const { scene, U, keep, phone, still, roll, lead, lasts } = on;
    const side = roll() < 0.5 ? -1 : 1;
    const herd = bake(U, eagleClips(), { keep, glow: 0.3 }).herd(scene, 1, { shadow: false, order: 6 });
    const { wash } = softly(herd, { keep });
    herd.dress(0, pigment(0xb07a44), pigment(0x4a3022));
    const fly = beside(on, { side, out: phone ? 3.8 : 4.6, ahead: phone ? 10 : 6, up: 1, wide: phone ? 1.9 : 2.6, from: [5, 4, 5], slow: 1.7, leave: { long: 2.6, out: 0.9, up: 0.95, on: 1.5, dip: 0.2 } });
    let gone = 0;
    return {
        things: [herd.mesh],
        rest: () => herd.commit(0),
        run(t, now, camera, plane, dt) {
            if (!plane) return;
            const at = fly(t, now, plane, dt, camera);
            wash.value = still ? 1 : ease((t + lead) / 0.4) * (1 - ease((t - lasts + 0.6) / 0.6));
            const beats = still ? 0 : ease((t - 2.6) / 0.3) * (1 - ease((t - 4.2) / 0.5));
            gone += dt * mix(0.35, 1.35, beats);
            // It tips over to look down its wing, and rights itself: all its steering's in that.
            const tip = still ? 0.35 : 0.3 + 0.35 * Math.sin((t + 1) * 0.9) + 0.7 * ease(at.go / 1.2);
            herd.put(0, { x: at.x, y: at.y, z: at.z, size: phone ? 1.2 : 1.6, heading: -at.vx * 0.1 - side * 0.2, pitch: 0.7 + at.seen + clamp(at.vy * 0.06, -0.3, 0.35), roll: -side * tip - clamp(at.vx * 0.1, -0.4, 0.4), clip: GLIDE, phase: gone, other: FLAP, over: beats });
            herd.commit(1);
        },
    };
}

const HUMMER = {
    ...BIRDS.goose, body: [[-0.56, -0.16, 0.01, 0.05], [-0.38, -0.09, 0.045, 0.06], [-0.14, -0.01, 0.1, 0.095], [0.06, 0.04, 0.115, 0.108], [0.2, 0.1, 0.09, 0.085], [0.28, 0.14, 0.062, 0.06]],
    neck: 0.06, thick: 0.066, head: 0.092, bill: 0.6, span: 0.6, chord: 0.2, sweep: 0.3, tip: 0, up: 0.95, legs: 0,
};
/** Its wings are too quick to see: each is the whole of its beat at once, a pale fan. */
function hummerAt(ph) {
    const shape = bird(HUMMER, 0, { beat: 0, swim: 0.12 });
    // A throat that takes the light, and a pale breast.
    for (let i = 0; i < 48; i++) if (shape.position[i * 3 + 1] < -0.02) shape.paint[i] = 1.9;
    for (let i = 48; i < 84; i++) if (Math.sin((((i - 48) % 6) / 6) * TAU) < 0.1) shape.paint[i] = 1;
    const wings = shape.paint.length - 42;
    // The tail belongs at the end of so bent a body, not up on a goose's back.
    for (let i = 84; i < wings; i++) if (shape.position[i * 3 + 2] > 0.39 && shape.position[i * 3 + 1] > 0) shape.position[i * 3 + 1] -= 0.15 + (shape.position[i * 3 + 2] - 0.4) * 0.35;
    for (let i = wings; i < shape.paint.length; i++) {
        const [side, row, c] = [i - wings < 21 ? -1 : 1, Math.floor(((i - wings) % 21) / 3), (i - wings) % 3];
        const a = mix(-0.7, 1.15, row / 6) + 0.1 * Math.sin(ph * TAU);
        const r = [0.03, 0.4, 0.74][c] * (1 - 0.16 * Math.abs(row / 3 - 1));
        shape.position.splice(i * 3, 3, side * (0.06 + r * Math.cos(a)), 0.09 + r * Math.sin(a), -(0.12 - 0.16 * r));
        shape.paint[i] = 3 + c / 2;
    }
    return shape;
}
export const hummerClips = () => [hummerAt];

export function hummingbird({ scene, U, keep, phone, still, roll, beat, spb, lead, lasts }) {
    const find = planeIn(scene);
    const herd = bake(U, hummerClips(), { keep, pale: 0.6, glow: 0.2 }).herd(scene, 1, { shadow: false, order: 7.1 });
    const { wash } = softly(herd, { keep });
    const own = herd.mesh.material;
    herd.mesh.material = keep(new THREE.ShaderMaterial({
        ...OVER, side: THREE.DoubleSide, uniforms: own.uniforms, vertexShader: own.vertexShader,
        fragmentShader: own.fragmentShader.replace('gl_FragColor = vec4(inAir(c, vWorld, vDist), 1.0);', `float fan = vPaint - 3.0;
    if (fan < -0.5) { gl_FragColor = vec4(inAir(c, vWorld, vDist), 1.0); return; }
    // A brush drawn once round, nearly dry.
    float dry = nz(vec2(atan(vOwn.y - 0.09, abs(vOwn.x)) * 1.6, fan * 0.3)).g;
    gl_FragColor = vec4(mix(vec3(0.93, 0.95, 0.97), vec3(0.36, 0.47, 0.58), 0.45 + 0.45 * dry) * mix(uFill, uLightColor, 0.7), smoothstep(0.0, 0.2, fan) * (1.0 - smoothstep(0.8, 1.0, fan)) * (0.42 + 0.38 * dry));`),
    }));
    herd.dress(0, pigment(0x12806a), pigment(0xe0304a));
    const size = phone ? 0.92 : 0.85;
    const side = roll() < 0.5 ? -1 : 1;
    const nose = new THREE.Vector3();
    const [near, off] = [1.35, lasts - 1.7]; // seconds: it's at the nose, and off again
    const SIPS = [1.08, 0.12, 0.02];
    // Where it hangs in the air, about the plane, and when: darts, each with a stop at its end.
    const STOPS = [[-lead, 3.8, 0.6, -2], [-lead + 0.55, 2.2, 1.15, -0.8], [-0.5, 2.2, 1.15, -0.8], [-0.15, 2.1, 0.35, -0.2], [0.9, 2.1, 0.35, -0.2], [near, ...SIPS]];
    const lift = [[off, ...SIPS], [off + 0.35, 1.7, 0.45, 0.1], [off + 0.75, 1.7, 0.45, 0.1], [off + 1.05, 1.5, 1.5, 0.4], [off + 1.35, 1.5, 1.5, 0.4], [off + 1.9, 5.5, 3.9, -5]]; // backward first: only they can
    const along = (list, t) => {
        let i = 0;
        while (i < list.length - 2 && t > list[i + 1][0]) i++;
        const [a, b] = [list[i], list[i + 1]];
        const u = clamp((t - a[0]) / (b[0] - a[0]));
        const k = 1 - (1 - ease(u)) ** 1.6;
        return [1, 2, 3].map((e) => mix(a[e], b[e], k));
    };
    return {
        things: [herd.mesh],
        rest: () => herd.commit(0),
        run(t, now, camera, plane, dt) {
            const mesh = plane && find(plane);
            if (!mesh) return;
            nose.set(0, 0.03, -0.74).applyMatrix4(mesh.matrixWorld.compose(mesh.position, mesh.quaternion, mesh.scale));
            const list = t < (near + off) / 2 ? STOPS : lift;
            const [ox, oy, oz] = still ? SIPS : along(list, t);
            const before = still ? SIPS : along(list, t - 0.04);
            const vx = ((ox - before[0]) / 0.04) * side;
            const time = still ? 0 : U.uTime.value;
            wash.value = still ? 1 : ease((t + lead) / 0.25) * (1 - ease((t - lasts + 0.25) / 0.25));
            // At the nose it's side on, its bill to the paper: is it a flower? It tries it again, and again.
            const at = still ? 1 : ease((t - near + 0.5) / 0.5) * (1 - ease((t - off) / 0.3));
            const sip = at * 0.1 * Math.sin(time * 2.6);
            herd.put(0, {
                x: nose.x + (ox + sip) * side + 0.04 * Math.sin(time * 5.1), y: nose.y + oy + 0.05 * Math.sin(time * 6.3), z: nose.z + oz,
                heading: side * mix(0.95, 1.42, at), size, pitch: mix(0.7, 0.3, at) + 0.08 * Math.sin(time * 2.6 + 1) * at - clamp(Math.abs(vx) * 0.05, 0, 0.5), roll: clamp(-vx * 0.1, -0.7, 0.7), clip: 0, phase: time * 1.7,
            });
            herd.commit(1);
        },
    };
}

/** A ladybug on the wing. It has walked all over it; and on the last note its back opens, and it's away past you. */
export function ladybug({ scene, U, keep, phone, still, roll, lead, lasts }) {
    const find = planeIn(scene);
    const side = roll() < 0.5 ? -1 : 1;
    // One shape: 0 body and head, 1 and 2 its red covers, 3 and 4 the wings under them.
    const [position, color, part] = [[], [], []];
    const red = pigment(0xd8321f);
    const dark = pigment(0x2a1c1e);
    const pale = pigment(0xfff4e6);
    const dome = (from, to, r, lift, which, paint) => {
        const n = 10;
        const m = 5;
        const at = (i, j) => { const a = mix(from, to, i / n); const e = (j / m) * Math.PI / 2; return [Math.cos(a) * Math.cos(e) * r[0], Math.sin(e) * r[1] + lift, -Math.sin(a) * Math.cos(e) * r[2]]; };
        for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) for (const [p, q] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const v = at(i + p, j + q); position.push(...v); part.push(which); color.push(...paint(v).toArray()); }
    };
    dome(0, TAU, [0.42, 0.24, 0.5], 0, 0, () => dark);
    const [hx, hz] = [0, -0.46];
    const at = position.length / 3;
    dome(0, TAU, [0.27, 0.22, 0.2], 0, 0, (v) => (Math.abs(v[0]) > 0.13 && v[1] > 0.05 && v[2] < 0.05 ? pale : dark));
    for (let i = at; i < position.length / 3; i++) { position[i * 3] += hx; position[i * 3 + 2] += hz; }
    for (const s of [-1, 1]) dome(s > 0 ? -Math.PI / 2 : Math.PI / 2, s > 0 ? Math.PI / 2 : Math.PI * 1.5, [0.5, 0.36, 0.55], 0.01, s > 0 ? 1 : 2, () => red);
    for (const s of [-1, 1]) for (const [a, b, c] of [[[0, 0], [0.5, -0.12], [1.05, 0.25]], [[0, 0], [1.05, 0.25], [0.62, 0.6]], [[0, 0], [0.62, 0.6], [0.1, 0.42]]]) for (const [x, z] of [a, b, c]) { position.push(s * x, 0.2, z); part.push(s > 0 ? 3 : 4); color.push(0.94, 0.9, 0.82); }
    const geometry = keep(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(color, 3));
    geometry.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
    geometry.computeVertexNormals();
    const open = { value: 0 };
    const beatOf = { value: 0 };
    const material = painted({ U, keep }, {
        uniforms: { uOpen: open, uBeat: beatOf },
        head: 'attribute float aPart; uniform float uOpen, uBeat; varying float vPart;',
        place: `vPart = aPart;
    if (aPart > 0.5 && aPart < 2.5) { float s = aPart < 1.5 ? 1.0 : -1.0, a = uOpen * 1.15; p.z += 0.42; float x = p.x * cos(a) - s * p.z * sin(a), z = s * p.x * sin(a) + p.z * cos(a); p = vec3(x, p.y + uOpen * 0.26, z - 0.42); p.y += uOpen * abs(p.x) * 0.55; }
    if (aPart > 2.5) { float s = aPart < 3.5 ? 1.0 : -1.0; p.x *= uOpen; p.z = mix(0.0, p.z, uOpen); p.y += uOpen * abs(p.x) * uBeat * 0.75; }
    w = modelMatrix * vec4(p, 1.0); n = mat3(modelMatrix) * n;`,
        look: `if (vPart > 0.5 && vPart < 2.5) { vec2 q = vec2(abs(vAt.x), vAt.z); float d = min(min(length(q - vec2(0.24, -0.16)) - 0.105, length(q - vec2(0.3, 0.2)) - 0.09), length(q - vec2(0.0, -0.34)) - 0.12); lit = mix(vec3(0.13, 0.08, 0.09), lit, smoothstep(-0.012, 0.012, d)); lit = mix(vec3(0.2, 0.08, 0.08), lit, smoothstep(0.004, 0.022, q.x + uOpen)); lit += vec3(0.5) * smoothstep(0.13, 0.05, length(vAt.xz - vec2(-0.15, -0.12))) * smoothstep(0.012, 0.03, d); }
    glow = lit * (0.2 + 0.42 * uNight);
    if (vPart > 2.5) { a = 0.55; through = 1.0; }`,
        over: false,
    });
    material.transparent = true;
    const mesh = put(scene, geometry, material, 7.2);
    const on = new THREE.Vector3();
    const turn = new THREE.Quaternion();
    const flat = new THREE.Quaternion();
    const euler = new THREE.Euler();
    let took = null;
    const size = phone ? 0.33 : 0.32;
    return {
        things: [mesh],
        rest() { took = null; },
        run(t, now, camera, plane) {
            const own = plane && find(plane);
            if (!own) return;
            own.updateMatrixWorld();
            const time = still ? 0 : t;
            material.uniforms.uIn.value = still ? 1 : ease((t + lead) / 0.8);
            // It walks: a step, a stop, out along the wing and round again toward its tip.
            const walk = clamp((time + lead) / (lead - 0.9));
            const gait = walk + 0.03 * Math.sin(walk * 40);
            const wx = side * mix(0.13, 0.31, ease(gait));
            const wz = mix(0.3, 0.02, gait) + 0.05 * Math.sin(gait * 9);
            const wy = 0.02 + Math.abs(wx) * 0.13 + 0.012;
            on.set(wx, wy, wz).applyMatrix4(own.matrixWorld);
            flat.setFromEuler(euler.set(0, -side * (0.5 + 0.45 * Math.sin(gait * 14)), side * 0.13));
            turn.copy(own.quaternion).multiply(flat);
            const go = still ? 0 : Math.max(0, t - 0.25);
            open.value = still ? 0 : ease((t + 0.25) / 0.4);
            beatOf.value = Math.sin(t * 58) * 0.9;
            if (go > 0) {
                // Off, up in a little loop, toward you and out past your ear.
                took ??= [on.x - plane.x, on.y - plane.y, on.z - plane.z];
                const g = go;
                on.set(plane.x + took[0] + side * (0.75 * Math.sin(g * 2.2) + 0.28 * g * g), plane.y + took[1] + 0.9 * g + 0.22 * g * g * Math.sin(g * 3 + 0.6), plane.z + took[2] + 0.35 * g + 1.05 * g ** 2.3);
                turn.setFromEuler(euler.set(0.5, side * (0.4 + g * 1.5), -side * 0.5 * Math.sin(g * 4)));
            }
            mesh.position.copy(on);
            mesh.quaternion.copy(turn);
            mesh.scale.setScalar(size);
        },
    };
}
