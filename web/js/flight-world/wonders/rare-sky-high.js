// The high sky by day and at sunset (rare-sky.js says when and how rare): a sun as large as it feels;
// mother-of-pearl; a storm lit from inside, far off; and in winter, columns of colored light standing on the snow.

import * as THREE from 'three';
import { pigment } from '../paint.js';
import { answer, between, clearest, ease, lane, lent, sheet, upOf, wholly } from './rare-sky-paint.js';

const sky = (phone) => (phone ? { wide: 512, high: 432, half: [0.33, 0.28] } : { wide: 1280, high: 512, half: [0.86, 0.32] });

/** Two bars of haze over its lower half, soft all round: the sun's own colors a little deeper, never an edge. */
const HAZE = /* glsl */ `for (int i = 0; i < 2; i++) {
        float k = float(i), h = hash1(vec2(k, uOwn + 0.1));
        float x = (q.x - (h - 0.5) * 0.5 - 0.006 * uT) / (1.25 + 0.25 * k), y = (q.y + 0.16 + 0.36 * k + (nz(vec2(q.x * 0.22 + k, 0.4)).r - 0.5) * 0.08) / (0.085 + 0.025 * k);
        float bar = exp(-y * y) * smoothstep(1.0, 0.25, abs(x)) * (0.44 + 0.12 * k) * (0.75 + 0.5 * nz(vec2(q.x * 0.4 + k * 0.37, q.y)).g);
        c = mix(c, mix(vec3(0.90, 0.46, 0.44), uGlow, 0.25), bar); a = max(a, bar * 0.8);
    }`;

