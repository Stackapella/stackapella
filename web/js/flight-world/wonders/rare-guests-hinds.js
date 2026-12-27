// Every deer on the hills lifts its head at once, on your note, and looks at you (rare-guests.js, `hillside`), once in a hundred flights. Hinds and their young, painted (rare-guests-plate.js):
// one drawing in six places of its movement, from the grass to the whole face turned to you. Its outline is our own, after looking at roe and red deer in photographs that are nobody's property.

import { clamp, ease, halfWide, levelAt, pigment, standing } from './rare-guests-kit.js';
import { cards, curve, plate, sheet, stroke } from './rare-guests-plate.js';

const POSES = 6;
// In its own height at the shoulder, facing right, its feet at 0.
const BOX = [-0.66, -0.08, 1.18, 1.86];
const TRUNK = [
    [0.300, 1.000], [0.215, 1.010], [0.100, 0.972], [-0.060, 0.962], [-0.210, 0.990], [-0.330, 0.992], [-0.430, 0.945], [-0.492, 0.860], [-0.506, 0.760], [-0.470, 0.660], [-0.390, 0.600],
    [-0.270, 0.590], [-0.130, 0.560], [0.020, 0.525], [0.160, 0.515], [0.280, 0.545], [0.370, 0.610], [0.430, 0.700], [0.452, 0.800], [0.430, 0.900], [0.375, 0.970],
];
const [NEAR_FORE, FAR_FORE, NEAR_HIND, FAR_HIND] = [
    [[0.310, 0.720, 0.170], [0.318, 0.580, 0.105], [0.322, 0.450, 0.062], [0.326, 0.330, 0.050], [0.320, 0.200, 0.033], [0.322, 0.090, 0.038], [0.338, 0.040, 0.033], [0.350, -0.010, 0.046]],
    [[0.200, 0.620, 0.110], [0.182, 0.460, 0.062], [0.164, 0.330, 0.046], [0.168, 0.200, 0.031], [0.160, 0.096, 0.036], [0.174, 0.048, 0.031], [0.186, 0.004, 0.042]],
    [[-0.360, 0.800, 0.270], [-0.362, 0.670, 0.215], [-0.350, 0.550, 0.130], [-0.396, 0.440, 0.076], [-0.462, 0.352, 0.052], [-0.454, 0.220, 0.034], [-0.446, 0.098, 0.040], [-0.428, 0.046, 0.034], [-0.414, -0.008, 0.046]],
    [[-0.250, 0.660, 0.170], [-0.214, 0.530, 0.104], [-0.250, 0.420, 0.062], [-0.298, 0.336, 0.045], [-0.276, 0.214, 0.031], [-0.250, 0.100, 0.036], [-0.232, 0.050, 0.031], [-0.218, 0.004, 0.042]],
];
const TAIL = [[-0.468, 0.900, 0.040], [-0.512, 0.850, 0.052], [-0.524, 0.790, 0.036], [-0.518, 0.748, 0.010]];
// Its head from the poll, along the face and up from it: seen from the side, at the grass, and from in front, looking at you.
const SIDE = [[-0.030, 0.020], [0.000, 0.052], [0.060, 0.074], [0.120, 0.066], [0.190, 0.044], [0.255, 0.030], [0.288, 0.004], [0.278, -0.030], [0.225, -0.044], [0.160, -0.060], [0.090, -0.078], [0.010, -0.070]];
const FRONT = [[-0.040, 0.004], [-0.022, 0.060], [0.036, 0.086], [0.104, 0.080], [0.174, 0.052], [0.236, 0.042], [0.268, 0.002], [0.238, -0.038], [0.174, -0.050], [0.104, -0.080], [0.036, -0.088], [-0.022, -0.062]];
const mixed = (a, b, k) => a.map((p, i) => p.map((v, j) => v + (b[i][j] - v) * k));

