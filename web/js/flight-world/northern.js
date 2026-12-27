// The northern lights over a song's own night (docs/fly-worlds-plan.md): curtains hung from a line that winds down the valley to its far end as the river
// under it does, laid wet in wet over the night that's there, with the paper's grain in them. They come from the hills toward you, stand over you, and
// melt into the first pink of the morning. The winter's own (sky.js, auroraAt) are another painting, and stay as they were.
//
// Over the end of every flight, behind its fireworks (Hillel, 2026-12-25; books/4.js, `lights`); in the third book a rare gift (wonders/moments.js, `northern`), and in a film that asks for them (`lights`). They're painted on a small sheet of their own, which the
// sky and the water both read, so a phone paints them a little at a time. `lightsAt` is their whole evening as numbers, and pure.

import * as THREE from 'three';
import { pigment } from './paint.js';
import { dice } from './worlds.js';

const JADE = pigment(0x8fe3c0);
const AQUA = pigment(0x63bfd8);

/** How much longer the morning waits for them in the film, in seconds, so they have the sky to themselves. In the game it's `waits` (wonders/rare-house.js), and shorter: the card is there by then. */
export const ALONE = 6;

/** What they're painted in, from the hem to the tips: rose, jade, aqua, blue and lilac; and three more, one of them on each flight by its number. */
export const INKS = [
    [[0.93, 0.58, 0.76], [0.54, 0.93, 0.76], [0.38, 0.79, 0.90], [0.44, 0.49, 0.95], [0.80, 0.55, 0.90]],
    [[0.95, 0.90, 0.56], [0.52, 0.95, 0.62], [0.28, 0.83, 0.72], [0.28, 0.60, 0.88], [0.52, 0.48, 0.92]],
    [[0.62, 0.95, 0.80], [0.60, 0.86, 0.93], [0.78, 0.64, 0.95], [0.93, 0.54, 0.80], [0.90, 0.46, 0.62]],
    [[0.82, 0.92, 1.00], [0.46, 0.91, 0.93], [0.32, 0.73, 0.96], [0.36, 0.48, 0.96], [0.64, 0.50, 0.95]],
];
export const inksOf = (inks = INKS[0]) => ({ value: inks.map((ink) => new THREE.Vector3(...ink)) });
const HELD = 0.18; // how much more of them a held note brings
export const PACE = 0.18; // how fast they move: a fold crosses in five or six seconds

/** The uniforms, dark at first. */
export function northernUniforms(U) {
    U.uNorth ??= { value: new THREE.Vector4(0, 0, 0, 0) }; // how much of them there is, how near they've come (1: over your head), how tall they stand, and how far the morning has turned them
    U.uNorthBy ??= { value: new THREE.Vector4(0, 0, -1, 0) }; // which way the plane is, and how far they stand back from it
    U.uNorthSheet ??= { value: null }; // what they're painted on
    U.uNorthWas ??= { value: null }; // the sheet before it,
    U.uNorthMelt ??= { value: 1 }; // and how far the one has melted into the other
    U.uVeil ??= { value: new THREE.Vector3(0, 0, 0) }; // a line's own light (line-lights.js): 1 when it's that, how far it has opened, and how light the sky is
    U.uVeilAt ??= { value: new THREE.Vector3(0, 0, 0) }; // where it opens from, across and up, as slopes; and its own seconds
    U.uVeilRise ??= { value: 0 }; // how much of a held note's own ribbon there is in it, on a narrow picture by day
    U.uVeilVoice ??= { value: new Array(12).fill(0) }; // the voice's wave as it was sung, now first, a twelfth of a second apart
    U.uNorthHow ??= { value: new THREE.Vector3(1, 1, 0) }; // the shape of them (on a wide screen they lie longer and lower; under 0 across, the other way round), and their own clock
}

