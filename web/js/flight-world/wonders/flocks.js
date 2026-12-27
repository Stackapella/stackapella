// Things in their thousands (docs/fly-worlds-plan.md): starlings, butterflies, blossom on the wind, fireflies. Each is one draw of points
// whose every place is worked out on the graphics chip from the time since it began, so ten thousand wings cost no more to move
// than ten. `t` counts the seconds since a wonder's note, below zero before it.

import * as THREE from 'three';
import { LAND } from '../life/landmap.js';
import { OUT_OF_WORDS, OVER, PAINT, pigment } from '../paint.js';

/** Points with four numbers of their own each, and `more` attributes. */
function cloud(scene, U, { own, more = {}, uniforms = {}, vertex, fragment, keep, order = 2, light = false, depth = true }) {
    const geometry = keep(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array((own.length / 4) * 3), 3));
    geometry.setAttribute('aOwn', new THREE.BufferAttribute(new Float32Array(own), 4));
    for (const [name, [data, size]] of Object.entries(more)) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(data), size));
    const material = keep(new THREE.ShaderMaterial({
        ...(light ? { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } : OVER),
        depthTest: depth,
        uniforms: { ...U, uT: { value: -1 }, uCentre: { value: new THREE.Vector3() }, uPace: { value: 0 }, ...uniforms },
        vertexShader: `${PAINT}${OUT_OF_WORDS}\nattribute vec4 aOwn; uniform float uT, uPixels, uPace; uniform vec3 uCentre;\n${vertex}`,
        fragmentShader: `${PAINT}\n${fragment}`,
    }));
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.renderOrder = order;
    points.visible = false;
    scene.add(points);
    return { points, u: material.uniforms, all: own.length / 4 };
}

/** Four numbers each, from a dice. */
const many = (n, make) => Array.from({ length: n }, (_, i) => make(i)).flat();

/** A cloud with no edge and no corner to it: thick in the middle and thin where it ends, a waist going slowly from end to end, and a long wave after it. Wrung as it is below it can stand for a moment as a flag on a pole, or a note. */
const CLOUDED = /* glsl */ `p = aOwn.xyz * length(aOwn.xyz) * 1.12;
    float waist = p.x - 0.75 * sin(t * 0.37 + 0.6);
    body = uWide * vec3(p.x * (1.12 + 0.2 * sin(t * 0.31)), p.y * (0.22 + 0.24 * smoothstep(0.0, 0.7, abs(waist))) * (1.0 + 0.3 * sin(t * 0.52 + p.x * 1.7)), p.z * 0.55);
    body.y += uWide * (0.15 * sin(p.x * 2.3 + t * 0.62) + 0.05 * sin(p.x * 4.9 - t * 0.9 + p.z * 2.0));
    body.x += uWide * (0.17 * sin(p.y * 2.1 + t * 0.55) + 0.1 * sin(p.z * 2.6 - t * 0.48));`;

