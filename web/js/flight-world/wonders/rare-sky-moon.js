// The moon's own rare evenings (rare-sky.js says when and how rare): a harvest moon that comes up on a long note, the young moon going down after the sun with
// the old one in her arms, and a ring of light round her at night.

import { pigment } from '../paint.js';
import { answer, between, ease, inTheOpen, lane, lent, moonless, sheet, upOf, wholly } from './rare-sky-paint.js';

const HIDDEN = 0.02; // the everyday moon's size, when another hangs in its place

/** Huge and low, the color of a lamp behind paper: it comes up from behind the hills as the note is held, and is the night's moon from then on. */
export function harvest(kit) {
    const { U, range, sunSide, phone, course, whole } = kit;
    const page = sheet(kit, {
        wide: 896, high: 896, half: [0.2, 0.2], uniforms: { uHigh2: { value: 0 } },
        glsl: /* glsl */ `
uniform float uHigh2;
float blot(vec2 q, vec2 at, vec2 size, float turn) { vec2 e = rot(turn) * (q - at) / size; return 1.0 - smoothstep(0.55, 1.15, length(e)); }
vec4 paint(vec2 p) {
    // The thick air down there presses it a little flat.
    vec2 q = p / 0.068; q.y *= mix(1.13, 1.0, uHigh2);
    float edge = length(q + (nz(p * 3.0).rg - 0.5) * 0.045 + (nz(p * 14.0 + 0.6).rg - 0.5) * 0.034);
    // Found on the one side; on the other the wash was let run into the wet sky.
    float lost = smoothstep(-0.2, 1.0, dot(normalize(q + 0.0001), vec2(0.62, -0.78)) + (nz(p * 2.2 + 0.7).b - 0.5) * 0.9);
    float disc = smoothstep(1.012 + 0.16 * lost, 0.975 - 0.20 * lost, edge);
    // Her seas, where everyone knows them, wet into wet.
    vec2 s = q + (nz(p * 3.1 + 0.2).gr - 0.5) * 0.34 + (nz(p * 9.0).rg - 0.5) * 0.12;
    float seas = max(max(blot(s, vec2(-0.34, 0.36), vec2(0.30, 0.24), 0.3), blot(s, vec2(0.16, 0.38), vec2(0.23, 0.20), 0.0)), max(blot(s, vec2(0.40, 0.12), vec2(0.23, 0.17), -0.5), blot(s, vec2(-0.58, -0.02), vec2(0.20, 0.36), 0.15)));
    seas = max(seas, max(0.8 * blot(s, vec2(0.62, -0.06), vec2(0.15, 0.20), 0.0), 0.55 * blot(s, vec2(-0.22, -0.34), vec2(0.20, 0.12), 0.3)));
    seas = max(seas, 0.7 * blot(s, vec2(0.66, 0.36), vec2(0.11, 0.09), 0.0));
    float low = clamp(0.5 - 0.5 * q.y, 0.0, 1.0);
    vec3 deep = mix(vec3(1.0, 0.56, 0.27), vec3(1.0, 0.80, 0.50), uHigh2), pale = mix(vec3(1.0, 0.80, 0.47), vec3(1.0, 0.955, 0.82), uHigh2);
    vec3 c = mix(pale, deep, smoothstep(0.15, 1.0, low));
    c = mix(c, c * vec3(0.86, 0.72, 0.66), seas * 0.55 * (0.75 + 0.5 * nz(p * 7.0 + 0.3).b));
    // The brush went round once and the pigment settled at the rim; one side was left nearly bare.
    c = mix(c, c * vec3(0.93, 0.76, 0.62), smoothstep(0.80, 0.99, edge) * 0.70 * (1.0 - lost));
    c = mix(c, vec3(1.0, 0.97, 0.86), smoothstep(0.62, 0.2, length(q - vec2(-0.18, 0.62))) * 0.34 * (1.0 - seas));
    // A bloom where a drop fell in it, with its own dry line; and the pigment lying in the hollows of the paper.
    float pool = length(q - vec2(0.30, -0.42) + (nz(p * 6.0 + 0.1).rg - 0.5) * 0.36);
    c = mix(c, vec3(1.0, 0.90, 0.66), smoothstep(0.42, 0.10, pool) * 0.34); c *= 1.0 - 0.13 * gauss((pool - 0.44) / 0.045);
    float tooth = nz(p * 21.0).b * 0.6 + nz(p * 43.0 + 0.3).r * 0.4;
    c *= 0.86 + 0.28 * mix(nz(p * 5.0).b, tooth, 0.6);
    c = mix(c, vec3(1.0, 0.93, 0.76), smoothstep(0.60, 0.72, tooth) * 0.20);
    // What it does to the air about it.
    float off = max(edge - 1.0, 0.0);
    float ran = off * (1.0 + 0.6 * (nz(p * 1.4 + 0.4).r - 0.5));
    vec3 halo = mix(vec3(0.98, 0.52, 0.30), vec3(0.72, 0.60, 0.62), uHigh2);
    float a = (0.56 * exp(-ran * 1.9) + 0.26 * exp(-ran * 0.7)) * smoothstep(1.0, 0.5, length(p / uHalf)); // gone before the sheet is
    return vec4(mix(halo * a, c, disc), max(disc, a * 0.42));
}`,
    });
    U.uMoonDisc.value = HIDDEN;
    if (whole) moonless(U);
    // Opposite the last of the sunset, over the hills on that side.
    const az = -sunSide * 0.085;
    const top = range.brink(az);
    const ink = pigment(0xffa65e);
    const lit = { light: pigment(0xffb87c), fill: pigment(0x6a5aa8) };
    const home = top + 0.125;
    U.uMoon.value.set(az, top + 0.03, -1).normalize();
    let drawn = -1;
    const open = inTheOpen(kit, { from: 0, to: 6, wide: 0.145, tall: 0.14 });
    return lent(U, {
        things: [],
        run(t, now, camera, plane, dt, on) {
            const own = open(camera, now, t) ?? { x: Math.atan(az) };
            // Its rim is there on the note; it's clear of the hills four seconds after, and slower and slower from then on. In an upright picture it's up in the clear a second after its note.
            const k = 1 - Math.exp(-Math.max(0, t + 1.6) / (own.up ? 1.5 : 4.6));
            const tan = top - 0.15 + ((own.up ? own.up / Math.sqrt(1 - own.up ** 2) : home) - top + 0.15) * k;
            const pale = between(6, 22, t);
            if (Math.abs(pale - drawn) > 0.01) {
                page.u.uHigh2.value = pale;
                page.wash();
                drawn = pale;
            }
            const much = on * between(-1.5, -0.5, t) * U.uNight.value * (1 - between(0.1, 0.4, U.uDawn.value));
            page.lay(own.x, upOf(tan), much, { size: ((camera.aspect < 1 ? 1.95 : 2.2) - 0.3 * pale) * (own.size ?? 1), parts: whole ? 0.14 : 0 });
            answer(U, 0.55 * much * between(-1, 3, t), lit);
            U.uClouds.value -= 0.16 * much; // the clouds stand back for it
            U.uMoon.value.set(Math.tan(own.x), tan, -1).normalize();
            if (now <= course.beats) lane(U, camera, own.x, 0.95 * much * between(0, 0.09, tan - top + 0.05), ink); // after that they're the fireworks'
        },
    });
}

