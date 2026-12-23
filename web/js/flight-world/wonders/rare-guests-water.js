// Those you may meet on the water (rare-guests.js). `swans` run on it, wings beating, and take off at the top of the phrase; a
// fish leaps once (`leap`), and its rings spread; at sea `dolphins` keep you company.

import { BIRDS, bird, FLAP, GLIDE, SWIM } from '../life/birds.js';
import { bake, clamp, ease, mix, Shape, TAU } from '../life/rig.js';
import { DROP, RIPPLE, SMOKE } from '../life/spray.js';
import { besideRings, halfWide, imageOf, pigment, placeFor, softly, waterRound, wholeIn } from './rare-guests-kit.js';

/** The line beside the way with the most water under it from `from` to `to` beats: its distance from the way, and how much there is. */
function openLine(lay, { from, to, offs, room }) {
    let best = null;
    for (const [rank, off] of offs.entries()) {
        let least = 9;
        for (let b = from; b <= to; b += 0.7) least = Math.min(least, -lay.shore(lay.path(b) + off, b) - room);
        const score = Math.min(least, 0) * 4 - rank * 0.3;
        if (!best || score > best.score) best = { off, score, least };
    }
    return best;
}

// A swan: a long neck held in its curve on the water and straight out in the air, broad wings, all of it white but for its bill.
const SWAN = {
    ...BIRDS.goose, body: [[-0.66, 0.1, 0.012, 0.1], [-0.5, 0.06, 0.08, 0.13], [-0.24, 0.02, 0.165, 0.175], [0.06, 0, 0.195, 0.19], [0.28, 0.02, 0.15, 0.145], [0.42, 0.06, 0.065, 0.065]],
    neck: 0.82, thick: 0.044, head: 0.062, bill: 0.12, span: 1.36, chord: 0.42, tip: 0, up: 0.86, sweep: 0.3,
    curl: (k) => (k < 0.34 ? mix(2.5, 1.7, k / 0.34) : mix(1.7, 0.35, ((k - 0.34) / 0.66) ** 2)),
};
const RUN = 3;
export const SWAN_GRAY = 0xa9a6bb;
/** White, with a soft gray along the backs of its wings and under it (`softly`'s `bill` keeps its bill orange). */
function swanAt(ph, pose) {
    const shape = bird(SWAN, ph, pose);
    const wings = shape.paint.length - 42;
    for (let i = 0; i < 48; i++) if (Math.sin(((i % 8) / 8) * TAU) < -0.3) shape.paint[i] = 0.45;
    for (let i = wings; i < shape.paint.length; i++) shape.paint[i] = [0, 0.16, 0.62][(i - wings) % 3];
    return shape;
}
export const swanClips = () => [
    (ph) => swanAt(ph, { swim: 0.27 + 0.05 * Math.sin(ph * TAU) }), (ph) => swanAt(ph, { beat: 0.08, swim: 0.2 }), (ph) => swanAt(ph, { beat: 0, fold: 1, swim: 0.96 + 0.04 * Math.sin(ph * TAU) }),
    (ph) => swanAt(ph, { swim: 0.4 + 0.06 * Math.sin(ph * TAU) }),
];