/** Starlings at sunset: they stream in from the trees, turn as one body, folding and pouring through themselves, and go down to roost like smoke. */
export function starlings(scene, U, { phone, pixels, roll, keep, whole = false }) {
    const own = many(phone ? 4200 : 8000, () => {
        const a = roll() * 6.283;
        const z = roll() * 2 - 1;
        const r = roll() ** 0.42;
        const flat = Math.sqrt(1 - z * z);
        return [Math.cos(a) * flat * r, z * r, Math.sin(a) * flat * r, roll()];
    });
    return cloud(scene, U, {
        own, keep, order: 1,
        uniforms: { uPixels: pixels, uSide: { value: 1 }, uWide: { value: phone ? 10.5 : 21 } },
        vertex: /* glsl */ `
uniform float uSide, uWide; varying float vInk, vWing; varying vec3 vWorld;
vec2 spin(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
void main() {
    vec3 p = aOwn.xyz; float t = uT;
    // One body, wrung like a cloth: each part turns a moment after the one beside it.
    p.yz = spin(p.yz, sin(t * 0.62 + p.x * 2.3) * 1.5 + t * 0.3);
    p.xy = spin(p.xy, sin(t * 0.41 + p.z * 1.9) * 0.75);
    p.x += 0.42 * sin(p.y * 2.6 + t * 0.9) + 0.25 * sin(p.z * 3.1 - t * 0.7);
    p.y += 0.34 * sin(p.x * 2.4 - t * 0.83);
    float swell = 0.86 + 0.3 * sin(t * 0.52) ;
    vec3 body = vec3(p.x * uWide * (1.25 - 0.3 * swell), p.y * uWide * 0.3 * swell, p.z * uWide * 0.6);
    body.x += pow(abs(p.x), 3.0) * sign(p.x) * uWide * 0.34 * sin(t * 0.37);
    body.y += sin(body.x / uWide * 2.1 + t * 0.55) * uWide * 0.15;
    ${whole ? CLOUDED : ''}
    // In from one side in a long skein, and at last down into the trees.
    float come = smoothstep(0.0, 1.0, clamp((t - aOwn.w * ${whole ? 1.5 : 3.4}) / 2.6, 0.0, 1.0));
    vec3 from = ${whole ? 'body + vec3(uSide * uWide * 2.6, -uWide * 0.3, 0.0)' : 'vec3(uSide * uWide * (2.3 + aOwn.w), -uWide * 0.42 + 4.0 * sin(aOwn.w * 9.0), aOwn.x * 7.0)'};
    float go = smoothstep(0.0, 1.0, clamp((t - 14.0 - aOwn.w * 4.0) / 2.4, 0.0, 1.0));
    vec3 roost = vec3(-uSide * uWide * 0.62 + aOwn.x * 3.2 * (1.0 - go * 0.5), -uWide * 0.75 - 3.0 * go, aOwn.z * 5.0);
    vec3 w = uCentre + mix(mix(from, body, come), roost, go);
    vWorld = w;
    float flap = uStill > 0.5 ? 0.5 : 0.5 + 0.5 * sin(uTime * 21.0 + aOwn.w * 80.0);
    vWing = flap;
    // Waves of dark run through them where they turn edge on.
    vInk = 0.62 + 0.38 * sin(p.x * 5.0 + p.y * 3.0 - t * 3.3);
    vec4 mv = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * mv;
    float on = step(0.001, come) * (1.0 - step(0.98, go));
    ${whole ? 'vec4 heart = projectionMatrix * viewMatrix * vec4(uCentre, 1.0); gl_Position.y += pastWords(heart, uWide * 0.36) * gl_Position.w; // all of it over the words: parted, it stands on them like a flag on its pole' : 'on *= step(0.5, outOfWords(gl_Position, aOwn.w));'}
    gl_PointSize = on * clamp((0.4 + 0.24 * vInk) * uPixels / max(-mv.z, 1.0), 2.0, 0.012 * uPixels);
    if (on < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`,
        fragment: /* glsl */ `
varying float vInk, vWing; varying vec3 vWorld;
void main() {
    vec2 q = gl_PointCoord * 2.0 - 1.0;
    float wing = abs(q.y - (0.42 - 0.8 * vWing) * abs(q.x)) - 0.34 * (1.0 - abs(q.x));
    float a = 1.0 - smoothstep(-0.08, 0.12, wing);
    if (a < 0.05) discard;
    vec3 c = mix(vec3(0.2, 0.13, 0.24), uCloudShade * 0.62, 0.35);
    gl_FragColor = vec4(mix(c, airAt(vWorld.xz - cameraPosition.xz), 0.12), a * (0.68 + 0.32 * vInk));
}`,
    });
}

/** A butterfly seen from above, in `q` (-1 to 1): `vWing` how open it is. Its shape, then (given `wing`, its color, and `vTone`) its paint. */
export const WINGED = /* glsl */ `    float x = abs(q.x) / max(vWing, 0.14);
    // A fore wing and a hind wing either side of a thin dark body.
    float fore = length((vec2(x, q.y) - vec2(0.5, 0.3)) * vec2(1.0, 1.25));
    float hind = length((vec2(x, q.y) - vec2(0.36, -0.36)) * vec2(1.2, 1.15));
    float d = min(fore - 0.47, hind - 0.36);
    float body = max(abs(q.x) - 0.05, abs(q.y) - 0.42);
`;
export const HEMMED = /* glsl */ `    vec3 c = wing * mix(uFill * 1.15, uLightColor, 0.45 + 0.55 * vTone);
    c = mix(c, wing * vec3(0.34, 0.24, 0.3), smoothstep(-0.13, -0.03, d) * 0.85); // its dark hem
    c = mix(c, vec3(0.2, 0.15, 0.18), 1.0 - smoothstep(-0.01, 0.03, body));
`;

