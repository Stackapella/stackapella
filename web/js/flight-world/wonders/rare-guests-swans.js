// The swans (rare-guests.js, `swans` and `swanlake`), painted and not built of parts (rare-guests-plate.js): one on the water, one opening its wings, and one flying with you, seen from behind its
// shoulder, in eight places of a slow wingbeat. The wing is worked out from its bones: an arm that rows, and a hand that follows it. Their outline is our own, after looking at trumpeter and
// mute swans in photographs that are nobody's property.

import { clamp, ease, keeper, mix, TAU } from '../life/rig.js';
import { DROP, RIPPLE } from '../life/spray.js';
import { besideRings, eyeAt, pigment, wholeIn } from './rare-guests-kit.js';
import { cards, curve, plate, sheet, stroke } from './rare-guests-plate.js';

const BEATS = 8;
const SWIM = BEATS + 2; // the drawing on the water: the beat's are first, then its first again to come round to, and the wings opening
const BOX = [-1.10, -0.95, 1.32, 1.35];
const TURNED = 0.60; // how far it's turned from its side to its tail
const OVER = 0.16; // and how far over it you are
/** A place on it, `[on, up, near]`, as it's seen. */
const seen = ([on, up, near = 0]) => [on * Math.cos(TURNED) + near * Math.sin(TURNED), up * Math.cos(OVER) + (on * Math.sin(TURNED) - near * Math.cos(TURNED)) * Math.sin(OVER)];
const strokeOf = (points) => stroke(points.map(([on, up, wide]) => [...seen([on, up]), wide]));

const BODY = [[-0.74, 0.070], [-0.56, 0.115], [-0.32, 0.155], [-0.06, 0.175], [0.16, 0.165], [0.34, 0.125], [0.42, 0.050], [0.38, -0.050], [0.24, -0.130], [0.02, -0.175], [-0.22, -0.160], [-0.44, -0.095], [-0.62, -0.010], [-0.78, 0.030]];
const NECK = [[0.26, 0.040, 0.250], [0.42, 0.060, 0.160], [0.62, 0.066, 0.108], [0.84, 0.082, 0.090], [1.04, 0.112, 0.084], [1.16, 0.130, 0.098], [1.25, 0.122, 0.080]];
const BILL = [[1.245, 0.112, 0.064], [1.32, 0.098, 0.042], [1.41, 0.076, 0.016]];

/** One wing, its arm at `arm` and its hand at `hand`, radians up; `side` 1 the one by you, -1 the far one; `long` its reach. */
function wing(side, arm, hand, long = 1) {
    const at = (d) => {
        const [a, h] = [Math.min(d, 0.5) * 1.22 * long, Math.max(0, d - 0.5) * 1.30 * long];
        return { out: 0.09 + Math.cos(arm) * a + Math.cos(hand) * h, up: 0.10 + Math.sin(arm) * a + Math.sin(hand) * h };
    };
    const place = (d, on) => { const { out, up } = at(d); return seen([on, up, side * out]); };
    const lead = [[0, 0.24], [0.16, 0.30], [0.34, 0.36], [0.50, 0.37], [0.66, 0.31], [0.82, 0.20], [0.94, 0.07]];
    // Its longest feathers stand a little apart, like fingers.
    const fingers = [[1.00, -0.05], [0.945, -0.080], [0.985, -0.135], [0.915, -0.150], [0.935, -0.205], [0.855, -0.200], [0.855, -0.245], [0.775, -0.225]];
    const trail = [[0.62, -0.250], [0.46, -0.275], [0.30, -0.285], [0.14, -0.290], [0.0, -0.270]];
    const quills = Array.from({ length: 9 }, (_, i) => { const d = 0.20 + 0.075 * i; return stroke([[...place(d, 0.10 - 0.02 * i), 0.004], [...place(d + 0.03, -0.08 - 0.008 * i), 0.012], [...place(d + 0.06, -0.24 + 0.006 * i), 0.004]]); });
    return {
        // All of it, and its own thickness: seen along its edge it's still an arm and a hand.
        shape: [
            [...curve(lead.map(([d, on]) => place(d, on)), { open: true }), ...fingers.map(([d, on]) => place(d, on)), ...curve(trail.map(([d, on]) => place(d, on)), { open: true })],
            stroke([[0.1, 0.05, 0.05], [0.3, 0.06, 0.085], [0.55, 0.05, 0.075], [0.8, 0, 0.05], [0.96, -0.05, 0.02]].map(([d, on, thick]) => [...place(d, on), thick])),
        ],
        quills,
        coverts: stroke([[...place(0.04, 0.02), 0.20], [...place(0.30, 0.10), 0.20], [...place(0.55, 0.14), 0.13], [...place(0.74, 0.10), 0.03]]),
    };
}