/** Put after uMoonlit in the sky (sky.js), and `northern(c, d, much)` lays them over `c`, the way `d` looks: off the sheet they're painted on, with the paper's own grain and edges. */
export const NORTHERN = /* glsl */ `
uniform vec4 uNorth, uNorthBy; uniform vec3 uNorthHow; uniform sampler2D uNorthSheet, uNorthWas; uniform float uNorthMelt; uniform vec3 uVeil, uVeilAt; uniform float uVeilRise, uVeilVoice[12];
// Paint, not light: it covers the blue under it, pooled along the hem and thin at the top. 'much' is how much of it is let through.
vec3 northern(vec3 c, vec3 d, float much) {
    much *= uNorth.x;
    if (much < 0.004 || d.y < 0.004 || d.z > -0.05) return c;
    float t = uNorthHow.z, turned = uNorth.w;
    float az = d.x / -d.z, e = d.y / -d.z;
    vec4 wet = nz(vec2(az * 0.55 + 0.13, e * 0.5 + t * 0.01));
    az += (wet.r - 0.5) * 0.085 + (nz(vec2(az * 2.3, e * 1.5 + 0.4)).g - 0.5) * 0.018; // it ran a little before it dried
    float told = 1.0, rim = 0.0;
    if (uVeil.x > 0.5) {
        // A line's own: it opens from where it was let go, and the voice runs out through it from there, as it was sung.
        float s = uVeilAt.z, front = length(vec2(az - uVeilAt.x, (e - uVeilAt.y) * 0.9));
        float back = clamp(front * 11.0, 0.0, 10.99);
        float sung = mix(uVeilVoice[int(back)], uVeilVoice[int(back) + 1], fract(back));
        az += (sung * 0.034 + 0.016 * sin(e * 11.0 - s * 4.2 + az * 5.0) + 0.006 * sin(e * 23.0 - s * 6.1)) * smoothstep(0.0, 0.12, e);
        front += (wet.g - 0.5) * 0.24 + (nz(vec2(az * 3.1, e * 2.3 + 0.7)).b - 0.5) * 0.06;
        told = 1.0 - smoothstep(uVeil.y - 0.34, uVeil.y, front);
        rim = exp(-pow((front - uVeil.y + 0.2) * 7.0, 2.0)) * (1.0 - smoothstep(0.9, 1.3, uVeil.y));
    }
    // A narrow picture by day has a piece of the sky and it's pale: a held note's light is one clear ribbon there, up from the plane to the right, turquoise over a hem of gold, in folds.
    vec4 ribbon = vec4(0.0);
    if (uVeil.x * uVeilRise > 0.01) {
        float q = az - uVeilAt.x, s = uVeilAt.z;
        float hem = uVeilAt.y + 0.058 + 0.40 * q + 0.35 * q * abs(q) + 0.022 * sin(q * 17.0 + 0.6 - s * 0.7) + 0.009 * sin(q * 41.0 + 1.7 + s * 1.1);
        float ray = nz(vec2(az * 1.9 + 0.2, 0.31 + s * 0.012)).r * 0.6 + nz(vec2(az * 5.3, 0.63 - s * 0.01)).g * 0.4;
        float up = e - hem, h = up / (0.055 + 0.10 * ray);
        float thick = smoothstep(-0.012, 0.014, up + 0.012 * (wet.g - 0.5)) * exp(-max(h, 0.0) * 0.95) * (0.6 + 0.9 * ray) * smoothstep(-0.26, -0.04, q);
        float gilt = exp(-pow((up - 0.006) / 0.015, 2.0)) * (0.45 + 0.55 * smoothstep(0.3, 0.7, wet.a * 0.4 + ray * 0.6));
        ribbon.rgb = mix(mix(vec3(0.08, 0.72, 0.74), vec3(0.36, 0.48, 0.92), smoothstep(0.5, 1.7, h)), vec3(1.0, 0.82, 0.30), gilt * 0.92);
        ribbon.a = (1.0 - exp(-2.8 * thick)) * uVeilRise * told;
    }
    az /= uNorthHow.x; e *= uNorthHow.y;
    vec2 on = vec2(0.5 + 0.5 * az / sqrt(1.0 + az * az), e / (e + 0.4));
    vec4 sum = mix(textureLod(uNorthWas, on, 0.0), textureLod(uNorthSheet, on, 0.0), uNorthMelt);
    float deep = sum.a;
    vec3 ink = sum.rgb / max(sum.a, 1e-4);
    // How it dried: grain settled in the thick of it, and a bloom here and there where there was more water.
    float grain = nz(d.xy * 5.0 + 0.2).b * 0.6 + nz(d.xy * 11.0).b * 0.4;
    deep *= (0.72 + 0.56 * grain) * (0.86 + 0.28 * wet.a) * told * (1.0 + 0.9 * rim) * (1.0 + 2.2 * uVeil.x * uVeil.z); // by day it's paint on a pale sky, and takes more of it
    ink = mix(ink, mix(vec3(0.80, 1.0, 0.88), vec3(0.62, 0.95, 0.80), uVeil.z), 0.55 * rim); // palest jade where it's opening: gold there, over a night's violet, was a rose
    float cover = (1.0 - exp(-deep)) * (1.0 - 0.7 * uVeil.x * uVeilRise);
    ink = mix(ink, ribbon.rgb, ribbon.a / max(ribbon.a + cover * (1.0 - ribbon.a), 1e-4));
    cover = (ribbon.a + cover * (1.0 - ribbon.a)) * min(much * 0.9, 1.0) * smoothstep(0.004, 0.07, d.y);
    cover *= 1.0 - uNorthBy.w * exp(-pow(length(d - uNorthBy.xyz) * mix(7.0, 13.0, uVeil.x * uVeilRise), 2.0)); // the plane and its ring are the clearest things there are
    cover *= mix(1.0, smoothstep(0.055, 0.18, length(d - uMoon)), uMoonlit * (1.0 - smoothstep(0.0, 0.4, turned))); // and the moon keeps its own dark round it, on a night that has one, until the first pink
    ink = mix(ink, vec3(0.95, 0.98, 0.95), 0.34 * smoothstep(0.8, 2.6, deep) * (1.0 - ribbon.a)); // the paper itself, where it's thickest
    return mix(c, ink, cover) + max(c - ink, 0.0) * cover * 0.55; // the great stars shine through
}
`;

