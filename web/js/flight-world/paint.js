// The paint every part of a flight's world shares (docs/fly-worlds-plan.md): colors kept as they were mixed, one tiling
// texture of noise made in code (washes, granulation, blooms), and the GLSL for light on a surface and air over distance.

import * as THREE from 'three';

/**
 * Light laid over the picture: it adds, and leaves the alpha as it was. The paper (paper.js) reads from the alpha what lies loosely over what, so a
 * light that wrote 1 there showed its whole reach as a dark, hard-edged shape against thin cloud, however faint it was itself.
 */
export const LIGHT = { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

/** A color as painted: its sRGB numbers used as they are (the scene mixes paint, not light, and writes them to the screen). */
export const pigment = (hex) => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace);

/** Paint laid over the picture: it takes its cover out of the picture's alpha, which the paper pass reads as how much of the edges behind still shows. */
export const OVER = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };
/** How far the sheet's alpha is lowered while a rib is thin, for the rib to raise it again as far as it's there. */
export const ROOM = 0.1;
/** The sheet's alpha where a tree's leaves are: all there, and yet the paper knows them, for a soft edge and no line of ink round every leaf (paper.js). */
export const LEAVES = 0.957;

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

/**
 * For what flies in its hundreds: out of the words' way, from the plane to the picture's right edge (`uBand`: its left, its foot, its top, and how much it's there, in the picture's own -1 to 1).
 * `pastWords(at, big)` is how far to move a great thing whole, in the picture's height: it goes by behind them in one quick move. `besideWords(at, big, side)` the same for one that hangs there: it's over them (`side` 1) or under them (-1) for good, so it never stops half way. `outOfWords(at, own)` moves `at` over or under them, each by its `own` 0 to 1, and gives how much of it there is: none as it goes from one side of them to the other.
 */
export const OUT_OF_WORDS = /* glsl */ `
uniform vec4 uBand;
float outOfWords(inout vec4 at, float own) {
    if (uBand.w < 0.002 || at.w < 0.1) return 1.0;
    vec2 p = at.xy / at.w;
    float middle = (uBand.y + uBand.z) * 0.5, off = p.y - middle, whole = (uBand.z - uBand.y) * 0.5 * (1.05 + 0.45 * own);
    float room = whole * uBand.w * smoothstep(uBand.x - 0.14, uBand.x + 0.04, p.x);
    at.y = (middle + (off < 0.0 ? -1.0 : 1.0) * sqrt(off * off + room * room)) * at.w;
    return mix(1.0, smoothstep(0.05, 0.4, abs(off) / max(whole, 0.001)), smoothstep(0.0, 0.5, room / max(whole, 0.001)));
}
float pastWords(vec4 at, float big) {
    if (uBand.w < 0.002 || at.w < 0.1) return 0.0;
    vec2 p = at.xy / at.w, half2 = big / at.w * vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
    float off = p.y - (uBand.y + uBand.z) * 0.5;
    float room = ((uBand.z - uBand.y) * 0.5 + half2.y) * uBand.w * smoothstep(uBand.x - 0.1, uBand.x + 0.1, p.x + half2.x);
    return room < 0.001 ? 0.0 : clamp(tanh(off / room * 12.0), -1.0, 1.0) * sqrt(off * off + room * room) - off;
}
float besideWords(vec4 at, float big, float side) {
    if (uBand.w < 0.002 || at.w < 0.1) return 0.0;
    vec2 p = at.xy / at.w, half2 = big / at.w * vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
    float off = (p.y - (uBand.y + uBand.z) * 0.5) * side, room = (uBand.z - uBand.y) * 0.5 + half2.y;
    return side * 0.5 * (room - off + sqrt((off - room) * (off - room) + 0.003)) * uBand.w * smoothstep(uBand.x - 0.1, uBand.x + 0.1, p.x + half2.x);
}
`;

