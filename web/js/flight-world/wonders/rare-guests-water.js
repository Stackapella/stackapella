// Those you may meet on the water (rare-guests.js). A fish leaps once (`leap`), and its rings
// spread; at sea `dolphins` keep you company. The swans are painted (rare-guests-swans.js).

import { bake, clamp, ease, mix, Shape, TAU } from '../life/rig.js';
import { DROP, RIPPLE, SMOKE } from '../life/spray.js';
import { halfWide, imageOf, pigment, placeFor, softly, waterRound } from './rare-guests-kit.js';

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

export function dolphins({ scene, U, keep, phone, still, roll, lay, beat, BEAT, spb, pace, air, taken, lead, lasts, way = null }) {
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
    // With words in the picture each goes up where none is over it, at its own side or the other, near or further on; and when there's no such place it stays under.
    const places = [1, -1].flatMap((over) => [0, 6, 12, 20].map((more) => ({ over, more })));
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
                if (way && turn !== one.turn && u >= 0) {
                    const at = ({ over, more }, beat) => { const by = beat + (one.ahead * near + more) / BEAT; const k = Math.max(0, Math.min(1, ((beat - now) * spb) / long + u)); return { x: lay.path(by) + one.x * over, y: water - 0.75 + 4 * k * (1 - k) * (one.high + 0.75), z: -by * BEAT, tall: one.size * 0.8, wide: one.size * 0.9 }; };
                    [one.turn, one.at] = [turn, way.clearest(places, at, now, now + long / spb)];
                }
                if (one.at === null) return;
                const { over, more } = one.at ?? { over: 1, more: 0 };
                const b = now + (one.ahead * near + more) / BEAT;
                const x = lay.path(b) + one.x * over + 0.35 * Math.sin(t * 0.7 + i * 2);
                const z = -b * BEAT;
                const last = t - (u * long) + long > lasts; // none is caught in the air at the end
                if (!still && turn >= 0 && !last) {
                    if (one.was !== turn && u > 0.05 && u < 0.4) { one.was = turn; splash({ air, roll }, [x, water, z + 0.7], 1.2, pace * 0.7); air.throw(RIPPLE, [x, water + 0.05, z + 0.7], [0, 0, 0], 2.4, 0.6, 5, 0); }
                    if (one.was === turn && u > 0.92 && u < 1.3) { one.was = turn - 0.5; splash({ air, roll }, [x, water, z - 0.8], 1.5, pace * 0.6); air.throw(RIPPLE, [x, water + 0.05, z - 0.8], [0, 0, 0], 2.6, 0.6, 6, 0); }
                }
                if (turn < 0 || u > 1 || last) return;
                const arc = 4 * u * (1 - u);
                herd.put(shown, { x, y: water - 0.75 + arc * (one.high + 0.75), z, heading: side * over * 0.5, size: one.size, pitch: Math.atan((4 * (1 - 2 * u) * (one.high + 0.75)) / (pace * long)) * 0.95, roll: -side * over * 0.3, clip: 0, phase: 0.95 * u, ground: water });
                shown += 1;
            });
            herd.commit(shown);
        },
    };
}
