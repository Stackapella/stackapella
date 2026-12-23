// The first picture (docs/fly-worlds-plan.md, "The opening"): a landscape composed as a painter would, before a note is sung. A dark near
// edge that frames it, a stream that leads the eye back to the far peak, the paper plane resting large on a little ground of its own, and the
// light in the middle. Everything here is laid out on the picture (`x` from -1 to 1 across, `y` from 0 at the top to 1 at the bottom) and then
// set down in the land, so it holds on a phone and on a wide screen. Pure, unit-tested (tests/flight-opening.test.js).
//
//   openingFor({ seed, world, course, aspect, flip, BEAT }) -> {
//     name, hand       which of the compositions, and which side the peak is on
//     eye              { x, z, up, yaw, drop }: where the painter stands, how far over the ground, and which way they look
//     rest             { x, beat }: where the plane waits
//     brook(beat, mid, half)   the stream's middle and half its width: its own here, the valley's after `until`
//     knolls           rises in the ground (lay.js)
//     herd             where animals stand while it waits, `[{ x, beat, heading, size }]`
//     near             what grows at the picture's near edge (near.js)
//     sheet            how the paint lies on its paper (paper.js)
//   }

import { pathX } from '../kite-game.js';
import { PEAK } from './mornings.js';
import { dice } from './worlds.js';

export const ease = (t) => {
    const x = Math.min(1, Math.max(0, t));
    return x * x * (3 - 2 * x);
};

/** The picture's own shape: half its height and width as tangents, and how far down its horizon lies. */
export function frameOf(aspect) {
    const tall = aspect < 1;
    const half = Math.tan(((tall ? 54 : 40) * Math.PI) / 360);
    return { tall, half, wide: half * aspect, horizon: tall ? 0.38 : 0.41 };
}

/**
 * The compositions, each for a tall sheet and a wide one, drawn with the peak on the right (mirrored when it's on the left). `plane` and
 * `brook` are places on the ground as they're seen: `[x, y, half the water's width in units]`, from the near edge to the brink; `herd`,
 * `[x, y, which way it faces (1 right, -1 left), size]`; `up`, how high the eye is over the grass.
 */
