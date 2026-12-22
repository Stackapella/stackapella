// The ground, painted (docs/fly-worlds-plan.md): meadow, forest floor, fields, rock in its beds, gravel by the
// water, and the water itself with the mountains standing on their heads in it. Wind runs through the grass in long waves and the
// shadows of clouds cross it all. One sheet cut in pieces, fine where you pass close and coarse where you never will.

import * as THREE from 'three';
import { PAINT, pigment, SURFACE } from './paint.js';
import { SKY } from './sky.js';
import { BEFORE, REACH } from './lay.js';
import { LIVING } from './life/landmap.js';
import { LISTEN } from './life/listen.js';
import { MIRROR, RANGE, RANGE_HEAD } from './range.js';

const SEEN = 610; // units the sheet is drawn to, before it sinks away
/** How far the land has gone down over the edge of sight at `z`, and everything on it. */
export const SUNK = `float sunk(float z) { float gone = smoothstep(${(SEEN - 110).toFixed(1)}, ${SEEN.toFixed(1)}, cameraPosition.z - z); return gone * gone * 70.0; }`;

/** Whether a field's edge runs through here (the same patchwork the ground's paint draws), for its hedge. */
export function hedgeAt(x, z) {
    let f = (0.94 * x - 0.34 * z + 3 * Math.sin(z * 0.05)) / 17;
    const g = (0.34 * x + 0.94 * z + 3 * Math.sin(x * 0.06)) / 22;
    f += Math.floor(g) * 0.43;
    const edge = (v, size) => Math.min(v - Math.floor(v), 1 - (v - Math.floor(v))) * size;
    return Math.min(edge(f, 17), edge(g, 22)) < 0.7;
}