// The sheet: every way you can look ahead, closest set low down, where they hang. `uAs`: their own clock, how near, how tall, how far turned.
export const CURTAINS = /* glsl */ `
varying vec2 vUv; uniform sampler2D uNoise; uniform vec4 uAs; uniform vec3 uInks[5]; uniform vec2 uOwn; // for a line's own light: 1, and how light the sky is
const int STEPS = 30;
// Where a curtain hangs, across the valley (as a slope), for how far off it is (in doublings of its height): it winds as a river does, in folds.
float hangs(float u, float k, float t) {
    float bend = sin(u * 1.85 + 0.35 + k * 2.4 + t * 0.55);
    float fold = sin(u * 5.3 + k * 1.9 - t * 1.1 + bend * 1.2) * 0.62 + sin(u * 10.0 + k * 4.1 + t * 1.3) * 0.15;
    return (k < 0.5 ? 0.03 : k < 1.5 ? -0.40 : 0.60) + bend * (k < 0.5 ? 0.2 : 0.14) + fold * 0.055;
}
float across(float x) { return x / sqrt(1.0 + x * x); }
void main() {
    float t = uAs.x, turned = uAs.w, x = vUv.x * 2.0 - 1.0;
    float az = x / sqrt(max(1.0 - x * x, 1e-4)), e = 0.4 * vUv.y / max(1.0 - vUv.y, 1e-3);
    float at = -log2(e), stride = 2.3 / float(STEPS), from = floor(at / stride) * stride; // its joints stay where they are in the sky, so none of them shows
    float near = 2.0 - 3.2 * uAs.y; // how close it has come down the valley
    vec4 sum = vec4(0.0);
    for (int k = 0; k < 3; k++) {
        float f = float(k), share = k == 0 ? 1.0 : 0.42;
        float was = hangs(from, f, t);
        for (int i = 0; i < STEPS; i++) {
            float now = hangs(from + float(i + 1) * stride, f, t);
            float soft = 0.014 + 0.028 * clamp(float(i) * stride, 0.0, 1.6) + 0.05 * turned; // sharp at the hem, blurred high up, and all of it toward the morning
            // How much of this stretch of it is seen through here: all of it where the curtain turns toward you.
            float span = abs(now - was) < 0.0015 ? 0.0015 : now - was, off = az - (now + was) * 0.5;
            float g = 0.026 * abs(across((off + span * 0.5) / soft) - across((off - span * 0.5) / soft)) * 0.5 / abs(span) + 0.045 * exp(-off * off / 0.016);
            was = now;
            if (g < 0.002) continue;
            float u = from + (float(i) + clamp(0.5 + off * span / (span * span + soft * soft * 0.25), 0.0, 1.0)) * stride, up = u - at;
            if (up < 0.0) continue;
            float h = exp2(up) - 1.0; // how high in the curtain
            // The rays: each stands where it hangs, straight up, and lights and dims as slowly as breath.
            float ray = textureLod(uNoise, vec2(u * 0.62 + f * 0.37 - t * 0.05, 0.31 + t * 0.021), 0.0).r * 0.42 + textureLod(uNoise, vec2(u * 1.9 + f * 0.21 + t * 0.04, 0.63 - t * 0.017), 0.0).g * 0.34 + textureLod(uNoise, vec2(az * 2.6 + f * 0.4 + t * 0.03, 0.17), 0.0).r * 0.24;
            ray = mix(smoothstep(0.32, 0.68, ray), 0.55, turned);
            float q = h / uAs.z / (0.36 + 0.9 * ray);
            float a = g * exp(-q * 1.45) * (1.0 - smoothstep(1.7, 2.2, up)) * (0.26 + 1.1 * ray) * smoothstep(0.0, 0.05, h) * smoothstep(near, near + 0.9, u) * (1.0 - smoothstep(4.2, 5.4, u)) * share;
            // A blush under the hem, then jade, aqua, the night's own blue, and lilac at the tips.
            vec3 ink = mix(uInks[0], uInks[1], smoothstep(0.02, 0.11, q));
            ink = mix(ink, uInks[2], smoothstep(0.10, 0.28, q));
            ink = mix(ink, uInks[3], smoothstep(0.24, 0.55, q));
            ink = mix(ink, uInks[4], smoothstep(0.55, 1.15, q));
            if (uOwn.x > 0.5) {
                // Never a blush in a line's own, that says something's wrong: gold at the hem, jade, teal, and the violet of the rings; deeper by day, as paint is on a pale sky.
                ink = mix(mix(vec3(0.94, 0.94, 0.52), vec3(1.0, 0.82, 0.30), uOwn.y), mix(vec3(0.50, 0.95, 0.74), vec3(0.24, 0.80, 0.60), uOwn.y), smoothstep(0.03, 0.14, q));
                ink = mix(ink, mix(vec3(0.36, 0.80, 0.92), vec3(0.14, 0.66, 0.76), uOwn.y), smoothstep(0.12, 0.32, q));
                ink = mix(ink, mix(vec3(0.50, 0.50, 0.97), vec3(0.38, 0.44, 0.90), uOwn.y), smoothstep(0.30, 0.62, q));
                ink = mix(ink, mix(vec3(0.64, 0.52, 0.96), vec3(0.54, 0.42, 0.88), uOwn.y), smoothstep(0.6, 1.15, q));
            }
            // The morning takes them from the hem up: peach, then rose; the lilac is the last to go.
            ink = mix(ink, mix(vec3(1.0, 0.74, 0.60), vec3(0.98, 0.64, 0.76), smoothstep(0.1, 0.7, q)), smoothstep(0.0, 0.36, turned * 1.5 - q * 0.75));
            sum += vec4(ink * a, a);
        }
    }
    gl_FragColor = sum * stride * 34.0;
}
`;

