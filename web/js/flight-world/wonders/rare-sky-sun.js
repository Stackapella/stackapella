// The sun's own rare moments (rare-sky.js says when and how rare): the moon crossing it at the end of the afternoon, the
// green of its very last light, and the fire that stands before it comes up again.

import * as THREE from 'three';
import { pigment } from '../paint.js';
import { answer, between, clearest, ease, inTheOpen, lane, lent, sheet, upOf, wholly } from './rare-sky-paint.js';

// The hour an eclipse makes of any other: ink overhead, and a sunset all the way round the edge of the land.
const DARK = { uTop: 0x0c1236, uHigh: 0x1a2458, uMid: 0x3c4080, uLow: 0xa8728c, uEdge: 0xf4a868, uGlow: 0x7e86b8, uSunColor: 0xe8ecf6, uCloudLit: 0x8c84b4, uCloudShade: 0x272c5c, uLightColor: 0x7484bc, uFill: 0x3a4682, uAirCool: 0x3e4a86, uAirWarm: 0x9c7090 };

/** The day goes out as a note is reached: a bead of sun on the moon's edge, the crown of light opening round it, five seconds of stars, and the first bead of the sun again. */
export function eclipse(kit) {
    const { U, phone, roll, whole } = kit;
    const page = sheet(kit, {
        wide: phone ? 768 : 1024, high: phone ? 768 : 1024, half: [0.27, 0.27], uniforms: { uCrown: { value: 0 }, uBead: { value: new THREE.Vector2() }, uBite: { value: new THREE.Vector2(2, 0) }, uOwn: { value: roll() } },
        glsl: /* glsl */ `
uniform float uCrown, uOwn; uniform vec2 uBead, uBite; // how bright each bead is; how far off the moon still is, in widths, and how much it covers
vec4 paint(vec2 p) {
    float R = 0.0435; vec2 way = normalize(vec2(0.82, 0.57));
    vec2 q = p - way * uBite.x * R * 2.0;
    float r = length(p), m = length(q);
    float a = atan(p.y, p.x), off = max(r / R - 1.0, 0.0);
    // The crown: long petals along its middle, short straight plumes at its poles, laid on with a brush that was nearly dry.
    float tilt = a - 0.35 - uOwn * 0.8;
    float side = abs(cos(tilt));
    float hair = nz(vec2(a * 1.274 + uOwn, 0.10 + off * 0.012)).r * 0.58 + nz(vec2(a * 3.82, 0.45 + off * 0.03)).g * 0.42; // both wrap round
    float petal = 0.0;
    for (int i = 0; i < 5; i++) {
        float k = float(i), at = 0.35 + uOwn * 0.8 + (k < 2.5 ? 0.0 : 3.1416) + (hash1(vec2(k, uOwn + 0.3)) - 0.5) * 1.15 + (k - 2.0) * 0.12;
        float d = abs(mod(a - at + 3.1416, 6.2832) - 3.1416);
        float len = 2.8 + 2.4 * hash1(vec2(k, uOwn + 1.7));
        float w = 0.44 * (1.0 - smoothstep(0.0, len, off)) + 0.04;
        petal += gauss(d / w) * (1.0 - smoothstep(0.1, len, off)) * exp(-off * 0.42);
    }
    float plumes = smoothstep(0.45, 0.95, abs(sin(tilt))) * (0.35 + 0.9 * smoothstep(0.35, 0.7, nz(vec2(a * 6.05, 0.21)).r)) * exp(-off * 1.3);
    float ringing = exp(-off * 3.6);
    float lit = (petal * (0.36 + 0.85 * smoothstep(0.25, 0.75, hair)) * 0.62 + plumes * 0.42 + ringing * 0.9) * uCrown;
    // The brush was running dry: it skipped over the paper, more the further out it went.
    float dry = nz(vec2(p.x * 7.0, p.y * 7.0) + 0.3).b * 0.5 + nz(p * 19.0 + 0.1).r * 0.5;
    lit *= mix(1.0, 0.45 + 1.1 * smoothstep(0.34, 0.60, dry), smoothstep(0.15, 1.1, off));
    lit = 1.0 - exp(-lit * 1.05); // never burnt out: each stroke is still to be seen in the next
    vec3 c = mix(vec3(0.62, 0.72, 1.0), vec3(1.0, 0.985, 0.95), smoothstep(0.15, 0.75, lit)) * lit * grain(p) * smoothstep(0.98, 1.02, r / R);
    float air = 0.24 * exp(-off * 0.55) * uCrown; c += vec3(0.50, 0.58, 0.90) * air;
    float alpha = clamp(lit * 0.7, 0.0, 0.95);
    // The moon itself: darker than anything in the sky, its edge a little soft; coming, it's only the piece of sky it takes out of the sun.
    float lost = uCrown * smoothstep(0.1, 1.0, dot(normalize(q + 0.0001), vec2(-0.5, -0.86)) + (nz(p * 3.0 + 0.2).g - 0.5) * 0.8);
    float disc = smoothstep(1.045 + 0.07 * lost, 0.965 - 0.16 * lost, (m + (nz(p * 5.0).r - 0.5) * 0.0050 + (nz(p * 17.0).g - 0.5) * 0.0018) / (R * 1.02));
    vec3 body = mix(mix(uGlow, uMid, 0.35) * vec3(0.86, 0.84, 0.88), mix(vec3(0.10, 0.11, 0.30), vec3(0.25, 0.23, 0.48), smoothstep(0.35, 0.75, nz(p * 4.0 + 0.1).r * 0.7 + nz(p * 13.0).b * 0.3 - 0.25 * q.y / R)) * (0.84 + 0.32 * nz(p * 19.0).b), uCrown);
    float covers = disc * mix(smoothstep(1.12, 1.0, r / R), 1.0, uCrown) * uBite.y;
    c = mix(c, body, covers); alpha = max(alpha, covers);
    // Two or three small flames at its rim, coral.
    for (int i = 0; i < 3; i++) {
        float at = 1.9 + 1.7 * float(i) + uOwn * 3.0; vec2 f = p - vec2(cos(at), sin(at)) * R * 1.03;
        float flame = smoothstep(0.0038, 0.0012, length(f * (1.0 + 0.4 * float(i))));
        c = mix(c, vec3(1.0, 0.45, 0.48), flame * uCrown * 0.9); alpha = max(alpha, flame * uCrown * 0.8);
    }
    // The beads: the last of the sun, and the first.
    for (int i = 0; i < 2; i++) {
        float b = i == 0 ? uBead.x : uBead.y; if (b < 0.004) continue;
        vec2 f = p - (i == 0 ? -way : way) * R * 0.99; float d = length(f);
        float ran = d * (1.0 + 0.45 * (nz(f * 3.0 + 0.3).r - 0.5));
        float jewel = smoothstep(0.021 * b, 0.010 * b, ran);
        float gleam = exp(-ran / (0.020 * (0.4 + b))) * 0.9 + exp(-ran / 0.075) * 0.34;
        vec3 warm = mix(vec3(1.0, 0.93, 0.76), vec3(1.0, 0.99, 0.95), jewel);
        c = mix(c + warm * gleam * b, warm, jewel * b); alpha = max(alpha, max(jewel, gleam * 0.6) * b);
        // The thin ring the jewel is set in.
        float ring_ = gauss((r / R - 1.015) / 0.035) * b * (0.45 + 0.55 * max(0.0, dot(normalize(p + 0.0001), i == 0 ? -way : way)));
        c += vec3(1.0, 0.96, 0.9) * ring_ * 0.55; alpha = max(alpha, ring_ * 0.6);
    }
    return vec4(c, alpha);
}`,
    });
    const dark = Object.entries(DARK).map(([name, hex]) => [name, pigment(hex)]);
    const lights = ['uSunUp', 'uRays', 'uBloom', 'uCloudShadow'];
    const ink = pigment(0xdfe6ff);
    const open = inTheOpen(kit, { from: -1, to: 5, wide: 0.13, tall: 0.115 });
    return lent(U, {
        things: [],
        run(t, now, camera, plane, dt, on) {
            // How far the day has gone out, and how much of the crown is there.
            const out = on * between(-4.4, -0.1, t) ** 1.4 * (1 - between(4, 7, t));
            const crown = on * between(-0.35, 1.3, t) * (1 - between(3.4, 4.2, t));
            const first = on * between(-1.1, -0.1, t) * (1 - between(0.25, 1.5, t));
            const last = on * between(3.5, 4.2, t) * (1 - between(4.7, 6.2, t));
            const bite = t < 2 ? 1 - ease((t + 5) / 5) ** 0.8 : -ease((t - 4) / 3);
            const p = page.u;
            p.uCrown.value = crown;
            p.uBead.value.set(first, last);
            p.uBite.value.set(bite, on);
            page.soon(2);
            const s = U.uSun.value;
            // It stands still in the picture, all of it, while everybody's looking at it.
            const own = open(camera, now, t) ?? {};
            const [to, k] = [own.up ?? (camera.aspect < 1 ? 0.21 : 0.18), between(-5, -2.2, t) * (1 - between(4.2, 7, t))];
            if (own.size) {
                const level = Math.sqrt(1 - to * to);
                s.x += (Math.sin(own.x) * level - s.x) * k;
                s.z += (-Math.cos(own.x) * level - s.z) * k;
            }
            s.y += (to - s.y) * k;
            s.normalize();
            page.lay(Math.atan2(s.x, -s.z), s.y, 1, { size: own.size ?? 1, parts: whole ? 0.16 : 0 });
            for (const [name, color] of dark) U[name].value.lerp(color, 0.94 * out);
            for (const name of lights) U[name].value *= 1 - out;
            if (crown > 0.3) U.uSunUp.value = 0;
            U.uClouds.value *= 1 - 0.96 * on * between(-5, -2.4, t) * (1 - between(4.8, 7, t)); // the clouds have drawn back from it
            U.uDusk.value += (0.35 - U.uDusk.value) * out;
            U.uStars.value = Math.max(U.uStars.value, 0.85 * between(0.72, 1, out));
            lane(U, camera, Math.atan2(s.x, -s.z), 0.75 * Math.max(0.7 * crown, first, last), ink);
        },
    });
}

