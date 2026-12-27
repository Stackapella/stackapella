// The clouds (docs/fly-worlds-plan.md): the near ones you fly among; great cumulus along the sky, modeled once in the round on the graphics chip so the hour's
// light can climb their towers and burn along their edges; and the sea of clouds that lies in the valley, that you skim, and
// that opens. Its level and how whole it is are one uniform (uSea, paint.js), read by everything it can hide.

import * as THREE from 'three';
import { OVER, PAINT } from './paint.js';
import { dice } from './worlds.js';

const CELL = 512;
const GRID = 2;

/** Four cumulus on one sheet: which way each point faces (red, green), how deep the cloud is there (blue), its cover (alpha). */
export function pressClouds(bake, U, phone) {
    const cell = phone ? CELL / 2 : CELL;
    const sheet = bake.sheet(cell * GRID, cell * GRID, { mips: true });
    const roll = dice(4242);
    const balls = [];
    for (let c = 0; c < GRID * GRID; c++) {
        const wide = [0.4, 0.42, 0.44, 0.34][c];
        const tall = [0.5, 0.3, 0.16, 0.62][c];
        for (let i = 0; i < 44; i++) {
            // Big heads low and in the middle, small ones boiling up the towers' sides.
            const k = i / 43;
            const x = (roll() * 2 - 1) * wide * (1 - 0.25 * k);
            const tower = Math.max(0.12, Math.cos((x / wide) * 1.45 + Math.sin(c * 2.1) * 0.35) * (0.75 + 0.35 * Math.sin(x * 11 + c * 3)));
            const r = (0.15 - 0.105 * k) * (0.75 + roll() * 0.5) * (c === 2 ? 0.7 : 1);
            const y = 0.16 + r * 0.5 + tower * tall * Math.sqrt(roll()) * (0.45 + 0.55 * k);
            balls.push(new THREE.Vector4(0.5 + x, Math.min(0.93 - r, y), (roll() - 0.35) * 0.2 * (1 - 0.4 * k), r));
        }
    }
    bake.wash(sheet, /* glsl */ `
precision highp float; varying vec2 vUv; uniform vec4 uBalls[176]; uniform sampler2D uNoise;
void main() {
    vec2 g = vUv * 2.0; vec2 id = floor(g); vec2 p = fract(g); int c = int(id.x + id.y * 2.0);
    vec4 w = texture2D(uNoise, p * 0.9 + id * 0.37); vec4 f = texture2D(uNoise, p * 2.9 + id * 0.21);
    p += (vec2(w.r, w.g) - 0.5) * 0.035;
    float top = -9.0; vec3 n = vec3(0.0, 0.0, 1.0); float cover = 0.0, thick = 0.0;
    for (int i = 0; i < 44; i++) {
        vec4 b = uBalls[c * 44 + i];
        float r = b.w * (1.0 + (f.a - 0.45) * 0.34 + (w.a - 0.4) * 0.12);
        vec2 d = p - b.xy; float q = dot(d, d) / (r * r);
        cover = max(cover, 1.0 - smoothstep(0.62, 1.12, q + (f.b - 0.5) * 0.2));
        if (q < 1.0) { float z = b.z + r * sqrt(1.0 - q); thick += r * sqrt(1.0 - q); float k = smoothstep(top - 0.012, top + 0.012, z); if (z > top) top = z; n = mix(n, vec3(d / r, sqrt(1.0 - q)), k); }
    }
    // Flat underneath, where the air turns to cloud.
    float base = smoothstep(0.1, 0.2, p.y + (w.g - 0.5) * 0.09);
    cover *= base * smoothstep(0.0, 0.03, min(min(p.x, 1.0 - p.x), 1.0 - p.y));
    n = normalize(n + vec3((f.r - 0.5) * 0.5, (f.g - 0.5) * 0.5 - (1.0 - smoothstep(0.12, 0.36, p.y)) * 0.8, 0.0));
    gl_FragColor = vec4(n.xy * 0.5 + 0.5, clamp(thick * 2.6, 0.0, 1.0), cover);
}`, { uBalls: { value: balls }, uNoise: U.uNoise });
    return sheet.texture;
}

