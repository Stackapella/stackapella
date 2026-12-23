// Two you may meet on the land (rare-guests.js). `stag`: a white one, once in a hundred flights, standing on the hill's crown; it lifts its head as your
// note reaches it, watches you all the way past, and is over the hill in three bounds. `fox`: it runs the bank after your plane's shadow, pounces
// where the shadow was, and sits down to watch you go.

import { BEASTS, beast } from '../life/beasts.js';
import { bake, clamp, ease, mix, TAU } from '../life/rig.js';
import { DROP, SMOKE } from '../life/spray.js';
import { halfWide, levelAt, pigment, placeFor, softly } from './rare-guests-kit.js';

const { deer: DEER, horse: HORSE } = BEASTS;

/** A red deer's build: deep in the chest, a mane on the throat, and a crown of twelve points. */
const STAG = {
    ...DEER,
    body: [[-0.46, 0.88, 0.03, 0.03], [-0.42, 0.87, 0.11, 0.09], [-0.32, 0.85, 0.165, 0.125], [-0.13, 0.81, 0.145, 0.115], [0.07, 0.79, 0.175, 0.13], [0.21, 0.81, 0.205, 0.13], [0.31, 0.85, 0.16, 0.1], [0.37, 0.88, 0.07, 0.05]],
    neck: { root: [0.17, 0.85], long: 0.56, run: 0.8, up: 1.1, down: -0.95, thick: [[0.13, 0.08], [0.165, 0.098], [0.12, 0.07], [0.07, 0.05]] },
    head: { long: 0.25, run: -0.3, up: -0.42, down: -1.15, thick: [[0.055, 0.046], [0.066, 0.052], [0.046, 0.036], [0.032, 0.027], [0.019, 0.019]] },
    fore: { ...DEER.fore, thick: [0.07, 0.042, 0.027, 0.02, 0.022, 0.018, 0.026] },
    hind: { ...DEER.hind, thick: [0.115, 0.062, 0.034, 0.022, 0.024, 0.019, 0.026] },
    antlers: false,
};
// Each antler's beam, then its points: `[back, up, out]` from the brow.
const BEAM = [[0, 0, 0.012], [-0.07, 0.1, 0.075], [-0.12, 0.24, 0.16], [-0.1, 0.39, 0.215], [-0.02, 0.52, 0.215]];
const POINTS = [[[-0.015, 0.02, 0.02], [0.1, 0.055, 0.045], [0.15, 0.14, 0.055]], [[-0.055, 0.085, 0.06], [0.06, 0.14, 0.09], [0.1, 0.22, 0.1]], [[-0.12, 0.24, 0.16], [-0.01, 0.27, 0.215], [0.04, 0.36, 0.23]], [[-0.1, 0.39, 0.215], [-0.18, 0.46, 0.225], [-0.2, 0.55, 0.22]], [[-0.07, 0.45, 0.217], [-0.075, 0.54, 0.27], [-0.05, 0.62, 0.29]]];

/** Its head and neck turned toward one side by `yaw`, the further up the more. */
function turnHead(shape, yaw, from, to) {
    const { root, at } = shape.crown;
    const long = Math.hypot(at[0] - root[0], at[1] - root[1]) || 1;
    for (let i = from; i < to; i++) {
        const [s, y, b] = [shape.position[i * 3], shape.position[i * 3 + 1], -shape.position[i * 3 + 2]];
        const k = clamp(Math.hypot(b - root[0], y - root[1]) / long, 0, 1) ** 1.5;
        const a = yaw * k;
        const f = b - root[0];
        shape.position[i * 3] = s * Math.cos(a) + f * Math.sin(a);
        shape.position[i * 3 + 2] = -(root[0] + f * Math.cos(a) - s * Math.sin(a));
    }
}

