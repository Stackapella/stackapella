// Rare clouds (rare-sky.js says when and how rare): silver silk high in a summer dusk, and an afternoon cloud that for a few seconds is something else.

import * as THREE from 'three';
import { between, ease, lent, moonless, sheet, wholly } from './rare-sky-paint.js';

/** Clouds so high the sun still has them long after it's gone from everything else: silver-blue ripples, drawn as silk is, moving as slowly as breath. */
export function silk(kit) {
    const { U, phone, sunset, roll, whole } = kit;
    U.uMoonDisc.value = 0.02; // no moon in it: the last light is all theirs
    if (whole) moonless(U);
    const page = sheet(kit, {
        wide: phone ? 640 : 1152, high: phone ? 384 : 448, half: [phone ? 0.36 : 0.75, 0.16], uniforms: { uOwn: { value: roll() }, uCame: { value: 0 } },
        glsl: /* glsl */ `
uniform float uOwn, uCame;
vec4 paint(vec2 p) {
    float el = p.y + 0.15, s = 1.0 / (max(el, 0.0) + 0.115); // a ceiling, seen from under it
    float t = uStill > 0.5 ? 0.0 : uT;
    vec2 q = vec2(p.x * s, s);
    vec2 w = nz(q * vec2(0.11, 0.075) + uOwn + vec2(t * 0.0016, 0.0)).rg - 0.5, w2 = nz(q * vec2(0.31, 0.21) + uOwn * 3.0).gr - 0.5;
    // Broad folds that lean across the way, and fine ripples that cross them, only where the cloud is thickest.
    float fold = q.y * 3.1 + q.x * 0.9 + w.x * 10.0 + w2.x * 3.0 + t * 0.07;
    float a = pow(0.5 + 0.5 * sin(fold), 2.2);
    float b = pow(0.5 + 0.5 * sin(fold * 0.47 + 2.0 + w.y * 6.0 - q.x * 3.1), 3.0);
    float fine = 0.5 + 0.5 * sin(q.x * 58.0 - q.y * 21.0 + w.y * 30.0 + w2.y * 14.0 - t * 0.2);
    fine = mix(0.5, fine, 0.75 * smoothstep(0.35, 0.65, nz(q * vec2(0.5, 0.4) + 0.7).r));
    float veil = smoothstep(0.30, 0.78, nz(q * vec2(0.085, 0.10) + uOwn * 2.0 + 0.2).r * 0.7 + nz(q * vec2(0.23, 0.29) + 0.6).g * 0.3 + 0.24);
    float silk_ = veil * (0.17 + 0.66 * a * mix(0.66, 1.16, fine) + 0.38 * b * mix(0.74, 1.12, fine));
    // It comes in from the middle, thread by thread.
    silk_ *= smoothstep(0.0, 0.5, uCame * 1.9 - 0.5 * nz(q * vec2(0.12, 0.5)).g - 0.35 * abs(p.x) / uHalf.x);
    silk_ *= smoothstep(0.0, 0.07, el) * (1.0 - smoothstep(0.17, 0.30, el)) * (1.0 - smoothstep(0.55, 0.98, abs(p.x) / uHalf.x));
    vec3 ink = mix(vec3(0.30, 0.62, 0.95), vec3(0.84, 0.97, 1.0), smoothstep(0.15, 0.85, silk_));
    ink = mix(vec3(1.0, 0.86, 0.62), ink, smoothstep(0.015, 0.09, el + 0.02 * a));
    float k = clamp(silk_, 0.0, 1.0) * 0.94 * grain(p * 1.4);
    return vec4(ink * k, k * 0.82);
}`,
    });
    const az = Math.atan(sunset) * 0.5;
    let n = 0;
    let own = null;
    return lent(U, {
        things: [],
        run(t, now, camera, plane, dt, on) {
            page.u.uT.value = t;
            page.u.uCame.value = between(-2, 1.6, t);
            U.uClouds.value -= 0.2 * between(-2, 0, t) * (1 - between(4.2, 7, t)); // the low clouds stand back for it
            if (n++ % 2 === 0) page.wash();
            own ??= wholly(kit, camera, now, t, { from: -1, to: 6 })?.middle ?? az;
            page.lay(own, camera.aspect < 1 ? 0.215 : 0.2, on * between(-2, -0.4, t) * (1 - between(4.2, 7, t)), { size: 1.12 });
        },
    });
}