/** A cloud's light, shared by the towers and the ones you pass: `cloudPaint(sheet, uv)`. */
const LIT = /* glsl */ `
uniform sampler2D uClouds2;
vec4 cloudPaint(vec2 cell, vec2 uv, vec3 look, vec3 right, float flip) {
    vec4 s = texture2D(uClouds2, (cell + clamp(uv, 0.004, 0.996)) * 0.5);
    vec2 f = s.rg * 2.0 - 1.0; f.x *= flip;
    float front = sqrt(max(0.04, 1.0 - dot(f, f)));
    vec3 n = normalize(right * f.x + vec3(0.0, f.y, 0.0) - vec3(look.x, 0.0, look.z) * front);
    float s1 = max(dot(look, uSun), 0.0);
    // Toward the sun the light comes round its edges; away from it, full on its face.
    vec3 l = normalize(vec3(uSun.x - look.x * 1.6, max(uSun.y, 0.05) * 1.3 + 0.42, uSun.z - look.z * 0.7 + 0.25));
    l = normalize(mix(l, normalize(uMoon + vec3(0.0, 0.5, 0.6)), uNight));
    float d = dot(n, l) + (uv.y - 0.35) * 0.35;
    float tone = smoothstep(-0.12, 0.6, d);
    vec3 shade = mix(uCloudShade, uFill, 0.25) * (0.93 + 0.12 * uv.y);
    vec3 lit = mix(uCloudLit, uLightColor, 0.18);
    vec3 half2 = mix(shade, mix(uMid, uLow, 0.5), 0.45);
    vec3 c = tone < 0.5 ? mix(shade, half2, tone * 2.0) : mix(half2, lit, tone * 2.0 - 1.0);
    c = mix(c, c * mix(vec3(1.0), uCloudShade, 0.35), s.b * (1.0 - tone) * 0.5);
    // The edge the sun is behind burns.
    float thin = (1.0 - s.b) * smoothstep(0.1, 0.6, s.a);
    c = mix(c, uGlow * 1.04, clamp(pow(s1, 5.0) * thin * 1.15 + pow(s1, 26.0) * 0.4, 0.0, 1.0) * uSunUp);
    c += uSunColor * thin * tone * 0.12 * uDusk * (1.0 - uNight);
    return vec4(c, smoothstep(0.02, 0.75, s.a));
}`;

/**
 * The clouds you fly among: heaped above, flat and soft below, and lit from the sun's own side, so at sunset each has a gold rim and
 * a blue-violet belly. Their edges are lost in the air and their billows turn slowly.
 * The scene hangs them (kite-watercolor.js).
 */
