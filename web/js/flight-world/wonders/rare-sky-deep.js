// The deep of the night (rare-sky.js says when and how rare): stars that fall in a shower and then a storm, or slowly, like snow; a great wheel of them; a
// whale made of nothing else; a world with rings coming up over the edge of this one; and a moon that's only in the water.

import * as THREE from 'three';
import { OVER, PAINT, pigment } from '../paint.js';
import { LAND } from '../life/landmap.js';
import { answer, between, clearest, ease, inTheOpen, lane, lent, moonless, sheet, upOf, wholly } from './rare-sky-paint.js';

/** A sheet as large as the sky in the picture, its foot a little under the horizon: on a phone too, where the way isn't in the picture's middle, and a storm of stars stopped at an upright line. */
export const sky = (phone) => (phone ? { wide: 832, high: 544, half: [0.47, 0.28] } : { wide: 1536, high: 576, half: [0.86, 0.32] });

/** They all come from one place low in the sky, as they do: one, then a few, then more than anybody could count. `most` is how thick it gets. */
function falling(kit, most) {
    const { U, phone, roll, course } = kit;
    const of = sky(phone);
    const page = sheet(kit, {
        ...of, uniforms: { uMany: { value: 0 }, uOwn: { value: roll() } },
        glsl: /* glsl */ `
uniform float uMany, uOwn;
vec4 paint(vec2 p) {
    float broad = step(0.5, uHalf.x); vec2 q = (p - vec2(0.04, mix(0.33, 0.22, broad) - uHalf.y)) * mix(vec2(1.0), vec2(0.46, 0.78), broad); // from here, and over a wide sky it goes wider
    float r = length(q), a = atan(q.y, q.x) / 6.28318 + 0.5;
    vec3 c = vec3(0.0);
    for (int i = 0; i < 5; i++) {
        float k = float(i), n = 17.0 + 13.0 * k, at = a * n + uOwn * 9.0, id = floor(at);
        float h = hash1(vec2(id, k + 1.3)), speed = 0.34 + 0.22 * hash1(vec2(id, k + 5.1));
        float life = uT * speed + h * 7.0, turn = floor(life), x = life - turn;
        float h2 = hash1(vec2(id + turn * 3.7, k + 2.9)), h3 = hash1(vec2(id + turn * 1.9, k + 8.3));
        if (h2 > uMany) continue;
        float born = 0.05 + 0.17 * h3, reach = 0.18 + 0.30 * h, head = born + reach * x * (0.55 + 0.45 * x);
        float back = (0.05 + 0.13 * h) * smoothstep(0.0, 0.35, x);
        float along = (head - r) / max(back, 0.001); // 0 at its head, 1 at the end of its stroke
        float side = (fract(at) - 0.5 + (h3 - 0.5) * 0.5) * 6.28318 / n * r;
        float big = (0.0010 + 0.0021 * h * h) * (0.5 + 1.6 * r / 0.3);
        float lit = smoothstep(0.0, 0.18, x) * (1.0 - smoothstep(0.62, 1.0, x));
        float stroke = gauss(side / (big * (1.0 - 0.55 * clamp(along, 0.0, 1.0)))) * smoothstep(-0.04, 0.03, along) * pow(max(0.0, 1.0 - along), 1.5);
        float bead = exp(-length(vec2(side, r - head)) / (big * 1.9));
        vec3 ink = mix(vec3(1.0, 0.95, 0.80), h3 < 0.4 ? vec3(0.55, 0.92, 0.95) : h3 < 0.7 ? vec3(1.0, 0.76, 0.48) : vec3(0.76, 0.72, 1.0), smoothstep(0.1, 0.7, along));
        c += (ink * stroke * 0.95 * grain(p) + vec3(1.0, 0.98, 0.92) * bead * 1.1) * lit;
    }
    c *= smoothstep(0.0, 0.05, p.y + uHalf.y - 0.02);
    return vec4(c, clamp(max(c.r, c.b) * 0.7, 0.0, 1.0));
}`,
    });
    moonless(U);
    const ink = pigment(0xe6ecff);
    const lit = { light: pigment(0xdce4ff), fill: pigment(0x6478cc) };
    return lent(U, {
        things: [],
        run(t, now, camera, plane, dt, on) {
            const much = on * (1 - between(3.6, 5.6, t));
            page.u.uT.value = t + 9;
            page.u.uMany.value = 0.03 + most * between(-2.6, 1.6, t) ** 2;
            page.soon(2);
            page.lay(0, of.half[1] - 0.03, much);
            answer(U, 0.7 * most * much * between(-1.5, 1.6, t), lit);
            if (now <= course.beats) lane(U, camera, 0, 0.55 * most * much * between(-1.5, 1.6, t), ink);
        },
    });
}
export const shower = (kit) => falling(kit, 0.32);
export const storm = (kit) => falling(kit, 1);