function stagAt(ph, pose, yaw = 0) {
    const shape = beast(STAG, ph, pose);
    const first = shape.paint.length;
    const { at: [pf, py], dir } = shape.crown;
    const brow = [pf - dir[1] * 0.05 + dir[0] * 0.03, py + dir[0] * 0.05 + dir[1] * 0.03];
    // They stand to the head, not the sky: lowered, the whole crown goes with it.
    const tip = Math.atan2(dir[1], dir[0]) + 0.42;
    const put = ([b, u, o], s, thin, paint) => [brow[0] + b * Math.cos(tip) - u * Math.sin(tip), brow[1] + b * Math.sin(tip) + u * Math.cos(tip), thin, thin, s * o, paint];
    for (const s of [-1, 1]) {
        shape.tube(BEAM.map((p, i) => put(p, s, 0.021 - 0.0032 * i, 1 + 0.08 * i)), 5);
        for (const line of POINTS) shape.tube(line.map((p, i) => put(p, s, [0.014, 0.011, 0.004][i], 1.05 + 0.25 * i)), 4);
    }
    if (yaw) {
        turnHead(shape, yaw, shape.crown.from, shape.crown.to);
        turnHead(shape, yaw, first, shape.paint.length);
    }
    return shape;
}
const [BOUND, GRAZE, PROUD, TO_LEFT, TO_RIGHT] = [0, 1, 2, 3, 4];
export const stagClips = () => [
    (ph) => stagAt(ph, { gait: 1 }),
    (ph) => stagAt(ph, { gait: 0, head: -0.93 + 0.04 * Math.sin(ph * TAU), chew: 1 }),
    (ph) => stagAt(ph, { gait: 0, head: 1 + 0.03 * Math.sin(ph * TAU) }),
    (ph) => stagAt(ph, { gait: 0, head: 0.96 + 0.03 * Math.sin(ph * TAU) }, -1.25),
    (ph) => stagAt(ph, { gait: 0, head: 0.96 + 0.03 * Math.sin(ph * TAU) }, 1.25),
];