export function swans({ scene, U, keep, phone, still, roll, lay, beat, BEAT, spb, pace, high, taken, air, lead, lasts, world }) {
    const n = 5;
    const size = phone ? 1.45 : 1.8;
    const first = roll() < 0.5 ? -1.6 : 1.6;
    const each = Array.from({ length: n }, (_, i) => ({ late: i * 0.42 + roll() * 0.1, x: (i % 2 ? 1 : -1) * (phone ? 0.7 : 0.95) * Math.ceil(i / 2) + (roll() - 0.5) * 0.3, z: (phone ? -2.4 : -1.7) * i + (roll() - 0.5) * 0.5, own: roll(), size: size * (0.92 + 0.14 * roll()), step: -1 }));
    /** How much further on than you one is, `s` seconds after its own note. Behind at first, then as fast as you, then faster: they draw away up the lake. */
    const gone = (swan, s, far) => far + 2.2 * ease((s + lead) / 3) + 0.5 * Math.max(0, s) ** 1.7 + swan.z;
    let far = phone ? 14.5 : 12.5;
    let line = null;
    let from = -lead; // when they come
    if (phone) {
        // Always by the right, clear of the notes, the rings and the plane, and a little further up the lake where there's no level water nearer.
        const wet = (off, on, start) => each.every((swan) => [0, 0.2, 0.4, 0.6, 0.8, 1].every((k) => {
            const s = mix(start + 0.5 - swan.late, 0.4, k);
            const now = beat + (s + swan.late) / spb;
            const b = now + gone(swan, s, on) / BEAT;
            const deep = 13 + gone(swan, s, on); // from the camera, which looks the way the land bends
            const eye = lay.path(now) * 0.85 + lay.path(now + 3) * 0.15;
            const middle = eye + (deep * (lay.path(now + 4) - eye)) / 54;
            const x = clamp(lay.path(b) + off + swan.x, middle + 0.125 * deep + 1.1, middle + 0.35 * deep - 1.1);
            return lay.shore(x, b) < -0.3 && Math.abs(lay.water(b) - lay.water(beat + on / BEAT)) < 0.25;
        }));
        for (const start of [-lead, -2.2, -1.5]) for (const on of [14.5, 13, 16, 17.5, 19]) for (const off of [4.6, 3.8, 5.4, 6.2, 7]) if (!line && wet(off, on, start)) [far, line, from] = [on, { off, least: 0 }, start];
        line ??= { off: 4.6, least: -1 };
    } else line = openLine(lay, { from: beat - (lead + 1) / spb + far / BEAT, to: beat + 1.5 / spb + far / BEAT, offs: [first, -first, 2 * first, -2 * first, 0, 4.6 * Math.sign(first), -4.6 * Math.sign(first)], room: 1.3 });
    const ahead = far / BEAT;
    const aloft = line.least < 0 ? 3.4 : 0; // no room to run: they come over already in the air
    const side = line.off < 0 ? -1 : 1;
    const herd = bake(U, swanClips(), { keep, pale: 1, glow: 0.12 }).herd(scene, n, { shadow: false });
    const { wash, glow } = softly(herd, { keep, bill: true });
    const water = lay.water(beat + ahead);
    const image = imageOf(herd, water, { scene, U, keep });
    each.forEach((_, i) => herd.dress(i, pigment(0xfffdf8), pigment(SWAN_GRAY)));
    for (let b = beat - lead / spb; b < beat + 4 / spb; b++) taken(lay.path(b + ahead) + line.off, b + ahead, 3);
    // Your own middle: they come up past it, and over.
    return {
        things: [herd.mesh, image],
        rest: () => herd.commit(0),
        run(t, now, camera, plane, dt) {
            const time = U.uTime.value;
            wash.value = still ? 1 : ease((t - from) / 1.2) * (1 - ease((t - lasts + 0.8) / 0.8));
            glow.value = 0.1 + 0.3 * Math.max(U.uNight.value, 0.8 * U.uDusk.value);
            const b0 = still ? now : beat + t / spb;
            each.forEach((swan, i) => {
                const s = t - swan.late;
                const up = ease((s + 0.15 + aloft) / 2.4) * Math.max(0, s + 0.15 + aloft); // seconds in the air, slow at first: they're heavy
                const running = aloft ? 1 : ease((s + lead - 0.1) / 1.1); // from swimming to running
                const b = b0 + gone(swan, s, far) / BEAT;
                const over = side * 0.5 * Math.max(0, up - aloft * 0.7) ** 1.55 * (phone ? 0.6 : 1.1);
                const lift = 0.62 * up + 0.13 * up * up;
                const flown = lay.path(b) + line.off + swan.x * (1 + 0.14 * up) + over;
                // Once it's up it needn't keep over the water, but in your picture.
                const x = !camera ? flown : phone ? besideRings(camera, plane, flown, water + lift, -b * BEAT, 0.8 + 0.4 * running) : mix(flown, wholeIn(camera, flown, water + lift, -b * BEAT, 1.5), ease(up / 1.2));
                const flap = (still ? 0.1 : time * 1.75) + swan.own;
                const y = water + 0.2 + 0.16 * running + lift + (lift > 0.3 && !still ? 0.05 * Math.cos(flap * TAU) : 0);
                const airborne = clamp(up * 1.4);
                herd.put(i, {
                    x, y, z: -b * BEAT, size: swan.size, heading: -side * (0.42 + 0.16 * swan.own) * ease(up / 1.1) - (lay.path(b + 0.4) - lay.path(b)) * 0.4, pitch: 0.3 * running * (1 - 0.35 * airborne), roll: -side * 0.22 * clamp(up / 3),
                    clip: running < 1 ? SWIM : RUN, phase: running < 1 ? flap : flap, other: running < 1 ? RUN : s > lasts - 2.4 - swan.late ? GLIDE : FLAP, over: running < 1 ? running : s > lasts - 2.4 - swan.late ? 0 : airborne, ground: water,
                });
                if (still) return;
                // Each foot slaps the water behind the last.
                const step = Math.floor((s + lead) * 5.5 + swan.own * 3);
                if (running > 0.5 && up < 0.45 && step !== swan.step) {
                    swan.step = step;
                    const p = [x + (step % 2 ? 0.16 : -0.16), water + 0.06, -b * BEAT + 0.35];
                    for (let q = 0; q < 5; q++) air.throw(DROP, p, [(roll() - 0.5) * 2, 1.2 + roll() * 1.9, -pace * 0.55 - roll() * 2], 0.6 + roll() * 0.2, 0.17, 0.05, 6.5);
                    air.throw(RIPPLE, p, [0, 0, 0], 2.4, 0.4, 3, 0);
                }
            });
            herd.commit(n);
        },
    };
}

