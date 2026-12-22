// The sky (docs/fly-worlds-plan.md): one sphere round the camera, washed wet into wet from the horizon up, its clouds lit on the side toward
// the sun; stars, the moon and, in some worlds, an aurora by night. The mountains along its edge are range.js's.

import * as THREE from 'three';
import { PAINT } from './paint.js';

/** The sky as a function of the way you look: the sky itself, and the water that mirrors it, both read this. */
export const SKY = /* glsl */ `
uniform float uAurora; uniform vec3 uFlash;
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
// The stars, laid over what's there.
vec3 starry(vec3 c, vec3 d, float much) {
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
vec3 skyWash(vec3 d) {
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
}`;

function skyMaterial(U) {
    return new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        uniforms: U,
        vertexShader: /* glsl */ `varying vec3 vWay; void main() { vWay = position; gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0); }`,
        fragmentShader: /* glsl */ `
varying vec3 vWay;
uniform float uStreaks, uClouds, uClear, uDisc, uHalo, uMoonDisc, uRain, uRainAt, uBow, uFlicker;
${PAINT}
${SKY}
float cloudAt(vec2 q) { return nz(q * 0.085).r * 0.62 + nz(q * 0.23 + 0.4).g * 0.38; }
void main() {
    vec3 d = normalize(vWay);
    vec3 c = skyWash(d);
    float s = max(dot(d, uSun), 0.0);
    // Pigment settling as it dried: broad blooms, a little more or less water.
    float bloom = nz(vec2(d.x * 0.7 - 0.2, d.y * 1.3)).a;
    c *= 0.975 + 0.05 * bloom;

    if (uStars > 0.01 && d.y > 0.0) c = starry(c, d, 1.0);
    if (uAurora * uNight > 0.01 && d.y > 0.0) c += auroraAt(d);

    // The sun: a disc of bare paper with its warmth bled round it.
    float ragged = (nz(d.xy * 3.0).r - 0.5) * 0.0002;
    float off = (1.0 - s) / (uDisc * uDisc);
    c = mix(c, mix(vec3(1.0, 0.985, 0.92), uSunColor, 0.3 * smoothstep(1.4, 2.2, uDisc)), smoothstep(0.00115, 0.0006, off - ragged) * uSunUp);
    c = mix(c, uSunColor, (smoothstep(0.0035, 0.0012, off) - smoothstep(0.0012, 0.0005, off)) * 0.5 * uSunUp);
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
    float m = 1.0 - (1.0 - max(dot(d, uMoon), 0.0)) / (uMoonDisc * uMoonDisc);
    c = mix(c, vec3(0.72, 0.78, 0.92), (pow(m, 420.0) * 0.34 + pow(m, 40.0) * 0.13) * uNight);
    c = mix(c, vec3(0.98, 0.96, 0.88) * (0.84 + 0.18 * nz(d.xy * 2.6).r), smoothstep(0.99955, 0.99972, m) * uNight);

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
    const sphere = new THREE.Mesh(keep(new THREE.SphereGeometry(600, 24, 12)), keep(skyMaterial(U)));
    sphere.renderOrder = -10;
    sphere.frustumCulled = false;
    scene.add(sphere);
}