/** Every star there is lets go, and comes down as slowly as snow: past the hills, into the water, and there's a dark sky after them till the new ones are lit. */
export function snow(kit) {
    const { U, phone, roll } = kit;
    const of = sky(phone);
    const page = sheet(kit, {
        ...of, uniforms: { uFell: { value: 0 }, uOwn: { value: roll() } },
        glsl: /* glsl */ `
uniform float uFell, uOwn;
vec4 paint(vec2 p) {
    vec3 c = vec3(0.0);
    for (int i = 0; i < 5; i++) {
        float k = float(i), n = 74.0 - 12.5 * k; // from the far small ones to the near great ones
        vec2 q = p + vec2(0.008 * sin(uT * 0.7 + k * 2.1 + p.y * 9.0), uFell * (0.55 + 0.21 * k));
        q.x += 0.012 * sin(p.y * 11.0 + k * 2.0);
        vec2 cell = q * n + k * 7.7 + uOwn * 3.0; float col = hash1(vec2(floor(cell.x), k + 4.4)); // no two columns keep step, so there are no rows
        cell.y += col * 23.0 + uFell * n * 0.45 * (col - 0.3); vec2 id = floor(cell);
        float r = hash1(id + k * 13.0), r2 = hash1(id + 3.3), r3 = hash1(id + 8.8);
        if (r > (i < 2 ? 0.46 : 0.30)) continue;
        vec2 off = fract(cell) - vec2(0.17, 0.2) - vec2(0.66, 0.6) * vec2(r2, r3) - vec2(0.05 * sin(uT * (0.8 + r2) + r3 * 40.0), 0.0);
        float d = length(off), big = 0.055 + 0.055 * r2 + 0.016 * k;
        // A dab with its light round it, and on the great ones four short strokes.
        float star = smoothstep(big, big * 0.45, d), glow = exp(-d / (big * 1.7)) * 0.42;
        float arm = i < 3 ? 0.0 : (exp(-abs(off.x) / 0.013) * exp(-abs(off.y) / 0.095) + exp(-abs(off.y) / 0.013) * exp(-abs(off.x) / 0.095)) * 0.75;
        vec3 ink = r3 < 0.3 ? vec3(1.0, 0.86, 0.62) : r3 < 0.62 ? vec3(1.0, 0.98, 0.93) : vec3(0.72, 0.87, 1.0);
        c += (vec3(1.0, 0.99, 0.96) * star + ink * (glow + arm)) * (0.55 + 0.11 * k) * (0.86 + 0.14 * sin(uT * (1.0 + r2) + r * 60.0));
    }
    c *= smoothstep(-0.01, 0.02, p.y + uHalf.y - 0.02);
    return vec4(c, clamp(max(c.r, c.b) * 0.7, 0.0, 1.0));
}`,
    });
    moonless(U);
    const lit = { light: pigment(0xe6e2ff), fill: pigment(0x7482cc) };
    let middle = null;
    return lent(U, {
        things: [],
        run(t, now, camera, plane, dt, on) {
            const much = on * between(-2, -0.6, t) * (1 - between(5, 7, t));
            page.u.uT.value = t;
            page.u.uFell.value = 0.052 * Math.max(0, t + 1.2) ** 1.25; // they hang there a breath before they go
            page.soon(2);
            middle ??= wholly(kit, camera, now, t, { from: -2, to: 5 })?.middle ?? 0;
            page.lay(middle, of.half[1] - 0.03, much);
            U.uStars.value *= 1 - much;
            answer(U, 0.5 * much, lit);
        },
    });
}

