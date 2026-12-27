// The rare moments of a night sky (rare-sky.js says when and how rare): a great comet over the mountains, one star that falls on the song's highest note, a
// slow fireball right across the valley, and the Milky Way brightening until the river is full of it.

import { pigment } from '../paint.js';
import { answer, between, clearest, lane, lent, moonless, sheet, upOf, wholly } from './rare-sky-paint.js';

/** Its tail stands away from where the sun went down, as every comet's does: a broad one of dust, bent and laid in by a dry brush, and a thin blue one of gas, dead straight. */
export function comet(kit) {
    const { U, sunSide, sunset, phone, course, range } = kit;
    const page = sheet(kit, {
        wide: phone ? 1024 : 1408, high: phone ? 640 : 864, half: [0.31, 0.19], uniforms: { uLong: { value: 1 } },
        glsl: /* glsl */ `
uniform float uLong;
vec4 paint(vec2 p) {
    vec2 q = p + vec2(0.26, 0.10); // from its head; the tail goes off along x
    float r = length(q);
    vec3 c = vec3(0.0);
    float long_ = 0.52 * uLong;
    // The dust: its near edge is found, its far one lost, and it curves away behind like a feather.
    float x = max(q.x, 0.0), u = x / long_;
    float spine = 0.80 * pow(x, 1.9);
    vec2 w = bleed(p, 0.018);
    float y = q.y - spine + (w.y - p.y) * min(1.0, x * 9.0);
    float wide = 0.0075 + 0.40 * pow(x, 1.12);
    float v = y / wide;
    float body = smoothstep(-0.30, -0.03, v) * (1.0 - smoothstep(0.12, 1.0, v));
    float fade = pow(max(0.0, 1.0 - u), 1.05) * smoothstep(-0.004, 0.012, q.x);
    // Rays through it, each a little further on than the last: the brush dragged from the head.
    float ray = atan(y + 0.02, x + 0.05);
    float comb = nz(vec2(ray * 2.6 + 0.2, u * 0.28)).r * 0.62 + nz(vec2(ray * 7.0, u * 0.5 + 0.3)).g * 0.38;
    float dust = body * fade * mix(1.0, 0.3 + 1.15 * smoothstep(0.22, 0.75, comb), smoothstep(0.08, 0.5, u));
    vec3 warm = mix(vec3(1.0, 0.95, 0.8), vec3(1.0, 0.78, 0.58), smoothstep(0.06, 0.42, u + 0.25 * v));
    warm = mix(warm, vec3(0.66, 0.55, 0.86), smoothstep(0.4, 0.95, u + 0.2 * v));
    c += warm * dust * 1.2 * grain(p);
    // The gas: a blue thread that frays.
    vec2 g = rot(-0.13) * q;
    float gx = max(g.x, 0.0), gu = gx / (0.5 * uLong);
    float knot = nz(vec2(gx * 1.7, 0.31 + g.y * 3.0)).r;
    float gv = (g.y + (knot - 0.5) * 0.02 * gu) / (0.0032 + 0.06 * gx);
    float gas = (0.75 * gauss(gv) + 0.7 * gauss((gv - 0.75) * 2.6) * smoothstep(0.1, 0.4, gu) + 0.5 * gauss((gv + 0.8) * 3.0) * smoothstep(0.2, 0.5, gu)) * pow(max(0.0, 1.0 - gu), 1.1) * smoothstep(-0.002, 0.012, g.x);
    c += vec3(0.42, 0.7, 1.0) * gas * (0.5 + 0.45 * knot);
    // Its head: bare paper, in a wash of sea green that ran.
    float ran = r * (1.0 + 0.5 * (nz(p * 3.1).r - 0.5));
    c += vec3(0.5, 0.95, 0.86) * exp(-ran / 0.024) * 0.66 + vec3(1.0, 0.97, 0.88) * exp(-r / 0.0095) * 0.8;
    c = mix(c, vec3(1.0, 0.99, 0.94), smoothstep(0.0105, 0.0065, r));
    float light = max(c.r, max(c.g, c.b));
    return vec4(c, clamp(light * 0.75, 0.0, 1.0));
}`,
    });
    moonless(U); // nothing to wash it out
    U.uMoon.value.set(sunset * 0.8, 0.17, -1).normalize(); // it's what light there is
    const ink = pigment(0xbfd4e8);
    const lit = { light: pigment(0xc4ecff), fill: pigment(0x4c7cc0) };
    let was = -1;
    let place = null;
    let own = null;
    return lent(U, {
        things: [],
        run(t, now, camera, plane, dt, on) {
            const tall = camera.aspect < 1;
            // The tail is let out as its note nears, whole on the note; then it hangs there, and pales.
            const long = 0.12 + 0.88 * between(-2.8, 0.4, t);
            const much = on * between(-3, -1.2, t) * (1 - 0.4 * between(6, 14, t)) * (1 - between(0.05, 0.3, U.uDawn.value));
            page.u.uLong.value = long;
            if (Math.abs(long - was) > 0.002) page.wash();
            was = long;
            own ??= wholly(kit, camera, now, t, { from: -1, to: 6, half: 0.17 }) ?? {};
            const turn = (own.size ? 0.86 : tall ? 0.56 : 0.24) - 0.006 * t;
            const size = own.size ? 0.9 * own.size : tall ? 1.5 : 2.1;
            const flip = -sunSide;
            // Placed by its head: just clear of the mountains on the sunset's side, the tail across all the sky there is.
            const at = (x, up) => [x, Math.max(0.1, upOf(range.brink(x)) + 0.035) + up];
            const x = sunset * (tall ? 1.05 : 2.4);
            if (own.size) place ??= at(own.x - 0.11 * flip, 0.03);
            place ??= clearest(kit, camera, now, t, { from: 0, to: 3 }, [at(x, 0), at(x, 0.04), at(x * 1.25, 0.02), at(x * 0.6, 0.05), at(x, 0.08), at(x * 1.25, 0.09)]);
            const head = [place[0], place[1] - 0.0012 * t];
            const from = [-0.26 * flip * size, -0.10 * size];
            const a = turn * flip;
            const [c, s] = [Math.cos(a), Math.sin(a)];
            page.lay(head[0] - (c * from[0] - s * from[1]), head[1] - (s * from[0] + c * from[1]), much, { turn: a, flip, size });
            answer(U, 0.55 * much * long, lit);
            if (now <= course.beats) lane(U, camera, head[0], 0.9 * much * long, ink); // after that they're the fireworks'
        },
    });
}