/** Before the sun is up a pillar of rose stands where it will be; and as it breaks over the edge, ice in the high air opens a ring of color round it, a false sun on either side. */
export function dawnfire(kit) {
    const { U, sunrise, range, whole } = kit; // `whole`: with all of ice's colors it was taken for a rainbow round the sun, so it's white, and warm within
    const page = sheet(kit, {
        wide: 1024, high: 896, half: [0.32, 0.28], uniforms: { uTall: { value: 0 }, uRing: { value: 0 } },
        glsl: /* glsl */ `
uniform float uTall, uRing;
// The ice's own colors, red nearest the sun: x is 0 at its inner edge, 1 where it's gone to white.
vec3 split(float x) {
    vec3 c = mix(vec3(0.90, 0.36, 0.34), vec3(0.98, 0.66, 0.34), smoothstep(0.05, 0.28, x));
    c = mix(c, vec3(1.0, 0.92, 0.58), smoothstep(0.26, 0.44, x)); c = mix(c, vec3(0.52, 0.80, 0.66), smoothstep(0.44, 0.62, x));
    c = mix(c, vec3(0.46, 0.60, 0.88), smoothstep(0.60, 0.82, x));
    return ${whole ? 'mix(c, mix(vec3(1.0, 0.74, 0.60), vec3(1.0, 0.97, 0.90), smoothstep(0.02, 0.40, x)), 0.92)' : 'c'};
}
void over(inout vec4 c, vec3 ink, float a) { a = clamp(a, 0.0, 1.0); c = vec4(c.rgb * (1.0 - a) + ink * a, c.a * (1.0 - a) + a); }
vec4 paint(vec2 p) {
    float R = 0.165; vec2 w = bleed(p, 0.006); float r = length(w); // the sun is the middle
    float hair = nz(vec2(p.x * 9.0 + 0.3, p.y * 0.35)).r * 0.6 + nz(vec2(p.x * 26.0, p.y * 0.9 + 0.2)).g * 0.4, tooth = 0.72 + 0.5 * nz(p * 9.0).b;
    float gone = smoothstep(1.0, 0.72, length(p / uHalf));
    vec4 c = vec4(0.0);
    // The air turns violet and rose, deepest just inside the ring, as it truly does, so the colors have something to stand on.
    over(c, mix(vec3(0.93, 0.56, 0.60), vec3(0.50, 0.46, 0.80), smoothstep(-0.05, 0.22, p.y)), uRing * 0.62 * smoothstep(0.05, 0.15, r) * gone);
    // The ring. Nothing crosses it and nothing stands on it: a pillar through an arc would be another thing altogether.
    float x = (r - R) / 0.044;
    over(c, split(x), uRing * smoothstep(-0.04, 0.10, x) * (1.0 - smoothstep(0.70, 1.10, x)) * tooth * 0.86);
    // The false suns, each drawn out away from the true one.
    for (int i = 0; i < 2; i++) {
        float side = i == 0 ? -1.0 : 1.0; vec2 e = vec2((w.x * side - R - 0.012), w.y);
        over(c, split(0.5 + e.x / 0.040), uRing * exp(-pow(abs(e.x) / 0.026, 2.0) - pow(abs(e.y) / 0.040, 2.0)) * 0.95);
        over(c, vec3(1.0, 0.99, 0.93), uRing * (smoothstep(0.023, 0.006, length(e * vec2(1.0, 0.8))) + 0.60 * exp(-max(e.x, 0.0) / 0.045) * smoothstep(-0.004, 0.012, e.x) * gauss(e.y / 0.0085)));
    }
    // The pillar: upright strokes side by side, higher and redder, some dry before they reach the top.
    float h = p.y / 0.27, up = max(h, 0.0) / max(uTall, 0.02), wide = 0.026 * (1.0 - 0.45 * h) + 0.018 * exp(-max(h, 0.0) * 7.0);
    float px = (p.x + (nz(vec2(0.3, p.y * 1.3)).r - 0.5) * 0.007) / wide;
    float body = exp(-pow(abs(px), 2.4)) * (0.55 + 0.75 * smoothstep(0.25, 0.7, hair)) + 0.30 * exp(-abs(px) * 0.55);
    vec3 ink = mix(mix(vec3(1.0, 0.97, 0.80), vec3(1.0, 0.80, 0.42), smoothstep(0.0, 0.35, h)), vec3(1.0, 0.52, 0.42), smoothstep(0.35, 1.0, h) * 0.85);
    over(c, ink, body * (1.0 - smoothstep(0.35, 1.02, up + (hair - 0.5) * 0.35)) * smoothstep(-0.10, 0.02, h) * step(0.02, uTall));
    over(c, vec3(1.0, 0.99, 0.90), uRing * smoothstep(0.034, 0.027, r)); // and the sun itself
    return c * smoothstep(1.0, 0.90, length(p / uHalf));
}`,
    });
    const az = Math.atan(sunrise);
    const top = range.brink(sunrise);
    const ink = pigment(0xffa27c);
    const lit = { light: pigment(0xffc79c), fill: pigment(0xb79ae0) };
    return lent(U, {
        things: [],
        run(t, now, camera, plane, dt, on) {
            const d = U.uDawn.value; // by the morning's own clock, once the last firework is out
            const ring = between(0.40, 0.56, d);
            page.u.uTall.value = 0.62 * between(0.16, 0.42, d);
            page.u.uRing.value = ring;
            if (d > 0.14) page.soon(d < 0.6 ? 2 : 12);
            const much = on * between(0.16, 0.30, d);
            const tall = camera.aspect < 1;
            page.lay(az, Math.max(upOf(top), U.uSun.value.y) + 0.05 * ring, much, { size: tall ? 1 : 1.15 });
            U.uSunUp.value *= 1 - ring * much; // the painted one stands in for it
            U.uClouds.value *= 1 - 0.55 * ring * much;
            if (d > 0.2) lane(U, camera, az, 0.9 * much, ink); // till then they're the fireworks'
            answer(U, 0.35 * ring * much, lit);
        },
    });
}

