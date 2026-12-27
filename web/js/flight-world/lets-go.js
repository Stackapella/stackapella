// The ring lets go (Hillel, 2026-12-27, of a long "me" that ended in nothing: "it kind of expect after that to see a really big final finale"). A held last note's gold has gathered round the plane for as long
// as it was sung (flight-held.js); as the note ends it goes outward from there past the picture's edges, in half a second: one broad wash of wet gold, broken where the brush was dry, that thins as it goes. It's
// paint and never a wave: no line all the way round, nothing inside it. What it crosses catches gold for a moment and dries (paper.js, uGild), the water last; its light opens in the far sky after it
// (line-lights.js, which has the one clock for all of it). In the last second before, the land goes a touch cooler, so the gold is the brightest thing there is.
//
// The song's own last note, held, is the greatest of them (Hillel, 2026-12-27: "at the end I expect a finale after the last 'see'"; `grand`): broader and slower, with a bloom behind it, and a light goes out
// with it over the whole valley. It stays, low and gold, on the land, the water and round the plane until the first ring has gone up out of it. A quiet song's
// (`quiet`) is one wash, paler and slower still, and its light a candle's.
//
//   const ring = ringLetsGo(scene, U, { keep })
//   ring.show({ cool, since, much, grand, quiet, stays, at, radius, heart, others, camera, seed })     `stays`: how much of the song's last one's light is still there, 1 to 0; `cool` 0 to 1; `since` seconds from the letting go, or null before it; `at` and `radius`: the ring's own, where the plane is; `heart`: where the plane is now; `others`: where those beside it are
//   ring.hide()
//   flownAt(since, flies)                                          pure: how far out it is, 0 at the plane to 1 past the edges, `flies` seconds from the letting go

import * as THREE from 'three';
import { OVER } from './paint.js';

const OTHERS = 3; // planes that can be beside the singer's (flight-beside.js)
export const FLIES = 0.5; // seconds from the plane to past the picture's edges
export const DRIED = 0.6; // and after so long nothing of it is left in front
export const GRAND = 0.8; // the song's last one
const QUIET = 1.05; // and a quiet song's
const [LEAVES, EASED] = [1.4, 1.3]; // a little slower as it leaves, and easing off as it's gone
const DRAWN = 0.95; // of the ring's own size: drawn in tight before it goes
const WATER = 1.5; // seconds the last gold on the water takes

/** What the paper reads of it (paper.js): where it goes from, how far it is, and since when (under 0: never); how far it goes, the picture's shape and the ring's own size; and what it goes from, and how much of it there is. */
export function gildUniforms(U) {
    U.uGild ??= { value: new THREE.Vector4(0, 0, 0, -1) };
    U.uGildTo ??= { value: new THREE.Vector3(1, 1, 0.1) };
    U.uGildFrom ??= { value: new THREE.Vector4(0, 0, FLIES, 0) }; // and the seconds it takes to fly, and how much of a valley's light goes with it
}

const clamp = (v) => Math.min(1, Math.max(0, v));

export const flownAt = (since, flies = FLIES) => 1 - (1 - clamp(since / flies) ** LEAVES) ** EASED;
/** The other way round, for the paper: the share of its time it takes to come so far. */
export const FLOWN = /* glsl */ `float flownBy(float k) { return pow(1.0 - pow(1.0 - k, ${(1 / EASED).toFixed(5)}), ${(1 / LEAVES).toFixed(5)}); }`;

