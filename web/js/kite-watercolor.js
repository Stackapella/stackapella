// Evening Kite in watercolor (docs/kite-game-plan.md; Hillel picked it, 2026-12-21: "I like watercolor best but i want it
// more beautiful ... make it breathtaking", then "lets use one look for both and make it great"). The song is a day: a
// bright afternoon at its first note, golden hour, a blazing sunset, and the first stars at its last phrase, tied to the
// song's own position so the last ring and the trail land under them. Painted clouds at several depths (flown through
// in a mist), birds that fly alongside now and then, trees on the hills, a river in the valley that mirrors the sky and
// the kite, fireflies at dusk, stone arches, a bloom of colour at each phrase's end, and the trail painted as light across
// the night. Our own shaders on three.js, no art files. A phone that can't keep up drops the reflection, the particles,
// then the paper pass. Kites, birds, hills and sky only, never a person.

import * as THREE from 'three';
import { pathX, ringBeat } from './kite-game.js';

const hex = (h) => new THREE.Color(h);

export const BEAT = 3.5; // world units a beat, forward
export const UNIT = 0.7; // world units a semitone, up

// Value noise and fbm, shared by every shader.
const NOISE = /* glsl */ `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y); }
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return v; }
`;

// The day, keyed by the song's progress (0 its start, 1 its end): sky top, middle, horizon; the sun's colour and height;
// the shade's fill; how bright the light is; night and the sunset's warmth.
const DAY = [
    { at: 0.0, top: 0x5f8ccc, mid: 0xa9c9e6, low: 0xf3eee2, sun: 0xfff4d8, height: 0.62, fill: 0x9db2cf, light: 1.0, night: 0, dusk: 0 },
    { at: 0.3, top: 0x6a8fc8, mid: 0xbcd0e2, low: 0xf5e6c4, sun: 0xffeab8, height: 0.42, fill: 0xa3a8c6, light: 1.0, night: 0, dusk: 0.1 },
    { at: 0.5, top: 0x6c7fbc, mid: 0xdcc3a6, low: 0xf8d08a, sun: 0xffcf7a, height: 0.2, fill: 0xa89cb8, light: 0.95, night: 0, dusk: 0.45 },
    { at: 0.64, top: 0x45487f, mid: 0xdc7f8e, low: 0xf9a254, sun: 0xff8a48, height: 0.04, fill: 0x9a7d9c, light: 0.85, night: 0, dusk: 1 },
    { at: 0.74, top: 0x232a5c, mid: 0x6a4f8e, low: 0xd07a7a, sun: 0xe0706a, height: -0.06, fill: 0x5d5584, light: 0.55, night: 0.5, dusk: 0.55 },
    { at: 0.82, top: 0x0e1438, mid: 0x1d2658, low: 0x33406f, sun: 0xa8b8e8, height: -0.2, fill: 0x2e3a66, light: 0.42, night: 1, dusk: 0 },
    { at: 1.0, top: 0x0b1032, mid: 0x18214f, low: 0x2b3765, sun: 0xa8b8e8, height: -0.25, fill: 0x2a3561, light: 0.4, night: 1, dusk: 0 },
];
const MOON = new THREE.Vector3(0.5, 0.38, -1).normalize();
const MOONLIGHT = hex(0xa9bdf0);
const BLOOMS = [0xe07a8f, 0xf0b14a, 0x46b3a5, 0x8a6fd0]; // a phrase's last ring: rose, ochre, teal, violet

/** The day at progress `p`: every colour and number of DAY, eased between its keys. */
export function dayAt(p) {
    const x = Math.min(1, Math.max(0, p));
    let i = 0;
    while (i < DAY.length - 2 && x > DAY[i + 1].at) i++;
    const a = DAY[i];
    const b = DAY[i + 1];
    const t0 = (x - a.at) / (b.at - a.at);
    const t = t0 * t0 * (3 - 2 * t0);
    const mix = (k) => hex(a[k]).lerp(hex(b[k]), t);
    const num = (k) => a[k] + (b[k] - a[k]) * t;
    return { top: mix('top'), mid: mix('mid'), low: mix('low'), sun: mix('sun'), fill: mix('fill'), height: num('height'), light: num('light'), night: num('night'), dusk: num('dusk') };
}

// The sky as a function, shared by the sky itself and the river that mirrors it.
const SKY = /* glsl */ `
uniform vec3 uTop, uMid, uLow, uSunColor, uSun, uMoon; uniform float uNight, uDusk, uTime, uStill;
vec3 skyAt(vec3 d, bool detail) {
    float h = d.y;
    vec3 c = mix(uLow, uMid, smoothstep(-0.02, 0.25, h));
    c = mix(c, uTop, smoothstep(0.2, 0.8, h));
    // Vertical washes and uneven blooms, as the paint dried.
    float wash = fbm(vec2(d.x * 2.6 + d.z * 0.8, h * 6.0));
    c = mix(c, c * 1.1 + 0.025, smoothstep(0.45, 0.75, wash) * 0.8);
    c = mix(c, c * 0.88, smoothstep(0.55, 0.85, fbm(vec2(d.x, d.z) / (abs(h) + 0.4) * 1.6 + 4.0)) * 0.5);
    // The sun, low and blazing at sunset: a soft disc in a wide glow.
    float s = max(dot(d, uSun), 0.0);
    c += uSunColor * (pow(s, 8.0) * (0.25 + 0.6 * uDusk) + pow(s, 64.0) * 0.4) * (1.0 - uNight);
    c = mix(c, uSunColor * 1.05 + 0.08, smoothstep(0.9982, 0.9991, s) * (1.0 - uNight));
    // The moon: a soft painted disc, its seas a little darker, a halo round it.
    float m = max(dot(d, uMoon), 0.0);
    float disc = smoothstep(0.99955, 0.99975, m);
    vec3 moon = vec3(0.95, 0.94, 0.86) * (0.86 + 0.14 * fbm(d.xy * 260.0));
    c = mix(c, moon, disc * uNight);
    c += vec3(0.55, 0.62, 0.85) * pow(m, 90.0) * 0.35 * uNight;
    if (detail && uNight > 0.01) {
        // Stars: small dry-brush dots, a few brighter, twinkling a little.
        vec2 cell = vec2(atan(d.z, d.x) * 90.0, asin(clamp(h, -1.0, 1.0)) * 90.0);
        vec2 id = floor(cell);
        float r = hash(id);
        if (r > 0.965 && h > 0.02) {
            vec2 f = fract(cell) - vec2(hash(id + 3.1), hash(id + 7.7)) * 0.6 - 0.2;
            float star = smoothstep(0.16, 0.0, length(f * vec2(1.0, 1.6))) * (0.55 + 0.45 * noise(cell * 9.0));
            float twinkle = uStill > 0.5 ? 1.0 : 0.75 + 0.25 * sin(uTime * (1.5 + r * 3.0) + r * 40.0);
            c = mix(c, vec3(1.0, 0.97, 0.88), star * twinkle * smoothstep(0.0, 0.15, h) * uNight * (r > 0.993 ? 1.0 : 0.7));
        }
    }
    return c;
}`;

/** The sky: a sphere round the camera, painted. Clouds drift across it in washes lit by the hour. */
function skyMaterial(U) {
    return new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: U,
        vertexShader: /* glsl */ `varying vec3 vDir; void main() { vDir = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
varying vec3 vDir;
uniform vec3 uFill;
${NOISE}
${SKY}
void main() {
    vec3 d = normalize(vDir);
    vec3 c = skyAt(d, true);
    // High painted clouds: white paper in the day, lit gold and rose underneath at sunset, moonlit edges at night.
    vec2 q = d.xz / (d.y + 0.22) * 0.7 + vec2(uTime * 0.004, 0.0);
    float band = smoothstep(0.04, 0.16, d.y) * (1.0 - smoothstep(0.42, 0.7, d.y));
    float v = fbm(q) * 0.8 + fbm(q * 2.7) * 0.2 - (1.0 - band) * 0.6;
    float cloud = smoothstep(0.42, 0.5, v);
    float edge = smoothstep(0.42, 0.46, v) - smoothstep(0.46, 0.52, v);
    float under = smoothstep(0.0, 0.08, fbm(q + vec2(0.0, 0.12)) - fbm(q) + 0.04);
    vec3 paper = vec3(0.98, 0.96, 0.92);
    vec3 lit = mix(paper, mix(uSunColor, vec3(1.0, 0.62, 0.62), 0.3), uDusk * 0.85);
    lit = mix(lit, vec3(0.28, 0.32, 0.5), uNight * 0.85);
    vec3 shade = mix(mix(uMid, uTop, 0.4) * 0.92, vec3(0.86, 0.45, 0.5), uDusk * 0.5 * under);
    shade = mix(shade, vec3(0.1, 0.13, 0.28), uNight * 0.85);
    vec3 cc = mix(lit, shade, under * 0.7);
    c = mix(c, cc, cloud * 0.9);
    c = mix(c, c * 0.8, edge * 0.5);
    c += vec3(0.5, 0.58, 0.85) * edge * uNight * 0.25 * max(dot(d, uMoon), 0.0);
    // Under the horizon (seen past the hills' edge from far back): the land's far wash.
    c = mix(c, mix(uLow, uFill, 0.6) * 0.8, smoothstep(0.0, -0.08, d.y));
    gl_FragColor = vec4(c, 1.0);
}`,
    });
}

/** The light on anything painted: three flat washes in the hour's light, its fill in the shade, a warm rim at sunset. */
const LIGHT = /* glsl */ `
uniform vec3 uLight, uLightColor, uFill, uRim; uniform float uGlowNight;
vec3 paint(vec3 lit, vec3 shade, vec3 n, vec3 world, out float tone) {
    float l = max(dot(n, uLight), 0.0);
    tone = l > 0.62 ? 1.0 : (l > 0.3 ? 0.62 : 0.25);
    vec3 c = mix(shade, lit, tone);
    vec3 light = mix(uFill * 1.05, uLightColor * 1.2, tone * 0.85 + 0.15);
    c *= light;
    vec3 v = normalize(cameraPosition - world);
    float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
    c += uRim * rim * 0.55;
    return c;
}`;

const WORLD_VERTEX_INSTANCED = /* glsl */ `
varying vec3 vWorld; varying vec3 vNormal; varying float vDist; varying vec2 vUv; varying vec3 vLocal; varying vec3 vTint;
void main() {
    vUv = uv; vLocal = position; vTint = vec3(1.0);
    mat4 m = modelMatrix;
    #ifdef USE_INSTANCING
    m = modelMatrix * instanceMatrix;
    #endif
    #ifdef USE_INSTANCING_COLOR
    vTint = instanceColor;
    #endif
    vec4 w = m * vec4(position, 1.0);
    vWorld = w.xyz; vNormal = normalize(mat3(m) * normal);
    vec4 mv = viewMatrix * w; vDist = -mv.z;
    gl_Position = projectionMatrix * mv;
}`;