/** Going down, it's as large as it feels: a third of the sky, vermilion at the foot, with thin bars of evening drawn across it. */
export function greatsun(kit) {
    const { U, sunset, range, roll, whole } = kit;
    const page = sheet(kit, {
        wide: 1024, high: 896, half: [0.32, 0.28], uniforms: { uOwn: { value: roll() } },
        glsl: /* glsl */ `
uniform float uOwn;
vec4 paint(vec2 p) {
    float R = 0.150; vec2 q = (p + (nz(p * 2.6).rg - 0.5) * 0.007 + (nz(p * 13.0).rg - 0.5) * 0.0032) / R;
    float r = length(q), low = 0.5 - 0.5 * q.y;
    float lost = smoothstep(0.35, 1.0, low + (nz(p * 2.0 + 0.3).r - 0.5) * 0.3);
    float disc = smoothstep(1.01 + 0.03 * lost, 0.975 - 0.05 * lost, r);
    // Three washes let run into each other, the last still wet: pale gold, orange, vermilion.
    float run_ = low + (nz(p * 1.6 + uOwn).r - 0.5) * 0.34 + (nz(p * 6.0).g - 0.5) * 0.10;
    vec3 c = mix(vec3(1.0, 0.95, 0.70), vec3(1.0, 0.72, 0.34), smoothstep(0.12, 0.52, run_));
    c = mix(c, vec3(0.99, 0.40, 0.27), smoothstep(0.45, 0.92, run_));
    float tooth = nz(p * 17.0).b * 0.6 + nz(p * 37.0 + 0.3).r * 0.4;
    c *= 0.90 + 0.20 * tooth; c = mix(c, vec3(1.0, 0.93, 0.74), smoothstep(0.62, 0.74, tooth) * 0.12);
    c = mix(c, c * vec3(0.95, 0.70, 0.62), smoothstep(0.90, 0.995, r) * 0.55 * (1.0 - lost));
    // Bars of evening cloud over it, each one stroke, fine at its ends and lit along its foot.
    float a = disc;
    float off = max(r - 1.0, 0.0), air = (0.60 * exp(-off * 2.4) + 0.32 * exp(-off * 0.75)) * (1.0 - disc) * smoothstep(1.0, 0.55, length(p / uHalf));
    c = mix(mix(vec3(1.0, 0.55, 0.34), vec3(1.0, 0.80, 0.52), smoothstep(-0.6, 1.0, q.y)) * air, c, disc); a = max(a, air * 0.62);
    ${whole ? HAZE : `for (int i = 0; i < 6; i++) {
        float k = float(i), h = hash1(vec2(k, uOwn + 0.1)), h2 = hash1(vec2(k + 3.0, uOwn));
        vec2 at = vec2((h - 0.5) * 0.9, 0.42 - 0.27 * k + 0.07 * h2); float wide = 0.75 + 0.75 * h2;
        float x = (q.x - at.x - 0.006 * uT) / wide, tall = 0.055 * (0.6 + 0.8 * h) * sqrt(max(0.0, 1.0 - x * x));
        float y = q.y - at.y + (nz(vec2(q.x * 0.35 + k, 0.4)).r - 0.5) * 0.10;
        float bar = smoothstep(tall + 0.012, tall - 0.020, abs(y)) * step(abs(x), 1.0) * smoothstep(0.24, 0.5, nz(vec2(q.x * 0.5 + k * 0.37, y * 2.0)).g + 0.22);
        vec3 ink = mix(mix(uCloudShade, vec3(0.50, 0.26, 0.50), 0.5), vec3(1.0, 0.68, 0.44), smoothstep(0.0, -tall - 0.004, y) * 0.8);
        c = c * (1.0 - bar * 0.90) + ink * bar * 0.90; a = a * (1.0 - bar * 0.90) + bar * 0.90;
    }`}
    return vec4(c, a);
}`,
    });
    const az = Math.atan(sunset) * 0.75;
    const top = range.brink(sunset * 0.75);
    const lit = { light: pigment(0xff9f6a), fill: pigment(0xa06ab8) };
    const ink = pigment(0xff8a58);
    let [place, own] = [null, null];
    return lent(U, {
        things: [],
        run(t, now, camera, plane, dt, on) {
            const tall = camera.aspect < 1;
            const much = on * between(-4, -1.4, t) * (1 - between(5, 8, t));
            page.u.uT.value = t;
            page.soon(12);
            // It's still the sun: it may stand a little to either side of where it was, and never where the picture's edge would cut it.
            const edge = tall ? 0.105 : 0.42;
            const at = (x) => Math.max(-edge, Math.min(edge, x));
            own ??= wholly(kit, camera, now, t, { from: -2, to: 6, half: 0.2 }) ?? {};
            place ??= clearest(kit, camera, now, t, { from: 0, to: 3, own: 0.17 }, (own.size ? [own.x, own.x - 0.03, own.x + 0.03] : [at(az), at(az * 0.5), 0, at(az * 1.4), at(-az * 0.6)]).map((x) => [x, upOf(range.brink(Math.tan(x))) + 0.082]));
            page.lay(place[0], (own.size ? Math.min(place[1], 0.215) : place[1]) - 0.017 * t, much, { size: own.size ?? (tall ? 1 : 1.2), parts: whole ? 0.18 : 0 });
            U.uSunUp.value *= 1 - (whole ? Math.min(1, 3 * much) : much); // gone before the great one is there to be seen: never two suns
            if (whole) U.uMoonlit.value *= 1 - Math.min(1, 3 * much); // nor the moon coming up over its rim
            U.uRays.value *= 1 - 0.7 * much;
            U.uClouds.value *= 1 - 0.55 * much;
            answer(U, 0.6 * much, lit);
            lane(U, camera, place[0], 1.2 * much, ink);
        },
    });
}