/** What every material here reads from the hour (light.js sets them): put before its own code. */
export const PAINT = /* glsl */ `
precision highp float;
uniform sampler2D uNoise;
uniform vec3 uTop, uHigh, uMid, uLow, uEdge, uGlow, uSunColor, uSun, uMoon, uLight, uLightColor, uFill, uAirCool, uAirWarm, uCloudLit, uCloudShade;
uniform float uNight, uDusk, uDawn, uTime, uStill, uHaze, uAirFar, uMist, uMistY, uSunUp, uStars, uCloudShadow;
uniform vec4 uShade; // the first picture's near edge lies in shade: where the painter stands (x, z), how far it reaches, how deep (opening.js)
uniform vec3 uGorge; // where a canyon begins and ends (z), and how deep its shade is
uniform vec4 uSea; // the sea of clouds (grand/clouds.js): its level, how whole it is (0 gone, 1 unbroken), its swell, its drift
// Nothing of what you fly through is in the first picture: how much nearer it has yet to come before it's painted in, as you set out (canyon.js).
float notYet() { return 26.0 * (1.0 - smoothstep(0.0, 24.0, -cameraPosition.z)); }
vec4 nz(vec2 p) { return texture2D(uNoise, p); }
float hash1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// Light on a surface: its lit wash and its shaded one, the edge between them ragged as a brush leaves it. A low sun still
// lights level ground (it rakes across it), so an evening has patches of gold and long cool shade.
float toneOf(vec3 n, float rag) {
    float l = dot(n, uLight) / (uLight.y * 0.75 + 0.42);
    return smoothstep(0.3, 0.74, l + (rag - 0.5) * 0.5);
}
vec3 washOf(vec3 lit, vec3 shade, float tone) { return mix(shade * uFill, lit * uLightColor, tone); }
// Grass in a low gold sun ripens, it never goes acid: the yellow a brush would reach for there is straw and honey, with a little rose in it.
vec3 ripe(vec3 c) {
    float sour = min(c.r, c.g) - c.b;
    float k = smoothstep(0.2, 0.5, sour) * smoothstep(-0.1, 0.02, c.r - c.g) * (1.0 - uNight); // the greens stay green
    return mix(c, vec3(max(c.r, c.g * 1.05), c.g * 0.93, c.b + 0.42 * max(sour - 0.16, 0.0)), k);
}
// The low sun finds its way between the hills: over a bank in the shade, two or three broad pools of gold, as deep as the evening.
float goldOver(vec2 p) {
    if (uDusk < 0.02) return 0.0;
    float pool = textureLod(uNoise, p * vec2(0.031, 0.043) + vec2(0.35, 0.1), 0.0).r * 0.82 + textureLod(uNoise, p * vec2(0.11, 0.15) + 0.2, 0.0).g * 0.18;
    return smoothstep(0.5, 0.7, pool) * smoothstep(0.0, 0.2, uDusk) * (1.0 - uNight);
}
// The air: far things take the sky's own color, warm toward the sun and cool away from it, and mist lies in the low ground.
vec3 airAt(vec2 way) {
    float s = max(dot(normalize(way), normalize(uSun.xz)), 0.0);
    return mix(uAirCool, uAirWarm, pow(s, 5.0));
}
float skyOver(vec2 xz);
// What light there is on the ground: 1 in the open, less under a cloud, and less on a canyon's floor, with a few shafts of sun across it.
float cloudsOver(vec2 xz) {
    float open = skyOver(xz);
    if (uGorge.z < 0.01) return open;
    float in_ = (1.0 - smoothstep(uGorge.x - 14.0, uGorge.x + 2.0, xz.y)) * smoothstep(uGorge.y - 2.0, uGorge.y + 12.0, xz.y);
    float shaft = smoothstep(0.6, 0.68, nz(vec2(xz.y * 0.021 + xz.x * 0.012, 0.37)).r);
    return open * (1.0 - uGorge.z * in_ * (1.0 - 0.7 * shaft));
}
// How far the light of the flight has taken over from the first picture's own, 0 to 1: all at once, it was a jump over the whole land.
float setOut() { return 1.0 - smoothstep(0.0, 0.5, uShade.w); }
// The shadows of clouds, crossing the land with the wind.
float skyOver(vec2 xz) {
    float own = 1.0;
    if (uShade.w > 0.01) {
        float off = distance(xz, uShade.xy) + (nz(xz * 0.017 + 0.2).r - 0.5) * 9.0 + (nz(xz * 0.07).g - 0.5) * 3.0;
        float over = 1.0 - uShade.w * (1.0 - smoothstep(uShade.z - 0.7, uShade.z + 0.7, off));
        own = min(over, 1.0 - uCloudShadow * uShade.w * smoothstep(0.52, 0.6, nz(xz * 0.009 + 0.55).r) * smoothstep(uShade.z + 9.0, uShade.z + 22.0, off));
        if (setOut() < 0.01) return own;
    }
    if (uCloudShadow < 0.01) return own;
    vec2 q = xz * 0.0021 + (uStill > 0.5 ? vec2(0.0) : vec2(uTime * 0.0034, uTime * 0.0021));
    return own * (1.0 - uCloudShadow * setOut() * smoothstep(6.0, 34.0, distance(xz, cameraPosition.xz)) * smoothstep(0.47, 0.6, nz(q).r * 0.7 + nz(q * 2.7 + 0.31).g * 0.3));
}
// Low light across the land: the long shadows of trees and shoulders out of the picture lie over the way, and you rush across them.
float barsOver(vec2 p, float dist) {
    if (setOut() < 0.01) return 1.0;
    float bar = textureLod(uNoise, vec2(p.x * 0.006 + p.y * 0.004, p.y * 0.026 + p.x * 0.005), 0.0).r * 0.75 + textureLod(uNoise, vec2(p.x * 0.03, p.y * 0.09) + 0.6, 0.0).g * 0.25;
    return 1.0 - 0.62 * smoothstep(0.47, 0.6, bar) * (1.0 - smoothstep(60.0, 130.0, dist)) * setOut() * (1.0 - uNight) * (1.0 - 0.4 * uDusk);
}
// The clouds in the valleys: how much lies here, and what color. They lie in banks drawn out across the way, with the land between them:
// each bank has its own hour to go (seaBank, low where the cloud's thickest), so they thin and lift one after another.
float seaBank(vec2 xz) {
    return nz(xz * vec2(0.0046, 0.0122) + uSea.w).r * 0.6 + nz(xz * vec2(0.0104, 0.0235) - uSea.w).g * 0.4;
}
float seaWhole(vec2 xz) {
    float n = seaBank(xz);
    return smoothstep(n - 0.1, n + 0.2, uSea.y * 1.4 - 0.2);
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
    // Under a bank the land goes soft and blue-gray, more in one place than the next; only a whole sheet of cloud hides it.
    vec3 mist = seaColor(world.xz - cameraPosition.xz) * mix(vec3(1.0), mix(uCloudShade, vec3(1.0), 0.35), smoothstep(0.36, 0.62, nz(world.xz * vec2(0.0055, 0.014) + 0.31).g) * 0.8);
    return mix(c, mist, deep * seaWhole(world.xz) * mix(0.64, 0.97, smoothstep(0.7, 1.0, uSea.y)));
}
vec3 inAir(vec3 c, vec3 world, float dist) {
    vec2 way = world.xz - cameraPosition.xz;
    float far = 1.0 - exp(-pow(dist / (uAirFar * uHaze), 1.5));
    float low = uMist * exp(-max(world.y - uMistY, 0.0) / 5.0) * smoothstep(12.0, 80.0, dist);
    return veiled(mix(c, airAt(way), clamp(far + low * (1.0 - far), 0.0, 1.0)), world, dist);
}
`;