function material(U, pigments) {
    const color = (hex) => ({ value: pigment(hex) });
    const colors = (list, n = list.length) => ({ value: Array.from({ length: n }, (_, i) => pigment(list[i % list.length])) });
    return new THREE.ShaderMaterial({
        uniforms: {
            ...U, uGrass: color(pigments.lit), uGrassShade: color(pigments.shade), uDry: color(pigments.dry), uRock: color(pigments.crag ?? pigments.rock), uHeath: color(pigments.heath), uFlower: colors(pigments.flower), uCrop: colors(pigments.crop), uRow: colors(pigments.row), uDeep: color(pigments.deep),
            uCanopy: colors(pigments.leaves.round, 4), uCanopyDark: colors(pigments.leaves.pine, 3), uSnow: { value: pigments.snow }, uPetal: color(pigments.leaves.blossom[1]),
        },
        vertexShader: /* glsl */ `
attribute vec4 aGrows; attribute vec4 aShore; varying vec4 vGrows; varying vec4 vShore;
${SURFACE}
${SUNK}
void main() { vGrows = aGrows; vShore = aShore; vec3 p = position; p.y -= sunk(p.z); surface(modelMatrix * vec4(p, 1.0), normal); }`,
        fragmentShader: /* glsl */ `
uniform vec3 uGrass, uGrassShade, uDry, uRock, uHeath, uDeep, uRim, uPlane; uniform vec3 uFlower[3]; uniform vec3 uCrop[4]; uniform vec3 uRow[2]; uniform vec3 uCanopy[4]; uniform vec3 uCanopyDark[3];
uniform float uSnow, uTerrace, uSides, uIce, uStarry, uSeaGlow, uRafts; uniform vec4 uWall, uSpan, uLupin; uniform vec3 uPetal;
varying vec3 vWorld; varying vec3 vNormal; varying float vDist; varying vec4 vGrows; varying vec4 vShore;
${PAINT}
${LISTEN}
${LIVING}
${SKY}
${RANGE_HEAD}
${RANGE}
${MIRROR}
float still() { return uStill > 0.5 ? 0.0 : uTime; }
// Ice: the sky lies deep in it, cracks run through it like threads of light, and the wind has drawn the snow across in long tails.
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
    vec3 snow = mix(uGrassShade * uFill, uGrass * uLightColor, 0.35 + 0.65 * smoothstep(0.35, 0.65, n.g) * shadow);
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
    float rough = mix(1.0, 0.3, far) * (0.45 + 0.9 * breath) * (1.0 - 0.9 * uStarry) * (1.0 - 0.72 * uIce);
    vec3 r = reflect(v, normalize(vec3((a + b) * 0.035 * rough, 1.0, (a * 0.11 + b * 0.09) * rough)));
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
    float reachX = (sign(r.x) * (92.0 + 16.0 * woodsy) - (vWorld.x - uWall.x * 0.5)) / (abs(r.x) < 0.001 ? 0.001 : r.x);
    float upX = r.y * reachX;
    float topX = uSides * (0.75 + 1.0 * (nz(vec2((p.y + r.z * reachX) * 0.007, 0.77)).r - 0.3));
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
        float stone2 = step(0.0, t2) * step(arch, up) * (1.0 - smoothstep(uSpan.z, uSpan.z + 0.5, up));
        sky = mix(sky, vec3(0.66, 0.6, 0.58) * uFill, stone2 * 0.8);
    }
    float facing = max(-v.y, 0.0);
    vec3 own = uDeep * mix(uFill, uLightColor, 0.5) * (0.85 + 0.2 * n.r);
    vec3 c = mix(own, sky, 0.3 + 0.7 * pow(1.0 - facing, 2.6));
    c = mix(c, mix(own, sky, 0.35) * 1.02, breath * 0.4 * (1.0 - uNight * 0.6));
    if (uStarry > 0.01) c += starry(vec3(0.0), normalize(vec3(r.x, r.y * 1.1 + 0.05, r.z)), uStarry) * 1.15; // the sky lies down in it
    if (uIce > 0.5) return iceAt(c, sky, n, shore, shadow, facing);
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
    c = mix(c, mix(uGlow, vec3(1.0, 0.985, 0.93), 0.45), glint * 0.95);
    c = mix(c, uGlow, clamp(path, 0.0, 1.0) * 0.3 * uSunUp * low);
    float moonPath = pow(max(dot(way, toMoon), 0.0), 170.0);
    c += vec3(0.62, 0.7, 0.92) * smoothstep(0.66 - 0.22 * moonPath, 0.8, dab) * moonPath * 0.8 * uNight;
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
    // The plane, mirrored, when it skims.
    vec3 image = vec3(uPlane.x, 2.0 * vWorld.y - uPlane.y, uPlane.z);
    float along = dot(image - cameraPosition, v);
    vec3 q = cameraPosition + v * along - image + vec3((a + b) * 0.25, 0.0, 0.0);
    float wing = (1.0 - smoothstep(0.6, 0.85, abs(q.x))) * (1.0 - smoothstep(0.05, 0.13, abs(q.y + abs(q.x) * 0.16)));
    c = mix(c, vec3(0.98, 0.95, 0.88) * mix(uFill, uLightColor, 0.7), wing * 0.6 * step(1.0, along));
    float lip = smoothstep(-0.8, -0.2, shore) * (0.4 + 0.6 * smoothstep(0.35, 0.7, dab));
    return mix(c, vec3(1.0, 0.99, 0.96) * mix(uFill, uLightColor, 0.7), lip * 0.45 * (1.0 - 0.6 * uNight));
}
void main() {
    vec2 p = vWorld.xz;
    vec4 n = nz(p * 0.0083);
    vec4 m = nz(p * vec2(0.047, 0.039) + 0.3);
    float fine = nz(p * vec2(0.21, 0.13)).b;
    float shore = vShore.x + (m.r - 0.5) * 2.4 * smoothstep(0.0, 1.5, abs(vShore.y));
    vec3 v = normalize(vWorld - cameraPosition);
    float shadow = cloudsOver(p);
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
        vec3 nn = normalize(lie + vec3(h0 - hx, 0.0, h0 - hz) * (1.1 + 2.2 * steepness));
        float close = 1.0 - smoothstep(25.0, 110.0, vDist);
        // Meadow: sun-warmed and dry on the rises, lush in the hollows.
        vec3 lit = mix(uGrass, uDry, smoothstep(0.4, 0.75, n.g * 0.75 + m.g * 0.25) * 0.75);
        lit = mix(lit, uGrass * vec3(0.82, 0.96, 0.8), smoothstep(0.55, 0.3, n.r) * 0.6);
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
            float field = floor((p.y + (n.r - 0.5) * 30.0) / 46.0);
            float across = p.x * (0.42 + 0.08 * hash1(vec2(field, 3.0))) + p.y * (hash1(vec2(field, 5.0)) - 0.5) * 0.12 + (m.r - 0.5) * 0.35;
            float tuft = smoothstep(0.3, 0.62, abs(fract(across) - 0.5) * 2.0 + (fine - 0.5) * 0.3);
            tuft = mix(tuft, 0.62, smoothstep(90.0, 200.0, vDist));
            vec3 row = mix(uRow[1], uRow[0], tuft);
            float k = vGrows.y * (1.0 - wood);
            lit = mix(lit, row * 1.08, k * 0.94);
            shade = mix(shade, row * vec3(0.6, 0.62, 0.8), k * 0.9);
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
        float woody = smoothstep(0.4, 0.68, wood + (crowns - 0.5) * 0.35 + (m.r - 0.5) * 0.3);
        if (woody > 0.01) {
            float firs = smoothstep(0.35, 0.65, n.g * 0.6 + m.r * 0.4 + vShore.w * 0.5);
            float pick = hash1(floor(p * 0.13 + (m.rg - 0.5) * 3.0));
            vec3 leaf = pick < 0.3 ? uCanopy[0] : (pick < 0.55 ? uCanopy[1] : (pick < 0.8 ? uCanopy[2] : uCanopy[3]));
            leaf = mix(leaf, pick < 0.5 ? uCanopyDark[0] : uCanopyDark[1], firs) * (0.8 + 0.35 * crowns);
            woody *= 0.5 + 0.5 * smoothstep(40.0, 110.0, vDist);
            lit = mix(lit, leaf * 0.92, woody);
            shade = mix(shade, leaf * vec3(0.42, 0.52, 0.62), woody);
        }
        // Bare rock where it's too steep for grass, in beds; gravel along the water.
        float steep = 1.0 - smoothstep(0.4, 0.5, normalize(vNormal).y + (m.r - 0.5) * 0.16 + (fine - 0.5) * 0.1);
        steep = max(steep, smoothstep(0.12, 0.4, vShore.w + (m.r - 0.5) * 0.3));
        float beach = (1.0 - smoothstep(0.6, 3.0, shore + (m.g - 0.5) * 3.0)) * 0.85 * (1.0 - wood * 0.6);
        float face = nz(vec2((p.x + p.y) * 0.03, vWorld.y * 0.02)).r;
        float crack = nz(vec2((p.x - p.y * 0.6) * 0.085, vWorld.y * 0.03 + 0.4)).g;
        float bed = nz(vec2((p.x + p.y) * 0.006, vWorld.y * 0.021 + (p.x - p.y) * 0.004)).r;
        vec3 rock = uRock * (0.68 + 0.46 * smoothstep(0.25, 0.75, face)) * (0.82 + 0.34 * bed);
        rock = mix(rock, rock * mix(vec3(1.12, 0.86, 0.74), vec3(0.9, 0.8, 0.86), step(0.5, fract(vWorld.y * 0.16 + bed * 1.4))), uStrata * 0.8);
        rock *= mix(vec3(0.6, 0.58, 0.72), vec3(1.0), smoothstep(0.18, 0.34, crack));
        float ledge = smoothstep(0.6, 0.74, nz(vec2((p.x + p.y) * 0.013, vWorld.y * 0.11)).r);
        steep *= 1.0 - 0.75 * ledge * (1.0 - smoothstep(0.3, 0.8, vShore.w));
        lit = mix(lit, rock, steep);
        shade = mix(shade, rock * vec3(0.5, 0.53, 0.7), steep);
        vec3 gravel = mix(uDry, vec3(0.93, 0.9, 0.85), 0.55) * (0.9 + 0.16 * fine);
        lit = mix(lit, gravel, beach);
        shade = mix(shade, gravel * vec3(0.66, 0.7, 0.84), beach);
        // Light: the lie of the land, then the crowns' own roundness, then the clouds between it and the sun.
        float rag = m.r * 0.62 + n.r * 0.26 + fine * 0.12;
        float tone = toneOf(nn, rag);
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
        c = washOf(lit, shade, tone);
        float day = 1.0 - uNight;
        c *= 0.9 + 0.2 * n.r;
        c = mix(c, vec3(0.995, 0.98, 0.94) * mix(vec3(1.0), uLightColor, 0.6), tone * smoothstep(0.62, 0.9, m.r) * 0.22 * (1.0 - woody) * (1.0 - vGrows.y * 0.7) * day);
        float blades = nz(p * vec2(0.34, 0.09)).b;
        c *= 1.0 - 0.12 * close * smoothstep(0.5, 0.8, blades) * (1.0 - uSnow * 0.75);
        if (vGrows.z > 0.02 && uSnow < 0.5) {
            // Flowers: sheets of them, each kind keeping to its own drift.
            float drift = smoothstep(0.4, 0.62, n.g * 0.45 + m.g * 0.55 + 0.1 * uDawn) * vGrows.z * (1.0 - woody) * (1.0 - steep) * (1.0 - quilt);
            float kindly = nz(p * 0.017 + 0.6).r;
            vec3 most = kindly < 0.42 ? uFlower[0] : (kindly < 0.62 ? uFlower[1] : uFlower[2]);
            vec2 cell = p * 1.25;
            vec2 id = floor(cell);
            float r = hash1(id + 4.2);
            vec2 at2 = vec2(hash1(id + 1.3), hash1(id + 8.6)) * 0.5 + 0.25;
            vec2 away = (fract(cell) - at2) * vec2(1.0, 0.8);
            float dabbed = (1.0 - smoothstep(0.13, 0.26, length(away) + (fine - 0.5) * 0.08)) * step(0.3, r) * smoothstep(11.0, 24.0, vDist) * (1.0 - smoothstep(30.0, 70.0, vDist));
            vec3 petal = r < 0.74 ? most : (r < 0.88 ? uFlower[1] : uFlower[0]);
            c = mix(c, petal * mix(uFill, uLightColor, 0.4 + 0.6 * tone), max(dabbed * drift, drift * 0.34 * smoothstep(24.0, 70.0, vDist)));
        }
        if (uLupin.z > 0.01) {
            // Lupins: the hills go blue, one after another, as far as the song has run.
            float gone = uLupin.y - p.y + (n.g - 0.5) * 34.0 - abs(p.x) * 0.12;
            float open = smoothstep(uLupin.x, uLupin.x - 16.0, gone) * smoothstep(-34.0, -8.0, gone);
            float drift = smoothstep(0.3, 0.46, n.r * 0.42 + m.g * 0.4 + 0.18 * nz(p * 0.0031).g) * (1.0 - woody) * (1.0 - steep) * smoothstep(0.8, 2.6, shore);
            vec2 cell = p * vec2(1.7, 1.2); vec2 id = floor(cell);
            float r = hash1(id + 6.1);
            float spike = (1.0 - smoothstep(0.16, 0.34, length((fract(cell) - vec2(0.3 + 0.4 * r, 0.5)) * vec2(1.0, 0.6)))) * step(0.22, r);
            vec3 blue = mix(vec3(0.36, 0.46, 1.0), vec3(0.68, 0.54, 1.0), smoothstep(0.35, 0.7, m.r)) * mix(uFill * 1.25, mix(uLightColor, vec3(1.0), 0.55), 0.4 + 0.6 * tone);
            float near2 = 1.0 - smoothstep(26.0, 60.0, vDist);
            c = mix(c, blue * (0.9 + 0.3 * spike), open * drift * uLupin.z * mix(0.86, 0.5 + 0.5 * spike, near2));
            c += vec3(0.7, 0.75, 1.0) * exp(-pow((gone - uLupin.x + 8.0) * 0.12, 2.0)) * drift * 0.22; // the edge of it as it runs
        }
        if (uSnow > 0.5) c += auroraAt(normalize(vec3(0.1, 0.24, -1.0))) * 0.1 * smoothstep(0.5, 1.0, nn.y) + vec3(0.03, 0.16, 0.12) * uAurora * uNight;
        c *= 1.0 - 0.1 * (1.0 - smoothstep(0.0, 0.4, shore)) * smoothstep(0.35, 0.65, m.r);
        c += uRim * 0.12 * tone;
        c = livingGround(c, vWorld, vDist, tone, uSnow);
    }
    c = inAir(c, vWorld, vDist);
    // Where the sheet ends it's already air.
    c = mix(c, airAt(p - cameraPosition.xz), 0.5 * smoothstep(420.0, 590.0, vDist));
    gl_FragColor = vec4(c, 1.0);
}`,
    });
}