/** Another wheel of stars, as large as it really is and never seen: tilted over the hills, turning too slowly to tell. */
export function wheel(kit) {
    const { U, phone, sunSide } = kit;
    const page = sheet(kit, {
        wide: phone ? 768 : 1152, high: phone ? 640 : 896, half: [0.34, 0.27], uniforms: { uOpen: { value: 0 } },
        glsl: /* glsl */ `
uniform float uOpen;
vec4 paint(vec2 p) {
    vec2 w = bleed(p, 0.020);
    vec2 q = rot(0.42) * w; q.y /= 0.44;
    float r = length(q) / (0.25 * (0.35 + 0.65 * uOpen)), a = atan(q.y, q.x) - 0.018 * uT;
    // Two arms and the ghosts of two more, wound out from the heart, each a string of wet dabs.
    float wind = 3.6 * log(r + 0.10) - 2.0 * uOpen;
    float arm = pow(0.5 + 0.5 * cos(2.0 * a - wind * 1.55), 2.4), ghost = pow(0.5 + 0.5 * cos(2.0 * a - wind * 1.55 + 2.5), 5.0);
    float heap = nz(q * 1.9 + 0.3).r * 0.6 + nz(q * 5.3).g * 0.4;
    float out_ = exp(-r * 1.65) * (1.0 - smoothstep(0.75, 1.25, r));
    float body = (arm * (0.40 + 1.25 * smoothstep(0.3, 0.7, heap)) + ghost * 0.42 * heap + 0.16) * out_ * 1.75;
    float lane_ = pow(0.5 + 0.5 * cos(2.0 * a - wind * 1.55 - 0.95), 9.0) * smoothstep(0.10, 0.3, r) * smoothstep(0.35, 0.6, heap);
    float heart = exp(-r * r / 0.012) + 0.55 * exp(-r / 0.13);
    vec3 ink = mix(vec3(0.44, 0.60, 1.0), vec3(0.72, 0.60, 0.98), smoothstep(0.35, 0.65, nz(q * 1.2 + 0.7).b));
    ink = mix(ink, vec3(1.0, 0.86, 0.66), exp(-r * 3.4));
    vec3 c = ink * body * (1.0 - 0.72 * lane_) * grain(p * 1.4);
    // Where new stars are being lit: rose, along the arms.
    float knot = smoothstep(0.66, 0.80, nz(q * 7.7 + 0.17).b) * arm * smoothstep(0.18, 0.4, r) * out_;
    c += vec3(1.0, 0.44, 0.62) * knot * 1.5;
    c += vec3(1.0, 0.92, 0.76) * heart * 0.95;
    for (int i = 0; i < 2; i++) {
        float n = i == 0 ? 150.0 : 260.0; vec2 cell = (p + 0.7) * n, id = floor(cell);
        float many = (i == 0 ? 0.05 : 0.14) * smoothstep(0.02, 0.45, body);
        c += vec3(0.95, 0.96, 1.0) * step(hash1(id + float(i) * 31.0), many) * smoothstep(0.4, 0.08, length(fract(cell) - 0.3 - 0.4 * vec2(hash1(id + 2.2), hash1(id + 6.6)))) * 0.8;
    }
    return vec4(c, clamp(max(c.r, c.b) * 0.8, 0.0, 0.95));
}`,
    });
    moonless(U);
    const lit = { light: pigment(0xcfc6ff), fill: pigment(0x5a62c0) };
    let [place, own] = [null, null];
    return lent(U, {
        things: [],
        run(t, now, camera, plane, dt, on) {
            const much = on * between(-3, 0, t) * (1 - 0.3 * between(6, 14, t)) * (1 - between(0.05, 0.3, U.uDawn.value));
            page.u.uT.value = t;
            page.u.uOpen.value = between(-3, 2.5, t);
            page.soon(t < 2.6 ? 2 : 8);
            const tall = camera.aspect < 1;
            own ??= wholly(kit, camera, now, t, { from: -1, to: 8, half: 0.25 }) ?? {};
            place ??= clearest(kit, camera, now, t, { from: 1, to: 4, own: 0.12 }, own.size ? [0.25, 0.28, 0.23].map((up) => [own.x, up]) : tall ? [[0, 0.245], [0.03, 0.28], [-0.03, 0.28], [0.07, 0.25], [-0.07, 0.25]] : [[0, 0.185], [0.24, 0.185], [-0.24, 0.185]]);
            page.lay(place[0], place[1], much, { flip: -sunSide, size: own.size ? own.size * 1.05 : tall ? 1.45 : 1.3 });
            answer(U, 0.5 * much, lit);
            U.uStarry.value = Math.max(U.uStarry.value, 0.7 * much);
        },
    });
}