/** A fish or a dolphin, nose to tail about 1: laid along an arc, its fins as sheets. */
function swimmer(spec, { bend = 0, sway = 0 }) {
    const shape = new Shape();
    const at = (f) => { const a = f * bend; return Math.abs(bend) < 0.01 ? [f, 0, 0] : [Math.sin(a) / bend, (Math.cos(a) - 1) / bend, -a]; };
    const aside = (f) => sway * Math.max(0, 0.15 - f) ** 1.4;
    shape.tube(spec.body.map(([f, up, across, drop = 0, paint = 0]) => { const [x, y, a] = at(f); return [x + Math.sin(a) * drop, y - Math.cos(a) * drop, up, across, aside(f), paint, spec.belly(f)]; }), 11);
    const put = (f, up, side, paint) => { const [x, y, a] = at(f); return [x - Math.sin(a) * up, y + Math.cos(a) * up, side + aside(f), paint]; };
    for (const fin of spec.fins) for (const s of fin.pair ? [-1, 1] : [0]) shape.sheet(fin.rows.map((row) => row.map(([f, up, out, paint]) => put(f, up, s * out, paint))));
    if (spec.flat) { // a dolphin's tail lies flat, and beats up and down
        const [x, y, a] = at(-0.5);
        const t = a + sway * 0;
        for (const s of [-1, 1]) shape.sheet([[0, 0.02, -0.03], [0.07, 0.0, -0.06], [0.15, -0.075, -0.1]].map(([out, d0, d1]) => [d0, d1].map((d) => [x + Math.cos(t) * d, y + Math.sin(t) * d, s * out, 0.2])));
    }
    // An eye, where there's one to see.
    for (const s of [-1, 1]) { const [f, up, out, r] = spec.eye; shape.tube([-1, 0, 1].map((k) => { const p = put(f + k * r, up, s * out, 1); return [p[0], p[1], k ? 0.002 : r, k ? 0.002 : r, p[2], 1]; }), 5); }
    return shape;
}
const FISH = {
    body: [[-0.4, 0.042, 0.016, 0, 0.3], [-0.31, 0.052, 0.024, 0, 1], [-0.24, 0.068, 0.034, 0, 1], [-0.16, 0.088, 0.048], [-0.08, 0.107, 0.062], [0.0, 0.122, 0.072, 0, 0.9], [0.08, 0.13, 0.079, 0, 1], [0.16, 0.131, 0.082, 0, 1], [0.23, 0.12, 0.08], [0.31, 0.1, 0.07, 0, 0.1], [0.37, 0.08, 0.058, 0, 1], [0.43, 0.05, 0.038, 0, 0.9], [0.465, 0.02, 0.018, 0, 0.1]],
    belly: () => 1.9, eye: [0.375, 0.028, 0.052, 0.016],
    fins: [
        { rows: [[[-0.36, 0.035, 0, 0.5], [-0.36, -0.035, 0, 0.5]], [[-0.47, 0.085, 0, 1.2], [-0.47, -0.085, 0, 1.2]], [[-0.62, 0.17, 0, 1.6], [-0.62, -0.17, 0, 1.6]], [[-0.55, 0.05, 0, 1.6], [-0.55, -0.05, 0, 1.6]]] },
        { rows: [[[0.14, 0.12, 0, 0.6], [-0.12, 0.09, 0, 0.6]], [[0.07, 0.215, 0, 1.4], [-0.17, 0.135, 0, 1.4]]] },
        { rows: [[[-0.14, -0.08, 0, 0.8], [-0.24, -0.055, 0, 0.8]], [[-0.21, -0.17, 0, 1.6], [-0.27, -0.13, 0, 1.6]]] },
        { pair: true, rows: [[[0.26, -0.065, 0.055, 0.8], [0.2, -0.08, 0.05, 0.8]], [[0.15, -0.13, 0.16, 1.6], [0.07, -0.12, 0.13, 1.6]]] },
    ],
};
const DOLPHIN = {
    flat: true,
    body: [[-0.5, 0.018, 0.012], [-0.4, 0.036, 0.022], [-0.26, 0.066, 0.05], [-0.06, 0.102, 0.088], [0.12, 0.112, 0.1], [0.27, 0.098, 0.088], [0.36, 0.078, 0.07], [0.41, 0.05, 0.048], [0.435, 0.026, 0.028, 0.022], [0.5, 0.016, 0.018, 0.028], [0.52, 0.006, 0.008, 0.028]],
    belly: (f) => (f > -0.3 ? 1.9 : 0.4), eye: [0.35, 0.004, 0.066, 0.009],
    fins: [
        { rows: [[[0.05, 0.1, 0, 0.2], [-0.1, 0.09, 0, 0.2]], [[-0.03, 0.17, 0, 0.3], [-0.115, 0.14, 0, 0.3]], [[-0.105, 0.21, 0, 0.4], [-0.13, 0.2, 0, 0.4]]] },
        { pair: true, rows: [[[0.24, -0.05, 0.075, 0.3], [0.13, -0.055, 0.08, 0.3]], [[0.15, -0.11, 0.16, 0.4], [0.07, -0.1, 0.15, 0.4]], [[0.05, -0.155, 0.21, 0.5], [0.03, -0.15, 0.2, 0.5]]] },
    ],
};
// Played once: up out of the water in one bow, and in again.
export const fishClips = () => [(u) => swimmer(FISH, { bend: mix(-1.1, 1.5, ease(u / 0.9)), sway: 0.75 * Math.sin(u * TAU * 2) }), (u) => swimmer(FISH, { bend: 0.4, sway: Math.sin(u * TAU) })];
export const dolphinClips = () => [(u) => swimmer(DOLPHIN, { bend: mix(-0.5, 1.6, ease(u / 0.9)) })];