/** The land, trees and stone: watercolor washes in the hour's light, granulated, fading into the haze. */
function washMaterial(U, { lit, shade, deep, kind = 0 }) {
    return new THREE.ShaderMaterial({
        uniforms: { ...U, uLit: { value: hex(lit) }, uShade: { value: hex(shade) }, uDeep: { value: hex(deep) }, uKind: { value: kind } },
        vertexShader: WORLD_VERTEX_INSTANCED,
        fragmentShader: /* glsl */ `
uniform vec3 uLit, uShade, uDeep, uTop, uMid, uLow; uniform float uKind, uNight, uDusk, uHaze;
varying vec3 vWorld; varying vec3 vNormal; varying float vDist; varying vec3 vTint;
${NOISE}
${LIGHT}
void main() {
    vec3 n = normalize(vNormal);
    vec3 lit = uLit * vTint, shade = uShade * vTint;
    if (uKind > 1.5) {
        // Stone: a warm grey, moss where the top faces the sky.
        float moss = smoothstep(0.45, 0.8, n.y) * smoothstep(0.4, 0.6, fbm(vWorld.xz * 0.6));
        lit = mix(lit, vec3(0.62, 0.7, 0.45), moss);
        shade = mix(shade, vec3(0.36, 0.45, 0.32), moss);
    }
    float tone;
    vec3 c = paint(lit, shade, n, vWorld, tone);
    c = mix(c, uDeep * mix(uFill, uLightColor, 0.4), (1.0 - tone) * 0.18);
    if (uKind < 0.5) {
        // The land: granulation, pigment blooms, and the paper left white in the light washes, by day.
        c *= 0.82 + 0.34 * fbm(vWorld.xz * 0.09);
        c = mix(c, c * 1.15 + 0.04, smoothstep(0.45, 0.7, fbm(vWorld.xz * 0.025 + 3.0)) * (1.0 - uNight * 0.7));
        c = mix(c, vec3(0.86, 0.71, 0.45) * uLightColor, smoothstep(0.55, 0.78, fbm(vWorld.xz * 0.018 + 1.0)) * 0.28);
        c = mix(c, vec3(0.5, 0.58, 0.78) * mix(uFill, uLightColor, 0.5), smoothstep(0.6, 0.8, fbm(vWorld.xz * 0.022 + 5.0)) * 0.25);
        c = mix(c, vec3(0.97, 0.94, 0.87), tone * smoothstep(0.62, 0.82, noise(vWorld.xz * 0.12)) * 0.35 * (1.0 - uNight) * (1.0 - uDusk * 0.6));
    } else {
        c *= 0.88 + 0.24 * fbm(vWorld.xz * 0.5 + vWorld.y * 0.3);
    }
    // Each ridge further off a flatter, paler wash, toward the horizon's colour.
    vec3 haze = mix(uLow, uMid, 0.35);
    c = mix(c, haze, smoothstep(25.0 * uHaze, 240.0 * uHaze, vDist) * 0.75);
    gl_FragColor = vec4(c, 1.0);
}`,
    });
}

/**
 * A ring as a loose brush stroke, its reach the wind's tolerance; caught, a wet brighter wash. The next three ahead are
 * bright, the rest faint dots (`uEmph`); the next fills with light while the sight line runs through it (`uFillAmount`).
 * A harmony fork's ring is teal (`uFork`). As it darkens, rings glow. `uDraw` draws it round (the liftoff ring).
 */
function ringMaterial(U, seed, { inner, outer, fork = false }) {
    return new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { ...U, uColor: { value: hex(fork ? 0x2fa9a8 : 0xd99a2b) }, uLitColor: { value: hex(fork ? 0x7fe3d0 : 0x23a99a) }, uLitAmount: { value: 0 }, uMissed: { value: 0 }, uSeed: { value: seed }, uEmph: { value: 1 }, uFillAmount: { value: 0 }, uDraw: { value: 1 }, uInner: { value: inner }, uOuter: { value: outer } },
        vertexShader: /* glsl */ `varying vec3 vLocal; void main() { vLocal = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
uniform vec3 uColor, uLitColor, uLightColor; uniform float uLitAmount, uMissed, uSeed, uNight, uDusk, uEmph, uFillAmount, uDraw, uInner, uOuter, uRingsIn;
varying vec3 vLocal;
${NOISE}
void main() {
    float a = atan(vLocal.y, vLocal.x);
    float r = length(vLocal.xy);
    float t = (r - uInner) / (uOuter - uInner) * 1.45;
    float u = (a + 3.14159) / 6.28318;
    float wobble = noise(vec2(u * 6.0, uSeed)) - 0.5;
    float lo = 0.22 + wobble * 0.18, hi = 0.62 + wobble * 0.22 + uLitAmount * 0.05;
    float soft = 0.08 + uLitAmount * 0.03;
    float stroke = smoothstep(lo - soft, lo + soft, t) * (1.0 - smoothstep(hi - soft, hi + soft, t));
    float gap = fract(u - uSeed);
    stroke *= smoothstep(0.0, 0.06, gap) * mix(0.72, 1.0, smoothstep(0.45, 1.0, gap));
    stroke *= 0.6 + 0.4 * noise(vec2(u * 70.0, t * 5.0 + uSeed));
    stroke *= step(gap, uDraw);
    float mid = (lo + hi) * 0.5;
    float edge = 1.0 - smoothstep(0.0, 0.35, min(t - lo, hi - t) / max(hi - lo, 0.01) + 0.2);
    vec3 c = mix(uColor * mix(vec3(1.0), uLightColor, 0.35), uLitColor * 1.1, uLitAmount);
    c = mix(c, c * 0.62, edge * 0.7 * (1.0 - uNight * 0.6));
    float glow = uNight * 0.9 + uDusk * 0.25;
    c = mix(c, c * 1.6 + vec3(0.2, 0.15, 0.05), glow * 0.6);
    float halo = exp(-pow((t - mid) * 3.2, 2.0)) * glow * (0.35 + 0.35 * uLitAmount);
    float alpha = max(stroke * 0.88, halo);
    // Far ahead: a faint dot where the ring will be, so the course reads as a contour, not a stack.
    float dot = (1.0 - smoothstep(0.0, 0.22, r)) * 0.55;
    alpha = mix(dot, alpha, uEmph) * mix(0.35, 1.0, uEmph);
    // The sight line in the ring: its middle fills with soft light.
    float fill = (1.0 - smoothstep(uInner * 0.2, uInner, r)) * uFillAmount;
    c = mix(c, vec3(1.0, 0.95, 0.78), fill * (1.0 - stroke));
    alpha = max(alpha, fill * 0.45);
    alpha *= (1.0 - uMissed * 0.72) * uRingsIn;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(c, alpha);
}`,
    });
}

/** The paper airplane: watercolor paper, each folded facet its own wash in the hour's light, the creases darker. */
function planeMaterial(U, { paper = 0xf6ead3, accent = 0xd9583b } = {}) {
    return new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { ...U, uPaper: { value: hex(paper) }, uAccent: { value: hex(accent) } },
        vertexShader: WORLD_VERTEX_INSTANCED,
        fragmentShader: /* glsl */ `
uniform vec3 uPaper, uAccent; uniform float uNight;
varying vec3 vLocal; varying vec3 vNormal; varying vec3 vWorld;
${NOISE}
${LIGHT}
void main() {
    vec3 p = vLocal;
    vec3 n = normalize(vNormal);
    if (!gl_FrontFacing) n = -n;
    // A painted band along each wing's edge, the paper's own colour elsewhere.
    float band = smoothstep(0.34, 0.4, abs(p.x) + (p.z + 0.9) * 0.05);
    vec3 base = mix(uPaper, uAccent, band * 0.85);
    float tone;
    vec3 c = paint(base, base * 0.82, n, vWorld, tone);
    c = mix(c, base * mix(vec3(1.0), uLightColor, 0.3), 0.35); // paper lets light through: never as dark as the land
    c *= 0.9 + 0.18 * fbm(p.xz * 12.0);
    // The creases: the keel down the middle and the wing folds.
    float crease = min(abs(p.x), abs(abs(p.x) - 0.12 - (p.z + 0.9) * 0.08));
    c = mix(c, c * 0.62, (1.0 - smoothstep(0.0, 0.012, crease)) * 0.7);
    c *= mix(1.0, 0.78, uNight);
    gl_FragColor = vec4(c, 1.0);
}`,
    });
}

/**
 * A stroke: the plane's paper streamer (it can glow, a glint of sun running down it), or the constellation's lines,
 * painted as light across the night (additive, drawn in to `uReveal`).
 */