const clamp = (v) => Math.min(1, Math.max(0, v));
const ease = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t));
const between = (a, b, v) => ease((v - a) / (b - a));

const lastOf = (course) => course.calls?.last ?? course.notes.at(-1).beat; // the song's own last note, whichever part of it is flown

/**
 * The lights at a moment. `course`: the song; `beat`: where in it; `after`: seconds since its end; `dawn`: 0 to 1.
 * The last line begins under the darkest sky there is. A first breath of them comes a bar before the last note; that note, held, brings them down the
 * valley. They stand back for the fireworks, low; rise through the last sparks, and have the sky to themselves until the morning takes them, from the
 * hem up. Returns `{ much, near, tall, rose }`. `every`: on a flight whose night always has them (books/4.js) they don't stand back: they're there, clear, behind
 * the first firework, go on opening while the rest go up, and take twice as long to melt into the morning.
 */
export function lightsAt(course, { beat, after = 0, dawn = 0, every = false }) {
    const last = lastOf(course);
    const breath = between(last - 3.5, last - 0.5, beat);
    const held = between(last - 0.5, course.beats + 0.5, beat);
    if (every) {
        const opens = between(0.2, 3, after);
        const fills = between(1, 8.5, after);
        return {
            much: (0.12 * breath + 0.48 * held + 0.08 * opens + 0.32 * between(4.5, 9, after)) * (1 - between(0.1, 0.62, dawn)),
            near: 0.05 + 0.1 * breath + 0.4 * held + 0.1 * opens + 0.4 * fills,
            tall: 0.6 + 0.2 * breath + 0.5 * held + 0.15 * opens + 0.6 * fills - 0.5 * between(0, 0.6, dawn),
            rose: clamp(dawn / 0.6),
        };
    }
    const show = between(0.3, 2.4, after);
    const alone = between(5.8, 9, after);
    return {
        much: (0.12 * breath + 0.48 * held - 0.34 * show + 0.74 * alone) * (1 - between(0.1, 0.4, dawn)),
        near: 0.05 + 0.1 * breath + 0.4 * held - 0.25 * show + 0.7 * between(4.6, 10.5, after),
        tall: 0.6 + 0.2 * breath + 0.5 * held - 0.3 * show + 1.1 * between(5, 11.5, after) - 0.7 * between(0, 0.4, dawn),
        rose: clamp(dawn / 0.32),
    };
}