/** A few stars move, and then you see all of it: a whale of them, longer than the mountains, going by overhead with slow beats of its tail; and once it breathes. */
export function whale(kit) {
    const { U, phone, roll } = kit;
    const side = roll() < 0.5 ? -1 : 1;
    const page = sheet(kit, {
        wide: phone ? 704 : 1152, high: phone ? 448 : 704, half: [0.33, 0.21], uniforms: { uLit: { value: 0 }, uBreath: { value: -1 } },
        glsl: /* glsl */ `
uniform float uLit, uBreath;
// A long leaf from a to b, widest a third of the way out, bent by bow: a fin, or half a fluke. Over 0 inside.
float leaf(vec2 q, vec2 a, vec2 b, float wide, float bow) {
    vec2 d = b - a; float l = length(d); d /= l; vec2 e = q - a; float x = dot(e, d) / l, y = dot(e, vec2(-d.y, d.x)) - bow * x * (1.0 - x) * 4.0;
    if (x < 0.0 || x > 1.0) return -1.0;
    return 1.0 - abs(y) / (wide * pow(x + 0.04, 0.45) * pow(1.0 - x, 0.62) * 1.9 + 0.001);
}
vec4 paint(vec2 p) {
    vec2 q = p / 0.262;
    float back_ = clamp(0.5 - 0.5 * q.x, 0.0, 1.1); q.y -= 0.20 * back_ * back_ * sin(uT * 1.25 + q.x * 1.5) - 0.10 * back_ * back_; // it bends as it swims, most at the tail
    vec2 w = q + (nz(p * 2.3).rg - 0.5) * 0.045 + (nz(p * 9.0).rg - 0.5) * 0.02;
    // Its body, tail stock to nose: a long low back, the deep throat, and a small fin far down it.
    float s = clamp((w.x + 0.82) / 1.72, 0.0, 1.0);
    float up = 0.030 + 0.205 * pow(s, 0.80) * pow(1.0 - s, 0.40) * 1.85 + 0.035 * exp(-pow((s - 0.36) / 0.035, 2.0));
    float under = 0.030 + 0.29 * pow(s, 1.35) * pow(1.0 - s, 0.34) * 2.25;
    float ends = smoothstep(-0.86, -0.78, w.x) * (1.0 - smoothstep(0.885, 0.90, w.x));
    float body = (w.y > 0.0 ? 1.0 - w.y / up : 1.0 + w.y / under) * ends - (1.0 - ends);
    float fluke = max(leaf(w, vec2(-0.78, 0.0), vec2(-1.12, 0.30), 0.13, -0.03), leaf(w, vec2(-0.78, 0.0), vec2(-1.20, -0.12), 0.115, 0.03));
    float fin = leaf(w, vec2(0.36, -0.20), vec2(-0.06, -0.60 - 0.05 * sin(uT * 1.1)), 0.115, 0.05);
    float in_ = max(smoothstep(0.0, 0.20, body), max(smoothstep(0.0, 0.35, fluke), 0.92 * smoothstep(0.0, 0.35, fin)));
    float top = smoothstep(-0.12, 0.16, w.y);
    float heap = nz(q * 0.9 + 0.2).r * 0.55 + nz(q * 2.7).g * 0.45;
    // A wash of the night a little lighter than itself, brightest down its back, with the long pleats of its throat.
    float pleat = smoothstep(0.25, 0.85, 0.5 + 0.5 * sin((w.y + 0.16 * w.x * w.x) * 120.0)) * smoothstep(0.0, 0.35, w.x) * smoothstep(-0.04, -0.12, w.y) * step(0.0, body);
    vec3 ink = mix(vec3(0.13, 0.22, 0.58), vec3(0.38, 0.62, 0.98), top * 0.75 + 0.25 * heap);
    ink = mix(ink, vec3(0.62, 0.46, 0.92), smoothstep(0.52, 0.76, nz(q * 1.1 + 0.6).b) * 0.55);
    vec3 c = ink * in_ * (0.62 + 0.80 * heap * (0.4 + 0.6 * top) + 0.45 * pleat);
    c += vec3(0.55, 0.80, 1.0) * gauss((body - 0.10) / 0.13) * step(0.0, body) * ends * (0.12 + 0.38 * top) * smoothstep(0.35, 0.6, heap); // moonlight that isn't there, here and there along it
    // Its stars, thick along the back and few in its belly, and they're fixed to it: they bend when it does.
    for (int i = 0; i < 4; i++) {
        float k = float(i), n = i == 0 ? 9.0 : i == 1 ? 21.0 : i == 2 ? 44.0 : 84.0;
        vec2 cell = rot(0.5 + k) * q * n + k * 5.3, id = floor(cell); float h = hash1(id + k * 17.0), h2 = hash1(id + 2.4), h3 = hash1(id + 6.1);
        float many = (i == 0 ? 0.50 : i == 1 ? 0.40 : 0.42) * in_ * (0.22 + 0.95 * top + 0.4 * smoothstep(0.0, 0.5, max(fluke, fin)));
        vec2 off = fract(cell) - 0.25 - 0.5 * vec2(h2, h3); float d = length(off), big = i == 0 ? 0.075 : i == 1 ? 0.11 : 0.20;
        c += mix(vec3(1.0, 0.92, 0.74), vec3(0.84, 0.93, 1.0), h3) * step(h, many) * (smoothstep(big, big * 0.4, d) + (i < 2 ? 0.45 * exp(-d / (big * 1.6)) : 0.0)) * (0.8 + 0.2 * sin(uT * (1.0 + h2 * 2.0) + h * 50.0));
    }
    // Its eye, kind; and the long line of its mouth.
    float mouth = gauss((w.y + 0.045 + 0.22 * (w.x - 0.62) * (w.x - 0.62)) / 0.007) * smoothstep(0.50, 0.58, w.x) * smoothstep(0.90, 0.80, w.x);
    c *= 1.0 - 0.55 * mouth;
    vec2 e = q - vec2(0.47, -0.085); c = mix(c, vec3(0.04, 0.07, 0.24), smoothstep(0.034, 0.024, length(e)) * 0.85); c = mix(c, vec3(1.0, 0.97, 0.86), smoothstep(0.013, 0.007, length(e - vec2(0.005, 0.006))));
    // Its breath: up, and over, and out among the others.
    if (uBreath > 0.0) {
        vec2 b = q - vec2(0.42, 0.26); float rise = 0.46 * (1.0 - exp(-uBreath * 1.5));
        float fan = abs(b.x + 0.25 * b.y * b.y) / (0.02 + 0.50 * max(b.y, 0.0)), at = b.y / max(rise, 0.01);
        vec2 cell = vec2(b.x * 46.0, b.y * 46.0 - uBreath * 4.0), id = floor(cell);
        float mist = (1.0 - smoothstep(0.4, 1.0, fan)) * smoothstep(0.0, 0.10, at) * (1.0 - smoothstep(0.55, 1.05, at)) * exp(-uBreath * 0.40);
        c += vec3(0.75, 0.90, 1.0) * mist * (0.22 * heap + step(hash1(id), 0.24) * smoothstep(0.30, 0.08, length(fract(cell) - 0.25 - 0.5 * vec2(hash1(id + 1.0), hash1(id + 2.0)))));
    }
    float come = smoothstep(0.0, 0.3, uLit * 1.35 - 0.3 * heap - 0.35 * back_);
    return vec4(c * come, clamp(max(in_ * 0.62, max(c.r, c.b) * 0.7) * come, 0.0, 0.95));
}`,
    });
    moonless(U);
    const lit = { light: pigment(0xb8dcff), fill: pigment(0x4a6cc0) };
    const ink = pigment(0xa8d4ff);
    const open = inTheOpen(kit, { from: -1, to: 5, wide: 0.3, tall: 0.14 });
    let place = null;
    return lent(U, {
        things: [],
        run(t, now, camera, plane, dt, on) {
            const tall = camera.aspect < 1;
            const much = on * (1 - between(5, 7, t));
            page.u.uT.value = t;
            page.u.uLit.value = between(-3, 0, t);
            page.u.uBreath.value = t;
            page.soon(2);
            const own = open(camera, now, t) ?? {};
            place = own.size ? [own.x, own.up] : place ?? clearest(kit, camera, now, t, { from: 0.4, to: 3, own: 0.085, long: tall ? 0.16 : 0.24 }, tall ? [[0, 0.225], [0, 0.245], [0, 0.265]] : [[0, 0.19], [0.25 * side, 0.19], [-0.25 * side, 0.19]]);
            const az = place[0] + side * (tall ? 0.018 : 0.05) * (t - 1);
            page.lay(az, place[1] + 0.006 * Math.sin(t * 0.7), much, { flip: side, turn: side * 0.24, size: own.size ?? (tall ? 0.86 : 1.12) });
            answer(U, 0.55 * much * between(-2, 0.5, t), lit);
            lane(U, camera, az, 0.6 * much * between(-2, 0.5, t), ink);
        },
    });
}