/** A thread of a moon and the evening star, following the sun down: her lit edge is on the sun's side, and the rest of her is faintly there. */
export function young(kit) {
    const { U, range, sunset, sunSide, whole } = kit;
    const page = sheet(kit, {
        wide: 512, high: 512, half: [0.13, 0.13], uniforms: { uToSun: { value: Math.atan2(-1, 0.42 * sunSide) } },
        glsl: /* glsl */ `
uniform float uToSun;
vec4 paint(vec2 p) {
    float R = 0.036;
    vec2 q = p / R, sun = vec2(cos(uToSun), sin(uToSun));
    vec2 e = q + (nz(p * 5.0).rg - 0.5) * 0.03;
    float disc = smoothstep(1.015, 0.965, length(e));
    // The lit part: inside the disc and outside the shadow's own edge, which bows the other way.
    float along = dot(e, sun), across = dot(e, vec2(-sun.y, sun.x));
    float inner = 0.66 * sqrt(max(0.0, 1.0 - across * across));
    float lit = disc * smoothstep(inner - 0.035, inner + 0.045, along);
    vec3 old = mix(mix(uHigh, uMid, 0.5), vec3(0.72, 0.74, 0.90), 0.34) * (0.97 + 0.1 * nz(p * 6.0 + 0.2).r);
    float seas = smoothstep(0.5, 0.75, nz(p * 7.0 + 0.11).g);
    old *= 1.0 - 0.12 * seas;
    vec3 c = vec3(0.0); float a = 0.0;
    float dark = smoothstep(0.1, 0.7, uNight);
    c = mix(c, old, disc * 0.62 * dark); a = disc * 0.62 * dark;
    float off = max(length(q) - 1.0, 0.0), near = max(dot(normalize(q + 0.0001), sun), 0.0);
    float air = (0.34 * exp(-off * 2.1) + 0.1 * exp(-off * 0.7)) * (0.35 + 0.65 * near) * (1.0 - disc);
    c += vec3(1.0, 0.86, 0.68) * air; a = max(a, air * 0.5);
    c = mix(c, vec3(1.0, 0.985, 0.92), lit); a = max(a, lit);
    // The evening star.
    vec2 v = p - vec2(-0.066 * sign(sun.x), 0.050);
    float r = length(v), arm = exp(-abs(v.x) / 0.0018) * exp(-abs(v.y) / 0.010) + exp(-abs(v.y) / 0.0018) * exp(-abs(v.x) / 0.010);
    float star_ = smoothstep(0.0052, 0.0026, r);
    c += vec3(1.0, 0.93, 0.78) * (0.42 * exp(-r / 0.008) + 0.3 * arm);
    c = mix(c, vec3(1.0, 0.99, 0.95), star_); a = max(a, star_);
    return vec4(c, a);
}`,
    });
    U.uMoonDisc.value = HIDDEN; // she's this night's moon, and she sets: the stars have the rest of it
    if (whole) moonless(U);
    const az = sunset * 0.45;
    const top = range.brink(az);
    let wet = 0;
    let own = null;
    return lent(U, {
        things: [],
        run(t, now, camera, plane, dt, on) {
            if (wet++ % 6 === 0) page.wash(); // the evening goes on changing round her
            const k = between(-2.5, 7, t);
            const much = on * between(-2.5, -0.2, t) * (1 - between(5.4, 7, t));
            own ??= wholly(kit, camera, now, t, { from: -1, to: 6, half: 0.09, share: 0.55 }) ?? { x: Math.atan(az) };
            const tan = (own.size ? Math.max(top, range.brink(Math.tan(own.x))) + 0.02 : top) + 0.165 - 0.215 * k * k;
            if (whole) U.uClouds.value *= 1 - 0.8 * much; // the clouds stand back for her
            page.lay(own.x, upOf(tan), much, { size: 1.3, parts: whole ? 0.1 : 0 });
            // The night's light comes from her while she's there, and then from high behind, as starlight does.
            U.uMoon.value.set(Math.tan(own.x), Math.max(tan, 0.1), -1).normalize();
            lane(U, camera, own.x, 0.5 * much * (1 - between(4, 6.6, t)), pigment(0xffe6c4));
        },
    });
}