function strokeMaterial(U, colour, { light = false } = {}) {
    return new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        blending: light ? THREE.AdditiveBlending : THREE.NormalBlending,
        uniforms: { ...U, uColor: { value: hex(colour) }, uGlow: { value: 0 }, uLightStroke: { value: light ? 1 : 0 }, uReveal: { value: 1 }, uLength: { value: 1 } },
        vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
uniform vec3 uColor, uLightColor; uniform float uGlow, uLightStroke, uNight, uTime, uStill, uReveal, uLength;
varying vec2 vUv;
${NOISE}
void main() {
    vec3 c = uColor * mix(vec3(1.0), uLightColor, 0.4);
    float alpha = 1.0;
    float side = abs(vUv.y - 0.5) * 2.0;
    if (uLightStroke > 0.5) {
        // Light, brushed on: bright at its core, dry in places, its glow spreading.
        float dry = noise(vec2(vUv.x * 900.0, side * 3.0));
        float core = 1.0 - smoothstep(0.15, 0.6, side);
        alpha = (core * (0.55 + 0.45 * dry) + (1.0 - smoothstep(0.3, 1.0, side)) * 0.35) * (1.0 - smoothstep(uReveal - 0.02, uReveal, vUv.x));
        c = mix(vec3(1.0, 0.72, 0.35), vec3(1.0, 0.97, 0.86), core);
    } else {
        // Paper flecks along a streamer: painted, ragged at its sides, ending where the streamers end.
        float flecks = noise(vec2(vUv.x * 60.0, vUv.y * 3.0));
        alpha = (1.0 - smoothstep(0.55, 1.0, side + (flecks - 0.5) * 0.6)) * (1.0 - step(uLength, vUv.x)) * (0.75 + 0.25 * flecks);
        c *= 0.9 + 0.2 * flecks;
        c = mix(c, vec3(1.0, 0.88, 0.5), uGlow * 0.55);
        float glint = uStill > 0.5 ? 0.0 : exp(-pow((vUv.x - fract(uTime * 0.7)) * 12.0, 2.0));
        c += vec3(1.0, 0.92, 0.7) * glint * uGlow * 0.6;
        c *= mix(1.0, 0.72, uNight);
    }
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(c, alpha);
}`,
    });
}

/** A tree painted on a card that turns to face you: a pine's tiers or a round crown, its lit side to the light. */
function treeMaterial(U, kind) {
    return new THREE.ShaderMaterial({
        transparent: true,
        uniforms: { ...U, uKind: { value: kind } },
        vertexShader: /* glsl */ `
varying vec2 vUv; varying vec3 vTint; varying float vDist; varying vec3 vWorld;
void main() {
    vUv = uv; vTint = vec3(1.0);
    #ifdef USE_INSTANCING_COLOR
    vTint = instanceColor;
    #endif
    vec3 centre = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    float sx = length(instanceMatrix[0].xyz), sy = length(instanceMatrix[1].xyz);
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 w = centre + right * position.x * sx + vec3(0.0, 1.0, 0.0) * position.y * sy;
    vWorld = w;
    vec4 mv = viewMatrix * vec4(w, 1.0); vDist = -mv.z;
    gl_Position = projectionMatrix * mv;
}`,
        fragmentShader: /* glsl */ `
uniform float uKind, uNight, uHaze; uniform vec3 uLight, uLightColor, uFill, uLow, uMid;
varying vec2 vUv; varying vec3 vTint; varying float vDist; varying vec3 vWorld;
${NOISE}
void main() {
    vec2 p = vUv;
    float wob = (fbm(p * 5.0 + vTint.r * 9.0) - 0.5) * 0.08;
    float inside;
    if (uKind < 0.5) {
        // A pine: three tiers narrowing up, a little trunk.
        float tier = fract(p.y * 2.6 + 0.15);
        float w = (1.0 - p.y) * (0.5 - tier * 0.18) + wob;
        inside = step(abs(p.x - 0.5), w) * step(0.08, p.y) + step(abs(p.x - 0.5), 0.035) * step(p.y, 0.12);
    } else {
        // A round crown on a short trunk.
        float d = length((p - vec2(0.5, 0.58)) * vec2(1.0, 1.15)) - 0.4 - wob * 1.6;
        inside = step(d, 0.0) + step(abs(p.x - 0.5), 0.04) * step(p.y, 0.25);
    }
    if (inside < 0.5) discard;
    // The lit side toward the light, three washes, pigment pooled at the edge.
    float side = (p.x - 0.5) * sign(uLight.x + 0.0001) * -1.0;
    float tone = side > 0.12 ? 1.0 : (side > -0.1 ? 0.65 : 0.35);
    vec3 c = vTint * mix(uFill * 1.05, uLightColor * 1.2, tone * 0.85 + 0.15);
    c *= 0.85 + 0.3 * fbm(p * 9.0 + vTint.g * 5.0);
    vec3 haze = mix(uLow, uMid, 0.35);
    c = mix(c, haze, smoothstep(25.0 * uHaze, 240.0 * uHaze, vDist) * 0.75);
    gl_FragColor = vec4(c, 1.0);
}`,
    });
}

/** A cloud: a soft wash with pigment pooled at its edge, lit from above by the hour. Billboarded to face the kite. */
function cloudMaterial(U, seed) {
    return new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { ...U, uSeed: { value: seed }, uFade: { value: 1 } },
        vertexShader: /* glsl */ `varying vec2 vUv; varying float vDist; void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: /* glsl */ `
uniform vec3 uTop, uMid, uSunColor, uLightColor; uniform float uSeed, uNight, uDusk, uFade, uTime;
varying vec2 vUv; varying float vDist;
${NOISE}
void main() {
    vec2 p = (vUv - 0.5) * vec2(2.0, 2.0);
    float shape = 1.0 - length(p * vec2(1.0, 1.6));
    float puff = fbm(vUv * vec2(3.0, 2.0) + uSeed * 7.0 + vec2(uTime * 0.01, 0.0)) * 0.9;
    float v = shape * 0.9 + puff - 0.55 + (vUv.y - 0.5) * 0.25;
    float alpha = smoothstep(0.0, 0.18, v);
    float edge = smoothstep(0.0, 0.06, v) - smoothstep(0.06, 0.2, v);
    float top = smoothstep(0.2, 0.85, vUv.y + puff * 0.3);
    vec3 paper = vec3(0.98, 0.96, 0.93);
    vec3 lit = mix(paper, mix(uSunColor, vec3(1.0, 0.66, 0.7), 0.35), uDusk * 0.8);
    lit = mix(lit, vec3(0.34, 0.4, 0.6), uNight * 0.85);
    vec3 shade = mix(mix(uMid, uTop, 0.45), vec3(0.82, 0.5, 0.62), uDusk * 0.45);
    shade = mix(shade, vec3(0.1, 0.13, 0.27), uNight * 0.85);
    vec3 c = mix(shade, lit, top);
    c = mix(c, c * 0.78, edge * 0.6);
    // Up close it thins to a mist, and never blocks the kite's way for long.
    alpha *= 0.9 * uFade * smoothstep(1.0, 9.0, vDist);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(c, alpha);
}`,
    });
}

