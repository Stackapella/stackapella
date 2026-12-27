// What's in the air (docs/fly-worlds-plan.md): snow falling softly, petals, autumn leaves, or motes of gold in a low sun; and the
// mist that lies on the water at evening and lifts at dawn, and in the valley once by day, on the tune's highest note. Never with reduced motion (but the mist, which stands still).
// Drawn under the rings, small and pale, and thinned round the middle of the picture, so nothing here is ever taken for one.

import * as THREE from 'three';
import { OVER, PAINT, pigment } from './paint.js';

const KINDS = {
    snow: { tints: [0xffffff, 0xf4f8ff, 0xffffff], fall: 1.7, sway: 0.7, size: 0.15, many: 1300, shape: 0, alpha: 0.95 },
    petals: { tints: [0xf9d3da, 0xfbe6e8, 0xf0b4c4], fall: 0.9, sway: 1.3, size: 0.2, many: 200, shape: 1, alpha: 0.9 },
    leaves: { tints: [0xd98a3e, 0xe3ae4a, 0xb96a40], fall: 1.1, sway: 1.5, size: 0.24, many: 130, shape: 1, alpha: 0.9 },
    motes: { tints: [0xfff0c0, 0xffe6a6, 0xfff8dc], fall: -0.12, sway: 0.6, size: 0.07, many: 170, shape: 0, alpha: 0.75 },
};

/** The air's points, round the camera wherever it goes. */
export function weather(scene, U, { kind = 'motes', phone, pixels, seed, keep }) {
    const { tints, fall, sway, size, many, shape, alpha } = KINDS[kind] ?? KINDS.motes;
    const n = Math.round(many * (phone ? 0.6 : 1));
    const at = new Float32Array(n * 3);
    const tint = new Float32Array(n * 3);
    let s = seed % 65521;
    const next = () => (s = (s * 16807 + 11) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) {
        at.set([next(), next(), next()], i * 3);
        const c = pigment(tints[i % tints.length]);
        tint.set([c.r, c.g, c.b], i * 3);
    }
    const geometry = keep(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.BufferAttribute(at, 3));
    geometry.setAttribute('aTint', new THREE.BufferAttribute(tint, 3));
    const points = new THREE.Points(geometry, keep(new THREE.ShaderMaterial({
        ...OVER,
        uniforms: { ...U, uPixels: pixels, uFall: { value: fall }, uSway: { value: sway }, uSize: { value: size }, uShape: { value: shape }, uAlpha: { value: alpha }, uMotes: { value: kind === 'motes' ? 1 : 0 } },
        vertexShader: /* glsl */ `
attribute vec3 aTint; uniform float uTime, uPixels, uFall, uSway, uSize, uMotes, uDusk, uNight; varying vec3 vTint; varying float vAlpha, vTurn;
void main() {
    vec3 box = vec3(46.0, 30.0, 58.0);
    vec3 p = position * box;
    float k = 0.6 + 0.8 * fract(position.x * 37.0);
    p += vec3(uTime * 0.5 + sin(uTime * 0.8 * k + position.y * 40.0) * uSway, -uTime * uFall * k, sin(uTime * 0.6 + position.x * 50.0) * uSway * 0.6);
    vec3 centre = cameraPosition + vec3(0.0, 0.0, -box.z * 0.44);
    p = mod(p - centre + box * 0.5, box) + centre - box * 0.5;
    vec4 mv = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float far = -mv.z;
    // Thinned where the rings are: the middle of the picture, and right up close.
    vec2 screen = gl_Position.xy / max(gl_Position.w, 0.01);
    float quiet = smoothstep(0.05, 0.62, length(screen * vec2(1.0, 0.8)));
    vAlpha = smoothstep(2.5, 7.0, far) * (1.0 - smoothstep(38.0, 54.0, far)) * mix(0.42, 1.0, quiet);
    vAlpha *= mix(1.0, clamp(uDusk * 1.1, 0.0, 1.0) * (1.0 - uNight), uMotes);
    vTint = aTint; vTurn = uTime * (0.7 + k) + position.z * 20.0;
    gl_PointSize = vAlpha > 0.0 ? clamp(uSize * k * uPixels / max(far, 1.0), 2.0, 0.018 * uPixels) : 0.0;
}`,
        fragmentShader: /* glsl */ `
varying vec3 vTint; varying float vAlpha, vTurn; uniform float uShape, uAlpha, uMotes;
${PAINT}
void main() {
    vec2 q = gl_PointCoord - 0.5;
    if (uShape > 0.5) { float c = cos(vTurn), s = sin(vTurn); q = mat2(c, s, -s, c) * q; q.y *= 1.5 + 1.2 * abs(sin(vTurn * 0.7)); }
    float a = (1.0 - smoothstep(uShape > 0.5 ? 0.34 : 0.18, 0.5, length(q))) * vAlpha * uAlpha;
    if (a < 0.02) discard;
    vec3 c = vTint * mix(mix(uFill, uLightColor, 0.75), vec3(1.0), uMotes * 0.6 + (1.0 - uShape) * 0.25 * (1.0 - uNight));
    gl_FragColor = vec4(c, a);
}`,
    })));
    points.frustumCulled = false;
    points.renderOrder = 3;
    scene.add(points);
    return points;
}