/** One great star, down the sky as the highest note is sung: gold, then green, then a train of smoke the high wind bends. */
export function star(kit) {
    const { U, roll } = kit;
    const side = roll() < 0.5 ? -1 : 1;
    const page = sheet(kit, {
        wide: 768, high: 256, half: [0.21, 0.06],
        glsl: /* glsl */ `
vec4 paint(vec2 p) {
    float x = (p.x + 0.185) / 0.37; // 0 where it's first seen, 1 where it goes out
    float head = clamp((uT + 0.75) / 0.95, 0.0, 1.0); head = head * (0.62 + 0.38 * head);
    float since = (head - x) * 0.9 + max(uT - 0.2, 0.0); // seconds, about, since it went by
    float drift = max(uT - 0.35, 0.0);
    // The wind up there takes each part of the train its own way.
    float bend = (nz(vec2(x * 0.42 + 0.17, 0.3)).r - 0.5) * 0.034 * drift + (nz(vec2(x * 1.9, 0.7)).g - 0.5) * 0.007 * drift;
    float y = p.y - bend;
    float swell = sin(clamp(x, 0.0, 1.0) * 3.14159) * 0.45 + 0.75 * pow(clamp(x, 0.0, 1.0), 2.0);
    float wide = (0.0014 + 0.0034 * swell) * (1.0 + 1.1 * drift);
    float on_ = step(x, head) * smoothstep(0.0, 0.06, x);
    float train = gauss(y / wide) * on_ * exp(-max(since, 0.0) * 0.62) * (0.45 + 0.75 * swell);
    train *= mix(1.0, 0.35 + 1.0 * nz(vec2(x * 2.3, 0.2 + y * 6.0)).r, clamp(drift * 0.8, 0.0, 1.0));
    vec3 ink = mix(vec3(1.0, 0.93, 0.72), vec3(0.62, 0.92, 0.84), smoothstep(0.05, 0.5, since));
    ink = mix(ink, vec3(0.6, 0.66, 0.95), smoothstep(0.5, 2.2, since));
    vec3 c = ink * train * grain(p);
    // The star itself, brightest just before it's gone.
    vec2 h = p - vec2(head * 0.37 - 0.185, 0.0);
    float burn = smoothstep(0.0, 0.35, head) * (0.55 + 0.75 * smoothstep(0.5, 0.95, head)) * (1.0 - smoothstep(0.12, 0.62, uT));
    float drop_ = length(vec2(h.x > 0.0 ? h.x * 1.5 : h.x * 0.34, h.y));
    c += (vec3(1.0, 0.97, 0.86) * smoothstep(0.0068, 0.0026, drop_ / max(burn, 0.05)) + vec3(0.95, 0.82, 0.5) * exp(-drop_ / 0.011) * 0.7 + vec3(0.42, 0.62, 0.95) * exp(-length(h) / 0.028) * 0.26) * burn;
    return vec4(c, clamp(max(c.r, c.b) * 0.7, 0.0, 1.0));
}`,
    });
    const az = -side * 0.02;
    const ink = pigment(0xffe9b8);
    let own = null;
    return lent(U, {
        things: [],
        run(t, now, camera, plane, dt, on) {
            page.u.uT.value = t;
            page.wash();
            const wide = camera.aspect < 1 ? 1 : 1.35;
            const much = on * (1 - between(2.4, 4, t));
            own ??= wholly(kit, camera, now, t, { from: -1, to: 3, half: 0.17 })?.x ?? az;
            page.lay(own, camera.aspect < 1 ? 0.27 : 0.23, much, { flip: side, turn: -side * (camera.aspect < 1 ? 0.6 : 0.4), size: wide });
            const fall = between(-0.6, 0.1, t);
            lane(U, camera, own + side * (fall - 0.5) * 0.3, on * 1.1 * fall * (1 - between(0.2, 1.8, t)), ink);
        },
    });
}

