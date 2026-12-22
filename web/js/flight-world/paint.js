// The paint every part of a flight's world shares (docs/fly-worlds-plan.md): colors kept as they were mixed, one tiling
// texture of noise made in code (washes, granulation, blooms), and the GLSL for light on a surface and air over distance.

import * as THREE from 'three';

/** A color as painted: its sRGB numbers used as they are (the scene mixes paint, not light, and writes them to the screen). */
export const pigment = (hex) => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace);

/** Paint laid over the picture: it takes its cover out of the picture's alpha, which the paper pass reads as how much of the edges behind still shows. */
export const OVER = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };

const SIZE = 256;

/** Value noise that tiles every `period` cells. */
function tiling(period, seed) {
    const cell = (x, y) => {
        const s = Math.sin(((x + period) % period) * 127.1 + ((y + period) % period) * 311.7 + seed * 74.7) * 43758.5453;
        return s - Math.floor(s);
    };
    return (u, v) => {
        const x = u * period;
        const y = v * period;
        const i = Math.floor(x);
        const j = Math.floor(y);
        const f = x - i;
        const g = y - j;
        const a = f * f * (3 - 2 * f);
        const b = g * g * (3 - 2 * g);
        const top = cell(i, j) * (1 - a) + cell(i + 1, j) * a;
        const low = cell(i, j + 1) * (1 - a) + cell(i + 1, j + 1) * a;
        return top * (1 - b) + low * b;
    };
}

/** The noise texture: R soft washes, G another set of them, B pigment's grain, A blooms (rounded cells with pooled edges). */
export function noiseTexture() {
    for (const steps = mixNoise(); !steps.next().done; ); // mixed already, when a phone has done it a little at a time
    const texture = new THREE.DataTexture(noise, SIZE, SIZE, THREE.RGBAFormat);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
    return texture;
}