/** One place of its movement: `k` 0 its nose in the grass, 1 its head up and its face to you. */
function* pose(on, k) {
    // Its neck goes round from the shoulder, bent the more the further out; the head levels, then comes round.
    const [low, tall] = [-0.52 + 1.52 * k, -1.02 + 2.42 * k];
    const neck = [[0.255, 0.820, 0.330]];
    const [LONG, PARTS] = [0.57, 5];
    let [x, y] = [0.270, 0.835];
    for (let i = 1; i <= PARTS; i++) {
        const a = low + ((tall - low) * i) / PARTS;
        x += (Math.cos(a) * LONG) / PARTS; y += (Math.sin(a) * LONG) / PARTS;
        neck.push([x, y, 0.310 - 0.160 * (i / PARTS) ** 0.62]);
    }
    const face = -1.22 + 0.62 * Math.sin(Math.PI * Math.min(1, k * 1.05)) - 0.06 * k;
    const [cs, sn] = [Math.cos(face), Math.sin(face)];
    const big = 1.12;
    const out = ([a, b, ...more]) => [x + big * (a * cs - b * sn), y + big * (a * sn + b * cs), ...more.map((wide) => wide * big)];
    const line = (points) => stroke(points.map(out));
    const turned = ease((k - 0.35) / 0.65);
    const both = (a, b) => line(mixed(a, b, turned));
    const ears = [
        both([[-0.010, 0.030, 0.026], [-0.060, 0.080, 0.078], [-0.115, 0.122, 0.070], [-0.180, 0.150, 0.006]], [[-0.004, 0.056, 0.030], [-0.062, 0.112, 0.092], [-0.118, 0.164, 0.080], [-0.180, 0.212, 0.006]]),
        both([[0.012, 0.040, 0.024], [-0.030, 0.104, 0.064], [-0.070, 0.158, 0.056], [-0.116, 0.202, 0.006]], [[-0.004, -0.058, 0.030], [-0.062, -0.114, 0.092], [-0.118, -0.166, 0.080], [-0.180, -0.214, 0.006]]),
    ];
    const far = yield* on.inside(stroke(FAR_FORE), stroke(FAR_HIND));
    const near = yield* on.inside(curve(TRUNK), stroke(neck), curve(mixed(SIDE, FRONT, turned).map(out)), ...ears, stroke(NEAR_FORE), stroke(NEAR_HIND), stroke(TAIL));
    const all = yield* on.each((i) => Math.max(near[i], far[i]));
    const thick = yield* on.run(yield* on.each((i) => Math.max(near[i], 0.7 * far[i])), 0.09);
    const under = yield* on.soft(0.05, stroke([[-0.38, 0.62, 0.05], [-0.16, 0.585, 0.10], [0.08, 0.545, 0.11], [0.26, 0.560, 0.09], [0.38, 0.650, 0.04]]));
    const folds = yield* on.soft(0.035, stroke([[0.195, 0.920, 0.02], [0.155, 0.790, 0.05], [0.190, 0.640, 0.05]]), stroke([[-0.215, 0.840, 0.02], [-0.195, 0.710, 0.05], [-0.240, 0.600, 0.04]]));
    // Under its neck and its jaw, wherever they are.
    const throat = yield* on.soft(0.035, stroke(neck.slice(1).map(([a, b, wide], i, line_) => { const [c, d] = [line_[Math.min(i + 1, line_.length - 1)], line_[Math.max(i - 1, 0)]]; const l = Math.hypot(c[0] - d[0], c[1] - d[1]); return [a + ((c[1] - d[1]) / l) * wide * 0.32, b - ((c[0] - d[0]) / l) * wide * 0.32, 0.055]; })));
    const shade = yield* on.each((i) => Math.max(0.6 * far[i] * (1 - near[i]), 0.80 * under[i], 0.34 * folds[i], 0.62 * throat[i]));
    const eyes = yield* on.soft(0.010, both([[0.076, 0.034, 0.010], [0.092, 0.036, 0.026], [0.110, 0.032, 0.008]], [[0.078, 0.060, 0.010], [0.092, 0.062, 0.028], [0.108, 0.056, 0.008]]), both([[0.080, 0.032, 0.008], [0.092, 0.034, 0.022], [0.106, 0.030, 0.006]], [[0.078, -0.062, 0.010], [0.092, -0.064, 0.028], [0.108, -0.058, 0.008]]));
    const nose = yield* on.soft(0.010, both([[0.262, 0.022, 0.018], [0.276, 0.002, 0.034], [0.272, -0.018, 0.012]], [[0.238, 0.026, 0.020], [0.248, 0.000, 0.044], [0.238, -0.026, 0.020]]));
    const hooves = yield* on.soft(0.010, ...[NEAR_FORE, FAR_FORE, NEAR_HIND, FAR_HIND].map((leg) => stroke(leg.slice(-2))));
    const hollows = yield* on.soft(0.012, both([[-0.050, 0.070, 0.020], [-0.100, 0.110, 0.036], [-0.140, 0.132, 0.010]], [[-0.050, 0.100, 0.026], [-0.100, 0.148, 0.046], [-0.146, 0.184, 0.012]]), both([[-0.030, 0.100, 0.010], [-0.062, 0.146, 0.018], [-0.090, 0.176, 0.006]], [[-0.050, -0.102, 0.026], [-0.100, -0.150, 0.046], [-0.146, -0.186, 0.012]]));
    // Pale: the patch round its tail, the throat, the muzzle over the nose.
    const pale = yield* on.soft(0.024, stroke([[-0.470, 0.880, 0.05], [-0.478, 0.790, 0.085], [-0.448, 0.690, 0.07], [-0.420, 0.600, 0.02]]), both([[0.190, -0.030, 0.03], [0.240, -0.022, 0.04], [0.262, -0.014, 0.02]], [[0.196, 0.000, 0.05], [0.222, 0.000, 0.066], [0.240, 0.000, 0.03]]));
    const marks = yield* on.each((i) => { const dark = Math.max(0.95 * eyes[i], 0.92 * nose[i], 0.8 * hooves[i], 0.45 * hollows[i]); return 0.5 - 0.5 * Math.min(1, dark) + 0.34 * pale[i] * (1 - Math.min(1, 2 * dark)); });
    return [yield* on.run(all, 0.008), shade, thick, marks];
}