/** Heads of cloud strung close from one to the next, `[across, up, how big]` each. */
const strung = (...at) => at.slice(1).flatMap(([x, y, r], i) => {
    const [a, b, s] = at[i];
    const n = Math.max(1, Math.round(Math.hypot(x - a, y - b) / (0.55 * Math.min(r, s))));
    return Array.from({ length: n }, (_, k) => { const f = (k + 1) / n; return [a + (x - a) * f, b + (y - b) * f, s + (r - s) * f]; });
});
// What an afternoon cloud may turn into, facing right. Nothing in the game ever says what they are.
const SHAPES = {
    // Its back a long hill, its head blunt, its flukes up behind, and a breath of it over the top.
    whale: [[0.50, -0.02, 0.23], [0.30, 0.02, 0.29], [0.08, 0.02, 0.29], [-0.14, -0.01, 0.24], [0.42, -0.12, 0.18], [0.16, -0.13, 0.18], ...strung([-0.14, -0.01, 0.24], [-0.40, -0.03, 0.15], [-0.62, 0.07, 0.085], [-0.74, 0.20, 0.065]), ...strung([-0.74, 0.20, 0.065], [-0.93, 0.31, 0.055]), ...strung([-0.74, 0.20, 0.065], [-0.60, 0.36, 0.055]), ...strung([0.12, -0.20, 0.08], [0.00, -0.35, 0.05]), ...strung([0.36, 0.36, 0.028], [0.36, 0.47, 0.045]), [0.27, 0.52, 0.05], [0.45, 0.53, 0.05]],
    // Curled up, its chin on its paws and its tail round to its nose.
    cat: [[-0.10, 0.02, 0.33], [-0.32, -0.05, 0.27], [0.12, -0.02, 0.28], [-0.14, 0.13, 0.26], [0.44, -0.04, 0.19], [0.36, 0.0, 0.17], [0.54, -0.08, 0.14], ...strung([0.33, 0.10, 0.06], [0.30, 0.215, 0.028]), ...strung([0.50, 0.11, 0.06], [0.535, 0.215, 0.028]), ...strung([-0.54, -0.12, 0.13], [-0.50, -0.27, 0.085], [-0.20, -0.33, 0.08], [0.14, -0.325, 0.07], [0.36, -0.28, 0.055])],
    // Sitting up, its ears laid a little back.
    hare: [[-0.22, -0.16, 0.27], [-0.08, -0.06, 0.24], [-0.30, -0.02, 0.21], [0.06, 0.06, 0.18], [0.20, 0.22, 0.155], [0.31, 0.20, 0.115], [0.39, 0.17, 0.07], ...strung([0.16, 0.34, 0.075], [0.02, 0.52, 0.075], [-0.10, 0.66, 0.045]), ...strung([0.24, 0.35, 0.07], [0.18, 0.56, 0.07], [0.11, 0.72, 0.04]), [-0.52, -0.22, 0.10], ...strung([0.12, -0.12, 0.12], [0.15, -0.34, 0.07]), [-0.05, -0.34, 0.09], [-0.30, -0.34, 0.10]],
    // On still water, its neck in an S.
    swan: [[-0.18, -0.14, 0.24], [-0.38, -0.08, 0.19], [0.04, -0.16, 0.22], [-0.24, 0.04, 0.19], [-0.50, 0.06, 0.12], [-0.60, 0.15, 0.07], [0.20, -0.14, 0.16], ...strung([0.22, -0.08, 0.125], [0.36, 0.06, 0.085], [0.32, 0.24, 0.07], [0.27, 0.38, 0.068], [0.34, 0.50, 0.075], [0.45, 0.49, 0.06], [0.56, 0.44, 0.028])],
};

