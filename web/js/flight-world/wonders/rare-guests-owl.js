// The barn owl (rare-guests.js, `owl`), painted and not built of parts (rare-guests-plate.js): going the way you go, so it's its back you see, a warm buff with bars across its wings and tail. Then its
// face comes round to you over its own shoulder, as an owl's can: a pale heart with two dark eyes. Its outline is our own, after looking at barn owls in photographs that are nobody's property.

import { clamp, ease, mix } from '../life/rig.js';
import { pigment } from './rare-guests-kit.js';
import { cards, curve, plate, sheet, stroke } from './rare-guests-plate.js';

const BEATS = 8;
const HEADS = BEATS + 1; // after the beat, and its first again to come round to: the back of its head, half way round, and its face
const BOX = [-1.32, -0.80, 1.32, 1.18];
const [LONG, WIDE] = [1.17, 0.52]; // a wing, from its shoulder to its tip and from front to back
const STEPS = 24;
const mirrored = (points) => points.map(([x, y, ...rest]) => [-x, y, ...rest]);

/** One wing from behind, its arm `arm` and its hand `hand` radians up, `side` 1 the right one: where a place on it is, `d` along it and `on` back from its front edge, 0 to 1 each. */
function wing(side, arm, hand) {
    const line = [[0.09, 0.05, arm]];
    for (let i = 1; i <= STEPS; i++) {
        const [x, y] = line[i - 1];
        const a = mix(arm, hand, ease((i / STEPS - 0.18) / 0.34));
        line.push([x + (Math.cos(a) * LONG) / STEPS, y + (Math.sin(a) * LONG) / STEPS, a]);
    }
    const deep = (d) => WIDE * (d < 0.36 ? 0.86 + 0.14 * ease(d / 0.36) : 1 - 0.42 * ((d - 0.36) / 0.64) ** 2.2);
    const place = (d, on) => {
        const f = clamp(d, 0, 1) * STEPS;
        const i = Math.min(STEPS - 1, Math.floor(f));
        const [x, y, a] = [0, 1, 2].map((k) => mix(line[i][k], line[i + 1][k], f - i));
        const back = deep(d) * on * (0.70 + 0.24 * Math.abs(Math.sin(a))); // seen a little from above, level it's narrower
        return [side * (x + Math.sin(a) * 0.55 * back), y - Math.cos(a * 0.55) * back];
    };
    // Round at its end, and each long feather's tip by itself.
    const tips = Array.from({ length: 21 }, (_, i) => { const d = 0.985 - 0.045 * i; return place(d, (i % 2 ? 0.93 : 1) * Math.min(1, 0.62 + 0.20 * i)); });
    const feather = (d) => stroke([[...place(d - 0.05, 0.42), 0.004], [...place(d - 0.02, 0.70), 0.012], [...place(d, 0.96), 0.005]], 3);
    const bar = (on, thick) => Array.from({ length: 10 }, (_, i) => { const d = 0.20 + 0.078 * i; return stroke([[...place(d, on), thick * 0.5], [...place(d + 0.028, on + 0.02), thick], [...place(d + 0.056, on + 0.01), thick * 0.5]], 2); });
    return {
        shape: [[...curve([0, 0.12, 0.26, 0.4, 0.56, 0.72, 0.87, 0.95, 0.995].map((d) => place(d, 0.34 * ease((d - 0.62) / 0.40))), { open: true }), ...tips, place(0, 1)], stroke([[...place(0, 0.12), 0.10], [...place(0.3, 0.1), 0.075], [...place(0.6, 0.1), 0.045], [...place(0.9, 0.1), 0.015]])],
        front: stroke([[...place(0, 0.26), 0.24], [...place(0.22, 0.20), 0.20], [...place(0.44, 0.15), 0.15], [...place(0.7, 0.10), 0.09], [...place(0.92, 0.10), 0.04]]),
        feathers: Array.from({ length: 9 }, (_, i) => feather(0.24 + 0.082 * i)),
        bars: [...bar(0.62, 0.020), ...bar(0.84, 0.026)],
    };
}

const BACK = [[0, 0.20], [0.12, 0.15], [0.165, 0.02], [0.14, -0.13], [0.07, -0.25], [-0.07, -0.25], [-0.14, -0.13], [-0.165, 0.02], [-0.12, 0.15]];
const TAIL = [[-0.07, -0.16], [-0.15, -0.42], [-0.13, -0.49], [-0.05, -0.525], [0.05, -0.525], [0.13, -0.49], [0.15, -0.42], [0.07, -0.16]];

function* flying(on, k) {
    const a = k * Math.PI * 2 - 0.9; // its first drawing is the one it glides in: its wings a little up
    const [arm, hand] = [0.42 + 0.58 * Math.cos(a), 0.06 + 0.72 * Math.cos(a - 0.6)];
    const wings = [wing(-1, arm, hand), wing(1, arm, hand)];
    const all = yield* on.inside(curve(BACK), curve(TAIL), ...wings.flatMap(({ shape }) => shape));
    const [body, tail] = [yield* on.soft(0.05, curve(BACK)), yield* on.soft(0.03, curve(TAIL))];
    const front = yield* on.soft(0.07, ...wings.map((one) => one.front));
    const feathers = yield* on.soft(0.012, ...wings.flatMap((one) => one.feathers), ...[-0.075, 0, 0.075].map((x) => stroke([[x * 0.5, -0.2, 0.004], [x, -0.48, 0.012]], 3)));
    const bars = yield* on.soft(0.016, ...wings.flatMap((one) => one.bars), ...[-0.33, -0.43].map((y) => stroke([[-0.12, y, 0.02], [0, y - 0.02, 0.03], [0.12, y, 0.02]])));
    const thick = yield* on.run(all, 0.11);
    const shade = yield* on.each((i) => clamp(0.16 + 0.66 * Math.max(front[i], 0.92 * body[i]) + 0.12 * tail[i] + 0.30 * feathers[i]));
    const marks = yield* on.each((i) => 0.5 + 0.26 * Math.min(1, bars[i] * 1.3) * (1 - 0.7 * front[i]));
    return [yield* on.run(all, 0.010), shade, thick, marks];
}