/** Its painting. Small, it's the one by the Light Tube too (rare-sky-tube.js). */
export const ringedPage = (kit, wide = 1152, high = 832) => sheet(kit, {
    wide, high, half: [0.33, 0.24],
    glsl: /* glsl */ `
vec4 paint(vec2 p) {
    float R = 0.112; vec2 w = bleed(p, 0.0105) + (nz(p * 15.0).rg - 0.5) * 0.0030, q = rot(0.34) * w / R;
    float r = length(q);
    float lost = smoothstep(0.1, 1.0, dot(normalize(p + 0.0001), vec2(0.80, -0.60)) + (nz(p * 3.0).g - 0.5) * 0.5);
    float disc = smoothstep(1.015 + 0.09 * lost, 0.965 - 0.16 * lost, r);
    // Its weather: long bands, wet into wet, leaning with its rings, and one slow storm.
    float lat = q.y / sqrt(max(1.0 - q.x * q.x * 0.55, 0.12));
    float run_ = lat + (nz(vec2(q.x * 0.13 + 0.004 * uT, lat * 0.5)).r - 0.5) * 0.42 + (nz(q * 0.75 + 0.3).g - 0.5) * 0.26 + (nz(q * 2.6).r - 0.5) * 0.07;
    float band = 0.5 + 0.5 * sin(run_ * 8.5 + 1.6 * sin(run_ * 3.0)), band2 = nz(vec2(0.31, run_ * 0.62)).b;
    vec3 body = mix(vec3(0.98, 0.80, 0.60), vec3(0.86, 0.52, 0.52), smoothstep(0.25, 0.8, band) * 0.75);
    body = mix(body, vec3(0.99, 0.93, 0.80), smoothstep(0.55, 0.75, band2) * 0.7);
    body = mix(body, vec3(0.52, 0.56, 0.86), smoothstep(0.45, 1.0, abs(lat)) * 0.55);
    vec2 s = (q - vec2(-0.30, -0.36)) / vec2(0.21, 0.10); body = mix(body, vec3(1.0, 0.95, 0.86), smoothstep(1.1, 0.5, length(s + (nz(q * 1.1).rg - 0.5) * 0.5)) * 0.75);
    float tooth = nz(p * 19.0).b * 0.6 + nz(p * 41.0 + 0.3).r * 0.4, pool = nz(p * 4.2 + 0.5).g;
    body = mix(body, body * vec3(0.90, 0.78, 0.84), smoothstep(0.52, 0.60, pool) * 0.5); // where the wash pooled, and its edge as it dried
    body *= 1.0 - 0.18 * gauss((pool - 0.56) / 0.018); body = mix(body, vec3(1.0, 0.96, 0.86), smoothstep(0.60, 0.74, tooth) * 0.38);
    // The light's from where the sun went; the other side runs out into the night.
    float day = smoothstep(-0.62, 0.50, dot(q, normalize(vec2(-0.86, 0.30))) + (nz(p * 3.4).r - 0.5) * 0.18);
    vec3 c = mix(mix(uHigh, uTop, 0.4) * 1.12 + body * 0.06, body, 0.12 + 0.88 * day);
    c = mix(c, c * vec3(0.90, 0.72, 0.74), smoothstep(0.80, 0.99, r) * 0.6);
    float a = disc * 0.98; c *= a;
    // Its rings, near side over it and far side behind, each a stroke of a wide dry brush.
    vec2 e = vec2(q.x, q.y / 0.23); float ro = length(e) + (nz(p * 2.0).r - 0.5) * 0.07 + (nz(p * 11.0).g - 0.5) * 0.05;
    float hair = nz(vec2(ro * 1.35, 0.23)).r * 0.6 + nz(vec2(ro * 4.6, 0.61)).g * 0.4;
    float lay = smoothstep(1.28, 1.36, ro) * (1.0 - smoothstep(2.42, 2.52, ro)) * (0.50 + 0.75 * smoothstep(0.32, 0.66, hair));
    lay *= 1.0 - 0.92 * gauss((ro - 2.02) / 0.045); lay *= mix(1.0, 0.45, smoothstep(1.62, 1.34, ro));
    lay *= (0.70 + 0.5 * nz(p * 5.0 + 0.2).b) * mix(1.0, 0.48, smoothstep(0.52, 0.72, tooth)); // a dry brush: the paper shows through
    float near = step(q.y, 0.0);
    lay *= mix(1.0 - disc, 1.0, near);
    float shade = smoothstep(1.10, 0.90, abs(q.y + q.x * 0.10)) * smoothstep(0.35, 0.75, q.x) * (1.0 - smoothstep(1.9, 2.4, q.x)) * (1.0 - near); // its own shadow across them
    vec3 dust = mix(vec3(0.99, 0.88, 0.70), vec3(0.76, 0.70, 0.92), smoothstep(1.5, 2.5, ro)) * mix(1.0, 0.32, shade);
    float k = clamp(lay, 0.0, 1.0) * 0.90;
    c = c * (1.0 - k) + dust * k; a = a * (1.0 - k) + k;
    // And their shadow on it, a fine dark line.
    c *= 1.0 - 0.35 * disc * gauss((q.y + 0.10 - 0.05 * q.x * q.x) / 0.045) * (1.0 - k);
    float air = 0.17 * exp(-max(r - 1.0, 0.0) * 2.1) * (1.0 - disc); c += vec3(0.86, 0.66, 0.82) * air * (1.0 - a);
    return vec4(c, max(a, air * 0.4));
}`,
});

