// The sky (docs/fly-worlds-plan.md): one sphere round the camera, washed wet into wet from the horizon up, its clouds lit on the side toward
// the sun; stars, the moon and, in some worlds, an aurora by night. The mountains along its edge are range.js's.

import * as THREE from 'three';
import { PAINT } from './paint.js';

/** The sky as a function of the way you look: the sky itself, and the water that mirrors it, both read this. */
export const SKY = /* glsl */ `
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
uniform float uClouds, uAurora, uClear;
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

    if (uStars > 0.01 && d.y > 0.0) {
        float dark = uStars * smoothstep(0.02, 0.22, d.y);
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
    }
    if (uAurora * uNight > 0.01 && d.y > 0.02) {
        // Curtains of green and violet, brushed upward.
        float az = atan(d.x, -d.z);
        float t = uTime * 0.012;
        for (int i = 0; i < 2; i++) {
            float k = float(i);
            float foot = 0.16 + k * 0.13 + (nz(vec2(az * 0.22 + t + k * 0.37, 0.2 + k * 0.3)).r - 0.5) * 0.26;
            float up = d.y - foot;
            float fold = nz(vec2(az * 1.1 - t * 2.0 + k * 0.5, 0.71)).g;
            float a = smoothstep(-0.015, 0.02, up) * exp(-up * (6.0 - k * 1.5)) * fold * fold;
            c += mix(vec3(0.16, 0.62, 0.45), vec3(0.42, 0.26, 0.62), smoothstep(0.02, 0.3, up)) * a * 0.75 * uAurora * uNight;
        }
    }

    // The sun: a disc of bare paper with its warmth bled round it.
    float ragged = (nz(d.xy * 3.0).r - 0.5) * 0.0002;
    c = mix(c, vec3(1.0, 0.985, 0.92), smoothstep(0.99885, 0.9994, s + ragged) * uSunUp);
    c = mix(c, uSunColor, (smoothstep(0.9965, 0.9988, s) - smoothstep(0.9988, 0.9995, s)) * 0.5 * uSunUp);
    // The moon, its seas a little darker, in a halo.
    float m = max(dot(d, uMoon), 0.0);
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
        float body = smoothstep(cover, cover + 0.13, v + (rag - 0.5) * 0.07) * smoothstep(0.005, 0.07, d.y) * (1.0 - 0.6 * smoothstep(0.45, 0.85, d.y));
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
        c = mix(c, mix(uCloudLit, uGlow, pow(s, 6.0) * 0.6), smoothstep(0.34, 0.62, streak) * 0.42 * smoothstep(0.1, 0.3, d.y) * (1.0 - body));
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
