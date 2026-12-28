// The night's farewell, drawn (farewell.js says what): each ring caught opens as a firework where it got to, then the great ones and one
// last over them all; in a quiet song each is a soft star from then till the morning, and stars fall. A firework is one brush card: drops of wet paint thrown out from a center, each leaving its wash behind it, that bleed, sink and lift
// off the paper in blooms. All of them are one draw, made with the world and hidden till the end.
//
//   const farewell = finale(scene, U, { kind, phone, still, roll, keep });
//   farewell.begin({ rings, share, whole, seconds, center, right, up, tall, aspect })   the notes are flown; `tall` half the sky's height out there, `rings` each
//                                               ring's own (sendOff), placed: `{ px, py, r, at }`, in half heights from the middle, and when, on update's clock
//   farewell.update(t)        t seconds since the first of the great ones

import * as THREE from 'three';
import { pigment } from '../paint.js';
import { greatest, PAINTS, programme, STARRY } from './farewell.js';
import { meteors } from './lights.js';

const MOST = 13 + STARRY;
const WARM = new THREE.Color(1, 0.86, 0.62);

/** Where the great ones open, in half heights: round the last, which has the middle, and never up against the picture's edges; and the first, over the middle. */
const PLACES = {
    tall: [[-0.5, 0.56], [0.52, 0.62], [0.05, 0.66], [-0.6, 0.2], [0.62, 0.24], [0, 0.16], [0.3, 0.5], [-0.3, 0.38]],
    wide: [[-0.8, 0.44], [0.8, 0.42], [-0.5, 0.2], [0.54, 0.22], [-0.62, 0.5], [0.66, 0.5], [0, 0.2], [0.04, 0.5]],
};
const OPENER = { tall: 0.6, wide: 0.52 };
/** With less motion there's one painted sky, all of it open: a great flower, a willow, a ring and a small flower, each its own size and clear of the next; the first of them for a small share. */
const PAINTED = {
    tall: [{ x: 0.12, y: 0.4, wide: 1.12, drops: 24, hand: 0 }, { x: -0.5, y: 0.79, wide: 0.8, drops: 20, hand: 1 }, { x: 0.52, y: 0.84, wide: 0.6, drops: 16, hand: 0.4 }, { x: -0.62, y: 0.06, wide: 0.5, drops: 14, hand: 0 }],
    wide: [{ x: 0.06, y: 0.5, wide: 1.35, drops: 26, hand: 0 }, { x: -0.58, y: 0.66, wide: 0.95, drops: 20, hand: 1 }, { x: 0.68, y: 0.34, wide: 0.8, drops: 18, hand: 0.4 }, { x: -0.42, y: 0.16, wide: 0.55, drops: 15, hand: 0 }],
};