const PICTURES = {
    // The stream in an S from the near corner to the far fall, a bough leaning in over it.
    brook: {
        tall: { up: 3.5, plane: [-0.3, 0.735], brook: [[1.25, 1.12, 1.1], [0.95, 0.88, 0.8], [0.6, 0.735, 0.7], [-0.08, 0.625, 0.8], [0.02, 0.548, 1.1], [0.42, 0.485, 1.7], [0.36, 0.45, 2]], herd: [[0.72, 0.505, -1, 1], [0.3, 0.482, 1, 0.94], [-0.42, 0.535, 1, 1.02], [-0.74, 0.487, 1, 0.75], [0.02, 0.474, -1, 0.9]] },
        wide: { up: 2.9, plane: [-0.33, 0.8], brook: [[0.82, 1.12, 1.3], [0.56, 0.93, 1.2], [0.1, 0.72, 1.1], [-0.12, 0.62, 1.2], [0.08, 0.55, 1.6], [0.3, 0.505, 2.2], [0.27, 0.475, 2.6]], herd: [[0.4, 0.56, -1, 1], [0.66, 0.53, -1, 0.96], [-0.2, 0.535, 1, 1.02], [0.5, 0.503, 1, 0.72], [-0.42, 0.565, 1, 0.94], [-0.06, 0.502, 1, 0.9]] },
        near: { bough: 'far', grass: [[-1.1, 1.1, 0.12], [-1.15, -0.45, 0.3], [0.7, 1.15, 0.2]], flowers: [[-1, -0.35, 0.34, 9], [0.45, 1, 0.24, 6]] },
    },
    // From under a great tree, its trunk dark down one side and its leaves over the top.
    tree: {
        tall: { up: 3.6, plane: [0.2, 0.745], brook: [[2.6, 0.86, 1.2], [1.2, 0.68, 1.1], [0.3, 0.585, 1.1], [-0.25, 0.53, 1.3], [0.14, 0.485, 1.7], [0.36, 0.45, 2]], herd: [[-0.36, 0.5, 1, 1], [0.5, 0.545, -1, 1.02], [0.82, 0.5, -1, 0.94], [0.22, 0.475, 1, 0.74], [-0.04, 0.48, 1, 0.9]] },
        wide: { up: 3, plane: [0.1, 0.79], brook: [[1.6, 0.86, 1.4], [0.8, 0.7, 1.3], [0.2, 0.6, 1.4], [-0.08, 0.55, 1.6], [0.12, 0.51, 2.2], [0.27, 0.475, 2.6]], herd: [[-0.18, 0.535, 1, 1], [0.44, 0.565, -1, 1.02], [0.66, 0.53, -1, 0.94], [0.5, 0.505, 1, 0.74], [-0.4, 0.56, 1, 0.96], [0.02, 0.503, 1, 0.9]] },
        near: { trunk: true, bough: 'near', grass: [[-1.1, 1.1, 0.12], [-1.1, -0.2, 0.2], [0.65, 1.1, 0.24]], flowers: [[-0.9, 0, 0.2, 6], [0.5, 1, 0.3, 6]] },
    },
    // Low among tall flowers, the land opening between them.
    flowers: {
        tall: { up: 3.1, plane: [0.04, 0.72], brook: [[-1.5, 1.1, 1], [-0.9, 0.8, 1], [-0.1, 0.61, 1], [0.34, 0.545, 1.2], [0.2, 0.49, 1.6], [0.37, 0.45, 2]], herd: [[-0.3, 0.497, 1, 1], [-0.7, 0.53, 1, 0.95], [0.74, 0.525, -1, 1.02], [-0.06, 0.474, 1, 0.72], [0.52, 0.482, -1, 0.9]] },
        wide: { up: 2.6, plane: [0.02, 0.78], brook: [[-1.1, 1.1, 1.2], [-0.7, 0.8, 1.2], [-0.2, 0.63, 1.2], [0.14, 0.56, 1.5], [0.08, 0.51, 2], [0.27, 0.475, 2.6]], herd: [[-0.22, 0.525, 1, 1], [-0.44, 0.56, 1, 0.95], [0.5, 0.56, -1, 1.02], [-0.08, 0.502, 1, 0.72], [0.34, 0.515, -1, 0.94], [-0.62, 0.525, -1, 0.9]] },
        near: { grass: [[-1.1, 1.1, 0.13], [-1.15, -0.5, 0.4], [0.5, 1.15, 0.44]], flowers: [[-1.05, -0.42, 0.46, 12], [0.44, 1.05, 0.5, 13], [-0.35, 0.4, 0.1, 5]] },
    },
    // Still water in the middle of it all, with the mountain standing on its head in it.
    water: {
        tall: { up: 3.7, plane: [-0.36, 0.77], brook: [[2.4, 1.0, 2.2], [1.35, 0.8, 2.4], [0.5, 0.66, 2.7], [0.25, 0.57, 4], [0.32, 0.51, 5.2], [0.4, 0.475, 3.6], [0.36, 0.45, 2.2]], herd: [[-0.4, 0.515, 1, 1], [-0.74, 0.545, 1, 0.95], [-0.12, 0.482, 1, 0.74], [-0.66, 0.483, -1, 1], [-0.96, 0.474, 1, 0.9]] },
        wide: { up: 3.1, plane: [-0.38, 0.81], brook: [[1.3, 1.0, 3.2], [0.8, 0.78, 3.4], [0.36, 0.66, 4.2], [0.16, 0.58, 6], [0.2, 0.53, 7], [0.26, 0.5, 4.6], [0.27, 0.475, 2.8]], herd: [[-0.24, 0.545, 1, 1], [-0.46, 0.57, 1, 0.95], [-0.14, 0.51, 1, 0.74], [-0.62, 0.535, -1, 1], [0.7, 0.55, -1, 0.96], [-0.36, 0.512, -1, 0.9]] },
        near: { reeds: [0.42, 1.12, 0.52], grass: [[-1.1, 1.1, 0.1], [-1.12, -0.6, 0.26]], flowers: [[-1, -0.5, 0.26, 7], [0.4, 0.95, 0.4, 5]] },
    },
};
const HEADLAND = 4.2;
export const OPENINGS = Object.keys(PICTURES);

/** A smooth curve through points `[at, ...values]` with `at` rising: `(at) => values`. */
function through(points) {
    return (at) => {
        let i = 0;
        while (i < points.length - 2 && at > points[i + 1][0]) i++;
        const [a, b, c, d] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]];
        const span = c[0] - b[0];
        const t = Math.min(1, Math.max(0, (at - b[0]) / span));
        return b.slice(1).map((from, k) => {
            const to = c[k + 1];
            const m0 = ((to - a[k + 1]) / (c[0] - a[0] || 1)) * span;
            const m1 = ((d[k + 1] - from) / (d[0] - b[0] || 1)) * span;
            const t2 = t * t;
            const t3 = t2 * t;
            return (2 * t3 - 3 * t2 + 1) * from + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * to + (t3 - t2) * m1;
        });
    };
}