const [HEAD, HIGH] = [[[0, 0.420], [0.115, 0.402], [0.198, 0.320], [0.212, 0.195], [0.160, 0.070], [0.075, 0.005]], [0, -0.012]];
const HEART = [[0.050, 0.352], [0.115, 0.358], [0.168, 0.300], [0.172, 0.205], [0.120, 0.095], [0.055, 0.038]];
/** Its head, `turned` round to you: 0 the back of it, 1 its face. */
function* head(on, turned) {
    const round = curve([...HEAD, HIGH, ...mirrored(HEAD.slice(1)).reverse()]);
    const all = yield* on.inside(round);
    const thick = yield* on.run(all, 0.10);
    if (!turned) {
        const crown = yield* on.soft(0.05, stroke([[-0.09, 0.26, 0.10], [0, 0.30, 0.16], [0.09, 0.26, 0.10]]));
        return [yield* on.run(all, 0.010), yield* on.each((i) => 0.62 + 0.22 * crown[i]), thick, yield* on.each(() => 0.5)];
    }
    // Half way round the heart is narrow and to one side, and only the near eye is all there.
    const at = turned < 1 ? ([x, y, ...rest]) => [0.085 + (x > 0 ? 0.52 : 0.92) * x, y, ...rest] : (p) => p;
    const heart = curve([[0, 0.292, 1], ...HEART, [0, 0.022, 1], ...mirrored(HEART).reverse()].map(at));
    const white = yield* on.soft(0.012, heart);
    const rim = yield* on.soft(0.012, stroke([...heart, heart[0]].filter((_, i) => i % 3 === 0).map(([x, y]) => [x, y, 0.016]), 1));
    const eyes = yield* on.soft(0.007, ...[-1, 1].map((s) => curve([[0.046, 0.194], [0.066, 0.236], [0.106, 0.242], [0.126, 0.212], [0.104, 0.180], [0.070, 0.172]].map(([x, y]) => at([s * x, y])))));
    const [ridge, bill] = [yield* on.soft(0.020, stroke([[0, 0.29, 0.012], [0, 0.18, 0.034], [0, 0.085, 0.044]].map(at))), yield* on.soft(0.010, stroke([[0, 0.120, 0.018], [0, 0.085, 0.034], [0, 0.050, 0.010]].map(at)))];
    const round_ = yield* on.soft(0.05, ...[-1, 1].map((s) => curve([[0.030, 0.170], [0.060, 0.255], [0.115, 0.262], [0.140, 0.205], [0.095, 0.150]].map(([x, y]) => at([s * x, y])))));
    const shade = yield* on.each((i) => mix(0.72, 0.02 + 0.22 * round_[i] + 0.34 * ridge[i], Math.min(1, white[i])));
    const marks = yield* on.each((i) => 0.5 + 0.34 * Math.max(Math.min(1, rim[i]), 0.8 * Math.min(1, bill[i])) * (1 - Math.min(1, eyes[i])) - 0.5 * Math.min(1, eyes[i] * 1.25));
    return [yield* on.run(all, 0.010), shade, thick, marks];
}

/** Its drawings: eight of the beat, the first again, and three of its head. */
export function owlPlates(wide, high) {
    const on = plate(wide, high, BOX);
    let first = null;
    function* draw(k) {
        if (k >= HEADS) return yield* head(on, (k - HEADS) / 2);
        if (k === BEATS && first) return first;
        const drawn = yield* flying(on, (k % BEATS) / BEATS);
        if (!k) first = drawn;
        return drawn;
    }
    return { on, many: HEADS + 3, draw };
}

/** One owl: `put({ x, y, z, size, lean, beat, turned })`, `beat` how many beats of its wings it has done, a whole number as it glides, and `turned` 0 to 1 how far its face has come round. */
export function owlCards({ scene, U, keep, later, phone }) {
    const card = cards({ scene, U, keep }, {
        picture: sheet({ keep, later }, owlPlates(...(phone ? [264, 198] : [360, 270])), 4), box: BOX, cols: 4, rows: 3, count: 2, own: 0.5, grass: 0, order: 6,
        coat: pigment(0xfff4e0), dusky: pigment(0xffcf92), dark: pigment(0x241a20), mark: pigment(0x9c6638),
    });
    return {
        mesh: card.mesh, u: card.u,
        put({ beat, turned, ...at }) {
            card.put(0, { ...at, frame: (((beat % 1) + 1) % 1) * BEATS });
            card.put(1, { ...at, frame: HEADS + Math.min(1.999, 2 * clamp(turned)) });
            card.commit(2);
        },
        rest: () => card.commit(0),
    };
}
