// The great fall at the valley's head (docs/fly-worlds-plan.md), and its thin sisters down the same wall: water let go over the edge,
// breaking into strands and veils as it drops, smoking where it lands. One draw for the water, one for the smoke.

import * as THREE from 'three';
import { OVER, PAINT } from './paint.js';

export function greatFalls(scene, U, { lay, roll, BEAT, keep }) {
    const walls = lay.lips.filter((lip) => lip.up);
    if (!walls.length) return null;
    const position = [];
    const uv = [];
    const own = [];
    const index = [];
    const smoke = [];
    const COLUMNS = 6;
    const ROWS = 26;
    const fall = (lip, x, wide, seed) => {
        // Where the edge and the foot are, straight down the valley from here.
        let top = lip.beat + 12;
        while (top > lip.beat - 34 && lay.floorAt(x, top) > lip.high - 1.2) top -= 0.12;
        let foot = top;
        while (foot > top - 14 && lay.floorAt(x, foot) > lip.low + 0.8) foot -= 0.12;
        const y1 = lay.floorAt(x, top + 0.2) + 0.1;
        const y0 = lip.low - 0.6;
        const base = position.length / 3;
        for (let j = 0; j <= ROWS; j++) {
            const t = j / ROWS;
            const y = t < 0.04 ? y1 : y1 + (y0 - y1) * ((t - 0.04) / 0.96);
            // It leaps clear of the rock, then falls.
            const beat = top + 0.3 - (top - foot + 0.75) * Math.min(1, t * 0.35 + 0.8 * t ** 0.6);
            const w = wide * (0.8 + 0.5 * t);
            for (let i = 0; i <= COLUMNS; i++) {
                const u = i / COLUMNS;
                position.push(x + (u - 0.5) * w, y, -beat * BEAT + Math.sin(u * Math.PI) * 0.8);
                uv.push(u, t);
                own.push(seed, wide, y1 - y0);
                if (i && j) { const k = base + j * (COLUMNS + 1) + i; index.push(k - COLUMNS - 2, k - COLUMNS - 1, k - 1, k - 1, k - COLUMNS - 1, k); }
            }
        }
        const n = Math.max(2, Math.round(wide * 0.7));
        for (let i = 0; i < n; i++) smoke.push([x + (roll() - 0.5) * wide * 1.6, y0, -(foot - 0.9 - roll() * 1.4) * BEAT, 7 + wide * (0.7 + roll() * 0.7), roll()]);
    };
    for (const lip of walls) {
        fall(lip, lip.x, 12, roll());
        for (const [dx, w] of [[-34, 2.4], [-46, 1.5], [41, 2.8], [66, 1.6]]) fall(lip, lip.x + dx + (roll() - 0.5) * 8, w, roll());
    }
    const geometry = keep(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setAttribute('aOwn', new THREE.Float32BufferAttribute(own, 3));
    geometry.setIndex(index);
    const water = new THREE.Mesh(geometry, keep(new THREE.ShaderMaterial({
        ...OVER, side: THREE.DoubleSide,
        uniforms: U,
        vertexShader: /* glsl */ `attribute vec3 aOwn; varying vec2 vUv; varying vec3 vOwn, vWorld; varying float vDist;
void main() { vUv = uv; vOwn = aOwn; vWorld = position; vec4 mv = viewMatrix * vec4(position, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: /* glsl */ `uniform float uIce; varying vec2 vUv; varying vec3 vOwn, vWorld; varying float vDist;
${PAINT}
void main() {
    float t = uStill > 0.5 || uIce > 0.5 ? 0.0 : uTime; // in the snow it hangs, frozen
    float x = (vUv.x - 0.5) * vOwn.y + vOwn.x * 40.0;
    // It gathers speed: strands stretch as they drop.
    float run = pow(vUv.y, 0.72);
    float a = nz(vec2(x * 0.11, run * 0.55 - t * 0.17)).r;
    float b = nz(vec2(x * 0.34 + 0.3, run * 1.1 - t * 0.31)).g;
    float c0 = nz(vec2(x * 0.05, run * 2.3 - t * 0.6)).r;
    float body = a * 0.55 + b * 0.45;
    float side = abs(vUv.x - 0.5) * 2.0;
    float cover = smoothstep(0.98, 0.62, side + (b - 0.5) * 0.7 - vUv.y * 0.12);
    cover *= mix(1.0, smoothstep(0.22, 0.5, body + 0.16 * c0), smoothstep(0.03, 0.25, vUv.y));
    vec3 lit = mix(vec3(1.0, 0.995, 0.98), uGlow, 0.35 * uDusk) * mix(uFill, uLightColor, 0.85);
    vec3 shade = mix(vec3(0.62, 0.76, 0.92), uCloudShade, 0.4) * mix(uFill, uLightColor, 0.35);
    vec3 c = mix(shade, lit, smoothstep(0.3, 0.66, body + c0 * 0.15 - side * 0.12));
    float s = max(dot(normalize(vWorld.xz - cameraPosition.xz), normalize(uSun.xz)), 0.0);
    c = mix(c, uGlow, pow(s, 12.0) * 0.4 * uSunUp);
    c += vec3(0.12, 0.16, 0.26) * uNight;
    float al = cover * 0.95 * (1.0 - smoothstep(430.0, 500.0, vDist)); // no further than the land itself is drawn
    if (al < 0.02) discard;
    gl_FragColor = vec4(mix(c, inAir(c, vWorld, vDist), 0.72), al);
}`,
    })));
    const card = keep(new THREE.PlaneGeometry(1, 1).translate(0, 0.42, 0));
    const puffs = keep(new THREE.InstancedBufferGeometry());
    puffs.setAttribute('position', card.attributes.position);
    puffs.setAttribute('uv', card.attributes.uv);
    puffs.setIndex(card.index);
    puffs.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(smoke.flatMap((s) => s.slice(0, 3))), 3));
    puffs.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array(smoke.flatMap((s) => s.slice(3))), 2));
    puffs.instanceCount = smoke.length;
    const spray = new THREE.Mesh(puffs, keep(new THREE.ShaderMaterial({
        ...OVER, side: THREE.DoubleSide,
        uniforms: U,
        vertexShader: /* glsl */ `attribute vec3 aAt; attribute vec2 aSize; uniform float uTime, uStill; varying vec2 vUv; varying vec3 vWorld; varying float vLife, vDist, vSeed;
void main() {
    vUv = uv; vSeed = aSize.y;
    float life = fract(aSize.y + (uStill > 0.5 ? 0.0 : uTime * 0.075)); vLife = life;
    vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
    float s = aSize.x * (0.55 + 0.9 * life);
    vec3 w = aAt + right * (position.x * s + (aSize.y - 0.5) * 5.0 * life) + vec3(0.0, position.y * s * 0.8 + life * aSize.x * 0.55, 0.0);
    vWorld = w; vec4 mv = viewMatrix * vec4(w, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv;
}`,
        fragmentShader: /* glsl */ `varying vec2 vUv; varying vec3 vWorld; varying float vLife, vDist, vSeed;
${PAINT}
void main() {
    float r = length((vUv - vec2(0.5, 0.42)) * vec2(2.0, 2.1));
    float n = nz(vUv * 0.35 + vSeed).r;
    float a = smoothstep(0.05, 0.95, 1.0 - r + (n - 0.5) * 0.7) * smoothstep(0.0, 0.18, vLife) * (1.0 - smoothstep(0.45, 1.0, vLife)) * 0.62 * (1.0 - smoothstep(430.0, 500.0, vDist));
    if (a < 0.01) discard;
    vec3 c = mix(mix(uFill, vec3(1.0), 0.4), uLightColor, 0.7);
    float s = max(dot(normalize(vWorld.xz - cameraPosition.xz), normalize(uSun.xz)), 0.0);
    c = mix(c, uGlow, pow(s, 8.0) * 0.55 * uSunUp);
    gl_FragColor = vec4(mix(c, inAir(c, vWorld, vDist), 0.6), a);
}`,
    })));
    for (const mesh of [water, spray]) {
        mesh.frustumCulled = false;
        scene.add(mesh);
    }
    water.renderOrder = -1.5;
    spray.renderOrder = -1.4;
    return { water, spray };
}