export function stag({ scene, U, keep, phone, still, roll, lay, beat, BEAT, pace, high, taken, clear, air, lead, lasts, world }) {
    const size = 3;
    // Where you see it best: on the highest level ground near the way, some way on when its note comes.
    const reach = clamp((pace * 4.4 + 9) / BEAT, 5, 14);
    const seen = halfWide(phone, 13 + 9) - 1.4; // in the picture till it goes
    let easy = false; // in a country with little level ground, any dry place will do
    const look = {
        from: beat + reach - 2.5, to: beat + reach + 4, near: 3.2, far: Math.max(5.6, Math.min(9.5, seen)), tries: 360, room: 1.4, wider: { from: beat + reach + 3, to: beat + reach + 11, near: 2.6, far: 11, room: 0.8 },
        judge(x, b, side) {
            if (lay.shore(x, b) < (easy ? 0.6 : 1) || (!easy && !levelAt(lay, x, b, BEAT))) return null;
            const y = lay.height(x, b);
            // Nothing of the land between it and you.
            for (const k of [0.25, 0.5, 0.75]) if (!easy && lay.height(mix(lay.path(beat), x, k), mix(beat, b, k)) > y + 0.6) return null;
            // And whole in a phone's picture from its note until it goes.
            let score = Math.min(y, 5);
            for (const t of [0.5, 2, 3.6]) {
                const far = (b - beat) * BEAT - t * pace + 12;
                score -= 3 * Math.max(0, Math.abs(x - lay.path(beat + (t * pace) / BEAT)) - (halfWide(phone, far) * 0.92 - 2.1)) + (t === 2 ? 0.08 * Math.max(0, far - 26) : 0);
            }
            // Its crown against the sky or the water, not a bank: where the look past its head comes down.
            const [eyeB, eyeX, eyeY] = [beat + (2 * pace - 12) / BEAT, lay.path(beat + (2 * pace) / BEAT), high * 0.5 + 3];
            for (let k = 1.15; k < 3.4; k += 0.15) {
                const [bx, bb] = [mix(eyeX, x, k), mix(eyeB, b, k)];
                if (lay.height(bx, bb) < mix(eyeY, y + size * 1.25, k)) continue;
                if (lay.shore(bx, bb) > 0) score -= 2.2 / k;
                break;
            }
            return score;
        },
    };
    let spot = placeFor({ roll, lay, clear }, look);
    if (!spot) {
        easy = true;
        spot = placeFor({ roll, lay, clear }, { ...look, from: beat + reach - 2, to: beat + reach + 8, near: 2.4, far: 12, room: 0.7 });
    }
    if (!spot) return { things: [], run() {} };
    const { x, b, side } = spot;
    for (let k = 0; k < 6; k++) taken(mix(x, lay.path(b - k), k * 0.12), b - k * 0.9, 2.6);
    for (let k = 1; k < 5; k++) taken(x + side * k * 2.2, b + k * 0.5, 2.2);
    const y = lay.height(x, b);
    const before = scene.children.length;
    const herd = bake(U, stagClips(), { keep, pale: 1 }).herd(scene, 1);
    const { wash, glow } = softly(herd, { keep });
    herd.dress(0, pigment(0xfdf8ee), pigment(0x9a7552));
    const facing = side * (Math.PI / 2 - 0.5); // three quarters on, its head toward the way
    const stride = STAG.reach / STAG.duty * size;
    let puffed = 0;
    const leaves = lasts - 2.9;
    return {
        things: scene.children.slice(before), // itself and its shadow
        rest: () => herd.commit(0),
        run(t, now, camera, plane, dt) {
            const time = still ? 0 : U.uTime.value;
            const up = ease((t + 0.5) / 0.9);
            wash.value = still ? 1 : ease((t + lead) / 1.3) * (1 - ease((t - lasts + 0.7) / 0.6));
            glow.value = 0.2 + 0.42 * Math.max(U.uNight.value, 0.7 * U.uDusk.value); // white, in whatever light there is
            const to = plane ? Math.atan2(-(plane.x - x), -(plane.z + b * BEAT)) : 0;
            const off = Math.atan2(Math.sin(to - facing), Math.cos(to - facing));
            const go = still ? 0 : Math.max(0, t - leaves);
            if (go <= 0) {
                // Its head goes with you, all the way past.
                const turned = clamp(Math.abs(off) / 1.25, 0, 1) * ease((t - 0.7) / 1.1);
                herd.put(0, up < 1
                    ? { x, y, z: -b * BEAT, heading: facing, size, clip: GRAZE, phase: time * 0.12, other: PROUD, over: up, shade: wash.value }
                    : { x, y, z: -b * BEAT, heading: facing, size, clip: PROUD, phase: time * 0.16, other: off < 0 ? TO_RIGHT : TO_LEFT, over: turned, shade: wash.value });
                // Its breath, in the cool of the evening.
                if (!still && t > 0.8 + puffed * 1.7 && puffed < 3 && (U.uDusk.value + U.uNight.value > 0.4 || world === 'winter')) {
                    puffed += 1;
                    const a = facing + off * turned;
                    for (let q = 0; q < 3; q++) air.throw(SMOKE, [x - Math.sin(a) * size * 0.62, y + size * 1.22, -b * BEAT - Math.cos(a) * size * 0.62], [-Math.sin(a) * (0.7 + 0.3 * q), 0.12, -Math.cos(a) * 0.7], 1.7, 0.12, 0.8, 0.12);
                }
                herd.commit(1);
                return;
            }
            // A gather, and it's gone over the hill: long, slow bounds, all four feet off the ground at once.
            const turn = Math.atan2(Math.sin(-side * 1.02 - facing), Math.cos(-side * 1.02 - facing));
            const heading = facing + turn * ease(go / 0.75);
            const run = Math.max(0, go - 0.35);
            const gone = (run < 0.6 ? (run * run) / 1.2 : run - 0.3) * 1.45; // strides
            const far = gone * stride * 0.62;
            const [x1, z1] = [x - Math.sin(-side * 1.02) * far, -b * BEAT - Math.cos(-side * 1.02) * far];
            const ground = lay.height(x1, -z1 / BEAT);
            const hop = 0.55 * ease(run * 2) * Math.max(0, Math.cos((gone - 0.88) * TAU)) * size;
            herd.put(0, { x: x1, y: ground + hop - (go < 0.35 ? 0.12 * Math.sin((go / 0.35) * Math.PI) : 0), z: z1, heading, size, pitch: 0.16 * ease(run * 2) * Math.sin((gone - 0.88) * TAU) * -1, clip: BOUND, phase: gone + 0.62, other: PROUD, over: 1 - ease(run / 0.35), ground });
            herd.commit(1);
        },
    };
}