export const SHEETS = { film: [1024, 768, 1], wide: [576, 448, 3], phone: [288, 256, 3] }; // across, up, and in how many parts each painting of it is made
// They move slowly, so in the game a sheet lasts this long (s), melting into the next while the one after is painted, a part now and a part then: painted every frame they
// made each one 15 to 20 percent dearer on a phone, and laying them on the sky is only 3. A film has them whole, new every frame.
export const MELTS = 0.4;
export const HANGS = { film: [[7.4], [9.8]], game: [[7.4, 8.5, 9.6, 10.7, 11.8], [9, 9.4, 9.8, 10.2, 10.7]] }; // how they hang as the song ends, on a tall screen and on a wide one: chosen by eye, so no dark between two of them has a shape of its own

/**
 * Lights them: gives the thing to call each frame, once the hour's own light is set. `film`: as fine as they can be; `seed`: the flight's number, for how
 * they hang on this one. Each frame's `sails` is `sailing`, below. Null where the graphics can't hold the paint: that night has none.
 */
export function northernLights(U, { course, bake, keep, still = false, phone = false, film = false, every = false, aspect = 1, seed = 0 }) {
    const [across, up, turns] = SHEETS[film ? 'film' : phone ? 'phone' : 'wide'];
    const sheets = [0, 1, 2].slice(film ? 1 : 0).map(() => bake.sheet(across, up, { fine: true }));
    if (!sheets[0]) return null;
    const as = { value: new THREE.Vector4() };
    const uInks = inksOf();
    const paint = keep(bake.brush(CURTAINS, { uNoise: U.uNoise, uAs: as, uOwn: { value: new THREE.Vector2(0, 0) }, uInks }));
    const roll = dice(seed ^ 0x6e6f72);
    const hangs = HANGS[film ? 'film' : 'game'][aspect > 1 ? 1 : 0];
    const hung = hangs[Math.floor(roll() * hangs.length)];
    const hand = !film && roll() < 0.5 ? -1 : 1;
    // On every flight, so never the same two flights running: their colors, how wide they lie and how tall they stand are its number's too.
    const inks = every ? INKS[Math.floor(roll() * INKS.length)] : INKS[0];
    inks.forEach((ink, i) => uInks.value[i].set(...ink));
    const [jade, aqua] = inks === INKS[0] ? [JADE, AQUA] : [new THREE.Color(...inks[1]), new THREE.Color(...inks[2])];
    const [wide, high] = every ? [0.88 + 0.3 * roll(), 0.88 + 0.26 * roll()] : [1, 1];
    U.uNorthHow.value.set(hand * wide * (aspect > 1 ? 1.6 : 1), aspect > 1 ? 1.3 : 1, 0);
    const asNow = (now) => {
        const its = lightsAt(course, { ...now, every });
        return { ...its, tall: its.tall * high };
    };
    let after = 0;
    let turn = 0; // parts of the next sheet painted
    let melting = 0; // seconds since the last one was finished
    // Whole, once, before the song: nothing is made ready in the middle of it.
    as.value.set(hung, 0.05, 0.6, 0);
    paint(sheets[0]);
    U.uNorthSheet.value = U.uNorthWas.value = sheets[0].texture;
    U.uNorthMelt.value = 1;
    const last = lastOf(course);
    return ({ beat, dt, dawn, camera, plane, sails = 0 }) => {
        after = beat > course.beats ? after + dt : 0;
        const { much, near, tall, rose } = asNow({ beat, after, dawn });
        // By the song's own time, never the clock's, so a flight seen again has the same sky.
        U.uNorthHow.value.z = hung + PACE * (still ? 9.5 : Math.min(0, beat - course.beats) * course.secondsPerBeat + after);
        const swell = still ? 0 : HELD * U.uHeld.value * (1 - between(0, 1.5, after)); // a note that's held brings them on a little: from the flight's own state, so it's the same seen again
        U.uNorth.value.set(much * (1 + swell) * U.uStars.value, near, tall, rose);
        if (beat < last - 6 || rose >= 1) return;
        if (film) {
            as.value.set(U.uNorthHow.value.z, near, tall, rose);
            paint(sheets[1]);
            sheets.reverse();
            U.uNorthSheet.value = U.uNorthWas.value = sheets[0].texture;
        } else {
            melting += dt;
            if (turn === turns && melting >= MELTS) {
                sheets.unshift(sheets.pop()); // the next one is the newest, the newest the one before, and that one is painted over
                U.uNorthSheet.value = sheets[0].texture;
                U.uNorthWas.value = sheets[1].texture;
                turn = 0;
                melting = Math.min(melting - MELTS, MELTS / turns); // on from there: never the same picture twice
            }
            U.uNorthMelt.value = Math.min(1, melting / MELTS);
            if (turn < turns && melting >= (MELTS * turn) / turns) {
                if (!turn) {
                    // As they'll be when it's the one that's seen, half melted in.
                    const soon = 1.5 * MELTS;
                    const then = asNow({ beat: beat + soon / course.secondsPerBeat, after: beat > course.beats ? after + soon : 0, dawn });
                    as.value.set(U.uNorthHow.value.z + (still ? 0 : PACE * soon), then.near, then.tall, rose);
                }
                paint(sheets[2], turn / turns, (turn + 1) / turns);
                turn += 1;
            }
        }
        // A breath of them on the land: the edges that catch the light, and the mist.
        const lit = U.uNorth.value.x * (1 - rose);
        U.uRim.value.lerp(jade, 0.3 * lit);
        U.uFill.value.lerp(aqua, 0.1 * lit);
        U.uCloudLit.value.lerp(aqua, 0.3 * lit);
        const by = U.uNorthBy.value;
        if (plane) {
            const [x, y, z] = [plane.x - camera.position.x, plane.y - camera.position.y, plane.z - camera.position.z];
            const far = Math.hypot(x, y, z) || 1;
            by.set(x / far, y / far, z / far, 0.6 * (1 - between(0, 2, after)) + 0.4 * sails); // none while it's out of the picture
        }
    };
}

