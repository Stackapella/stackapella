// The first picture's near edge (docs/fly-worlds-plan.md, "The opening"): the dark, close things a landscape painter frames a view with.
// Grasses and flowers at every size, a bough leaning in, a trunk, reeds: each a few hundred touches of a brush, set down where opening.js
// composed them and drawn in one go. As the plane goes the paint lifts off, so nothing ever comes between the lens and the flight.

import * as THREE from 'three';
import { OVER, PAINT, pigment } from './paint.js';
import { ease, rayAt } from './opening.js';
import { dice } from './worlds.js';
import { HEMMED, WINGED } from './wonders/flocks.js';

const [LEAF, BLADE, PETAL, STROKE, BLOT, VELVET] = [0, 1, 2, 3, 4, 5];

/** What grows close by in each world: its bough and its flowers (`[kind, color]`, a color by its place in the land's own three or outright), its reeds. */
const GROWS = {
    valley: { bough: 'broad', flowers: [['daisy', 0xf8f3e6], ['poppy', 0xd8604a], ['umbel', 0xf6f2e4], ['bell', 0x6f86c8], ['cup', 0xeeb345]] },
    harvest: { bough: 'autumn', flowers: [['wheat', 0xe6c06a], ['poppy', 0xc9573a], ['daisy', 0xf8f0dc], ['wheat', 0xd9ab52], ['cup', 0xe39a3c]] },
    winter: { bough: 'fir', flowers: [['seed', 0xb99a78], ['berry', 0xc2443c], ['seed', 0x9a8274]] },
    river: { bough: 'willow', flowers: [['umbel', 0xf6f2e4], ['bell', 0x7f8fd0], ['cup', 0xeec04e], ['daisy', 0xf8f3e6]] },
    hills: { bough: 'olive', flowers: [['poppy', 0xd6563f], ['daisy', 0xf9f1dc], ['poppy', 0xdb6a48], ['spike', 0x8f7cc0], ['cup', 0xeebf56]] },
    sea: { bough: 'pine', flowers: [['ball', 0xe08aa6], ['ball', 0xeaa2b6], ['daisy', 0xf8f3e6], ['bell', 0x7c92cc]] },
    evening: { bough: 'broad', flowers: [['spike', 0x9a83c8], ['umbel', 0xf5eef0], ['spike', 0xb79ad6], ['bell', 0x7f8cc4]] },
    highlands: { bough: 'birch', flowers: [['spike', 0xa9629c], ['spike', 0xb878aa], ['bell', 0x7486c4], ['cup', 0xe8c95c]] },
    mountains: { bough: 'fir', flowers: [['bell', 0x4f6fc4], ['daisy', 0xf8f3e6], ['ball', 0xe08aa6], ['cup', 0xf0c04a]] },
    prairie: { bough: 'broad', flowers: [['cup', 0xf0b23c], ['spike', 0xa678b4], ['wheat', 0xdcbc78], ['daisy', 0xfaf0d8]] },
    spring: { bough: 'blossom', flowers: [['cup', 0xf6cf5a], ['bell', 0x7c8ed2], ['daisy', 0xfdf6ec], ['poppy', 0xf08aa0]] },
    blossom: { bough: 'blossom', flowers: [['bell', 0x7b78c8], ['daisy', 0xfdf6ec], ['ball', 0xf0a0b8], ['cup', 0xf6d470]] },
    starlit: { bough: 'blossom', flowers: [['daisy', 0xfbf7ea], ['cup', 0xf4cc58], ['bell', 0x7f9fdc], ['poppy', 0xec7f6c], ['daisy', 0xfdf6ec], ['umbel', 0xf6f2e4]] },
    fair: { bough: 'broad', flowers: [['tulip', 0xe8697c], ['tulip', 0xf4c65a], ['daisy', 0xfdf6ec], ['tulip', 0xe88a5a], ['bell', 0x7c8ed2]] },
    town: { bough: 'broad', flowers: [['spike', 0xb06fa6], ['daisy', 0xf8f3e6], ['poppy', 0xdc6f7e], ['umbel', 0xf6f2e4], ['cup', 0xf0b84a]] },
};
/** A bough's own leaf: its colors, long, wide, how many to a twig, how much they hang. */
const BOUGHS = {
    broad: { ink: [0x6f9c58, 0x8fb258, 0x55886a, 0xa9bf62, 0x5f9484], long: 0.032, wide: 0.015, many: 9, bark: 0x7d685c },
    autumn: { ink: [0xc9702e, 0xdc9a3a, 0xa9492e, 0xe0b452], long: 0.032, wide: 0.016, many: 8, bark: 0x7f6254 },
    birch: { ink: [0x86a84c, 0xa4b856, 0x6a9450], long: 0.021, wide: 0.013, many: 9, bark: 0x8a7f7a },
    willow: { ink: [0x7f9f58, 0x97b25e, 0x5f8a5a], long: 0.036, wide: 0.0075, many: 10, hang: 1, bark: 0x7c6c5e },
    olive: { ink: [0x7f936c, 0x9aa983, 0x5f7a62], long: 0.03, wide: 0.0078, many: 10, bark: 0x6d5f58 },
    pine: { ink: [0x4f8a70, 0x6f9f74, 0x3f746c, 0x86a870], long: 0.031, wide: 0.0021, many: 30, needles: true, bark: 0x8a5a44 },
    fir: { ink: [0x447a6c, 0x5f8f74, 0x35675f, 0x789a78], long: 0.02, wide: 0.0022, many: 34, needles: true, bark: 0x74605a },
    blossom: { ink: [0xf6c3cf, 0xfbe3e6, 0xe996ae, 0xf9d2da], long: 0.0165, wide: 0.0155, many: 10, petals: true, bark: 0x785a5a },
};