/** One cloud of a fair afternoon drifts by, and as the phrase begins its heads happen to lie just so: a whale, a cat asleep, a hare. Then it's a cloud again. */
export function shape(kit) {
    const { U, phone, sunSide, roll, whole } = kit;
    const names = Object.keys(SHAPES);
    const own = SHAPES[names[Math.floor(roll() * names.length)]];
    // The cloud it was before and the one it is after: the same heads, heaped as any cloud's are.
    const any = (k) => own.map(([x, y, r], i) => {
        const a = roll() * 6.28;
        const d = 0.13 + 0.22 * roll();
        return new THREE.Vector3(x * (0.85 + 0.3 * k) + Math.cos(a) * d + 0.06 * k, Math.max(-0.22, y * 0.35 - 0.08 + Math.abs(Math.sin(a)) * d * 0.9), r * (0.75 + 0.25 * roll()) + 0.045 + 0.01 * (i % 3));
    });
    const before = any(-0.4);
    const after = any(1);
    const balls = own.map(([x, y, r]) => new THREE.Vector3(x, y, r));
    const page = sheet(kit, {
        wide: phone ? 576 : 768, high: phone ? 512 : 680, half: [0.18, 0.16], uniforms: { uBalls: { value: balls.map((b) => b.clone()) }, uFlip: { value: roll() < 0.5 ? -1 : 1 } },
        glsl: /* glsl */ `
uniform vec3 uBalls[${own.length}]; uniform float uFlip;
const float SHOWN = ${whole ? '1.0' : '0.0'}; // on a pale sky a white cloud is lost: it has a deeper shade under it, and the sky's own blue a little deeper round it
vec4 paint(vec2 p) {
    vec2 q = p / 0.150; q.x *= uFlip;
    vec4 w = nz(p * 2.6 + uT * 0.0015), f = nz(p * 8.5 + 0.2);
    vec4 g = nz(p * 4.6 + 0.6 - uT * 0.002);
    q += (w.rg - 0.5) * 0.15 + (g.rg - 0.5) * 0.10 + (f.gr - 0.5) * 0.045;
    float top = -9.0, cover = 0.0, thick = 0.0, off = 9.0; vec3 n = vec3(0.0, 0.0, 1.0);
    for (int i = 0; i < ${own.length}; i++) {
        vec3 b = uBalls[i]; float r = b.z * (1.04 + (f.a - 0.45) * 0.22);
        vec2 d = q - b.xy; float k = dot(d, d) / (r * r); off = min(off, length(d) - r);
        cover = max(cover, 1.0 - smoothstep(0.42, 1.5, k + (f.b - 0.5) * 0.42 + (g.b - 0.5) * 0.5));
        if (k < 1.0) { float z = r * sqrt(1.0 - k); thick += z; float m = smoothstep(top - 0.05, top + 0.05, z); n = mix(n, vec3(d / r, sqrt(1.0 - k)), m); top = max(top, z); }
    }
    n = normalize(n + vec3((f.r - 0.5) * 0.45, (f.g - 0.5) * 0.45, 0.0)); n.x *= uFlip;
    // The day's own light, from above and the sun's side.
    vec3 l = normalize(vec3(sign(uSun.x) * 0.55, 0.85, 0.42));
    float tone = smoothstep(-0.25, 0.75, dot(n, l) + 0.18 * q.y - SHOWN * 0.42 * smoothstep(0.12, -0.32, q.y + (w.a - 0.5) * 0.2));
    vec3 shade = mix(mix(uCloudShade, uHigh, 0.18), uCloudShade * vec3(0.70, 0.76, 0.94), 0.8 * SHOWN), lit = mix(uCloudLit, vec3(1.0, 0.99, 0.95), 0.4);
    // Three washes: paper, a middle blue-gray, and the deep of its underside, each with its edge.
    float two = 0.5 * smoothstep(0.30, 0.40, tone + (w.b - 0.5) * 0.16) + 0.5 * smoothstep(0.60, 0.72, tone + (w.b - 0.5) * 0.16);
    vec3 c = mix(shade, lit, mix(tone, two, 0.35));
    c = mix(c, shade * 0.92, smoothstep(0.35, 0.9, thick) * (1.0 - tone) * 0.45);
    c = mix(c, vec3(1.0, 0.995, 0.97), cover * (1.0 - cover) * 2.4 * tone);
    // Worn thin here and there, with the sky through it.
    float a = cover * mix(1.0, smoothstep(0.22, 0.58, g.a * 0.6 + w.a * 0.4), 0.45 - 0.25 * SHOWN) * (0.82 + 0.16 * smoothstep(0.1, 0.5, thick));
    float round_ = SHOWN * 0.40 * (1.0 - smoothstep(-0.05, 0.42, off + (g.r - 0.5) * 0.25)) * (0.75 + 0.5 * w.r) * (1.0 - a);
    return vec4(c * a + mix(uHigh, uTop, 0.6) * vec3(0.88, 0.93, 1.0) * round_, a + round_);
}`,
    });
    const side = -sunSide;
    let n = 0;
    let stands = null;
    return lent(U, {
        things: [],
        run(t, now, camera, plane, dt, on) {
            const tall = camera.aspect < 1;
            // It's only ever nearly there, for a breath or two, and then the wind has it.
            const k = 0.9 * ease((t + 2.8) / 2.8);
            const gone = ease((t - 1.4) / 3.6);
            page.u.uBalls.value.forEach((b, i) => b.copy(before[i]).lerp(balls[i], k).lerp(after[i], gone));
            page.u.uBalls.value.forEach((b) => { b.x *= 1 + 0.3 * gone; });
            page.u.uT.value = t;
            if (n++ % 2 === 0) page.wash();
            stands ??= wholly(kit, camera, now, t, { from: -2, to: 6, half: 0.16 })?.x ?? (whole ? sunSide * 0.34 : side * (tall ? 0.075 : 0.2)); // on a wide one it's on the sun's side from then on: the showers are on the other, and it was lost in them
            page.lay(stands + side * 0.005 * t, tall ? 0.25 : 0.215, on * between(-4, -2.4, t) * (1 - between(4.6, 6.8, t)), { size: tall ? 1 : 1.15 });
        },
    });
}