/** Looking from `eye`, the way a place on the picture lies, a unit ahead: `[right, up, back]` in the world. */
export function rayAt(eye, frame, x, y) {
    const { half, wide } = frame;
    const u = (1 - 2 * y) * half;
    const n = Math.hypot(1, eye.drop);
    const [up, ahead] = [(u - eye.drop) / n, (1 + u * eye.drop) / n];
    const [c, s] = [Math.cos(eye.yaw), Math.sin(eye.yaw)];
    return [x * wide * c + ahead * s, up, x * wide * s - ahead * c];
}

export function openingFor({ seed, course, aspect = 16 / 9, flip = false, name = null, among = OPENINGS, sea = false, BEAT }) {
    const roll = dice(seed ^ 0x0be9);
    const pick = name ?? among[Math.floor(roll() * among.length)];
    const { near, ...sheets } = PICTURES[pick];
    const frame = frameOf(aspect);
    const picture = frame.tall ? sheets.tall : sheets.wide;
    const hand = flip ? -1 : 1;
    const beat = -course.countIn - 1; // where the song's own way begins (kite-watercolor.js)
    // The peak at the picture's own strong place, two thirds across.
    const yaw = hand * (Math.atan(PEAK) - Math.atan(frame.wide * (frame.tall ? 0.42 : 0.33)));
    const eye = { x: 0, z: 0, up: picture.up, yaw, drop: frame.half * (1 - 2 * frame.horizon) };
    const ground = (x, y) => {
        const [a, b, c] = rayAt(eye, frame, x * hand, y);
        const t = -eye.up / b;
        return [a * t, c * t];
    };
    // Set down in the land with the plane on the song's own way.
    const [px, pz] = ground(...picture.plane);
    eye.x = pathX(beat) - px;
    eye.z = -beat * BEAT - pz;
    const set = (x, y) => {
        const [a, b] = ground(x, y);
        return [eye.x + a, -(eye.z + b) / BEAT];
    };
    const jitter = (k) => (roll() - 0.5) * k;
    const line = through(picture.brook.map(([x, y, half], i) => {
        const [at, on] = set(x + (i && i < picture.brook.length - 2 ? jitter(0.09) : 0), y);
        return [on, at, half * (0.92 + roll() * 0.18)];
    }).sort((a, b) => a[0] - b[0]));
    const until = 9;
    const rest = { x: pathX(beat), beat };
    return {
        name: pick, hand, frame, eye, rest, sea, near, until,
        stand: sea ? HEADLAND : 0, // how far that ground is over the land's own level
        plane: picture.plane, away: -pz, // on the picture, and how far off
        seed: Math.floor(roll() * 4294967295),
        brook(on, mid, half) {
            const k = ease((until - on) / 3.5);
            if (k <= 0) return [mid, half];
            const [x, wide] = line(on);
            return [mid + (x - mid) * k, half + (wide - half) * k];
        },
        // A little ground of its own under the plane; out at sea, the headland you look from.
        knolls: sea
            ? [{ x: rest.x + (eye.x - rest.x) * 0.35, beat: rest.beat - (eye.z + rest.beat * BEAT) * 0.35 / BEAT, r: 18, h: HEADLAND, level: true }, { x: rest.x - hand * 13, beat: rest.beat - 0.6, r: 15, h: HEADLAND, level: true }]
            : [{ x: rest.x, beat: rest.beat, r: frame.tall ? 1.15 : 2.8, h: frame.tall ? 0.35 : 0.75 }],
        herd: picture.herd.map(([x, y, facing, size]) => {
            let [at, on] = set(x + jitter(0.06), y);
            // Drinking at the edge, never standing in it.
            const [mid, half] = line(on);
            if (!sea && Math.abs(at - mid) < half + 1.1) at = mid + (at < mid ? -1 : 1) * (half + 1.1);
            return { x: at, beat: on, heading: -facing * hand * (1.15 + jitter(0.5)), size };
        }),
        sheet: { style: Math.floor(roll() * 3), seed: roll() },
    };
}