export function nearCloud(U, seed) {
    return new THREE.ShaderMaterial({
        ...OVER,
        uniforms: { ...U, uSeed: { value: seed } },
        vertexShader: /* glsl */ `
uniform vec3 uSun, uMoon; uniform float uNight; varying vec2 vUv; varying float vDist; varying vec2 vToward; varying vec3 vWorld; varying float vShape;
void main() {
    vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz;
    vShape = length(modelMatrix[0].xyz) / length(modelMatrix[1].xyz);
    // Which way the light is, on the picture, from this cloud.
    vec3 s = mat3(viewMatrix) * mix(uSun, uMoon, uNight);
    vec4 mv = viewMatrix * w; vDist = -mv.z;
    vec2 to = s.xy / max(abs(s.z), 0.2) - mv.xy / max(-mv.z, 1.0);
    vToward = to / max(length(to), 0.05);
    gl_Position = projectionMatrix * mv;
}`,
        fragmentShader: /* glsl */ `
uniform float uSeed, uPlaneDist; varying vec2 vUv; varying float vDist, vShape; varying vec2 vToward; varying vec3 vWorld;
${PAINT}
float heap(vec2 p) {
    float t = uStill > 0.5 ? 0.0 : uTime * 0.004;
    vec2 q = p * vec2(0.16 * vShape, 0.16) + uSeed * vec2(3.7, 1.9);
    float n = nz(q + vec2(t, -t * 0.6)).r * 0.6 + nz(q * 2.6 - vec2(t * 1.7, 0.0)).g * 0.4;
    // A flat foot and a heaped top, gone well before its card's edge.
    vec2 c = p * vec2(2.0, 2.0) - vec2(0.0, -0.22);
    float y = c.y > 0.0 ? c.y * 1.25 : c.y * 2.5;
    float body = 1.0 - length(vec2(c.x * 1.12, y));
    return body * 1.05 + (n - 0.5) * 1.05;
}
void main() {
    vec2 p = vUv - 0.5;
    float v = heap(p);
    float wall = 1.0 - smoothstep(0.36, 0.5, max(abs(p.x), abs(p.y)));
    float a = smoothstep(0.02, 0.62, v) * wall;
    if (a < 0.01) discard;
    float toward = heap(p + vToward * vec2(0.085 / vShape * 1.6, 0.085));
    float lit = smoothstep(-0.16, 0.26, v - toward + (vUv.y - 0.45) * 0.35);
    vec3 way = normalize(vWorld - cameraPosition);
    float s = max(dot(way, uSun), 0.0) * (1.0 - uNight);
    vec3 bright = mix(uCloudLit, uGlow, clamp(pow(s, 10.0) * 0.85, 0.0, 1.0));
    vec3 dark = mix(uCloudShade, airAt(way.xz), 0.3);
    vec3 c = mix(dark, bright, lit);
    // The rim toward the sun, bare paper.
    float rim = (1.0 - smoothstep(0.1, 0.55, a)) * lit;
    c = mix(c, mix(bright, vec3(1.0, 0.98, 0.92), 0.4 * (1.0 - uNight)), rim * (0.35 + 0.4 * pow(s, 6.0)));
    c *= 0.97 + 0.06 * nz(vUv * 0.7 + uSeed).a;
    // It thins up close, so nothing ever comes between the lens and the plane.
    float near = smoothstep(uPlaneDist * 0.5, uPlaneDist * 1.3, vDist);
    near *= 1.0 - 0.6 * smoothstep(uPlaneDist + 14.0, uPlaneDist + 90.0, vDist);
    c = mix(c, airAt(way.xz), 0.55 * smoothstep(40.0, 180.0, vDist));
    gl_FragColor = vec4(c, a * 0.8 * near * (1.0 - 0.45 * uNight));
}`,
    });
}