/** Butterflies: they lie closed among the flowers, and at the note get up all round the plane and go with it a while. */
export function butterflies(scene, U, { phone, pixels, roll, keep, lay, beat, BEAT }) {
    const own = many(phone ? 420 : 900, () => {
        const ahead = beat - 3 + 25 * roll() ** 0.8;
        const side = roll() < 0.5 ? -1 : 1;
        const x = lay.path(ahead) + side * (1.6 + (phone ? 12 : 22) * roll());
        return [x, -ahead * BEAT, side, roll()];
    });
    return cloud(scene, U, {
        own, keep, order: 2,
        uniforms: { uPixels: pixels, uFrom: { value: -beat * BEAT }, uWing: { value: [0xfffaf0, 0xf9b04a, 0xfde27a, 0x7fb4f4, 0xffffff].map(pigment) } },
        vertex: `${LAND}` + /* glsl */ `
uniform float uFrom; varying float vWing, vSeed, vTone, vDist; varying vec3 vWorld;
void main() {
    float seed = aOwn.w, side = aOwn.z;
    // They rise in a wave running away from under the plane.
    float late = max(0.0, (uFrom - aOwn.y) * 0.022) + seed * 1.1;
    float t = max(0.0, uT - late);
    float up = 1.0 - exp(-t * 0.42);
    vec3 w = vec3(aOwn.x, landAt(aOwn.xy).r + 0.4, aOwn.y);
    float flit = uStill > 0.5 ? 0.0 : 1.0;
    float a = t * (0.5 + 0.5 * seed) * side + seed * 6.3;
    // Out to the side as they climb, so the way stays clear; and along with the flight, losing ground slowly.
    float keep2 = 1.0 - exp(-t * 0.8);
    w.x += side * up * (4.6 + 5.0 * fract(seed * 7.0)) + sin(a) * 2.2 * up;
    w.y += up * (6.0 + 11.0 * fract(seed * 13.0)) + cos(a * 1.3) * 1.3 * up;
    w.z -= uPace * keep2 * t * (0.62 + 0.3 * fract(seed * 5.0));
    w += flit * up * vec3(sin(uTime * 3.1 + seed * 40.0) * 0.5, abs(sin(uTime * 4.7 + seed * 70.0)) * 0.7, cos(uTime * 2.3 + seed * 30.0) * 0.4);
    float gone = smoothstep(9.0 + 5.0 * seed, 14.0 + 5.0 * seed, t);
    w.y += gone * 9.0;
    vWorld = w; vSeed = seed;
    // Closed on the flower, slowly opening; then beating.
    vWing = t <= 0.0 ? 0.25 + 0.2 * sin(uTime * 1.2 + seed * 30.0) : 0.12 + 0.88 * abs(cos(uTime * 9.5 * (0.8 + 0.4 * seed) + seed * 50.0));
    if (uStill > 0.5) vWing = 0.8;
    vec4 mv = viewMatrix * vec4(w, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv;
    vTone = 0.55 + 0.45 * sin(a);
    float size = (0.62 + 0.4 * fract(seed * 3.0)) * (1.0 - gone) * smoothstep(-1.5, -0.2, uT - late * 0.3);
    vec4 aside = gl_Position; float left = outOfWords(aside, seed), risen = smoothstep(0.0, 1.5, t); // those still on their flowers stay on them
    gl_Position = mix(gl_Position, aside, risen); size *= mix(1.0, left, risen);
    gl_PointSize = min(size * uPixels / max(vDist, 1.0), 0.05 * uPixels) * smoothstep(4.0, 9.0, vDist);
    if (gl_PointSize < 1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`,
        fragment: /* glsl */ `
uniform vec3 uWing[5]; varying float vWing, vSeed, vTone, vDist; varying vec3 vWorld;
void main() {
    vec2 q = gl_PointCoord * 2.0 - 1.0; q.y = -q.y;
    float lean = (vSeed - 0.5) * 1.6; q = mat2(cos(lean), -sin(lean), sin(lean), cos(lean)) * q;
${WINGED}    float a = 1.0 - smoothstep(-0.02, 0.06, min(d, body));
    if (a < 0.05) discard;
    int k = int(floor(vSeed * 4.99)); vec3 wing = k == 0 ? uWing[0] : k == 1 ? uWing[1] : k == 2 ? uWing[2] : k == 3 ? uWing[3] : uWing[4];
${HEMMED}    gl_FragColor = vec4(inAir(c, vWorld, vDist * 0.7), a);
}`,
    });
}

