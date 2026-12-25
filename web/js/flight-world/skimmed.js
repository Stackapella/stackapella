// The Red Canyon's low rock under a voice that's too low (canyon.js, `carriedOver`; Hillel, 2026-12-25: "make lower rock formations so you need to sing above them"). Nothing is hit and nothing counts: the air off the
// stone carries the plane over, and warm dust lifts from under it, so you feel how low you are and which way to go. A few soft washes, used over and over; none of it where the voice is high enough.

import * as THREE from 'three';
import { BENT, OVER, PAINT } from './paint.js';

const MANY = 14;
const LASTS = 1.1; // seconds
const EVERY = 0.06;

export function skimmed(U, { scene, keep }) {
    const card = keep(new THREE.PlaneGeometry(1, 1));
    const puffs = keep(new THREE.InstancedBufferGeometry());
    for (const name of ['position', 'uv']) puffs.setAttribute(name, card.attributes[name]);
    puffs.setIndex(card.index);
    const at = new THREE.InstancedBufferAttribute(new Float32Array(MANY * 3), 3);
    const own = new THREE.InstancedBufferAttribute(new Float32Array(MANY * 3).fill(1), 3); // how far through its life, its seed, how much of it
    puffs.setAttribute('aAt', at);
    puffs.setAttribute('aOwn', own);
    puffs.instanceCount = MANY;
    const mesh = new THREE.Mesh(puffs, keep(new THREE.ShaderMaterial({
        ...OVER,
        uniforms: U,
        vertexShader: /* glsl */ `${BENT} attribute vec3 aAt, aOwn; varying vec2 vUv; varying vec3 vWorld, vOwn; varying float vDist;
void main() {
    vUv = uv; vOwn = aOwn;
    vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
    float side = fract(aOwn.y * 7.3) - 0.5, size = 0.55 + 1.5 * sqrt(aOwn.x);
    vec3 w = aAt + right * (position.x * size * 1.5 + side * (1.2 + 4.6 * aOwn.x)) + vec3(0.0, position.y * size * 0.9 + (0.5 + 0.7 * fract(aOwn.y * 3.1)) * aOwn.x, 0.0);
    vWorld = w; vec4 mv = viewMatrix * vec4(w, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * bent(mv);
}`,
        fragmentShader: /* glsl */ `varying vec2 vUv; varying vec3 vWorld, vOwn; varying float vDist;
${PAINT}
void main() {
    float r = length(vUv - 0.5) * 2.0, n = nz(vUv * 0.4 + vOwn.y).r, lump = nz(vUv * 1.1 + vOwn.y * 3.0).g;
    float a = smoothstep(0.05, 0.45, 1.0 - r + (n - 0.5) * 0.7 + (lump - 0.5) * 0.5) * smoothstep(0.0, 0.1, vOwn.x) * (1.0 - smoothstep(0.3, 1.0, vOwn.x)) * 0.88 * vOwn.z;
    if (a < 0.01) discard;
    vec3 c = mix(vec3(0.97, 0.80, 0.62), vec3(1.0, 0.95, 0.86), smoothstep(0.35, 0.65, 0.6 * n + 0.4 * (1.0 - vUv.y) * lump + 0.25 * vUv.y)) * mix(uFill, uLightColor, 0.75);
    gl_FragColor = vec4(mix(c, inAir(c, vWorld, vDist), 0.5), a);
}`,
    })));
    mesh.renderOrder = 2.2; // over the rock, under the rings
    mesh.frustumCulled = false;
    scene.add(mesh);
    let [next, since] = [0, 0];
    return {
        mesh,
        /** `much`, 0 to 1, how far the stone is carrying the plane that's at `plane`. */
        update({ plane, much, dt }) {
            for (let i = 0; i < MANY; i++) own.array[i * 3] = Math.min(1, own.array[i * 3] + dt / LASTS);
            since += dt;
            if (much > 0.05 && plane && since >= EVERY) {
                since = 0;
                at.setXYZ(next, plane.x, plane.y - 0.75, plane.z + 0.2);
                own.setXYZ(next, 0, (next * 0.618 + 0.13) % 1, Math.min(1, 0.45 + much));
                next = (next + 1) % MANY;
                at.needsUpdate = true;
            }
            own.needsUpdate = true;
        },
    };
}
