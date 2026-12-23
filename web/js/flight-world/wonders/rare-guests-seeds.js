// A gust goes through the meadow and the dandelions let go (rare-guests.js): each seed under its own small parasol, up out of the grass in one long wave
// ahead of you, and along with you on the wind until it's done with them. Small, and most of their light the sun's own through them.

import * as THREE from 'three';
import { BENT, OVER, PAINT } from '../paint.js';

export function dandelions({ scene, U, keep, phone, pixels, roll, lay, beat, BEAT, pace, lead, lasts }) {
    const n = phone ? 190 : 420;
    const from = [];
    const own = [];
    for (let i = 0; i < 620; i++) {
        const [a, b, c, d, e] = [roll(), roll(), roll(), roll(), roll()];
        if (i >= n) continue;
        const ahead = 2 + 44 * a ** 0.8;
        const at = beat + ahead / BEAT;
        const side = b < 0.5 ? -1 : 1;
        let x = lay.path(at) + side * (1.2 + Math.abs(b * 2 - 1) * (phone ? 6 : 13));
        for (let k = 0; k < 14 && lay.shore(x, at) < 0.5; k++) x += side * 0.8; // from the grass, never the river
        from.push(x, Math.max(lay.height(x, at), lay.water(at)) + 0.35, -at * BEAT, ahead);
        own.push(c, d, e, 0);
    }
    const geometry = keep(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
    geometry.setAttribute('aFrom', new THREE.Float32BufferAttribute(from, 4));
    geometry.setAttribute('aOwn', new THREE.Float32BufferAttribute(own, 4));
    const uT = { value: 0 };
    const points = new THREE.Points(geometry, keep(new THREE.ShaderMaterial({
        ...OVER,
        uniforms: { ...U, uPixels: pixels, uT, uPace: { value: pace }, uEnds: { value: lasts } },
        vertexShader: /* glsl */ `
${PAINT}
${BENT}
attribute vec4 aFrom, aOwn; uniform vec3 uWind; uniform float uPixels, uT, uPace, uEnds; varying float vDist, vTurn, vOn, vSize, vSeed; varying vec3 vWorld;
void main() {
    // The gust runs up the meadow, quicker than you.
    float s = uT + ${lead.toFixed(1)} - aFrom.w * 0.045 - aOwn.x * 1.1, age = max(s, 0.0);
    float loose = 1.0 - exp(-age * 1.1);
    vec3 p = aFrom.xyz;
    p.y += age * (0.75 + 1.25 * aOwn.y) + 0.55 * sin(age * 1.3 + aOwn.z * 20.0) * loose;
    p.z -= uPace * (0.55 + 0.35 * aOwn.z) * (age - loose / 1.1);
    p.x += (uWind.x * 0.5 + 0.25) * (age - loose) + 0.6 * sin(age * 0.9 + aOwn.y * 30.0) * loose;
    vWorld = p; vec4 mv = viewMatrix * vec4(p, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * bent(mv);
    vTurn = 0.45 * sin(age * 1.7 + aOwn.x * 30.0) + 0.3; vSeed = aOwn.y;
    vOn = smoothstep(0.0, 0.4, s) * (1.0 - smoothstep(uEnds - 1.8, uEnds - 0.2, uT + aOwn.z * 0.5)) * smoothstep(1.6, 4.5, vDist);
    gl_PointSize = min((0.4 + 0.5 * aOwn.x * aOwn.x * aOwn.x) * uPixels / max(vDist, 1.0), 150.0); vSize = gl_PointSize;
    if (vOn <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`,
        fragmentShader: /* glsl */ `
varying float vDist, vTurn, vOn, vSize, vSeed; varying vec3 vWorld;
${PAINT}
void main() {
    vec2 q = (gl_PointCoord - 0.5) * 2.0; q.y = -q.y; q = mat2(cos(vTurn), -sin(vTurn), sin(vTurn), cos(vTurn)) * q;
    float px = 2.0 / vSize;
    // A parasol of fine hairs, its stalk, and the seed that hangs from it.
    vec2 o = q - vec2(0.0, 0.05); float r = length(o), a = atan(o.x, o.y);
    float hairs = abs(fract(a * 2.3 + 0.5) - 0.5) / 2.3 * max(r, 0.05), fan = smoothstep(1.55, 1.25, abs(a)) * smoothstep(0.86, 0.74, r + 0.05 * sin(a * 9.0));
    float hair = (1.0 - smoothstep(0.012, 0.02 + px * 1.1, hairs)) * fan, down = fan * (0.2 + 0.4 * smoothstep(0.25, 0.8, r));
    float stalk = (1.0 - smoothstep(0.012, 0.018 + px * 1.1, abs(o.x))) * step(-0.66, o.y) * step(o.y, 0.04);
    float seed = 1.0 - smoothstep(0.7, 1.1, length((o + vec2(0.0, 0.72)) * vec2(16.0, 7.0)));
    float white = max(hair, down), dark = max(stalk * 0.75, seed);
    float alpha = max(white * 0.92, dark) * vOn; if (alpha < 0.02) discard;
    vec3 v = normalize(cameraPosition - vWorld);
    vec3 c = mix(uFill * 1.25, uLightColor * 1.15, 0.72) * vec3(1.0, 0.985, 0.95) + uGlow * pow(max(dot(-v, uLight), 0.0), 3.0) * 0.5;
    c = mix(c, vec3(0.42, 0.3, 0.2) * uLightColor, clamp(dark - white * 0.6, 0.0, 1.0));
    gl_FragColor = vec4(inAir(c, vWorld, vDist * 0.6), alpha);
}`,
    })));
    points.frustumCulled = false;
    points.renderOrder = 3;
    scene.add(points);
    return { things: [points], run(t) { uT.value = t; } };
}