let noise = null; // the same for every world: mixed once, a few rows at a time
export function* mixNoise() {
    if (noise) return;
    const data = new Uint8Array(SIZE * SIZE * 4);
    const octaves = (periods, seed) => periods.map((p, i) => ({ at: tiling(p, seed + i), k: 0.5 ** i }));
    const washes = [octaves([4, 8, 16, 32, 64], 1), octaves([5, 10, 20, 40, 80], 11)];
    const grain = octaves([64, 128, 256], 21);
    const cells = 9;
    const spots = Array.from({ length: cells * cells }, (_, i) => {
        const r = (k) => Math.abs((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1);
        return [r(1), r(2)];
    });
    const channels = [new Float32Array(SIZE * SIZE), new Float32Array(SIZE * SIZE), new Float32Array(SIZE * SIZE), new Float32Array(SIZE * SIZE)];
    for (let y = 0; y < SIZE; y++) {
        if (y % 16 === 15) yield;
        for (let x = 0; x < SIZE; x++) {
            const u = x / SIZE;
            const v = y / SIZE;
            const at = y * SIZE + x;
            const sum = (set, a = u, b = v) => {
                let total = 0;
                for (const o of set) total += o.at(a, b) * o.k;
                return total;
            };
            const soft = sum(washes[0]);
            channels[0][at] = soft;
            channels[1][at] = sum(washes[1]);
            channels[2][at] = sum(grain);
            const wu = u + (soft - 0.95) * 0.05;
            const wv = v + (channels[1][at] - 0.95) * 0.05;
            const cx = Math.floor(wu * cells);
            const cy = Math.floor(wv * cells);
            let near = 9;
            let next = 9;
            for (let j = -1; j <= 1; j++) {
                for (let i = -1; i <= 1; i++) {
                    const spot = spots[((cy + j + cells) % cells) * cells + ((cx + i + cells) % cells)];
                    const d = Math.hypot(cx + i + spot[0] - wu * cells, cy + j + spot[1] - wv * cells);
                    if (d < near) [near, next] = [d, near];
                    else if (d < next) next = d;
                }
            }
            channels[3][at] = next - near;
        }
    }
    channels.forEach((channel, c) => {
        // Stretched to its full range (its middle 96%), so a threshold in a shader means what it says.
        const sorted = channel.filter((_, i) => i % 7 === 0).sort();
        const low = sorted[Math.floor(sorted.length * 0.02)];
        const high = sorted[Math.floor(sorted.length * 0.98)];
        for (let i = 0; i < channel.length; i++) data[i * 4 + c] = Math.max(0, Math.min(255, ((channel[i] - low) / (high - low)) * 255));
    });
    noise = data;
}

/** What every material here reads from the hour (light.js sets them): put before its own code. */
export const PAINT = /* glsl */ `
precision highp float;
uniform sampler2D uNoise;
uniform vec3 uTop, uHigh, uMid, uLow, uEdge, uGlow, uSunColor, uSun, uMoon, uLight, uLightColor, uFill, uAirCool, uAirWarm, uCloudLit, uCloudShade;
uniform float uNight, uDusk, uDawn, uTime, uStill, uHaze, uAirFar, uMist, uMistY, uSunUp, uStars, uCloudShadow;
uniform vec4 uSea; // the sea of clouds (grand/clouds.js): its level, how whole it is (0 gone, 1 unbroken), its swell, its drift
vec4 nz(vec2 p) { return texture2D(uNoise, p); }
float hash1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// Light on a surface: its lit wash and its shaded one, the edge between them ragged as a brush leaves it. A low sun still
// lights level ground (it rakes across it), so an evening has patches of gold and long cool shade.
float toneOf(vec3 n, float rag) {
    float l = dot(n, uLight) / (uLight.y * 0.75 + 0.42);
    return smoothstep(0.3, 0.74, l + (rag - 0.5) * 0.5);
}
vec3 washOf(vec3 lit, vec3 shade, float tone) { return mix(shade * uFill, lit * uLightColor, tone); }
// The air: far things take the sky's own color, warm toward the sun and cool away from it, and mist lies in the low ground.
vec3 airAt(vec2 way) {
    float s = max(dot(normalize(way), normalize(uSun.xz)), 0.0);
    return mix(uAirCool, uAirWarm, pow(s, 5.0));
}
// The shadows of clouds, crossing the land with the wind: 1 in the open, less under one.
float cloudsOver(vec2 xz) {
    if (uCloudShadow < 0.01) return 1.0;
    vec2 q = xz * 0.0021 + (uStill > 0.5 ? vec2(0.0) : vec2(uTime * 0.0034, uTime * 0.0021));
    return 1.0 - uCloudShadow * smoothstep(12.0, 80.0, distance(xz, cameraPosition.xz)) * smoothstep(0.47, 0.6, nz(q).r * 0.7 + nz(q * 2.7 + 0.31).g * 0.3);
}
// The sea of clouds in the valleys: how much of it lies here, and what color. Where it parts, it parts in rounded holes.
float seaWhole(vec2 xz) {
    float n = nz(xz * 0.0031 + uSea.w).r * 0.65 + nz(xz * 0.0093 - uSea.w).g * 0.35;
    return smoothstep(n - 0.14, n + 0.16, uSea.y * 1.4 - 0.2);
}
vec3 seaColor(vec2 way) {
    vec3 lit = mix(uCloudLit, uLightColor, 0.3);
    float s = max(dot(normalize(way), normalize(uSun.xz)), 0.0);
    return mix(mix(uCloudShade, lit, 0.62), uGlow, pow(s, 7.0) * 0.55 * uSunUp);
}
vec3 veiled(vec3 c, vec3 world, float dist) {
    if (uSea.y < 0.01) return c;
    float top = uSea.x + (nz(world.xz * 0.011 + uSea.w).r - 0.5) * uSea.z * 2.4;
    float deep = smoothstep(top + 5.0, top - 8.0, world.y);
    if (deep < 0.01) return c;
    return mix(c, seaColor(world.xz - cameraPosition.xz), deep * seaWhole(world.xz) * 0.97);
}
vec3 inAir(vec3 c, vec3 world, float dist) {
    vec2 way = world.xz - cameraPosition.xz;
    float far = 1.0 - exp(-pow(dist / (uAirFar * uHaze), 1.5));
    float low = uMist * exp(-max(world.y - uMistY, 0.0) / 5.0) * smoothstep(12.0, 80.0, dist);
    return veiled(mix(c, airAt(way), clamp(far + low * (1.0 - far), 0.0, 1.0)), world, dist);
}
`;

/** The standard vertex work for a solid in the world: where it is, which way it faces, how far off. */
export const SURFACE = /* glsl */ `
varying vec3 vWorld; varying vec3 vNormal; varying float vDist;
void surface(vec4 w, vec3 n) { vWorld = w.xyz; vNormal = n; vec4 mv = viewMatrix * w; vDist = -mv.z; gl_Position = projectionMatrix * mv; }
`;
