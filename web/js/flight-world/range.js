// The great range at the end of the valley (docs/fly-worlds-plan.md): real relief, worn by water, seen as if from kilometers off. Its
// height is made once on the graphics chip (folded rock, then gullies cut down the steepest way), with its slopes and the shade
// inside them; the light falls on it anew every hour. It stands round the camera, so it is always far. Snow lies where it's high
// and not too steep, woods climb its feet, and the water mirrors the same mountains (RANGE, `mirror`).
//
//   const range = greatRange(scene, U, { bake, roll, pigments, keep, tall, snowline, horn });   // in place of sky.js's hills: the same calls

import * as THREE from 'three';
import { AZIMUTH } from './mornings.js';
import { PAINT, pigment } from './paint.js';

const SPAN = 2.5; // radians of horizon it crosses
const NEAR = 5.5; // kilometers, as it reads
const FAR = 24;
const WIDE = 1024;
const DEEP = 256;
const TOP = 4.2; // the tallest a mountain can stand, in kilometers
const EYE = 0.75; // how high over the valley it's seen from
const INNER = 640; // where it stands round the camera, in the world's units
const OUTER = 860;

const RELIEF = /* glsl */ `
precision highp float;
varying vec2 vUv; uniform vec4 uSeed, uForm; uniform vec4 uPeaks[4]; uniform float uTurns[4]; uniform vec2 uHands; uniform float uTall, uSoft, uMesa, uFlip, uCone, uConeWide;
vec2 hash(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453) * 2.0 - 1.0; }
// Gradient noise and its slope.
vec3 noised(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0), du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
    vec2 ga = hash(i), gb = hash(i + vec2(1.0, 0.0)), gc = hash(i + vec2(0.0, 1.0)), gd = hash(i + vec2(1.0, 1.0));
    float va = dot(ga, f), vb = dot(gb, f - vec2(1.0, 0.0)), vc = dot(gc, f - vec2(0.0, 1.0)), vd = dot(gd, f - vec2(1.0, 1.0));
    return vec3(va + u.x * (vb - va) + u.y * (vc - va) + u.x * u.y * (va - vb - vc + vd), ga + u.x * (gb - ga) + u.y * (gc - ga) + u.x * u.y * (ga - gb - gc + gd) + du * (u.yx * (va - vb - vc + vd) + vec2(vb, vc) - va));
}
// Gullies: stripes that run down the slope, as water cuts them (after Clay John's eroded terrain noise).
vec3 gully(vec2 p, vec2 dir) {
    vec2 ip = floor(p), fp = fract(p);
    vec3 va = vec3(0.0); float wt = 0.0;
    for (int i = -2; i <= 1; i++) for (int j = -2; j <= 1; j++) {
        vec2 o = vec2(float(i), float(j));
        vec2 pp = fp + o - hash(ip - o) * 0.25 - 0.25;
        float w = exp(-dot(pp, pp) * 2.0);
        float mag = dot(pp, dir) * 6.28318;
        va += vec3(cos(mag), -sin(mag) * dir) * w; wt += w;
    }
    return va / wt;
}
// A horn: a peak with three ridges, its faces cut back between them.
float horn(vec2 p, vec2 at, float high, float wide, float turn) {
    vec2 q = p - at; float r = length(q) / wide; float a = atan(q.y, q.x) + turn;
    float rib = pow(abs(cos(a * 1.5)), 1.6);
    float k = max(0.0, 1.0 - r * mix(1.3, 0.8, rib));
    return high * (0.28 * smoothstep(0.0, 1.0, k) + 0.3 * k * k + 0.42 * k * k * k * k);
}
vec3 landAt(vec2 uv) { // height, how much it's a gully, how much a crest
    float az = (uv.x - 0.5) * ${SPAN.toFixed(2)} * uFlip;
    float far = ${NEAR.toFixed(1)} * pow(${(FAR / NEAR).toFixed(5)}, uv.y);
    vec2 p = vec2(sin(az), cos(az)) * far;
    // Folded rock: broad waves, each finer one smaller where the last is steep, so the feet are smooth and the tops broken.
    vec2 q = p * uForm.w + uSeed.xy + noised(p * 0.2 + uSeed.zw).yz * 0.18;
    float h = 0.0, a = 0.62; vec2 d = vec2(0.0); mat2 m = mat2(0.8, -0.6, 0.6, 0.8);
    float f = 1.0;
    for (int i = 0; i < 5; i++) {
        vec3 n = noised(q);
        float ridge = 1.0 - abs(n.x) * 1.9;
        n.yz *= -1.9 * sign(n.x);
        d += n.yz * a;
        h += a * mix(ridge * ridge, n.x * 0.5 + 0.5, uSoft) / (1.0 + dot(d, d) * 0.55);
        q = m * q * 2.03; a *= 0.47;
    }
    // The valley comes in toward the sun, so the ranges close on either side of it and the sky is lowest there.
    float axis = az - (${AZIMUTH.toFixed(2)}) - 0.05 * sin(far * 0.7);
    float side = smoothstep(uForm.y, uForm.z, abs(axis)) * (axis < 0.0 ? uHands.x : uHands.y);
    float open = side * (0.16 + 0.84 * smoothstep(5.6, 9.5, far)) + 0.36 * smoothstep(12.0, 21.0, far) * (1.0 - side);
    float high = (h * h * 1.35 + h * 0.3) * 1.75 * uForm.x * open * (1.0 + 0.3 * smoothstep(12.0, 22.0, far));
    // The peaks to remember (SAME: the great one right of the way, a lesser one left), and the shoulders that lead up to them.
    vec2 bent = p + (noised(p * 0.55 + uSeed.wx).yz) * 0.34;
    float peak = 0.0;
    for (int i = 0; i < 4; i++) if (uPeaks[i].z > 0.0) peak = max(peak, horn(bent, uPeaks[i].xy, uPeaks[i].z, uPeaks[i].w, uTurns[i]));
    peak *= (1.0 - uSoft) * smoothstep(5.5, 6.4, far); // none cut off where the sheet begins
    float rough = h * h;
    high = max(high, peak * (2.75 + 1.2 * rough) + 0.1 * h);
    // One great cone alone, gentle at its feet and steep at its rim, its top laid open.
    if (uCone > 0.0) { float r = length(mix(p, bent, 0.3) - vec2(2.15, 13.0)) / (7.4 * uConeWide); high = mix(high, max(high * 0.3 * smoothstep(0.35, 0.9, r), min(3.5 * pow(max(0.0, 1.0 - r), 2.3), 2.95 + 0.12 * noised(p * 2.1).x)), uCone); }
    if (uMesa > 0.0) { float t = high / 1.25; high = mix(high, 1.25 * (0.12 * t + 0.5 * smoothstep(0.3, 0.42, t) + 0.3 * smoothstep(0.82, 0.9, t) + 0.28 * smoothstep(1.35, 1.45, t)), uMesa); }
    return vec3(high * uTall * 0.8, d);
}
void main() {
    vec2 e = vec2(1.0 / ${WIDE.toFixed(1)}, 1.0 / ${DEEP.toFixed(1)});
    vec3 l = landAt(vUv);
    float az = (vUv.x - 0.5) * ${SPAN.toFixed(2)}, far = ${NEAR.toFixed(1)} * pow(${(FAR / NEAR).toFixed(5)}, vUv.y);
    float hx = landAt(vUv + vec2(e.x, 0.0)).x - l.x, hy = landAt(vUv + vec2(0.0, e.y)).x - l.x;
    float wx = e.x * ${SPAN.toFixed(2)} * far, wy = far * ${Math.log(FAR / NEAR).toFixed(5)} * e.y;
    vec2 slope = vec2(cos(az), -sin(az)) * hx / wx + vec2(sin(az), cos(az)) * hy / wy;
    vec2 p = vec2(sin(az), cos(az)) * far;
    float size = length(slope);
    vec2 way = slope.yx * vec2(1.0, -1.0) / (0.35 + size) * 1.15;
    vec3 g = vec3(0.0); float a = 1.0, f = 1.9;
    for (int i = 0; i < 4; i++) { g += gully(p * f + uSeed.xy, way + g.zy * vec2(1.0, -1.0) * 0.16) * a * vec3(1.0, f * 0.25, f * 0.25); a *= 0.52; f *= 2.05; }
    float cut = smoothstep(0.06, 0.6, size) * (1.0 - 0.45 * smoothstep(1.0, 2.6, size)) * smoothstep(0.02, 0.5, l.x);
    float h = max(0.0, l.x + (g.x - 0.3) * 0.13 * (1.0 - 0.5 * uCone) * cut * (1.0 - 0.6 * uSoft) * min(1.0, 0.3 + l.x * 0.7));
    float v = clamp(h / ${TOP.toFixed(1)}, 0.0, 0.9999) * 255.0;
    gl_FragColor = vec4(floor(v) / 255.0, fract(v), clamp(g.x * 0.3 + 0.5, 0.0, 1.0), 1.0);
}`;