/** All its places side by side, three and three. */
export const hindPlates = (wide, high) => { const on = plate(wide, high, BOX); return { on, many: POSES, draw: (k) => pose(on, k / (POSES - 1)) }; };

export function hillside({ scene, U, keep, later, phone, still, roll, lay, beat, BEAT, pace, taken, clear, lead, lasts, world, whole }) {
    const want = phone ? 40 : 64;
    const [apart, along] = whole ? [3.4, 0.55] : [1.7, 1]; // room round each to be seen, and more of it along the way, where one would stand in front of another
    const herdOf = [];
    for (let i = 0; i < 1500 && herdOf.length < 64; i++) {
        const [far, off, hand, a, c] = [roll(), roll(), roll(), roll(), roll()];
        const ahead = 10 + (lasts * pace + 20) * far ** 1.15;
        const b = beat + ahead / BEAT;
        const side = hand < 0.5 ? -1 : 1;
        const x = lay.path(b) + side * (2.2 + off * (3 + ahead * (phone ? 0.24 : 0.5)));
        if (lay.shore(x, b) < 0.7 || clear(x, b, 1) || lay.stone(x, b, 1.4) || herdOf.some((one) => Math.hypot(one.x - x, (one.b - b) * BEAT * along) < apart) || !levelAt(lay, x, b, BEAT)) continue;
        herdOf.push({ x, b, y: lay.height(x, b), ahead, side: Math.sin(-side * (0.4 + 1.9 * a) + (c - 0.5)) < 0 ? 1 : -1, own: c, size: c < 0.16 ? 1.25 : 1.9 + 0.4 * a });
    }
    herdOf.length = Math.min(herdOf.length, want);
    const n = herdOf.length;
    if (!n) return { things: [], run() {} };
    herdOf.sort((one, other) => other.b - one.b); // the furthest is painted first
    const coats = (world === 'winter' ? [0x9c7a60, 0xab8a6c, 0x8a6852] : [0xd3a070, 0xc08a5c, 0xe0b588, 0xb07c54]).map(pigment);
    const card = cards({ scene, U, keep }, { picture: sheet({ keep, later }, hindPlates(...(phone ? [192, 204] : [288, 306])), 3), box: BOX, cols: 3, rows: 2, count: n, own: 0.3, coat: coats[0], dusky: pigment(0xa88078), dark: pigment(0x2e2024), mark: pigment(0xfbeed6) });
    herdOf.forEach((one, i) => { card.dress(i, coats[Math.floor(one.own * 40) % coats.length]); taken(one.x, one.b, 1.5); });
    return {
        things: [card.mesh],
        rest: () => card.commit(0),
        run(t, now, camera) {
            const time = still ? 0 : U.uTime.value;
            card.u.uIn.value = still ? 1 : ease((t + lead) / 1.4) * (1 - ease((t - lasts + 0.9) / 0.9));
            card.u.uOwn.value = 0.22 + 0.2 * Math.max(U.uNight.value, U.uDusk.value);
            herdOf.forEach((one, i) => {
                // All at once, but for a breath between the near ones and the far.
                const up = ease((t + 0.12 - one.ahead * 0.006 - one.own * 0.22) / 0.75);
                const crops = 0.35 * (0.5 + 0.5 * Math.sin(time * 1.6 + one.own * 40)); // its nose about in the grass
                const at = { x: one.x, y: one.y, z: -one.b * BEAT };
                card.put(i, { ...at, size: one.size, side: one.side, frame: Math.max(crops * (1 - up), (POSES - 1.001) * up), there: whole && phone && camera ? standing(camera, at) : 1 });
            });
            card.commit(n);
        },
    };
}