/** Ice in the high air: a great ring opens round the moon on the note, rust within and blue without, with a false moon either side. */
export function ring(kit) {
    const { U, whole, phone, lay, beat, spb, range } = kit;
    const { x, y, z } = U.uMoon.value;
    const apart = whole && phone; // a phone's picture has more of the sky to the right of the way
    if (apart) {
        // Where the picture looks while it's open: she's there from the start, so she can't be moved to it.
        const b = beat + 1.5 / spb;
        const eye = lay.path(b) * 0.85 + lay.path(b + 3) * 0.15;
        const across = (lay.path(b + 4) - eye) / 54 + 0.135;
        U.uMoon.value.set(across, Math.max(0.15, Math.min(0.2, range.brink(across) + 0.045)), -1).normalize();
    }
    else U.uMoon.value.set(Math.max(-0.075, Math.min(0.075, x)), Math.min(0.17, y + 0.02), z).normalize(); // all of the ring in a phone's picture
    const page = sheet(kit, {
        wide: 768, high: 768, half: [0.31, 0.31], uniforms: { uOpen: { value: 1 }, uMoonSize: { value: U.uMoonDisc.value } },
        glsl: /* glsl */ `
uniform float uOpen, uMoonSize;
vec4 paint(vec2 p) {
    float r = length(p), R = 0.205 * uOpen;
    float w = (nz(p * 0.9 + 0.31).r - 0.5) * 0.012;
    float in_ = r - R + w * 0.35;
    // Sharp on the inside, lost on the outside, as ice bends it.
    float body = smoothstep(-0.026, 0.006, in_) * (0.88 * exp(-max(in_, 0.0) / 0.017) + 0.12 * exp(-max(in_, 0.0) / 0.040));
    float turn = atan(p.y, p.x);
    float laid2 = 0.55 + 0.75 * nz(vec2(turn * 0.32 + 0.4, 0.27)).r;
    vec3 ink = mix(vec3(0.96, 0.78, 0.66), vec3(0.95, 0.95, 0.92), smoothstep(-0.004, 0.012, in_));
    ink = mix(ink, vec3(0.64, 0.76, 1.0), smoothstep(0.012, 0.05, in_));
    vec3 c = ink * body * 0.60 * laid2;
    // The false moons, and the thread of light through all three.
    float level = gauss(p.y / 0.011);
    float dogs = gauss((abs(p.x) - R - 0.006) / 0.012) * level;
    float thread = exp(-abs(p.y) / 0.0035) * smoothstep(0.03, 0.09, abs(p.x)) * smoothstep(R + 0.1, R - 0.02, abs(p.x)) * 0.2;
    c += mix(vec3(1.0, 0.86, 0.68), vec3(0.72, 0.84, 1.0), smoothstep(R - 0.004, R + 0.02, abs(p.x))) * dogs * 0.66 + vec3(0.7, 0.78, 0.95) * thread;
    // A crown close about her, of thin cloud.
    float crown = r / 0.052;
    c += (vec3(0.52, 0.62, 0.86) * 0.32 * exp(-pow(crown * 0.72, 3.0)) + vec3(0.80, 0.50, 0.36) * 0.28 * gauss((crown - 1.35) * 3.6) + vec3(0.30, 0.52, 0.62) * 0.16 * gauss((crown - 1.8) * 3.4)) * smoothstep(0.028, 0.036, r) * (0.7 + 0.6 * nz(p * 2.4).g);
    // It's a touch darker inside the ring than out of it, most of all just within; the stars are all still there.
    float dark = 0.035 * smoothstep(R + 0.004, R - 0.022, r) * (0.35 + 0.65 * smoothstep(0.05, 0.19, r)) * uOpen;
    return vec4(c * grain(p), clamp(max(dark, max(c.r, c.b) * 0.24), 0.0, 0.9)) * step(0.0268 * uMoonSize, r);
}`,
    });
    return lent(U, {
        things: [],
        run(t, now, camera, plane, dt, on) {
            const open = (0.24 + 0.76 * ease((t + 1.9) / 2.5)) * (apart ? 0.84 : 1);
            if (Math.abs(open - page.u.uOpen.value) > 0.002) {
                page.u.uOpen.value = open;
                page.wash();
            }
            const m = U.uMoon.value;
            page.lay(Math.atan2(m.x, -m.z), m.y, (U.uMoonDisc.value > 0.5 ? on : 0) * between(-2, -0.1, t) * (1 - between(3.8, 6, t)) * U.uNight.value);
        },
    });
}