/** The sun's last sliver, and one thin line of green along the top of it: nothing else is green. The horizon is the sheet's middle line, and the sun's top stands uRim over it. */
const RIM = /* glsl */ `
uniform float uGreen, uRim;
vec4 paint(vec2 p) {
    float R = 0.047; vec2 e = vec2(p.x, p.y - (uRim - R));
    float d = length(e) + (nz(p * 5.0).r - 0.5) * 0.0012;
    float disc = smoothstep(R + 0.0009, R - 0.0009, d);
    vec3 c = mix(vec3(1.0, 0.82, 0.48), vec3(1.0, 0.97, 0.80), smoothstep(-0.002, 0.008, p.y)) * (0.96 + 0.08 * nz(p * 9.0).g);
    // As wide as a brush's tip over the top, and run out to nothing down its sides.
    float thin = 0.0052 * smoothstep(0.052, 0.012, abs(p.x));
    float rim = smoothstep(R - thin - 0.0008, R - thin + 0.0008, d) * step(0.0002, thin) * uGreen;
    c = mix(c, mix(vec3(0.10, 0.78, 0.44), vec3(0.42, 1.0, 0.66), smoothstep(0.03, 0.0, abs(p.x))), rim);
    // The warm air it goes down in.
    float glow = 0.42 * exp(-length(vec2(p.x * 0.62, p.y - 0.004)) / 0.030) * (1.0 - disc) * smoothstep(-0.03, 0.002, uRim);
    return vec4(mix(vec3(1.0, 0.70, 0.40) * glow, c, disc), max(disc, glow));
}`;