/** The washes of one drawing: its far wing, then its body, then the near wing over both. `[all, shade, thick, marks]` */
function* washes(on, { body, far = null, near = null, up = 0, bill, darks, folds = [] }) {
    const soft = function* (reach, ...shapes) { return shapes.length ? yield* on.soft(reach, ...shapes) : on.blank(); };
    const [b, f, n] = [yield* on.inside(...body), far ? yield* on.inside(...far.shape) : on.blank(), near ? yield* on.inside(...near.shape) : on.blank()];
    const all = yield* on.each((i) => Math.max(b[i], f[i], n[i]));
    const thick = yield* on.run(yield* on.each((i) => Math.max(b[i], 0.72 * f[i], 0.80 * n[i])), 0.10);
    const under = yield* on.run(b, 0.16); // it's round: the shade gathers low on it
    const quills = yield* soft(0.010, ...[...(far?.quills ?? []), ...(near?.quills ?? [])]);
    const [nearCoverts, farCoverts] = [near ? yield* soft(0.05, near.coverts) : on.blank(), far ? yield* soft(0.05, far.coverts) : on.blank()];
    const cast = near ? yield* on.run(n, 0.07) : on.blank();
    const fold = yield* soft(0.022, ...folds);
    const above = Math.max(0, Math.min(1, up));
    const shade = yield* on.each((i, x, y) => {
        const low = clamp((0.14 - y) / 0.26); // no line where its back turns to its side
        const flank = 0.62 * Math.max(0, 1 - under[i]) * (0.1 + 0.9 * low * low * (3 - 2 * low)) + 0.30 * cast[i] * (1 - ease(under[i] * 1.5)) + 0.5 * fold[i];
        // Raised, you see under it; and at its shoulder it's the body's own white, with no edge.
        if (Math.max(n[i], b[i]) > 0.5) return Math.min(1, mix(flank, (0.07 + 0.28 * above) * (1 - 0.6 * nearCoverts[i]) + 0.26 * quills[i], (b[i] > 0.5 ? n[i] : 1) * (1 - ease(under[i] * 1.5))));
        return Math.min(1, (0.24 - 0.12 * above) * (1 - 0.4 * farCoverts[i]) + 0.05 + 0.28 * quills[i] + 0.3 * b[i]);
    });
    const [orange, dark] = [yield* soft(0.008, ...bill), yield* soft(0.009, ...darks)];
    const marks = yield* on.each((i) => 0.5 + 0.5 * Math.min(1, orange[i]) * (1 - Math.min(1, dark[i] * 1.4)) - 0.5 * Math.min(1, dark[i]));
    return [yield* on.run(all, 0.010), shade, thick, marks];
}