/** The towers: great cumulus standing along the horizon behind the mountains, drifting slower than you'd notice. */
export function towers(scene, U, { sheet, roll, keep, many = 9, big = 1 }) {
    const at = [];
    const size = [];
    for (let i = 0; i < many; i++) {
        const a = -1.02 + (2.04 * (i + 0.5 + (roll() - 0.5) * 0.7)) / many;
        const beside = Math.min(1, Math.abs(a + 0.12) / 0.5); // lowest where the sun goes down
        const cell = beside < 0.45 ? 2 : [0, 3, 1][i % 3];
        const wide = (0.3 + roll() * 0.24) * (cell === 2 ? 1.3 : 1) * big;
        at.push(a, 0.016 + 0.03 * roll(), i / many);
        size.push(wide, wide * (0.72 + 0.2 * roll()) * (0.55 + 0.45 * beside), cell, roll() < 0.5 ? -1 : 1);
    }
    const card = keep(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0));
    const geometry = keep(new THREE.InstancedBufferGeometry());
    geometry.setAttribute('position', card.attributes.position);
    geometry.setAttribute('uv', card.attributes.uv);
    geometry.setIndex(card.index);
    geometry.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 3));
    geometry.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array(size), 4));
    geometry.instanceCount = many;
    const mesh = new THREE.Mesh(geometry, keep(new THREE.ShaderMaterial({
        ...OVER, // behind the mountains, which are already painted
        uniforms: { ...U, uClouds2: { value: sheet } },
        vertexShader: /* glsl */ `attribute vec3 aAt; attribute vec4 aSize; uniform float uTime, uStill; varying vec2 vUv, vCell; varying vec3 vWay, vRight; varying float vFlip;
void main() {
    vUv = vec2(0.5 + (uv.x - 0.5) * aSize.w, uv.y); vFlip = aSize.w; vCell = vec2(mod(aSize.z, 2.0), floor(aSize.z / 2.0));
    float a = aAt.x + (uStill > 0.5 ? 0.0 : uTime * 0.0006) + position.x * aSize.x;
    vWay = vec3(sin(a), aAt.y - aSize.y * 0.16 + position.y * aSize.y, -cos(a)); vRight = vec3(cos(a), 0.0, sin(a));
    gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + normalize(vWay) * 880.0, 1.0);
}`,
        fragmentShader: /* glsl */ `varying vec2 vUv, vCell; varying vec3 vWay, vRight; varying float vFlip; uniform float uClear; uniform vec4 uPaintAt; uniform vec2 uPaintHow; uniform float uPart; // how far round what's painted there they part
${PAINT}
${LIT}
void main() {
    vec3 look = normalize(vWay);
    vec4 c = cloudPaint(vCell, vUv, look, vRight, vFlip);
    // The sun is never put out: they part before it.
    float s = max(dot(look, uSun), 0.0);
    c.a *= (1.0 - pow(s, 500.0) * uSunUp) * (1.0 - 0.72 * uNight) * (1.0 - uClear * uNight);
    if (uPart > 0.0) c.a *= 1.0 - uPaintHow.x * (1.0 - smoothstep(0.75 * uPart, 1.35 * uPart, length(vec2(atan(look.x, -look.z), look.y) - uPaintAt.xy)));
    c.a *= smoothstep(0.0, 0.05, vWay.y);
    if (c.a < 0.01) discard;
    gl_FragColor = vec4(mix(c.rgb, airAt(look.xz), 0.12 + 0.5 * exp(-max(vWay.y, 0.0) * 14.0)), c.a * 0.95);
}`,
    })));
    mesh.frustumCulled = false;
    mesh.renderOrder = -9.5;
    scene.add(mesh);
    return mesh;
}

/** The sea's own top, once: domes on domes, as cloud boils up. Which way it leans (red, green), how high (blue), how deep in a crease (alpha). It tiles. */
function pressSea(bake, phone) {
    const DOMES = /* glsl */ `
precision highp float; varying vec2 vUv;
vec2 h2(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
float domes(vec2 uv, float n, float seed) {
    vec2 p = uv * n, i = floor(p), f = fract(p); float z = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 o = vec2(float(x), float(y)); vec2 h = h2(mod(i + o, n) + seed);
        float r = 0.62 + 0.42 * h.x * h.y; vec2 d = o + 0.15 + h * 0.7 - f;
        float q = dot(d, d) / (r * r); z = max(z, sqrt(max(0.0, 1.0 - q)) * r);
    }
    return z;
}
float top(vec2 uv) {
    float a = domes(uv, 4.0, 3.0); float b = domes(uv + 0.013, 9.0, 17.0); float c = domes(uv, 20.0, 31.0); float d = domes(uv, 46.0, 53.0);
    return a * 0.62 + b * 0.27 * (0.35 + 0.65 * a) + c * 0.115 * (0.3 + b) + d * 0.04;
}`;
    const size = phone ? 512 : 768;
    const sheet = bake.sheet(size, size, { mips: true, wrap: THREE.RepeatWrapping });
    bake.wash(sheet, /* glsl */ `${DOMES}
void main() {
    float e = 1.0 / ${size.toFixed(1)}; float h = top(vUv);
    vec2 s = vec2(top(vUv + vec2(e, 0.0)) - top(vUv - vec2(e, 0.0)), top(vUv + vec2(0.0, e)) - top(vUv - vec2(0.0, e))) / (2.0 * e);
    float round = 0.0; for (int i = 0; i < 10; i++) { float a = float(i) * 0.6283; round += top(vUv + vec2(cos(a), sin(a)) * (i % 2 == 0 ? 0.018 : 0.045)); }
    vec3 n = normalize(vec3(-s * 0.13, 1.0));
    gl_FragColor = vec4(n.xy * 0.5 + 0.5, h, clamp(0.5 + (round * 0.1 - h) * 3.2, 0.0, 1.0));
}`);
    sheet.texture.anisotropy = 4;
    return sheet.texture;
}