/** Ice so fine and so even that the light comes apart in it: a whole sky of mother-of-pearl, for as long as a phrase. */
export function pearl(kit) {
    const { U, phone, sunset, roll } = kit;
    const of = sky(phone);
    const page = sheet(kit, {
        ...of, uniforms: { uCame: { value: 0 }, uOwn: { value: roll() } },
        glsl: /* glsl */ `
uniform float uCame, uOwn;
vec4 paint(vec2 p) {
    float el = p.y + uHalf.y - 0.03; vec2 q = vec2(p.x + 0.25 * el, el * 2.5);
    vec2 w = nz(q * 0.75 + uOwn).rg - 0.5, w2 = nz(q * 2.0 + 0.3).gr - 0.5;
    vec2 e = q + w * 0.24 + w2 * 0.02;
    float shape = nz(e * vec2(0.62, 1.05) + uOwn * 2.0).r * 0.72 + nz(e * vec2(1.7, 2.6) + 0.4).g * 0.28;
    float edge = 0.58 - 0.26 * uCame, cloud = smoothstep(edge, edge + 0.17, shape);
    // How thick it is there decides its color; the bands follow the cloud's own shape as they do in a shell.
    float thick = (shape - edge) * 2.7 + length(p - vec2(atan(uSun.x, -uSun.z), 0.03 - uHalf.y)) * 3.0 + 0.012 * uT;
    vec3 hue = 0.5 + 0.5 * cos(6.28318 * (thick + vec3(0.02, 0.36, 0.66)));
    vec3 c = mix(vec3(1.0, 0.97, 0.94), mix(vec3(0.66), hue, 0.60) + 0.20, 0.72);
    c = mix(c, vec3(1.0, 0.99, 0.95), smoothstep(0.55, 0.9, (shape - edge) * 2.6) * 0.35);
    c *= 0.94 + 0.12 * nz(p * 7.0).b;
    float silk = 0.72 + 0.5 * nz(vec2(e.x * 1.2, e.y * 6.0)).b;
    float a = clamp(cloud * silk * 0.80, 0.0, 0.86) * smoothstep(0.02, 0.10, el) * (1.0 - smoothstep(0.72, 1.0, abs(p.x) / uHalf.x));
    return vec4(min(c, vec3(1.0)) * a, a);
}`,
    });
    const lit = { light: pigment(0xffe0ee), fill: pigment(0x9fb4ee) };
    let middle = null;
    return lent(U, {
        things: [],
        run(t, now, camera, plane, dt, on) {
            const much = on * between(-4, -2, t) * (1 - between(4.6, 7.6, t));
            page.u.uT.value = t;
            page.u.uCame.value = ease((t + 4) / 4.4);
            page.soon(3);
            middle ??= wholly(kit, camera, now, t, { from: -2, to: 5 })?.middle ?? 0;
            page.lay(middle, of.half[1] - 0.03, much);
            U.uClouds.value *= 1 - 0.75 * much;
            answer(U, 0.5 * much, lit);
            lane(U, camera, Math.atan(sunset), 0.3 * much, lit.light);
        },
    });
}

