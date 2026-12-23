// The grand ones (rare-guests.js), once in a hundred flights: they fill the picture. `swanlake`: a whole lake of swans goes up before you, each doubled
// in the water. `hillside`: every deer on the hills lifts its head at once. `mistwhale`: the river's own mist gathers itself into a whale, and swims
// up out of the valley over you. `dawnballoons`: with the new sun, balloons rise all round you.

import * as THREE from 'three';
import { Shapes } from '../build.js';
import { BEASTS, beast } from '../life/beasts.js';
import { FLAP, SWIM } from '../life/birds.js';
import { bake, TAU } from '../life/rig.js';
import { DROP, RIPPLE, SMOKE } from '../life/spray.js';
import { whale } from '../life/whale.js';
import { OVER } from '../paint.js';
import { clamp, ease, halfWide, imageOf, levelAt, mix, painted, pigment, put, softly } from './rare-guests-kit.js';
import { SWAN_GRAY, swanClips } from './rare-guests-water.js';

export function swanlake({ scene, U, keep, phone, still, roll, lay, beat, BEAT, pace, sunSide, taken, air, lead, lasts }) {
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
    const herd = bake(U, swanClips(), { keep, pale: 0.9 }).herd(scene, n, { shadow: false });
    const { wash, glow } = softly(herd, { keep, bill: true });
    const water = lay.water(beat + 6);
    const image = imageOf(herd, water, { scene, U, keep, strong: 0.36 });
    birds.forEach((one, i) => { herd.dress(i, pigment(0xfffdf8), pigment(SWAN_GRAY)); taken(one.x, -one.z / BEAT, 1); });
    // Which way they're all bound: off the water toward the light, and then, all of them together, round and away up the valley.
    const bound = (t, a) => sunSide * (0.72 * ease(a / 1.7) - 0.5 * ease((t - 4.2) / 2.2));
    return {
        things: [herd.mesh, image],
        rest: () => herd.commit(0),
        run(t, now, camera, plane) {
            const time = still ? 3 : U.uTime.value;
            const at = still ? 1.6 : t;
            wash.value = still ? 1 : ease((t + lead) / 1.2) * (1 - ease((t - lasts + 1) / 1));
            glow.value = 0.16 + 0.34 * Math.max(U.uNight.value, 0.7 * U.uDusk.value);
            const eye = camera ? camera.position.z : -beat * BEAT + 12;
            birds.forEach((one, i) => {
                const s = at - one.leave;
                const running = ease((s + 1.1) / 0.5); // a swan runs a long way over the water before it's up
                const aloft = Math.max(0, s);
                const run = Math.max(0, s + 1.1);
                const z = one.z - pace * (0.95 + 0.3 * one.other) * (run < 1 ? (run * run) / 2 : run - 0.5);
                const far = Math.max(8, eye - z);
                const b = -z / BEAT;
                // From wherever it sat into one loose line; the near ones part for the plane, as birds do.
                const line = lay.path(b) + sunSide * halfWide(phone, far) * (mix(0.05, 0.8, clamp((one.ahead - 12) / 62)) + 0.24 * (one.other - 0.5));
                const x = mix(one.x, line, ease(aloft / 5) * clamp((far - 16) / 14)) + one.side * 0.14 * aloft ** 1.6 * clamp((34 - far) / 14);
                const lift = (0.75 * aloft * ease(aloft / 0.9) + 0.33 * aloft * aloft) * one.climbs;
                const own = (one.own - 0.5) * 0.7;
                const turn = bound(at, aloft) + own * running;
                const bank = (bound(at + 0.3, aloft + 0.3) - bound(at - 0.3, Math.max(0, aloft - 0.3))) * 1.5;
                const flap = time * one.rate + one.other * 7;
                herd.put(i, {
                    x, z, y: Math.max(water, one.floor ?? water) + 0.18 + 0.16 * running + lift + (lift > 0.3 ? 0.06 * Math.cos(flap * TAU) : 0.02 * Math.sin(time * 1.4 + one.own * 20)), size: one.size,
                    heading: -turn + (1 - running) * (one.own - 0.5) * 2.6, pitch: mix(0.32, 0.14, ease(aloft / 1.5)) * running, roll: clamp(-bank, -0.6, 0.6) + own * 0.2,
                    clip: running < 1 ? SWIM : 3, phase: running > 0 ? flap : time * 0.1 + one.own, other: running < 1 ? 3 : FLAP, over: running < 1 ? running : clamp(aloft * 1.2), ground: water,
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

const HIND = { ...BEASTS.deer, antlers: false };
/** Its head and neck brought round by `yaw`, the head the most. */
function looking(ph, pose, yaw) {
    const shape = beast(HIND, ph, pose);
    if (!yaw) return shape;
    const { from, to, root, at } = shape.crown;
    const long = Math.hypot(at[0] - root[0], at[1] - root[1]);
    for (let i = from; i < to; i++) {
        const [s, y, b] = [shape.position[i * 3], shape.position[i * 3 + 1], -shape.position[i * 3 + 2]];
        const a = yaw * clamp(Math.hypot(b - root[0], y - root[1]) / long) ** 1.5;
        shape.position[i * 3] = s * Math.cos(a) + (b - root[0]) * Math.sin(a);
        shape.position[i * 3 + 2] = -(root[0] + (b - root[0]) * Math.cos(a) - s * Math.sin(a));
    }
    return shape;
}
export const hindClips = () => [
    (ph) => looking(ph, { gait: 0, head: -0.93 + 0.04 * Math.sin(ph * TAU), chew: 1 }, 0), (ph) => looking(ph, { gait: 0, head: 1 }, 0), (ph) => looking(ph, { gait: 0, head: 1 }, -1.2), (ph) => looking(ph, { gait: 0, head: 1 }, 1.2),
];

export function hillside({ scene, U, keep, phone, still, roll, lay, beat, BEAT, pace, taken, clear, lead, lasts, world }) {
    const want = phone ? 40 : 64;
    const herdOf = [];
    for (let i = 0; i < 1500 && herdOf.length < 64; i++) {
        const [far, off, hand, a, c] = [roll(), roll(), roll(), roll(), roll()];
        const ahead = 10 + (lasts * pace + 20) * far ** 1.15;
        const b = beat + ahead / BEAT;
        const side = hand < 0.5 ? -1 : 1;
        const x = lay.path(b) + side * (2.2 + off * (3 + ahead * (phone ? 0.24 : 0.5)));
        if (lay.shore(x, b) < 0.7 || clear(x, b, 1) || lay.stone(x, b, 1.4) || herdOf.some((one) => Math.hypot(one.x - x, (one.b - b) * BEAT) < 1.7) || !levelAt(lay, x, b, BEAT)) continue;
        herdOf.push({ x, b, y: lay.height(x, b), ahead, heading: -side * (0.4 + 1.9 * a) + (c - 0.5), own: c, size: c < 0.16 ? 1.25 : 1.9 + 0.4 * a });
    }
    herdOf.length = Math.min(herdOf.length, want);
    const n = herdOf.length;
    if (!n) return { things: [], run() {} };
    const before = scene.children.length;
    const herd = bake(U, hindClips(), { keep, pale: 0.5 }).herd(scene, n);
    const { wash, glow } = softly(herd, { keep });
    const coats = world === 'winter' ? [0x8a6a52, 0x9b7b60, 0x7a5a46] : [0xd8955a, 0xc98550, 0xe3a76c, 0xbf7c48];
    herdOf.forEach((one, i) => { herd.dress(i, pigment(coats[Math.floor(one.own * 40) % coats.length]), pigment(0x4a2f24)); taken(one.x, one.b, 1.5); });
    return {
        things: scene.children.slice(before),
        rest: () => herd.commit(0),
        run(t, now, camera, plane) {
            const time = still ? 0 : U.uTime.value;
            wash.value = still ? 1 : ease((t + lead) / 1.4) * (1 - ease((t - lasts + 0.9) / 0.9));
            glow.value = 0.5 + 0.12 * Math.max(U.uNight.value, U.uDusk.value);
            herdOf.forEach((one, i) => {
                // All at once, but for a breath between the near ones and the far.
                const up = ease((t + 0.12 - one.ahead * 0.006 - one.own * 0.22) / 0.42);
                const to = plane ? Math.atan2(-(plane.x - one.x), -(plane.z + one.b * BEAT)) : 0;
                const off = Math.atan2(Math.sin(to - one.heading), Math.cos(to - one.heading));
                const turned = clamp(Math.abs(off) / 1.2) * ease((t - 0.35 - one.own * 0.4) / 0.7);
                const at = { x: one.x, y: one.y, z: -one.b * BEAT, heading: one.heading, size: one.size, phase: time * 0.13 + one.own * 7, shade: wash.value };
                herd.put(i, up < 1 ? { ...at, clip: 0, other: 1, over: up } : { ...at, clip: 1, other: off < 0 ? 3 : 2, over: turned });
            });
            herd.commit(n);
        },
    };
}

/** Swimming, not leaping: the bend runs to its tail, its arms hang and trail. The whale of stars (rare-sky-deep.js) is its cousin: the same slow beat, one breath on the note, the same small kind eye. */
function swims(ph) {
    const shape = whale({ bend: 0.22 + 0.2 * Math.sin(ph * TAU), arms: -0.95 + 0.2 * Math.sin(ph * TAU - 0.9), tail: 0.42 * Math.sin(ph * TAU - 1.3) });
    // Its limbs told from its skin: each arm 4 at its root to 5 at its tip, its fin and its flukes 3. The mist's own shader reads it.
    const skin = 10 * 12;
    for (let i = skin; i < shape.paint.length; i++) { const k = (i - skin - 4) % 27; shape.paint[i] = i < skin + 4 || k >= 15 ? 3 : 4 + Math.floor(k / 3) / 4; }
    return shape;
}
export const mistClips = () => [swims];

/** A whale of mist: it gathers beyond the land on the side away from the sun, draws slowly into the picture as it rises, breathes once, and thins away to air as it goes on with you. */
export function mistwhale({ scene, U, keep, phone, still, roll, lay, beat, BEAT, pace, high, sunSide, air, lead, lasts }) {
    const herd = bake(U, mistClips(), { keep }).herd(scene, 1, { shadow: false, order: -4.2 });
    const own = herd.mesh.material;
    const uIn = { value: 0 };
    const side = -sunSide || 1;
    const head = own.fragmentShader.slice(0, own.fragmentShader.indexOf('void main() {'));
    herd.mesh.material = keep(new THREE.ShaderMaterial({
        ...OVER, depthWrite: true, side: THREE.DoubleSide, uniforms: { ...own.uniforms, uIn }, vertexShader: own.vertexShader,
        fragmentShader: `uniform float uIn;\n${head}
void main() {
    float limb = step(2.5, vPaint); if (!gl_FrontFacing && limb < 0.5) discard; // its body has one skin; its arms and its flukes are seen from both sides
    vec3 n = normalize(vNormal), v = normalize(cameraPosition - vWorld); if (dot(n, v) < 0.0) n = -n; float face = dot(n, v);
    face = mix(face, 0.55 + 0.45 * face, limb);
    // It's cloud: soft at its edges, torn where it's thin, the light in its back and the evening under it.
    vec4 m = nz(vOwn.zy * vec2(0.1, 0.2) + vOwn.x * 0.1 + vec2(uTime * 0.003, 0.0)), f = nz(vOwn.zy * vec2(0.34, 0.6) - vOwn.x * 0.25 - vec2(uTime * 0.005, 0.0));
    float body = m.r * 0.55 + f.g * 0.45, thick = smoothstep(0.02, 0.62, face + (body - 0.5) * 0.9);
    float comes = smoothstep(0.0, 0.3, uIn * 1.35 - 0.2 - 0.55 * (0.5 - vOwn.z) * 0.6 + (body - 0.5) * 0.5);
    float wisp = smoothstep(0.38, 0.66, nz(vOwn.zy * vec2(0.12, 0.7) + vec2(uTime * 0.008, vOwn.x * 0.2)).b), tailward = smoothstep(-0.05, 0.5, vOwn.z);
    float a = thick * comes * (0.88 + 0.1 * smoothstep(0.4, 0.62, m.g)) * mix(1.0, 0.45 + 0.55 * wisp, tailward * 0.7); if (vPaint > 3.5) a *= smoothstep(4.02, 4.4, vPaint) * 0.9; if (a < 0.015) discard;
    float lit = smoothstep(-0.35, 0.75, dot(n, uLight) * 0.55 + n.y * 0.55 + (m.b - 0.5) * 0.5 + (f.r - 0.5) * 0.1);
    vec3 c = mix(mix(uCloudShade * vec3(0.84, 0.84, 0.92), uCloudLit, 0.12), mix(uCloudLit, vec3(1.0), 0.35 * (1.0 - uNight)), smoothstep(-0.05, 0.72, lit));
    c = mix(c, uGlow, (0.65 * uDusk * (1.0 - uNight) + 0.2) * pow(1.0 - face, 1.4));
    c += vec3(0.26, 0.33, 0.5) * uNight * (0.3 + 0.7 * lit);
    // The light all along its edge, warm by the sun and pale by the moon.
    float edge = pow(1.0 - face, 2.6) * smoothstep(-0.5, 0.4, n.y + 0.4 * dot(n, uLight)) * (1.0 - limb * 0.6); c = mix(c, mix(vec3(1.0, 0.95, 0.84), vec3(0.8, 0.88, 1.0), uNight), 0.75 * edge); a = mix(a, max(a, comes * 0.8), edge);
    float belly = smoothstep(1.0, 1.9, vPaint) * (1.0 - 0.5 * limb); c = mix(c, mix(uCloudLit, vec3(1.0), 0.45), belly * 0.55);
    c *= 1.0 - 0.13 * belly * (1.0 - limb) * smoothstep(0.55, 0.95, abs(fract(vOwn.x * 46.0) - 0.5) * 2.0); // the long pleats of its throat
    vec2 e = vOwn.zy - vec2(-0.35, -0.014); float eye = (1.0 - smoothstep(0.0095, 0.0135, length(e * vec2(1.0, 1.2)))) * step(0.03, abs(vOwn.x));
    c = mix(c, uCloudShade * 0.22, eye); a = mix(a, comes, eye); c = mix(c, vec3(1.0, 0.97, 0.9), eye * (1.0 - smoothstep(0.003, 0.0045, length(e - vec2(-0.003, 0.004))))); // small and dark and kind
    gl_FragColor = vec4(inAir(c, vWorld, vDist * 0.35), a);
}`,
    }));
    const long = phone ? 27 : 38;
    herd.dress(0, pigment(0x000000), pigment(0x000000)); // its paint is all its own: `vOwn` is then its plain place on the whale
    const water = lay.water(beat + 6);
    let puffs = 0;
    return {
        things: [herd.mesh],
        rest() { puffs = 0; herd.commit(0); },
        run(t, now) {
            const time = still ? 0 : U.uTime.value;
            const u = clamp((t + lead) / (lead + lasts));
            uIn.value = still ? 1 : ease((t + lead) / 2.6) * (1 - ease((t - lasts + 2.2) / 2.2));
            // It lies along the valley on the side away from the sun, half behind the land and most of it out of the picture; draws slowly in as it
            // rises, bends round and goes your way. Never as near the middle as your rings.
            const far = phone ? mix(80, 66, u) : 70;
            const b = now + (far - 12) / BEAT;
            const wide = halfWide(phone, far);
            const slow = ease(u * 1.15) * 0.6 + 0.4 * u;
            const x = lay.path(now + 12 / BEAT) + side * mix(wide * 1.2, wide * (phone ? 0.42 : 0.4), slow);
            const y = Math.max(water, 0) + mix(-1, high * 0.4 + 16, ease(u * 1.8)) + 0.5 * Math.sin(time * 0.6);
            const bend = mix(1.25, 0.72, ease((u - 0.35) / 0.65)); // its head toward the way at first, then on with you
            herd.put(0, { x, y, z: -b * BEAT, heading: side * bend, size: long, pitch: mix(0.34, 0.1, ease(u)) + 0.05 * Math.sin(time * 0.8), roll: side * mix(0.16, -0.12, u), clip: 0, phase: still ? 0.2 : (time * 1.25) / TAU, ground: 0 });
            // It breathes once, on your note: up, and over, and gone.
            while (!still && puffs < 24 && t > puffs * 0.035 && t < 2) {
                puffs += 1;
                const [h, up] = [side * bend, mix(0.34, 0.1, ease(u))];
                const from = [x - Math.sin(h) * long * 0.34, y + long * (0.11 + 0.34 * up), -b * BEAT - Math.cos(h) * long * 0.34];
                air.throw(SMOKE, from, [(roll() - 0.5) * 4 + side * 1.2, 9 + 6 * roll(), (roll() - 0.5) * 2], 3 + 1.4 * roll(), 1.8, 6 + 3.5 * roll(), -0.3, 0.95);
            }
            herd.commit(1);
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
