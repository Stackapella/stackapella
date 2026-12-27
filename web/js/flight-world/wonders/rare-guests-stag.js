// The white stag (rare-guests.js), once in a hundred flights: it stands on the hill's crown with its head low, and as your note reaches it, slowly lifts it and
// looks at you, all the way past. Painted, and not built of parts (rare-guests-plate.js): its outline is our own, after looking at red deer in photographs and
// at Carl Bøgh's white stag, all of them nobody's property.

import { SMOKE } from '../life/spray.js';
import { clamp, ease, halfWide, levelAt, mix, outside, pigment, placeFor } from './rare-guests-kit.js';
import { cards, curve, plate, sheet, stroke } from './rare-guests-plate.js';

// In its own height at the shoulder, facing right, its feet at 0 and its face half round to us.
const BOX = [-0.80, -0.08, 0.92, 2.20];
const TRUNK = [
    [0.400, 1.330], [0.352, 1.225], [0.325, 1.120], [0.270, 1.040], [0.190, 1.000], [0.060, 0.972], [-0.100, 0.970], [-0.250, 0.992], [-0.360, 0.990], [-0.455, 0.950], [-0.520, 0.880], [-0.548, 0.790], [-0.540, 0.690],
    [-0.480, 0.590], [-0.350, 0.560], [-0.210, 0.535], [-0.060, 0.496], [0.100, 0.468], [0.240, 0.470], [0.350, 0.498], [0.440, 0.556], [0.505, 0.640], [0.548, 0.735], [0.572, 0.830], [0.566, 0.930], [0.584, 1.030], [0.572, 1.130], [0.548, 1.230], [0.520, 1.300],
];
const HEAD = [[0.402, 1.455], [0.440, 1.492], [0.492, 1.500], [0.542, 1.482], [0.572, 1.432], [0.584, 1.372], [0.604, 1.306], [0.622, 1.246], [0.614, 1.204], [0.580, 1.184], [0.538, 1.194], [0.508, 1.232], [0.462, 1.284], [0.424, 1.340], [0.402, 1.398]];
const EARS = [
    [[0.424, 1.476], [0.362, 1.520], [0.296, 1.532], [0.232, 1.516, 1], [0.272, 1.470], [0.334, 1.432], [0.412, 1.420]],
    [[0.548, 1.482], [0.606, 1.538], [0.662, 1.562], [0.720, 1.560, 1], [0.694, 1.510], [0.644, 1.462], [0.572, 1.430]],
];
const [NEAR_FORE, FAR_FORE, NEAR_HIND, FAR_HIND] = [
    [[0.372, 0.700, 0.200], [0.388, 0.560, 0.138], [0.396, 0.430, 0.084], [0.400, 0.318, 0.066], [0.396, 0.200, 0.043], [0.398, 0.092, 0.050], [0.416, 0.042, 0.043], [0.432, -0.010, 0.060]],
    [[0.270, 0.600, 0.150], [0.262, 0.450, 0.082], [0.252, 0.322, 0.060], [0.250, 0.200, 0.040], [0.246, 0.096, 0.046], [0.262, 0.050, 0.040], [0.276, 0.004, 0.054]],
    [[-0.392, 0.800, 0.320], [-0.400, 0.660, 0.272], [-0.392, 0.540, 0.180], [-0.440, 0.440, 0.104], [-0.512, 0.350, 0.068], [-0.506, 0.220, 0.045], [-0.496, 0.098, 0.052], [-0.476, 0.046, 0.044], [-0.460, -0.008, 0.060]],
    [[-0.270, 0.640, 0.230], [-0.224, 0.520, 0.140], [-0.262, 0.420, 0.084], [-0.312, 0.336, 0.060], [-0.286, 0.214, 0.041], [-0.258, 0.100, 0.047], [-0.238, 0.052, 0.041], [-0.222, 0.004, 0.054]],
];
const TAIL = [[-0.522, 0.905, 0.040], [-0.566, 0.860, 0.060], [-0.584, 0.790, 0.040], [-0.578, 0.750, 0.012]];
// Its left crown: the beam, and its points in order, brow to top. The right one is the same, a little turned away.
const BEAM = [[0.446, 1.485, 0.040], [0.402, 1.560, 0.036], [0.326, 1.640, 0.033], [0.254, 1.740, 0.031], [0.214, 1.860, 0.028], [0.216, 1.975, 0.022], [0.246, 2.085, 0.008]];
const POINTS = [
    [[0.434, 1.512, 0.027], [0.424, 1.575, 0.021], [0.436, 1.665, 0.007]], [[0.392, 1.570, 0.026], [0.374, 1.640, 0.020], [0.384, 1.735, 0.007]], [[0.258, 1.735, 0.026], [0.300, 1.800, 0.020], [0.318, 1.895, 0.007]],
    [[0.214, 1.900, 0.024], [0.166, 1.965, 0.018], [0.142, 2.060, 0.006]], [[0.216, 1.960, 0.022], [0.206, 2.050, 0.015], [0.190, 2.135, 0.006]],
];
const turned = (line) => line.map(([x, y, w]) => [0.4900 + (0.4900 - x) * 0.90 + 0.02 * (y - 1.48), y + 0.012 * (y - 1.48), w * 0.94]);