/** A storm so far off there's no sound to it: one great tower with its head spread along the top of the sky, and slow light going about inside, room to room. */
export function tower(kit) {
    const { U, phone, sunSide, range, roll, whole } = kit;
    const heads = [];
    const head = (x, y, r) => heads.push(new THREE.Vector3(x + (roll() - 0.5) * 0.10, y + (roll() - 0.5) * 0.06, r * (0.88 + 0.24 * roll())));
    // From the eighth book it's a broad bank with a level foot, stepping up on one side, its flat top drawn out to the other by the wind: on a stem of any kind it was a tree.
    if (whole) for (const [y, n, from, to, r] of [[-0.6, 6, -1.06, 0.82, 0.31], [-0.28, 5, -0.8, 0.66, 0.33], [0.04, 4, -0.56, 0.6, 0.35], [0.32, 3, -0.34, 0.6, 0.35], [0.54, 5, -0.24, 1.12, 0.29]]) for (let i = 0; i < n; i++) head(from + ((to - from) * i) / (n - 1), y, r);
    else for (let i = 0; i < 5; i++) for (const side of [-1, 0.1, 1]) head(side * (0.34 - 0.035 * i) + 0.05 * i, -0.86 + 0.27 * i, 0.27 - 0.012 * i);
    if (!whole) for (let i = 0; i < 7; i++) head(-0.62 + 0.26 * i, 0.50 + 0.05 * Math.sin(i * 1.7), 0.21 - 0.012 * Math.abs(i - 3));
    const page = sheet(kit, {
        wide: phone ? 512 : 832, high: phone ? 448 : 672, half: [0.33, 0.26], uniforms: { uHeads: { value: heads }, uLamps: { value: [0, 0, 0, 0] } },
        glsl: /* glsl */ `
uniform vec3 uHeads[${heads.length}]; uniform float uLamps[4];
vec4 paint(vec2 p) {
    vec4 n1 = nz(p * 2.4), n2 = nz(p * 7.0 + 0.2), n3 = nz(p * 17.0);
    vec2 q = p / 0.235 + (n1.rg - 0.5) * 0.17 + (n2.gr - 0.5) * 0.17 + (n3.rg - 0.5) * 0.09;
    float cover = 0.0, top = -9.0; vec3 n = vec3(0.0, 0.0, 1.0);
    for (int i = 0; i < ${heads.length}; i++) {
        vec3 b = uHeads[i]; vec2 d = (q - b.xy) / b.z; float k = dot(d, d);
        cover = max(cover, 1.0 - smoothstep(0.48, 1.42, k + (n2.b - 0.5) * 0.5));
        if (k < 1.0) { float z = b.z * sqrt(1.0 - k) + 0.02 * float(i % 3), m = smoothstep(top - 0.09, top + 0.09, z); n = mix(n, vec3(d, sqrt(1.0 - k)), m); top = max(top, z); }
    }
    n = normalize(n + vec3(n2.rg - 0.5, 0.0) * 0.5);
    float tone = smoothstep(-0.35, 0.85, dot(n, normalize(vec3(-0.45, 0.85, 0.35))) + 0.12 * q.y);
    tone = mix(tone, 0.45 * smoothstep(0.26, 0.44, tone + (n1.b - 0.5) * 0.2) + 0.55 * smoothstep(0.58, 0.78, tone + (n1.b - 0.5) * 0.2), 0.35);
    vec3 c = mix(mix(uTop, uHigh, 0.6) * 0.92, mix(uHigh, vec3(0.66, 0.68, 0.92), 0.72), tone * (0.50 + 0.35 * smoothstep(-0.8, 0.7, q.y)));
    // The light in it, seen through the thin of each head and stopped by the thick: rose, then gold where it is.
    for (int i = 0; i < 4; i++) {
        vec2 at = i == 0 ? vec2(${whole ? '-0.30, -0.42' : '-0.05, -0.38'}) : i == 1 ? vec2(0.16, 0.10) : i == 2 ? vec2(-0.36, 0.48) : vec2(0.58, 0.52);
        vec2 f = (q - at) / (i < 2 ? vec2(0.50, 0.42) : vec2(0.60, 0.30));
        float glow = exp(-dot(f, f) * 1.3) * uLamps[i] * (0.50 + 0.75 * n.z);
        c = mix(c, mix(vec3(0.86, 0.52, 0.86), ${whole ? 'vec3(1.0, 0.88, 0.84)' : 'vec3(1.0, 0.90, 0.70)'}, smoothstep(0.30, 0.90, glow)), clamp(glow * ${whole ? '0.8' : '1.05'}, 0.0, 0.95));
    }
    c *= 0.94 + 0.12 * nz(p * 8.0).b;
    float a = cover * ${whole ? 'smoothstep(-0.80, -0.70, p.y / 0.235 + (n1.a - 0.5) * 0.10) * smoothstep(0.74, 0.62, p.y / 0.235 + (n1.r - 0.5) * 0.14)' : 'smoothstep(-1.08, -0.62, q.y + (n1.a - 0.5) * 0.3)'} * (0.80 + 0.17 * smoothstep(0.3, 0.6, n1.a));
    return vec4(c * a, a);
}`,
    });
    const az = -sunSide * 0.05;
    const top = range.brink(az);
    const lit = { light: pigment(0xe8c8f0), fill: pigment(0x6a62bc) };
    const ink = pigment(0xf0cde0);
    const starts = (whole ? [0.4, 2.4, 4.6, 5.4] : [0, 1.3, 2.7, 3.9]).map((at) => at + 0.4 * roll());
    // Slow: each room takes most of a second to fill and longer to empty.
    const lamp = (since) => (since < 0 ? 0 : ease(since / (whole ? 0.5 : 0.8)) * (1 - ease((since - (whole ? 0.5 : 0.8)) / (whole ? 1.1 : 1.9))));
    let own = null;
    return lent(U, {
        things: [],
        run(t, now, camera, plane, dt, on) {
            const tall = camera.aspect < 1;
            const much = on * between(-2, -0.4, t) * (1 - between(5, 7, t));
            const lamps = page.u.uLamps.value;
            starts.forEach((at, i) => { lamps[i] = Math.max(lamp(t - at + 1.2), i === 0 && !whole ? lamp(t - at - 3.6) : 0); });
            page.soon(3);
            own ??= wholly(kit, camera, now, t, { from: -1, to: 6, half: 0.27 }) ?? {};
            const size = own.size ?? (tall ? 0.96 : 0.68);
            page.lay(own.x ?? az, upOf(top) + (own.size ? (whole ? 0.165 : 0.193) * size : tall ? 0.185 : 0.125), much, { flip: sunSide, size, parts: whole ? 0.2 : 0 });
            if (whole) {
                U.uClouds.value *= 1 - 0.55 * much; // no streak of evening across it
                U.uMoonlit.value *= 1 - Math.min(1, 3 * much); // nor the moon through it
            }
            answer(U, 0.42 * much * Math.min(1, lamps[0] + lamps[1] + 0.7 * (lamps[2] + lamps[3])), lit);
            lane(U, camera, own.x ?? az, 0.6 * much * Math.min(1, lamps[0] + lamps[1] + 0.7 * (lamps[2] + lamps[3])), ink);
        },
    });
}

