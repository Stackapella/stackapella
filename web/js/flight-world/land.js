// The ground, painted (docs/fly-worlds-plan.md): meadow, forest floor, fields, rock in its beds, gravel by the
// water, and the water itself with the mountains standing on their heads in it. Wind runs through the grass in long waves and the
// shadows of clouds cross it all. One sheet cut in pieces, fine where you pass close and coarse where you never will.

import * as THREE from 'three';
import { HAND, LEAVES, PAINT, pigment, SURFACE } from './paint.js';
import { SKY } from './sky.js';
import { BEFORE, REACH } from './lay.js';
import { BROOK } from './life/landmap.js';
import { LIVING } from './life/landmap.js';
import { LISTEN } from './life/listen.js';
import { BURSTS } from './wonders/farewell.js';
import { MIRROR, RANGE, RANGE_HEAD } from './range.js';

const RISES = [44, 90]; // units off: where a gorge's walls stand, and where they begin to come up
const SEEN = 610; // units the sheet is drawn to, before it sinks away
/** How far the land has gone down over the edge of sight at `z`, and everything on it. */
export const SUNK = `float sunk(float z) { float gone = smoothstep(${(SEEN - 110).toFixed(1)}, ${SEEN.toFixed(1)}, cameraPosition.z - z); return gone * gone * 70.0; }
// A gorge's walls lie low in the valley from far off, and come up out of the haze as you come to them: how much of them isn't there yet.
float unrisen(float z) { return smoothstep(${RISES[0].toFixed(1)}, ${RISES[1].toFixed(1)}, cameraPosition.z - z + 26.0 * (1.0 - smoothstep(0.0, 24.0, -cameraPosition.z))); } // and notYet (paint.js)`;
/** The same, for whatever is set down frame by frame: how much of a gorge's walls isn't there yet at `z`, seen from `eye` (z). */
export function unrisen(z, eye) {
    const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    return smooth(RISES[0], RISES[1], eye - z + 26 * (1 - smooth(0, 24, -eye)));
}

/** Whether a field's edge runs through here (the same patchwork the ground's paint draws), for its hedge. */
export function hedgeAt(x, z) {
    let f = (0.94 * x - 0.34 * z + 3 * Math.sin(z * 0.05)) / 17;
    const g = (0.34 * x + 0.94 * z + 3 * Math.sin(x * 0.06)) / 22;
    f += Math.floor(g) * 0.43;
    const edge = (v, size) => Math.min(v - Math.floor(v), 1 - (v - Math.floor(v))) * size;
    return Math.min(edge(f, 17), edge(g, 22)) < 0.7;
}

