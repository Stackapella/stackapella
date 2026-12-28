// The sky (docs/fly-worlds-plan.md): one sphere round the camera, washed wet into wet from the horizon up, its clouds lit on the side toward
// the sun; stars, the moon and, in some worlds, an aurora by night. The mountains along its edge are range.js's.

import * as THREE from 'three';
import { BRUSH } from './brush.js';
import { NORTHERN, northernUniforms } from './northern.js';
import { PAINT } from './paint.js';

/** The sky as a function of the way you look: the sky itself, and the water that mirrors it, both read this. */
export const SKY = /* glsl */ `
${BRUSH}
uniform float uAurora; uniform vec3 uFlash; uniform vec2 uGalaxy; uniform vec4 uFirst; uniform float uMoonlit;
${NORTHERN}
// The northern lights: curtains hung in folds, bright along the hem, drawn up in rays from green through rose to violet.
vec3 auroraAt(vec3 d) {
    float az = atan(d.x, -d.z), t = uStill > 0.5 ? 0.0 : uTime * 0.016;
    vec3 sum = vec3(0.0);
    for (int i = 0; i < 3; i++) {
        float k = float(i);
        float fold = (nz(vec2(az * 0.17 + t * (0.7 + 0.3 * k) + k * 0.31, 0.15 + k * 0.27)).r - 0.5);
        float foot = 0.045 + k * 0.075 + fold * 0.2;
        float up = d.y - foot;
        // Where a curtain turns toward you it's bright, and its rays stand close.
        float slope = abs(nz(vec2(az * 0.17 + t * (0.7 + 0.3 * k) + k * 0.31 + 0.012, 0.15 + k * 0.27)).r - 0.5 - fold);
        float ray = nz(vec2(az * 1.9 + fold * 3.0 - t * 1.4, 0.53 + k * 0.2 + up * 0.05)).g * 0.65 + nz(vec2(az * 6.0 + fold * 7.0 + t * 2.2, 0.21 + up * 0.03)).r * 0.35;
        ray = smoothstep(0.24, 0.8, ray);
        float tall = 0.09 + 0.2 * ray;
        float a = smoothstep(-0.018, 0.012, up) * exp(-max(up, 0.0) / tall) * (0.25 + 0.95 * ray) * (0.7 + 9.0 * slope);
        vec3 c = mix(vec3(0.2, 0.95, 0.55), vec3(0.18, 0.72, 0.78), smoothstep(0.02, 0.12, up));
        c = mix(c, vec3(0.62, 0.32, 0.86), smoothstep(0.08, 0.26, up));
        c = mix(vec3(0.95, 0.45, 0.68), c, smoothstep(-0.02, 0.022, up));
        sum += c * a * (1.0 - 0.22 * k);
    }
    return sum * uAurora * uNight * smoothstep(0.0, 0.06, d.y) * 0.62;
}
// The great sky (uGalaxy: how much of it, and which way it leans): the Milky Way as a painter lifts it out of a wet night with a clean brush. It stands up
// from the valley's end across the whole sheet: cream at its heart, blue at its hem, a breath of rose, and the dark lane running up the middle of it.
vec3 galaxy(vec3 c, vec3 d, float much, int sizes) {
    d.x *= uGalaxy.y;
    float dark = uStars * smoothstep(-0.005, 0.09, d.y) * much * uGalaxy.x;
    float up = max(d.y, 0.0);
    vec2 q = vec2(up * 1.25 - d.x * 0.3, dot(d, vec3(0.894, 0.439, 0.094)));
    float hem = 0.0, body = 0.0, rift = 0.0;
    if (abs(q.y) < 0.62) { // beyond that there's only the dark
    // It wanders as it climbs, and it's cloud, not a beam: soft heaps at every size, so no edge of it is ever drawn.
    vec4 slow = nz(vec2(q.x * 0.31 + 0.2, q.y * 0.5 + 0.31)), heap = nz(vec2(q.x * 1.1, q.y * 1.5 + 0.4)), wisp = nz(vec2(q.x * 3.4 + 0.3, q.y * 4.1));
    float a = q.y + (slow.r - 0.5) * 0.09 + (heap.g - 0.5) * 0.075 + (wisp.r - 0.5) * 0.03;
    float billow = heap.r * 0.6 + wisp.g * 0.4;
    hem = exp(-a * a / 0.034); body = exp(-a * a / 0.0095); float heart = exp(-a * a / 0.0036);
    float low = 1.0 - smoothstep(0.02, 0.75, up);
    // The dark lane down the middle of it, thin and broken, throwing an arm out here and there.
    float lane = q.y + (slow.r - 0.5) * 0.09 - 0.012 + (heap.b - 0.5) * 0.06 + (wisp.b - 0.5) * 0.035;
    rift = exp(-lane * lane / 0.00032) * smoothstep(0.36, 0.62, nz(vec2(q.x * 1.6 + 0.1, 0.18)).r) + 0.55 * smoothstep(0.58, 0.78, nz(vec2(q.x * 1.0 - q.y * 1.9, q.y * 2.2 + q.x * 0.8)).g) * body;
    rift = clamp(rift, 0.0, 1.0);
    vec3 pale = mix(vec3(0.34, 0.54, 0.84), vec3(0.72, 0.78, 0.95), body);
    pale = mix(pale, vec3(0.86, 0.60, 0.80), smoothstep(0.46, 0.72, slow.g * 0.6 + heap.b * 0.4) * hem * 0.55);
    pale = mix(pale, vec3(1.0, 0.92, 0.82), clamp(heart * (0.3 + 0.5 * low) + body * smoothstep(0.5, 0.75, billow) * 0.3, 0.0, 0.9));
    float cloud = smoothstep(0.15, 0.85, billow);
    float lifted = (hem * 0.21 * (0.4 + cloud) + body * (0.2 + 0.4 * cloud) + heart * (0.1 + 0.3 * cloud)) * (0.74 + 0.26 * low) * (1.0 - 0.62 * rift);
    lifted *= mix(0.4, 1.0, smoothstep(0.2, 0.36, d.y)); // quieter low down, where the next ring stands against it
    c = mix(c, pale, clamp(lifted, 0.0, 0.72) * dark * (1.0 - 0.62 * uNorth.x)); // it gives way to the northern lights
    }
    // Stars at every size, thick as spilt salt along the Way, and out in the dark a few great ones with room round them.
    vec2 on = vec2(atan(d.x, -d.z), asin(clamp(d.y, -1.0, 1.0)));
    for (int i = 0; i < sizes; i++) {
        float k = float(i);
        float size = i == 0 ? 21.0 : i == 1 ? 52.0 : i == 2 ? 104.0 : 190.0;
        vec2 cell = on * size + k * 7.3; vec2 id = floor(cell);
        float r = hash1(id + k * 17.0 + 0.7);
        float rare = i == 0 ? 0.93 + 0.05 * hem : i == 1 ? 0.915 - 0.05 * hem : i == 2 ? 0.9 - 0.16 * hem : 0.93 - 0.36 * body;
        if (r < rare) continue;
        float r2 = hash1(id + 3.1), r3 = hash1(id + 7.7);
        float off = length(fract(cell) - vec2(r2, r3) * 0.4 - 0.3);
        float big = i == 0 ? 0.055 + 0.035 * r3 : i == 1 ? 0.085 + 0.06 * r2 : i == 2 ? 0.13 + 0.07 * r3 : 0.2;
        float twinkle = uStill > 0.5 ? 1.0 : 0.82 + 0.18 * sin(uTime * (1.0 + r2 * 2.6) + r3 * 60.0);
        vec3 ink = r3 < 0.24 ? vec3(1.0, 0.86, 0.66) : r3 < 0.6 ? vec3(1.0, 0.98, 0.93) : vec3(0.82, 0.9, 1.0);
        float a2 = (1.0 - smoothstep(big * 0.7, big * 1.2, off)) + (i == 0 ? 0.3 * exp(-off * off * 60.0) : 0.0);
        c = mix(c, ink, clamp(a2 * twinkle * dark * (i < 2 ? 1.0 : 1.0 - 0.45 * uGogh) * (i == 0 ? 1.0 : i == 1 ? 0.95 : i == 2 ? 0.75 : 0.6) * (1.0 - 0.5 * rift), 0.0, 1.0));
    }
    return c;
}
// The first star out (uFirst: which way, and how bright): a touch of bare paper with its light bled into the wet sky round it.
vec3 firstStar(vec3 c, vec3 d, float much) {
    float off = length(d - uFirst.xyz);
    if (off > 0.3 || uFirst.w < 0.01) return c;
    float w = uFirst.w * much;
    float dusk = clamp(uDusk * 0.7 + uNight, 0.0, 1.0);
    c = mix(c, vec3(1.0, 0.96, 0.84), clamp((exp(-off * off * 2600.0) * 0.5 + exp(-off * 26.0) * 0.3 * dusk) * w, 0.0, 1.0));
    float edge = 0.0062 + 0.0022 * dusk + (nz(d.xy * 9.0 + 0.3).b - 0.5) * 0.0016;
    return mix(c, vec3(1.0, 0.99, 0.94), (1.0 - smoothstep(edge * 0.72, edge * 1.2, off)) * min(w * 1.15, 1.0));
}
// The stars, laid over what's there.
vec3 starry(vec3 c, vec3 d, float much) {
    if (uGalaxy.x > 0.01) return galaxy(c, d, much, 4);
    float dark = uStars * smoothstep(0.02, 0.22, d.y) * much;
    // The Milky Way: a pale wash across the night.
    float across = dot(d, normalize(vec3(0.75, 0.42, 0.35)));
    float way = exp(-across * across * 26.0) * (0.35 + 0.65 * nz(d.xy * 0.9).r);
    c += vec3(0.16, 0.19, 0.3) * way * dark;
    for (int i = 0; i < 2; i++) {
        float size = i == 0 ? 62.0 : 130.0;
        vec2 cell = vec2(atan(d.x, -d.z), asin(clamp(d.y, -1.0, 1.0))) * size;
        vec2 id = floor(cell);
        float r = hash1(id + float(i) * 17.0);
        float rare = i == 0 ? 0.955 : 0.94 - way * 0.05;
        if (r > rare) {
            vec2 at = vec2(hash1(id + 3.1), hash1(id + 7.7)) * 0.5 + 0.25;
            float dot2 = 1.0 - smoothstep(0.03, i == 0 ? 0.17 : 0.2, length(fract(cell) - at));
            float twinkle = uStill > 0.5 ? 1.0 : 0.78 + 0.22 * sin(uTime * (1.2 + r * 4.0) + r * 90.0);
            c = mix(c, mix(vec3(1.0, 0.95, 0.84), vec3(0.86, 0.92, 1.0), hash1(id + 1.0)), dot2 * twinkle * dark * (i == 0 ? 0.95 : 0.5));
        }
    }
    return c;
}
// A rare moment's own painting (wonders/rare-sky-paint.js), laid in the sky where it belongs: where its alpha is it covers, and where it isn't its color is light.
uniform sampler2D uPainting; uniform vec4 uPaintAt; uniform vec2 uPaintHow; // its middle (round, up) and half its size; how much of it there is, and how it's turned
vec3 painted(vec3 c, vec3 d) {
    if (uPaintHow.x < 0.004) return c;
    vec2 p = vec2(atan(d.x, -d.z), d.y) - uPaintAt.xy;
    float s = sin(uPaintHow.y), k = cos(uPaintHow.y);
    p = vec2(k * p.x + s * p.y, k * p.y - s * p.x) / uPaintAt.zw;
    vec4 t = textureLod(uPainting, p * 0.5 + 0.5, 0.0) * step(max(abs(p.x), abs(p.y)), 1.0) * uPaintHow.x;
    return c * (1.0 - t.a) + t.rgb;
}
vec3 bareSky(vec3 d) {
    float az = dot(normalize(d.xz + vec2(0.0001)), normalize(uSun.xz));
    float h = d.y + (nz(vec2(d.x * 0.35 + d.z * 0.1, d.y * 0.9 + 0.3)).r - 0.5) * 0.07 * smoothstep(0.0, 0.2, d.y);
    vec3 c = mix(uEdge, uLow, smoothstep(0.0, 0.085, h));
    c = mix(c, uMid, smoothstep(0.05, 0.24, h));
    c = mix(c, uHigh, smoothstep(0.17, 0.44, h));
    c = mix(c, uTop, smoothstep(0.36, 0.8, h));
    // Away from the sun an evening's horizon turns to rose and slate.
    c = mix(c, mix(uMid, uHigh, 0.35), (1.0 - smoothstep(0.55, 1.0, az)) * 0.75 * uDusk * (1.0 - smoothstep(0.02, 0.4, h)));
    float s = max(dot(d, uSun), 0.0);
    float day = 1.0 - uNight;
    c = mix(c, uGlow, clamp(pow(s, 14.0) * (0.25 + 0.5 * uDusk) + pow(s, 90.0) * 0.6, 0.0, 1.0) * max(day, uDawn * 0.4));
    c += uFlash * exp(-max(d.y, 0.0) * 5.0);
    return c;
}
// As the water sees it, whatever hangs in it included.
vec3 skyWash(vec3 d) { return painted(bareSky(d), d); }`;