/** All ears and brush: long and low, black stockings, a white bib and a white tip. */
const FOX = {
    ...HORSE,
    body: [[-0.6, 0.61, 0.03, 0.03], [-0.55, 0.6, 0.09, 0.08], [-0.38, 0.59, 0.145, 0.115], [-0.1, 0.565, 0.125, 0.1], [0.16, 0.56, 0.15, 0.11], [0.34, 0.59, 0.135, 0.1], [0.43, 0.62, 0.085, 0.07], [0.47, 0.64, 0.035, 0.035]],
    neck: { root: [0.3, 0.6], long: 0.34, run: 0.36, up: 0.95, down: -0.75, thick: [[0.09, 0.07], [0.135, 0.105], [0.12, 0.1], [0.098, 0.09]] },
    head: { long: 0.35, run: -0.16, up: -0.12, down: -1.05, thick: [[0.085, 0.09], [0.115, 0.13], [0.062, 0.06], [0.034, 0.033], [0.02, 0.02]] },
    fore: { root: [0.29, 0.46], bones: [0.2, 0.18], pastern: 0.075, wide: 0.055, thick: [0.07, 0.044, 0.03, 0.023, 0.025, 0.023, 0.03], paint: 1 },
    hind: { hip: [-0.42, 0.58], thigh: 0.17, bones: [0.205, 0.19], pastern: 0.075, wide: 0.06, thick: [0.115, 0.058, 0.034, 0.025, 0.027, 0.024, 0.03], paint: 1 },
    ears: 0.2, mane: 0, tail: 'none', duty: 0.3, reach: 0.82, lift: [0.2, 0.17], step: [0, 0.1, 0.44, 0.57],
};
// Sat down: haunches on the ground, straight in the forelegs, its chest out.
const SITTING = {
    ...FOX,
    body: [[-0.34, 0.12, 0.035, 0.035], [-0.31, 0.17, 0.12, 0.11], [-0.2, 0.27, 0.19, 0.155], [-0.03, 0.44, 0.165, 0.125], [0.1, 0.6, 0.16, 0.12], [0.18, 0.73, 0.135, 0.105], [0.21, 0.82, 0.09, 0.08], [0.22, 0.86, 0.04, 0.04]],
    neck: { ...FOX.neck, root: [0.15, 0.74], long: 0.34, up: 1.2 },
    fore: { ...FOX.fore, root: [0.17, 0.56], bones: [0.27, 0.22] },
    hind: { ...FOX.hind, hip: [-0.22, 0.25], thigh: 0.16, bones: [0.13, 0.12], thick: [0.15, 0.09, 0.045, 0.028, 0.028, 0.026, 0.03] },
};
function foxAt(ph, { sits = false, yaw = 0, air: flying = 0, ...pose }) {
    const spec = sits ? SITTING : FOX;
    const shape = beast(spec, ph, pose);
    // Its bib and the cream of its cheeks.
    for (let i = shape.crown.from; i < shape.crown.to; i++) {
        const [s, y, f] = [shape.position[i * 3], shape.position[i * 3 + 1], -shape.position[i * 3 + 2]];
        const { root, at, dir } = shape.crown;
        const along = (f - at[0]) * dir[0] + (y - at[1]) * dir[1];
        const under = -(f - at[0]) * dir[1] * -1 + (y - at[1]) * dir[0] * -1;
        if (shape.paint[i] < 0.5 && ((along > 0.02 && under > 0.012 && along < 0.3) || (along <= 0.02 && y < mix(root[1], at[1], 0.5) - 0.03 && Math.abs(s) < 0.09))) shape.paint[i] = 2;
    }
    if (yaw) turnHead(shape, yaw, shape.crown.from, shape.crown.to);
    // The brush, as long as the rest of it: it streams, or lies round its feet.
    const [bf, by] = [spec.body[0][0] + 0.03, spec.body[0][1] + (pose.gait ? 0.03 : 0)];
    const rows = [];
    for (let i = 0; i <= 7; i++) {
        const k = i / 7;
        const wide = 0.034 + 0.092 * Math.sin(Math.min(1, k * 1.02) ** 0.8 * Math.PI * 0.9);
        const [f, y, s] = sits
            ? [bf - 0.05 - 0.2 * Math.sin(k * 2.4) + 0.42 * k * k, Math.max(0.085, by - 0.06 * k), 0.05 + 0.34 * Math.sin(k * 1.9)]
            : [bf - 0.72 * k, by + (0.05 - 0.2 * flying) * Math.sin(k * 2.2) - 0.12 * k * k + 0.075 * k * Math.sin(TAU * (ph - 0.15 - k * 0.6)) * (pose.gait ? 1 : 0.3), 0.03 * k * Math.sin(TAU * ph)];
        rows.push([f, y, i === 7 ? 0.012 : wide, i === 7 ? 0.012 : wide, s, k > 0.72 ? 2 : k > 0.55 ? 0.35 : 0.08]);
    }
    shape.tube(rows, 8);
    return shape;
}
const [GALLOP, STAND, SIT, SIT_LOOK] = [0, 1, 2, 3];
export const foxClips = () => [
    (ph) => foxAt(ph, { gait: 1 }),
    (ph) => foxAt(ph, { gait: 0, head: 0.5 + 0.1 * Math.sin(ph * TAU) }),
    (ph) => foxAt(ph, { sits: true, gait: 0, head: 1 + 0.03 * Math.sin(ph * TAU) }),
    (ph) => foxAt(ph, { sits: true, gait: 0, head: 1 + 0.03 * Math.sin(ph * TAU) }, 0),
];