/** A fireball that only grazes the air: seven seconds from one side of the valley to the other, coming apart as it goes, its light walking down the river under it. */
export function grazer(kit) {
    const { U, phone, roll } = kit;
    const side = roll() < 0.5 ? -1 : 1;
    const page = sheet(kit, {
        wide: phone ? 960 : 1280, high: phone ? 240 : 320, half: [0.3, 0.075],
        glsl: /* glsl */ `
float ember(vec2 q, float size, out float tail) {
    // A drop of light and the stroke behind it, wet at the front and dry at the end.
    float x = -q.x; float along = max(x, 0.0);
    float wide = size * (0.55 + 0.9 * smoothstep(0.0, 0.03, along)) * (1.0 + 0.5 * smoothstep(0.03, 0.3, along)) ;
    float wave = (nz(vec2(along * 2.2 - uT * 0.05, size * 40.0)).r - 0.5) * 0.022 * smoothstep(0.02, 0.3, along);
    tail = gauss((q.y - wave) / wide) * smoothstep(-size * 0.6, size * 0.4, x);
    return length(vec2(x < 0.0 ? x * 1.25 : x * 0.5, q.y));
}
vec4 paint(vec2 p) {
    vec3 c = vec3(0.0); float whole = smoothstep(-3.0, -1.9, uT) * (1.0 - smoothstep(2.6, 4.0, uT));
    float apart = smoothstep(-1.6, 3.2, uT);
    for (int i = 0; i < 6; i++) {
        float k = float(i);
        float r1 = hash1(vec2(k, 3.7)), r2 = hash1(vec2(k, 9.1));
        // The pieces fall behind, each at its own pace.
        vec2 at = vec2(0.22, 0.0) - (i == 0 ? vec2(0.0) : vec2((0.02 + 0.042 * k + 0.02 * r1) * apart, (r2 - 0.5) * 0.045 * apart));
        float size = i == 0 ? 0.0085 : 0.0052 * (0.55 + 0.6 * r2);
        float tail; float d = ember(p - at, size, tail);
        float reach = (i == 0 ? 0.44 : 0.17 + 0.1 * r1);
        float along = clamp((at.x - p.x) / reach, 0.0, 1.0);
        float dry = smoothstep(0.2, 0.62, nz(vec2(p.x * 1.3 + uT * 0.02, p.y * 9.0 + k * 0.2)).g + 0.42 * (1.0 - along));
        vec3 ink = mix(vec3(1.0, 0.95, 0.74), vec3(1.0, 0.72, 0.36), smoothstep(0.02, 0.24, along));
        ink = mix(ink, vec3(0.93, 0.42, 0.4), smoothstep(0.2, 0.55, along));
        ink = mix(ink, vec3(0.46, 0.38, 0.7), smoothstep(0.5, 0.95, along));
        float lit = i == 0 ? 1.0 : 0.85 * smoothstep(0.02, 0.2, apart * (1.2 - 0.12 * k)) * (1.0 - smoothstep(0.7, 1.0, apart + 0.05 * k));
        c += ink * tail * pow(1.0 - along, 1.5) * mix(1.0, dry, smoothstep(0.1, 0.4, along)) * lit * (i == 0 ? 0.95 : 0.7);
        c += (vec3(1.0, 0.98, 0.88) * smoothstep(size * 1.15, size * 0.55, d) + vec3(0.36, 0.86, 0.72) * exp(-d / (size * 1.5)) * 0.42 + vec3(1.0, 0.74, 0.42) * exp(-d / (size * 4.5)) * 0.24) * lit;
    }
    c *= whole * grain(p);
    return vec4(c, clamp(max(c.r, c.b) * 0.8, 0.0, 1.0));
}`,
    });
    const ink = pigment(0xffc27a);
    const lit = { light: pigment(0xffcf8a), fill: pigment(0x8a6fb0) };
    moonless(U); // nothing else in the sky to look at
    let high = null;
    return lent(U, {
        things: [],
        run(t, now, camera, plane, dt, on) {
            const tall = camera.aspect < 1;
            page.u.uT.value = t;
            page.soon(2);
            const pace = tall ? 0.092 : 0.17; // a round of the sky a second: it's overhead in the middle on its note, whatever the picture's shape
            const az = side * t * pace;
            high ??= clearest(kit, camera, now, t, { from: -0.6, to: 1.4, own: 0.12 }, [0, 0.035, -0.045, 0.06].map((more) => [0, (tall ? 0.262 : 0.225) + more]))[1];
            const up = high - 0.0042 * t * t - 0.004 * t;
            const slope = Math.atan2(-0.0084 * t - 0.004, pace);
            const size = tall ? 1.75 : 2.3;
            const back = 0.22 * size;
            page.lay(az - side * back * Math.cos(slope), up - back * Math.sin(slope), on, { flip: side, turn: side * slope, size });
            const near = on * between(-3, -0.8, t) * (1 - between(1.6, 4, t)); // brightest overhead
            lane(U, camera, az, 1.15 * near, ink);
            answer(U, 0.62 * near, lit);
        },
    });
}