/** Ice hangs in air so still that every light there is stands a column over itself: rose, gold, sea green, blue, to the top of the sky. */
export function columns(kit) {
    const { U, phone, roll } = kit;
    const of = sky(phone);
    const page = sheet(kit, {
        ...of, uniforms: { uTall: { value: 0 }, uOwn: { value: roll() } },
        glsl: /* glsl */ `
uniform float uTall, uOwn;
vec4 paint(vec2 p) {
    float el = p.y + uHalf.y - 0.03; vec3 c = vec3(0.0);
    for (int i = 0; i < 11; i++) {
        float k = float(i), h = hash1(vec2(k, uOwn)), h2 = hash1(vec2(k + 7.0, uOwn + 0.4)), h3 = hash1(vec2(k + 2.0, uOwn + 0.8));
        float x0 = (k - 5.0 + (h - 0.5) * 0.8) * 0.062 * (uHalf.x / 0.33), wide = 0.0085 + 0.013 * h2;
        float tall = (0.22 + 0.32 * h3) * smoothstep(0.0, 1.0, uTall * 1.6 - 0.6 * h);
        float x = (p.x - x0 + (nz(vec2(k * 0.13, el * 1.2)).r - 0.5) * 0.004) / (wide * (1.0 + 0.7 * el));
        float hair = 0.45 + 0.8 * nz(vec2(p.x * 13.0, el * 0.45 + k * 0.3 + 0.01 * uT)).r;
        float up_ = clamp(el / max(tall, 0.01), 0.0, 1.0);
        float body = (exp(-pow(abs(x), 2.2)) * hair + 0.22 * exp(-abs(x) * 0.5)) * (1.0 - smoothstep(0.30, 1.0, up_ + 0.25 * (hair - 0.8)));
        vec3 ink = h2 < 0.26 ? vec3(1.0, 0.56, 0.58) : h2 < 0.52 ? vec3(1.0, 0.80, 0.42) : h2 < 0.76 ? vec3(0.42, 0.95, 0.78) : vec3(0.50, 0.66, 1.0);
        c += mix(vec3(1.0, 0.97, 0.90), ink, smoothstep(0.0, 0.16, up_)) * body * (0.72 + 0.45 * h) * (0.88 + 0.12 * sin(uT * (0.6 + h) + h3 * 20.0));
    }
    c *= smoothstep(-0.012, 0.01, el) * grain(p);
    return vec4(c, clamp(max(c.r, max(c.g, c.b)) * 0.55, 0.0, 0.9));
}`,
    });
    const lit = { light: pigment(0xffe4dc), fill: pigment(0x7a86d6) };
    const ink = pigment(0xffdcc4);
    let middle = null;
    return lent(U, {
        things: [],
        run(t, now, camera, plane, dt, on) {
            const much = on * between(-2, -0.6, t) * (1 - between(5, 7, t));
            page.u.uT.value = t;
            page.u.uTall.value = ease((t + 2) / 3.4);
            page.soon(3);
            middle ??= wholly(kit, camera, now, t, { from: -2, to: 5 })?.middle ?? 0;
            page.lay(middle, of.half[1] - 0.03, much);
            answer(U, 0.4 * much, lit);
            lane(U, camera, 0, 0.5 * much, ink);
        },
    });
}