/** The sea of clouds: a slow swell with heads boiling up in it, drawn round the camera where uSea says it lies. */
export function cloudSea(scene, U, { bake, phone, keep }) {
    U.uSeaShown = { value: 1 }; // the sheet of it itself: while the first picture is looked at, there's only mist
    U.uSeaTop = { value: pressSea(bake, phone) };
    const across = phone ? 46 : 96;
    const out = phone ? 42 : 84;
    const position = [];
    const index = [];
    // From the far end to the near, as a painter lays them: each bank goes over what's behind it, and none needs to write its depth
    // (which the paper would ink an edge along).
    for (let j = 0; j <= out; j++) {
        const r = 640 * (14 / 640) ** (j / out);
        for (let i = 0; i <= across; i++) {
            const a = (i / across - 0.5) * 2.2;
            position.push(Math.sin(a) * r, 0, -Math.cos(a) * r);
            if (i && j) { const k = j * (across + 1) + i; index.push(k - across - 2, k - across - 1, k - 1, k - 1, k - across - 1, k); }
        }
    }
    const geometry = keep(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setIndex(index);
    // Two sizes of the same boil, turned against each other so it never repeats to the eye, on a long slow swell.
    const TOP = /* glsl */ `
uniform sampler2D uSeaTop;
vec4 topAt(vec2 p) {
    vec4 a = TEX(uSeaTop, p * 0.0056 + uSea.w * vec2(0.6, 1.0) + (textureLod(uNoise, p * 0.004, 2.0).rg - 0.5) * 0.16, SOFT);
    vec4 b = TEX(uSeaTop, vec2(p.y, -p.x) * 0.0147 + uSea.w * vec2(1.3, -0.4) + 0.37, SOFT);
    vec2 n = (a.rg * 2.0 - 1.0) * 0.72 + vec2(-(b.g * 2.0 - 1.0), b.r * 2.0 - 1.0) * 0.55;
    return vec4(n, a.b + b.b * 0.3, a.a * 0.68 + b.a * 0.32);
}
float broadAt(vec2 p) { return (textureLod(uNoise, p * 0.0034 + uSea.w, 3.0).r - 0.5) * 2.6; }`;
    const mesh = new THREE.Mesh(geometry, keep(new THREE.ShaderMaterial({
        ...OVER, side: THREE.DoubleSide,
        uniforms: U,
        vertexShader: /* glsl */ `#define SOFT 0.0
#define TEX(s, p, b) texture2D(s, p)
varying vec3 vWorld; varying float vDist, vTurned;
${PAINT}
${TOP}
// A bank is thickest at its heart and slopes away to nothing.
float highAt(vec2 p) { return uSea.x + uSea.z * (broadAt(p) + topAt(p).b * 2.1 - 1.2 - 1.1 * (1.0 - seaWhole(p))); }
void main() {
    vec3 w = position + vec3(cameraPosition.x, 0.0, cameraPosition.z);
    w.y = highAt(w.xz);
    // How far it faces us, against how level cloud would: 1 on the flat, 0 along the line where a bank goes out of sight behind itself.
    float e = 1.6 + 0.02 * length(position.xz);
    vec3 look = cameraPosition - w;
    vec3 up = normalize(vec3(w.y - highAt(w.xz + vec2(e, 0.0)), e, w.y - highAt(w.xz + vec2(0.0, e))));
    vTurned = dot(up, look) / max(look.y, 1.0);
    vWorld = w; vec4 mv = viewMatrix * vec4(w, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv;
}`,
        fragmentShader: /* glsl */ `#define SOFT 1.3
#define TEX(s, p, b) texture2D(s, p, b)
varying vec3 vWorld; varying float vDist, vTurned; uniform float uSeaShown;
${PAINT}
${TOP}
void main() {
    vec2 p = vWorld.xz;
    vec4 t = topAt(p);
    vec4 rag = nz(p * vec2(0.021, 0.043));
    // How thick the paint lies: nothing between the banks, wet and thin at their edges, full at the heart. Its hollows open first.
    float bank = seaBank(p);
    float whole = uSea.y * 1.4 - 0.2 - bank + (0.5 - t.a) * 0.13 + (rag.g - 0.5) * 0.16;
    float a = smoothstep(-0.06, 0.2, whole) * uSeaShown * smoothstep(8.0, 19.0, vDist);
    // Where a bank turns away from us its edge is lost in the air behind it.
    a *= smoothstep(0.0, 0.7, vTurned + (rag.g - 0.5) * 0.24);
    if (a < 0.02) discard;
    float heart = smoothstep(0.0, 0.34, whole);
    vec2 way = normalize(p - cameraPosition.xz);
    vec2 sun = normalize(uSun.xz);
    float s = max(dot(way, sun), 0.0);
    // The light comes across from the sun's side (or the moon's): each bank has a bright shoulder toward it and a blue-gray one away,
    // and each head in it the same, more quietly.
    vec3 l = normalize(vec3(sun.x * 0.6 - 0.62, 0.5 + max(uSun.y, 0.0), sun.y * (0.62 - 0.45 * (1.0 - s))));
    l = normalize(mix(l, normalize(vec3(uMoon.x * 0.6 + 0.45, 0.5, uMoon.z * 0.6)), uNight));
    float shoulder = clamp((seaBank(p + normalize(l.xz) * 9.0) - bank) * 2.4, -0.5, 0.5);
    float d = dot(normalize(vec3(t.x * 0.8, 0.62, t.y * 0.8)), l);
    float tone = d * 0.62 + shoulder * 0.7 + (heart - 0.5) * 0.3 + (0.5 - t.a) * mix(0.34, 0.2, uNight) + (rag.r - 0.5) * 0.24;
    // Three washes, the edges between them found in one place and lost in the next.
    float soft = mix(0.03, 0.16, smoothstep(0.4, 0.7, rag.b)) + fwidth(tone);
    float k = 0.5 * smoothstep(0.4 - soft, 0.4 + soft, tone) + 0.5 * smoothstep(0.66 - soft, 0.66 + soft, tone);
    float day = 1.0 - uNight;
    vec3 lit = mix(uCloudLit, uLightColor, 0.3) * mix(vec3(1.0), vec3(1.02, 0.985, 0.92), day);
    vec3 shade = mix(uCloudShade, uFill, 0.3) * mix(1.0, 0.8, day * (1.0 - uDusk));
    vec3 half2 = mix(shade, lit, 0.52) * mix(vec3(1.0), uMid, 0.12);
    vec3 c = k < 0.5 ? mix(shade, half2, k * 2.0) : mix(half2, lit, k * 2.0 - 1.0);
    c *= 0.95 + 0.1 * rag.a;
    // Its pigment ran to the edge while it was wet, and dried there.
    float rim = (a - 0.42) / 0.24;
    c = mix(c, c * mix(vec3(1.0), shade, 0.75), exp(-rim * rim) * 0.42 * (1.0 - 0.5 * uNight));
    // Down the sun's own way it glows from inside, most at the heads' thin tops.
    c = mix(c, uGlow, clamp(pow(s, 7.0) * 0.34 + pow(s, 50.0) * 0.4, 0.0, 1.0) * (0.35 + 0.65 * k) * uSunUp);
    c += vec3(0.42, 0.5, 0.74) * pow(max(dot(way, normalize(uMoon.xz)), 0.0), 22.0) * k * 0.34 * uNight;
    float far = 1.0 - exp(-pow(vDist / (uAirFar * 0.95), 1.6));
    c = mix(c, airAt(way), far * 0.8);
    a *= mix(0.72, 0.97, heart);
    gl_FragColor = vec4(c, a);
}`,
    })));
    mesh.frustumCulled = false;
    mesh.renderOrder = -1;
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
}