const SLOPES = /* glsl */ `
precision highp float;
varying vec2 vUv; uniform sampler2D tRelief;
float at(vec2 uv) { vec4 t = texture2D(tRelief, uv); return (t.r * 255.0 + t.g) / 255.0 * ${TOP.toFixed(1)}; }
void main() {
    vec2 e = vec2(1.0 / ${WIDE.toFixed(1)}, 1.0 / ${DEEP.toFixed(1)});
    float az = (vUv.x - 0.5) * ${SPAN.toFixed(2)}, far = ${NEAR.toFixed(1)} * pow(${(FAR / NEAR).toFixed(5)}, vUv.y);
    float h = at(vUv);
    float wx = e.x * ${SPAN.toFixed(2)} * far, wy = far * ${Math.log(FAR / NEAR).toFixed(5)} * e.y;
    float sx = (at(vUv + vec2(e.x, 0.0)) - at(vUv - vec2(e.x, 0.0))) / (2.0 * wx);
    float sy = (at(vUv + vec2(0.0, e.y)) - at(vUv - vec2(0.0, e.y))) / (2.0 * wy);
    vec2 slope = vec2(cos(az), -sin(az)) * sx + vec2(sin(az), cos(az)) * sy;
    slope *= 1.45; // a little steeper than it stands, as a painter would
    vec3 n = normalize(vec3(-slope.x, 1.0, slope.y)); // z runs back toward the viewer, as in the world
    // How deep in the folds a place lies: its height against the land about it.
    float round = 0.0;
    for (int i = 0; i < 12; i++) { float a = float(i) * 0.5236; float r = i % 2 == 0 ? 0.16 : 0.42; vec2 o = vec2(cos(a) / (${SPAN.toFixed(2)} * far), sin(a) / (${Math.log(FAR / NEAR).toFixed(5)} * far)) * r; round += max(0.0, at(vUv + o) - h) / r; }
    float open = 1.0 / (1.0 + round * 0.16);
    gl_FragColor = vec4(n.x * 0.5 + 0.5, n.z * 0.5 + 0.5, open, texture2D(tRelief, vUv).b);
}`;