function material(U, pigments, lastDrop) {
    const color = (hex) => ({ value: pigment(hex) });
    const colors = (list, n = list.length) => ({ value: Array.from({ length: n }, (_, i) => pigment(list[i % list.length])) });
    return new THREE.ShaderMaterial({
        uniforms: {
            ...U, uLastDrop: { value: lastDrop }, uGrass: color(pigments.lit), uGrassShade: color(pigments.shade), uDry: color(pigments.dry), uSecond: { value: pigments.second ?? 0 }, uWash: { value: new THREE.Vector3(...(pigments.wash ?? [0.62, 0.76, 0.6])) }, uRock: color(pigments.crag ?? pigments.rock), uHeath: color(pigments.heath), uFlower: colors(pigments.flower), uCrop: colors(pigments.crop), uRow: colors(pigments.row), uDeep: color(pigments.deep),
            uCanopy: colors(pigments.leaves.round, 4), uCanopyDark: colors(pigments.leaves.pine, 3), uSnow: { value: pigments.snow }, uPetal: color(pigments.leaves.blossom[1]),
        },
        vertexShader: /* glsl */ `
attribute vec4 aGrows; attribute vec4 aShore; attribute float aWalls; varying vec4 vGrows; varying vec4 vShore; varying vec2 vWalls; varying float vPour;
${SURFACE}
${SUNK}
void main() { vGrows = aGrows; vShore = aShore; vPour = max(-aWalls, 0.0); vec3 p = position; float un = smoothstep(0.5, 4.0, aWalls) * unrisen(p.z); vWalls = vec2(smoothstep(1.0, 6.0, aWalls), un); vShore.w *= 1.0 - un;
    p.y -= sunk(p.z) + max(aWalls, 0.0) * unrisen(p.z); surface(modelMatrix * vec4(p, 1.0), normalize(mix(normal, vec3(0.0, 1.0, 0.0), un))); }`,
        fragmentShader: /* glsl */ `
uniform float uSecond, uLastDrop; uniform vec3 uWash; uniform vec3 uGrass, uGrassShade, uDry, uRock, uHeath, uDeep, uRim, uPlane; uniform vec3 uFlower[3]; uniform vec3 uCrop[4]; uniform vec3 uRow[2]; uniform vec3 uCanopy[4]; uniform vec3 uCanopyDark[3];
uniform float uSnow, uTerrace, uSides, uIce, uStarry, uSeaGlow, uRafts, uWing; uniform vec4 uWall, uSpan, uLupin, uGate; uniform vec3 uPetal; uniform vec4 uBurst[${BURSTS}]; uniform vec3 uBurstInk[${BURSTS}];
varying vec3 vWorld; varying vec3 vNormal; varying float vDist; varying vec4 vGrows; varying vec4 vShore; varying vec2 vWalls; varying float vPour;
${PAINT}
${HAND}
${LISTEN}
${LIVING}
${SKY}
${BROOK}
${RANGE_HEAD}
${RANGE}
${MIRROR}
float still() { return uStill > 0.5 ? 0.0 : uTime; }
// Ice: the sky lies deep in it, cracks run through it like threads of light, and the wind has drawn the snow across in long tails.
// Snow's shade is a gray with some blue in it, not a blue.
vec3 inSnow(vec3 c) { return mix(c, vec3(dot(c, vec3(0.3, 0.45, 0.25))) * vec3(0.95, 0.98, 1.08), 0.62); }
vec3 iceAt(vec3 c, vec3 sky, vec4 n, float shore, float shadow, float facing) {
    vec2 p = vWorld.xz;
    vec3 light = mix(uFill, uLightColor, 0.55);
    vec3 own = mix(vec3(0.24, 0.52, 0.7), vec3(0.46, 0.74, 0.86), n.r) * light;
    c = mix(own, sky, 0.2 + 0.55 * pow(1.0 - facing, 2.2));
    float close = 1.0 - smoothstep(26.0, 120.0, vDist);
    vec2 w = p + (n.rg - 0.5) * 7.0;
    float big = nz(w * 0.0125).a, small = nz(w * 0.034 + 0.4).a;
    float crack = max(1.0 - smoothstep(0.0, 0.035 + 0.0006 * vDist, big), 0.6 * (1.0 - smoothstep(0.0, 0.03, small)) * close);
    c = mix(c, vec3(0.93, 0.98, 1.0) * mix(uFill, uLightColor, 0.7), crack * 0.62 * (1.0 - smoothstep(60.0, 200.0, vDist)));
    float drift = nz(vec2(p.x * 0.013 + p.y * 0.004, p.y * 0.034)).r * 0.6 + nz(vec2(p.x * 0.04, p.y * 0.11) + 0.3).g * 0.4;
    drift = smoothstep(0.6, 0.67, drift + 0.26 * smoothstep(-2.6, -0.1, shore));
    vec3 snow = mix(inSnow(uGrassShade * uFill), uGrass * uLightColor, 0.35 + 0.65 * smoothstep(0.35, 0.65, n.g) * shadow);
    c = mix(c, snow, drift * 0.9);
    vec2 way = normalize(p - cameraPosition.xz);
    float path = pow(max(dot(way, normalize(uSun.xz)), 0.0), 60.0) * uSunUp;
    c = mix(c, uGlow, path * 0.5 * (1.0 - drift * 0.5) * (1.0 - smoothstep(0.1, 0.5, uSun.y)));
    c += vec3(0.5, 0.6, 0.86) * pow(max(dot(way, normalize(uMoon.xz)), 0.0), 60.0) * 0.4 * uNight;
    return c;
}
vec3 waterAt(vec3 v, vec4 n, float shore, float shadow) {
    float t = still();
    vec2 p = vWorld.xz;
    float far = smoothstep(30.0, 260.0, vDist);
    // Ripples lie across the way you look; far off only breaths of wind roughen the glass.
    float a = nz(vec2(p.x * 0.022 + t * 0.006, p.y * 0.075 + t * 0.021)).r - 0.5;
    float b = nz(vec2(p.x * 0.05 - t * 0.008, p.y * 0.2 - t * 0.03)).g - 0.5;
    float breath = smoothstep(0.5, 0.72, nz(p * vec2(0.004, 0.011) + vec2(t * 0.0022, 0.0)).g);
    float starred = max(uStarry, uGalaxy.x * uStars);
    float rough = mix(1.0, 0.3, far) * (0.45 + 0.9 * breath) * (1.0 - 0.9 * starred) * (1.0 - 0.72 * uIce);
    vec3 r = reflect(v, normalize(vec3((a + b) * 0.022 * rough, 1.0, (a * 0.11 + b * 0.09) * rough)));
    r.y = abs(r.y) + 0.003;
    r = normalize(r);
    vec3 sky = skyWash(r);
    float cloud = smoothstep(0.45, 0.75, nz(r.xz / (r.y + 0.17) * 0.085).r) * smoothstep(0.02, 0.12, r.y);
    sky = mix(sky, mix(uCloudShade, uCloudLit, 0.65), cloud * 0.5);
    if (uAurora > 0.01) sky += auroraAt(normalize(r + vec3(0.0, 0.03, 0.0))) * 1.1;
    sky = mirrored(r, sky);
    // The valley's own sides and the wall at its head, upside down, wooded and dark, with the fall a stroke of light in it.
    float woodsy = nz(vec2(p.x * 0.05 + p.y * 0.03, 0.4)).r;
    vec3 bankside = mix(uCanopyDark[0], uCanopy[1], 0.3 + 0.4 * woodsy) * mix(uFill, uLightColor, 0.3);
    float reachX = abs(r.x) < 0.001 ? 1e5 : (sign(r.x) * (92.0 + 16.0 * woodsy) - (vWorld.x - uWall.x * 0.5)) / r.x;
    float upX = r.y * reachX;
    float topX = uSides * (0.75 + 1.0 * (textureLod(uNoise, vec2((p.y + r.z * reachX) * 0.007, 0.77), 0.0).r - 0.3));
    sky = mix(sky, mix(bankside, airAt(r.xz), 0.3 + 0.35 * far), 0.85 * smoothstep(topX + 3.0, topX - 5.0, upX) * step(0.5, uSides));
    if (uWall.w > 0.5 && r.z < -0.01) {
        float reachZ = (uWall.y + 8.0 - vWorld.z) / r.z;
        if (reachZ > 0.0 && reachZ < reachX) {
            float upZ = r.y * reachZ, atX = vWorld.x + r.x * reachZ - uWall.x;
            float edge = uWall.z + 6.0 * woodsy;
            vec3 stone = mix(uRock * vec3(0.7, 0.68, 0.76), bankside, 0.55 - 0.4 * smoothstep(4.0, 14.0, upZ)) * mix(uFill, uLightColor, 0.35);
            stone = mix(stone, airAt(r.xz), 0.32);
            stone = mix(stone, mix(uCloudLit, uGlow, 0.4 * uDusk) * mix(uFill, uLightColor, 0.7), (1.0 - smoothstep(4.0, 8.0, abs(atX))) * 0.75);
            sky = mix(sky, stone, 0.92 * smoothstep(edge + 2.0, edge - 2.0, upZ));
        }
    }
    // A viaduct's arches, upside down: where the mirrored look meets its face (uSpan: its middle, its depth, its deck and springing).
    if (uSpan.z > 0.0 && r.z < -0.01) {
        float t2 = (uSpan.y - vWorld.z) / r.z;
        float up = r.y * t2;
        float along2 = mod(vWorld.x + r.x * t2 - uSpan.x, 9.0) - 4.5;
        float arch = abs(along2) < 3.65 ? uSpan.w + sqrt(max(3.65 * 3.65 - along2 * along2, 0.0)) : 0.0;
        float stone2 = step(0.0, t2) * smoothstep(-0.7, 0.9, up - arch) * (1.0 - smoothstep(uSpan.z - 0.8, uSpan.z + 1.0, up)); // wet in wet: no hard edge to it
        sky = mix(sky, vec3(0.66, 0.6, 0.58) * uFill, stone2 * 0.5);
    }
    float facing = max(-v.y, 0.0);
    vec3 own = uDeep * mix(uFill, uLightColor, 0.5) * (0.85 + 0.2 * n.r);
    vec3 c = mix(own, sky, 0.3 + 0.7 * pow(1.0 - facing, 2.6));
    c = mix(c, mix(own, sky, 0.35) * 1.02, breath * 0.4 * (1.0 - uNight * 0.6));
    // The sky lies down in it: the great one as paint over the water's own, its stars broken by every ripple.
    if (uGalaxy.x * uStars > 0.01) c = mix(c, galaxy(c, normalize(vec3(r.x, r.y * 1.1 + 0.02, r.z)), starred, 3), 0.62 * smoothstep(0.25, 0.6, 0.5 + a + b + 0.3 * far) + 0.12);
    else if (starred > 0.01) c += starry(vec3(0.0), normalize(vec3(r.x, r.y * 1.1 + 0.05, r.z)), starred) * 1.15;
    if (uFirst.w > 0.01) c += firstStar(vec3(0.0), r, 0.9);
    c = northern(c, normalize(vec3(r.x + 0.13 + (a + b) * 0.06, r.y * 1.5 + 0.03, r.z)), 1.5 * (0.45 + 0.55 * smoothstep(0.3, 0.6, 0.5 + a + b)));
    if (uIce > 0.5) return iceAt(c, sky, n, shore, shadow, facing);
    vec3 touch = uMonet > 0.01 ? touchOn(p + vec2(a * 1.5, 0.0), vDist) : vec3(0.5);
    if (uMonet > 0.01) c = broken(c, touch, 0.62);
    // Shallows: the bed shows, green over gravel.
    float shallow = smoothstep(-7.0, -0.3, shore + (b + a) * 3.0);
    c = mix(c, mix(uDeep, uGrass, 0.45) * mix(uFill, uLightColor, 0.7), shallow * 0.42 * (1.0 - uNight * 0.7) * (0.4 + 0.6 * facing));
    c = mix(c, uGrassShade * uFill * 0.7, smoothstep(-2.2, -0.2, shore) * 0.35);
    c *= mix(0.86, 1.0, shadow);
    // The light's own path, in dabs of bare paper: the sun's, or the moon's.
    vec2 toSun = normalize(uSun.xz);
    vec2 toMoon = normalize(uMoon.xz);
    vec2 way = normalize(r.xz);
    vec2 e = p + vec2(p.y * 0.31 + a * 7.0, 0.0);
    float size = mix(1.0, 0.34, smoothstep(80.0, 260.0, vDist));
    float dab = nz(vec2(e.x * 0.1, p.y * 0.42 + t * 0.05) * size).g * 0.6 + nz(vec2(p.x * 0.23 - p.y * 0.17 - t * 0.02, p.y * 0.95) * size).r * 0.4;
    float low = 1.0 - smoothstep(0.1, 0.5, uSun.y);
    float path = pow(max(dot(way, toSun), 0.0), 260.0) + 0.35 * pow(max(dot(way, toSun), 0.0), 40.0);
    // Hushed round the plane, so it never flies lost in the glitter.
    path *= mix(0.12, 1.0, smoothstep(0.012, 0.085, length(v - normalize(uPlane - cameraPosition))));
    float glint = smoothstep(0.62 - 0.32 * path, 0.78 - 0.3 * path, dab) * min(path, 1.0) * uSunUp * (0.25 + 0.75 * low);
    if (uMonet > 0.01) {
        // The sun lies in it as separate touches of its own orange, close together under it and further apart toward you.
        float lit = smoothstep(0.9 - 0.62 * min(path * 1.1, 1.0), 0.95 - 0.62 * min(path * 1.1, 1.0), touch.r) * smoothstep(0.08, 0.35, path) * uSunUp * low;
        c = mix(c, mix(uSunColor, vec3(1.0, 0.9, 0.66), step(0.72, touch.b) * 0.8), lit * uMonet);
        glint *= 1.0 - 0.92 * uMonet;
        path *= 1.0 - 0.7 * uMonet;
    }
    c = mix(c, mix(uGlow, vec3(1.0, 0.985, 0.93), 0.45), glint * 0.95);
    c = mix(c, uGlow, clamp(path, 0.0, 1.0) * 0.3 * uSunUp * low);
    float hush = mix(0.34, 1.0, smoothstep(14.0, 75.0, vDist)); // quieter close to, where each dab is as long as the plane
    float moonPath = pow(max(dot(way, toMoon), 0.0), 170.0) * uMoonlit;
    if (uFirst.w > 0.01) { float lane = pow(max(dot(way, normalize(uFirst.xz)), 0.0), 900.0); c += vec3(1.0, 0.95, 0.8) * smoothstep(0.62 - 0.2 * lane, 0.8, dab) * lane * uFirst.w * hush * (0.12 * uDusk + 0.5 * uNight); } // and the first star's, a thread
    c += vec3(0.62, 0.7, 0.92) * smoothstep(0.66 - 0.22 * moonPath, 0.8, dab) * moonPath * 0.8 * hush * uNight;
    // And each firework's, in its own color: a lane of dabs under it, and a breath of it on all the water round.
    for (int i = 0; i < ${BURSTS}; i++) if (uBurst[i].z > 0.005) {
        float d = max(dot(way, normalize(uBurst[i].xy - cameraPosition.xz)), 0.0);
        float lane = pow(d, 150.0);
        c += uBurstInk[i] * uBurst[i].z * (lane * (0.18 + 0.95 * smoothstep(0.6 - 0.22 * lane, 0.8, dab)) + 0.13 * pow(d, 14.0));
    }
    c = mix(c, vec3(1.0), smoothstep(0.8, 0.92, dab) * 0.35 * (1.0 - far) * (1.0 - uNight) * (1.0 - uDusk) * shadow);
    if (uRafts > 0.01) {
        // Fallen blossom, drawn out along the current and gathered under the banks.
        float line = nz(vec2(p.x * 0.05 + a * 0.5, p.y * 0.011 + t * 0.004)).r * 0.62 + nz(vec2(p.x * 0.13, p.y * 0.03 + t * 0.006)).g * 0.38 + 0.2 * smoothstep(-6.0, -0.5, shore);
        float one = 0.0;
        for (int i = 0; i < 2; i++) {
            // Two sheets of them, turned apart, so they never fall into rows.
            vec2 cell = (i == 0 ? mat2(0.83, 0.56, -0.56, 0.83) : mat2(0.31, -0.95, 0.95, 0.31)) * (p + vec2(a * 2.0, t * 0.2)) * (i == 0 ? 1.7 : 2.3); vec2 id = floor(cell);
            vec2 off = fract(cell) - (vec2(hash1(id + 1.3), hash1(id + 5.6)) * 0.62 + 0.19);
            one = max(one, (1.0 - smoothstep(0.13, 0.25, length(off * vec2(1.0, 0.7)))) * step(1.0 - 0.9 * smoothstep(0.42, 0.66, line), hash1(id + 9.2)));
        }
        float film = smoothstep(0.54, 0.74, line) * smoothstep(20.0, 60.0, vDist) * 0.62;
        c = mix(c, uPetal * mix(uFill * 1.1, uLightColor, 0.7), max(one * (1.0 - smoothstep(35.0, 70.0, vDist)), film) * uRafts * 0.9);
    }
    if (uSeaGlow > 0.01) {
        // The sea alight wherever it's stirred: along each breaking crest, and in the wake drawn under the plane.
        float crest = smoothstep(0.6, 0.8, nz(vec2(p.x * 0.05 + t * 0.012, p.y * 0.16 + t * 0.03)).r * 0.55 + nz(vec2(p.x * 0.17 - t * 0.02, p.y * 0.5 + t * 0.04)).g * 0.45) * smoothstep(0.36, 0.66, nz(p * vec2(0.006, 0.013) + t * 0.003).r);
        vec2 q2 = p - uPlane.xz; float back = q2.y + 1.0;
        float fan = abs(q2.x + a * 0.8) - max(back, 0.0) * 0.13;
        float wake = (exp(-fan * fan * 2.2) + 0.5 * exp(-q2.x * q2.x * 1.4)) * exp(-max(back, 0.0) * 0.11) * smoothstep(-1.5, 1.0, back) * (0.35 + 1.1 * smoothstep(0.4, 0.7, dab)) * (0.7 + 0.7 * uHeld);
        float spark = step(0.965, hash1(floor(p * vec2(2.6, 2.0)))) * (0.5 + 0.5 * sin(t * 3.0 + hash1(floor(p * vec2(2.6, 2.0)) + 4.0) * 40.0)) * crest * (1.0 - smoothstep(20.0, 60.0, vDist));
        c += (vec3(0.08, 0.6, 0.78) * crest * 0.72 + vec3(0.2, 0.85, 0.92) * wake * 0.75 + vec3(0.7, 1.0, 1.0) * spark) * uSeaGlow * uNight * (1.0 - 0.7 * smoothstep(120.0, 300.0, vDist));
    }
    c = livingWater(c, vWorld, vDist, dab);
    // Close to, the brush lays the ripples one by one, a light stroke and a dark, so the water goes by under you.
    float close2 = (1.0 - smoothstep(16.0, 44.0, vDist)) * (1.0 - uIce);
    if (close2 > 0.01) for (int i = 0; i < 2; i++) {
        vec2 q3 = (p + vec2(a * 2.0, -t * 0.35)) * (i == 0 ? vec2(0.42, 1.15) : vec2(0.8, 2.1)) + float(i) * 5.3;
        vec2 id3 = floor(q3), o3 = fract(q3) - 0.5;
        float r3 = hash1(id3 + 3.1), r4 = hash1(id3 + 8.4);
        o3 += vec2((r3 - 0.5) * 0.4, (r4 - 0.5) * 0.5 + 0.1 * sin(o3.x * 5.0 + r3 * 6.0));
        float reach3 = 1.0 - pow(min(1.0, abs(o3.x) * 2.5), 2.0);
        float soft3 = max(0.05, fwidth(o3.y));
        float dash = (1.0 - smoothstep(0.1 * reach3 - soft3, 0.1 * reach3 + soft3, abs(o3.y))) * step(0.02, reach3) * step(0.52, r3);
        c = mix(c, r4 < 0.55 ? mix(c, vec3(1.0, 0.99, 0.95) * mix(uFill * 1.1, uLightColor, 0.6), 0.55) : c * vec3(0.72, 0.8, 0.86), dash * close2 * (i == 0 ? 0.6 : 0.4));
    }
    // Where the river goes over a fall it breaks white: torn foam before the lip and at the foot, and long threads between, going down.
    float ends = smoothstep(0.0, 3.0, uLastDrop - p.y);
    float falls = (1.0 - ends) * max(smoothstep(0.05, 0.3, 1.0 - normalize(vNormal).y) * (1.0 - 0.6 * uNight), smoothstep(0.35, 0.9, vPour)) * (1.0 - uIce);
    if (ends < 1.0 && max(falls, vPour) > 0.01) {
        float thread = nz(vec2(p.x * 0.34, p.y * 0.03 + t * 0.16)).r * 0.55 + nz(vec2(p.x * 0.9, p.y * 0.07 + t * 0.3)).g * 0.45;
        float torn = nz(vec2(p.x * 0.17 + a + p.y * 0.06, p.y * 0.62 + t * 0.12)).g * 0.6 + nz(vec2(p.x * 0.5 - p.y * 0.2, p.y * 1.4 + t * 0.2)).r * 0.4; // in level flecks, as the brush leaves them
        vec3 foam = vec3(1.0, 0.99, 0.96) * mix(uFill * 1.1, uLightColor, 0.65) * (1.0 - 0.45 * uNight);
        c = mix(c, foam, falls * smoothstep(0.4, 0.6, thread) * mix(0.88, 0.3, smoothstep(0.0, 0.3, vPour) * (1.0 - smoothstep(0.3, 0.6, 1.0 - normalize(vNormal).y))));
        c = mix(c, foam, smoothstep(0.7 - 0.18 * vPour, 0.78 - 0.18 * vPour, torn) * smoothstep(0.02, 0.4, vPour) * (1.0 - uIce) * (1.0 - ends) * 0.7);
    }
    // The last drop, into the lake, is seen from over its lip, and is no sheet laid over an edge: no ripple lies on the slope, the water runs down it in long broken threads, white the steeper it is,
    // and before the lip and at the foot it's torn into foam, so neither is ever a line.
    float goes = ends * smoothstep(0.0, 0.12, vPour) * (1.0 - uIce);
    if (goes > 0.01) {
        vec3 lies = normalize(vNormal);
        float tilt = length(lies.xz) / max(lies.y, 0.2);
        float runs = goes * smoothstep(0.10, 0.45, tilt);
        // Drawn down the valley or across it, whichever way the slope goes there, and one laid into the other between: turned with every slope, the threads would swirl.
        float over = smoothstep(0.25, 0.75, lies.x * lies.x / max(dot(lies.xz, lies.xz), 1e-4));
        vec2 q4 = p + (n.rg - 0.5) * 2.4;
        vec2 on = vec2(lies.x < 0.0 ? 1.0 : -1.0, lies.z < 0.0 ? 1.0 : -1.0) * t;
        float thread = nz(vec2(q4.x * 0.34, p.y * 0.03 + on.y * 0.16)).r * 0.55 + nz(vec2(q4.x * 0.9, p.y * 0.07 + on.y * 0.3)).g * 0.45;
        if (over > 0.01) thread = mix(thread, nz(vec2(q4.y * 0.34, p.x * 0.03 + on.x * 0.16)).r * 0.55 + nz(vec2(q4.y * 0.9, p.x * 0.07 + on.x * 0.3)).g * 0.45, over);
        float torn = nz(vec2(p.x * 0.11 + a + p.y * 0.05, p.y * 0.62 + t * 0.12)).g * 0.6 + nz(vec2(p.x * 0.34 - p.y * 0.16, p.y * 1.4 + t * 0.2)).r * 0.4 // in long level flecks, as the brush leaves them,
            + (nz(vec2(p.x * 0.045 + 0.3, p.y * 0.09 + t * 0.03)).b - 0.5) * 0.36; // here a drift of them and there open water
        vec3 foam = mix(vec3(1.0, 0.99, 0.96) * mix(uFill * 1.1, uLightColor, 0.65), vec3(0.50, 0.63, 0.86), uNight); // by night the moon's, never a lamp's brown
        vec3 chute = mix(own, c, 0.3) * (0.8 + 0.5 * thread);
        c = mix(c, mix(chute, foam, 0.86 * smoothstep(0.6, 0.86, thread + 0.3 * min(tilt, 1.0))), runs);
        c = mix(c, foam, smoothstep(0.74 - 0.21 * vPour * vPour, 0.86 - 0.19 * vPour * vPour, torn) * goes * smoothstep(0.02, 0.6, vPour) * (1.0 - 0.5 * runs) * mix(0.78, 0.6, uNight));
    }
    // The plane in the water: two soft ripples trailing from it when it skims, and its picture, that meets it as it comes down and slides away, smaller, as it climbs.
    float high = uPlane.y - vWorld.y;
    float skims = (1.0 - smoothstep(2.5, 6.0, high)) * (1.0 - uIce);
    if (skims > 0.01) {
        vec2 w2 = p - uPlane.xz; float astern = max(w2.y, 0.0);
        float off = abs(w2.x + a * 0.6 + 0.18 * sin(w2.y * 1.3 - t * 2.0)) - 0.55 - astern * 0.05;
        float trail = exp(-off * off * 14.0) * exp(-astern * 0.16) * smoothstep(-0.4, 1.2, w2.y) * smoothstep(0.36, 0.7, dab + 0.12 * b);
        c = mix(c, vec3(1.0, 0.99, 0.95) * mix(uFill * 1.1, uLightColor, 0.6), trail * skims * 0.4);
    }
    c *= mix(1.0, 0.72 + 0.28 * shadow, 1.0 - smoothstep(16.0, 26.0, high));
    vec3 image = vec3(uPlane.x, vWorld.y - high * 0.22, uPlane.z - 0.9 - high * 0.78); // laid ahead of it, or the picture's foot would cut it off
    float along = dot(image - cameraPosition, v);
    vec3 q = cameraPosition + v * along - image + vec3((a + b) * 0.25, 0.0, 0.0);
    q /= 1.0 - 0.022 * clamp(high, 0.0, 18.0);
    q.x += 0.16 * sin(q.y * 9.0 + t * 2.2);
    float body = 1.0 - smoothstep(0.5, 1.0, length(q.xy * vec2(1.05, 2.1)) + (dab - 0.5) * 0.7);
    float broken = 0.45 + 0.55 * smoothstep(-0.35, 0.35, sin(q.y * 17.0 + a * 5.0 + t * 2.6));
    vec3 paper = mix(vec3(0.98, 0.93, 0.8), vec3(0.93, 0.5, 0.36), smoothstep(0.45, 0.8, abs(q.x)));
    c = mix(c, paper * mix(uFill, uLightColor, 0.65), body * broken * 0.62 * step(1.0, along) * (1.0 - smoothstep(12.0, 22.0, high)) * (1.0 - 0.45 * uNight));
    float lip = smoothstep(-0.8, -0.2, shore) * (0.4 + 0.6 * smoothstep(0.35, 0.7, dab));
    return mix(c, vec3(1.0, 0.99, 0.96) * mix(uFill, uLightColor, 0.7), lip * 0.45 * (1.0 - 0.6 * uNight));
}
void main() {
    vec2 p = vWorld.xz;
    vec4 n = nz(p * 0.0083);
    vec4 m = nz(p * vec2(0.047, 0.039) + 0.3);
    float fine = nz(p * vec2(0.21, 0.13)).b;
    // The water's edge: a slow wander and small bites in it. With the wander alone, one bay between two points was a brow, a nose and a chin.
    float shore = brookAt(p, vShore.x, vShore.w) + ((m.r - 0.5) * 1.2 + (nz(p * vec2(0.15, 0.12) + 0.6).r - 0.5) * 1.5) * mix(smoothstep(0.0, 1.5, abs(vShore.y)), 0.22, uBrookAt.w * step(-uBrookAt.y, p.y));
    // Water slopes only where it falls (vPour). Far out the sheet's cells are wide, and one with a corner in a lake and the next up its bank would be water, or sand, to the top.
    vec3 facet = cross(dFdx(vWorld), dFdy(vWorld));
    shore = mix(shore, max(shore, 4.5), step(24.0, abs(p.x)) * step(vPour, 0.001) * step(0.16 * abs(facet.y), length(facet.xz)));
    // And near by, where a rock's foot comes up out of it between two corners of a cell, that's the rock's: the river lay up it in slanted stripes.
    float heel = length(vNormal.xz) / max(vNormal.y, 0.2);
    // So is what comes down sideways to the river at its last drop: a bank, never the water climbing it.
    float bank = step(p.y, uLastDrop) * smoothstep(0.55, 0.8, abs(vNormal.x) / max(length(vNormal.xz), 0.001));
    shore += 7.0 * smoothstep(0.3, 0.75, heel) * max(step(vPour, 0.001), bank) * step(-3.0, shore);
    vec3 v = normalize(vWorld - cameraPosition);
    float shadow = cloudsOver(p);
    // The plane's own shadow runs along the ground under it, sharper the nearer it is.
    float high = uPlane.y - vWorld.y;
    if (high > 0.0 && high < 26.0 && setOut() > 0.01) {
        // Laid a little ahead of it as well as under it, or the picture's foot would cut it off; far below it's small, and lost at its edges.
        vec2 q = p - uPlane.xz + vec2(uLight.x * high * 0.2, high * 0.75);
        q /= uWing; // as large as it is, coming home
        q += uSnow * (nz(p * 0.31).rg - 0.5) * 0.24; // on snow nothing else is as dark: there its edge wanders and is softer, or it would look cut out
        float soft = (0.08 + 0.035 * high) * (1.0 + 0.4 * uSnow);
        float nose = q.y + 0.75, wide = clamp(nose * 0.62, 0.0, 0.95);
        float dart = (1.0 - smoothstep(wide - soft, wide + soft, abs(q.x))) * smoothstep(-soft, soft, nose) * (1.0 - smoothstep(1.5 - soft, 1.5 + soft, nose));
        shadow *= 1.0 - dart * setOut() * mix(0.85, 0.5, smoothstep(5.0, 18.0, high)) * (1.0 - smoothstep(20.0, 26.0, high)) * (1.0 - 0.7 * uNight);
    }
    if (shore > 0.0 && setOut() > 0.01) {
        // On a steep hill they'd run up it in long bright streaks: there they're only its half light.
        shadow *= mix(barsOver(p, vDist), mix(1.0, 0.72, setOut()), smoothstep(0.1, 0.28, 1.0 - normalize(vNormal).y));
    }
    if (uGate.w > 0.01) {
        // Under a bridge or an arch, the shadow it lays across the land, broken where the light comes through beneath it.
        float across = abs(p.y - uGate.y - 1.5 + (m.g - 0.5) * 2.0);
        float piers = 0.55 + 0.45 * smoothstep(uGate.z * 0.5, uGate.z * 1.1, abs(p.x - uGate.x));
        shadow *= 1.0 - 0.62 * uGate.w * piers * (1.0 - smoothstep(2.2, 4.6, across)) * (1.0 - smoothstep(uGate.z + 18.0, uGate.z + 30.0, abs(p.x - uGate.x)));
    }
    vec3 c;
    if (shore < 0.0) c = waterAt(v, m, shore, shadow);
    else {
        // The ground's own small folds, which the sheet is too coarse to hold.
        float e = 2.2;
        float h0 = nz(p * 0.021).g, hx = nz((p + vec2(e, 0.0)) * 0.021).g, hz = nz((p + vec2(0.0, e)) * 0.021).g;
        float wood = vShore.z;
        float steepness = 1.0 - normalize(vNormal).y;
        // A brink's face turns the light in broad planes, not in the sheet's own facets.
        vec3 lie = mix(vNormal, normalize(vec3(vNormal.x * 0.4, 0.34, 0.8)), smoothstep(0.1, 0.5, vShore.w)  );
        vec3 nn = normalize(lie + vec3(h0 - hx, 0.0, h0 - hz) * (1.1 + 2.2 * steepness * (1.0 - 0.8 * wood)));
        float close = 1.0 - smoothstep(25.0, 110.0, vDist);
        // Meadow: sun-warmed and dry on the rises, lush in the hollows.
        vec3 lit = mix(uGrass, uDry, smoothstep(0.4, 0.75, n.g * 0.75 + m.g * 0.25) * 0.75);
        lit = mix(lit, uGrass * vec3(0.82, 0.96, 0.8), smoothstep(0.55, 0.3, n.r) * 0.6);
        lit = mix(lit, vec3(dot(lit, vec3(0.3, 0.5, 0.2))), 0.12 * (1.0 - uSnow)) * mix(vec3(0.94, 0.965, 0.95), vec3(1.0), uSnow); // never lemon
        vec3 shade = uGrassShade;
        float quilt = vGrows.x * (1.0 - wood);
        float hedge = 0.0;
        if (quilt > 0.02) {
            vec2 f = mat2(0.94, 0.34, -0.34, 0.94) * p + 3.0 * sin(p.yx * vec2(0.05, 0.06));
            f = f / vec2(17.0, 22.0);
            f.x += floor(f.y) * 0.43;
            vec2 id = floor(f);
            vec2 in2 = fract(f);
            float r = hash1(id + 2.7);
            float r2 = hash1(id + 9.1);
            vec3 crop = r < 0.27 ? uCrop[0] : (r < 0.52 ? uCrop[1] : (r < 0.72 ? uCrop[2] : (r < 0.9 ? uCrop[3] : uGrass)));
            float furrow = r2 < 0.5 ? in2.x * (9.0 + r2 * 8.0) : in2.y * (7.0 + r2 * 9.0);
            float line = smoothstep(0.25, 0.75, abs(fract(furrow) - 0.5) * 2.0);
            crop *= 1.0 - 0.15 * line * (1.0 - smoothstep(110.0, 220.0, vDist)) * step(0.25, r);
            crop *= 0.93 + 0.14 * m.g;
            vec2 edge = min(in2, 1.0 - in2) * vec2(17.0, 22.0);
            hedge = (1.0 - smoothstep(0.4, 1.5, min(edge.x, edge.y) + (m.b - 0.5) * 0.9)) * (1.0 - smoothstep(180.0, 320.0, vDist)) * quilt;
            lit = mix(lit, crop, quilt * 0.92);
            shade = mix(shade, mix(uGrassShade, crop * vec3(0.62, 0.68, 0.78), 0.6), quilt);
        }
        if (vGrows.y > 0.02) {
            // Lavender, tulips: broad beds with soft edges, one color to each and meadow left between some, their rows only hinted and bending with the land.
            vec2 f = (mat2(0.96, 0.28, -0.28, 0.96) * p + 9.0 * vec2(sin(p.y * 0.043 + 1.0), sin(p.x * 0.05))) / vec2(27.0, 38.0);
            f.x += floor(f.y) * 0.37;
            vec2 id = floor(f), in2 = fract(f);
            float r = hash1(id + 6.4);
            vec3 bed = (r < 0.72 ? uRow[0] : uRow[1]) * (0.9 + 0.2 * m.g);
            bed = mix(bed, mix(uFlower[0], bed, 0.45), 0.3 * smoothstep(0.5, 0.75, n.g)); // here and there it's gone pale
            float along = f.x * (13.0 + 3.0 * hash1(id + 3.0)) + (m.r - 0.5) * 0.4;
            float tuft = smoothstep(0.24, 0.7, abs(fract(along) - 0.5) * 2.0 + (fine - 0.5) * 0.4);
            tuft = mix(tuft, 0.8, smoothstep(50.0, 130.0, vDist));
            vec3 row = mix(mix(bed, uGrassShade, 0.42), bed, tuft);
            vec2 edge = min(in2, 1.0 - in2) * vec2(27.0, 38.0);
            float k = vGrows.y * (1.0 - wood) * smoothstep(0.6, 2.4, min(edge.x, edge.y) + (m.b - 0.5) * 2.6) * step(r, 0.9);
            lit = mix(lit, row * 1.05, k * 0.9);
            shade = mix(shade, row * vec3(0.64, 0.66, 0.84), k * 0.86);
        }
        if (vGrows.w > 0.02) {
            float patchy = smoothstep(0.38, 0.62, m.g * 0.6 + n.r * 0.4) * vGrows.w;
            lit = mix(lit, uHeath * (0.95 + 0.2 * fine), patchy * 0.85);
            shade = mix(shade, uHeath * vec3(0.6, 0.6, 0.78), patchy * 0.8);
        }
        if (uTerrace > 0.0) {
            // Terraces: each its low wall of field stone, its strip of level ground behind.
            float rise = vWorld.y / 3.1 + (n.r - 0.5) * 0.5;
            float on = uTerrace * smoothstep(0.04, 0.14, steepness) * (1.0 - smoothstep(180.0, 340.0, vDist)) * (1.0 - vShore.w);
            float wall = smoothstep(0.6, 0.7, fract(rise)) * on;
            float strip = hash1(vec2(floor(rise), floor(p.y / 40.0 + n.g * 3.0)));
            lit = mix(lit, mix(uCrop[0], strip < 0.5 ? uCrop[1] : uCrop[3], step(0.33, strip)), on * 0.55);
            lit = mix(lit, uRock * (0.9 + 0.25 * fine), wall * 0.8);
            shade = mix(shade, uRock * vec3(0.5, 0.5, 0.64), wall * 0.85);
        }
        // Forest: crowns seen from above, each rounded to the light, deciduous low and dark firs high.
        float crowns = nz(p * 0.031 + 0.1).a;
        // A wooded hillside is seen nearly edge on: any patchwork on it is squeezed into dark streaks, so between its trees the paint is quiet.
        float leans = smoothstep(0.1, 0.24, steepness) * smoothstep(0.1, 0.35, wood);
        crowns = mix(crowns, 0.5, leans);
        float woody = smoothstep(0.4, 0.68, wood + (crowns - 0.5) * 0.35 + (m.r - 0.5) * 0.3);
        woody = mix(woody, 1.0, leans);
        if (woody > 0.01) {
            float firs = smoothstep(0.35, 0.65, n.g * 0.6 + m.r * 0.4 + vShore.w * 0.5);
            float pick = hash1(floor(p * 0.13 + (m.rg - 0.5) * 3.0));
            vec3 leaf = pick < 0.3 ? uCanopy[0] : (pick < 0.55 ? uCanopy[1] : (pick < 0.8 ? uCanopy[2] : uCanopy[3]));
            leaf = mix(leaf, pick < 0.5 ? uCanopyDark[0] : uCanopyDark[1], firs) * (0.8 + 0.35 * crowns);
            leaf = mix(leaf, mix(uCanopy[0], uCanopyDark[0], 0.45), leans * 0.9);
            woody *= 0.5 + 0.5 * smoothstep(40.0, 110.0, vDist);
            lit = mix(lit, leaf * 0.92, woody);
            shade = mix(shade, leaf * vec3(0.42, 0.52, 0.62), woody);
        }
        // Bare rock where it's too steep for grass, in beds; gravel along the water.
        float steep = 1.0 - smoothstep(0.4, 0.5, normalize(vNormal).y + (m.r - 0.5) * 0.16 + (fine - 0.5) * 0.1);
        steep = max(steep, smoothstep(0.12, 0.4, vShore.w + (m.r - 0.5) * 0.3));
        steep *= 1.0 - 0.8 * (1.0 - smoothstep(uPlane.y + 2.0, uPlane.y + 8.0, vWorld.y)) * (1.0 - smoothstep(0.02, 0.12, vShore.w)) * (1.0 - smoothstep(60.0, 120.0, vDist)) * (1.0 - uSnow * 0.5) * (1.0 - vWalls.x); // the banks you fly between are grass, not crag
        float beach = (1.0 - smoothstep(0.6, 3.0, shore + (m.g - 0.5) * 3.0)) * 0.85 * (1.0 - wood * 0.6);
        float face = nz(vec2((p.x + p.y) * 0.03, vWorld.y * 0.02)).r;
        float crack = nz(vec2((p.x - p.y * 0.6) * 0.085, vWorld.y * 0.03 + 0.4)).g;
        float bed = nz(vec2((p.x + p.y) * 0.006, vWorld.y * 0.021 + (p.x - p.y) * 0.004)).r;
        vec3 rock = uRock * (0.68 + 0.46 * smoothstep(0.25, 0.75, face)) * (0.82 + 0.34 * bed);
        rock = mix(rock, rock * mix(vec3(1.12, 0.86, 0.74), vec3(0.9, 0.8, 0.86), step(0.5, fract(vWorld.y * 0.16 + bed * 1.4))), uStrata * 0.8);
        rock *= mix(vec3(0.6, 0.58, 0.72), vec3(1.0), smoothstep(0.18, 0.34, crack));
        if (steep > 0.01 && vDist < 70.0) {
            // Close by, one of those beds fills the picture's side, and red rock in the sun was a flat patch of orange: there it's a sun-bleached stone in beds a foot or a yard thick, each its own wash.
            vec4 grit = nz(vec2((p.x + p.y) * 0.075, vWorld.y * 0.13));
            float lies = vWorld.y * 0.85 + (p.x - p.y) * 0.06 + (grit.r - 0.5) * 1.5, own = hash1(vec2(floor(lies), 5.3)), seam = abs(fract(lies) - 0.5) * 2.0;
            vec3 stone = mix(vec3(dot(rock, vec3(0.36, 0.44, 0.20))) * vec3(1.10, 1.0, 0.88), rock, 0.10 + 0.22 * own) * (0.84 + 0.24 * own + 0.2 * (grit.b - 0.5));
            stone *= 1.0 - 0.3 * smoothstep(0.78, 0.97, seam) * smoothstep(0.3, 0.6, grit.g);
            rock = mix(rock, stone, 1.0 - smoothstep(22.0, 70.0, vDist));
        }
        // Grass on its ledges, which tilt as the beds do and end raggedly: laid level, they'd be bars.
        float ledge = smoothstep(0.56, 0.74, nz(vec2((p.x + p.y) * 0.021 + (m.g - 0.5) * 0.12, vWorld.y * 0.075 + (p.x - p.y) * 0.011 + (m.r - 0.5) * 0.3)).r + (fine - 0.5) * 0.14);
        steep *= 1.0 - 0.75 * ledge * (1.0 - smoothstep(0.3, 0.8, vShore.w));
        lit = mix(lit, rock, steep);
        float wall = vWalls.x * (1.0 - vWalls.y) * (1.0 - uDusk * 0.75) * (1.0 - uNight); // flown between, by day: the sky's own light is on them
        shade = mix(shade, rock * mix(vec3(0.5, 0.53, 0.7), vec3(0.74, 0.75, 0.86), wall), steep);
        vec3 gravel = mix(uDry, vec3(0.93, 0.9, 0.85), 0.55 - 0.3 * uSecond) * (0.9 + 0.16 * fine) * mix(vec3(1.0), vec3(0.84, 0.79, 0.72), uSecond);
        lit = mix(lit, gravel, beach);
        shade = mix(shade, gravel * vec3(0.66, 0.7, 0.84), beach);
        // Light: the lie of the land, then the crowns' own roundness, then the clouds between it and the sun.
        float rag = m.r * 0.62 + n.r * 0.26 + fine * 0.12;
        float tone = toneOf(nn, rag);
        tone = mix(tone, 1.0, wall * 0.3);
        tone = mix(tone, clamp(tone * 0.62 + (crowns - 0.34) * mix(0.3, 1.1, smoothstep(70.0, 170.0, vDist)), 0.0, 1.0) * (0.35 + 0.65 * tone), woody * (1.0 - steep));
        if (uSnow > 0.5) {
            float lies = (1.0 - steep * 0.8) * (1.0 - woody * 0.4);
            lit = mix(lit, uGrass, lies);
            shade = mix(shade, uGrassShade, lies);
            lit = mix(lit, vec3(0.72, 0.64, 0.55), smoothstep(0.74, 0.86, fine * 0.6 + m.g * 0.4) * close * 0.4);
            lit = mix(lit, lit * 0.93, hedge);
        } else {
            lit = mix(lit, uGrassShade * 0.95, hedge * 0.75);
            shade = mix(shade, uGrassShade * 0.7, hedge * 0.6);
        }
        tone *= shadow * (1.0 - 0.5 * steep * uNight);
        tone = mix(tone, 0.3 * toneOf(normalize(vNormal), 0.5) + 0.12, leans * 0.9);
        tone = max(tone, 0.72 * goldOver(p) * (1.0 - steep) * (1.0 - smoothstep(45.0, 80.0, vDist)) * (1.0 - woody) * (1.0 - uSnow * 0.5));
        // Shade has its own colors, in two or three wide soft washes: a cool hollow, a warm rise where the sky gets in. Never small: a speckle is worse than flat.
        float wide = smoothstep(0.32, 0.68, nz(p * vec2(0.013, 0.019) + 0.21).g);
        shade *= mix(vec3(0.9, 0.98, 1.0), vec3(1.14, 1.14, 0.9), wide);
        if (uMonet > 0.01) shade = mix(shade, beside(shade, vec3(0.50, 0.47, 0.78), 0.5), 0.45 * uMonet * (1.0 - uNight)); // a shadow is violet, never gray
        shade = mix(shade, lit * vec3(0.66, 0.68, 0.66), 0.38 * smoothstep(0.0, 0.4, uDusk) * (1.0 - uNight) * (1.0 - uSnow)); // an evening's shade is full of its light
        shade = mix(shade, inSnow(shade * uFill) / uFill, uSnow);
        lit *= mix(vec3(1.0), vec3(0.98, 1.0, 1.13), uSnow); // and its light bare paper, not cream
        // A broad bank full in the sun is one flat wash of the palest color there is: a second goes over some of it, deeper, in wide shapes that follow the slope.
        float second = uSecond * smoothstep(0.5, 0.95, tone) * smoothstep(0.47, 0.56, nz(vec2(p.x * 0.027 + vWorld.y * 0.03, p.y * 0.05) + 0.47).g * 0.8 + m.g * 0.12 + fine * 0.08) * (1.0 - steep) * (1.0 - beach);
        lit *= mix(vec3(1.0), uWash, second);
        c = laid(lit, shade, tone, m.g * 0.62 + n.b * 0.14 + fine * 0.24 * (1.0 - 0.6 * beach));
        float day = 1.0 - uNight;
        c *= 0.9 + 0.2 * n.r;
        c = mix(c, vec3(0.995, 0.98, 0.94) * mix(vec3(1.0), uLightColor, 0.6), tone * smoothstep(0.62, 0.9, m.r) * 0.22 * (1.0 - woody) * (1.0 - vGrows.y * 0.7) * day);
        // Close to, the brush goes over it again: short strokes of a deeper green in drifts, a few dragged nearly dry.
        float nearby = (1.0 - smoothstep(20.0, 46.0, vDist)) * (1.0 - uSnow) * (1.0 - beach) * (1.0 - steep);
        if (nearby > 0.01) {
            for (int i = 0; i < 2; i++) {
                vec2 q = p * (i == 0 ? vec2(1.5, 0.5) : vec2(3.1, 0.95)) + vec2((n.r - 0.5) * 4.0, float(i) * 3.7);
                vec2 id = floor(q), o = fract(q) - 0.5;
                float r = hash1(id + 2.2), r2 = hash1(id + 7.1);
                o -= vec2((r - 0.5) * 0.5, (r2 - 0.5) * 0.3); o.x += (r2 - 0.5) * o.y * 0.7;
                float reach = 1.0 - pow(min(1.0, abs(o.y) * 2.7), 2.0);
                float soft = max(0.04, fwidth(o.x));
                float mark = (1.0 - smoothstep(0.11 * reach - soft, 0.11 * reach + soft, abs(o.x))) * step(0.02, reach) * step(1.0 - 0.62 * smoothstep(0.42, 0.7, m.g), r);
                vec3 ink = r2 < 0.78 ? c * mix(vec3(0.66, 0.8, 0.62), vec3(0.8, 0.88, 0.72), r2) : mix(c, vec3(0.98, 0.97, 0.86) * uLightColor, 0.5);
                c = mix(c, ink, mark * nearby * (i == 0 ? 0.62 : 0.42) * (1.0 - 0.5 * float(i) * smoothstep(12.0, 24.0, vDist)));
            }
        }
        if (vGrows.z > 0.02 && uSnow < 0.5) {
            // Flowers: sheets of them, each kind keeping to its own drift.
            float drift = smoothstep(0.4, 0.62, n.g * 0.45 + m.g * 0.55 + 0.1 * uDawn + 0.14 * max(vGrows.z - 1.0, 0.0)) * min(vGrows.z, 1.0) * (1.0 - woody) * (1.0 - steep) * (1.0 - quilt) * (1.0 - vWalls.x);
            float kindly = nz(p * 0.017 + 0.6).r;
            vec3 most = kindly < 0.5 ? uFlower[0] : (kindly < 0.76 ? uFlower[1] : uFlower[2]);
            vec2 cell = p * 1.25;
            vec2 id = floor(cell);
            float r = hash1(id + 4.2);
            vec2 at2 = vec2(hash1(id + 1.3), hash1(id + 8.6)) * 0.5 + 0.25;
            vec2 away = (fract(cell) - at2) * vec2(1.0, 0.8);
            float dabbed = (1.0 - smoothstep(0.13, 0.26, length(away) + (fine - 0.5) * 0.08)) * step(0.3, r) * smoothstep(11.0, 24.0, vDist) * (1.0 - smoothstep(30.0, 70.0, vDist));
            vec3 petal = r < 0.74 ? most : (r < 0.88 ? uFlower[1] : uFlower[0]);
            c = mix(c, petal * mix(uFill, uLightColor, 0.4 + 0.6 * tone), max(dabbed * drift, drift * mix(0.22, 0.46, smoothstep(14.0, 50.0, vDist)) * smoothstep(8.0, 20.0, vDist)));
        }
        if (uLupin.z > 0.01) {
            // Lupins: the hills go blue, one after another, as far as the song has run.
            float gone = uLupin.y - p.y + (n.g - 0.5) * 34.0 - abs(p.x) * 0.12;
            float open = smoothstep(uLupin.x, uLupin.x - 16.0, gone) * smoothstep(-34.0, -8.0, gone);
            float drift = smoothstep(0.3, 0.46, n.r * 0.42 + m.g * 0.4 + 0.18 * nz(p * 0.0031).g) * (1.0 - woody) * (1.0 - steep) * smoothstep(0.8, 2.6, shore);
            vec2 cell = mat2(0.83, 0.56, -0.56, 0.83) * p * 1.7; vec2 id = floor(cell);
            float r = hash1(id + 6.1);
            vec2 from = fract(cell) - vec2(0.2 + 0.6 * r, 0.22 + 0.56 * hash1(id + 2.4)); // never in rows
            float spike = (1.0 - smoothstep(0.1, 0.26, length(mat2(0.83, -0.56, 0.56, 0.83) * from * vec2(1.0, 0.8)) + (fine - 0.5) * 0.12)) * step(0.3, hash1(id + 8.8));
            vec3 blue = mix(vec3(0.40, 0.48, 0.92), vec3(0.68, 0.56, 0.92), smoothstep(0.35, 0.7, m.r)) * mix(uFill * 1.25, mix(uLightColor, vec3(1.0), 0.55), 0.4 + 0.6 * tone);
            float near2 = 1.0 - smoothstep(26.0, 60.0, vDist);
            c = mix(c, blue * (0.9 + 0.3 * spike), open * drift * uLupin.z * mix(0.8, 0.42 + 0.5 * spike, near2));
            c += vec3(0.7, 0.75, 1.0) * exp(-pow((gone - uLupin.x + 8.0) * 0.12, 2.0)) * drift * 0.22; // the edge of it as it runs
        }
        if (uSnow > 0.5) c += auroraAt(normalize(vec3(0.1, 0.24, -1.0))) * 0.1 * smoothstep(0.5, 1.0, nn.y) + vec3(0.03, 0.16, 0.12) * uAurora * uNight;
        c *= 1.0 - 0.1 * (1.0 - smoothstep(0.0, 0.4, shore)) * smoothstep(0.35, 0.65, m.r);
        c += uRim * 0.12 * tone;
        c += uFlash * 0.4 * (0.25 + 0.9 * max(nn.y, 0.0)) * (0.4 + lit); // a firework's color, on the hills for a moment
        c = livingGround(c, vWorld, vDist, tone, uSnow);
    }
    // By night the land's darkest washes near you are a deep blue-violet, as its trees are (trees.js), never black slabs at the picture's foot.
    float unlit = uNight * (1.0 - uSnow) * step(0.0, shore) * (1.0 - smoothstep(40.0, 150.0, vDist)) * (1.0 - smoothstep(0.05, 0.30, dot(c, vec3(0.3, 0.5, 0.2))));
    if (unlit > 0.01) c = mix(c, mix(vec3(0.115, 0.12, 0.30), airAt(p - cameraPosition.xz) * 0.5, 0.4) * (0.72 + 0.5 * m.g) + c * 0.45, 0.8 * unlit);
    c = inAir(ripe(c), vWorld, vDist);
    c = mix(c, airAt(p - cameraPosition.xz), 2.6 * vWalls.x * vWalls.y * (1.0 - vWalls.y)); // coming up, they're only haze to begin with
    // Where the sheet ends it's already air.
    c = mix(c, airAt(p - cameraPosition.xz), 0.5 * smoothstep(420.0, 590.0, vDist));
    gl_FragColor = vec4(c, shore < 0.0 && vPour > 0.03 && p.y < uLastDrop ? ${LEAVES} : 1.0); // (paper.js: no line of ink along a lip)
}`,
    });
}