/** Blossom taken by the wind: one long ribbon of petals that coils round the way ahead, comes past on every side and is gone. */
export function petals(scene, U, { phone, pixels, roll, keep, pigments }) {
    const own = many(phone ? 3600 : 6000, () => [roll(), roll() * 6.283, roll() ** 0.6, roll()]);
    return cloud(scene, U, {
        own, keep, order: 2,
        uniforms: { uPixels: pixels, uPetal: { value: pigments.leaves.blossom.map(pigment) }, uWide: { value: phone ? 7.4 : 12.5 }, uRise: { value: phone ? 8.6 : 7.2 } },
        vertex: /* glsl */ `
uniform float uWide, uRise; varying float vSeed, vTurn, vTone, vDist, vOn; varying vec3 vWorld;
void main() {
    float s = aOwn.x, seed = aOwn.w;
    // How far ahead on the ribbon it is, running toward us and past.
    float d = 92.0 * fract(s + uT * 0.075 * (0.9 + 0.2 * seed)); d = 98.0 - d;
    float reach = smoothstep(0.0, 1.0, clamp((uT * 24.0 - (92.0 - d) ) / 26.0, 0.0, 1.0)); // it arrives from far off
    float a = d * 0.105 + uT * 0.42;
    float open = 0.62 + 0.5 * smoothstep(10.0, 80.0, d);
    vec3 way = vec3(cos(a) * uWide * open, sin(a) * uRise * open * 0.9, -d);
    // Thick at the ribbon's heart, loose at its edges, every petal turning round it.
    float r = aOwn.z * (1.2 + d * 0.022);
    float b = aOwn.y + uT * (1.6 - aOwn.z);
    vec3 w = uCentre + way + vec3(cos(b) * r, sin(b) * r * 0.8, sin(b * 0.7) * 3.0);
    w.y -= 1.6 * seed * seed;
    vWorld = w; vSeed = seed; vTurn = uTime * (1.5 + 3.0 * seed) + seed * 40.0;
    vTone = 0.5 + 0.5 * sin(b + 0.8);
    vec4 mv = viewMatrix * vec4(w, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv;
    vOn = reach * smoothstep(5.0, 13.0, d) * (1.0 - smoothstep(11.0, 16.0, uT)) * (1.0 - 0.35 * smoothstep(60.0, 95.0, d));
    gl_PointSize = vOn > 0.01 ? clamp((0.34 + 0.26 * fract(seed * 9.0)) * uPixels / max(vDist, 1.0), 2.0, 0.026 * uPixels) : 0.0;
    if (vOn <= 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`,
        fragment: /* glsl */ `
uniform vec3 uPetal[3]; varying float vSeed, vTurn, vTone, vDist, vOn; varying vec3 vWorld;
void main() {
    vec2 q = gl_PointCoord * 2.0 - 1.0; float c1 = cos(vTurn), s1 = sin(vTurn); q = mat2(c1, s1, -s1, c1) * q;
    q.y *= 1.3 + 1.4 * abs(sin(vTurn * 0.63)); // it tumbles
    float r = length(q) + 0.16 * smoothstep(0.2, 0.0, abs(q.y)) * step(0.0, q.x) * q.x; // a notch at its tip
    float a = 1.0 - smoothstep(0.72, 0.95, r);
    if (a < 0.05) discard;
    vec3 p = vSeed < 0.4 ? uPetal[0] : vSeed < 0.75 ? uPetal[1] : uPetal[2];
    vec3 c = mix(p * vec3(0.8, 0.7, 0.86) * uFill * 1.2, mix(p, vec3(1.0), 0.3) * uLightColor, 0.3 + 0.7 * vTone);
    gl_FragColor = vec4(inAir(c, vWorld, vDist * 0.6), a * vOn);
}`,
    });
}