function flying(on, k) {
    const a = k * Math.PI * 2 + 0.49; // so that no drawing falls where a wing is seen along its edge
    const [arm, hand] = [0.36 + 0.74 * Math.cos(a), 0.30 + 0.98 * Math.cos(a - 0.35)];
    const long = 1 - 0.14 * Math.max(0, -Math.sin(a)); // drawn in a little on its way up
    return washes(on, {
        body: [curve(BODY.map(seen)), strokeOf(NECK), strokeOf([[-0.60, 0.050, 0.10], [-0.74, 0.050, 0.15], [-0.86, 0.045, 0.10]])],
        far: wing(-1, arm, hand, long), near: wing(1, arm, hand, long), up: Math.sin((arm + hand) / 2),
        bill: [strokeOf(BILL)], darks: [strokeOf([[1.215, 0.122, 0.020], [1.262, 0.112, 0.058], [1.285, 0.108, 0.020]]), strokeOf([[-0.46, -0.080, 0.030], [-0.62, -0.040, 0.050], [-0.74, -0.012, 0.018]])],
    });
}
// On the water, in the curve everyone knows it by.
const AFLOAT = [[-0.86, 0.170], [-0.62, 0.225], [-0.36, 0.310], [-0.08, 0.335], [0.18, 0.270], [0.36, 0.150], [0.47, 0.020], [0.49, -0.090], [0.40, -0.185], [0.16, -0.215], [-0.18, -0.215], [-0.46, -0.170], [-0.68, -0.050], [-0.80, 0.090]];
const CURVED = [[0.32, 0.000, 0.250], [0.44, 0.140, 0.165], [0.475, 0.300, 0.110], [0.440, 0.470, 0.090], [0.425, 0.630, 0.084], [0.470, 0.765, 0.084], [0.565, 0.830, 0.092], [0.655, 0.805, 0.092], [0.700, 0.765, 0.070]];
function afloat(on, open) {
    const flat = (points) => stroke(points.map(([x, y, w]) => [x, y, w]));
    return washes(on, {
        body: [curve(AFLOAT), flat(CURVED)], up: 0.6,
        ...(open ? { far: wing(-1, 0.95, 1.15, 0.72), near: wing(1, 0.80, 1.05, 0.72) } : {}),
        bill: [flat([[0.700, 0.758, 0.060], [0.765, 0.690, 0.046], [0.815, 0.625, 0.020]])],
        darks: [flat([[0.640, 0.800, 0.014], [0.690, 0.788, 0.044], [0.716, 0.760, 0.040], [0.722, 0.735, 0.016]])],
        folds: open ? [] : [flat([[0.20, 0.060, 0.02], [-0.06, 0.030, 0.045], [-0.36, 0.070, 0.045], [-0.64, 0.150, 0.02]]), flat([[0.10, 0.180, 0.01], [-0.18, 0.160, 0.03], [-0.52, 0.190, 0.01]])],
    });
}

/** Its drawings, four and four and four: the beat, the beat's first again, its wings opening, and on the water. */
export function swanPlates(wide, high) {
    const on = plate(wide, high, BOX);
    let first = null;
    function* draw(k) {
        if (k > BEATS) return yield* afloat(on, k < SWIM);
        if (k === BEATS && first) return first;
        const drawn = yield* flying(on, (k % BEATS) / BEATS);
        if (!k) first = drawn;
        return drawn;
    }
    return { on, many: SWIM + 1, draw };
}

/** `count` swans over the water at `level`: `put` and `commit` as `cards` has them, their image with them. */
export function flock({ scene, U, keep, later, phone }, { count, level, strong = 0.6 }) {
    const card = cards({ scene, U, keep }, { picture: sheet({ keep, later }, swanPlates(...(phone ? [184, 175] : [294, 280])), 4), box: BOX, cols: 4, rows: 3, count, own: 0.5, grass: 0, coat: pigment(0xfffcf4), dusky: pigment(0xc3c4dc), dark: pigment(0x2a2230), mark: pigment(0xe9853c) });
    return { ...card, things: [card.mesh, card.image({ level, strong })] };
}
/** Which drawing `phase` (whole beats) of its wings is, its wings `opened` (0 on the water to 1 beating). */
export const beating = (phase, opened = 1) => (opened < 1 ? SWIM - 2 * Math.max(0, opened) : ((phase % 1) + 1) % 1 * BEATS);

const BEATS_A_SECOND = 1.15; // a great bird's, slow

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