/** Its plate, as `cards` reads it: where it is, its shade, how thick it is, its darks and its crown. */
export const stagPlate = (wide, high) => { const on = plate(wide, high, BOX); return { on, draw: () => washes(on) }; };
function* washes(on) {
    const crown = yield* on.inside(...[BEAM, ...POINTS].flatMap((line) => [stroke(line), stroke(turned(line))]));
    const far = yield* on.inside(stroke(FAR_FORE), stroke(FAR_HIND));
    const near = yield* on.inside(curve(TRUNK), curve(HEAD), ...EARS.map((one) => curve(one)), stroke(NEAR_FORE), stroke(NEAR_HIND), stroke(TAIL));
    const all = yield* on.each((i) => Math.max(crown[i], far[i], near[i]));
    const thick = yield* on.run(yield* on.each((i) => Math.max(near[i], 0.72 * far[i], 0.35 * crown[i])), 0.085);
    // The second wash: under the belly and the jaw, behind the shoulder, down the thigh, and over the legs further off.
    const soft = (reach, ...lines) => on.soft(reach, ...lines.map((line) => stroke(line)));
    const under = yield* soft(0.05, [[-0.42, 0.60, 0.05], [-0.20, 0.555, 0.10], [0.08, 0.500, 0.11], [0.30, 0.510, 0.09], [0.46, 0.600, 0.05]]);
    const folds = yield* soft(0.035, [[0.262, 0.930, 0.02], [0.212, 0.800, 0.05], [0.250, 0.640, 0.06], [0.310, 0.560, 0.02]], [[-0.250, 0.850, 0.02], [-0.222, 0.710, 0.05], [-0.262, 0.590, 0.04]], [[-0.470, 0.560, 0.03], [-0.455, 0.450, 0.05], [-0.500, 0.380, 0.02]]);
    const throat = yield* soft(0.028, [[0.440, 1.310, 0.03], [0.500, 1.200, 0.085], [0.520, 1.080, 0.060], [0.500, 0.950, 0.02]]);
    // The long hair of its throat, in a few strokes, each its own way.
    const mane = yield* soft(0.007, ...Array.from({ length: 11 }, (_, i) => { const k = i / 10; return [[0.415 + 0.035 * Math.sin(i * 2.3) + 0.02 * k, 1.215 - 0.36 * k, 0.004], [0.452 + 0.03 * Math.sin(i * 2.3 + 0.4), 1.150 - 0.36 * k, 0.013], [0.496 + 0.024 * Math.sin(i * 1.7), 1.070 - 0.36 * k, 0.003]]; }));
    const hind = yield* soft(0.01, FAR_FORE, FAR_HIND);
    const shade = yield* on.each((i) => Math.max(0.62 * hind[i] * (1 - near[i]), 0.80 * under[i], 0.62 * folds[i], 0.62 * throat[i], 0.55 * mane[i]));
    // Its darks: the eyes, the nose, the hollow of each ear, the hooves; all of them soft.
    const eyes = yield* soft(0.010, [[0.424, 1.402, 0.006], [0.441, 1.408, 0.024], [0.458, 1.396, 0.008]], [[0.538, 1.400, 0.006], [0.553, 1.410, 0.022], [0.567, 1.404, 0.006]]);
    const nose = yield* soft(0.010, [[0.566, 1.222, 0.018], [0.588, 1.214, 0.036], [0.608, 1.222, 0.018]], [[0.548, 1.198, 0.004], [0.576, 1.194, 0.008], [0.600, 1.198, 0.004]]);
    const ears = yield* soft(0.012, [[0.390, 1.456, 0.016], [0.332, 1.482, 0.030], [0.270, 1.504, 0.008]], [[0.584, 1.464, 0.014], [0.636, 1.504, 0.028], [0.686, 1.538, 0.008]]);
    const hooves = yield* soft(0.010, [[0.420, 0.030, 0.045], [0.434, -0.010, 0.060]], [[0.266, 0.040, 0.040], [0.278, 0.004, 0.054]], [[-0.472, 0.036, 0.046], [-0.458, -0.008, 0.060]], [[-0.234, 0.044, 0.042], [-0.222, 0.004, 0.054]]);
    const horn = yield* on.run(crown, 0.006);
    const marks = yield* on.each((i, x, y) => 0.5 - 0.5 * Math.min(1, Math.max(0.95 * eyes[i], 0.80 * nose[i], 0.40 * ears[i], 0.85 * hooves[i])) + 0.5 * horn[i] * (y > 1.49 ? 1 - near[i] : 0));
    return [yield* on.run(all, 0.008), shade, thick, marks];
}