/** The Milky Way, painted: it stands up out of the end of the river, its dark lanes running through it, and lies down again in the water. */
export function milkyway(kit) {
    const { U, phone, sunSide, whole } = kit;
    const page = sheet(kit, {
        wide: phone ? 1152 : 1536, high: phone ? 896 : 1024, half: [0.5, 0.3],
        glsl: /* glsl */ `
float dustAt(vec2 q) { return nz(q * vec2(0.62, 1.5) + 0.21).r * 0.55 + nz(q * vec2(1.7, 3.4) + 0.5).g * 0.3 + nz(q * vec2(4.6, 7.4)).r * 0.15; }
vec4 paint(vec2 p) {
    // It rises from low on one side, a little bent, broad and bright at its foot.
    vec2 q = rot(-0.92) * (p - vec2(0.0, -0.085));
    float x = q.x; float bow = q.y - 0.34 * x * x + 0.02;
    vec2 w = bleed(p, 0.05); float y = bow + (w.y - p.y);
    float foot = gauss((x + 0.13) / 0.23); // the heart of it
    float wide = 0.046 + 0.062 * foot;
    float band = exp(-pow(abs(y) / wide, 1.7));
    float cloud = dustAt(vec2(x, y) * 1.3 + 0.1);
    float glow = band * (0.38 + 0.95 * smoothstep(0.25, 0.75, cloud)) * (0.5 + 0.85 * foot) * smoothstep(-0.46, -0.24, x) * (1.0 - smoothstep(0.34, 0.56, x));
    // The dark lanes, wet into wet down the middle, forked at the heart.
    float vein = y + (nz(vec2(x * 0.9, 0.13)).r - 0.5) * 0.06 + (nz(p * 3.0).g - 0.5) * 0.02;
    float lanes = gauss(vein / (0.012 + 0.016 * nz(vec2(x * 2.6, 0.6)).g)) * smoothstep(0.28, 0.6, nz(vec2(x * 1.9 + 0.4, y * 2.2)).r + 0.22 * foot);
    float vein2 = y - 0.034 - 0.11 * (x + 0.05) + (nz(vec2(x * 1.6, 0.83)).g - 0.5) * 0.05;
    lanes = max(lanes, 0.8 * gauss(vein2 / 0.009) * smoothstep(0.35, 0.65, nz(vec2(x * 3.1, y * 3.0 + 0.2)).g));
    lanes = 0.62 * max(lanes, 0.55 * smoothstep(0.7, 0.92, nz(vec2(x, y) * vec2(3.4, 5.2) + 0.37).a) * band * smoothstep(-0.22, -0.05, x));
    vec3 cool = vec3(0.36, 0.48, 0.92), warm = vec3(1.0, 0.82, 0.62), rose = vec3(0.80, 0.44, 0.76);
    vec3 ink = mix(cool, warm, smoothstep(0.3, 1.0, foot * band * 1.15) * 0.85);
    ink = mix(ink, rose, smoothstep(0.62, 0.8, nz(vec2(x, y) * 3.7 + 0.61).g) * band * 0.6);
    vec3 c = ink * glow * (1.0 - 0.78 * lanes) * grain(p) * 0.95;
    // Stars past counting: spattered from the brush, thicker where it's bright.
    for (int i = 0; i < 3; i++) {
        float n = i == 0 ? 130.0 : i == 1 ? 230.0 : 340.0;
        vec2 cell = (p + 0.7) * n, id = floor(cell); float r = hash1(id + float(i) * 31.0);
        float many = (i == 0 ? 0.03 : 0.10) * (0.12 + 1.5 * glow * (1.0 - 0.8 * lanes));
        vec2 off = fract(cell) - 0.3 - 0.4 * vec2(hash1(id + 2.2), hash1(id + 6.6));
        c += mix(vec3(1.0, 0.94, 0.82), vec3(0.8, 0.89, 1.0), hash1(id + 4.0)) * step(r, many) * smoothstep(i == 0 ? 0.32 : 0.42, 0.08, length(off)) * (i == 0 ? 1.0 : 0.62);
    }
    float up = smoothstep(-0.30, -0.23, p.y);
    return vec4(c * up${whole ? ' * 0.74' : ''}, clamp(band * 0.42 * up + 0.3 * lanes * band * up, 0.0, 0.7));
}`,
    });
    moonless(U);
    const lit = { light: pigment(0xb9b8ff), fill: pigment(0x5563c4) };
    let middle = null;
    return lent(U, {
        things: [],
        run(t, now, camera, plane, dt, on) {
            const much = on * between(-3, 0.4, t) * (1 - 0.35 * between(5, 12, t)) * (1 - between(0.05, 0.3, U.uDawn.value));
            const tall = camera.aspect < 1;
            const own = wholly(kit, camera, now, t, { from: -1, to: 8, half: 0.16, share: 0.66 });
            middle ??= own ? own.x + 0.05 : 0.01 * sunSide; // its heart is a little left of the painting's middle
            // In an upright picture it's a road up the sky, right of the clef and the way, and all of it between the picture's sides.
            if (whole && tall) page.lay(middle, 0.265, much, { flip: sunSide, turn: -0.5 * sunSide, size: 0.95 });
            else page.lay(middle, tall ? 0.335 : 0.24, much, { flip: sunSide, turn: tall ? 0 : 0.55 * sunSide, size: tall ? 1.3 : 1.5 });
            answer(U, 0.5 * much, lit);
            U.uStarry.value = much;
        },
    });
}