/** Fireflies along both banks, lighting together on the beat in a wave that runs up the river, as some kinds do; those over the water are in it too. */
export function fireflies(scene, U, { phone, pixels, roll, keep, lay, beat, course, BEAT, UNIT }) {
    const own = [];
    const wet = [];
    const last = course.beats + 34;
    for (let i = 0, n = phone ? 1500 : 2600; i < n; i++) {
        const b = beat - 2 + (last - beat + 2) * roll();
        const side = roll() < 0.5 ? -1 : 1;
        const m = lay.now(b);
        const x = lay.riverAt(b) + side * Math.max(3, m.river * 0.7 + roll() ** 1.2 * 30);
        const level = lay.water(b);
        const ground = Math.max(level, lay.height(x, b));
        const y = Math.min(ground + 0.4 + 3.4 * roll() ** 2, Math.max(ground + 0.4, UNIT * 4));
        own.push(x, y, -b * BEAT, roll());
        if (lay.shore(x, b) < -1) wet.push(x, 2 * level - y, -b * BEAT, own.at(-1));
    }
    const vertex = /* glsl */ `
uniform float uBeat, uWet; varying float vOn;
void main() {
    float seed = aOwn.w; vec3 w = aOwn.xyz;
    float t = uStill > 0.5 ? 0.0 : uTime;
    w += vec3(sin(t * 0.5 + seed * 40.0), 0.4 * sin(t * 0.8 + seed * 70.0) * (1.0 - 2.0 * uWet), cos(t * 0.4 + seed * 20.0)) * 0.9;
    vec4 mv = viewMatrix * vec4(w, 1.0); float dist = -mv.z; gl_Position = projectionMatrix * mv;
    // On the beat, two beats to a glow, a little later the further away.
    float phase = uBeat * 0.5 - dist * 0.006 + (seed - 0.5) * 0.12;
    float glow = uStill > 0.5 ? 0.7 : pow(0.5 + 0.5 * cos(6.28318 * phase), 5.0);
    float woken = smoothstep(0.0, 1.0, clamp((uT - dist * 0.02 - seed * 1.4) / 0.9, 0.0, 1.0));
    vOn = woken * (0.1 + 0.9 * glow) * mix(1.15, 0.6, smoothstep(30.0, 100.0, dist)) * smoothstep(4.0, 12.0, dist) * (1.0 - smoothstep(110.0, 170.0, dist)) * (1.0 - smoothstep(0.1, 0.4, uDawn)) * smoothstep(0.15, 0.6, uNight);
    gl_PointSize = vOn > 0.01 ? clamp(1.7 * uPixels / max(dist, 1.0), 6.0, 0.045 * uPixels) * (1.0 + 0.4 * uWet) : 0.0;
    if (vOn <= 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
    const fragment = /* glsl */ `
uniform float uWet; varying float vOn;
void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; q.x *= 1.0 + uWet * 0.9; q.y *= 1.0 - 0.3 * uWet; float r = length(q);
    float a = pow(max(1.0 - r, 0.0), 2.6) * 0.75 + (1.0 - smoothstep(0.08, 0.2, r)) * (1.0 - 0.5 * uWet);
    if (a * vOn < 0.01) discard;
    gl_FragColor = vec4(mix(vec3(0.86, 0.74, 0.2), vec3(1.0, 0.95, 0.62), 1.0 - smoothstep(0.0, 0.2, r)) * a * vOn * (1.0 - 0.45 * uWet), 1.0); }`;
    const beats = { value: 0 };
    const make = (list, wetly) => cloud(scene, U, { own: list, keep, light: true, depth: !wetly, order: wetly ? -0.5 : 2, uniforms: { uPixels: pixels, uBeat: beats, uWet: { value: wetly ? 1 : 0 } }, vertex, fragment });
    return { air: make(own, false), water: wet.length ? make(wet, true) : null, beats };
}