export function swans({ scene, U, keep, later, phone, still, roll, lay, beat, BEAT, spb, pace, high, taken, air, lead, lasts, whole }) {
    const n = 5;
    const size = !phone ? 1.55 : whole ? 1.42 : 1.12;
    const first = roll() < 0.5 ? -1.6 : 1.6;
    const each = Array.from({ length: n }, (_, i) => ({ late: i * 0.42 + roll() * 0.1, x: (i % 2 ? 1 : -1) * (!phone ? 1.5 : whole ? 1.15 : 0.7) * Math.ceil(i / 2) + (roll() - 0.5) * 0.3, z: (phone ? -2.4 : -1.9) * i + (roll() - 0.5) * 0.5, own: roll(), size: size * (0.92 + 0.14 * roll()), step: -1 }));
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
    const water = lay.water(beat + ahead);
    const herd = flock({ scene, U, keep, later, phone }, { count: n, level: water });
    for (const swan of each) swan.clearOf = keeper(U);
    for (let b = beat - lead / spb; b < beat + 4 / spb; b++) taken(lay.path(b + ahead) + line.off, b + ahead, 3);
    /** How high one is over the water, `up` as `run` has it. */
    const lifted = (up) => 0.62 * up + 0.13 * up * up;
    const upAt = (s) => ease((s + 0.15 + aloft) / 2.4) * Math.max(0, s + 0.15 + aloft); // seconds in the air, slow at first: they're heavy
    const sights = [];
    for (let t = from; whole && t < lasts; t += 0.4) for (const swan of each) {
        const now = beat + t / spb;
        const eye = eyeAt({ lay, high, BEAT }, now);
        const b = now + gone(swan, t - swan.late, far) / BEAT;
        const deep = eye.z + b * BEAT;
        const [middle, flown] = [eye.x + deep * eye.turn, lay.path(b) + line.off + swan.x];
        sights.push({ eye, x: phone ? clamp(flown, middle + 0.125 * deep + 1.1, middle + 0.35 * deep - 1.1) : flown, y: water + lifted(upAt(t - swan.late)), z: -b * BEAT, r: 1.4 * swan.size });
    }
    // Your own middle: they come up past it, and over.
    return {
        things: herd.things,
        sights,
        rest: () => herd.commit(0),
        run(t, now, camera, plane, dt) {
            const time = U.uTime.value;
            herd.u.uIn.value = still ? 1 : ease((t - from) / 1.2) * (1 - ease((t - lasts + 0.8) / 0.8));
            herd.u.uOwn.value = 0.35 + 0.4 * Math.max(U.uNight.value, 0.8 * U.uDusk.value);
            const b0 = still ? now : beat + t / spb;
            each.forEach((swan, i) => {
                const s = t - swan.late;
                const up = upAt(s);
                const running = aloft ? 1 : ease((s + lead - 0.1) / 1.1); // from swimming, its wings opening, to running
                const b = b0 + gone(swan, s, far) / BEAT;
                const over = side * 0.5 * Math.max(0, up - aloft * 0.7) ** 1.55 * (phone ? 0.6 : 1.1);
                const lift = lifted(up);
                const flown = lay.path(b) + line.off + swan.x * (1 + 0.14 * up) + over;
                // Once it's up it needn't keep over the water, but in your picture.
                const x = !camera ? flown : phone ? besideRings(camera, plane, flown, water + lift, -b * BEAT, 0.8 + 0.4 * running, !whole) : mix(flown, wholeIn(camera, flown, water + lift, -b * BEAT, 1.5), ease(up / 1.2));
                const flap = still ? 0.1 : aloft ? time * BEATS_A_SECOND + swan.own : (s + lead - 1.2) * BEATS_A_SECOND;
                const flownAt = water + 0.2 + 0.16 * running + lift + (lift > 0.3 && !still ? 0.05 * Math.cos(flap * TAU) : 0);
                const airborne = clamp(up * 1.4);
                const y = mix(flownAt, swan.clearOf(camera, x, flownAt, -b * BEAT, swan.size * 0.6, still ? 0 : dt), ease(up / 1.4)); // in the air, never behind the words
                herd.put(i, { x, y, z: -b * BEAT, size: swan.size, side, lean: 0.24 * running * (1 - 0.4 * airborne), frame: beating(flap, running) });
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