/** The sheet, a piece for each stretch: `[{ mesh, from, to, seen }]` in beats, `seen` how many ahead it's drawn from. */
export function ground(scene, U, { lay, course, BEAT, pigments, phone, keep, opening = null }) {
    const paint = keep(material(U, pigments, -(course.beats - 3) * BEAT));
    const first = -BEFORE * BEAT;
    const last = (course.beats + REACH) * BEAT;
    const ACROSS = phone ? 62 : 92;
    const columns = ACROSS + 1;
    // Finest down the middle while the plane waits in the grass, where the first picture's stream winds, and even from there on.
    const fine = (beat) => {
        const t = opening ? Math.min(1, Math.max(0, (opening.until - 1 - beat) / 5)) : 0;
        return t * t * (3 - 2 * t);
    };
    const across = (i, k) => {
        const u = (i / ACROSS) * 2 - 1;
        const wide = 48 * u + 382 * Math.sign(u) * Math.abs(u) ** 2.35;
        return k > 0 ? wide + (13 * u + 417 * Math.sign(u) * Math.abs(u) ** 3.1 - wide) * k : wide;
    };
    // Close rows on the high ground and at each brink; wide ones down where you only ever look from far above.
    const rows = [first];
    while (rows.at(-1) < last) {
        const beat = rows.at(-1) / BEAT;
        const brink = lay.lips.some((lip) => beat > lip.beat - (lip.up ? 13 : 3) && beat < lip.beat + (lip.up ? 6 : 3));
        const near = beat < course.beats + 14;
        const step = opening && beat < (opening.sea ? 2 : opening.until) && beat > -opening.eye.z / BEAT ? (opening.sea ? 0.8 : 0.6) : 1;
        rows.push(rows.at(-1) + step * (brink ? 1.3 : near ? 2.6 : 3.6 + Math.max(0, beat - course.beats - 40) * 0.05) * (phone ? 1.55 : 1));
    }
    // The last drop, into the lake, is seen from over its lip: between its rows go more (two on a phone, one on a computer), or the lip is a few straight lines. The old rows stay where they were.
    const coarse = rows.slice();
    const lipped = (s) => !lay.sea && s > (course.beats - 4) * BEAT && s < (course.beats + 5) * BEAT;
    const whole = []; // which old row a row is, or lies past, and how far
    rows.length = 0;
    coarse.forEach((s, r) => {
        const parts = r + 1 < coarse.length && lipped(s) ? (phone ? 3 : 2) : 1;
        for (let j = 0; j < parts; j++) {
            rows.push(j ? s + ((coarse[r + 1] - s) * j) / parts : s);
            whole.push(r + j / parts);
        }
    });
    const heights = new Float32Array(rows.length * columns);
    const xs = new Float32Array(rows.length * columns);
    const banks = new Float32Array(rows.length * columns);
    rows.forEach((s, r) => {
        const k = fine(s / BEAT);
        for (let i = 0; i < columns; i++) {
            const at = lay.drawn((xs[r * columns + i] = across(i, k)), s / BEAT);
            heights[r * columns + i] = at.y;
            banks[r * columns + i] = at.bank; // over 0 where the river's edge is bank now (lay.js)
        }
    });
    // How near a fall's lip or foot the water at an old row is, by how steeply the rows about it fall.
    const olds = whole.flatMap((at, r) => (Number.isInteger(at) ? [r] : []));
    const pourAt = (o, i) => {
        const drop = (j) => (o + j < 1 || o + j >= olds.length ? 0 : (heights[olds[o + j - 1] * columns + i] - heights[olds[o + j] * columns + i]) / (coarse[o + j] - coarse[o + j - 1]));
        const steepest = Math.max(drop(0), drop(1), 0.7 * drop(2), 0.35 * drop(3), 0.6 * drop(-1), 0.3 * drop(-2));
        return steepest > 0.12 ? Math.min(1, steepest * 2.2) : 0;
    };
    const pieces = [];
    const long = 26;
    for (let start = 0; start < rows.length - 1; start += long) {
        const stop = Math.min(rows.length - 1, start + long);
        const count = (stop - start + 1) * columns;
        const position = new Float32Array(count * 3);
        const normal = new Float32Array(count * 3);
        const grows = new Float32Array(count * 4);
        const walls = new Float32Array(count);
        const shore = new Float32Array(count * 4);
        const index = [];
        let k = 0;
        for (let r = start; r <= stop; r++) {
            const beat = rows[r] / BEAT;
            const now = { ...lay.now(beat) };
            const wild = 1 - lay.wild(beat);
            for (let i = 0; i < columns; i++, k++) {
                const x = xs[r * columns + i];
                position.set([x, heights[r * columns + i], -rows[r]], k * 3);
                const l = Math.max(0, i - 1);
                const e = Math.min(columns - 1, i + 1);
                const n = Math.max(0, r - 1);
                const f = Math.min(rows.length - 1, r + 1);
                const gx = (heights[r * columns + e] - heights[r * columns + l]) / (xs[r * columns + e] - xs[r * columns + l]);
                const lean = (xs[f * columns + i] - xs[n * columns + i]) / (rows[f] - rows[n]); // the column itself, where they draw together
                const gz = -((heights[f * columns + i] - heights[n * columns + i]) / (rows[f] - rows[n]) - gx * lean);
                const size = Math.hypot(gx, 1, gz);
                normal.set([-gx / size, 1 / size, -gz / size], k * 3);
                walls[k] = lay.walls(x, beat);
                grows.set([now.fields * wild, now.rows * wild, now.flowers, now.heath], k * 4);
                const d = banks[r * columns + i] || lay.shore(x, beat, now);
                const near = beat < course.beats - 3 ? 1 : beat < course.beats + 9 ? Math.min(1, Math.max(0, (23 - Math.abs(x)) / 6)) : 0; // the lake's far sides are cut too wide for it
                if (d < 0 && walls[k] === 0 && near > 0) {
                    const o = Math.floor(whole[r]);
                    const t = whole[r] - o;
                    const pour = near * (pourAt(o, i) * (1 - t) + (t ? pourAt(o + 1, i) * t : 0));
                    if (pour > 0) walls[k] = -pour;
                }
                shore.set([Math.max(-30, Math.min(30, d)), Math.min(3, Math.abs(d)), d > 1 || Math.abs(x) > 24 ? lay.wood(x, beat, now) : 0, lay.face(x, beat)], k * 4);
                if (r > start && i) index.push(k - columns - 1, k - columns, k - 1, k - 1, k - columns, k);
            }
        }
        const geometry = keep(new THREE.BufferGeometry());
        geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
        geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
        geometry.setAttribute('aGrows', new THREE.BufferAttribute(grows, 4));
        geometry.setAttribute('aWalls', new THREE.BufferAttribute(walls, 1));
        geometry.setAttribute('aShore', new THREE.BufferAttribute(shore, 4));
        geometry.setIndex(index);
        const mesh = new THREE.Mesh(geometry, paint);
        mesh.renderOrder = -5;
        mesh.frustumCulled = false;
        scene.add(mesh);
        pieces.push({ mesh, from: rows[start] / BEAT, to: rows[stop] / BEAT, seen: SEEN / BEAT });
    }
    return pieces;
}