/** The sheet, a piece for each stretch: `[{ mesh, from, to, seen }]` in beats, `seen` how many ahead it's drawn from. */
export function ground(scene, U, { lay, course, BEAT, pigments, phone, keep }) {
    const paint = keep(material(U, pigments));
    const first = -BEFORE * BEAT;
    const last = (course.beats + REACH) * BEAT;
    const ACROSS = phone ? 62 : 92;
    const columns = ACROSS + 1;
    const xs = Array.from({ length: columns }, (_, i) => {
        const u = (i / ACROSS) * 2 - 1;
        return 48 * u + 382 * Math.sign(u) * Math.abs(u) ** 2.35;
    });
    // Close rows on the high ground and at each brink; wide ones down where you only ever look from far above.
    const rows = [first];
    while (rows.at(-1) < last) {
        const beat = rows.at(-1) / BEAT;
        const brink = lay.lips.some((lip) => beat > lip.beat - (lip.up ? 13 : 5) && beat < lip.beat + 6);
        const near = beat < course.beats + 14;
        rows.push(rows.at(-1) + (brink ? 1.9 : near ? 2.6 : 3.6 + Math.max(0, beat - course.beats - 40) * 0.05) * (phone ? 1.55 : 1));
    }
    const heights = new Float32Array(rows.length * columns);
    rows.forEach((s, r) => xs.forEach((x, i) => (heights[r * columns + i] = lay.height(x, s / BEAT))));
    const pieces = [];
    const long = 26;
    for (let start = 0; start < rows.length - 1; start += long) {
        const stop = Math.min(rows.length - 1, start + long);
        const count = (stop - start + 1) * columns;
        const position = new Float32Array(count * 3);
        const normal = new Float32Array(count * 3);
        const grows = new Float32Array(count * 4);
        const shore = new Float32Array(count * 4);
        const index = [];
        let k = 0;
        for (let r = start; r <= stop; r++) {
            const beat = rows[r] / BEAT;
            const now = { ...lay.now(beat) };
            for (let i = 0; i < columns; i++, k++) {
                const x = xs[i];
                position.set([x, heights[r * columns + i], -rows[r]], k * 3);
                const l = Math.max(0, i - 1);
                const e = Math.min(columns - 1, i + 1);
                const n = Math.max(0, r - 1);
                const f = Math.min(rows.length - 1, r + 1);
                const gx = (heights[r * columns + e] - heights[r * columns + l]) / (xs[e] - xs[l]);
                const gz = -(heights[f * columns + i] - heights[n * columns + i]) / (rows[f] - rows[n]);
                const size = Math.hypot(gx, 1, gz);
                normal.set([-gx / size, 1 / size, -gz / size], k * 3);
                grows.set([now.fields, now.rows, now.flowers, now.heath], k * 4);
                const d = lay.shore(x, beat, now);
                shore.set([Math.max(-30, Math.min(30, d)), Math.min(3, Math.abs(d)), d > 1 ? lay.wood(x, beat, now) : 0, lay.face(x, beat)], k * 4);
                if (r > start && i) index.push(k - columns - 1, k - columns, k - 1, k - 1, k - columns, k);
            }
        }
        const geometry = keep(new THREE.BufferGeometry());
        geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
        geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
        geometry.setAttribute('aGrows', new THREE.BufferAttribute(grows, 4));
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