/** Another world comes up over the edge of this one, close enough to see its weather, its rings laid out across half the sky. */
export function ringed(kit) {
    const { U, range, sunSide } = kit;
    const page = ringedPage(kit);
    moonless(U);
    const az = -sunSide * 0.02;
    const top = range.brink(az);
    const lit = { light: pigment(0xffd8c0), fill: pigment(0x7a6cc0) };
    const ink = pigment(0xffd2b0);
    const open = inTheOpen(kit, { from: 0, to: 6, wide: 0.27, tall: 0.13 });
    let place = null;
    return lent(U, {
        things: [],
        run(t, now, camera, plane, dt, on) {
            const tall = camera.aspect < 1;
            const k = 1 - Math.exp(-Math.max(0, t + 3) / 2.6);
            const much = on * between(-3, -1.8, t) * (1 - between(0.05, 0.3, U.uDawn.value));
            page.u.uT.value = t;
            page.soon(12);
            const rise = -0.14 + 0.245 * k;
            const own = open(camera, now, t) ?? {};
            place = own.size ? [own.x, own.up - 0.015] : place ?? clearest(kit, camera, now, t, { from: 1.5, to: 5, own: 0.13 }, [0, 0.035, 0.07].flatMap((up) => [0, 0.07, -0.07].map((x) => [Math.atan(az) + x * (tall ? 1 : 2.4), upOf(top) + 0.09 + up])));
            page.lay(place[0], place[1] - 0.09 + rise, much, { flip: sunSide, size: own.size ?? (tall ? 0.86 : 1.25) });
            U.uClouds.value -= 0.14 * much;
            answer(U, 0.55 * much * k, lit);
            lane(U, camera, place[0], 0.85 * much * k, ink);
        },
    });
}