function skyMaterial(U) {
    return new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        uniforms: U,
        vertexShader: /* glsl */ `varying vec3 vWay; void main() { vWay = position; gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0); }`,
        fragmentShader: /* glsl */ `
varying vec3 vWay;
uniform vec3 uMoonInk; uniform float uStreaks, uClouds, uClear, uDisc, uHalo, uMoonDisc, uRain, uRainAt, uBow, uFlicker;
${PAINT}
${SKY}
float cloudAt(vec2 q) { return nz(q * 0.085).r * 0.62 + nz(q * 0.23 + 0.4).g * 0.38; }
void main() {
    vec3 d = normalize(vWay);
    vec3 c = bareSky(d);
    float s = max(dot(d, uSun), 0.0);
    // Pigment settling as it dried: broad blooms, a little more or less water.
    float bloom = nz(vec2(d.x * 0.7 - 0.2, d.y * 1.3)).a;
    c *= 0.975 + 0.05 * bloom;

    if (uStars > 0.01 && d.y > 0.0) c = starry(c, d, 1.0);
    if (uGogh * uStars > 0.01 && d.y > 0.0) c = stroked(c, d, uStars, 1.0);
    if (uFirst.w > 0.01) c = firstStar(c, d, 1.0);
    if (uAurora * uNight > 0.01 && d.y > 0.0) c += auroraAt(d);
    float over = uVeil.x * uVeil.z; // by day a line's light is laid over the clouds too, or they'd hide it
    if (over < 0.99) c = northern(c, d, 1.0 - over);

    // The sun: a disc of bare paper with its warmth bled round it.
    float ragged = (nz(d.xy * 3.0).r - 0.5) * 0.0002;
    float off = (1.0 - s) / (uDisc * uDisc);
    if (uMonet > 0.01 && d.y > 0.0) c = broken(c, texture2D(uTouches, vec2(atan(d.x, -d.z) * 2.1 + d.y * 0.5, d.y * 4.6 - d.x * 0.7)).rgb, 0.3 * smoothstep(0.0, 0.1, d.y));
    c = mix(c, mix(vec3(1.0, 0.985, 0.92), uSunColor, max(step(0.001, uMonet), 0.3 * smoothstep(1.4, 2.2, uDisc))), smoothstep(0.00115, 0.0006, off - ragged) * uSunUp);
    c = mix(c, uSunColor, (smoothstep(0.0035, 0.0012, off) - smoothstep(0.0012, 0.0005, off)) * (uMonet > 0.001 ? 0.22 : 0.5) * uSunUp);
    if (uHalo > 0.01) {
        // Ice in the air: a ring of light round the sun, warm inside and blue out, and a false sun either side of it.
        float wide = acos(clamp(s, -1.0, 1.0));
        float ring = smoothstep(0.205, 0.226, wide) * (1.0 - smoothstep(0.226, 0.30, wide));
        vec3 tint = mix(vec3(1.0, 0.78, 0.62), vec3(0.86, 0.94, 1.0), smoothstep(0.21, 0.26, wide));
        vec3 across = normalize(vec3(-uSun.z, 0.0, uSun.x));
        float beside = abs(dot(d, across));
        float level = exp(-pow((d.y - uSun.y) * 34.0, 2.0));
        float dogs = exp(-pow((beside - 0.226) * 36.0, 2.0)) * level + 0.4 * smoothstep(0.2, 0.24, beside) * exp(-(beside - 0.22) * 12.0) * exp(-pow((d.y - uSun.y) * 80.0, 2.0));
        float pillar = exp(-pow(dot(d, across) * 60.0, 2.0)) * exp(-abs(d.y - uSun.y) * 5.0) * 0.4;
        c = mix(c, tint, clamp(ring * 0.72 + dogs * 1.25 + pillar, 0.0, 0.95) * uHalo * uSunUp);
    }
    // The moon, its seas a little darker, in a halo.
    float m = max(0.0, 1.0 - (1.0 - max(dot(d, uMoon), 0.0)) / (uMoonDisc * uMoonDisc));
    c = mix(c, mix(vec3(0.72, 0.78, 0.92), uMoonInk, 0.4), (pow(m, 420.0) * 0.34 + pow(m, 40.0) * 0.13) * uNight * uMoonlit);
    c = mix(c, uMoonInk * (0.84 + 0.18 * nz(d.xy * 2.6).r), smoothstep(0.99955, 0.99972, m) * uNight * uMoonlit);
    c = painted(c, d); // over the stars, the sun and the moon, behind the clouds

    // Clouds, painted on a high ceiling so they gather toward the horizon; each is lit on the side the sun is.
    if (d.y > 0.005) {
        vec2 q = d.xz / (d.y + 0.17) + vec2(uTime * 0.006, uTime * 0.002);
        float v = cloudAt(q);
        vec2 toSun = normalize(uSun.xz / (max(uSun.y, 0.0) + 0.17) - q);
        float open = v - cloudAt(q + toSun * 0.42);
        float rag = nz(q * 0.9).b;
        float cover = 1.0 - uClouds;
        // They part round the sun.
        v -= uClear * 0.22 * (1.0 - smoothstep(0.1, 0.5, uDawn));
        v -= (pow(s, 28.0) * 0.17 + pow(s, 420.0) * 0.3) * uSunUp;
        v -= (pow(m, 60.0) * 0.12 + pow(m, 900.0) * 0.3) * uNight;
        float body = smoothstep(cover, cover + 0.13, v + (rag - 0.5) * 0.07) * smoothstep(0.005, 0.07, d.y) * (1.0 - 0.96 * smoothstep(0.2, 0.33, d.y));
        float lit = smoothstep(-0.07, 0.11, open + (rag - 0.5) * 0.05);
        // Gold beside the sun, then coral, then rose as it gets further from it.
        vec3 bright = mix(mix(uCloudLit, uMid, (1.0 - smoothstep(0.72, 0.97, s)) * uDusk * 0.55), uGlow, clamp(pow(s, 9.0) * 0.8, 0.0, 1.0));
        vec3 cc = mix(uCloudShade, bright, lit);
        cc = mix(cc, c, 0.18);
        // The thin rim nearest the sun is bare paper; the far rim holds pooled pigment.
        float rim = body * (1.0 - body) * 4.0;
        cc = mix(cc, bright + 0.06, rim * lit * 0.6);
        cc = mix(cc, uCloudShade * 0.94, rim * (1.0 - lit) * 0.35);
        c = mix(c, cc, body * 0.92);
        // High streaks, dragged with a dry brush.
        float streak = nz(vec2(q.x * 0.03 + q.y * 0.012, q.y * 0.16 + 0.1)).r * nz(vec2(q.x * 0.1, q.y * 0.3)).g;
        c = mix(c, mix(uCloudLit, uGlow, pow(s, 6.0) * 0.6), clamp(smoothstep(0.34 - 0.06 * max(uStreaks - 1.0, 0.0), 0.62, streak) * 0.42 * uStreaks, 0.0, 0.8) * smoothstep(0.1, 0.3, d.y) * (1.0 - smoothstep(0.17, 0.29, d.y)) * (1.0 - body));
    }
    if (over > 0.01) c = mix(northern(c, d, over), c, uSunUp * (1.0 - smoothstep(0.0011, 0.006, off))); // the sun shines through it, warm: under a jade light it was a pale green moon
    if (uRain > 0.01 || uBow > 0.01) {
        // A shower walking over the plain: a slate cloud, and the rain let down from it in slanting veils.
        float az = atan(d.x, -d.z) - uRainAt;
        float t = uStill > 0.5 ? 0.0 : uTime;
        float rag = nz(vec2(d.x * 1.1 + t * 0.003, d.y * 1.6 + 0.2)).r - 0.5;
        float wide = 1.0 - smoothstep(0.12, 0.34, abs(az + d.y * 0.25) + rag * 0.16);
        float over = smoothstep(0.15, 0.25, d.y + rag * 0.12) * (1.0 - smoothstep(0.4, 0.75, d.y + rag * 0.2)) * (1.0 - smoothstep(0.16, 0.52, abs(az) + rag * 0.2));
        float lit = nz(vec2(d.x * 1.9 + 0.3, d.y * 3.2)).g;
        c = mix(c, mix(uCloudShade * vec3(0.52, 0.56, 0.68), uCloudShade * 0.98, lit), over * uRain * 0.92);
        c += vec3(0.62, 0.66, 0.95) * over * uFlicker * lit * lit * exp(-pow((az + 0.03) * 7.0, 2.0)) * 1.5;
        float veil = nz(vec2((az + d.y * 0.3) * 2.6, 0.3 + d.y * 0.12 + t * 0.012)).r * 0.6 + nz(vec2((az + d.y * 0.3) * 11.0, 0.7 + d.y * 0.35 + t * 0.05)).g * 0.4;
        c = mix(c, uCloudShade * vec3(0.7, 0.75, 0.86), wide * smoothstep(0.24, 0.62, veil) * (1.0 - smoothstep(0.17, 0.27, d.y)) * uRain * 0.78);
        // And the bow, its colors in their order, a fainter one outside it turned about.
        float side = uRainAt > 0.0 ? 1.0 : -1.0;
        vec2 from = vec2(atan(d.x, -d.z) * side - 0.24, d.y + 0.13);
        float r = length(from);
        float k = (r - 0.36) / 0.034, k2 = (0.475 - r) / 0.05;
        vec3 bow = clamp(vec3(1.0 - abs(k - 0.86) * 2.4, 1.0 - abs(k - 0.52) * 2.5, 1.0 - abs(k - 0.2) * 2.5), 0.0, 1.0) + vec3(0.35, 0.0, 0.45) * clamp(1.0 - abs(k - 0.02) * 6.0, 0.0, 1.0);
        vec3 bow2 = clamp(vec3(1.0 - abs(k2 - 0.86) * 2.4, 1.0 - abs(k2 - 0.52) * 2.5, 1.0 - abs(k2 - 0.2) * 2.5), 0.0, 1.0);
        float fade = uBow * smoothstep(0.0, 0.05, d.y) * (0.72 + 0.4 * nz(d.xy * 1.7).r);
        c += (bow * 0.42 + bow2 * 0.13) * fade * vec3(1.0, 0.86, 0.95);
        c += vec3(0.08, 0.08, 0.07) * uBow * (1.0 - smoothstep(0.3, 0.36, r)); // it's lighter inside
    }
    // Under the horizon, past the land's end: the air.
    c = mix(c, airAt(d.xz), smoothstep(0.012, -0.02, d.y));
    gl_FragColor = vec4(c, 1.0);
}`,
    });
}

/** The sky's sphere, kept round the camera. */
export function skyDome(scene, U, keep) {
    northernUniforms(U);
    U.uPainting ??= { value: null }; // the water reads them too, so they're here before it's made
    U.uPaintAt ??= { value: new THREE.Vector4(0, 0, 1, 1) };
    U.uPaintHow ??= { value: new THREE.Vector2(0, 0) };
    U.uPart ??= { value: 0 };
    const sphere = new THREE.Mesh(keep(new THREE.SphereGeometry(600, 24, 12)), keep(skyMaterial(U)));
    sphere.renderOrder = -10;
    sphere.frustumCulled = false;
    scene.add(sphere);
}