/** The mountains' paint, for the range itself and for the water that mirrors it: `rangeAt(uv, h, way)`: where on the sheet, how high (km), the look's direction. */
export const RANGE = /* glsl */ `
uniform sampler2D uSlopes; uniform vec3 uHills, uRangeRock, uRangeWood; uniform float uStrata, uSnowline, uGlowline, uRangeAir, uSoftRange;
vec3 rangeAt(vec2 uv, float h, vec3 way) {
    vec4 s = texture2D(uSlopes, uv);
    vec3 n = vec3(s.r * 2.0 - 1.0, 0.0, s.g * 2.0 - 1.0); n.y = sqrt(max(0.02, 1.0 - dot(n, n)));
    float far = ${NEAR.toFixed(1)} * pow(${(FAR / NEAR).toFixed(5)}, uv.y);
    vec2 p = vec2(way.x, way.z) * far;
    vec4 w = nz(p * 0.55 + 0.2);
    vec4 m = nz(vec2(p.x * 2.3 + h * 1.1, p.y * 1.9 + h * 2.2));
    // The light comes from the sun's own place in the sky, so the flanks either side of it catch it and turn from it.
    vec2 sunward = normalize(uSun.xz);
    float beside = way.x - sunward.x;
    vec3 l = normalize(vec3(uLight.x * 0.55 - beside * 1.15 * uLow1, 0.32 + max(uLight.y, 0.0) * 0.55, 0.34 + 0.3 * uLight.z));
    float d = dot(n, l);
    float tone = smoothstep(0.16, 0.66, d + (m.r - 0.5) * 0.18);
    // The last light, and the first, is on the tops alone; the valley waits in its shade.
    float reach = smoothstep(uGlowline - 0.28, uGlowline + 0.22, h + (w.r - 0.5) * 0.35);
    tone *= mix(0.12, 1.0, reach);
    tone *= mix(1.0, cloudsOver(p * 90.0 + vec2(0.0, 0.0)), 0.75 * (1.0 - 0.6 * uDusk));
    float open = s.b;
    // Rock in tilted beds, warm where it faces the light and violet out of it.
    float bed = nz(vec2(p.x * 0.05 + p.y * 0.03, (h + 0.13 * p.x) * 1.7)).r;
    vec3 rock = uRangeRock * (0.7 + 0.4 * bed) * (0.9 + 0.2 * m.g);
    float band = step(0.5, fract(h * 5.5 + bed * 0.7));
    rock *= mix(vec3(1.0), mix(vec3(1.12, 0.84, 0.72), vec3(1.05, 1.0, 0.94), band), uStrata);
    float steep = 1.0 - n.y;
    // Snow keeps to the high, the gentle and the gullies; it slides off what's steep.
    float line = uSnowline + (w.g - 0.5) * 0.5 + steep * 0.75 - (0.5 - s.a) * 0.9;
    float snow = smoothstep(-0.1, 0.16, h - line) * (1.0 - smoothstep(0.58, 0.72, steep - (m.r - 0.5) * 0.2));
    // Woods and meadow climb the feet.
    float green = 1.0 - smoothstep(0.55, 1.15, h + steep * 0.7 + (w.r - 0.5) * 0.5);
    green = max(green, uSoftRange);
    vec3 wood = mix(uRangeWood, uHills, 0.35) * (0.86 + 0.28 * nz(p * 9.0).b);
    wood = mix(wood, uGrassy, smoothstep(0.52, 0.7, w.g) * (1.0 - steep) * 0.55 * (1.0 - uSoftRange * 0.6));
    vec3 ground = mix(rock, wood, green);
    vec3 lit = mix(ground * 1.06, vec3(1.0, 0.99, 0.97), snow);
    vec3 shade = mix(ground * vec3(0.46, 0.52, 0.72), vec3(0.6, 0.71, 0.95), snow);
    vec3 c = mix(shade * uFill * (0.72 + 0.4 * open), lit * uLightColor * (0.86 + 0.2 * open), tone);
    // At the day's ends the lit snow burns.
    c = mix(c, uAlpen * (0.82 + 0.3 * d), tone * (0.25 + 0.75 * snow) * reach * uDusk * 0.8 * (1.0 - uNight));
    // The air between, layer behind layer.
    vec3 air = airAt(way.xz);
    float k = 1.0 - exp(-(far - 4.0) / uRangeAir);
    k += (1.0 - k) * 0.6 * exp(-h * 2.4) * smoothstep(5.5, 10.0, far);
    return mix(c, air, clamp(k, 0.0, 1.0));
}`;