export function finale(scene, U, { kind, phone, still, roll, keep }) {
    const quiet = kind === 'stars';
    const falling = quiet ? meteors(scene, U, { phone, roll, keep, still, over: 6 }) : null;
    const card = keep(new THREE.PlaneGeometry(2, 2));
    const geometry = keep(new THREE.InstancedBufferGeometry());
    geometry.setAttribute('position', card.attributes.position);
    geometry.setIndex(card.index);
    // Its place and size in the picture's own half-heights; when it opens, its seed, how many drops, its kind (0 a flower, 0.4 a ring, 0.3 one that was a ring you caught, 1 a willow, 2 a soft star).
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
attribute vec3 aAt, aWet, aWet2; attribute vec4 aOwn; uniform float uT, uStill; uniform vec3 uCenter, uRight, uUp;
varying vec2 vP; varying float vAge; varying vec4 vOwn; varying vec3 vWet, vWet2, vWay;
void main() {
    vP = vec2(position.x * 1.05, position.y < 0.0 ? -1.9 : 1.0); vOwn = aOwn; vWet = aWet; vWet2 = aWet2; // taller below: the drops sink
    vAge = uT - aOwn.x;
    vec2 p = aAt.xy + vP * aAt.z;
    float stays = step(1.5, aOwn.w);
    vec3 at = uCenter + uRight * p.x + uUp * p.y; vWay = at - cameraPosition;
    gl_Position = vAge > (aOwn.w > 0.35 || aOwn.w < 0.25 ? -0.9 : 0.0) && (vAge < (abs(aOwn.w - 0.3) < 0.05 && uStill < 0.5 ? 1.2 : 4.2) || stays > 0.5) && (vAge > 0.0 || stays < 0.5) ? projectionMatrix * viewMatrix * vec4(at, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`,
        fragmentShader: /* glsl */ `
precision highp float;
uniform sampler2D uNoise; uniform float uDawn, uStill, uMoonDisc, uMoonlit; uniform vec3 uMoon;
varying vec2 vP; varying float vAge; varying vec4 vOwn; varying vec3 vWet, vWet2, vWay;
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
    float mine = step(0.25, vOwn.w) * step(vOwn.w, 0.35) * (1.0 - uStill); // a ring you caught: quickly open, and gone before the next comes near
    float life = mix(mix(2.7, 3.7, step(0.5, vOwn.w)), 1.15, mine);
    vec4 grain = texture2D(uNoise, vP * 0.31 + vOwn.y);
    vec2 paint = vec2(0.0); float glow = 0.0, star = 0.0; vec2 p = vP;
    if (vOwn.w > 1.5) {
        // A ring that has closed to a point of light: it opens wide for a moment, and is a soft star, its color run a little way into the wet sky. Behind the moon, never on it.
        float r = length(p + (grain.rg - 0.5) * 0.07), age = uStill > 0.5 ? 9.0 : vAge;
        float up = smoothstep(0.0, 0.22, age), wide = exp(-age * 2.1);
        float clear = mix(1.0, smoothstep(0.034, 0.06, length(normalize(vWay) - uMoon) / uMoonDisc), uMoonlit);
        float twinkle = uStill > 0.5 ? 1.0 : 0.86 + 0.14 * sin(vAge * (0.9 + vOwn.y) + vOwn.y * 30.0);
        star = exp(-r * r * 190.0) * up * clear * twinkle;
        paint = vec2(star, 0.0);
        glow = (exp(-r * r * mix(22.0, 6.0, wide)) * (0.5 + 1.1 * wide) + exp(-r * 5.0) * 0.55) * (0.7 + 0.6 * grain.g) * up * clear * twinkle * (1.0 - smoothstep(0.7, 1.0, r));
    } else if (vAge < 0.0) {
        // Going up: a stroke of light that thins to nothing under it.
        float k = 1.0 + vAge / 0.9;
        float head = mix(-1.0, 0.0, 1.0 - (1.0 - k) * (1.0 - k));
        float x = p.x + sin(p.y * 5.0 + vOwn.y * 9.0) * 0.012;
        float below = head - p.y;
        paint.x = (1.0 - smoothstep(0.004, 0.017, abs(x))) * step(0.0, below) * exp(-below * 5.0) * smoothstep(0.0, 0.15, k) * (0.65 + 0.35 * grain.b);
        paint.y = paint.x;
    } else {
        float age = uStill > 0.5 ? mix(0.8, 1.3, step(0.5, vOwn.w)) : vAge; // (a willow long enough open to hang)
        float out1 = 1.0 - exp(-age * mix(mix(3.0, 2.0, step(0.5, vOwn.w)), 6.5, mine));
        p.y += (0.045 + 0.10 * step(0.5, vOwn.w)) * age * age;
        p += (grain.rg - 0.5) * 0.035 * out1; // wet edges
        // Three hands: a full flower; a willow, its long wet strands running down; a ring with a small heart.
        float willow = step(0.5, vOwn.w), ring = step(0.25, vOwn.w) * (1.0 - willow), caught = ring * step(vOwn.w, 0.35);
        p.x *= 1.0 + willow * 0.1 * age;
        vec2 a = drops(p, vOwn.z, 0.74 * out1, 0.0, 0.0, mix(1.0, 0.72, willow));
        vec2 b = drops(p, floor(vOwn.z * 0.7), 0.5 * out1, 0.37, 31.0, 0.85) * (1.0 - ring);
        vec2 c = drops(p, floor(vOwn.z * 0.45), mix(0.27, 0.2, ring) * out1, 0.71, 57.0, mix(0.7, 1.25, ring)) * (1.0 - caught);
        // One you caught opens as the ring it was, its stroke going out into drops.
        float loop = (length(p) - 0.52 * out1) / 0.045;
        b += caught * vec2(exp(-loop * loop) * 0.9, 0.35) * (1.0 - mine * smoothstep(0.16, 0.46, age)) * step(length(p), 0.95);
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
        paint *= keepOn; glow *= (1.0 - gone) * (1.0 - gone) * (1.0 - 0.5 * mine);
    }
    float fade = 1.0 - smoothstep(0.02, 0.2, uDawn);
    float cover = clamp(paint.x * (0.8 + 0.2 * grain.b), 0.0, 1.0);
    if ((cover + glow) * fade < 0.006) discard;
    vec3 color = mix(vWet, vWet2, smoothstep(0.36, 0.64, grain.r + (length(vP) - 0.4) * 0.5));
    // Fresh paint is nearly paper-white in its middle.
    color = mix(color, vec3(1.0, 0.97, 0.88), paint.y * 0.55 * (1.0 - smoothstep(0.3, 1.8, vAge)));
    color = mix(color, vec3(1.0, 0.97, 0.88), star * 0.85);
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
    let starts = 0;
    let opened = [];
    const lit = new THREE.Color();
    return {
        begin({ rings = [], share, whole = share, seconds, center, right, up, tall, aspect }) {
            falling?.last(greatest(whole));
            const places = PLACES[aspect < 1 ? 'tall' : 'wide'];
            const first = Math.floor(roll() * places.length);
            const size = aspect < 1 ? 0.36 : 0.5;
            // The great ones after them, and the last over the middle of it all.
            const painted = (much) => PAINTED[aspect < 1 ? 'tall' : 'wide'].slice(0, Math.max(1, Math.round(much * 4))).map(({ x, y, wide, drops, hand }, i) => ({
                at: 0, px: x * aspect, py: y, r: size * wide, paints: PAINTS[(first + i) % PAINTS.length], drops, hand, bright: i ? 0.7 : 1, flash: 0,
            }));
            const great = quiet ? [] : still ? painted(share) : programme(share, seconds).map((shot, i, all) => {
                const last = i === all.length - 1;
                const [x, y] = last ? [0, 0.46] : i ? places[(first + i * 3) % places.length] : [0, OPENER[aspect < 1 ? 'tall' : 'wide']];
                const wide = last ? (aspect < 1 ? 1.75 : 1.55) * greatest(whole) : shot.big ? 1.3 : 0.86 + roll() * 0.24;
                return { at: shot.at, px: last ? x : (x + (roll() - 0.5) * 0.16) * aspect, py: last ? y : y + (roll() - 0.5) * 0.1, r: size * wide, paints: last ? PAINTS[0] : PAINTS[(first + i) % PAINTS.length], drops: last ? 26 : 15 + Math.floor(roll() * 9), hand: last ? 0 : i % 4 === 2 ? 1 : i % 3 === 1 ? 0.4 : 0, bright: last ? 1.7 : shot.big ? 1.25 : 0.9, flash: last ? 0.16 : 0.1 };
            });
            const own_ = (still && !quiet ? [] : rings).slice(0, MOST - great.length).map((ring) => ({ ...ring, drops: ring.big ? 18 : 12 + Math.floor(roll() * 4), hand: quiet ? 2 : 0.3, bright: quiet ? 0.5 * ring.size : ring.big ? 0.9 : 0.55, flash: 0.02 }));
            const shots = [...own_, ...great];
            shots.forEach((shot, i) => {
                at.setXYZ(i, shot.px, shot.py, shot.r);
                own.setXYZW(i, still ? 0 : shot.at, roll(), shot.drops, shot.hand);
                const [a, b] = shot.paints.map(pigment);
                if (quiet) for (const ink of [a, b]) ink.lerp(WARM, 0.55); // starlight, with a breath of its phrase's color
                wet.setXYZ(i, a.r, a.g, a.b);
                wet2.setXYZ(i, b.r, b.g, b.b);
            });
            for (const data of [at, own, wet, wet2]) data.needsUpdate = true;
            geometry.instanceCount = shots.length;
            u.uCenter.value.copy(center);
            u.uRight.value.copy(right).multiplyScalar(tall);
            u.uUp.value.copy(up).multiplyScalar(tall);
            ends = seconds + (quiet ? 9 : 1);
            starts = Math.min(0, ...shots.map((shot) => shot.at)) - 0.9;
            opened = shots.map(({ at: when, px, bright, flash, paints }) => ({ at: when, paint: pigment(paints[0]), x: center.x + right.x * px * tall, z: center.z + right.z * px * tall, big: bright, flash }));
        },
        update(t) {
            if (falling) {
                falling.mesh.visible = !still && t >= 0 && t < 9;
                falling.u.uT.value = t;
            }
            mesh.visible = opened.length > 0 && (still || t > starts) && t < ends;
            if (ends > 0 && t < ends + 1) {
                U.uFlash.value.setScalar(0);
                if (!still && !quiet) for (const one of opened) if (t > one.at) U.uFlash.value.add(lit.copy(one.paint).multiplyScalar(one.flash * Math.min(1, (t - one.at) * 5) * Math.exp((one.at - t) * 1.8)));
            }
            // On the water, each in its own color: a lane under the three brightest, up with the burst and slowly out after it.
            const dark = mesh.visible ? Math.max(0, 1 - U.uDawn.value * 5) : 0;
            const light = (one) => (still || quiet ? (quiet ? one.big : 0.45) * (still ? 1 : Math.min(1, Math.max(0, (t - one.at) * 2))) : t > one.at ? one.big * Math.min(1, (t - one.at) * 6) * Math.exp((one.at - t) * 0.95) : 0);
            const bright = opened.map((one) => [one, light(one)]).sort((a, b) => b[1] - a[1]);
            U.uBurst.value.forEach((lane, i) => {
                const [one, much] = bright[i] ?? [null, 0];
                const on = Math.max(0, much - 0.05) * dark;
                lane.set(one?.x ?? 0, one?.z ?? 0, on, 0);
                if (one) U.uBurstInk.value[i].copy(one.paint);
            });
            u.uT.value = still ? 1 : t; // reduced motion: a painted sky with every ring in it, all open, till the light comes
        },
    };
}