export function nearEdge(scene, U, { opening, world, pigments, y0, rise, BEAT, phone, still, keep }) {
    const { eye, frame, hand, near } = opening;
    const roll = dice(opening.seed);
    const own = GROWS[world] ?? GROWS.valley;
    const snow = pigments.snow > 0.5;
    const winter = snow;
    const tall = frame.tall;
    const high = 2 * frame.half; // the picture's height, a unit off
    const across = 2 / (frame.wide / frame.half); // of -1 to 1, one picture's height
    const at = [];
    const plane = opening.plane;
    const color = new THREE.Color();
    const tint = (hex, k = 1) => { color.copy(pigment(hex)); return [color.r * k, color.g * k, color.b * k]; };
    /** One touch of the brush: where on the picture and how far off, its size in picture heights, its turn from upright, its kind, its ink, how much light it has. */
    const dab = (x, y, d, w, h, turn, kind, ink, light, { bend = 0, sway = 0, own = roll() } = {}) => {
        const [a, b, c] = rayAt(eye, frame, x * hand, y);
        const k = high * d;
        at.push({ d, at: [eye.x + a * d, y0 + eye.up + b * d, eye.z + c * d], size: [w * k, h * k, turn * hand, kind], ink, more: [light, own, sway, bend * hand] });
    };
    // Never over the plane, or between it and the light it's going to.
    const open = (x, y, wide = 0) => Math.abs(x - plane[0]) > (tall ? 0.38 : 0.2) + wide || y > plane[1] + (tall ? 0.095 : 0.13) || y < plane[1] - 0.2;
    // Many greens, no two strokes the same: warm where the light comes through, blue in the thick of it.
    const GREENS = snow ? [0xa6967f, 0xbcaa8c, 0x8d8078] : world === 'harvest' ? [0xc7a24a, 0x9c9150, 0xdcb964, 0xa88544] : world === 'hills' || world === 'prairie' ? [0xb7ab62, 0x8f9e5e, 0xd2be72, 0x6f8f6c] : world === 'highlands' ? [0x9c9d5c, 0x779062, 0xc0ab6a, 0x5f8272] : [0x6f9e5a, 0x9ab660, 0x4f8a68, 0x86a852, 0x5c9484, 0xb4ba66];
    const green = (k) => tint(GREENS[Math.floor(roll() * GREENS.length)], k);

    function grasses([from, to, up], share = 1) {
        const n = Math.round((to - from) * (tall ? 74 : 104) * (0.5 + up * 2.2) * share * (phone ? 0.8 : 1));
        for (let i = 0; i < n; i++) {
            const x = from + roll() * (to - from);
            const deep = roll();
            const d = 2.3 + 2.4 * deep;
            const side = Math.min(1, Math.abs(x)) ** 1.5;
            const h = up * (0.42 + 0.7 * roll()) * (0.7 + 0.45 * side);
            const y = 1.03 + 0.03 * (1 - deep);
            if (!open(x, y - h, 0.02)) continue;
            dab(x, y, d, 0.0055 + 0.0085 * roll(), h, (roll() - 0.5) * 0.34, BLADE, green(0.88 + 0.24 * deep), 0.14 + 0.3 * deep + 0.4 * roll(), { bend: (roll() - 0.42) * 0.9, sway: 1 });
        }
        // A few broad leaves among them, low down.
        if (!snow) for (let i = 0; i < n / 14; i++) {
            const x = from + roll() * (to - from);
            const h = 0.06 + roll() * 0.07;
            dab(x, 1.0 - h * 0.3, 2.3 + roll(), h * 0.3, h, (roll() - 0.5) * 1.5, LEAF, green(0.86 + 0.2 * roll()), 0.2 + 0.5 * roll(), { sway: 0.3 });
        }
    }

    /** One flower: its stem from under the picture's edge, and its head. `r` the head's size. */
    function flower([kind, ink], x, y, d, r, light) {
        const lean = (roll() - 0.5) * 0.24;
        const foot = 1.06;
        const h = foot - y;
        const root = x - Math.sin(lean) * h * across;
        const bend = (roll() - 0.5) * 0.16;
        const stalk = tint(snow || kind === 'wheat' ? 0xb89c64 : GREENS[0], 0.94);
        const sway = 0; // the head and its stem stand still together
        dab(root, foot, d + 0.02, 0.0036 + r * 0.05, h / Math.cos(lean), lean, BLADE, stalk, light * 0.5, { sway });
        const petals = (n, long, wide, k, squash = 0.72, turn0 = roll() * 6, cx = x, cy = y, inkOf = ink) => {
            for (let i = 0; i < n; i++) {
                const a = turn0 + (i / n) * 6.283;
                const [px, py] = [Math.sin(a), Math.cos(a) * squash];
                const l = Math.hypot(px, py);
                dab(cx + px * k * r * across, cy - py * k * r, d - 0.004, r * wide * (0.85 + 0.3 * roll()), r * long * l * (0.86 + 0.28 * roll()), Math.atan2(px, py), PETAL, tint(inkOf, 0.9 + 0.12 * roll()), Math.min(1, light + 0.34 * (0.5 - 0.5 * py) + 0.2 * roll()), { sway });
            }
        };
        const heart = (size, hex) => dab(x, y, d - 0.012, r * size, r * size * 0.8, 0, BLOT, tint(hex), light + 0.2, { sway });
        const leafy = (from, to, n, long) => { for (let i = 0; i < n; i++) { const t = from + (to - from) * roll(); const s = roll() < 0.5 ? -1 : 1; dab(root + (x - root) * t + s * long * 0.4 * across, foot - h * t - long * 0.2, d, long * 0.3, long, s * (0.7 + roll() * 0.6), LEAF, green(0.9), light); } };
        if (kind === 'daisy') { petals(13, 0.92, 0.3, 0.56); heart(0.5, 0xe9ab34); }
        else if (kind === 'poppy') { petals(3, 1.3, 1.35, 0.42, 0.66, roll()); petals(3, 1.12, 1.2, 0.34, 0.66, 1 + roll()); heart(0.42, 0x453038); leafy(0.1, 0.5, 2, 0.06); }
        else if (kind === 'cup') { petals(8, 0.98, 0.5, 0.52, 0.66); heart(0.46, 0x7a4a34); leafy(0.2, 0.7, 2, 0.05); }
        else if (kind === 'bell') { petals(9, 0.95, 0.24, 0.52, 0.8); petals(7, 0.6, 0.2, 0.32, 0.8); heart(0.28, 0x3f4890); }
        else if (kind === 'tulip') { for (const [o, w, t] of [[-0.3, 0.78, -0.16], [0.3, 0.78, 0.16], [0, 0.9, 0]]) dab(x + o * r * across, y - r * 0.55, d - 0.004 - (t ? 0 : 0.004), r * w, r * 1.9, t, LEAF, tint(ink, t ? 0.86 : 1.02), light + (t ? 0 : 0.25)); leafy(0.1, 0.4, 2, 0.13); }
        else if (kind === 'ball') { for (let i = 0; i < 16; i++) { const a = roll() * 6.283; const k = Math.sqrt(roll()) * 0.72; dab(x + Math.cos(a) * k * r * across, y - Math.sin(a) * k * r * 0.86, d - 0.004 * i / 16, r * 0.5, r * 0.62, a, PETAL, tint(ink, 0.84 + 0.26 * roll()), Math.min(1, light + 0.4 * (0.5 + 0.5 * Math.sin(a) * k))); } }
        else if (kind === 'spike') { const n = 17; for (let i = 0; i < n; i++) { const t = i / (n - 1); const s = i % 2 ? 1 : -1; const w = (1 - t * 0.72) * r; dab(x + (s * w * 0.52 + (y - (y + h)) * 0) * across, y + r * 2.4 - t * r * 4.4, d - 0.003 * (i % 3), w * 0.86, w * 1.05, s * (1.05 - 0.6 * t), PETAL, tint(ink, 0.82 + 0.3 * t + 0.1 * roll()), Math.min(1, light + 0.4 * t)); } leafy(0.1, 0.55, 3, 0.06); }
        else if (kind === 'umbel') { for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2; dab(x, y + r * 1.1, d + 0.004, 0.0022, r * (1.25 + 0.2 * (1 - a * a)), a * 0.95, BLADE, stalk, light * 0.5); } for (let i = 0; i < 26; i++) { const a = (roll() - 0.5) * 2; dab(x + a * r * 1.25 * across, y - r * 0.3 * (1 - a * a) + (roll() - 0.5) * r * 0.42, d - 0.004, r * 0.3, r * 0.24, roll() * 3, BLOT, tint(ink, 0.92 + 0.1 * roll()), light + 0.3 * roll()); } }
        else if (kind === 'wheat') { for (let i = 0; i < 13; i++) { const t = i / 12; const s = i % 2 ? 1 : -1; dab(x + s * r * 0.24 * across + Math.sin(lean) * t * r * 3 * across, y + r * 1.2 - t * r * 3, d - 0.003, r * 0.36, r * 0.86, lean + s * 0.38, LEAF, tint(ink, 0.84 + 0.26 * roll()), light + 0.3 * roll()); if (i % 2) dab(x + s * r * 0.2 * across + Math.sin(lean) * t * r * 3 * across, y + r * 0.8 - t * r * 3, d, 0.0016, r * 2.1, lean + s * 0.3, BLADE, tint(ink), light); } }
        else if (kind === 'seed') { for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2; const l = r * (1.2 + 0.3 * (1 - a * a)); dab(x, y + r, d + 0.004, 0.002, l, a * 0.95, BLADE, stalk, light); dab(x + Math.sin(a * 0.95) * l * across, y + r - Math.cos(a * 0.95) * l, d - 0.004, r * 0.42, r * 0.3, a, BLOT, tint(0xfbf9f6), 0.85); } }
        else if (kind === 'berry') { for (let i = 0; i < 7; i++) { const s = i % 2 ? 1 : -1; const t = i / 7; const bx = x + s * (0.4 + 0.5 * roll()) * r * across; const by = y + t * r * 4; dab(x, by + r * 0.6, d + 0.004, 0.0024, r * 0.9, s * 0.8, BLADE, tint(0x6b4b44), light); dab(bx, by, d - 0.004, r * 0.62, r * 0.6, 0, BLOT, tint(ink, 0.9 + 0.2 * roll()), light + 0.25); dab(bx, by - r * 0.2, d - 0.006, r * 0.5, r * 0.24, 0, BLOT, tint(0xfdfcfa), 0.95); } }
    }
    function flowers([from, to, up, many]) {
        const n = Math.round(many * (tall ? 0.8 : 1.15));
        for (let i = 0; i < n; i++) {
            // A few large and close, more small and further in, none in rows.
            const k = (i + 0.5) / n;
            const big = i < n * 0.24 ? 1 : i < n * 0.55 ? 0.62 : 0.36;
            for (let tries = 0; tries < 9; tries++) {
                const x = from + ((i * 0.618 + 0.21 + 0.3 * roll()) % 1) * (to - from);
                const side = Math.min(1, Math.abs(x));
                const y = 1 - up * (0.3 + 0.7 * roll()) * (0.55 + 0.5 * side) * (big === 1 ? 0.86 : 1);
                if (!open(x, y, 0.06 * big)) continue;
                flower(own.flowers[Math.floor((k * 7 + roll()) * own.flowers.length) % own.flowers.length], x, y, 2.5 + (1 - big) * 1.9 + roll() * 0.2, (0.0165 + 0.012 * roll()) * (0.35 + 0.95 * big), 0.34 + 0.4 * roll());
                break;
            }
        }
    }

    /** A limb through points `[x, y]`, in strokes that follow it. */
    function limb(points, w0, w1, d, bark, light = 0.2) {
        const long = points.length - 1;
        for (let i = 0; i < long; i++) {
            const [a, b] = [points[i], points[i + 1]];
            const [dx, dy] = [(b[0] - a[0]) / across, a[1] - b[1]];
            const l = Math.hypot(dx, dy);
            const n = Math.max(1, Math.round(l / 0.05));
            for (let j = 0; j < n; j++) {
                const t = (j + 0.5) / n;
                const w = w0 + (w1 - w0) * ((i + t) / long);
                const turn = Math.atan2(dx, dy);
                // The body of it, then its light side and its dark one.
                for (const [o, k, up, part] of [[0, 0.72, light, 1.05], [0.26, 0.5, light * 0.4, 0.5], [-0.27, 1.06, light + 0.42, 0.32]]) {
                    if (part < 0.6 && w < 0.007) continue;
                    dab(a[0] + (b[0] - a[0]) * t + Math.cos(turn) * o * w * across, a[1] + (b[1] - a[1]) * t + Math.sin(turn) * o * w, d - (part < 0.6 ? 0.01 : 0), w * part, (l / n) * 1.5, turn, STROKE, tint(bark, k * (0.92 + 0.16 * roll())), up);
                }
                if (snow && Math.abs(Math.sin(turn)) > 0.4 && w > 0.004) dab(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - w * 0.46, d - 0.02, w * 0.62, (l / n) * 1.4, turn, STROKE, tint(0xfcfbf8), 0.8);
            }
        }
    }
    const kind = BOUGHS[own.bough];
    /** A twig and its leaves: from `x, y` toward `turn` (from upright, clockwise), `long`. */
    function spray(x, y, turn, long, d, light) {
        const sag = kind.hang ? 1 : 0.24;
        const pts = [[x, y]];
        let a = turn;
        const steps = 4;
        for (let i = 0; i < steps; i++) {
            a += Math.sin(Math.PI - a) * sag * 0.32; // hanging a little toward the ground
            const [px, py] = pts.at(-1);
            pts.push([px + Math.sin(a) * (long / steps) * across, py - Math.cos(a) * (long / steps)]);
        }
        limb(pts, 0.0042, 0.0014, d, kind.bark, 0.2);
        const n = Math.round(kind.many * (long / 0.1) * (phone ? 0.75 : 1));
        for (let i = 0; i < n; i++) {
            const t = (0.12 + (0.88 * (i + roll())) / n) * steps;
            const j = Math.min(steps - 1, Math.floor(t));
            const [p, q] = [pts[j], pts[j + 1]];
            const f = t - j;
            const s = i % 2 ? 1 : -1;
            const along = Math.atan2((q[0] - p[0]) / across, p[1] - q[1]);
            const l = kind.long * (0.72 + 0.5 * roll());
            const lt = along + s * (kind.petals ? roll() * 3 : kind.needles ? 0.45 + 0.55 * roll() : 0.55 + 0.6 * roll()) + (kind.hang ? 0 : 0.12 * Math.sin(Math.PI - along));
            const off = kind.petals ? 0.013 * (roll() * 1.6 - 0.3) : l * 0.42;
            const ink = kind.ink[Math.floor(roll() * kind.ink.length)];
            const lit = Math.min(1, light + 0.5 * roll() ** 1.6 + (s < 0 ? 0.08 : 0));
            const X = p[0] + (q[0] - p[0]) * f + Math.sin(lt) * off * across;
            const Y = p[1] + (q[1] - p[1]) * f - Math.cos(lt) * off;
            dab(X, Y, d - 0.03 + roll() * 0.06, kind.wide * (0.8 + 0.4 * roll()), l, lt, kind.petals ? PETAL : LEAF, tint(ink, (kind.petals ? 0.94 : 0.8) + 0.2 * roll()), lit, { sway: 0.25 });
            if (snow && roll() < 0.2) dab(X, Y - 0.004, d - 0.06, l * 0.62, l * 0.34, 0.1, BLOT, tint(0xfcfbf8), 0.86);
        }
    }
    /** A bough from `points`, twigs all along it. */
    function bough(points, w, d, twigs, long, light = 0.12) {
        limb(points, w, w * 0.32, d, kind.bark);
        const n = points.length - 1;
        for (let i = 0; i < twigs; i++) {
            const t = Math.min(n - 0.001, (0.16 + 0.86 * ((i + 0.6 * roll()) / twigs)) * n);
            const j = Math.floor(t);
            const [p, q] = [points[j], points[j + 1]];
            const along = Math.atan2((q[0] - p[0]) / across, p[1] - q[1]);
            const s = i % 2 ? 1 : -1;
            const deep = roll();
            spray(p[0] + (q[0] - p[0]) * (t - j), p[1] + (q[1] - p[1]) * (t - j), along + s * (0.5 + 0.55 * roll()), long * (0.7 + 0.6 * roll()) * (1.1 - 0.3 * (t / n)), d - 0.35 + 0.7 * deep, light + 0.26 * deep);
        }
        spray(...points[n], Math.atan2((points[n][0] - points[n - 1][0]) / across, points[n - 1][1] - points[n][1]), long, d, light + 0.2);
    }

    if (near.trunk) {
        const w = tall ? 0.088 : 0.12;
        const x = tall ? -0.9 : -0.84;
        const lineOf = [[x - 0.05, 1.1], [x + 0.005, 0.86], [x + 0.03, 0.6], [x - 0.005, 0.36], [x + 0.01, 0.14], [x + 0.06, -0.1]];
        const on = (t) => { const k = Math.min(4.999, t * 5); const i = Math.floor(k); const f = ease(k - i); return [0, 1].map((j) => lineOf[i][j] + ((j ? k - i : f)) * (lineOf[i + 1][j] - lineOf[i][j])); };
        const girth = (t) => w * (0.86 + 0.5 * Math.max(0, 1 - t * 4) ** 2 + 0.05 * Math.sin(t * 17));
        // Bark: a pale wash the whole way up, then its shade side, then the brush dragged up it half dry, and moss where it's damp.
        const barks = snow ? [0x9a8a80, 0x857a78, 0xb0a294] : [0xa08a74, 0x8a7a72, 0xb59c7c, 0x7f8370];
        const up = (o, t, wide, tallOf, k, ink, light, off) => { const [X, Y] = on(t); const [X2, Y2] = on(Math.min(1, t + 0.04)); dab(X + o * girth(t) * across, Y, 4.6 - off, girth(t) * wide, tallOf, Math.atan2((X2 - X) / across, Y - Y2), STROKE, tint(ink, k), light); };
        for (let i = 0; i < 16; i++) up(0, i / 15.5, 1.06, 0.14, 0.98 + 0.08 * roll(), barks[0], 0.62, 0);
        for (let i = 0; i < 20; i++) up(-0.24 - 0.12 * roll(), i / 19.5, 0.5 + 0.2 * roll(), 0.12, 0.94 + 0.1 * roll(), barks[1], 0.3 * roll(), 0.01);
        for (let i = 0; i < 64; i++) { const o = roll() - 0.5; up(o * 0.86, roll(), 0.05 + 0.2 * roll() ** 2, 0.03 + 0.07 * roll(), 0.84 + 0.32 * roll(), barks[Math.floor(roll() * barks.length)], 0.5 + o * 0.7 + 0.2 * roll(), 0.02 + 0.01 * roll()); }
        if (snow) for (let i = 0; i < 14; i++) up(0.42, i / 14, 0.12 + 0.1 * roll(), 0.06 + 0.05 * roll(), 1, 0xfcfbf8, 0.8, 0.04);
        for (const [dx, h] of [[0.16, 0.1], [0.3, 0.06]]) limb([[x + 0.02, 0.9], [x + dx * across * 0.35, 0.97], [x + dx * across * 0.62, 1.0 + h * 0.3]], w * 0.4, w * 0.14, 4.5, 0x96826e, 0.4); // its roots
    }
    if (near.bough) {
        const close = near.bough === 'near';
        const reach = tall ? (close ? 1.02 : 0.7) : close ? 0.86 : 0.56;
        const top = kind.hang ? -0.02 : 0;
        const d = close ? 5 : 5.6;
        const long = (tall ? 0.082 : 0.115) * (kind.hang ? 1.5 : 1) * (kind.petals ? 0.85 : 1);
        bough([[-1.2, top + 0.1], [-0.8, top + 0.075], [-1 + reach * 0.62, top + 0.05], [-1 + reach, top + 0.078], [-1 + reach * 1.22, top + 0.13]], tall ? 0.014 : 0.019, d, tall ? 12 : 13, long);
        bough([[-1.2, top + 0.2], [-0.95, top + 0.19], [-1 + reach * 0.42, top + 0.225]], tall ? 0.0095 : 0.013, d - 0.4, tall ? 6 : 7, long * 0.94);
        if (close) bough([[-0.8, 0.02], [-0.2, -0.015], [0.42, 0.0], [0.86, 0.045]], tall ? 0.011 : 0.016, d + 0.4, tall ? 10 : 12, long);
    }
    let perch = null; // the bulrush a butterfly has settled on
    if (near.reeds) {
        const [from, to, up] = near.reeds;
        const n = Math.round((to - from) * (tall ? 62 : 84) * (phone ? 0.8 : 1));
        const reed = snow ? [0xb99a6c, 0xa3865e] : [0x82a35e, 0xa3b268, 0x5f9070, 0xb8b46c];
        for (let i = 0; i < n; i++) {
            const x = from + roll() * (to - from);
            const deep = roll();
            const h = up * (0.5 + 0.55 * roll()) * (0.55 + 0.5 * Math.min(1, (x - from) / (to - from) + 0.25));
            dab(x, 1.05, 2.6 + 2 * deep, 0.007 + 0.008 * roll(), h, (roll() - 0.6) * 0.2, BLADE, tint(reed[Math.floor(roll() * reed.length)], 0.88 + 0.26 * deep), 0.14 + 0.3 * deep + 0.4 * roll(), { bend: (roll() - 0.55) * 0.5, sway: 0.8 });
            if (i % 9 === 0) {
                // Bulrushes: a stem you can follow all the way up, a round velvet head on it, and the stem's own thin end over the head.
                const lean = (roll() - 0.5) * 0.12;
                const up = (t) => [x + Math.sin(lean) * h * t * across, 1.05 - Math.cos(lean) * h * t];
                dab(x, 1.05, 2.7, 0.0088, h * 1.3, lean, BLADE, tint(reed[0], 0.8), 0.3);
                const own = (h * 97.3) % 1; // their own dice: the flowers beside them stay where they were
                const long = 0.05 + 0.014 * own;
                dab(...up(1.02), 2.68, 0.0135, long, lean, VELVET, tint(0x7a4c34, 0.92 + 0.12 * own), 0.42);
                dab(up(1.02)[0] - 0.0028 * across, up(1.02)[1], 2.67, 0.0036, long * 0.72, lean, VELVET, tint(0x935f41, 0.95), 0.6, { own }); // the light down its one side
                const [px, py] = up(1.02);
                if (Math.abs(px) < 0.86 && py > 0.3 && (!perch || py < perch[1])) perch = [px, py - long * 0.5, 2.6];
            }
        }
    }
    for (const patch of near.grass) grasses(patch);
    if (!winter || true) for (const patch of near.flowers) flowers(patch);

    // The plane's own shade, on the ground it rests on.
    {
        for (const [dx, dy, w, h] of [[0.1, 0.2, 2.3, 1.5], [0.24, 0.24, 1.5, 1.1]]) at.push({ d: 1e3, shade: true, at: [opening.rest.x + dx * hand, rise + 0.07, -opening.rest.beat * BEAT + dy], size: [w, h, 0.5 * hand, BLOT], ink: tint(0x33465c, 0.9), more: [0, roll(), 0, 0] });
    }

    /** One butterfly, on a bulrush, slowly opening and closing; when you sing it's up and away ahead of you. */
    function butterfly([x, y, d]) {
        const [a, b, c2] = rayAt(eye, frame, x * hand, y);
        const from = new THREE.Vector3(eye.x + a * d, y0 + eye.up + b * d, eye.z + c2 * d);
        const wing = { value: 1 };
        const gone = { value: 0 };
        const flyer = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), keep(new THREE.ShaderMaterial({
            ...OVER,
            side: THREE.DoubleSide,
            uniforms: { ...U, uOpen: wing, uGone: gone, uInk: { value: pigment(0xf9a83c) } },
            vertexShader: 'varying vec2 vQ; void main() { vQ = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
            fragmentShader: /* glsl */ `
varying vec2 vQ; uniform float uOpen, uGone; uniform vec3 uInk;
${PAINT}
void main() {
    vec2 q = vQ; float vWing = uOpen, vTone = 0.75; vec3 wing = uInk;
    ${WINGED}
    float a = 1.0 - smoothstep(-0.02, 0.06, min(d, body));
    if (a < 0.05) discard;
    ${HEMMED}
    gl_FragColor = vec4(c, a * (1.0 - uGone));
}`,
        })));
        const size = high * d * 0.052;
        flyer.renderOrder = 7.6;
        flyer.frustumCulled = false;
        scene.add(flyer);
        let up = null; // the moment it went
        const beside = new THREE.Vector3();
        return (k, plane) => {
            const t = U.uTime.value;
            if (up === null && k > 0.012 && !still && plane) up = t;
            const s = up === null ? 0 : t - up;
            flyer.visible = still ? k < 0.4 : s < 6;
            if (!flyer.visible) return;
            // Off its perch, out to the plane and along at its side, bobbing as they do (never before a ring), and then away over the water.
            const [join, leave] = [ease(s / 1.7), ease((s - 3.4) / 2.4)];
            const turn = s * 2.1;
            beside.set(plane.x + hand * (3.1 + 0.8 * Math.cos(turn) + 5 * leave), plane.y + 0.1 + 0.8 * Math.sin(turn * 1.3) + 4.5 * leave, plane.z + 0.9 * Math.sin(turn) - 6 * leave);
            flyer.position.lerpVectors(from, beside, join);
            flyer.position.y += (0.16 * Math.abs(Math.sin(s * 7.1)) + 0.7 * Math.sin(Math.PI * join)) * Math.min(1, s * 2);
            flyer.position.x += 0.1 * Math.sin(s * 5.3) * Math.min(1, s);
            flyer.rotation.set(0, 0, hand * (0.35 + 0.25 * Math.sin(s * 4.1) * join));
            flyer.scale.setScalar(size * (1 + 1.9 * join));
            wing.value = still ? 0.85 : s > 0 ? 0.14 + 0.86 * Math.abs(Math.cos(s * 17)) : 0.58 + 0.4 * Math.sin(t * 1.7) * Math.abs(Math.sin(t * 0.6));
            gone.value = ease((s - 4.9) / 1);
        };
    }

    at.sort((a, b) => (b.shade ? 1e3 : b.d) - (a.shade ? 1e3 : a.d));
    const strip = keep(new THREE.PlaneGeometry(1, 1, 1, phone ? 3 : 4).translate(0, 0.5, 0));
    const geometry = keep(new THREE.InstancedBufferGeometry());
    geometry.setAttribute('position', strip.attributes.position);
    geometry.setIndex(strip.index);
    const fill = (name, size, pick) => geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(at.flatMap(pick)), size));
    fill('aAt', 3, (t) => t.at);
    fill('aSize', 4, (t) => t.size);
    fill('aInk', 4, (t) => [...t.ink, t.shade ? 0 : 1]);
    fill('aMore', 4, (t) => t.more);
    geometry.instanceCount = at.length;
    const lift = { value: 0 };
    const [c, s] = [Math.cos(eye.yaw), Math.sin(eye.yaw)];
    const mesh = new THREE.Mesh(geometry, keep(new THREE.ShaderMaterial({
        ...OVER,
        side: THREE.DoubleSide,
        uniforms: { ...U, uLift: lift, uAcross: { value: new THREE.Vector3(c, 0, s) } },
        vertexShader: /* glsl */ `
attribute vec3 aAt; attribute vec4 aSize, aInk, aMore; uniform vec3 uAcross; uniform float uTime, uStill;
varying vec2 vAt; varying vec4 vInk; varying vec3 vMore; varying float vKind, vBig;
void main() {
    float t = position.y; bool rooted = abs(aSize.w - ${BLADE.toFixed(1)}) < 0.5;
    vec2 p = vec2(position.x * aSize.x, (rooted ? t : t - 0.5) * aSize.y);
    p.x += aMore.w * aSize.y * t * t; p.y -= aMore.w * aMore.w * aSize.y * 0.3 * t * t;
    float c = cos(aSize.z), s = sin(aSize.z);
    p = vec2(p.x * c + p.y * s, p.y * c - p.x * s);
    // It stirs, and never far.
    if (uStill < 0.5) p.x += aMore.z * (rooted ? t * t * aSize.y * 0.05 : 0.02) * (sin(uTime * 1.1 + aAt.x * 1.3 + aMore.y * 2.0) + 0.5 * sin(uTime * 2.3 + aMore.y * 20.0));
    vAt = vec2(position.x * 2.0, t); vInk = aInk; vMore = aMore.xyz; vKind = aSize.w; vBig = aSize.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(aAt + uAcross * p.x + (aInk.a < 0.5 ? vec3(uAcross.z, 0.0, -uAcross.x) : vec3(0.0, 1.0, 0.0)) * p.y, 1.0); // (a shade lies on the ground)
}`,
        fragmentShader: /* glsl */ `
varying vec2 vAt; varying vec4 vInk; varying vec3 vMore; varying float vKind, vBig; uniform float uLift;
${PAINT}
void main() {
    float x = abs(vAt.x), y = vAt.y, m = y * 2.0 - 1.0;
    vec4 w = nz(vAt * vec2(0.05, 0.09) + vMore.y * 7.0); vec4 f = nz(vec2(vAt.x * 0.12, vAt.y * 0.3) + vMore.y * 3.0);
    float r; // 0 at the middle of the stroke, 1 at its edge
    float a = 1.0;
    if (vKind < 0.5) r = x / max(0.02, pow(max(0.0, 1.0 - m * m), 0.72) * (1.0 - 0.24 * m));
    else if (vKind < 1.5) r = x / max(0.03, (1.0 - y * y * y) * (0.55 + 0.45 * smoothstep(0.0, 0.3, y)));
    else if (vKind < 2.5) r = length(vec2(vAt.x * (1.24 - 0.34 * y), m)) * (1.0 + 0.1 * (w.r - 0.5));
    else if (vKind < 3.5) { r = x * (1.0 + 0.3 * (f.b - 0.5)); a = 1.0 - smoothstep(0.8, 1.0, abs(m) + (f.b - 0.5) * 0.4); }
    else if (vKind < 4.5) r = length(vec2(vAt.x, m)) * (1.0 + 0.2 * (w.r - 0.5));
    else r = sqrt(x * x + pow(abs(m), 7.0)) * (1.0 + 0.08 * (f.b - 0.5));
    float soft = max(fwidth(r), 0.02);
    if (vInk.a < 0.5) {
        // The shade under the plane: wet, no edge to it.
        a = (1.0 - smoothstep(0.2, 1.0, r)) * 0.62 * (1.0 - uLift);
        if (a < 0.01) discard;
        gl_FragColor = vec4(vInk.rgb * uFill, a); return;
    }
    a *= 1.0 - smoothstep(1.0 - soft, 1.0 + soft * 0.5, r);
    // The paint lifts off in blooms as the plane goes.
    float gone = nz(vAt * 0.1 + vMore.y * 5.0).a * 0.4 + vMore.y * 0.45;
    a *= 1.0 - smoothstep(gone, gone + 0.16, uLift * 1.05);
    if (a < 0.02) discard;
    // Two washes: the light's and the shade's, the edge between them left as the brush left it; more water at one end than the other.
    float tone = smoothstep(0.42, 0.56, vMore.x + (w.r - 0.5) * 0.5 + 0.16 * m);
    vec3 c = vInk.rgb * mix(uFill * vec3(0.66, 0.7, 0.8), uLightColor, 0.12 + 0.88 * tone);
    c *= 0.9 + 0.22 * w.g;
    // Pigment pooled at its rim, in its own color, and settled in the paper's grain.
    c = mix(c, c * (c * 0.55 + 0.34), 0.62 * smoothstep(0.5, 0.98, r) * (0.4 + 0.6 * w.r));
    if (vKind < 0.5) c = mix(c, c * 1.16 + 0.03, (1.0 - smoothstep(0.0, 0.1, x)) * 0.35 * smoothstep(0.02, 0.1, vBig));
    gl_FragColor = vec4(c, a * (0.93 + 0.07 * w.g));
}`,
    })));
    mesh.frustumCulled = false;
    mesh.renderOrder = 7.5; // nearest of all, and never over the plane (it's composed round it)
    scene.add(mesh);
    const guest = perch && !snow ? butterfly(perch) : null;
    return {
        mesh,
        /** `k`, how far the flight has left the picture: the near edge is gone well before the camera reaches it. */
        update(k, plane) {
            lift.value = Math.min(1, k * 2.4);
            mesh.visible = lift.value < 1;
            guest?.(k, plane);
        },
    };
}
