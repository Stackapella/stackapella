// The night's farewell, drawn (farewell.js says which): fireworks painted round the singer's stars, never over them, or falling stars.
// A firework is one brush card: drops of wet paint thrown out from a center, each leaving its wash behind it, that bleed, sink and lift
// off the paper in blooms. All of them are one draw, made with the world and hidden till the end.
//
//   const farewell = finale(scene, U, { kind, phone, still, roll, keep });
//   farewell.begin({ share, seconds, center, right, up, tall, wide, aspect })   the notes are flown; `tall` half the sky's height out there
//   farewell.update(t)        t seconds since the first star was up

import * as THREE from 'three';
import { pigment } from '../paint.js';
import { programme } from './farewell.js';
import { meteors } from './lights.js';

const MOST = 13;
/** Two wet colors to a firework: they run into each other. */
const PAINTS = [[0xffc659, 0xf2673f], [0xff7f9c, 0xffc98a], [0x7fd0f2, 0xd9f0ff], [0xffe08a, 0xff9d4d], [0x86e0c0, 0xf6ef9c], [0xc79bff, 0xff93c2]];

/** Where they open: round the constellation, which has the sky's middle from side to side. Out of its way, in thirds of the picture. */
const PLACES = {
    tall: [[-0.62, 0.86], [0.6, 0.8], [0.05, 0.93], [-0.7, 0.06], [0.7, 0.1], [0.0, 0.0], [0.34, 0.9], [-0.32, 0.84]],
    wide: [[-0.8, 0.52], [0.8, 0.46], [-0.52, 0.02], [0.56, 0.0], [-0.72, 0.84], [0.72, 0.82], [0.0, -0.08], [0.02, 0.9]],
};