// The sky is the lights' alone; then, as the first rose comes, the plane sails in under the last of them, small and far off, and round behind you, before it
// comes home over your shoulder (index.js, homeward). In seconds from the first light.
const SOARS = [-1.4, 2.6];
const WAY = [[1.35, 0.72, 33], [0.81, 0.61, 33], [0.27, 0.48, 32], [-0.27, 0.41, 30], [-0.81, 0.4, 27], [-1.35, 0.46, 24]]; // across the picture and up it (-1 to 1), and how far off
const along = (k) => {
    const at = clamp(k) * (WAY.length - 1);
    const i = Math.min(WAY.length - 2, Math.floor(at));
    const t = at - i;
    const p = (j) => WAY[Math.min(WAY.length - 1, Math.max(0, j))];
    return [0, 1, 2].map((a) => 0.5 * (2 * p(i)[a] + (p(i + 1)[a] - p(i - 1)[a]) * t + (2 * p(i - 1)[a] - 5 * p(i)[a] + 4 * p(i + 1)[a] - p(i + 2)[a]) * t * t + (3 * p(i)[a] - p(i - 1)[a] - 3 * p(i + 1)[a] + p(i + 2)[a]) * t * t * t));
};
/** How much of its own clear sky the plane has as it comes, 0 to 1: by the clock that brings it, for where it was till then is no place in the picture. */
export const sailing = (after, light) => between(0, 0.8, after - light - SOARS[0]);
/** Where the plane sails under the last of the lights, `after` seconds from the last note, the morning coming at `light`: `[across, up, off]`, as WAY; null when it isn't there. */
export function soaring(after, light) {
    const k = (after - light - SOARS[0]) / (SOARS[1] - SOARS[0]);
    return k <= 0 || k >= 1 ? null : along(k + (0.6 * Math.sin(k * 2 * Math.PI)) / (2 * Math.PI)); // quick over the picture's edges, where it would be a sliver of a wing, and slow between them
}