/** What comes and goes is washed in and out, a speck of the paper at a time, as everything in this country is: `uIn` 0 to 1 (a uniform; fragment shaders, after PAINT). */
export const WASHED = 'if (uIn < 0.995 && 0.02 + 0.6 * hash1(floor(gl_FragCoord.xy) * 0.137 + 3.1) + 0.38 * nz(gl_FragCoord.xy * 0.011).b > uIn) discard;';

/**
 * One hand over everything (fragment shaders, after PAINT): whatever a thing is, its light is laid on it as flat washes. `laid` is
 * `washOf` in three values: each wash ends in a ragged line where its pigment pooled as it dried, in its own color. `rag` is noise that's
 * fixed to the thing itself (its own place, never the screen's), so the paint holds still on what moves. `touched` is what the brush and the paper do
 * inside a wash: more water here and less there, grain settled in the hollows, and where the light's full and the brush ran dry, bare paper.
 */
export const HAND = /* glsl */ `
vec3 pooled(vec3 c, float much) { return mix(c, c * (c * 0.5 + 0.42), much); }
vec3 laidOn(vec3 lit, vec3 shade, float t, float rag, float lost) {
    float a = t + (rag - 0.5) * 0.26;
    // Most edges are found; some are lost, where the next wash went on before this one was dry.
    float w = max(mix(0.026, 0.2, lost), fwidth(a) * 0.75);
    float k = 0.5 * smoothstep(0.3 - w, 0.3 + w, a) + 0.5 * smoothstep(0.68 - w, 0.68 + w, a);
    vec3 c = washOf(lit, shade, mix(t, k, 0.86));
    float e1 = (a - 0.262) / 0.05, e2 = (a - 0.642) / 0.05;
    float sharp = (1.0 - 0.85 * lost) * (1.0 - smoothstep(0.03, 0.16, fwidth(a))); // far off, or on something small, there's no line to see
    return pooled(c, (exp(-e1 * e1) * 0.6 + exp(-e2 * e2) * 0.45) * sharp * (1.0 - 0.6 * uNight));
}
// On what stands still, where the edges are lost goes by the place; what moves says its own.
vec3 laid(vec3 lit, vec3 shade, float t, float rag) { return laidOn(lit, shade, t, rag, smoothstep(0.56, 0.8, nz(vWorld.xz * 0.013 + vWorld.y * 0.021).g)); }
vec3 touched(vec3 c, float t, vec4 n) {
    c *= 0.9 + 0.2 * n.r;
    c = pooled(c, smoothstep(0.1, 0.0, abs(n.g - 0.56) - 0.012) * 0.16); // a bloom's edge
    c *= 1.0 + (n.b - 0.5) * 0.1;
    return mix(c, vec3(0.995, 0.98, 0.94) * mix(vec3(1.0), uLightColor, 0.6), smoothstep(0.66, 0.95, t) * smoothstep(0.62, 0.8, n.b * 0.5 + n.r * 0.5) * 0.4 * (1.0 - uNight));
}
`;

/** The standard vertex work for a solid in the world: where it is, which way it faces, how far off. */
/**
 * A canyon bends (vertex shaders, for all that stands on the land): past the next two rings everything goes off to one side, so there's a wall behind them
 * and not the open valley, and as you come to it the bend straightens. `uBend`: how far to the side, and from how far off (index.js; 0 anywhere else).
 */
export const BENT = /* glsl */ `
uniform vec2 uBend;
vec4 bent(vec4 mv) { float d = max(0.0, -mv.z - uBend.y) / 15.0; mv.x += uBend.x * (1.0 - exp(-d * d)); return mv; }
`;
export const SURFACE = /* glsl */ `
${BENT}
varying vec3 vWorld; varying vec3 vNormal; varying float vDist;
void surface(vec4 w, vec3 n) { vWorld = w.xyz; vNormal = n; vec4 mv = viewMatrix * w; vDist = -mv.z; gl_Position = projectionMatrix * bent(mv); }
`;