export function stag({ scene, U, keep, later, phone, still, lay, beat, BEAT, pace, high, taken, clear, air, lead, lasts, world, roll, whole }) {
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
                if (whole && phone && !easy) score -= 5 * outside(far, x - lay.path(beat + (t * pace) / BEAT), 1.9) + (side < 0 ? 4 : 0); // rather not under the plane and its tail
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
    if (whole) for (let k = 0; k < 6; k++) taken(mix(x + side * 2.4, lay.path(b - k), k * 0.12), b - k * 0.9, 2.8); // nor a bush before it
    const y = lay.height(x, b);
    const card = cards({ scene, U, keep }, {
        picture: sheet({ keep, later }, stagPlate(...(phone ? [360, 476] : [580, 768]))), box: BOX, count: 1, own: 1, solid: true, grass: 0.05,
        coat: pigment(0xfdfaf2), dusky: pigment(0xa9b0d6), dark: pigment(0x3a3048), mark: pigment(0xdcc49a),
        // Its neck is brought down from the shoulder, the head the most; the back and the chest stay where they are.
        straight: /* glsl */ `vec2 d = q - vec2(0.300, 0.930); float r = length(d), way = atan(d.y, d.x);
    float k = smoothstep(0.10, 0.50, r) * smoothstep(-0.35, 0.10, way + 0.25 * uPose.x) * smoothstep(2.75, 2.35, way); float t = uPose.x * k; q = vec2(0.300, 0.930) + mat2(cos(t), -sin(t), sin(t), cos(t)) * d;`,
    });
    let puffed = 0;
    return {
        things: [card.mesh],
        rest() { puffed = 0; card.commit(0); },
        run(t) {
            const time = still ? 0 : U.uTime.value;
            // Slowly up, on your note, and there it stays; its breath goes in and out.
            const down = still ? 0 : 0.62 * (1 - ease((t + 1) / 2.6));
            card.u.uPose.value.x = down + 0.012 * Math.sin(time * 1.3);
            card.u.uIn.value = still ? 1 : ease((t + lead) / 1.6) * (1 - ease((t - lasts + 1.4) / 1.4));
            card.u.uOwn.value = 0.35 + 0.5 * Math.max(U.uNight.value, 0.6 * U.uDusk.value); // white, in whatever light there is
            card.put(0, { x, y, z: -b * BEAT, size, side: -side });
            // Its breath, in the cool of the evening.
            if (!still && t > 1.9 + puffed * 1.7 && puffed < 3 && (U.uDusk.value + U.uNight.value > 0.4 || world === 'winter')) {
                puffed += 1;
                for (let q = 0; q < 3; q++) air.throw(SMOKE, [x - side * size * 0.64, y + size * 1.2, -b * BEAT + 0.3], [-side * (0.7 + 0.3 * q), 0.12, 0.3], 1.7, 0.12, 0.8, 0.12);
            }
            card.commit(1);
        },
    };
}
