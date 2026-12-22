// Everything thrown, breathed or blown (docs/fly-worlds-plan.md): water off a hoof or a whale, snow kicked up, rings spreading on a lake, smoke from a
// chimney and steam from an engine. One pool of soft dabs in one draw; each is given its start and its push and the shader does the
// rest, so nothing is moved by hand from frame to frame.

import * as THREE from 'three';
import { BENT, OVER, PAINT } from '../paint.js';
import { LISTEN } from './listen.js';

export const DROP = 0;
export const SMOKE = 1;
export const RIPPLE = 2;

export function spray(scene, U, { phone, pixels, keep }) {
    const N = phone ? 420 : 760;
    const from = new Float32Array(N * 4).fill(-1e3);
    const go = new Float32Array(N * 4);
    const look = new Float32Array(N * 4);
    const geometry = keep(new THREE.BufferGeometry());
    const attributes = [['aFrom', from], ['aGo', go], ['aLook', look]].map(([name, data]) => {
        const attribute = new THREE.BufferAttribute(data, 4);
        attribute.setUsage(THREE.DynamicDrawUsage);
        geometry.setAttribute(name, attribute);
        return attribute;
    });
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    const points = new THREE.Points(geometry, keep(new THREE.ShaderMaterial({
        ...OVER,
        uniforms: { ...U, uPixels: pixels },
        vertexShader: /* glsl */ `
${PAINT}
${LISTEN}
${BENT}
attribute vec4 aFrom, aGo, aLook; uniform float uPixels; varying float vLife, vKind, vDist, vSeed, vWarm; varying vec3 vWorld;
void main() {
    float age = uTime - aFrom.w; vKind = floor(aLook.w); vSeed = fract(aFrom.w * 7.31 + aFrom.x * 0.37); vWarm = fract(aLook.w);
    vLife = age / max(aGo.w, 0.01);
    vec3 p = aFrom.xyz;
    if (vKind > 0.5 && vKind < 1.5) {
        // Smoke: a push that dies away, then only the wind has it.
        float slow = 1.0 - exp(-age * 1.3);
        p += aGo.xyz * slow / 1.3 + vec3(uWind.x, 0.0, uWind.y) * (age - slow / 1.3) * (0.8 + 0.5 * uHeld) + vec3(0.0, aLook.z * age, 0.0);
        p.x += sin(age * 1.1 + vSeed * 20.0) * 0.12 * age;
    } else p += aGo.xyz * age - vec3(0.0, aLook.z * age * age * 0.5, 0.0);
    float size = mix(aLook.x, aLook.y, vKind > 0.5 ? sqrt(clamp(vLife, 0.0, 1.0)) : clamp(vLife, 0.0, 1.0));
    vWorld = p; vec4 mv = viewMatrix * vec4(p, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * bent(mv);
    gl_PointSize = age >= 0.0 && vLife < 1.0 ? min(size * uPixels / max(vDist, 1.0), 380.0) : 0.0;
    if (gl_PointSize <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`,
        fragmentShader: /* glsl */ `
varying float vLife, vKind, vDist, vSeed, vWarm; varying vec3 vWorld;
${PAINT}
void main() {
    vec2 q = gl_PointCoord - 0.5; float a; vec3 c;
    vec3 light = mix(uFill, uLightColor, 0.75);
    if (vKind > 1.5) {
        // A ring on the water, seen low.
        float r = length(q * vec2(1.0, 3.1)) * 2.0;
        a = exp(-pow((r - 0.8) * 9.0, 2.0)) * (1.0 - vLife) * 0.55;
        c = mix(vec3(1.0), uGlow, 0.4) * light;
    } else if (vKind > 0.5) {
        vec4 n = nz(gl_PointCoord * 0.42 + vSeed * 3.0);
        float r = length(q) * 2.0 + (n.r - 0.5) * 0.75;
        a = (1.0 - smoothstep(0.2, 0.95, r)) * smoothstep(0.0, 0.07, vLife) * pow(1.0 - vLife, 1.15) * 0.9;
        // Lit on its sun side, blue in its belly; the engine's glow under it, young.
        float side = dot(normalize(vec3(q.x, -q.y, 0.35)), normalize(vec3(uLight.x, uLight.y + 0.25, 0.3)));
        c = mix(uCloudShade * 0.86, mix(uCloudLit, vec3(1.0), 0.3), smoothstep(-0.25, 0.6, side + (n.g - 0.5) * 0.7));
        // One of a ring (life/train.js): thin all through, so the light comes round it, or each dab's own belly makes a dark crescent of it.
        float ring = step(0.9, vWarm), warm = ring > 0.5 ? 0.25 : vWarm;
        c = mix(c, mix(uCloudLit, vec3(1.0), 0.45), ring * 0.8);
        c = mix(c, uGlow, 0.25 * uDusk * (1.0 - uNight));
        c += vec3(1.0, 0.55, 0.22) * warm * ((1.0 - smoothstep(0.0, 0.16, vLife)) + 0.45 * (1.0 - smoothstep(0.1, 0.42, vLife)) * smoothstep(-0.1, 0.4, q.y + (n.b - 0.5) * 0.3)) * (0.15 + 0.85 * uNight + 0.3 * uDusk);
    } else {
        // A torn dab, stretched as it flies, never a bead.
        float turn = vSeed * 6.3; q = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * q * vec2(1.0, 1.7);
        float r = length(q) * 2.0 + (nz(gl_PointCoord * 0.3 + vSeed).g - 0.5) * 0.7;
        a = (1.0 - smoothstep(0.35, 0.85, r)) * (1.0 - vLife * vLife) * 0.92;
        c = mix(vec3(1.0), uGlow, 0.3 * uDusk) * mix(uFill * 1.2, vec3(1.0) * uLightColor, 0.75);
        c += vec3(0.1, 0.14, 0.2) * uNight;
    }
    if (a < 0.012) discard;
    gl_FragColor = vec4(inAir(c, vWorld, vDist * 0.8), a);
}`,
    })));
    points.frustumCulled = false;
    points.renderOrder = 2;
    scene.add(points);
    let next = 0;
    let fresh = false;
    return {
        points,
        /** One dab: where, its push, its life in seconds, its size as it starts and ends, how it falls (or, smoke, rises), and what it is. */
        throw(kind, [x, y, z], [vx, vy, vz], life, size, to, fall, warm = 0) {
            const i = next * 4;
            next = (next + 1) % N;
            from.set([x, y, z, U.uTime.value], i);
            go.set([vx, vy, vz, life], i);
            look.set([size, to, fall, kind + warm], i);
            fresh = true;
        },
        commit() {
            if (fresh) for (const attribute of attributes) attribute.needsUpdate = true;
            fresh = false;
        },
    };
}