export function ringLetsGo(scene, U, { keep, snow = false }) {
    gildUniforms(U);
    const uniforms = { ...U, uCool: { value: 0 }, uGone: { value: 0 }, uMuch: { value: 0 }, uSeed: { value: 0 }, uFat: { value: 1 }, uMost: { value: 1 }, uGrand: { value: 0 }, uPale: { value: 0 }, uSnowy: { value: snow ? 0.7 : 0 }, uHeart: { value: new THREE.Vector4() }, uOthers: { value: Array.from({ length: OTHERS }, () => new THREE.Vector3()) } };
    const mesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(2, 2)), keep(new THREE.ShaderMaterial({
        ...OVER, depthTest: false, blendSrc: THREE.OneFactor, uniforms,
        vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
        fragmentShader: /* glsl */ `varying vec2 vUv; uniform sampler2D uNoise; uniform vec4 uGild; uniform vec3 uGildTo, uOthers[${OTHERS}]; uniform vec4 uHeart; uniform float uCool, uGone, uMuch, uSeed, uFat, uMost, uGrand, uPale, uSnowy, uNight, uDusk;
vec4 nz(vec2 p) { return texture2D(uNoise, p); }
float some(float n) { return fract(sin(n * 91.7 + uSeed * 47.3) * 4375.85); }
void main() {
    vec2 p = (vUv - uGild.xy) * vec2(uGildTo.y, 1.0);
    float r = length(p);
    vec2 way = p / max(r, 0.0001);
    float cool = uCool * smoothstep(uGildTo.z * 1.1, uGildTo.z * 3.4, r) * (0.85 + 0.3 * nz(p * 0.5 + 0.13).b);
    float ink = 0.0, light = 0.0, rim = 0.0, glows = 0.0;
    if (uMuch > 0.0) {
        // One broad wash, the hold's own paint: laid all the way round but where the brush was dry. Its paint goes out with it and never lies still for it to run over, so it's all said round it (way) and across it (x).
        vec4 slow = nz(way * 0.09 + uSeed), some_ = nz(way * 0.21 + uSeed * 3.1);
        float far = uGild.z * (1.0 + (0.42 * (slow.r - 0.5) + 0.10 * (some_.g - 0.5)) * smoothstep(0.0, 0.45, uGone) * (uGildTo.y > 1.0 ? 0.3 : 1.0)); // further one way than another; but over a wide picture only a little, or what's left of it stands there as a post
        float wide = mix(0.040, 0.017, smoothstep(0.0, 0.85, uGone)) * uFat * (0.55 + 0.9 * some_.r);
        float x = (r - far) / wide;
        if (abs(x) < 2.2) {
            float turn = atan(p.y, p.x), bare = 0.0, frays = 0.0, rough = mix(0.35, 1.0, smoothstep(0.02, 0.45, uGone)); // round and wet as it leaves, torn as it's drawn out: never like a flame
            float across = nz(vec2(x * 0.16 + uSeed, slow.g * 0.6)).g - 0.5;
            for (int i = 0; i < 3; i++) {
                float n = float(i), off = turn - (n + 0.62 * (some(n) - 0.5)) * 2.0944 - uSeed * 6.28318;
                off = abs(off - 6.28318 * floor(off / 6.28318 + 0.5)) + across * 0.34 * rough;
                float gap = (0.07 + 0.16 * some(n + 20.0)) * (0.6 + 1.0 * uGone) * (2.1 - 1.1 * uMost) * (uGildTo.y > 1.0 ? 1.0 + 0.7 * uGone : 1.0) * (i == 2 ? smoothstep(0.1, 0.5, uGone) : 1.0);
                bare = max(bare, 1.0 - smoothstep(gap * 0.75, gap * 1.25 + 0.05, off));
                frays = max(frays, 1.0 - smoothstep(gap, gap + 0.55, off)); // the brush goes dry on the way to it
            }
            float opens = smoothstep(0.03, 0.24, uGone); // whole as it leaves: it breaks as it's drawn out
            bare *= opens; frays *= opens;
            vec4 torn = nz(way * 0.62 + vec2(x * 0.018, uSeed)), fine = nz(way * 1.7 + vec2(uSeed, x * 0.05));
            float edge = abs(x) + ((torn.r - 0.5) * 0.75 + (fine.g - 0.5) * 0.34) * rough + (x > 0.0 ? 0.0 : 0.12 * (torn.g - 0.5));
            float pool = nz(way * 0.36 + vec2(uSeed * 2.0, x * 0.035)).r * 0.62 + torn.g * 0.38; // where it's thick, and where it has run thin
            float hair = nz(way * 0.45 + way * x * 0.055 + uSeed * 1.7).r * 0.30 + nz(vec2(x * 0.34 + uSeed, slow.r * 0.25)).g * 0.70;
            float body = x > 0.0 ? 1.0 - smoothstep(0.80, 1.04, edge) : 1.0 - smoothstep(0.35, 1.25, edge); // its front wet, and soft behind
            float film = 0.42 + 0.52 * smoothstep(0.25, 0.75, pool) - 0.22 * smoothstep(0.2, 0.9, uGone) * (1.0 - pool);
            ink = body * film * (1.0 - bare) * mix(1.0, smoothstep(0.28, 0.66, hair + 0.25 * (1.0 - frays)), frays * 0.9);
            light = (1.0 - smoothstep(-0.55, 0.35, x)) * 0.75 + 0.35 * smoothstep(0.55, 0.85, pool);
            rim = x > 0.0 ? smoothstep(0.50, 0.92, edge) * (0.45 + 0.55 * smoothstep(0.35, 0.65, fine.r)) : 0.0;
        }
        if (uGrand > 0.5) {
            // The song's last has a second behind it, with no edge of its own: a bloom, gone before it could thin to a line.
            float soft = (r - mix(uGildTo.z, uGild.z, 0.6)) / max(uGild.z * 0.34, 0.02);
            float bloom = exp(-soft * soft) * 0.42 * (0.4 + nz(p * 0.5 + uSeed).r) * (1.0 - smoothstep(0.35, 0.85, uGone)) * (1.0 - ink);
            light = mix(light, 0.7, bloom / max(ink + bloom, 0.001));
            ink += bloom;
        }
        ink *= smoothstep(uGildTo.z * 0.74, uGildTo.z * 0.95, r); // never over the plane
        for (int i = 0; i < ${OTHERS}; i++) if (uOthers[i].z > 0.0) ink *= smoothstep(uOthers[i].z * 0.7, uOthers[i].z * 1.5, length((vUv - uOthers[i].xy) * vec2(uGildTo.y, 1.0))); // nor over those beside it
        ink *= mix(1.0 - smoothstep(0.30, 0.78, uGone), 1.0, smoothstep(0.35, 0.95, uMost)); // a small one is dry before it's far: never a thin hoop over the sky
        if (uGildTo.y > 1.0) ink *= 1.0 - 0.75 * smoothstep(0.55, 0.92, uGone); // out at a wide picture's sides it's a post either side of the way: it has dried by then
        ink *= uMuch * mix(1.0, 0.72, uGone) * (1.0 - smoothstep(0.93, 1.0, uGone) * 0.6) * (1.0 - 0.42 * uPale);
    }
    // And its heart stays at the plane, for the rings to go up out of.
    if (uHeart.w > 0.0) {
        float near = length((vUv - uHeart.xy) * vec2(uGildTo.y, 1.0)) / uHeart.z;
        glows = uHeart.w * exp(-near * near * 1.6) * (0.6 + 0.7 * nz(p * 0.9 + 0.2).r);
    }
    float dark = clamp(uNight + 0.35 * uDusk, 0.0, 1.0);
    float bright = clamp(1.0 - dark + uSnowy, 0.0, 1.0); // by day and over snow light can't be added, so it's color that's laid on: the held ring's own gold, thicker, wet at its edge
    vec3 gold = mix(mix(vec3(0.99, 0.72, 0.13), vec3(1.0, 0.82, 0.40), dark), vec3(0.99, 0.63, 0.06), bright), cream = mix(vec3(1.0, 0.96, 0.76), vec3(1.0, 0.86, 0.42), bright), deep = mix(mix(vec3(0.76, 0.48, 0.10), vec3(0.86, 0.58, 0.22), uNight), vec3(0.88, 0.47, 0.03), bright);
    vec3 c = mix(gold, cream, clamp(light, 0.0, 0.92) * (1.0 - 0.35 * uGone) * (1.0 - 0.35 * bright));
    ink = 1.0 - pow(1.0 - clamp(ink, 0.0, 1.0), 1.0 + 0.7 * bright);
    c = mix(c, deep, rim * (0.5 + 0.3 * bright)); // its pigment gathers at a wet edge
    c = mix(c, mix(c, vec3(1.0, 0.93, 0.80), 0.5), uPale);
    glows *= 1.0 - ink; // laid over, never added: gold on a blue sky would go pink
    gl_FragColor = vec4((vec3(0.15, 0.18, 0.40) * cool * (1.0 - ink)) * (1.0 - glows) + c * ink + mix(vec3(1.0, 0.80, 0.40), vec3(1.0, 0.86, 0.60), uPale) * glows, 1.0 - (1.0 - cool) * (1.0 - ink) * (1.0 - glows));
}`,
    })));
    mesh.frustumCulled = false;
    mesh.renderOrder = 4.5; // over the clouds you pass, under the rings, the notes and the plane
    mesh.visible = false;
    scene.add(mesh);
    const [middle, top] = [new THREE.Vector3(), new THREE.Vector3()];

    return {
        show({ cool, since, much, grand = false, quiet = false, stays = 1, at, radius, heart = at, others = [], camera, seed }) {
            const flies = !grand ? FLIES : quiet ? QUIET : GRAND;
            const dried = flies * (DRIED / FLIES);
            camera.updateMatrixWorld();
            middle.copy(at).project(camera);
            top.setFromMatrixColumn(camera.matrixWorld, 1).multiplyScalar(radius).add(at).project(camera);
            const [x, y, own] = [middle.x * 0.5 + 0.5, middle.y * 0.5 + 0.5, Math.abs(top.y - middle.y) * 0.5];
            uniforms.uOthers.value.forEach((spot, i) => {
                if (!others[i]) return void (spot.z = 0);
                middle.copy(others[i]).project(camera);
                spot.set(middle.x * 0.5 + 0.5, middle.y * 0.5 + 0.5, own);
            });
            const from = own * DRAWN;
            const wide = camera.aspect;
            const edges = Math.hypot(Math.max(x, 1 - x) * wide, Math.max(y, 1 - y)) + 0.16;
            const gone = since === null ? 0 : flownAt(since, flies);
            U.uGild.value.set(x, y, from + (edges - from) * gone, since === null || (grand ? stays <= 0 : since > WATER + FLIES) ? -1 : since);
            U.uGildTo.value.set(edges, wide, own);
            const there = 1 - (1 - much) ** 3; // a shorter note's dries sooner and is never a faint one
            U.uGildFrom.value.set(from, there, flies, grand ? (quiet ? 0.55 : 1) * there * stays : 0);
            uniforms.uCool.value = cool;
            uniforms.uGone.value = gone;
            uniforms.uMuch.value = since === null || since > dried ? 0 : there * (1 - clamp((since - flies) / (dried - flies)));
            uniforms.uMost.value = there;
            uniforms.uSeed.value = seed;
            uniforms.uGrand.value = grand ? 1 : 0;
            uniforms.uPale.value = quiet ? 1 : 0;
            middle.copy(heart).project(camera);
            const warm = !grand || since === null ? 0 : clamp(since / 0.12) * stays;
            uniforms.uHeart.value.set(middle.x * 0.5 + 0.5, middle.y * 0.5 + 0.5, own * 2.6, warm * there * (quiet ? 0.28 : 0.46));
            uniforms.uFat.value = (0.8 + 0.3 * much) * (grand ? (quiet ? 1.5 : 1.9) : 1) * (wide > 1 ? 1.45 : 1); // a wide picture is a longer way, and thin there it would be a hoop
            mesh.visible = cool > 0.002 || uniforms.uMuch.value > 0 || warm > 0;
        },
        hide() {
            mesh.visible = false;
            U.uGild.value.w = -1;
        },
    };
}
