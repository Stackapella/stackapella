// Lights in the night sky (docs/fly-worlds-plan.md): falling stars, and fireworks over the town. One draw each; both keep the song's beat.

import * as THREE from 'three';
import { OVER, pigment } from '../paint.js';

/** A shower of stars: one at first, then more to each phrase, out of one place high up as a real shower is. */
export function meteors(scene, U, { phone, roll, keep, still, over = 18 }) {
    const n = 46;
    const at = [];
    const own = [];
    for (let i = 0; i < n; i++) {
        // Thicker and thicker; every so often a great one.
        const when = 0.2 + over * (i / n) ** 0.8 + roll() * 0.5;
        const az = (roll() - 0.5) * (phone ? 0.62 : 1.5);
        const high = 0.17 + roll() * 0.2;
        const great = i % 7 === 0 ? 1 : 0;
        const fall = 0.16 + roll() * 0.16 + great * 0.14;
        // Away from a point above and to the left.
        const dx = az + 0.8;
        const dy = high - 0.62;
        const l = Math.hypot(dx, dy);
        at.push(az, high, (dx / l) * fall, (dy / l) * fall);
        own.push(when, 1.0 + roll() * 0.6 + great * 0.8, great, roll());
    }
    const card = keep(new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0));
    const geometry = keep(new THREE.InstancedBufferGeometry());
    geometry.setAttribute('position', card.attributes.position);
    geometry.setIndex(card.index);
    geometry.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 4));
    geometry.setAttribute('aOwn', new THREE.InstancedBufferAttribute(new Float32Array(own), 4));
    geometry.instanceCount = n;
    const material = keep(new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { ...U, uT: { value: -1 } },
        vertexShader: /* glsl */ `attribute vec4 aAt, aOwn; uniform float uT, uDawn; varying vec2 vAt; varying vec3 vWay; varying float vOn, vGreat;
vec3 look(vec2 p) { return normalize(vec3(sin(p.x), p.y, -cos(p.x))); }
void main() {
    float k = (uT - aOwn.x) / aOwn.y;
    float head = clamp(k * 1.25, 0.0, 1.0), tail = clamp(k * 1.25 - 0.42, 0.0, 1.0);
    vec2 a = aAt.xy + aAt.zw * tail, b = aAt.xy + aAt.zw * head;
    vec2 along = normalize(aAt.zw); vec2 across = vec2(-along.y, along.x);
    vec2 p = mix(a, b, position.x) + across * position.y * (0.010 + 0.012 * aOwn.z);
    vAt = vec2(position.x, position.y * 2.0); vGreat = aOwn.z; vWay = look(p);
    vOn = step(0.0, k) * (1.0 - smoothstep(0.75, 1.5, k)) * (1.0 - smoothstep(0.05, 0.3, uDawn));
    gl_Position = vOn > 0.0 ? projectionMatrix * viewMatrix * vec4(cameraPosition + look(p) * 590.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`,
        fragmentShader: /* glsl */ `varying vec2 vAt; varying vec3 vWay; varying float vOn, vGreat; uniform vec3 uMoon; uniform float uMoonDisc, uMoonlit; void main() {
    float clear = mix(1.0, smoothstep(0.032, 0.05, length(normalize(vWay) - uMoon) / uMoonDisc), uMoonlit); // behind the moon, never a crack in it
    float body = pow(vAt.x, 2.2) * (1.0 - smoothstep(0.0, 0.12 + 0.88 * vAt.x, abs(vAt.y)));
    float head = 1.0 - smoothstep(0.0, 1.0, length(vec2((vAt.x - 0.97) * 26.0, vAt.y * 1.1)));
    vec3 c = mix(vec3(0.62, 0.78, 1.0), vec3(1.0, 0.95, 0.82), vAt.x);
    gl_FragColor = vec4(c * (body * 0.85 + head * 1.2) * vOn * clear * (0.75 + 0.5 * vGreat), 1.0); }`,
    }));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = -9.8; // with the stars, behind the hills
    mesh.visible = false;
    scene.add(mesh);
    if (still) material.uniforms.uT.value = -1;
    /** The last great one falls as far as `k` of its whole way, from the middle of it: a quiet song's own last light (farewell.js, `greatest`). */
    const last = (k) => {
        const i = 7 * Math.floor((n - 1) / 7) * 4;
        geometry.attributes.aAt.setXYZW(i / 4, at[i] + (at[i + 2] * (1 - k)) / 2, at[i + 1] + (at[i + 3] * (1 - k)) / 2, at[i + 2] * k, at[i + 3] * k);
        geometry.attributes.aAt.needsUpdate = true;
    };
    return { mesh, last, u: material.uniforms };
}

const SPARKS = [[0xffc04a, 0xff7a34], [0xff5470, 0xffb870], [0x6cc4ff, 0xe6f4ff], [0xffd862, 0xff9a2e], [0x7cf0a4, 0xfff08a], [0xd08cff, 0xff8ac8]];