/** One that runs the bank ahead of you: along the dry ground, from side to side after your shadow, with a spring now and then; and at last it sits and watches. */
function runs({ scene, U, keep, phone, still, roll, lay, beat, BEAT, spb, pace, taken, clear, air, lead, lasts, world }, { clips, size, coat, points, spec, leaps: LEAPS, stops, hops, pale, glows, wind }) {
    const snow = world === 'winter';
    const before = scene.children.length;
    const herd = bake(U, clips, { keep, pale }).herd(scene, 1);
    const { wash, glow } = softly(herd, { keep });
    herd.dress(0, pigment(coat), pigment(points));
    const step = pace / BEAT; // beats a second you go
    const ahead = (phone ? 9 : 7) / BEAT;
    const placeAt = (t) => {
        // Beats along: it comes up from beside you to well ahead, keeps there, and slows to a stop.
        const s = Math.min(t, stops);
        const run = s + (t > stops ? 0.45 * (1 - Math.exp(-(t - stops) / 0.45)) : 0);
        return beat + run * step + ahead + 0.8 * Math.sin(s * 0.8) + 0.8 * ease((s + lead) / 3) + 1.1 * ease((s - stops + 2) / 2); // a last dash, to have time to watch you come
    };
    // Its line: along the dry ground nearest the way on one side, smoothed, so it's a run and not a scramble.
    const [from, to] = [beat - lead / spb - 1, beat + (lasts + 9) / spb + 8];
    const n = Math.ceil((to - from) * 2);
    const sides = [-1, 1].map((side) => {
        const line = Array.from({ length: n + 1 }, (_, i) => {
            const b = from + i / 2;
            const good = phone ? 3 : 4;
            for (let k = 0; k < 46; k++) {
                const off = k < 10 ? good + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.35 : good + (k - 5) * 0.35; // nearest to where it's best seen
                const x = lay.path(b) + side * off;
                if (lay.shore(x, b) > 0.7 && !clear(x, b, 0.6)) return x;
            }
            return lay.path(b) + side * 14;
        });
        const soft = line.map((_, i) => { let [sum, all] = [0, 0]; for (let j = -5; j <= 5; j++) { const w = Math.exp(-(j * j) / 9); sum += line[clamp(i + j, 0, n)] * w; all += w; } return sum / all; });
        // How well it's seen, and how rough its way: where it runs, and most of all where it sits.
        let bad = 0;
        for (let t = 0; t <= stops + 1; t += 0.5) {
            const b = placeAt(t);
            const i = clamp(Math.round((b - from) * 2), 1, n);
            bad += (t > stops - 0.5 ? 3 : 1) * Math.max(0, Math.abs(soft[i] - lay.path(beat + Math.max(t, 0) * step)) - 4) + 0.5 * Math.abs(lay.height(soft[i], b) - lay.height(soft[i - 1], b - 0.5));
        }
        return { side, soft, bad };
    });
    const which = roll();
    const { side, soft } = Math.abs(sides[0].bad - sides[1].bad) < 1.2 ? sides[which < 0.5 ? 0 : 1] : sides[0].bad < sides[1].bad ? sides[0] : sides[1];
    const lineAt = (b) => { const f = clamp((b - from) * 2, 0, n - 0.001); const i = Math.floor(f); return mix(soft[i], soft[i + 1], ease(f - i)); };
    for (let b = from; b < to - 4; b += 0.5) taken(lineAt(b), b, 1.1);
    const stride = (spec.reach / spec.duty) * size;
    // After the shadow, from side to side: you see all of it, never only its tail.
    const hand = roll() < 0.5 ? -1 : 1;
    const weaves = (t) => hand * 1.9 * Math.sin(Math.min(t, stops) * wind + 0.4) + side * 0.4;
    // Where it is across the land, half second by half second: in your picture and never in the water, and then drawn as one easy line.
    const steps = Math.ceil((stops + lead) / 0.4) + 2;
    const spots = Array.from({ length: steps }, (_, i) => {
        const t = i >= steps - 3 ? stops + 2 : i * 0.4 - lead; // the last is where it sits
        const b = placeAt(t);
        const middle = lay.path(beat + Math.max(t, 0) * step);
        const wide = halfWide(phone, (b - beat) * BEAT - Math.max(t, 0) * pace + 12) * 0.74;
        const x = lineAt(b);
        const dry = [weaves(t), weaves(t) * 0.5, 0, -side * 0.7, -side * 1.4, -side * 2.1].map((off) => x + off).filter((at) => lay.shore(at, b) > 0.5);
        return dry.reduce((best, at) => (Math.abs(at - middle) - wide < Math.max(0, Math.abs(best - middle) - wide) - 0.01 ? at : best), dry[0] ?? x);
    });
    const eased = spots.map((_, i) => { const at = (k) => spots[clamp(k, 0, steps - 1)]; return i >= steps - 3 ? spots[steps - 3] : 0.4 * at(i) + 0.22 * (at(i - 1) + at(i + 1)) + 0.08 * (at(i - 2) + at(i + 2)); });
    const across = (t) => {
        const f = clamp((Math.min(t, stops) + lead) / 0.4, 1, steps - 3);
        const i = Math.floor(f);
        const [a, b, c, d] = [eased[i - 1], eased[i], eased[i + 1], eased[Math.min(steps - 1, i + 2)]];
        const u = f - i;
        return b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
    };
    let last = null;
    let gone = roll();
    let kicked = -1;
    return {
        things: scene.children.slice(before), // itself and its shadow
        rest: () => herd.commit(0),
        run(t, now, camera, plane, dt) {
            wash.value = still ? 1 : ease((t + lead) / 0.9) * (1 - ease((t - lasts + 0.7) / 0.6));
            glow.value = glows + 0.2 * U.uNight.value;
            const b = placeAt(still ? stops + 2 : t);
            const x = across(still ? stops : t);
            const b1 = placeAt((still ? stops + 2 : t) + 0.12);
            const x1 = across(still ? stops : t + 0.12);
            const speed = Math.hypot(x1 - x, (b1 - b) * BEAT) / 0.12;
            gone += (last === null ? 0 : Math.hypot(x - last[0], (b - last[1]) * BEAT)) / stride;
            last = [x, b];
            const ground = lay.height(x, b);
            const heading = Math.atan2(-(x1 - x), Math.max(0.05, (b1 - b) * BEAT));
            const rise = (lay.height(x1, b1) - ground) / Math.max(0.2, speed * 0.12);
            const leap = still ? null : LEAPS.find(([at, long]) => t > at && t < at + long);
            const sat = still ? 1 : ease((t - stops - 0.35) / 0.55);
            if (sat > 0) {
                // It comes about as it sits, and its face stays on you all the way past.
                const face = plane ? Math.atan2(-(plane.x - x), -(plane.z + b * BEAT)) : 0;
                herd.put(0, { x, y: ground, z: -b * BEAT, heading: face * (still ? 1 : ease((t - stops - 0.25) / 1.1)), size, clip: STAND, phase: U.uTime.value * 0.15, other: SIT, over: sat });
                herd.commit(1);
                return;
            }
            const run = ease(speed / 2.5);
            if (leap) {
                // Haunches first, then up in an arch and nose down on the place where the shadow was.
                const u = (t - leap[0]) / leap[1];
                const up = 4 * u * (1 - u) * leap[2];
                herd.put(0, { x, y: ground + up, z: -b * BEAT, heading, size, pitch: 0.85 * Math.cos(u * Math.PI) * (u < 0.5 ? 1 : 1.15), clip: GALLOP, phase: mix(0.62, 0.86, ease(u)), ground });
                if (kicked < 1 && u > 0.9) { kicked = 1; for (let q = 0; q < (snow ? 12 : 5); q++) air.throw(DROP, [x + (roll() - 0.5) * 0.6, ground + 0.1, -b * BEAT - 0.5], [(roll() - 0.5) * 2.4, 1 + roll() * 2, -pace * 0.4], 0.7, snow ? 0.22 : 0.1, snow ? 0.4 : 0.05, 6); }
                gone = 0.86;
                herd.commit(1);
                return;
            }
            if (kicked === 1) kicked = -1;
            const hop = hops * run * Math.max(0, Math.cos((gone - 0.88) * TAU)) * size;
            herd.put(0, { x, y: ground + hop, z: -b * BEAT, heading, size, pitch: clamp(rise * 0.7, -0.35, 0.35), roll: 0, clip: GALLOP, phase: gone, other: STAND, over: 1 - run, ground });
            if (snow && !still && Math.floor(gone * 2) !== Math.floor((gone - speed * dt / stride) * 2)) for (let q = 0; q < 3; q++) air.throw(DROP, [x, ground + 0.08, -b * BEAT + 0.3], [(roll() - 0.5) * 1.6, 0.8 + roll(), -pace * 0.5], 0.5, 0.16, 0.34, 4);
            herd.commit(1);
        },
    };
}