/** Water thrown up where something `big` goes in or out, and the rings that spread from it. */
function splash({ air, roll }, [x, y, z], big, push = 0) {
    for (let q = 0; q < 11 * big; q++) { const a = roll() * TAU; const k = 0.4 + roll() * 0.9; air.throw(DROP, [x + Math.cos(a) * 0.2 * big, y + 0.05, z + Math.sin(a) * 0.2 * big], [Math.cos(a) * k * 1.3, (1.8 + roll() * 2.4) * Math.sqrt(big), Math.sin(a) * k * 1.1 - push], 0.7 + roll() * 0.45, 0.2 * big ** 0.5, 0.05, 6.5); }
    for (let q = 0; q < 4; q++) air.throw(SMOKE, [x + (roll() - 0.5) * 0.5 * big, y + 0.1, z], [(roll() - 0.5) * 0.9, 1.4 * Math.sqrt(big), -push], 0.7, 0.25 * big, 0.9 * big, -0.4);
}

export function leap({ scene, U, keep, phone, still, roll, lay, beat, BEAT, pace, spb, taken, clear, air, lead, lasts, world }) {
    const kinds = { blossom: [0xfaf3e6, 0xe2571f], spring: [0xf6e9d8, 0xe2571f], hills: [0xf0b44a, 0xd95a26], harvest: [0xe9a04c, 0xb4492a] };
    const [body, marks] = kinds[world] ?? [[0xa9c9bd, 0xe07a56], [0xe6b850, 0xc86030], [0xb9d3dc, 0x5a8296]][Math.floor(roll() * 3)];
    const spot = placeFor({ roll, lay, clear }, {
        from: beat + 6.5 / BEAT, to: beat + 19 / BEAT, near: 0, far: Math.min(4.2, halfWide(phone, 24) - 1.6), tries: 360, room: 1, wider: { from: beat + 4, to: beat + 34 / BEAT, far: 6 },
        judge: (x, b) => { const open = waterRound(lay, x, b, 1.5, BEAT); return open < 0.15 ? null : Math.min(open, 1.5) - 0.25 * Math.abs(Math.abs(x - lay.path(b)) - 2) - 0.03 * Math.max(0, (b - beat) * BEAT - 12); },
    });
    if (!spot) return { things: [], run() {} };
    const { x, b, side } = spot;
    const size = 2.5 + 0.075 * Math.max(0, (b - beat) * BEAT - 15); // the further off, the greater the fish
    const far = [2.9 * (size / 2.5)];
    taken(x, b, 2.4);
    const herd = bake(U, fishClips(), { keep, pale: 0.5, glow: 0.5 }).herd(scene, 1, { shadow: false });
    herd.dress(0, pigment(body), pigment(marks));
    const water = lay.water(b);
    const image = imageOf(herd, water, { scene, U, keep });
    const long = 1.55;
    const high = (2.7 + 0.8 * roll()) * (size / 2.5);
    const way = -side; // across the way, so you see all its side
    let told = 0;
    return {
        things: [herd.mesh, image],
        rest: () => herd.commit(0),
        run(t) {
            const z = -b * BEAT;
            // First only a ring, where it turned under the surface. Then up, on the note.
            if (!still && told === 0 && t > -lead + 0.1) { told = 1; air.throw(RIPPLE, [x - way * 1.7, water + 0.05, z], [0, 0, 0], 2.2, 0.3, 3.6, 0); }
            const u = (t + long * 0.42) / long;
            if (told === 1 && u > 0.03) { told = 2; splash({ air, roll }, [x - way * far[0] * 0.5, water, z], 1.5); air.throw(RIPPLE, [x - way * 1.45, water + 0.05, z], [0, 0, 0], 3, 0.5, 7, 0); }
            if (told === 2 && u > 0.95) { told = 3; splash({ air, roll }, [x + way * far[0] * 0.5, water, z - 0.6], 2.4); }
            if (told >= 3 && told < 8 && t > long * 0.55 + (told - 3) * 0.42) { told += 1; air.throw(RIPPLE, [x + way * 1.45, water + 0.05, z - 0.6], [0, 0, 0], 4.6, 0.5, 13, 0); }
            if (u < 0 || u > 1) return herd.commit(0);
            const arc = 4 * u * (1 - u);
            const slope = (4 * (1 - 2 * u) * high) / far[0];
            herd.put(0, { x: x + way * (u - 0.5) * far[0], y: water - 0.55 + arc * (high + 0.35), z: z - 0.6 * u, heading: -way * (Math.PI / 2 - 0.15), size, pitch: Math.atan(slope) * 0.86, roll: way * 0.25 * Math.sin(u * TAU), clip: 0, phase: 0.95 * clamp(u), ground: water });
            herd.commit(1);
        },
    };
}