function rangeUniforms(U, pigments, { snowline, soft }) {
    Object.assign(U, {
        uStrata: U.uStrata ?? { value: 0 }, uSlopes: { value: null }, uPanorama: { value: null }, uRangeRock: { value: pigment(pigments.crag ?? 0xa9a4ab) }, uRangeWood: { value: pigment(pigments.wood ?? 0x5c8a78) }, uGrassy: { value: pigment(pigments.lit) },
        uHills: { value: pigment(pigments.hills) }, uSnowline: { value: snowline }, uGlowline: { value: -1 }, uRangeAir: { value: 9 }, uSoftRange: { value: soft }, uLow1: { value: 0 }, uAlpen: { value: pigment(0xffa07a) }, uGrow: { value: 1 },
    });
}
export const RANGE_HEAD = 'uniform float uLow1; uniform vec3 uAlpen, uGrassy; uniform float uGrow;';

export function greatRange(scene, U, { bake, roll, pigments, phone, keep, tall = 1, snowline = 1.7, soft = 0, mesa = 0, cone = 0, flip = false, skyline = null }) {
    const [COLUMNS, ROWS] = phone ? [176, 34] : [256, 64];
    rangeUniforms(U, pigments, { snowline, soft });
    const seed = new THREE.Vector4(roll() * 40, roll() * 40, roll() * 6.28, roll() * 6.28);
    const { peaks, turns, ridge, gap, fold, hands, cone: coneWide } = skyline ?? { peaks: [[1.75, 10.6, 1, 3.5], [-5.6, 10.2, 0.8, 3.2]], turns: [seed.z, seed.w, 0, 0], ridge: 1, gap: [0.04, 0.42], fold: 0.34, hands: [1, 1], cone: 1 };
    const form = {
        uPeaks: { value: Array.from({ length: 4 }, (_, i) => new THREE.Vector4(...(peaks[i] ?? [0, 1, 0, 1]))) }, uTurns: { value: turns }, uForm: { value: new THREE.Vector4(ridge, ...gap, fold) }, uHands: { value: new THREE.Vector2(...hands) }, uConeWide: { value: coneWide },
    };
    const relief = bake.sheet(WIDE, DEEP, { sharp: true });
    bake.wash(relief, RELIEF, { uSeed: { value: seed }, uTall: { value: tall }, uSoft: { value: soft }, uMesa: { value: mesa }, uCone: { value: cone }, uFlip: { value: flip ? -1 : 1 }, ...form });
    const slopes = bake.sheet(WIDE, DEEP, { mips: true });
    bake.wash(slopes, SLOPES, { tRelief: { value: relief.texture } });
    slopes.texture.anisotropy = 4;
    U.uSlopes.value = slopes.texture;
    const pixels = bake.read(relief);
    const high = (i, j) => {
        const at = (Math.min(DEEP - 1, j) * WIDE + Math.min(WIDE - 1, i)) * 4;
        return ((pixels[at] + pixels[at + 1] / 255) / 255) * TOP;
    };
    const distance = (v) => NEAR * (FAR / NEAR) ** v;

    const position = new Float32Array((COLUMNS + 1) * (ROWS + 2) * 3);
    const tallAt = new Float32Array((COLUMNS + 1) * (ROWS + 2) * 2);
    const index = [];
    let k = 0;
    for (let j = -1; j <= ROWS; j++) {
        const v = Math.max(0, j) / ROWS;
        const far = distance(v);
        const r = INNER + (OUTER - INNER) * v;
        for (let i = 0; i <= COLUMNS; i++, k++) {
            const u = i / COLUMNS;
            const a = (u - 0.5) * SPAN;
            const h = j < 0 ? -0.6 : high(Math.round(u * (WIDE - 1)), Math.round(v * (DEEP - 1)));
            position.set([Math.sin(a) * r, ((h - EYE) / far) * r, -Math.cos(a) * r], k * 3);
            tallAt.set([Math.max(0, h), v], k * 2);
            if (j >= 0 && i) {
                const w = COLUMNS + 1;
                index.push(k - w - 1, k - w, k - 1, k - 1, k - w, k);
            }
        }
    }
    const geometry = keep(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('aTall', new THREE.BufferAttribute(tallAt, 2));
    geometry.setIndex(index);
    const mesh = new THREE.Mesh(geometry, keep(new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: U,
        vertexShader: /* glsl */ `
attribute vec2 aTall; uniform float uGrow; varying vec2 vTall; varying vec3 vWay; varying float vY;
void main() {
    vTall = aTall; vWay = position;
    vec3 p = position; p.y *= uGrow;
    vY = p.y + cameraPosition.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(p + cameraPosition, 1.0);
}`,
        fragmentShader: /* glsl */ `
varying vec2 vTall; varying vec3 vWay; varying float vY;
${PAINT}
${RANGE_HEAD}
${RANGE}
void main() {
    vec3 way = normalize(vec3(vWay.x, 0.0, vWay.z));
    vec2 uv = vec2(atan(way.x, -way.z) / ${SPAN.toFixed(2)} + 0.5, vTall.y);
    vec3 c = rangeAt(uv, vTall.x, way);
    // The sun behind a mountain bleeds over its edge.
    vec3 look = normalize(vWay);
    float s = max(dot(look, uSun), 0.0);
    c = mix(c, uGlow, (pow(s, 90.0) * 0.5 + pow(s, 14.0) * 0.16) * uSunUp);
    gl_FragColor = vec4(veiled(c, vec3(vWay.x * 0.6 + cameraPosition.x, vY, vWay.z * 0.6 + cameraPosition.z), 420.0), 1.0);
}`,
    })));
    mesh.renderOrder = -4; // after the land in front of it, so what's hidden is never painted
    mesh.frustumCulled = false;
    scene.add(mesh);

    // What stands at each direction and height, for the water: how far off (blue, green) and how high.
    const W = 512;
    const H = 96;
    const REACH = 0.42; // the tangent the panorama rises to
    const strip = new Uint8Array(W * H * 4);
    const tops = new Float32Array(W);
    for (let i = 0; i < W; i++) {
        let up = 0;
        for (let j = 0; j < DEEP; j++) {
            const h = high(Math.round((i / (W - 1)) * (WIDE - 1)), j);
            const t = (h - EYE * 0.35) / distance(j / (DEEP - 1));
            const row = Math.min(H, Math.floor((t / REACH) * H));
            for (; up < row; up++) strip.set([Math.round((j / (DEEP - 1)) * 255), Math.min(255, Math.round((h / TOP) * 255)), 0, 255], (up * W + i) * 4);
            tops[i] = Math.max(tops[i], (h - EYE) / distance(j / (DEEP - 1)));
        }
    }
    const panorama = keep(new THREE.DataTexture(strip, W, H, THREE.RGBAFormat));
    panorama.magFilter = THREE.LinearFilter;
    panorama.minFilter = THREE.LinearFilter;
    panorama.needsUpdate = true;
    U.uPanorama.value = panorama;

    return {
        /** The range's edge where the sun sets or rises, `az` of the way. */
        brink(az = AZIMUTH) {
            const at = (Math.atan(az) / SPAN + 0.5) * (W - 1);
            let top = 0;
            for (let i = Math.floor(at) - 6; i <= at + 6; i++) top = Math.max(top, tops[i]);
            return Math.max(0, top * U.uGrow.value);
        },
        /** Where the moon stands: over the lowest part of the skyline in sight, clear of the peaks and off the way itself. */
        moon() {
            let best = null;
            for (let az = -0.24; az <= 0.24; az += 0.01) {
                if (Math.abs(az) < 0.07) continue;
                const at = (Math.atan(az) / SPAN + 0.5) * (W - 1);
                let top = 0;
                for (let i = Math.floor(at) - 7; i <= at + 7; i++) top = Math.max(top, tops[i]);
                const cost = top + Math.abs(Math.abs(az) - 0.16) * 0.12 + (az < 0 ? 0.01 : 0);
                if (!best || cost < best.cost) best = { az, top, cost };
            }
            return new THREE.Vector3(best.az, Math.min(0.2, Math.max(0.125, best.top + 0.06)), -1).normalize();
        },
        update(drift) {
            U.uGrow.value = 0.94 + 0.12 * Math.min(1.3, Math.max(0, drift));
        },
    };
}

/** The mountains in the water: `mirrored(r, sky)` puts them where the mirrored look `r` meets them. */
export const MIRROR = /* glsl */ `
uniform sampler2D uPanorama;
vec3 mirrored(vec3 r, vec3 sky) {
    vec2 flat2 = normalize(r.xz);
    float az = atan(r.x, -r.z);
    vec2 at = vec2(az / ${SPAN.toFixed(2)} + 0.5, r.y / max(length(r.xz), 0.001) / uGrow / ${(0.42).toFixed(2)});
    vec4 t = texture2D(uPanorama, at);
    vec3 c = rangeAt(vec2(at.x, t.r / max(t.a, 0.01)), t.g / max(t.a, 0.01) * ${TOP.toFixed(1)}, vec3(flat2.x, 0.0, flat2.y));
    return mix(sky, c, smoothstep(0.35, 0.65, t.a) * step(at.y, 0.98));
}`;