/** Mist on the water: long soft cards, thicker as the dawn comes, rising and thinning as the sun does. */
export function mist(scene, U, { lay, course, BEAT, after, lifting = null, keep }) {
    const spots = [];
    for (let beat = 2; beat < course.beats + after - 12; beat += 5.5) {
        const n = lay.now(beat);
        if (n.river < 2) continue;
        const i = spots.length;
        const wide = Math.min(34, 12 + n.river * 0.9);
        spots.push([lay.riverAt(beat) + Math.sin(i * 2.4) * Math.min(n.river, 22), lay.water(beat) + 0.35 + (i % 3) * 0.35, -beat * BEAT, wide, 2.6 + (i % 4) * 0.7, (i * 0.37) % 1, 0]);
    }
    // And the banks that gather for the valley's wonder, close together along the water it's seen over; at any other time they aren't there.
    if (lifting !== null) for (let beat = lifting - 2, i = 0; beat < lifting + 34; beat += 1.1, i++) {
        const n = lay.now(beat);
        if (n.river < 1.5) continue;
        spots.push([lay.riverAt(beat) + Math.sin(i * 2.4) * Math.min(0.45 * n.river, 14), lay.water(beat) + 0.1, -beat * BEAT, Math.min(26, 3 + 1.5 * n.river), 2.4 + (i % 4) * 0.8, (i * 0.37) % 1, 1]);
    }
    if (!spots.length) return null;
    const card = keep(new THREE.PlaneGeometry(1, 1).translate(0, 0.35, 0));
    const geometry = keep(new THREE.InstancedBufferGeometry());
    geometry.setAttribute('position', card.attributes.position);
    geometry.setAttribute('uv', card.attributes.uv);
    geometry.setIndex(card.index);
    geometry.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(spots.flatMap((s) => s.slice(0, 3))), 3));
    geometry.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array(spots.flatMap((s) => s.slice(3))), 4));
    geometry.instanceCount = spots.length;
    const mesh = new THREE.Mesh(geometry, keep(new THREE.ShaderMaterial({
        ...OVER,
        side: THREE.DoubleSide,
        uniforms: U,
        vertexShader: /* glsl */ `
attribute vec3 aAt; attribute vec4 aSize; uniform float uDawn, uTime; uniform vec2 uLift; varying vec2 vUv; varying float vSeed, vDist, vOver, vUp, vOwn; varying vec3 vWorld;
void main() {
    vUv = uv; vSeed = aSize.z; vOwn = aSize.w;
    vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
    float lift = smoothstep(0.45, 1.0, uDawn);
    // By day, from the near water to the far, each a little after the one before.
    vUp = uLift.y > 0.0 ? smoothstep(0.0, 7.5, uLift.x - 0.022 * max(0.0, cameraPosition.z - aAt.z) - 1.2 * aSize.z) : 0.0;
    vec3 w = aAt + right * position.x * aSize.x * (1.0 - 0.35 * vUp) + vec3(0.0, position.y * aSize.y * (1.0 + lift * 1.6 + uLift.y * 0.6 + vUp * 3.6) + lift * 1.4 * aSize.z + vUp * (6.0 + 9.0 * aSize.z), 0.0);
    vOver = w.y - aAt.y + 0.35;
    vWorld = w; vec4 mv = viewMatrix * vec4(w, 1.0); vDist = -mv.z; gl_Position = vOwn > 0.5 && uLift.y < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
}`,
        fragmentShader: /* glsl */ `
varying vec2 vUv; varying float vSeed, vDist, vOver, vUp, vOwn; varying vec3 vWorld; uniform vec2 uLift;
${PAINT}
void main() {
    vec2 p = (vUv - vec2(0.5, 0.35)) * vec2(2.0, 2.2);
    float t = uStill > 0.5 ? 0.0 : uTime * 0.006;
    float n = nz(vec2(vUv.x * 0.45 + vSeed + t, vUv.y * 0.16 + vSeed * 3.0)).r;
    float a = smoothstep(0.1, 0.9, (1.0 - length(p)) * 0.9 + (n - 0.5) * 0.75);
    float side = vUv.x + (nz(vec2(vSeed * 3.0 + vUv.x * 0.1, vUv.y * 0.42 - t * 2.0)).r - 0.5) * (0.25 + 0.75 * vUp); // no bank has a straight side
    if (uLift.y > 0.0) a *= mix(1.0, smoothstep(0.34, 0.66, nz(vec2(vUv.x * 0.4 + vSeed * 5.0, vUv.y * 0.34 - t * 4.0 + vSeed)).r + 0.35 * (1.0 - vUp)), vUp) * (1.0 - smoothstep(0.55, 1.0, vUp)); // it comes apart as it goes
    a *= mix(clamp(max(uMist * 0.95, uLift.y * 0.8), 0.0, 0.85), 1.35 * uLift.y * smoothstep(0.0, 0.4, side) * smoothstep(1.0, 0.6, side) * smoothstep(1.0, 0.72, vUv.y), vOwn) * mix(1.0, smoothstep(16.0, 44.0, vDist), vUp) * smoothstep(0.0, 1.3, vOver) * smoothstep(9.0, 26.0, vDist) * (1.0 - smoothstep(150.0, 230.0, vDist));
    if (a < 0.01) discard;
    vec3 c = mix(airAt(vWorld.xz - cameraPosition.xz), mix(uFill, uLightColor, 0.8), 0.35);
    // White on the water; then the sun gets in under it, and it's gold from its foot up, its thin places brightest.
    vec3 lit = mix(uLightColor, uGlow, 0.3 + 0.5 * smoothstep(0.7, 0.2, vUv.y + (n - 0.5) * 0.6));
    // Two washes, as the clouds have: a bright shoulder on each head of it, and blue-gray in the folds and along the water.
    float w = nz(vec2(vUv.x * 0.22 + vSeed * 7.0 + t * 0.5, vUv.y * 0.13 + vSeed * 2.0)).r * 0.75 + nz(vec2(vUv.x * 0.5 + vSeed, vUv.y * 0.3 - t)).r * 0.25;
    float tone = w + 0.5 * (vUv.y - 0.4);
    float k = 0.5 * smoothstep(0.34, 0.46, tone) + 0.5 * smoothstep(0.50, 0.66, tone);
    vec3 fold = mix(uCloudShade, uFill, 0.35);
    vec3 white = mix(mix(fold, uCloudLit, 0.4), mix(uCloudLit, vec3(1.0), 0.25), k);
    c = mix(c, mix(white, mix(mix(fold, lit, 0.55), lit, k), smoothstep(0.01, 0.28, vUp)), uLift.y * 0.9);
    gl_FragColor = vec4(c, min(a, 0.86));
}`,
    })));
    mesh.frustumCulled = false;
    mesh.renderOrder = 0;
    scene.add(mesh);
    return mesh;
}