export function dolphins({ scene, U, keep, phone, still, roll, lay, beat, BEAT, spb, pace, air, taken, lead, lasts }) {
    const n = 4;
    const size = 2.9;
    const herd = bake(U, dolphinClips(), { keep, pale: 0.35, glow: 0.08 }).herd(scene, n, { shadow: false });
    const { wash } = softly(herd, { keep });
    const side = roll() < 0.5 ? -1 : 1;
    const long = 1.45;
    const rest = 0.75; // seconds under, between two
    const pod = Array.from({ length: n }, (_, i) => ({ x: side * [1.9, 2.9, 2.3, 3.6][i], ahead: [9, 11.5, 14, 12.5][i], late: [0, 0.32, 0.7, 1.15][i] + roll() * 0.1, high: 1.7 + 0.8 * roll(), size: size * [1, 0.92, 1.05, 0.62][i], was: -1 }));
    pod.forEach((_, i) => herd.dress(i, pigment(0x55768c), pigment(0x24384a)));
    const water = lay.water(beat);
    const image = imageOf(herd, water, { scene, U, keep });
    for (let b = beat - lead / spb; b < beat + lasts / spb + 4; b++) taken(lay.path(b) + side * 2.7, b, 2.4);
    return {
        things: [herd.mesh, image],
        rest: () => herd.commit(0),
        run(t, now) {
            wash.value = still ? 1 : 1 - ease((t - lasts + 0.6) / 0.6);
            let shown = 0;
            pod.forEach((one, i) => {
                // The first of them is at the top of its bow on the note.
                const s = t + long / 2 - one.late + 2 * (long + rest);
                const turn = Math.floor(s / (long + rest));
                const u = (s - turn * (long + rest)) / long;
                const near = Math.min(1.35, 1 + 0.05 * Math.max(0, t));
                const b = now + (one.ahead * near) / BEAT;
                const x = lay.path(b) + one.x + 0.35 * Math.sin(t * 0.7 + i * 2);
                const z = -b * BEAT;
                const last = t - (u * long) + long > lasts; // none is caught in the air at the end
                if (!still && turn >= 0 && !last) {
                    if (one.was !== turn && u > 0.05 && u < 0.4) { one.was = turn; splash({ air, roll }, [x, water, z + 0.7], 1.2, pace * 0.7); air.throw(RIPPLE, [x, water + 0.05, z + 0.7], [0, 0, 0], 2.4, 0.6, 5, 0); }
                    if (one.was === turn && u > 0.92 && u < 1.3) { one.was = turn - 0.5; splash({ air, roll }, [x, water, z - 0.8], 1.5, pace * 0.6); air.throw(RIPPLE, [x, water + 0.05, z - 0.8], [0, 0, 0], 2.6, 0.6, 6, 0); }
                }
                if (turn < 0 || u > 1 || last) return;
                const arc = 4 * u * (1 - u);
                herd.put(shown, { x, y: water - 0.75 + arc * (one.high + 0.75), z, heading: side * 0.5, size: one.size, pitch: Math.atan((4 * (1 - 2 * u) * (one.high + 0.75)) / (pace * long)) * 0.95, roll: -side * 0.3, clip: 0, phase: 0.95 * u, ground: water });
                shown += 1;
            });
            herd.commit(shown);
        },
    };
}