export const fox = (on) => runs(on, { clips: foxClips(), size: 3.1, coat: 0xe2742c, points: 0x3a2521, spec: FOX, leaps: [[1.5, 0.95, 2.1], [3.9, 0.85, 1.6]], stops: 5.2, hops: 0.16, pale: 0.6, glows: 0.16, wind: 1.55 });

/** A white hare: long behind, all ears, and its ears' tips black. */
const HARE = {
    ...FOX,
    body: [[-0.47, 0.42, 0.04, 0.04], [-0.42, 0.44, 0.13, 0.12], [-0.26, 0.47, 0.185, 0.155], [-0.05, 0.46, 0.165, 0.135], [0.14, 0.43, 0.145, 0.115], [0.28, 0.44, 0.115, 0.09], [0.35, 0.47, 0.05, 0.05]],
    neck: { root: [0.24, 0.48], long: 0.2, run: 0.5, up: 1, down: -0.6, thick: [[0.08, 0.07], [0.105, 0.085], [0.1, 0.082], [0.085, 0.078]] },
    head: { long: 0.23, run: -0.2, up: -0.2, down: -1, thick: [[0.08, 0.075], [0.102, 0.092], [0.078, 0.07], [0.052, 0.052], [0.03, 0.035]] },
    fore: { root: [0.22, 0.38], bones: [0.17, 0.16], pastern: 0.06, wide: 0.05, thick: [0.055, 0.038, 0.028, 0.024, 0.026, 0.026, 0.034], paint: 0 },
    hind: { hip: [-0.32, 0.45], thigh: 0.19, bones: [0.24, 0.2], pastern: 0.12, wide: 0.075, thick: [0.135, 0.07, 0.036, 0.028, 0.032, 0.032, 0.045], paint: 0 },
    ears: 0.001, duty: 0.26, reach: 0.8, lift: [0.2, 0.2], step: [0, 0.05, 0.46, 0.5],
};
const UPRIGHT = {
    ...HARE,
    body: [[-0.27, 0.1, 0.04, 0.04], [-0.26, 0.15, 0.13, 0.13], [-0.18, 0.25, 0.185, 0.165], [-0.05, 0.4, 0.15, 0.13], [0.05, 0.54, 0.125, 0.11], [0.11, 0.65, 0.095, 0.085], [0.13, 0.7, 0.045, 0.045]],
    neck: { ...HARE.neck, root: [0.09, 0.64], long: 0.17, up: 1.3 },
    fore: { ...HARE.fore, root: [0.12, 0.5], bones: [0.21, 0.19] },
    hind: { ...HARE.hind, hip: [-0.18, 0.22], thigh: 0.12, bones: [0.12, 0.11] },
};
function hareAt(ph, { sits = false, back = 0, ...pose }) {
    const spec = sits ? UPRIGHT : HARE;
    const shape = beast(spec, ph, pose);
    const { at: [pf, py], dir } = shape.crown;
    // Its ears are half its face: up when it listens, laid back when it runs.
    const flop = pose.gait ? 0.12 * Math.sin(TAU * (ph - 0.2)) : 0.03 * Math.sin(TAU * ph);
    for (const s of [-1, 1]) {
        const lean = 1.72 + back + flop + (s > 0 ? 0.1 : 0);
        const base = [pf - dir[1] * 0.07 + dir[0] * 0.02, py + dir[0] * 0.07 + dir[1] * 0.02];
        shape.tube([0, 0.2, 0.5, 0.78, 0.94, 1].map((k, i) => [base[0] + Math.cos(lean + 0.25 * k) * 0.34 * k, base[1] + Math.sin(lean + 0.25 * k) * 0.34 * k, 0.016, [0.02, 0.042, 0.052, 0.036, 0.018, 0.004][i], s * (0.045 + 0.05 * k), k > 0.7 ? 1 : 0.04]), 6);
    }
    const [bf, by] = spec.body[0];
    shape.tube([[bf + 0.05, by + 0.02, 0.05, 0.05], [bf - 0.03, by + 0.05, 0.075, 0.07], [bf - 0.09, by + 0.07, 0.02, 0.02]].map(([f, y, up, across]) => [f, y, up, across, 0, 2]), 7);
    return shape;
}
export const hareClips = () => [
    (ph) => hareAt(ph, { gait: 1, back: 0.85 }), (ph) => hareAt(ph, { gait: 0, head: 0.4 }),
    (ph) => hareAt(ph, { sits: true, gait: 0, head: 1 + 0.03 * Math.sin(ph * TAU) }), (ph) => hareAt(ph, { sits: true, gait: 0, head: 1 }),
];
export const hare = (on) => runs(on, { clips: hareClips(), size: 2.6, coat: on.world === 'winter' ? 0xe6d8c6 : 0xb98a5e, points: 0x2a2224, spec: HARE, leaps: [[0.9, 0.6, 1.3], [2.9, 0.62, 1.5]], stops: 4.6, hops: 0.42, pale: 0.35, glows: 0.16, wind: 2.3 });