/** The last bead of the sun on a far, level edge turns green as it goes: two seconds, for those who were looking. */
export function green(kit) {
    const { U, sunset, range, whole } = kit;
    const page = sheet(kit, {
        wide: 768, high: 576, half: whole ? [0.16, 0.12] : [0.32, 0.24], uniforms: { uGreen: { value: 0 }, uRim: { value: 0 } },
        glsl: whole ? RIM : /* glsl */ `
uniform float uGreen, uRim;
vec4 paint(vec2 p) {
    // The horizon is 0.03 over the sheet's middle line; the sun's top stands uRim over it.
    vec2 q = p; float R = 0.047;
    vec2 e = vec2(q.x, q.y - (uRim - R));
    // Layers of air slice it: it goes down like a stack of coins.
    float slice = (floor(q.y * 190.0) * 0.5 - floor(q.y * 95.0)) * 0.006;
    float d = length(vec2(e.x * (1.0 + slice * 9.0), e.y));
    float ran = (nz(p * 5.0).r - 0.5) * 0.0022;
    float disc = smoothstep(R + 0.0012, R - 0.0012, d + ran);
    vec3 warm = mix(vec3(1.0, 0.93, 0.66), vec3(1.0, 0.66, 0.34), smoothstep(0.03, 0.0, q.y));
    vec3 jade = mix(vec3(0.10, 0.80, 0.46), vec3(0.70, 1.0, 0.78), smoothstep(0.012, 0.0, abs(e.x)) * 0.6 + 0.2);
    float cap = smoothstep(R - 0.010, R - 0.001, d) * smoothstep(0.0, 0.010, q.y);
    vec3 c = mix(warm, jade, max(uGreen, cap * 0.75 * smoothstep(0.05, 0.02, uRim)));
    c = mix(c, vec3(0.94, 1.0, 0.90), uGreen * smoothstep(0.022, 0.0, length(vec2(e.x * 0.8, q.y * 1.6))) * 0.85);
    float a = disc * mix(1.0, smoothstep(R + 0.001, R - 0.010, d + ran) * 0.55 + 0.4, uGreen);
    // Its light goes out along the edge of the world, and up.
    float along = exp(-abs(q.x) / 0.052) * exp(-abs(q.y) / 0.0065);
    float breath = exp(-length(vec2(q.x * 0.7, q.y)) / 0.045) * 0.5;
    vec3 air = mix(vec3(1.0, 0.72, 0.42), vec3(0.22, 0.85, 0.58), uGreen);
    float g = max(along * 0.75, breath) * (0.45 + 0.9 * uGreen);
    // On the note it goes up the sky as well: a fan of brushed light, green at the root and gold at its tips.
    float up_ = atan(q.x, max(q.y, 0.001) + 0.015), far = length(q) / (0.23 * (0.75 + 0.5 * nz(vec2(up_ * 0.9, 0.2)).r));
    float fan = smoothstep(0.36, 0.66, nz(vec2(up_ * 1.5 + 0.3, 0.13)).r * 0.6 + nz(vec2(up_ * 3.7, 0.4)).g * 0.4) * pow(max(0.0, 1.0 - far), 1.2) * smoothstep(0.0, 0.03, q.y) * uGreen * 0.62 * grain(p);
    air = mix(air, mix(vec3(0.34, 0.95, 0.62), vec3(1.0, 0.92, 0.62), smoothstep(0.15, 0.85, far)), fan / (g + fan + 0.001)); g = max(g, fan);
    return vec4(mix(air * g, c, a), max(a, g));
}`,
    });
    const ink = pigment(0x2fd48a);
    const warm = pigment(0xffb066);
    const lit = new THREE.Color();
    const over = { light: pigment(0xa8ffd2), fill: pigment(0x5fb0a8) };
    const az = Math.atan(sunset);
    const top = range.brink(sunset);
    let place = null;
    if (whole) return lent(U, {
        things: [],
        run(t, now, camera, plane, dt, on) {
            // Its last sliver goes down through its note, and for a second and a half the edge of it is green.
            const tall = camera.aspect < 1;
            const own = wholly(kit, camera, now, t, { from: -2, to: 3, half: 0.09 });
            place ??= clearest(kit, camera, now, t, { from: -0.5, to: 1.6, own: 0.05 }, (own ? [0, 0.04, -0.04, 0.08, -0.08].map((off) => Math.max(own.left + 0.08, Math.min(own.right - 0.08, own.x + off))) : [az]).map((x) => [x, upOf(range.brink(Math.tan(x)))]));
            const much = on * between(-3, -1.6, t) * (1 - between(1.5, 2.6, t));
            page.u.uRim.value = 0.0125 * (1.75 - Math.max(-3, t));
            page.u.uGreen.value = between(-0.2, 0.05, t) * (1 - between(1.3, 1.6, t));
            page.wash();
            page.lay(place[0], place[1], much, { size: tall ? 1.45 : 1.5, parts: 0.08 });
            U.uSunUp.value *= 1 - between(-3, -1.6, t); // the painted sun stands in for it
            U.uMoonlit.value *= 1 - on * between(-3, -1.8, t) * (1 - between(3, 3.4, t)); // and there's no moon beside it to be taken for it
            lane(U, camera, place[0], 0.6 * much, warm);
        },
    });
    return lent(U, {
        things: [],
        run(t, now, camera, plane, dt, on) {
            // The sun is held to its note: its upper edge meets the horizon just after it.
            const rim = Math.max(-0.02, 0.0105 * (1.25 - t));
            const greens = between(-0.45, 0.2, t) * (1 - between(1.5, 2.8, t));
            page.u.uRim.value = rim;
            page.u.uGreen.value = greens;
            page.wash();
            const much = on * between(-3, -1.6, t) * (1 - between(1.6, 3.4, t));
            page.lay(az, upOf(top), much);
            U.uSunUp.value *= 1 - between(-3, -1.6, t); // the painted sun stands in for it
            answer(U, 0.5 * greens * on, over);
            lane(U, camera, az, 0.6 * much, lit.copy(warm).lerp(ink, greens));
        },
    });
}