/** There's no moon in the sky tonight. She's in the water, great and whole, and nobody knows whose she is. */
export function drowned(kit) {
    const { scene, U, keep, lay, beat, BEAT } = kit;
    const u = { ...U, uHow: { value: 0 }, uUp: { value: 0.3 }, uWide: { value: 0.13 } };
    const material = keep(new THREE.ShaderMaterial({
        ...OVER, depthTest: false, side: THREE.DoubleSide, uniforms: u,
        vertexShader: 'varying vec3 vWorld; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: /* glsl */ `varying vec3 vWorld; uniform float uHow, uUp, uWide;
${PAINT}
${LAND}
void main() {
    float wet = smoothstep(0.15, -0.9, landAt(vWorld.xz).g); if (wet < 0.01) discard;
    vec3 v = normalize(vWorld - cameraPosition); vec2 p = vWorld.xz;
    // Where she'd be, mirrored; every ripple pulls its own stroke of her a little aside, more toward her foot.
    float ripple = nz(vec2(p.x * 0.05, p.y * 0.34 + uTime * 0.05)).r * 0.6 + nz(vec2(p.x * 0.13 + 0.3, p.y * 0.9 - uTime * 0.04)).g * 0.4 - 0.5;
    vec2 q = vec2(atan(v.x, -v.z), -v.y - uUp) / uWide; q.x += ripple * mix(0.10, 0.42, smoothstep(-0.6, 1.0, q.y));
    float r = length(q), disc = smoothstep(1.02, 0.96, r);
    // Her own face, upside down, as water has it.
    vec2 m = vec2(q.x, q.y) + (nz(q * 0.5 + 0.2).rg - 0.5) * 0.20; float seas = 0.0;
    #define SEA(x, y, s) seas = max(seas, smoothstep(1.25, 0.55, length((m - vec2(x, y)) / (s))))
    SEA(-0.30, 0.42, vec2(0.31, 0.27)); SEA(0.22, 0.40, vec2(0.21, 0.19)); SEA(0.42, 0.10, vec2(0.27, 0.21)); SEA(-0.58, 0.06, vec2(0.24, 0.42)); SEA(-0.24, -0.38, vec2(0.29, 0.20)); SEA(0.64, -0.17, vec2(0.15, 0.20)); SEA(0.74, 0.30, vec2(0.09, 0.12));
    vec3 c = mix(vec3(0.80, 0.86, 0.94), vec3(0.40, 0.50, 0.72), seas * 0.62) * (0.92 + 0.16 * nz(q * 1.7).b); c = mix(c, vec3(0.90, 0.88, 0.82), smoothstep(0.80, 1.0, r) * 0.45);
    float strokes = smoothstep(0.42, 0.55, nz(vec2(p.x * 0.10 + p.y * 0.03, p.y * 0.40 + uTime * 0.05)).g * 0.6 + nz(vec2(p.x * 0.21 - p.y * 0.05, p.y * 0.83 - uTime * 0.03)).r * 0.4);
    float cut = smoothstep(0.36, 0.48, nz(vec2(p.x * 0.06, p.y * 0.55 + uTime * 0.04)).b); // a few dark ripples across her
    float air = 0.60 * exp(-max(r - 1.0, 0.0) * 2.4); // and round her the lane, in pieces
    gl_FragColor = vec4(mix(vec3(0.62, 0.80, 1.0), c, disc), max(disc * mix(0.38, 0.78, cut), air * strokes) * wet * uHow);
}`,
    }));
    const beatIs = Number.isFinite(beat) ? beat : 0;
    moonless(U);
    const mesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(260, 200).rotateX(-Math.PI / 2)), material);
    mesh.frustumCulled = false;
    mesh.renderOrder = -4.9; // on the water, under all that floats on it
    mesh.visible = false;
    scene.add(mesh);
    const lit = { light: pigment(0xd2e6ff), fill: pigment(0x5f7cc8) };
    let level = lay.water(beatIs);
    return lent(U, {
        things: [mesh],
        run(t, now, camera, plane, dt, on) {
            const much = on * ease((t + 2) / 2.6) * (1 - between(4, 6, t));
            const tall = camera.aspect < 1;
            for (const name of ['uLand', 'uLandAt', 'uBrook', 'uBrookAt']) u[name] = U[name]; // the land's map is made after this is
            level += (lay.water(now + 30 / BEAT) - level) * Math.min(1, (dt || 1) * 0.8);
            mesh.visible = much > 0.01;
            mesh.position.set(camera.position.x, level, camera.position.z - 98);
            u.uHow.value = much;
            u.uUp.value = tall ? 0.31 : 0.24;
            u.uWide.value = tall ? 0.142 : 0.135;
            answer(U, 0.45 * much, lit);
        },
    });
}
