// Two you may meet on the land (rare-guests.js). `fox`: it runs the bank after your plane's shadow, pounces where the shadow was, and sits down to watch you go. `hare`: a small one
// in the grass. The white stag is painted (rare-guests-stag.js).

import { BEASTS, beast } from '../life/beasts.js';
import { bake, clamp, ease, mix, TAU } from '../life/rig.js';
import { DROP } from '../life/spray.js';
import { eyeAt, halfWide, pigment, softly } from './rare-guests-kit.js';

const { horse: HORSE } = BEASTS;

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
function runs({ scene, U, keep, phone, still, roll, lay, beat, BEAT, spb, pace, high, taken, clear, air, lead, lasts, world, whole, way = null }, { clips, size, coat, points, spec, leaps: LEAPS, stops, hops, pale, glows, wind }) {
    const snow = world === 'winter';
    const before = scene.children.length;
    const herd = bake(U, clips, { keep, pale, stands: phone && whole, way }).herd(scene, 1);
    const { wash, glow } = softly(herd, { keep });
    herd.dress(0, pigment(coat), pigment(points));
    const step = pace / BEAT; // beats a second you go
    let ahead = (phone ? 9 : 7) / BEAT;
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
    const stride = (spec.reach / spec.duty) * size;
    // After the shadow, from side to side: you see all of it, never only its tail.
    const hand = roll() < 0.5 ? -1 : 1;
    const weaves = (t) => hand * 1.9 * Math.sin(Math.min(t, stops) * wind + 0.4) + side * 0.4;
    // Where it is across the land, half second by half second: in your picture and never in the water, and then drawn as one easy line.
    const steps = Math.ceil((stops + lead) / 0.4) + 2;
    const times = Array.from({ length: steps }, (_, i) => (i >= steps - 3 ? stops + 2 : i * 0.4 - lead)); // the last is where it sits
    const apart = phone && whole;
    if (!apart) for (let b = from; b < to - 4; b += 0.5) taken(lineAt(b), b, 1.1);
    const spots = apart ? inTheRight() : times.map((t) => {
        const b = placeAt(t);
        const middle = lay.path(beat + Math.max(t, 0) * step);
        const wide = halfWide(phone, (b - beat) * BEAT - Math.max(t, 0) * pace + 12) * 0.74;
        const x = lineAt(b);
        const dry = [weaves(t), weaves(t) * 0.5, 0, -side * 0.7, -side * 1.4, -side * 2.1].map((off) => x + off).filter((at) => lay.shore(at, b) > 0.5);
        return dry.reduce((best, at) => (Math.abs(at - middle) - wide < Math.max(0, Math.abs(best - middle) - wide) - 0.01 ? at : best), dry[0] ?? x);
    });
    /**
     * In a phone's picture the way itself is the plane's and its rings': it runs right of them, where there's dry ground, nothing of the land's before it, and it can be found; further ahead, if that's
     * where such ground is.
     */
    function inTheRight() {
        let best = null;
        for (const far of [13, 18, 24, 9, 15, 21, 28, 33, 39, 45, 51]) {
            ahead = far / BEAT;
            if (best?.bad < 8) break; // good enough: dry, seen and near
            let bad = far * 0.1;
            let was = null;
            const line = times.map((t) => {
                const b = placeAt(t);
                const now = beat + Math.min(t, stops) * step; // where it's seen from as it gets there
                const eye = eyeAt({ lay, high, BEAT }, now);
                const off = (b - now) * BEAT + 12;
                const want = 0.235 + 0.07 * Math.sin(Math.min(t, stops) * wind * 1.4 + 0.4); // from side to side, so it's its flank you see
                const looks = [0, 0.03, -0.03, 0.06, -0.06, 0.085, -0.085, 0.12, 0.16, 0.2].map((more) => {
                    const slope = clamp(want + more, 0.15, Math.max(0.2, 0.34 - 1.8 / off - (t > stops ? 0.04 : 0))); // all of it, head to tail
                    const x = eye.x + (slope + eye.turn) * off;
                    const y = lay.height(x, b) + 1;
                    const hidden = [0.2, 0.35, 0.5, 0.62, 0.75, 0.86, 0.94].filter((k) => lay.height(mix(eye.x, x, k), mix(now - 12 / BEAT, b, k)) > mix(eye.y, y, k)).length;
                    const behind = [0.2, 0.3, 0.4, 0.5, 0.6, 0.72, 0.84].filter((k) => { const [there, by] = [mix(eye.x, x, k), mix(now - 12 / BEAT, b, k)]; return clear(there, by, 1.6) && mix(eye.y, y, k) - lay.height(there, by) < 7; }).length; // a barn, a tree; it's seen over what's low
                    const low = Math.max(0, (eye.y - y + 1) / off - 0.27); // so low in the picture it would be gone before the foot cut it off
                    return { x, cost: 60 * low + 4 * [-0.6, 0, 0.6].filter((on) => lay.shore(x, b + on) < 0.7).length + (clear(x, b, 0.6) ? 12 : 0) + 5 * hidden + 5 * behind + (way ? 40 * way.behind(now, { x, y, z: -b * BEAT, tall: size * 0.9, wide: size }) : 0) + 12 * Math.abs(more) + (was === null ? 0 : 0.25 * Math.abs(x - was)) };
                });
                const one = looks.reduce((a, c) => (c.cost < a.cost ? c : a));
                bad += one.cost * (t > -1 ? 1 : 0.4);
                was = one.x;
                return one.x;
            });
            if (!best || bad < best.bad) best = { bad, ahead, line };
        }
        ahead = best.ahead;
        best.line.forEach((x, i) => {
            const b = placeAt(times[i]);
            taken(x, b, 1.4);
            // Nor anything grown before it, from where it's seen: as it runs, and as it sits and you come up to it.
            for (const late of i < times.length - 1 ? [0] : [0, 1, 2]) {
                const now = beat + (Math.min(times[i], stops) + late) * step;
                const eye = eyeAt({ lay, high, BEAT }, now).x;
                for (const k of [0.4, 0.55, 0.68, 0.79, 0.89, 0.95]) taken(mix(eye, x, k), mix(now - 12 / BEAT, b, k), 0.8 + 1.6 * k);
            }
        });
        return best.line;
    }
    const eased = spots.map((_, i) => { const at = (k) => spots[clamp(k, 0, steps - 1)]; return i >= steps - 3 ? spots[steps - 3] : 0.4 * at(i) + 0.22 * (at(i - 1) + at(i + 1)) + 0.08 * (at(i - 2) + at(i + 2)); });
    const across = (t) => {
        const f = clamp((Math.min(t, stops) + lead) / 0.4, 1, steps - 3);
        const i = Math.floor(f);
        const [a, b, c, d] = [eased[i - 1], eased[i], eased[i + 1], eased[Math.min(steps - 1, i + 2)]];
        const u = f - i;
        return b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
    };
    // A stream that can't be gone round is what it leaps over; one too wide for that it splashes through, its feet on no deeper than its hocks.
    const wet = (t) => apart && lay.shore(across(t), placeAt(t)) < 0.35;
    const floor = (x, b) => (apart ? Math.max(lay.height(x, b), lay.water(b) - 0.5) : lay.height(x, b));
    const leaps = [...LEAPS];
    for (let t = 0.2; t < stops - 0.4; t += 0.05) {
        if (!wet(t)) continue;
        const start = t;
        while (t < stops && wet(t)) t += 0.05;
        const long = t - start + 0.24;
        if (long > 1.35) continue;
        for (let i = leaps.length - 1; i >= 0; i--) if (leaps[i][0] < start + long + 0.3 && leaps[i][0] + leaps[i][1] > start - 0.4) leaps.splice(i, 1);
        leaps.push([start - 0.12, Math.max(0.6, long), 1.5 + 0.6 * long]);
    }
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
            const ground = floor(x, b);
            const heading = Math.atan2(-(x1 - x) * (apart ? 1.6 : 1), Math.max(0.05, (b1 - b) * BEAT));
            const rise = (floor(x1, b1) - ground) / Math.max(0.2, speed * 0.12);
            const leap = still ? null : leaps.find(([at, long]) => t > at && t < at + long);
            const sat = still ? 1 : ease((t - stops - 0.35) / 0.55);
            if (sat > 0) {
                // It comes about as it sits, and its face stays on you all the way past.
                const face = plane ? Math.atan2(-(plane.x - x), -(plane.z + b * BEAT)) : 0;
                herd.put(0, { x, y: ground, z: -b * BEAT, heading: face * (still ? 1 : ease((t - stops - 0.25) / 1.1)), size, clip: STAND, phase: U.uTime.value * 0.15, other: SIT, over: sat, dodges: true });
                herd.commit(1);
                return;
            }
            const run = ease(speed / 2.5);
            if (leap) {
                // Haunches first, then up in an arch and nose down on the place where the shadow was.
                const u = (t - leap[0]) / leap[1];
                const up = 4 * u * (1 - u) * leap[2];
                herd.put(0, { x, y: ground + up, z: -b * BEAT, heading, size, pitch: (apart ? 0.35 : 0.85) * Math.cos(u * Math.PI) * (u < 0.5 ? 1 : 1.15), clip: GALLOP, phase: mix(0.62, 0.86, ease(u)), ground, dodges: true });
                if (kicked < 1 && u > 0.9) { kicked = 1; for (let q = 0; q < (snow ? 12 : 5); q++) air.throw(DROP, [x + (roll() - 0.5) * 0.6, ground + 0.1, -b * BEAT - 0.5], [(roll() - 0.5) * 2.4, 1 + roll() * 2, -pace * 0.4], 0.7, snow ? 0.22 : 0.1, snow ? 0.4 : 0.05, 6); }
                gone = 0.86;
                herd.commit(1);
                return;
            }
            if (kicked === 1) kicked = -1;
            const hop = hops * run * Math.max(0, Math.cos((gone - 0.88) * TAU)) * size;
            herd.put(0, { x, y: ground + hop, z: -b * BEAT, heading, size, pitch: apart ? clamp(rise * 0.4, -0.2, 0.08) : clamp(rise * 0.7, -0.35, 0.35), roll: 0, clip: GALLOP, phase: gone, other: STAND, over: 1 - run, ground, dodges: true });
            const wades = !snow && !still && wet(t);
            if ((snow || wades) && !still && Math.floor(gone * 2) !== Math.floor((gone - speed * dt / stride) * 2)) for (let q = 0; q < 3; q++) air.throw(DROP, [x, ground + 0.08, -b * BEAT + 0.3], [(roll() - 0.5) * 1.6, 0.8 + roll() + (wades ? 0.8 : 0), -pace * 0.5], 0.5, 0.16, 0.34, 4);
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