/** The river: the sky mirrored in it (the same painted sky), rippling, glints of the sun as painted blooms. */
function waterMaterial(U) {
    return new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: U,
        vertexShader: /* glsl */ `varying vec3 vWorld; varying vec2 vUv; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: /* glsl */ `
uniform vec3 uFill, uLightColor, uLight;
varying vec3 vWorld; varying vec2 vUv;
${NOISE}
${SKY}
void main() {
    float t = uStill > 0.5 ? 0.0 : uTime;
    vec2 q = vWorld.xz;
    vec2 ripple = vec2(noise(q * vec2(0.6, 2.2) + vec2(0.0, t * 0.9)) - 0.5, noise(q * vec2(2.2, 0.6) + vec2(t * 0.7, 3.0)) - 0.5);
    vec3 n = normalize(vec3(ripple.x * 0.12, 1.0, ripple.y * 0.18));
    vec3 v = normalize(vWorld - cameraPosition);
    vec3 r = reflect(v, n);
    r.y = abs(r.y);
    vec3 sky = skyAt(r, true);
    float fresnel = 0.35 + 0.65 * pow(1.0 - max(dot(-v, n), 0.0), 3.0);
    vec3 deep = mix(vec3(0.2, 0.32, 0.38), uFill * 0.6, 0.5);
    vec3 c = mix(deep, sky, fresnel);
    // Shimmer: streaks across the current.
    float streak = smoothstep(0.6, 0.9, noise(vec2(q.x * 0.4, q.y * 3.0 + t * 1.5)));
    c = mix(c, c * 1.18 + 0.04, streak * 0.35);
    // Glints: the sun caught on the ripples, as dabs of paint, strongest at sunset.
    float s = pow(max(dot(r, uSun), 0.0), 60.0) * (1.0 - uNight);
    float dab = smoothstep(0.55, 0.75, noise(q * 3.0 + t * 0.6));
    c += uSunColor * s * dab * (0.8 + 1.6 * uDusk);
    // The moon's path on the water at night.
    c += vec3(0.65, 0.72, 0.95) * pow(max(dot(r, uMoon), 0.0), 40.0) * dab * uNight * 0.8;
    // The banks: a darker pooled edge where the wash ends, softly into the land.
    float bank = abs(vUv.y - 0.5) * 2.0;
    c = mix(c, c * 0.7, smoothstep(0.7, 0.92, bank) * 0.6);
    gl_FragColor = vec4(c, (1.0 - smoothstep(0.88, 1.0, bank)) * 0.9);
}`,
    });
}

/** The paper pass: colour bleed, pigment pooled at edges (from depth), grain, the sun's painted bloom, mist in a cloud. */
function paperMaterial(target, camera) {
    return new THREE.ShaderMaterial({
        uniforms: {
            tColor: { value: target.texture }, tDepth: { value: target.depthTexture }, uRes: { value: new THREE.Vector2(1, 1) }, uNear: { value: camera.near }, uFar: { value: camera.far }, uScale: { value: 1 },
            uSunScreen: { value: new THREE.Vector2(0.5, 0.5) }, uFlare: { value: 0 }, uFlareColor: { value: hex(0xffb060) }, uMist: { value: 0 }, uMistColor: { value: hex(0xf4efe6) }, uNight: { value: 0 }, uAspect: { value: 1 },
        },
        vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
        fragmentShader: /* glsl */ `
#include <packing>
uniform sampler2D tColor, tDepth; uniform vec2 uRes, uSunScreen; uniform float uNear, uFar, uScale, uFlare, uMist, uNight, uAspect; uniform vec3 uFlareColor, uMistColor;
varying vec2 vUv;
${NOISE}
float depthAt(vec2 uv) { return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, uNear, uFar); }
void main() {
    vec2 px = uScale / uRes;
    float d = depthAt(vUv);
    vec2 o = px * 2.6;
    float dx = depthAt(vUv + vec2(o.x, 0.0)) + depthAt(vUv - vec2(o.x, 0.0)) - 2.0 * d;
    float dy = depthAt(vUv + vec2(0.0, o.y)) + depthAt(vUv - vec2(0.0, o.y)) - 2.0 * d;
    float edge = smoothstep(0.04, 0.3, (abs(dx) + abs(dy)) / max(d, 1.0));
    vec2 fc = vUv * uRes / uScale;
    vec2 wobble = (vec2(noise(fc / 38.0), noise(fc / 38.0 + 7.3)) - 0.5) * 2.4 * px * (0.6 + 1.6 * edge);
    vec3 c = texture2D(tColor, vUv + wobble).rgb;
    c = mix(c, c * c * 0.95, edge * 0.85 * (1.0 - uNight * 0.5));
    // The sun's bloom: a soft painted wash of light round it, strongest at sunset, and a light leak at that edge.
    vec2 toSun = (vUv - uSunScreen) * vec2(uAspect, 1.0);
    float bloom = exp(-dot(toSun, toSun) * 7.0) * (0.75 + 0.25 * fbm(fc / 60.0));
    c += uFlareColor * bloom * uFlare * 0.55;
    c = mix(c, c + uFlareColor * 0.2, smoothstep(0.6, 1.4, 1.0 - length(toSun) * 0.9) * uFlare * 0.4);
    // In a cloud: the world goes soft and pale for a moment.
    c = mix(c, uMistColor, uMist * (0.7 + 0.3 * fbm(fc / 90.0)));
    // Paper: grain and fibres, its warm tint, and a soft vignette.
    float grain = fbm(fc / 2.2) * 0.65 + noise(vec2(fc.x / 1.4, fc.y / 9.0)) * 0.35;
    c *= 0.93 + 0.14 * grain;
    c = mix(c, c * vec3(1.0, 0.97, 0.9), 0.15);
    float v = length(vUv - 0.5) * 1.35;
    c *= 1.0 - 0.2 * smoothstep(0.45, 1.0, v);
    gl_FragColor = vec4(c, 1.0);
}`,
    });
}

const FORK_X = 2.6; // a harmony fork's rings sit this far to the side, like a river parting round an island
const FLECKS = 18; // paper flecks in a catch's burst
const BURSTS = 16; // bursts kept at once

/**
 * The paper flight's scene: `update(state, beat, dt)` through the count-in and the flight, `rest(dt, { progress, voiced })`
 * while the plane waits on the grass for the singer's note, `finish(state)` for the constellation ending (it returns the
 * stars, `{ u, v, harmony }` from 0 to 1, for the share card), and `render`, `resize`, `dispose`. `lite` starts without the
 * reflection, the particles and the paper pass; a phone too slow for them drops them by itself. `paper` and `accent`
 * colour the plane.
 */
export function watercolorScene(canvas, course, { phone = false, still = false, lite = false, paper: paperColour = 0xf6ead3, accent = 0xd9583b } = {}) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: !phone, alpha: false, stencil: true });
    let ratio = Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 2);
    renderer.setPixelRatio(ratio);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 900);
    const disposables = [];
    const keep = (thing) => {
        disposables.push(thing);
        return thing;
    };
    let time = 0;
    let full = !lite; // the reflection and the particles
    let paper = !lite; // the fullscreen pass

    // The hour's uniforms, shared by every material (one object each, so setting it once relights everything).
    const U = {
        uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uLow: { value: new THREE.Color() }, uSunColor: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3() }, uMoon: { value: MOON.clone() },
        uLight: { value: new THREE.Vector3() }, uLightColor: { value: new THREE.Color() }, uFill: { value: new THREE.Color() }, uRim: { value: new THREE.Color() },
        uNight: { value: 0 }, uDusk: { value: 0 }, uTime: { value: 0 }, uStill: { value: still ? 1 : 0 }, uGlowNight: { value: 0 }, uHaze: { value: 1 }, uRingsIn: { value: 0 },
    };
    const sunDir = new THREE.Vector3();
    function light(p) {
        const day = dayAt(p);
        U.uTop.value.copy(day.top);
        U.uMid.value.copy(day.mid);
        U.uLow.value.copy(day.low);
        U.uSunColor.value.copy(day.sun);
        sunDir.set(-0.32, day.height, -1).normalize();
        U.uSun.value.copy(sunDir);
        U.uNight.value = day.night;
        U.uDusk.value = day.dusk;
        // The light falls from the sun by day and the moon by night.
        U.uLight.value.copy(sunDir.clone().setY(Math.max(day.height, 0.18)).normalize()).lerp(MOON, day.night).normalize();
        U.uLightColor.value.copy(day.sun).multiplyScalar(day.light).lerp(MOONLIGHT.clone().multiplyScalar(0.48), day.night);
        U.uFill.value.copy(day.fill);
        U.uRim.value.set(0xff9a5a).multiplyScalar(day.dusk * (1 - day.night) * 0.9).add(MOONLIGHT.clone().multiplyScalar(day.night * 0.25));
        return day;
    }
    let day = light(0);

    // Heights are relative to the course's lowest note, so moving the song to the singer's key never moves the world.
    const yOf = (midi) => (midi - course.low) * UNIT;
    const zOf = (beat) => -beat * BEAT;
    const melodyAt = (beat) => {
        let sum = 0;
        let weight = 0;
        for (const note of course.notes) {
            const d = Math.abs(note.beat + note.length / 2 - beat);
            const w = Math.exp(-(d * d) / 18);
            sum += w * note.midi;
            weight += w;
        }
        return weight ? sum / weight : course.low;
    };
    const bump = (x, z) => {
        const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
        return (s - Math.floor(s)) * 2 - 1;
    };
    // The valley follows the course's winding; the river winds along its floor.
    const riverX = (beat) => pathX(beat) + Math.sin(beat * 0.11) * 2.2;
    const riverWidth = (beat) => 4.5 + Math.sin(beat * 0.09 + 2) * 1.4;
    const floor = (beat) => yOf(melodyAt(beat)) - 7.5;
    const ground = (x, beat) => {
        const side = Math.max(0, Math.abs(x - pathX(beat)) - 6);
        const land = floor(beat) + side ** 1.25 * 0.22 + bump(Math.round(x), Math.round(beat * 2)) * 0.35 * Math.min(1, side / 4);
        const channel = Math.max(0, 1 - Math.abs(x - riverX(beat)) / (riverWidth(beat) * 0.85));
        return land - channel * channel * 1.4;
    };
    const riverY = (beat) => floor(beat) - 0.55;

    // The sky.
    const sky = new THREE.Mesh(keep(new THREE.SphereGeometry(600, 40, 20)), keep(skyMaterial(U)));
    sky.renderOrder = -1;
    scene.add(sky);

    // The land.
    const from = -12;
    const to = course.beats + 40;
    const sheet = keep(new THREE.PlaneGeometry(140, (to - from) * BEAT, phone ? 70 : 90, Math.round((to - from) * 1.4)));
    sheet.rotateX(-Math.PI / 2);
    const middle = ((from + to) / 2) * BEAT;
    const position = sheet.attributes.position;
    for (let i = 0; i < position.count; i++) {
        const x = position.getX(i);
        const z = position.getZ(i) - middle;
        position.setXYZ(i, x, ground(x, -z / BEAT), z);
    }
    sheet.computeVertexNormals();
    scene.add(new THREE.Mesh(sheet, keep(washMaterial(U, { lit: 0xc6d19a, shade: 0x86a38a, deep: 0x5a7680, kind: 0 }))));

    // Far ridges, each a paler wash.
    const ridgeMat = keep(washMaterial(U, { lit: 0x9e93bd, shade: 0x7d7aa4, deep: 0x5d5a86, kind: 1 }));
    for (let far = 0; far < 3; far++) {
        const shape = new THREE.Shape();
        const width = 1000;
        shape.moveTo(-width / 2, -30);
        for (let i = 0; i <= 60; i++) {
            const x = -width / 2 + (width * i) / 60;
            const s = Math.sin(i * 0.37 + far * 2) * 0.5 + Math.sin(i * 0.11 + far * 4.3) * 0.8;
            shape.lineTo(x, 16 + far * 10 + (24 + far * 12) * (0.55 + 0.3 * s));
        }
        shape.lineTo(width / 2, -30);
        shape.closePath();
        const ridge = new THREE.Mesh(keep(new THREE.ShapeGeometry(shape, 2)), ridgeMat);
        ridge.position.set(0, 0, zOf(course.beats) - 90 - far * 70);
        scene.add(ridge);
    }

    // The river: a strip on the valley floor, its mask in the stencil (where it shows), then the plane's reflection only
    // there, then the water over both.
    const riverGeometry = keep(new THREE.BufferGeometry());
    {
        const positions = [];
        const uvs = [];
        const index = [];
        const steps = Math.round((to - from) * 2);
        for (let i = 0; i <= steps; i++) {
            const beat = from + ((to - from) * i) / steps;
            const cx = riverX(beat);
            const w = riverWidth(beat);
            positions.push(cx - w, riverY(beat), zOf(beat), cx + w, riverY(beat), zOf(beat));
            uvs.push(i / steps, 0, i / steps, 1);
            if (i) index.push(2 * i - 2, 2 * i, 2 * i - 1, 2 * i - 1, 2 * i, 2 * i + 1);
        }
        riverGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        riverGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        riverGeometry.setIndex(index);
        riverGeometry.computeVertexNormals();
    }
    const riverMask = new THREE.Mesh(riverGeometry, keep(new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp })));
    riverMask.renderOrder = 1;
    scene.add(riverMask);
    const water = new THREE.Mesh(riverGeometry, keep(waterMaterial(U)));
    water.renderOrder = 3;
    scene.add(water);

    // Trees, painted on cards: pines, and round crowns, on the hills either side, clear of the way and the river.
    const card = keep(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0));
    const m = new THREE.Matrix4();
    const tint = new THREE.Color();
    const plant = (kind, count, { near, far, w, h, colours }) => {
        const mesh = new THREE.InstancedMesh(card, keep(treeMaterial(U, kind)), count);
        let n = 0;
        for (let i = 0; n < count && i < count * 3; i++) {
            const beat = -8 + ((i * 0.6180339 + kind * 0.31) % 1) * (course.beats + 34);
            const side = bump(i, kind + 1) > 0 ? 1 : -1;
            const x = pathX(beat) + side * (near + Math.abs(bump(i, kind + 7)) * (far - near));
            if (Math.abs(x - riverX(beat)) < riverWidth(beat) + 1.5) continue;
            const k = 0.75 + Math.abs(bump(i, 11)) * 0.7;
            m.makeScale(w * k, h * k * (0.85 + Math.abs(bump(i, 13)) * 0.35), 1).setPosition(x, ground(x, beat) - 0.3, zOf(beat));
            mesh.setMatrixAt(n, m);
            mesh.setColorAt(n, tint.set(colours[i % colours.length]).offsetHSL(bump(i, 17) * 0.02, 0, bump(i, 19) * 0.05));
            n += 1;
        }
        mesh.count = n;
        mesh.frustumCulled = false;
        scene.add(mesh);
    };
    plant(0, phone ? 260 : 460, { near: 8.5, far: 60, w: 1.7, h: 3.8, colours: [0x3f6b5c, 0x4c7a63, 0x355e5a, 0x5a7d5e] });
    plant(1, phone ? 200 : 340, { near: 8, far: 42, w: 3.2, h: 3.2, colours: [0x9cb86a, 0xb8c06a, 0x86a85e, 0xc9a85a, 0x7fa070] });

    // No arches: up close behind the plane they filled the screen (the art pass's shots). The phrases' moments are the
    // vista, the blooms and the turbo.

    // Clouds at several depths: far banks, near ones beside the way, and a few on it to fly through.
    const clouds = [];
    const cloudGeometry = keep(new THREE.PlaneGeometry(1, 1));
    const addCloud = (x, y, beat, w, h, through = false) => {
        const material = keep(cloudMaterial(U, clouds.length * 0.37 + 0.2));
        const mesh = new THREE.Mesh(cloudGeometry, material);
        mesh.scale.set(w, h, 1);
        mesh.position.set(x, y, zOf(beat));
        mesh.renderOrder = 4;
        scene.add(mesh);
        clouds.push({ mesh, material, through, home: x, drift: bump(clouds.length, 3) });
    };
    for (let i = 0; i < 14; i++) addCloud(bump(i, 1) * 70, yOf(course.high) + 10 + Math.abs(bump(i, 2)) * 18, -4 + i * (course.beats / 12), 30 + Math.abs(bump(i, 4)) * 30, 10 + Math.abs(bump(i, 6)) * 6);
    for (let i = 0; i < 10; i++) {
        const beat = 2 + i * (course.beats / 10);
        addCloud(pathX(beat) + (bump(i, 8) > 0 ? 1 : -1) * (9 + Math.abs(bump(i, 9)) * 10), yOf(course.low + 6 + Math.abs(bump(i, 10)) * 10), beat, 9 + Math.abs(bump(i, 12)) * 8, 4 + Math.abs(bump(i, 14)) * 3);
    }
    for (const beat of [course.beats * 0.2, course.beats * 0.47, course.beats * 0.86]) addCloud(pathX(beat), yOf(melodyAt(beat)), beat, 10, 4.5, true);
    // The vista: a bank of cloud ahead that opens as the highest phrase begins.
    const phrases = course.phrases.map(([a, b]) => {
        const inside = course.notes.filter((note) => note.beat >= a && note.beat < b);
        return { start: a, stop: b, mean: inside.reduce((t, n) => t + n.midi, 0) / Math.max(1, inside.length), last: course.notes.indexOf(inside.at(-1)) };
    });
    // The vista opens on the song's high point (its highest note, the longest of them), found from the song.
    const vistaBeat = course.peak?.beat ?? phrases.reduce((a, b) => (b.mean > a.mean ? b : a), phrases[0]).start;
    const vista = [-1, 1].map((side) => {
        const material = keep(cloudMaterial(U, side > 0 ? 0.81 : 0.53));
        const mesh = new THREE.Mesh(cloudGeometry, material);
        mesh.scale.set(46, 26, 1);
        mesh.renderOrder = 4;
        mesh.position.set(pathX(vistaBeat + 3) + side * 14, yOf(course.high) - 2, zOf(vistaBeat + 3));
        scene.add(mesh);
        return { mesh, side, home: pathX(vistaBeat + 3) };
    });

    // The rings: the tune's, and the harmony forks' to the side. Their reach is the wind's tolerance.
    const inner = course.tolerance * UNIT - 0.18;
    const outer = course.tolerance * UNIT + 0.62;
    const ringGeometry = keep(new THREE.RingGeometry(inner, outer, 64, 1));
    const makeRing = (note, i, fork) => {
        const material = keep(ringMaterial(U, ((i * 0.618) % 1) + 0.1 + (fork ? 0.3 : 0), { inner, outer, fork }));
        const mesh = new THREE.Mesh(ringGeometry, material);
        const beat = ringBeat(note);
        mesh.position.set(pathX(beat) + (fork ? FORK_X : 0), yOf(note.midi), zOf(beat));
        mesh.rotation.z = i * 1.3;
        mesh.renderOrder = 5;
        scene.add(mesh);
        return { mesh, material, shown: 'ahead', at: null, wobbleAt: null, home: mesh.position.clone(), midi: note.midi, beat: note.beat, fork };
    };
    const rings = course.notes.map((note, i) => makeRing(note, i, false));
    const forks = course.forks.map((note, i) => makeRing(note, i, true));
    const lastOf = new Map(phrases.map((phrase, k) => [phrase.last, BLOOMS[k % BLOOMS.length]]));

    // The liftoff ring, drawn round the plane as the singer's note steadies.
    const liftRing = new THREE.Mesh(ringGeometry, keep(ringMaterial(U, 0.05, { inner, outer })));
    liftRing.material.uniforms.uRingsIn = { value: 1 };
    liftRing.renderOrder = 6;
    scene.add(liftRing);

    // A bloom of colour at each phrase's last ring: a wet blot that spreads and fades.
    const blots = [];
    const blotGeometry = keep(new THREE.PlaneGeometry(1, 1));
    const blot = (at, colour) => {
        const material = keep(new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            uniforms: { uColor: { value: hex(colour) }, uAge: { value: 0 }, uSeed: { value: blots.length * 0.7 } },
            vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
            fragmentShader: /* glsl */ `uniform vec3 uColor; uniform float uAge, uSeed; varying vec2 vUv;
                ${NOISE}
                void main() { vec2 p = vUv - 0.5; float r = length(p) * 2.0; float v = 1.0 - r + (fbm(p * 4.0 + uSeed) - 0.5) * 0.7;
                float a = smoothstep(0.0, 0.25, v) * (1.0 - uAge); float edge = smoothstep(0.0, 0.06, v) - smoothstep(0.06, 0.25, v);
                if (a < 0.01) discard; gl_FragColor = vec4(mix(uColor, uColor * 0.7, edge), a * 0.6); }`,
        }));
        const mesh = new THREE.Mesh(blotGeometry, material);
        mesh.position.copy(at);
        mesh.position.z -= 0.2;
        mesh.renderOrder = 6;
        scene.add(mesh);
        blots.push({ mesh, material, born: time });
    };

    // Paper flecks when a ring is caught, in the hour's light: a pool of bursts.
    let flecks = null;
    {
        const positions = new Float32Array(BURSTS * FLECKS * 3);
        const dirs = [];
        const born = new Float32Array(BURSTS * FLECKS).fill(-10);
        for (let i = 0; i < BURSTS * FLECKS; i++) {
            const a = (i % FLECKS) / FLECKS * Math.PI * 2 + bump(i, 1);
            dirs.push(Math.cos(a) * (0.6 + Math.abs(bump(i, 2)) * 0.6), Math.sin(a) * (0.6 + Math.abs(bump(i, 3)) * 0.6), bump(i, 4) * 0.5);
        }
        const geometry = keep(new THREE.BufferGeometry());
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute('aDir', new THREE.Float32BufferAttribute(dirs, 3));
        geometry.setAttribute('aBorn', new THREE.BufferAttribute(born, 1));
        const material = keep(new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            uniforms: { ...U, uRatio: { value: ratio } },
            vertexShader: /* glsl */ `attribute vec3 aDir; attribute float aBorn; uniform float uTime, uRatio; varying float vLife; varying float vSeed;
                void main() { float age = uTime - aBorn; vLife = clamp(1.0 - age / 0.9, 0.0, 1.0) * step(0.0, age); vSeed = aDir.z;
                vec3 p = position + aDir * age * (3.0 - age * 1.6) + vec3(0.0, -age * age * 1.2, 0.0);
                vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
                gl_PointSize = vLife > 0.0 ? 70.0 * uRatio * (0.5 + 0.5 * vLife) / max(-mv.z, 1.0) : 0.0; }`,
            fragmentShader: /* glsl */ `uniform vec3 uLightColor, uSunColor; uniform float uNight; varying float vLife; varying float vSeed;
                void main() { vec2 q = gl_PointCoord - 0.5; float s = 1.0 - smoothstep(0.25, 0.5, max(abs(q.x + q.y * vSeed), abs(q.y)));
                if (vLife <= 0.0 || s <= 0.0) discard; vec3 c = mix(vec3(0.98, 0.95, 0.88), uSunColor, 0.35) * mix(vec3(1.0), uLightColor, 0.3);
                c = mix(c, vec3(1.0, 0.93, 0.66), uNight * 0.6); gl_FragColor = vec4(c, s * vLife * 0.9); }`,
        }));
        flecks = { geometry, positions, born, next: 0, points: new THREE.Points(geometry, material) };
        flecks.points.frustumCulled = false;
        flecks.points.renderOrder = 8;
        scene.add(flecks.points);
    }
    const burst = (at) => {
        if (!full || still) return;
        const k = flecks.next;
        flecks.next = (k + 1) % BURSTS;
        for (let i = 0; i < FLECKS; i++) {
            flecks.positions.set([at.x, at.y, at.z], (k * FLECKS + i) * 3);
            flecks.born[k * FLECKS + i] = time;
        }
        flecks.geometry.attributes.position.needsUpdate = true;
        flecks.geometry.attributes.aBorn.needsUpdate = true;
    };

    // The paper airplane: a dart folded from one sheet, wings a little raised, the keel under it. Each facet is its own
    // triangle, so each takes its own wash of light.
    const planeGeometry = keep(new THREE.BufferGeometry());
    {
        const nose = [0, 0, -0.95];
        const tailMid = [0, 0, 0.4];
        const keel = [0, -0.2, 0.32];
        const left = [-0.55, 0.07, 0.42];
        const right = [0.55, 0.07, 0.42];
        const leftFold = [-0.12, 0.02, 0.4];
        const rightFold = [0.12, 0.02, 0.4];
        planeGeometry.setAttribute('position', new THREE.Float32BufferAttribute([
            ...nose, ...leftFold, ...left, ...nose, ...tailMid, ...leftFold, ...nose, ...right, ...rightFold, ...nose, ...rightFold, ...tailMid, ...nose, ...keel, ...tailMid, ...nose, ...tailMid, ...keel,
        ], 3));
        planeGeometry.computeVertexNormals();
    }
    const planeMat = keep(planeMaterial(U, { paper: paperColour, accent }));
    const plane = new THREE.Mesh(planeGeometry, planeMat);
    plane.renderOrder = 7;
    scene.add(plane);
    const mirrorMat = keep(planeMaterial(U, { paper: paperColour, accent }));
    Object.assign(mirrorMat, { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc, depthTest: false, transparent: true, opacity: 0.6 });
    const mirror = new THREE.Mesh(planeGeometry, mirrorMat);
    mirror.renderOrder = 2;
    scene.add(mirror);

    // Its streamer: a strip of painted paper flecks from the tail, a little longer with each catch, shorter with a miss.
    const LINKS = 26;
    const SEGMENT = 0.16;
    const tail = Array.from({ length: LINKS }, () => ({ p: new THREE.Vector3(), was: new THREE.Vector3() }));
    const ribbon = keep(new THREE.BufferGeometry());
    const ribbonPositions = new Float32Array(LINKS * 2 * 3);
    ribbon.setAttribute('position', new THREE.BufferAttribute(ribbonPositions, 3));
    const ribbonUv = [];
    const ribbonIndex = [];
    for (let i = 0; i < LINKS; i++) {
        ribbonUv.push(i / (LINKS - 1), 0, i / (LINKS - 1), 1);
        if (i) ribbonIndex.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
    }
    ribbon.setAttribute('uv', new THREE.Float32BufferAttribute(ribbonUv, 2));
    ribbon.setIndex(ribbonIndex);
    const ribbonMat = keep(strokeMaterial(U, accent));
    ribbonMat.uniforms.uLength.value = 0;
    const ribbonMesh = new THREE.Mesh(ribbon, ribbonMat);
    ribbonMesh.frustumCulled = false;
    ribbonMesh.renderOrder = 7;
    scene.add(ribbonMesh);
    let tailReady = false;

    // The sight line: a thread of light from the plane, level, to the next ring.
    const THREAD = 14;
    const thread = keep(new THREE.BufferGeometry());
    const threadPositions = new Float32Array(THREAD * 2 * 3);
    thread.setAttribute('position', new THREE.BufferAttribute(threadPositions, 3));
    const threadUv = [];
    const threadIndex = [];
    for (let i = 0; i < THREAD; i++) {
        threadUv.push(i / (THREAD - 1), 0, i / (THREAD - 1), 1);
        if (i) threadIndex.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
    }
    thread.setAttribute('uv', new THREE.Float32BufferAttribute(threadUv, 2));
    thread.setIndex(threadIndex);
    const threadMat = keep(new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { ...U, uOn: { value: 0 } },
        vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `uniform float uOn, uNight; varying vec2 vUv;
            void main() { float side = abs(vUv.y - 0.5) * 2.0; float a = (1.0 - smoothstep(0.2, 1.0, side)) * smoothstep(0.0, 0.15, vUv.x) * (1.0 - smoothstep(0.7, 1.0, vUv.x));
            gl_FragColor = vec4(vec3(1.0, 0.93, 0.75), a * uOn * (0.35 + 0.25 * uNight)); }`,
    }));
    const threadMesh = new THREE.Mesh(thread, threadMat);
    threadMesh.frustumCulled = false;
    threadMesh.renderOrder = 6;
    scene.add(threadMesh);

    // Birds: brush-stroke Vs that fly alongside for a while and peel away (none with reduced motion). One flock lifts off
    // at the first catch; another keeps you company at sunset while you have four streamers or more.
    const birds = [];
    const flocks = [{ from: null, span: 10, side: 1 }, { from: course.beats * 0.5, span: course.beats * 0.2, side: -1, needs: 4 }];
    if (!still) {
        const wing = keep(new THREE.BufferGeometry());
        wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -0.32, 0.05, 0.1, -0.62, 0.1, 0.2, 0, 0, 0, 0.32, 0.05, 0.1, 0.62, 0.1, 0.2, 0, -0.04, 0.06, 0, -0.04, 0.06], 3));
        wing.setAttribute('aTip', new THREE.Float32BufferAttribute([0, 0.5, 1, 0, 0.5, 1, 0, 0], 1));
        wing.setIndex([0, 1, 6, 1, 2, 6, 3, 4, 7, 4, 5, 7]);
        flocks.forEach((flock, f) => {
            for (let i = 0; i < 6; i++) {
                const material = keep(new THREE.ShaderMaterial({
                    side: THREE.DoubleSide,
                    transparent: true,
                    uniforms: { ...U, uPhase: { value: i * 1.7 + f } },
                    vertexShader: /* glsl */ `attribute float aTip; uniform float uTime, uPhase; varying float vTip;
                        void main() { vTip = aTip; vec3 p = position; p.y += sin(uTime * 9.0 + uPhase) * 0.28 * aTip; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
                    fragmentShader: /* glsl */ `uniform float uDusk; varying float vTip; void main() { gl_FragColor = vec4(mix(vec3(0.24, 0.2, 0.24), vec3(0.1, 0.08, 0.14), uDusk), 0.85 - vTip * 0.25); }`,
                }));
                const mesh = new THREE.Mesh(wing, material);
                mesh.visible = false;
                scene.add(mesh);
                const row = Math.ceil(i / 2);
                birds.push({ mesh, flock, slot: new THREE.Vector3((i % 2 ? -1 : 1) * row * 0.9, -row * 0.25, row * 1.1), wobble: bump(i, f) * 3 });
            }
        });
    }

    // Fireflies at dusk and night along the valley (none with reduced motion: they'd flicker).
    let fireflies = null;
    if (!still) {
        const count = phone ? 60 : 110;
        const positions = [];
        const seeds = [];
        for (let i = 0; i < count; i++) {
            const beat = course.beats * (0.5 + Math.abs(bump(i, 21)) * 0.6);
            const x = riverX(beat) + bump(i, 23) * 9;
            positions.push(x, ground(x, beat) + 0.6 + Math.abs(bump(i, 25)) * 3, zOf(beat));
            seeds.push(Math.abs(bump(i, 27)) * 10);
        }
        const geometry = keep(new THREE.BufferGeometry());
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1));
        const material = keep(new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            uniforms: { ...U, uRatio: { value: ratio } },
            vertexShader: /* glsl */ `attribute float aSeed; uniform float uTime, uNight, uDusk, uRatio; varying float vGlow;
                void main() { vec3 p = position + vec3(sin(uTime * 0.7 + aSeed) * 0.6, sin(uTime * 0.9 + aSeed * 2.0) * 0.4, cos(uTime * 0.6 + aSeed) * 0.6);
                vGlow = clamp(uNight * 1.3 + uDusk * 0.3 - 0.2, 0.0, 1.0) * (0.45 + 0.55 * max(0.0, sin(uTime * 1.6 + aSeed * 3.0)));
                vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = vGlow > 0.0 ? 60.0 * uRatio / max(-mv.z, 1.0) : 0.0; }`,
            fragmentShader: /* glsl */ `varying float vGlow; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = (1.0 - smoothstep(0.0, 1.0, d)) * vGlow; if (a < 0.01) discard; gl_FragColor = vec4(mix(vec3(1.0, 0.85, 0.35), vec3(1.0, 1.0, 0.8), 1.0 - d), a); }`,
        }));
        fireflies = new THREE.Points(geometry, material);
        fireflies.frustumCulled = false;
        fireflies.renderOrder = 8;
        scene.add(fireflies);
    }

    // The paper pass.
    const depthTexture = new THREE.DepthTexture(1, 1);
    depthTexture.format = THREE.DepthStencilFormat;
    depthTexture.type = THREE.UnsignedInt248Type;
    const target = keep(new THREE.WebGLRenderTarget(1, 1, { depthTexture, stencilBuffer: true }));
    const paperMat = keep(paperMaterial(target, camera));
    const paperScene = new THREE.Scene();
    paperScene.add(new THREE.Mesh(keep(new THREE.PlaneGeometry(2, 2)), paperMat));
    const paperCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const slow = { frames: 0, seconds: 0, step: 0 };

    // The camera (the review's numbers): low and level behind the plane, half-following it up from the phrase's middle,
    // and widening and pulling back as the plane climbs, from a spring on the last second's highest point.
    const cam = { x: null, y: null, peaks: [], h: 0, v: 0, vista: 0 };
    let baseFov = 60;
    let finished = null;
    let sway = 0;
    let bob = 0;
    let bobV = 0;
    let climb = 0;
    const look = new THREE.Vector3();
    const sunScreen = new THREE.Vector3();
    const reach = still ? 0.5 : 1;
    // The boost: faked speed, never re-timed rings. `full` widens the view and lets the plane pull away; `small` streaks only.
    const boost = { small: 0, full: 0, kick: 0, was: null };
    const streaks = [];
    if (!still) {
        const geometry = keep(new THREE.PlaneGeometry(0.03, 2.2).rotateX(-Math.PI / 2));
        const material = keep(new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            uniforms: { uOn: { value: 0 } },
            vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
            fragmentShader: /* glsl */ `uniform float uOn; varying vec2 vUv; void main() { gl_FragColor = vec4(1.0, 0.98, 0.92, sin(vUv.y * 3.14159) * 0.5 * uOn); }`,
        }));
        for (let i = 0; i < 14; i++) {
            const mesh = new THREE.Mesh(geometry, material);
            mesh.renderOrder = 9;
            scene.add(mesh);
            streaks.push({ mesh, ahead: 3 + i * 2.2, x: bump(i, 2) * 3.4, y: bump(i, 9) * 2.4 + 0.3 });
        }
        boost.streakMat = material;
    }

    function resize() {
        const w = canvas.clientWidth || window.innerWidth;
        const h = canvas.clientHeight || window.innerHeight;
        renderer.setPixelRatio(ratio);
        renderer.setSize(w, h, false);
        target.setSize(Math.round(w * ratio), Math.round(h * ratio));
        paperMat.uniforms.uRes.value.set(w * ratio, h * ratio);
        paperMat.uniforms.uScale.value = Math.max(1, ratio);
        paperMat.uniforms.uAspect.value = w / h;
        camera.aspect = w / h;
        baseFov = w < h ? 72 : 58;
        camera.fov = baseFov;
        camera.updateProjectionMatrix();
    }
    resize();

    function swingTail(foot, dt) {
        if (!tailReady || still) {
            tail.forEach((link, i) => {
                link.p.set(foot.x, foot.y, foot.z + i * SEGMENT * (1 + 0.6 * Math.max(boost.small, boost.full)));
                link.was.copy(link.p);
            });
            tailReady = true;
            if (still) return;
        }
        const step = Math.min(dt, 1 / 30);
        tail[0].p.copy(foot);
        const push = new THREE.Vector3();
        const pull = Math.max(boost.small, boost.full);
        for (let i = 1; i < LINKS; i++) {
            const link = tail[i];
            const v = link.p.clone().sub(link.was).multiplyScalar(0.88);
            link.was.copy(link.p);
            push.set(Math.sin(time * 2.4 + i * 0.45) * 1.4 * (1 - pull * 0.8), -0.6 * (1 - pull), 7 + pull * 14).multiplyScalar(step * step);
            link.p.add(v).add(push);
        }
        for (let k = 0; k < 3; k++) {
            for (let i = 1; i < LINKS; i++) {
                const a = tail[i - 1].p;
                const b2 = tail[i].p;
                const d = b2.clone().sub(a);
                const len = d.length() || 1;
                b2.copy(a).add(d.multiplyScalar((SEGMENT * (1 + 0.6 * Math.max(boost.small, boost.full))) / len));
            }
        }
    }

    /** Where the plane is: on the way at `beat`, to the side when it follows a harmony fork. */
    const planeAt = (beat, y, lane) => new THREE.Vector3(pathX(beat) + lane * FORK_X, y, zOf(beat));

    function placePlane(at, beat, dt, state) {
        // Banking into the way's turns, the nose up on a climb and down on a dive, a wobble with an unsteady voice.
        const turn = pathX(beat + 0.6) - 2 * pathX(beat) + pathX(beat - 0.6);
        const shake = state?.shake ?? 0;
        const flutter = still ? 0 : (Math.sin(sway * 1.7) * 0.03 + Math.sin(sway * 23) * 0.05 * shake);
        plane.position.copy(at);
        plane.position.y += bob;
        const climbRate = state ? (state.heard ?? state.y) - state.y : 0;
        plane.rotation.set(Math.max(-0.45, Math.min(0.45, climbRate * 0.12)) + flutter, (pathX(beat + 0.5) - pathX(beat - 0.5)) * -0.35, -turn * 6 + flutter * 0.6);
        bobV += (-bob * 60 - bobV * 9) * dt;
        bob += bobV * dt;
    }

    function streamerFrom(dt, count, glow) {
        const foot = new THREE.Vector3(0, -0.02, 0.42).applyEuler(plane.rotation).add(plane.position);
        swingTail(foot, dt);
        tail.forEach((link, i) => {
            const width = 0.06 * (1 - (i / LINKS) * 0.5);
            ribbonPositions.set([link.p.x - width, link.p.y, link.p.z, link.p.x + width, link.p.y, link.p.z], i * 6);
        });
        ribbon.attributes.position.needsUpdate = true;
        const length = count / 8;
        ribbonMat.uniforms.uLength.value += (length - ribbonMat.uniforms.uLength.value) * Math.min(1, dt * 4);
        ribbonMat.uniforms.uGlow.value += ((glow ? 1 : 0) - ribbonMat.uniforms.uGlow.value) * Math.min(1, dt * 8);
    }

    function cameraFollow(at, planeY, beat, dt, phraseMid) {
        const h01 = Math.min(1, Math.max(0, (planeY - yOf(course.low)) / Math.max(1, yOf(course.high) - yOf(course.low))));
        cam.peaks = [...cam.peaks.filter((p) => time - p.t <= 1), { t: time, h: h01 }];
        const peak = Math.max(...cam.peaks.map((p) => p.h));
        // A critically damped spring: about 0.6 s going up, 1.0 s coming down.
        const omega = 2 / (peak > cam.h ? 0.6 : 1.0);
        cam.v += (omega * omega * (peak - cam.h) - 2 * omega * cam.v) * dt;
        cam.h += cam.v * dt;
        const inVista = beat >= vistaBeat - 1 && beat < vistaBeat + (course.peak?.length ?? 4) + 1;
        cam.vista += ((inVista ? 1 : 0) - cam.vista) * Math.min(1, dt * 0.8);
        const k = Math.max(THREE.MathUtils.smoothstep(cam.h, 0.35, 1.0), cam.vista * 1.2);
        const back = 6.5 + 5.5 * k * reach + (still ? 0 : 1.5 * boost.full);
        const up = 0.6 + 1.6 * k * reach;
        // Half-follow: from the phrase's middle, 40% toward the plane, so the plane visibly climbs on the screen.
        const followY = phraseMid + (planeY - phraseMid) * 0.4;
        cam.y = cam.y === null ? followY : cam.y + (followY - cam.y) * Math.min(1, dt * 2.5);
        cam.x = cam.x === null ? at.x : cam.x + (at.x - cam.x) * Math.min(1, dt * 2);
        const shake = still ? 0 : 0.03 * boost.kick;
        camera.position.set(cam.x + Math.sin(time * 61) * shake, cam.y + up + Math.sin(time * 47 + 1) * shake, at.z + back);
        look.set(pathX(beat + 3), cam.y + up * 0.55, at.z - 12);
        camera.lookAt(look);
        const fov = baseFov + (still ? 0 : 8 * Math.min(1, k) + 12 * boost.full);
        if (Math.abs(camera.fov - fov) > 0.01) {
            camera.fov = fov;
            camera.updateProjectionMatrix();
        }
        U.uHaze.value = 1 + 0.4 * Math.min(1, k);
    }

    function lighting(p) {
        day = light(p);
        camera.updateMatrixWorld();
        sky.position.copy(camera.position);
        sunScreen.copy(camera.position).addScaledVector(sunDir, 500).project(camera);
        const facing = camera.getWorldDirection(new THREE.Vector3()).dot(sunDir);
        paperMat.uniforms.uSunScreen.value.set(sunScreen.x * 0.5 + 0.5, sunScreen.y * 0.5 + 0.5);
        paperMat.uniforms.uFlare.value = Math.max(0, facing) * (0.25 + day.dusk) * (1 - day.night);
        paperMat.uniforms.uFlareColor.value.copy(day.sun);
        paperMat.uniforms.uMistColor.value.copy(day.low).lerp(new THREE.Color(0xf6f1e8), 0.5 * (1 - day.night));
        paperMat.uniforms.uNight.value = day.night;
    }

    const phraseMidAt = (beat) => {
        const phrase = phrases.find((ph) => beat < ph.stop) ?? phrases.at(-1);
        return yOf(phrase.mean);
    };

    /** The plane on the grass before the song: lifting at once with any voice, a ring drawing itself as the note steadies. */
    function rest(dt, { progress = 0, voiced = false } = {}) {
        time += still ? 0 : dt;
        U.uTime.value = time;
        sway += dt;
        const beat = -course.beatsPerBar - 1;
        const grass = ground(pathX(beat), beat) + 0.25;
        const lift = (rest.lift ?? 0) + ((voiced ? 1 : 0) - (rest.lift ?? 0)) * Math.min(1, dt * 4);
        rest.lift = lift;
        const y = grass + lift * (1.2 + progress * 1.8);
        placePlane(planeAt(beat, y, 0), beat, dt, null);
        if (lift < 0.05) plane.rotation.set(0.04, 0, 0.02); // at rest, nose down a little on the grass
        streamerFrom(dt, 0, false);
        liftRing.visible = progress > 0;
        liftRing.position.set(plane.position.x, plane.position.y, plane.position.z - 0.2);
        liftRing.material.uniforms.uDraw.value = progress;
        liftRing.material.uniforms.uLitAmount.value = progress >= 1 ? 1 : 0;
        threadMat.uniforms.uOn.value = 0;
        mirror.visible = false;
        cameraFollow(plane.position, grass + 1.5, beat, dt, grass + 1.5);
        lighting(0);
        U.uRingsIn.value = Math.max(0, U.uRingsIn.value - dt);
    }

    function update(state, beat, dt) {
        time += still ? 0 : dt;
        U.uTime.value = time;
        sway += dt;
        U.uRingsIn.value = Math.min(1, U.uRingsIn.value + dt * (still ? 10 : 1));
        liftRing.visible = liftRing.visible && U.uRingsIn.value < 1;
        if (liftRing.visible) liftRing.material.uniforms.uEmph.value = 1 - U.uRingsIn.value;
        if (finished) {
            finishing(dt);
            return;
        }
        // On the last note, held steady, the plane climbs gently for as long as it's held.
        const last = course.notes.at(-1);
        climb = beat >= last.beat && state.glow ? climb + dt * 0.9 : climb * (1 - Math.min(1, dt * 2));
        const y = yOf(state.y) + climb;
        const at = planeAt(beat, y, state.lane);
        placePlane(at, beat, dt, state);
        mirror.visible = full;
        mirror.position.set(plane.position.x, 2 * riverY(beat) - plane.position.y, plane.position.z);
        mirror.rotation.set(-plane.rotation.x, plane.rotation.y, -plane.rotation.z);
        mirror.scale.set(1, -1, 1);
        // The boost: in over 0.4 s, settling back over 0.8 s; a kick each time it starts.
        const easeTo = (value, on) => value + ((on ? 1 : 0) - value) * Math.min(1, dt / (on ? 0.4 : 0.8) * 2.2);
        boost.small = easeTo(boost.small, !!state.boost);
        boost.full = easeTo(boost.full, state.boost === 'full');
        if (state.boost === 'full' && boost.was !== 'full') boost.kick = 1;
        boost.was = state.boost;
        boost.kick = Math.max(0, boost.kick - dt / 0.8);
        streamerFrom(dt, Math.max(state.streamers, state.boost ? 8 : 0), state.glow);
        if (boost.streakMat) boost.streakMat.uniforms.uOn.value = Math.max(boost.small * 0.7, boost.full);
        streaks.forEach((streak) => {
            streak.ahead -= dt * BEAT / course.secondsPerBeat * 3; // the near layer streams past at three times the plane's speed
            if (streak.ahead < -7) streak.ahead += 32;
            streak.mesh.position.set(at.x + streak.x, plane.position.y + streak.y, at.z - streak.ahead);
            streak.mesh.visible = boost.small > 0.02;
        });

        // The rings: the next three bright, the rest faint dots; the next fills while the plane's line runs through it.
        const ahead = [];
        state.rings.forEach((ring, i) => {
            if (ring.state === 'ahead') ahead.push(i);
        });
        const emphasis = (i) => [1, 0.6, 0.4][ahead.indexOf(i)] ?? 0.12;
        const next = ahead[0];
        const lineY = plane.position.y;
        const nextZ = next === undefined ? at.z - 12 : rings[next].home.z;
        const show = (shown, ring, i, emph, isNext) => {
            if (shown.shown !== ring.state) {
                shown.shown = ring.state;
                if (ring.state === 'through') shown.at = time;
                else if (ring.state === 'missed' || ring.state === 'other') shown.material.uniforms.uMissed.value = 1;
            }
            shown.material.uniforms.uEmph.value += ((ring.state === 'ahead' ? emph : 1) - shown.material.uniforms.uEmph.value) * Math.min(1, dt * 6);
            const filled = isNext && Math.abs(lineY - shown.home.y) <= course.tolerance * UNIT ? 1 : 0;
            shown.material.uniforms.uFillAmount.value += (filled - shown.material.uniforms.uFillAmount.value) * Math.min(1, dt * 10);
            if (shown.at !== null) {
                const k = Math.min(1, (time - shown.at) / 0.45);
                shown.material.uniforms.uLitAmount.value = Math.min(1, k * 3);
                if (!still) shown.mesh.scale.setScalar(1 + 0.25 * Math.sin(k * Math.PI));
            } else if (shown.wobbleAt !== null && !still) {
                const k = (time - shown.wobbleAt) / 0.5;
                shown.mesh.rotation.z = i * 1.3 + (k < 1 ? Math.sin(k * 25) * 0.25 * (1 - k) : 0);
                shown.mesh.scale.setScalar(k < 1 ? 1 + Math.sin(k * 18) * 0.06 * (1 - k) : 1);
            }
        };
        rings.forEach((shown, i) => show(shown, state.rings[i], i, emphasis(i), i === next));
        forks.forEach((shown, i) => show(shown, state.forks[i], i, emphasis(course.forks[i].pair), course.forks[i].pair === next));
        for (const event of state.events) {
            const shown = event.fork ? forks[event.index] : rings[event.index];
            if (event.type === 'catch') {
                burst(shown.mesh.position);
                bobV += still ? 0 : 3.2;
                if (!event.fork && lastOf.has(event.index)) blot(shown.mesh.position, lastOf.get(event.index));
            } else if (event.type === 'near') shown.wobbleAt = time;
        }
        // The thread: level from the plane to the next ring's distance, following the way.
        threadMat.uniforms.uOn.value += ((next === undefined ? 0 : 1) - threadMat.uniforms.uOn.value) * Math.min(1, dt * 4);
        for (let i = 0; i < THREAD; i++) {
            const k = i / (THREAD - 1);
            const z = at.z - 0.9 + (nextZ - (at.z - 0.9)) * k;
            const x = pathX(-z / BEAT) + state.lane * FORK_X;
            threadPositions.set([x, lineY - 0.025, z, x, lineY + 0.025, z], i * 6);
        }
        thread.attributes.position.needsUpdate = true;

        blots.forEach((b2) => {
            const age = Math.min(1, (time - b2.born) / 1.6);
            b2.material.uniforms.uAge.value = still ? Math.max(0, age * 2 - 1) : age;
            b2.mesh.scale.setScalar(still ? 3 : 1.5 + age * 4);
            b2.mesh.visible = age < 1;
            b2.mesh.quaternion.copy(camera.quaternion);
        });

        // Clouds face you and drift; those on the way thin to a mist as you pass through.
        let mist = 0;
        clouds.forEach((cloud) => {
            cloud.mesh.quaternion.copy(camera.quaternion);
            if (!still) cloud.mesh.position.x = cloud.home + Math.sin(time * 0.05 + cloud.drift * 6) * 2;
            if (cloud.through) {
                const d = Math.abs(cloud.mesh.position.z - camera.position.z);
                mist = Math.max(mist, Math.max(0, 1 - d / 5) * (Math.abs(cloud.mesh.position.y - camera.position.y) < 4 ? 1 : 0));
            }
        });
        const open = still ? (beat >= vistaBeat ? 1 : 0) : THREE.MathUtils.smoothstep(beat, vistaBeat - 3, vistaBeat + 0.5);
        vista.forEach((cloud) => {
            cloud.mesh.quaternion.copy(camera.quaternion);
            cloud.mesh.position.x = cloud.home + cloud.side * (14 + open * 40);
        });

        // Birds: the first flock lifts at your first catch; the second flies beside you at sunset while you have four or
        // more streamers. Each peels away up and out at the end of its time.
        if (flocks[0].from === null && state.events.some((e) => e.type === 'catch')) flocks[0].from = beat;
        birds.forEach((bird) => {
            const { flock } = bird;
            const u = flock.from === null ? -1 : (beat - flock.from) / flock.span;
            bird.mesh.visible = full && u > 0 && u < 1 && (!flock.needs || state.streamers >= flock.needs || u > 0.75);
            if (!bird.mesh.visible) return;
            const away = Math.max(0, u - 0.75) * 4;
            const centre = new THREE.Vector3(at.x + flock.side * (4.5 + away * 10), plane.position.y + 2.6 + away * 5 + Math.sin(time * 0.8) * 0.4, at.z - 5 - u * 4 - away * 12);
            bird.mesh.position.copy(centre).add(bird.slot).add(new THREE.Vector3(Math.sin(time * 1.3 + bird.wobble) * 0.25, Math.sin(time * 1.7 + bird.wobble) * 0.2, 0));
            bird.mesh.rotation.set(0.1, flock.side * 0.25, Math.sin(time + bird.wobble) * 0.15);
        });
        if (fireflies) fireflies.visible = full;
        flecks.points.visible = full;

        cameraFollow(at, plane.position.y, beat, dt, phraseMidAt(beat));
        lighting(Math.max(0, beat) / course.beats);
        paperMat.uniforms.uMist.value = mist;
        state.events.length = 0;

        // Too slow (under about 35 frames a second over 150 frames of flight): first the reflection and the particles go,
        // then the paper pass and the pixel ratio.
        if (beat > 0 && slow.step < 2) {
            slow.frames += 1;
            slow.seconds += dt;
            if (slow.frames === 150) {
                if (slow.seconds / 150 > 1 / 35) {
                    if (full) full = false;
                    else {
                        paper = false;
                        ratio = 1;
                        resize();
                    }
                    slow.step += 1;
                }
                slow.frames = 0;
                slow.seconds = 0;
            }
        }
    }

    // The ending: night has come. The rings you caught rise and become stars, placed by the beat they were sung on and how
    // high, so the stars are the melody you sang; a stroke of light joins them. Missed rings leave no star.
    let stars = null;
    function finish(state) {
        const caught = [
            ...state.rings.map((ring, i) => ({ ring, shown: rings[i], harmony: false })),
            ...state.forks.map((ring, i) => ({ ring, shown: forks[i], harmony: true })),
        ].filter((c) => c.ring.state === 'through').sort((a, b) => a.shown.beat - b.shown.beat);
        [...rings, ...forks].forEach((shown) => {
            if (!caught.some((c) => c.shown === shown)) shown.mesh.visible = false;
        });
        const portrait = camera.aspect < 1;
        const endBeat = course.beats;
        const from = camera.position.clone();
        const fromLook = look.clone();
        const eye = new THREE.Vector3(pathX(endBeat), yOf((course.low + course.high) / 2) + 3, zOf(endBeat) + 10);
        const toward = new THREE.Vector3(0, 0.6, -1).normalize();
        const centre = eye.clone().addScaledVector(toward, 140);
        const right = new THREE.Vector3(1, 0, 0);
        const up = new THREE.Vector3().crossVectors(right, toward).negate().normalize();
        const W = portrait ? 80 : 170;
        const H = portrait ? 110 : 66;
        const slots = caught.map((c) => {
            const u = c.shown.beat / course.beats;
            const v = (c.shown.midi - course.low) / (course.high - course.low);
            return { ...c, u, v, to: centre.clone().addScaledVector(right, (u - 0.5) * W).addScaledVector(up, (v - 0.5) * H), from: c.shown.mesh.position.clone() };
        });
        // The stars, and the stroke of light through them.
        const geometry = keep(new THREE.BufferGeometry());
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(slots.flatMap((s) => [s.to.x, s.to.y, s.to.z]), 3));
        geometry.setAttribute('aHarmony', new THREE.Float32BufferAttribute(slots.map((s) => (s.harmony ? 1 : 0)), 1));
        geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(slots.map((s, i) => i * 0.37), 1));
        const material = keep(new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            uniforms: { ...U, uIn: { value: 0 }, uRatio: { value: ratio } },
            vertexShader: /* glsl */ `attribute float aHarmony, aSeed; uniform float uIn, uRatio, uTime, uStill; varying float vHarmony; varying float vOn;
                void main() { vHarmony = aHarmony; vOn = clamp(uIn * 2.0 - aSeed * 0.08, 0.0, 1.0); float tw = uStill > 0.5 ? 1.0 : 0.85 + 0.15 * sin(uTime * 2.0 + aSeed * 7.0);
                vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = 900.0 * uRatio * vOn * tw / max(-mv.z, 1.0); }`,
            fragmentShader: /* glsl */ `varying float vHarmony; varying float vOn; void main() { vec2 q = gl_PointCoord - 0.5; float r = length(q);
                float rays = max(0.0, 1.0 - abs(q.x) * 14.0) * max(0.0, 1.0 - abs(q.y) * 2.2) + max(0.0, 1.0 - abs(q.y) * 14.0) * max(0.0, 1.0 - abs(q.x) * 2.2);
                float a = (1.0 - smoothstep(0.0, 0.18, r)) + rays * 0.7 + (1.0 - smoothstep(0.0, 0.5, r)) * 0.25; if (a * vOn < 0.01) discard;
                vec3 c = mix(vec3(1.0, 0.86, 0.5), vec3(0.55, 0.95, 0.88), vHarmony); gl_FragColor = vec4(mix(c, vec3(1.0), 1.0 - smoothstep(0.0, 0.12, r)), a * vOn); }`,
        }));
        const points = new THREE.Points(geometry, material);
        points.frustumCulled = false;
        points.renderOrder = 10;
        scene.add(points);
        let line = null;
        if (slots.length > 1) {
            const curve = new THREE.CatmullRomCurve3(slots.map((s) => s.to));
            const samples = curve.getSpacedPoints(slots.length * 8);
            const positions = [];
            const uvs = [];
            const index = [];
            samples.forEach((pt, i) => {
                const k = i / (samples.length - 1);
                const w = (portrait ? 0.7 : 1.1) * (0.7 + 0.3 * Math.sin(k * Math.PI));
                positions.push(pt.x - up.x * w, pt.y - up.y * w, pt.z - up.z * w, pt.x + up.x * w, pt.y + up.y * w, pt.z + up.z * w);
                uvs.push(k, 0, k, 1);
                if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
            });
            const lineGeometry = keep(new THREE.BufferGeometry());
            lineGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
            lineGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
            lineGeometry.setIndex(index);
            line = new THREE.Mesh(lineGeometry, keep(strokeMaterial(U, 0xffe6a0, { light: true })));
            line.material.uniforms.uReveal.value = 0;
            line.renderOrder = 9;
            line.frustumCulled = false;
            scene.add(line);
        }
        stars = { slots, material, line, at: 0, from, fromLook, eye, centre, glide: plane.position.clone() };
        mirror.visible = false;
        threadMat.uniforms.uOn.value = 0;
        finished = true;
        lighting(1);
        return slots.map((s) => ({ u: s.u, v: s.v, harmony: s.harmony }));
    }

    function finishing(dt) {
        const s = stars;
        s.at = Math.min(1, s.at + dt / (still ? 0.001 : 3.2));
        const e = s.at < 0.5 ? 2 * s.at * s.at : 1 - (-2 * s.at + 2) ** 2 / 2;
        camera.position.lerpVectors(s.from, s.eye, e);
        look.lerpVectors(s.fromLook, s.centre, e);
        camera.lookAt(look);
        // The caught rings rise, one after another, and become their stars.
        s.slots.forEach((slot, i) => {
            const k = Math.min(1, Math.max(0, (s.at * 1.4 - i * 0.012)));
            const arc = Math.sin(k * Math.PI) * 6;
            slot.shown.mesh.position.lerpVectors(slot.from, slot.to, k).add(new THREE.Vector3(0, arc, 0));
            slot.shown.mesh.scale.setScalar(1 - k * 0.8);
            slot.shown.mesh.visible = k < 0.98;
            slot.shown.mesh.quaternion.copy(camera.quaternion);
        });
        s.material.uniforms.uIn.value = Math.min(1, s.at * 1.25);
        if (s.line) s.line.material.uniforms.uReveal.value = Math.max(0, (s.at - 0.45) / 0.55) * 1.02;
        // The plane glides on, up into the night.
        s.glide.add(new THREE.Vector3(0, 0.9, -3.5).multiplyScalar(dt * (still ? 0 : 1)));
        plane.position.copy(s.glide);
        plane.visible = s.at < 0.85;
        ribbonMesh.visible = plane.visible;
        U.uTime.value = time += still ? 0 : dt;
        lighting(1);
        paperMat.uniforms.uMist.value = 0;
    }

    function render() {
        if (!paper) {
            renderer.setRenderTarget(null);
            renderer.render(scene, camera);
            return;
        }
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
        renderer.render(paperScene, paperCamera);
    }

    return {
        update,
        rest,
        finish,
        resize,
        render,
        painted: () => paper,
        dispose() {
            disposables.forEach((thing) => thing.dispose());
            renderer.dispose();
        },
    };
}