export function finale(scene, U, { kind, phone, still, roll, keep }) {
    if (kind === 'stars') {
        const falling = meteors(scene, U, { phone, roll, keep, still, over: 6 });
        return {
            begin() {},
            update(t) {
                falling.mesh.visible = !still && t >= 0 && t < 9;
                falling.u.uT.value = t;
            },
        };
    }
    const card = keep(new THREE.PlaneGeometry(2, 2));
    const geometry = keep(new THREE.InstancedBufferGeometry());
    geometry.setAttribute('position', card.attributes.position);
    geometry.setIndex(card.index);
    // Its place and size in the picture's own half-heights; when it opens, its seed, how many drops, its kind (0 a flower, 0.4 a ring, 1 a willow).
    const at = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3);
    const own = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
    const wet = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3);
    const wet2 = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3);
    for (const [name, data] of [['aAt', at], ['aOwn', own], ['aWet', wet], ['aWet2', wet2]]) geometry.setAttribute(name, data);
    geometry.instanceCount = MOST;
    const material = keep(new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
        // Light laid as paint: it covers a little and glows a little, so a color stays a color on the night's blue.
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
        uniforms: { ...U, uT: { value: -9 }, uCenter: { value: new THREE.Vector3(0, 0, -100) }, uRight: { value: new THREE.Vector3(1, 0, 0) }, uUp: { value: new THREE.Vector3(0, 1, 0) } },
        vertexShader: /* glsl */ `
attribute vec3 aAt, aWet, aWet2; attribute vec4 aOwn; uniform float uT; uniform vec3 uCenter, uRight, uUp;
varying vec2 vP; varying float vAge; varying vec4 vOwn; varying vec3 vWet, vWet2;
void main() {
    vP = vec2(position.x * 1.05, position.y < 0.0 ? -1.9 : 1.0); vOwn = aOwn; vWet = aWet; vWet2 = aWet2; // taller below: the drops sink
    vAge = uT - aOwn.x;
    vec2 p = aAt.xy + vP * aAt.z;
    gl_Position = vAge > -0.9 && vAge < 4.2 ? projectionMatrix * viewMatrix * vec4(uCenter + uRight * p.x + uUp * p.y, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`,
        fragmentShader: /* glsl */ `
precision highp float;
uniform sampler2D uNoise; uniform float uDawn, uStill;
varying vec2 vP; varying float vAge; varying vec4 vOwn; varying vec3 vWet, vWet2;
float h1(float x) { return fract(sin(x * 91.17 + vOwn.y * 37.0) * 4375.5); }
// One round of drops: how much paint lies here, and in y how fresh it is.
vec2 drops(vec2 p, float n, float reach, float turn, float seed, float thin) {
    float a = atan(p.y, p.x) / 6.28318 + turn;
    float k = floor(a * n);
    float off = (fract(a * n) - 0.5 + (h1(mod(k, n) + seed) - 0.5) * 0.5) / n * 6.28318;
    float r = length(p);
    float len = reach * (0.8 + 0.28 * h1(mod(k, n) + seed + 7.0));
    float side = abs(off) * r;
    // The drop at its tip, and the wash it leaves, narrow and pale toward the middle.
    float drop = 1.0 - smoothstep(0.35, 1.0, length(vec2(side, (r - len) * 0.62)) / (0.043 * thin));
    float along = r / max(len, 0.001);
    float trail = (1.0 - smoothstep(0.3, 1.0, side / (0.026 * thin * (0.25 + along)))) * smoothstep(0.08, 0.95, along) * step(r, len);
    return vec2(max(drop, trail * 0.62), drop);
}
void main() {
    float life = mix(2.7, 3.7, step(0.5, vOwn.w));
    vec4 grain = texture2D(uNoise, vP * 0.31 + vOwn.y);
    vec2 paint = vec2(0.0); float glow = 0.0; vec2 p = vP;
    if (vAge < 0.0) {
        // Going up: a stroke of light that thins to nothing under it.
        float k = 1.0 + vAge / 0.9;
        float head = mix(-1.0, 0.0, 1.0 - (1.0 - k) * (1.0 - k));
        float x = p.x + sin(p.y * 5.0 + vOwn.y * 9.0) * 0.012;
        float below = head - p.y;
        paint.x = (1.0 - smoothstep(0.004, 0.017, abs(x))) * step(0.0, below) * exp(-below * 5.0) * smoothstep(0.0, 0.15, k) * (0.65 + 0.35 * grain.b);
        paint.y = paint.x;
    } else {
        float age = uStill > 0.5 ? 0.8 : vAge;
        float out1 = 1.0 - exp(-age * mix(3.0, 2.0, step(0.5, vOwn.w)));
        p.y += (0.045 + 0.10 * step(0.5, vOwn.w)) * age * age;
        p += (grain.rg - 0.5) * 0.035 * out1; // wet edges
        // Three hands: a full flower; a willow, its long wet strands running down; a ring with a small heart.
        float willow = step(0.5, vOwn.w), ring = step(0.25, vOwn.w) * (1.0 - willow);
        p.x *= 1.0 + willow * 0.1 * age;
        vec2 a = drops(p, vOwn.z, 0.74 * out1, 0.0, 0.0, mix(1.0, 0.72, willow));
        vec2 b = drops(p, floor(vOwn.z * 0.7), 0.5 * out1, 0.37, 31.0, 0.85) * (1.0 - ring);
        vec2 c = drops(p, floor(vOwn.z * 0.45), mix(0.27, 0.2, ring) * out1, 0.71, 57.0, mix(0.7, 1.25, ring));
        a.x = mix(a.x, max(a.y, a.x * smoothstep(0.4, 0.62, length(p))), ring);
        paint = max(a, max(b, c));
        float r = length(p);
        // The wash behind them all, where the paper took the color.
        // It opens from a point (a smoothstep whose end is before its start lights the whole square), and is out before the square's edge.
        float bleed = (1.0 - smoothstep(0.1, max(0.12, 0.86 * out1 + 0.05), r + (grain.r - 0.5) * 0.5)) * (0.2 + 0.16 * grain.g) * (1.0 - smoothstep(0.8, 1.0, r));
        glow = bleed + exp(-r * r * 60.0) * exp(-age * 5.0) * 0.9;
        // It lifts off in blooms, the last of it at the drops.
        float gone = smoothstep(0.32, 1.0, age / life);
        float keepOn = 1.0 - smoothstep(grain.g - 0.16, grain.g + 0.16, gone * 1.4 - 0.2);
        paint *= keepOn; glow *= (1.0 - gone) * (1.0 - gone);
    }
    float fade = 1.0 - smoothstep(0.02, 0.2, uDawn);
    float cover = clamp(paint.x * (0.8 + 0.2 * grain.b), 0.0, 1.0);
    if ((cover + glow) * fade < 0.006) discard;
    vec3 color = mix(vWet, vWet2, smoothstep(0.36, 0.64, grain.r + (length(vP) - 0.4) * 0.5));
    // Fresh paint is nearly paper-white in its middle.
    color = mix(color, vec3(1.0, 0.97, 0.88), paint.y * 0.55 * (1.0 - smoothstep(0.3, 1.8, vAge)));
    float a = cover * 0.86;
    gl_FragColor = vec4((color * a + color * glow * 0.55) * fade, a * fade);
}`,
    }));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = -9.7; // in the sky with the stars, behind the hills
    mesh.visible = false;
    scene.add(mesh);
    const u = material.uniforms;
    let ends = 0;
    let opened = [];
    const lit = new THREE.Color();
    return {
        begin({ share, seconds, center, right, up, tall, aspect }) {
            const places = PLACES[aspect < 1 ? 'tall' : 'wide'];
            const first = Math.floor(roll() * places.length);
            const shots = programme(share, seconds);
            const size = aspect < 1 ? 0.36 : 0.5;
            shots.forEach((shot, i) => {
                const [x, y] = places[(first + i * 3) % places.length];
                const big = shot.big ? 1.3 : 0.86 + roll() * 0.24;
                at.setXYZ(i, (x + (roll() - 0.5) * 0.16) * aspect, y + (roll() - 0.5) * 0.1, size * big);
                own.setXYZW(i, still ? 0 : shot.at, roll(), 15 + Math.floor(roll() * 9), i % 4 === 2 ? 1 : i % 3 === 1 ? 0.4 : 0);
                const [a, b] = PAINTS[(first + i) % PAINTS.length].map(pigment);
                wet.setXYZ(i, a.r, a.g, a.b);
                wet2.setXYZ(i, b.r, b.g, b.b);
            });
            for (const data of [at, own, wet, wet2]) data.needsUpdate = true;
            geometry.instanceCount = still ? Math.min(6, shots.length) : shots.length;
            u.uCenter.value.copy(center);
            u.uRight.value.copy(right).multiplyScalar(tall);
            u.uUp.value.copy(up).multiplyScalar(tall);
            ends = seconds + 1;
            opened = shots.map((shot, i) => {
                const x = at.getX(i);
                return { at: shot.at, paint: pigment(PAINTS[(first + i) % PAINTS.length][0]), x: center.x + right.x * x * tall, z: center.z + right.z * x * tall, big: shot.big ? 1.25 : 0.9 };
            });
        },
        update(t) {
            mesh.visible = t > -0.9 && t < ends && ends > 0;
            if (ends > 0 && t < ends + 1) {
                U.uFlash.value.setScalar(0);
                if (!still) for (const one of opened) if (t > one.at) U.uFlash.value.add(lit.copy(one.paint).multiplyScalar(0.1 * Math.min(1, (t - one.at) * 5) * Math.exp((one.at - t) * 1.8)));
            }
            // On the water, each in its own color: a lane under the three brightest, up with the burst and slowly out after it.
            const dark = mesh.visible ? Math.max(0, 1 - U.uDawn.value * 5) : 0;
            const bright = opened.map((one) => [one, still ? 0.6 : t > one.at ? one.big * Math.min(1, (t - one.at) * 6) * Math.exp((one.at - t) * 0.95) : 0]).sort((a, b) => b[1] - a[1]);
            U.uBurst.value.forEach((lane, i) => {
                const [one, much] = bright[i] ?? [null, 0];
                const on = Math.max(0, much - 0.05) * dark;
                lane.set(one?.x ?? 0, one?.z ?? 0, on, 0);
                if (one) U.uBurstInk.value[i].copy(one.paint);
            });
            u.uT.value = still ? 1 : t; // reduced motion: a painted sky with a few in it, all open, till the light comes
        },
    };
}