/** Fireworks over the roofs: one goes up to every other beat, well to the side of the way and far behind the rings, each a flower of a hundred sparks. */
export function fireworks(scene, U, { phone, pixels, roll, keep, lay, course, beat, BEAT }) {
    const spb = course.secondsPerBeat;
    const every = Math.max(1, Math.round(0.8 / spb)); // better than one a second, on the beat
    const stop = course.beats - 0.5;
    const shots = [];
    for (let b = Math.ceil(beat), i = 0; b < stop; b += every, i++) {
        const side = i % 2 ? 1 : -1;
        const at = b + 15 + roll() * 7;
        shots.push({ t: (b - beat) * spb, x: lay.path(at) + side * (6 + roll() * (phone ? 5 : 20)), y: 0, z: -at * BEAT, up: 6 + roll() * 6, size: (6.6 + roll() * 3.4) * (i % 5 === 4 ? 1.45 : 1), paint: SPARKS[Math.floor(roll() * SPARKS.length)], floor: lay.now(Math.min(at, course.beats + 40)).floor, willow: i % 5 === 4 });
    }
    const N = phone ? 280 : 440;
    const spot = [];
    const go = [];
    const ink = [];
    const ink2 = [];
    for (const shot of shots) {
        const [a, b] = shot.paint.map(pigment);
        let last = null;
        for (let i = 0; i < N; i++) {
            spot.push(shot.x, shot.floor + 13 + shot.up, shot.z, shot.t);
            const rises = i < 12;
            const z = roll() * 2 - 1;
            const t = roll() * 6.283;
            const f = Math.sqrt(1 - z * z);
            const r = rises ? -1 - i / 12 : shot.size * (i % 12 ? 1 : 0.55) * (0.92 + roll() * 0.12);
            // Four points to a spark, each a moment behind the last: its trail.
            const trail = rises ? 0 : i % 4;
            if (!trail) last = [f * Math.cos(t), z, f * Math.sin(t), r, roll(), i % 3 ? a : b];
            go.push(...last.slice(0, 4));
            const c = last[5];
            ink.push(c.r, c.g, c.b);
            ink2.push((shot.willow ? 1 : 0) + trail * 2, last[4]);
        }
    }
    const geometry = keep(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array((spot.length / 4) * 3), 3));
    for (const [name, data, size] of [['aSpot', spot, 4], ['aGo', go, 4], ['aInk', ink, 3], ['aKind', ink2, 2]]) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(data), size));
    const material = keep(new THREE.ShaderMaterial({
        ...OVER, // painted, not added, or a night sky turns every color to milk
        uniforms: { ...U, uT: { value: -1 }, uPixels: pixels },
        vertexShader: /* glsl */ `attribute vec4 aSpot, aGo; attribute vec3 aInk; attribute vec2 aKind; uniform float uT, uPixels, uTime; varying vec4 vInk;
void main() {
    float age = uT - aSpot.w; vec3 p = aSpot.xyz; float on = 0.0; float size = 0.42; float trail = floor(aKind.x * 0.5 + 0.01); float willow = aKind.x - 2.0 * trail;
    if (aGo.w < 0.0) {
        // Going up: a thread of sparks drawn after it.
        float k = clamp((age + 1.0) - (-aGo.w - 1.0) * 0.16, 0.0, 1.0);
        p.y -= 15.0 * (1.0 - k) * (1.0 - k) ; p.x += sin(k * 9.0) * 0.15;
        on = step(-1.0, age) * (1.0 - smoothstep(-0.05, 0.12, age)) * (2.0 + aGo.w) * 0.8; size = 0.3;
    } else {
        age -= trail * (0.045 + 0.05 * willow);
        float slow = 1.0 - exp(-max(age, 0.0) * mix(2.6, 1.7, willow));
        p += aGo.xyz * aGo.w * slow; p.y -= (0.42 + 0.9 * willow) * age * age;
        float life = mix(2.0, 3.2, willow) * (0.8 + 0.4 * aKind.y);
        on = step(0.0, age) * pow(max(1.0 - age / life, 0.0), 0.8);
        on *= 1.0 - 0.6 * smoothstep(0.45, 0.8, age / life) * step(0.5, fract(uTime * 9.0 + aKind.y * 13.0)); // it crackles as it goes
        on *= 1.0 - 0.24 * trail;
        size = (0.56 + 0.4 * exp(-age * 4.0)) * (1.0 - 0.13 * trail);
    }
    vInk = vec4(mix(aInk, vec3(1.0, 0.97, 0.88), 0.75 * exp(-max(age, 0.0) * 7.0)), on);
    vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = on > 0.004 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = clamp(size * uPixels / max(-mv.z, 1.0), 2.5, 0.02 * uPixels);
}`,
        fragmentShader: /* glsl */ `varying vec4 vInk; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.25, r) * vInk.a; if (a < 0.01) discard; gl_FragColor = vec4(mix(vInk.rgb, vec3(1.0, 0.98, 0.9), 0.55 * (1.0 - smoothstep(0.0, 0.35, r)) * vInk.a), a); }`,
    }));
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.renderOrder = 0.5;
    points.visible = false;
    scene.add(points);
    const lit = new THREE.Color();
    return {
        points, u: material.uniforms,
        /** The light they throw on the sky low down, and so on the water: the last one's color, fading. */
        flash(t, into) {
            into.setScalar(0);
            for (const shot of shots) {
                const age = t - shot.t;
                if (age < 0 || age > 1.6) continue;
                into.add(lit.copy(pigment(shot.paint[0])).multiplyScalar(0.2 * Math.exp(-age * 2.6)));
            }
        },
        ends: (stop - beat) * spb + 3.5,
    };
}
