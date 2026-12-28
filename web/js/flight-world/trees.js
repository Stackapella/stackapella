// Trees with character (docs/fly-worlds-plan.md). Each kind is grown once in the round, limb by limb and clump by clump, from
// thousands of brush dabs that remember which way they face and how deep in the crown they lie, and pressed onto one sheet on
// the graphics chip. So the light finds them again every hour: raking across the clumps, gone inside them, coming through the
// leaves when the sun is behind. Up close each is a tree; far off whole woods stand as one card. The wind goes through them all.
// `add` one anywhere, `sow` a place's own, `hedge` a patchwork's, then `build` them all.

import * as THREE from 'three';
import { BENT, HAND, LEAVES, PAINT, pigment } from './paint.js';
import { heightsOf } from '../flight-frame.js';
import { inThePicture } from '../kite-game.js';
import { dice } from './worlds.js';
import { hedgeAt, SUNK } from './land.js';
import { LISTEN } from './life/listen.js';

const ACROSS = 6;
const DOWN = 4;
export const KINDS = ['round', 'round2', 'round3', 'poplar', 'pine', 'pine2', 'scots', 'birch', 'willow', 'bush', 'reed', 'orchard', 'blossom', 'olive', 'cypress', 'bare', 'bare2', 'tuft', 'flora', 'copse', 'firs', 'larch', 'acacia', 'barecopse'];
const at = (kind) => KINDS.indexOf(kind);
export const STEM = 0.2; // how much of an avenue tree's height is trunk, under its crown (passages.js draws it)

/** The dabs of one tree: `[x, y, z, w, h, turn, nx, ny, nz, open, leaf]`, in its own card (x -0.5 to 0.5, y 0 to 1 from the ground). */
function grower(roll) {
    const list = [];
    const dab = (x, y, z, w, h, turn, n, open, leaf) => list.push([x, y, z, w, h, turn, n[0], n[1], n[2], Math.min(1, Math.max(0, open)), leaf]);
    const limb = (a, b, w0, w1, bow = 0.012, open = 0.55) => {
        const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        const n = Math.max(3, Math.round(long / 0.012));
        const turn = Math.atan2(b[1] - a[1], b[0] - a[0]);
        const p1 = roll() * 6;
        for (let i = 0; i <= n; i++) {
            const t = i / n;
            const w = w0 + (w1 - w0) * t;
            const off = Math.sin(t * 5 + p1) * bow * Math.sin(t * Math.PI);
            for (const u of [-0.55, 0, 0.55]) dab(a[0] + (b[0] - a[0]) * t + off - Math.sin(turn) * u * w, a[1] + (b[1] - a[1]) * t + Math.cos(turn) * u * w, a[2] + (b[2] - a[2]) * t + (1 - Math.abs(u)) * w * 0.4, 0.0095, w * 0.4, turn, [-Math.sin(turn) * u * 1.4, Math.cos(turn) * u * 1.4, 0.7], open * (0.75 + 0.5 * roll()), 0);
        }
    };
    /** Clumps of leaves on `puffs` (`[x, y, z, r]`) round a crown's middle: dark within, dabbed over toward the light. */
    const crown = (puffs, middle, reach, { many = 130, size = 0.018, flat = 1, long = 1.35, slant = null, loose = 0.16 } = {}) => {
        for (const [cx, cy, cz, r] of puffs) {
            const n = Math.round(many * (r / 0.12) ** 1.6);
            for (let i = 0; i < n; i++) {
                const z = roll() * 1.35 - 0.35;
                const a = roll() * Math.PI * 2;
                const k = Math.sqrt(Math.max(0, 1 - Math.min(1, z) ** 2));
                const u = [Math.cos(a) * k, Math.sin(a) * k, Math.min(1, z)];
                const inner = roll() < 0.22;
                const d = r * (inner ? 0.35 + roll() * 0.3 : 0.86 + (roll() < loose ? roll() * 0.42 : (roll() - 0.5) * 0.16));
                const x = cx + u[0] * d;
                const y = cy + u[1] * d * flat;
                const zz = cz + u[2] * d;
                const out = [(x - middle[0]) / reach[0], (y - middle[1]) / reach[1], (zz - middle[2]) / reach[0]];
                const far = Math.min(1, Math.hypot(...out));
                const open = (inner ? 0.12 : 0.3) + 0.34 * (0.5 + 0.5 * u[1]) + 0.3 * far * far + 0.1 * out[1];
                const s = size * (0.65 + roll() * 0.8);
                dab(x, y, zz, s * long, s, slant === null ? roll() * Math.PI : slant + (roll() - 0.5) * 0.9, [u[0] * 0.72 + out[0] * 0.5 + (roll() - 0.5) * 0.3, u[1] * 0.72 + out[1] * 0.5 + (roll() - 0.5) * 0.3, u[2] * 0.72 + out[2] * 0.4], open, 1);
            }
        }
    };
    /** A crown's clumps: round its shell, big ones low and at the sides, smaller toward the top, none alike. */
    const puffs = (cx, cy, rx, ry, n, r) => Array.from({ length: n }, (_, i) => {
        const a = i * 2.399 + roll() * 0.7;
        const up = 1 - (2 * (i + 0.5)) / n;
        const k = Math.sqrt(1 - up * up) * (0.72 + roll() * 0.34);
        return [cx + Math.cos(a) * k * rx, cy + up * ry * 0.72, Math.sin(a) * k * rx * 0.8, r * (0.72 + roll() * 0.5)];
    });
    const grass = (wide = 0.16, n = 26, tall = 0.05) => {
        for (let i = 0; i < n; i++) dab((roll() - 0.5) * 2 * wide, tall * 0.35 * roll(), 0.3, tall * (0.4 + roll() * 0.6), 0.005, Math.PI / 2 + (roll() - 0.5) * 0.9, [0, 0.8, 0.5], 0.35 + roll() * 0.3, 1);
    };
    const branch = (a, angle, tilt, long, w, deep) => {
        const b = [a[0] + Math.sin(angle) * long, a[1] + Math.cos(angle) * long * 0.96, a[2] + tilt * long];
        limb(a, b, w, w * 0.66, 0.02, 0.5);
        if (!deep) return [b];
        const tips = [];
        const n = 2 + (roll() < 0.5 ? 1 : 0);
        for (let i = 0; i < n; i++) {
            const t = i ? 0.55 + roll() * 0.4 : 1;
            tips.push(...branch([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], angle * 0.75 + (i - (n - 1) / 2) * (0.62 + roll() * 0.4), (roll() - 0.5) * 0.9, long * (0.62 + roll() * 0.16), w * 0.62, deep - 1));
        }
        return tips;
    };
    /** A fir: whorls of boughs that sweep down and lift at their tips, each a fringe of needles, light along its back. */
    const fir = (x0, y0, z0, tall, wide, tiers, { ragged = 0.2, sag = 0.3, k0 = 0.08 } = {}) => {
        limb([x0, y0, z0], [x0, y0 + tall * 0.97, z0], tall * 0.026, tall * 0.004, 0, 0.35);
        for (let t = 0; t < tiers; t++) {
            const k = t / tiers;
            const y = y0 + tall * (k0 + (0.98 - k0) * k);
            const half = wide * tall * (1 - k) ** 0.88 * (1 - ragged * roll()) + 0.006;
            const arms = Math.round(9 - 3 * k);
            for (let i = 0; i < arms; i++) {
                const a = (i / arms) * Math.PI * 2 + t * 0.9 + roll() * 0.5;
                const reach = half * (0.78 + roll() * 0.34);
                const n = Math.max(3, Math.round((reach / tall) * 74));
                for (let j = 0; j < n; j++) {
                    const u = (j + 0.6) / n;
                    const x = x0 + Math.cos(a) * reach * u;
                    const z = z0 + Math.sin(a) * reach * u;
                    const drop = reach * (sag * Math.sin(u * 2.4) + 0.12 * u);
                    if (z - z0 < -reach * 0.5) continue;
                    for (let q = 0; q < 2; q++) dab(x + (roll() - 0.5) * tall * 0.014, y - drop - q * tall * 0.013, z + 0.004 * (1 - q), tall * (0.022 - 0.006 * k) * (0.8 + roll() * 0.6), tall * 0.0085, -Math.cos(a) * 0.75 + (roll() - 0.5) * 0.5, [Math.cos(a) * 0.8, q ? -0.1 : 0.75, Math.sin(a) * 0.7], (q ? 0.12 : 0.34) + 0.42 * u + 0.16 * k + (roll() - 0.5) * 0.12, 1);
                }
            }
        }
    };
    const oak = (lean, rx, ry, cy, n, r, more = {}) => {
        const fork = [lean * 0.25, 0.27, 0];
        limb([-lean * 0.1, 0, 0], fork, 0.052, 0.036, 0.02);
        for (const [dx, dz, up] of [[-0.62, 0.2, 0.5], [0.58, -0.1, 0.55], [0.05, 0.25, 0.85], [-0.28, -0.2, 0.75], [0.34, 0.3, 0.8]]) limb(fork, [lean + dx * rx, cy + (up - 0.6) * ry, dz * rx], 0.022, 0.007, 0.03);
        crown(puffs(lean, cy, rx, ry, n, r), [lean, cy, 0], [rx * 1.15, ry * 1.15], more);
        grass();
    };
    return { list, dab, limb, crown, puffs, grass, branch, fir, oak };
}

const GROW = {
    round(g) { g.oak(0.02, 0.35, 0.3, 0.61, 17, 0.103, { loose: 0.3 }); g.crown([[-0.2, 0.36, 0.12, 0.07], [0.25, 0.34, 0.1, 0.075]], [0, 0.55, 0], [0.4, 0.4]); },
    round2(g) { g.oak(-0.05, 0.4, 0.22, 0.56, 17, 0.096, { loose: 0.3 }); g.crown([[0.1, 0.8, 0, 0.1], [-0.2, 0.72, 0.05, 0.1], [0.27, 0.68, 0.05, 0.085]], [0, 0.56, 0], [0.4, 0.33]); },
    round3(g) { g.oak(0.05, 0.27, 0.34, 0.62, 18, 0.09, { loose: 0.3 }); g.crown(g.puffs(0.06, 0.45, 0.24, 0.1, 5, 0.075), [0.05, 0.6, 0], [0.3, 0.4]); },
    poplar(g, roll) {
        g.limb([0, 0, 0], [0, 0.6, 0], 0.024, 0.01);
        const list = [];
        for (let i = 0; i < 26; i++) { const k = i / 25; const w = 0.02 + 0.085 * Math.sin((0.1 + 0.8 * k) * Math.PI) ** 0.8; const a = i * 2.4; list.push([Math.cos(a) * w * 0.65, 0.1 + k * 0.83, Math.sin(a) * w * 0.6, 0.052 - 0.018 * k + roll() * 0.012]); }
        g.crown(list, [0, 0.5, 0], [0.13, 0.5], { many: 210, size: 0.0125, flat: 1.7, slant: Math.PI / 2, long: 1.8 });
        g.grass(0.07, 12);
    },
    pine(g) { g.fir(0, 0, 0, 0.98, 0.2, 27); g.grass(0.08, 8); },
    pine2(g) { g.fir(0.01, 0, 0, 0.97, 0.265, 22, { ragged: 0.38, sag: 0.42, k0: 0.12 }); g.grass(0.1, 8); },
    scots(g) {
        const top = [0.1, 0.72, 0];
        g.limb([-0.05, 0, 0], [0.03, 0.42, 0], 0.034, 0.024, 0.03, 0.75);
        g.limb([0.03, 0.42, 0], top, 0.024, 0.012, 0.03, 0.8);
        const pads = [[0.12, 0.86, 0, 0.13], [-0.03, 0.82, 0.05, 0.11], [0.27, 0.76, 0.03, 0.115], [-0.2, 0.67, 0, 0.115], [0.02, 0.7, 0.1, 0.1], [0.33, 0.62, 0, 0.08], [-0.27, 0.55, 0.04, 0.075]];
        for (const [x, y, z] of pads) g.limb([0.03 + (y - 0.42) * 0.2, Math.max(0.36, y - 0.16), 0], [x, y - 0.03, z], 0.013, 0.005, 0.03, 0.8);
        g.crown(pads.flatMap(([x, y, z, r]) => [[x, y, z, r * 0.72], [x - r * 0.7, y - 0.015, z, r * 0.5], [x + r * 0.72, y - 0.01, z, r * 0.52]]), [0.05, 0.66, 0], [0.34, 0.26], { many: 150, size: 0.0125, flat: 0.5, long: 1.7 });
        g.grass(0.1, 10);
    },
    birch(g, roll) {
        const stems = [[[0.03, 0, 0], [-0.02, 0.93, 0], 0.019], [[-0.04, 0, 0.02], [-0.17, 0.78, 0.05], 0.014], [[0.06, 0, -0.02], [0.17, 0.7, 0], 0.012]];
        for (const [a, b, w] of stems) {
            g.limb(a, b, w, 0.004, 0.02, 0.92);
            for (let i = 0; i < 9; i++) { const t = 0.05 + i * 0.075 + roll() * 0.03; g.dab(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0.12, w * 0.55, 0.0035, 0, [0, 0, 1], 0.05, 0); }
        }
        const list = [];
        for (let i = 0; i < 30; i++) { const s = stems[i % 3 === 0 ? 0 : i % 3]; const t = 0.4 + roll() * 0.58; const w = 0.17 * (1.1 - t); list.push([s[0][0] + (s[1][0] - s[0][0]) * t + (roll() - 0.5) * w * 2, s[1][1] * t, (roll() - 0.5) * 0.2, 0.04 + roll() * 0.03]); }
        g.crown(list, [0, 0.62, 0], [0.27, 0.36], { many: 190, size: 0.0095, loose: 0.5 });
        g.grass(0.12, 14);
    },
    willow(g, roll) {
        g.limb([-0.02, 0, 0], [0.02, 0.36, 0], 0.056, 0.036, 0.03);
        for (const x of [-0.2, 0.21, -0.06, 0.1]) g.limb([0.02, 0.34, 0], [x, 0.7, 0], 0.02, 0.007, 0.03);
        g.crown(g.puffs(0, 0.76, 0.3, 0.13, 11, 0.085), [0, 0.7, 0], [0.4, 0.3], { many: 110, size: 0.014 });
        for (let i = 0; i < 150; i++) {
            const a = roll() * Math.PI * 2;
            const d = Math.sqrt(0.15 + roll() * 0.85);
            const x = Math.cos(a) * d * 0.4;
            const z = Math.sin(a) * d * 0.3;
            const y = 0.86 - d * d * 0.2 + (roll() - 0.5) * 0.06;
            const long = (0.24 + roll() * 0.42) * (0.55 + 0.5 * d);
            const n = Math.round(long / 0.016);
            for (let k = 0; k < n; k++) { const t = k / n; if (y - t * long < 0.05) break; g.dab(x * (1 + t * 0.1) + Math.sin(t * 4 + i) * 0.006, y - t * long, z + 0.02, 0.013, 0.0052, Math.PI / 2 + (roll() - 0.5) * 0.5, [Math.cos(a) * 0.8, 0.25 - t * 0.3, 0.5 + Math.sin(a) * 0.4], 0.3 + 0.35 * (z + 0.3) + 0.3 * (1 - t) + (roll() - 0.5) * 0.24, 1); }
        }
        g.grass();
    },
    bush(g) { g.crown([...g.puffs(0, 0.4, 0.3, 0.25, 9, 0.16), [-0.3, 0.2, 0.05, 0.13], [0.31, 0.19, 0.05, 0.14], [0.05, 0.18, 0.15, 0.15]], [0, 0.35, 0], [0.46, 0.42], { many: 105, size: 0.025 }); g.grass(0.4, 40, 0.1); },
    reed(g, roll) {
        for (let i = 0; i < 90; i++) {
            const x = (roll() - 0.5) * 0.84;
            const tall = 0.4 + roll() * 0.5;
            const lean = (roll() - 0.4) * 0.3;
            // Each foot goes in where it finds the ground, higher toward the clump's sides: all from one line, it's a cut-out standing on a shelf.
            const foot = 0.1 * (x / 0.42) ** 2 + 0.07 * ((i * 0.618) % 1);
            for (let k = 0; k < 16; k++) { const t = k / 15; g.dab(x + lean * t * t * tall, foot + t * (tall - foot), roll() * 0.2, 0.034, 0.0058 * (1.2 - t) * (0.45 + 0.55 * Math.min(1, t * 5)), Math.PI / 2 - lean * t * 1.8, [lean, 0.4, 0.8], 0.25 + 0.55 * t, 1); }
            if (roll() < 0.3) g.dab(x + lean * tall, tall + 0.02, 0.25, 0.036, 0.011, Math.PI / 2 - lean, [0.3, 0.3, 0.8], 0.4, 0);
        }
    },
    orchard(g) { g.oak(0.01, 0.34, 0.24, 0.6, 14, 0.11, { size: 0.016 }); },
    blossom(g, roll) {
        const tips = g.branch([0, 0, 0], 0.05, 0, 0.25, 0.046, 4);
        const list = tips.filter(() => roll() < 0.8).map(([x, y, z]) => [x, y + 0.02, z, 0.055 + roll() * 0.045]);
        g.crown([...list, ...g.puffs(0, 0.66, 0.33, 0.24, 12, 0.07)], [0, 0.6, 0], [0.42, 0.36], { many: 170, size: 0.0125, loose: 0.4 });
        g.grass();
    },
    olive(g) {
        g.limb([-0.04, 0, 0], [0.02, 0.2, 0], 0.07, 0.05, 0.03);
        g.limb([0.01, 0.17, 0], [-0.17, 0.46, 0], 0.034, 0.014, 0.05);
        g.limb([0.02, 0.17, 0], [0.18, 0.48, 0], 0.036, 0.014, 0.05);
        g.crown([...g.puffs(-0.17, 0.6, 0.2, 0.15, 8, 0.085), ...g.puffs(0.18, 0.62, 0.21, 0.16, 8, 0.085), [0, 0.77, 0, 0.09]], [0, 0.6, 0], [0.43, 0.27], { many: 170, size: 0.0115, loose: 0.36 });
        g.grass();
    },
    cypress(g, roll) {
        g.limb([0, 0, 0], [0, 0.3, 0], 0.024, 0.018);
        const list = [];
        for (let i = 0; i < 24; i++) { const k = i / 23; const w = 0.075 * Math.sin((0.14 + 0.82 * (1 - k)) * Math.PI * 0.62) ** 1.1; const a = i * 2.4; list.push([Math.cos(a) * w * 0.5, 0.07 + k * 0.87, Math.sin(a) * w * 0.5, 0.012 + w * 0.62 + roll() * 0.005]); }
        g.crown(list, [0, 0.45, 0], [0.1, 0.55], { many: 330, size: 0.0105, flat: 2, slant: Math.PI / 2, long: 2.2, loose: 0.06 });
        g.grass(0.07, 8);
    },
    bare(g) { g.branch([0, 0, 0], 0.03, 0, 0.25, 0.034, 5); g.grass(0.12, 8); },
    bare2(g) { g.branch([0, 0, 0], -0.09, 0, 0.24, 0.036, 5); g.grass(0.12, 8); },
    tuft(g, roll) { for (let i = 0; i < 130; i++) { const x = (roll() - 0.5) * 0.7; const lean = (roll() - 0.42) * 0.9 + x * 0.5; const tall = 0.35 + roll() * 0.6; const foot = roll() * 0.2 + Math.abs(x) * 0.25; for (let k = 0; k < 14; k++) { const t = k / 13; g.dab(x + lean * t * t * tall * 0.6, foot * (1 - t) + t * tall, roll() * 0.2, 0.034 * tall + 0.01, 0.0075 * (1.15 - t), Math.PI / 2 - lean * t, [lean, 0.6, 0.7], 0.15 + 0.7 * t, 1); } } },
    flora(g, roll) {
        for (let i = 0; i < 34; i++) {
            const x = (roll() - 0.5) * 0.8;
            const lean = (roll() - 0.45) * 0.5;
            const tall = 0.4 + roll() * 0.5;
            const z = roll() * 0.2;
            for (let k = 0; k < 12; k++) { const t = k / 11; g.dab(x + lean * t * t * tall * 0.5, t * tall, z, 0.03, 0.0045, Math.PI / 2 - lean * t, [lean, 0.6, 0.7], 0.2 + 0.6 * t, 0); }
            for (let k = 0; k < 3; k++) g.dab(x + (roll() - 0.5) * 0.09, roll() * tall * 0.5, z, 0.04, 0.008, 0.5 + roll() * 2, [0, 0.8, 0.5], 0.4, 0);
            const X = x + lean * tall * 0.5;
            const r = 0.02 + roll() * 0.016;
            for (let k = 0; k < 9; k++) { const a = (k / 9) * 6.283; g.dab(X + Math.cos(a) * r, tall + Math.sin(a) * r * 0.62, z + 0.05, r * 0.72, r * 0.42, a, [Math.cos(a) * 0.5, 0.6, 0.6], 0.62 + 0.3 * Math.sin(a), 1); }
            g.dab(X, tall, z + 0.08, r * 0.35, r * 0.3, 0, [0, 0.6, 0.8], 0.5, 1);
        }
    },
    copse(g, roll) {
        for (let i = 0; i < 17; i++) {
            const back = i / 16;
            const x = ((i * 0.618) % 1 - 0.5) * 0.82;
            const h = 0.36 + roll() * 0.18;
            const y = 0.3 * (1 - back) * 0.9 + h * 0.5;
            const z = back * 0.6 - 0.3;
            const w = 0.085 + roll() * 0.04;
            g.crown(g.puffs(x, y, w, h * 0.36, 6, w * 0.68).map(([a, b, c, r]) => [a, b, z + c, r]), [x, y, z], [w * 1.4, h * 0.5], { many: 120, size: 0.0125 });
        }
        for (let i = 0; i < 12; i++) { const x = (roll() - 0.5) * 0.8; g.limb([x, 0, 0.2], [x, 0.14, 0.2], 0.008, 0.007, 0, 0.3); }
    },
    firs(g, roll) {
        for (let i = 0; i < 13; i++) {
            const back = i / 12;
            const tall = 0.5 + roll() * 0.24;
            g.fir(((i * 0.618 + 0.2) % 1 - 0.5) * 0.84, 0.26 * (1 - back), back * 0.7 - 0.35, tall, 0.17, 13, { ragged: 0.3 });
        }
    },
    larch(g) { g.fir(0, 0, 0, 0.98, 0.185, 20, { ragged: 0.5, sag: 0.24, k0: 0.16 }); g.grass(0.1, 10); },
    acacia(g) {
        g.limb([0, 0, 0], [0.02, 0.4, 0], 0.036, 0.026, 0.03);
        for (const x of [-0.3, -0.1, 0.13, 0.32]) g.limb([0.02, 0.38, 0], [x, 0.74, 0], 0.018, 0.006, 0.03);
        g.crown([...g.puffs(-0.2, 0.8, 0.22, 0.055, 8, 0.075), ...g.puffs(0.2, 0.83, 0.23, 0.055, 8, 0.075), ...g.puffs(0, 0.87, 0.2, 0.04, 6, 0.07)], [0, 0.75, 0], [0.5, 0.2], { many: 130, size: 0.014, flat: 0.55, long: 1.7 });
        g.grass();
    },
    barecopse(g, roll) { for (let i = 0; i < 9; i++) g.branch([((i * 0.618) % 1 - 0.5) * 0.76, 0.12 * (1 - i / 8), i * 0.03], (roll() - 0.5) * 0.2, 0, 0.17 + roll() * 0.05, 0.016, 4); },
};

/** The sheet: which way each dab faces (red, green), how open to the sky it lies and whether it's leaf (blue), and the paint (alpha). */
function pressTrees(bake, cell) {
    const sheet = bake.sheet(cell * ACROSS, cell * DOWN, { mips: true, samples: 4, depth: true });
    sheet.texture.anisotropy = 4;
    const place = [];
    const size = [];
    const face = [];
    const what = [];
    KINDS.forEach((kind, i) => {
        const roll = dice(1201 + i * 77);
        const g = grower(roll);
        GROW[kind](g, roll);
        const cx = i % ACROSS;
        const cy = DOWN - 1 - Math.floor(i / ACROSS);
        for (const [x, y, z, w, h, turn, nx, ny, nz, open, leaf] of g.list) {
            const m = 0.035; // a margin, so no tree bleeds into the next
            const px = 0.5 + x * (1 - 2 * m);
            const py = m + y * (1 - 2 * m) * 0.97;
            if (px < m || px > 1 - m || py < 0.004 || py > 1 - m) continue;
            place.push(cx + px, cy + py, z);
            size.push(w, h, turn);
            const l = Math.hypot(nx, ny, nz) || 1;
            face.push(nx / l, ny / l, roll());
            what.push(leaf ? 0.4 + open * 0.6 : open * 0.3);
        }
    });
    const quad = new THREE.PlaneGeometry(2, 2);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', quad.attributes.position);
    geometry.setIndex(quad.index);
    geometry.setAttribute('aPlace', new THREE.InstancedBufferAttribute(new Float32Array(place), 3));
    geometry.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array(size), 3));
    geometry.setAttribute('aFace', new THREE.InstancedBufferAttribute(new Float32Array(face), 3));
    geometry.setAttribute('aWhat', new THREE.InstancedBufferAttribute(new Float32Array(what), 1));
    geometry.instanceCount = what.length;
    const material = new THREE.ShaderMaterial({
        vertexShader: /* glsl */ `
attribute vec3 aPlace, aSize, aFace; attribute float aWhat; varying vec2 vAt, vIn; varying vec3 vFace; varying float vWhat;
void main() {
    vAt = position.xy; vFace = aFace; vWhat = aWhat;
    vec2 q = position.xy * aSize.xy * 1.35; float c = cos(aSize.z), s = sin(aSize.z);
    vec2 p = aPlace.xy + vec2(q.x * c - q.y * s, q.x * s + q.y * c);
    vIn = p - floor(aPlace.xy);
    gl_Position = vec4(p / vec2(${ACROSS.toFixed(1)}, ${DOWN.toFixed(1)}) * 2.0 - 1.0, -aPlace.z * 0.5, 1.0);
}`,
        fragmentShader: /* glsl */ `
varying vec2 vAt, vIn; varying vec3 vFace; varying float vWhat;
void main() {
    if (min(min(vIn.x, 1.0 - vIn.x), min(vIn.y, 1.0 - vIn.y)) < 0.018) discard; // no tree bleeds into the next
    float a = atan(vAt.y, vAt.x); float r = length(vAt);
    if (r > 0.74 + 0.2 * sin(a * 3.0 + vFace.z * 40.0) * (0.5 + 0.5 * sin(a * 5.0 + vFace.z * 90.0))) discard;
    gl_FragColor = vec4(vFace.xy * 0.5 + 0.5, vWhat, 1.0);
}`,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(mesh);
    bake.draw(sheet, scene, new THREE.Camera());
    for (const thing of [quad, geometry, material]) thing.dispose();
    return sheet.texture;
}

const CARD = /* glsl */ `
${BENT}
attribute vec3 aAt; attribute vec3 aSize; attribute vec3 aTint; attribute vec2 aLean; attribute float aWalls;
varying vec2 vUv; varying vec3 vTint; varying vec2 vCell; varying float vSeed; varying float vKind;
varying float vAmong; // 1 where it stands in a wood
varying vec2 vBig; // how wide and tall it is
void card() { vUv = uv; vBig = aSize.xy; vTint = aTint; vKind = floor(aSize.z); vAmong = step(0.1, fract(aSize.z)) * step(fract(aSize.z), 0.4); vCell = vec2(mod(vKind, ${ACROSS.toFixed(1)}), ${(DOWN - 1).toFixed(1)} - floor(vKind / ${ACROSS.toFixed(1)})); vSeed = fract(aAt.x * 0.37 + aAt.z * 0.11); }
`;
const is = (...kinds) => kinds.map((kind) => `abs(vKind - ${at(kind).toFixed(1)}) < 0.5`).join(' || ');

function treeMaterial(U, sheet, pigments) {
    return new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { ...U, uSheet: sheet, uSnow: { value: pigments.snow }, uGrass: { value: pigment(pigments.lit) }, uGrassShade: { value: pigment(pigments.shade) }, uDry: { value: pigment(pigments.dry) } },
        vertexShader: /* glsl */ `
${CARD}
varying vec3 vWorld; varying float vDist; varying vec3 vRight, vToward; varying float vGust, vWoke, vFoot;
${PAINT}
${LISTEN}
${SUNK}
void main() {
    card();
    vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
    float flip = vSeed > 0.5 ? 1.0 : -1.0;
    float t = uStill > 0.5 ? 0.0 : uTime;
    // The same wind that runs through the grass: a gust leans the crown and lets it come back.
    vGust = uStill > 0.5 ? 0.0 : gustAt(aAt.xz);
    vWoke = wokeAt(aAt);
    // Flowers wait low in the grass till the song comes.
    float grown = (${is('flora')}) ? 0.45 + 0.55 * smoothstep(vSeed * 0.5, vSeed * 0.5 + 0.45, vWoke) : 1.0;
    float lean = vGust * vGust * 0.06 + sin(t * 1.3 + vSeed * 30.0) * 0.010;
    float sway = uStill > 0.5 ? 0.0 : lean * position.y * position.y * aSize.y;
    vec3 back = normalize(vec3(viewMatrix[0][2], 0.0, viewMatrix[2][2]));
    // Leaned a little back from the eye when it's seen from above, as a crown would show more of its top.
    vec3 up = normalize(vec3(0.0, 1.0, 0.0) - back * 0.16);
    vec3 w = aAt + right * (position.x * aSize.x * grown + sway) + up * (position.y + step(0.4, fract(aSize.z)) * ${STEM.toFixed(2)}) * aSize.y * grown - vec3(0.0, sunk(aAt.z) + aWalls * unrisen(aAt.z), 0.0);
    vUv.x = 0.5 + (uv.x - 0.5) * flip;
    vRight = right * flip; vToward = back;
    vFoot = dot(aLean, aLean) > 2.6 ? 9.0 : position.y - 0.03 - dot(right.xz, aLean) * position.x * aSize.x / aSize.y; // how far up it from the ground under this very place, of its height
    vWorld = w; vec4 mv = viewMatrix * vec4(w, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * bent(mv);
}`,
        fragmentShader: /* glsl */ `
uniform sampler2D uSheet; uniform float uSnow; uniform vec3 uRim, uGrass, uGrassShade, uDry;
varying vec2 vUv, vBig; varying vec3 vTint; varying vec2 vCell; varying float vSeed; varying vec3 vWorld; varying float vDist; varying vec3 vRight, vToward; varying float vKind, vGust, vWoke, vFoot;
${PAINT}
${HAND}
// One leaf to a cell, and in some none, each with its own lean about the way they all hang there: how much of it is here, and its own number. 'thin' for needles.
vec2 leafAt(vec2 q, float thin, float hang) {
    vec2 id = floor(q), o = fract(q) - 0.5;
    float r = hash1(id + 3.7), turn = hang + (hash1(id + 9.2) - 0.5) * mix(1.9, 1.0, thin), c = cos(turn), s = sin(turn);
    o -= (vec2(r, fract(r * 7.7)) - 0.5) * 0.36;
    o = vec2(c * o.x - s * o.y, s * o.x + c * o.y);
    float wide = mix(0.27, 0.15, thin) * step(0.12, fract(r * 5.1)) * (1.0 - pow(min(abs(o.y) / 0.48, 1.0), 2.0)), soft = max(0.03, fwidth(q.y) * 0.8);
    return vec2(smoothstep(-soft, soft, wide - abs(o.x)) * step(abs(o.y), 0.48), fract(r * 13.3));
}
void main() {
    vec2 uv = (vCell + clamp(vUv, 0.012, 0.988)) / vec2(${ACROSS.toFixed(1)}, ${DOWN.toFixed(1)});
    vec2 px = fwidth(uv) * vec2(textureSize(uSheet, 0));
    float lod = max(0.0, log2(max(px.x, px.y)));
    bool low = ${is('flora', 'tuft')}, reeds = ${is('reed')};
    // Nearer than the sheet is fine, its dabs run together as wet ones do: leaves in masses, with no pinholes between them and no stairs at their edge.
    float close = low ? 0.0 : clamp(-log2(max(max(px.x, px.y), 0.01)), 0.0, 3.0);
    vec4 s = texture2D(uSheet, uv, close + min(1.7, close));
    // Small in the distance, a crown keeps its body. Grass has no hem: it thins into the meadow it stands in.
    vec4 rag = nz(vWorld.xy * vec2(0.31, 0.23) + vWorld.zz * vec2(0.17, 0.29));
    float torn = min(1.0, close) * (rag.b - 0.5) * 0.22;
    // And over those masses the leaves themselves, a few hundred more touches of the brush: without them what stood close by was one flat shape with a few blots.
    float leaf1 = clamp(0.032 * vBig.y, 0.1, 0.36), room = leaf1 / max(fwidth(vUv.y) * vBig.y, 1e-4); // a leaf's own room, and in pixels: smaller than a few it's a speckle
    float nigh = low || reeds || ${is('bare', 'bare2', 'barecopse')} ? 0.0 : smoothstep(4.5, 8.5, room) * (1.0 - 0.8 * uSnow); // (a fir's boughs with snow on them are drawn already)
    vec2 big = vec2(0.5), small = vec2(0.5);
    if (nigh > 0.0) {
        float thin = ${is('pine', 'pine2', 'scots', 'cypress', 'firs', 'larch', 'willow')} ? 1.0 : 0.0;
        vec2 q = (vUv - vec2(0.5, 0.0)) * vBig / leaf1;
        q += (rag.rg - 0.5) * 0.8;
        float hang = (rag.r - 0.5) * 3.0 * (1.0 - thin);
        big = leafAt(q * vec2(0.62, 0.55), thin, hang); small = leafAt(mat2(0.88, 0.47, -0.47, 0.88) * q * vec2(1.07, 0.93) + 0.37, thin, hang + 0.5);
        torn -= nigh * (max(big.x, small.x) - 0.5) * 0.3;
    }
    if (s.a * (1.0 + lod * 0.22) < 0.46 - 0.06 * min(1.0, close) + torn + (low || reeds ? 0.0 : (1.0 - smoothstep(0.0, 0.11, vFoot)) * 1.2 * smoothstep(0.35, 0.7, rag.r)) + (low ? (1.0 - smoothstep(0.02, 0.42, vUv.y)) * 1.3 * nz(vWorld.xz * vec2(0.9, 0.7) + vUv.x * 0.8).b : 0.0) + (reeds ? (1.0 - smoothstep(0.02, 0.26, vUv.y)) * 1.2 * nz(vWorld.xz * 0.7 + vUv.x * 1.1).b : 0.0)) discard;
    vec3 t = s.rgb / max(s.a, 0.01);
    vec2 f = t.rg * 2.0 - 1.0;
    vec3 n = normalize(vRight * f.x + vec3(0.0, f.y, 0.0) + vToward * sqrt(max(0.05, 1.0 - dot(f, f))));
    float leafy = smoothstep(0.3, 0.4, t.b);
    float open = leafy > 0.5 ? (t.b - 0.4) / 0.6 : t.b / 0.3;
    vec3 v = normalize(vWorld - cameraPosition);
    float back = max(dot(v, uLight), 0.0);
    float shadow = cloudsOver(vWorld.xz);
    float d = dot(n, uLight);
    vec4 w = nz(vWorld.xy * (${is('willow')} ? vec2(0.55, 0.05) : vec2(0.13, 0.16)) + vSeed); // (a willow's washes run down it, as its branches do)
    // Three washes: the light's, the crown's own, and the dark inside it.
    float light2 = d * 0.62 + open * 0.75 + (w.r - 0.5) * (${is('willow')} ? 0.6 : 0.22) - back * 0.16;
    float tone = smoothstep(0.42, 0.78, light2) * shadow;
    float deep = 1.0 - smoothstep(0.16, 0.5, open + d * 0.12 + (w.g - 0.5) * 0.1);
    bool pale = ${is('birch')};
    bool stem = ${is('flora')};
    // Grass is the meadow itself standing up: the same washes the ground has here (land.js), so it has no edge but its blades.
    vec4 gn = nz(vWorld.xz * 0.0083), gm = nz(vWorld.xz * vec2(0.047, 0.039) + 0.3);
    vec3 sward = mix(uGrass, uDry, smoothstep(0.4, 0.75, gn.g * 0.75 + gm.g * 0.25) * 0.75);
    sward = mix(sward, uGrass * vec3(0.82, 0.96, 0.8), smoothstep(0.55, 0.3, gn.r) * 0.6);
    vec3 bark = stem ? sward : (pale ? vec3(0.95, 0.92, 0.86) : (${is('scots')} ? vec3(0.74, 0.48, 0.36) : vec3(0.47, 0.38, 0.34))) * (0.55 + 0.6 * open);
    vec3 leaf = vTint * (0.93 + 0.14 * w.g);
    leaf = mix(leaf, leaf * vec3(1.08, 1.02, 0.86), smoothstep(0.55, 0.9, open) * 0.5);
    leaf = mix(leaf, vec3(dot(leaf, vec3(0.32, 0.48, 0.2))) * vec3(1.02, 1.0, 0.92), 0.14);
    vec3 lit = mix(bark, leaf * 1.08 + 0.03, leafy);
    vec3 shade = mix(bark * vec3(0.6, 0.6, 0.72), leaf * vec3(0.52, 0.64, 0.68), leafy);
    if (uSnow > 0.5 && !stem) {
        float lies = smoothstep(0.42, 0.66, f.y * 0.55 + open * 0.5 + (w.b - 0.5) * 0.25) * mix(0.6, 1.0, leafy);
        lit = mix(lit, vec3(0.995, 0.985, 0.97), lies);
        shade = mix(shade, vec3(0.7, 0.78, 0.93), lies * 0.85);
        deep *= 1.0 - lies * 0.7;
    }
    if (low) {
        float petal = stem ? leafy : 0.0;
        tone = toneOf(vec3(0.0, 1.0, 0.0), gm.r * 0.62 + gn.r * 0.26 + 0.06) * shadow * barsOver(vWorld.xz, vDist);
        vec3 blade = sward * mix(0.84, 1.1, smoothstep(0.1, 0.9, vUv.y) * 0.6 + 0.4 * open);
        lit = mix(blade, lit * 0.96, petal);
        shade = mix(uGrassShade * mix(0.9, 1.08, open), shade * 1.15, petal);
        deep = 0.0;
        // Long grass stands up out of the shade of the bank: the low sun is still on its ears.
        tone = max(tone, 0.85 * max(shadow, 0.8) * smoothstep(0.3, 0.8, vUv.y) * (1.0 - petal) * (1.0 - 0.8 * uNight));
    }
    vec3 c = low ? washOf(lit, shade, tone) : laid(lit, shade, tone, w.g * 0.6 + w.b * 0.4);
    c = pooled(c, 0.72 * deep * leafy);
    // Leaves with the sun behind them: gold comes through where they're thin.
    float thin = smoothstep(0.35, 0.9, open) * leafy;
    c += uLightColor * leaf * vec3(1.15, 1.0, 0.55) * thin * back * back * (0.2 + 0.55 * uDusk) * (1.0 - uNight) * shadow;
    c += uRim * smoothstep(0.55, 1.0, open) * max(d, 0.0) * 0.4;
    // A gust turns the leaves' pale backs up.
    c = mix(c, c * 1.14 + 0.03, smoothstep(0.45, 0.95, vGust) * thin * 0.55 * (1.0 - uNight));
    // Where the song has been, the color deepens.
    c = mix(mix(c, vec3(dot(c, vec3(0.33, 0.45, 0.22))), 0.16 * (1.0 - uSnow)), c * vec3(1.03, 1.02, 0.97), vWoke);
    if (!low) c = mix(c, c * 0.8, (1.0 - smoothstep(0.0, 0.2, vUv.y)) * 0.7);
    // A willow at dusk has the two washes it has by night, down its strands: paler where the low sun is, and violet away from it.
    // And so has any tree or bush close by, in clumps.
    bool strands = ${is('willow')};
    float setting = uDusk * (1.0 - uNight) * (strands ? 1.0 - smoothstep(60.0, 170.0, vDist) : 0.8 * nigh);
    if (setting > 0.01) {
        float lit2 = smoothstep(0.16, 0.44, (vUv.x * 2.0 - 1.0) * sign(dot(vRight, uLight)) * 0.32 + (open - 0.55) * 0.7 * leafy + 0.14 + (w.r - 0.5) * 0.95 + (w.b - 0.5) * 0.2);
        c = mix(c, c * mix(vec3(0.66, 0.62, 0.80), vec3(1.20, 1.12, 0.98), lit2), 0.85 * setting);
    }
    // By night what's near is never a black cutout: its own color is lost in a deep blue-violet, and the side toward the moon is a paler wash of the same, with a torn edge between them.
    float near = uNight * (1.0 - smoothstep(50.0, 170.0, vDist)) * (reeds ? 0.75 : low ? 0.35 : 0.9) * (1.0 - 0.7 * uSnow);
    if (near > 0.01) {
        vec3 moon = normalize(vec3(uLight.x < 0.0 ? -0.8 : 0.8, 0.5, 0.0));
        float round = (vUv.x * 2.0 - 1.0) * sign(dot(vRight, moon)); // the whole tree's own side, and each dab's a little
        bool tiers = ${is('pine', 'pine2', 'larch')}, hangs = ${is('willow')};
        // A fir takes it along the back of each bough, a willow down its strands, the rest in clumps.
        float side = smoothstep(0.16, 0.44, round * (tiers ? 0.16 : 0.32) + dot(n, moon) * (tiers ? 0.2 : 0.42) + (open - (tiers ? 0.42 : 0.55)) * (tiers ? 1.1 : 0.7) * leafy + (tiers ? 0.12 : 0.14) + (w.r - 0.5) * (hangs ? 0.95 : tiers ? 0.6 : 0.42) + (w.b - 0.5) * 0.2);
        vec3 deepest = mix(vec3(0.115, 0.12, 0.30), airAt(vWorld.xz - cameraPosition.xz) * 0.5, 0.4), moonlit = deepest * 1.3 + vec3(0.12, 0.17, 0.20);
        vec3 dusky = mix(deepest * (0.86 + 0.28 * open), moonlit, side) * (0.9 + 0.2 * w.g);
        c = mix(c, mix(dusky, c * 1.3 + dusky * 0.5, 0.25), near);
    }
    if (nigh > 0.0) {
        // Clumps first, round and lit on the side the light is; then each leaf lighter or deeper than the wash it lies on, most of them light where the clump is and few in its hollows.
        float sun = sign(dot(vRight, uLight));
        vec2 on = vUv * vec2(1.0, 0.9) + vSeed;
        float mass = nz(on).r, clump = smoothstep(-0.16, 0.16, mass - nz(on + vec2(0.035 * sun, 0.05)).r + (open - 0.55) * 0.25 + d * 0.08);
        float full = smoothstep(0.3, 0.7, dot(c, vec3(0.3, 0.5, 0.2))); // in the sun they're all but one tone: a dark one there is a spot
        vec3 pale = c * mix(vec3(1.50, 1.42, 1.12), vec3(1.05, 1.03, 1.14), full) + 0.03, dark = c * mix(vec3(0.54, 0.61, 0.76), vec3(0.70, 0.78, 0.72), full);
        c = mix(c, mix(mix(c, dark, mix(0.6, 0.45, full)), mix(c, pale, mix(0.45, 0.3, full)), clump), nigh * leafy);
        vec2 gets = smoothstep(0.0, 1.0, 0.12 + 0.72 * clump + (0.5 - vec2(big.y, small.y)) * mix(2.4, 1.3, full));
        c = mix(c, mix(dark, pale, gets.x), big.x * 0.65 * nigh * leafy);
        c = mix(c, mix(dark, pale, gets.y), small.x * 0.85 * nigh * leafy);
    }
    gl_FragColor = vec4(mix(inAir(ripe(c), vWorld, vDist), airAt(vWorld.xz - cameraPosition.xz), 0.45 * smoothstep(420.0, 560.0, vDist)), low && uNight < 0.3 ? 1.0 : ${LEAVES}); // (paper.js: a soft edge)
}`,
    });
}

const CLIMBS = 0.32; // how steeply a tree's shadow goes up a hill, at the most

function shadowMaterial(U, sheet) {
    return new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
        uniforms: { ...U, uSheet: sheet },
        vertexShader: /* glsl */ `
${CARD}
uniform vec3 uLight; varying vec3 vWorld; varying float vDist, vLies;
${SUNK}
void main() {
    card();
    vec2 away = -normalize(uLight.xz);
    float stretch = min(2.1, length(uLight.xz) / max(uLight.y, 0.05) * 0.8);
    vec2 across = vec2(-away.y, away.x);
    vec2 off = away * position.y * aSize.y * stretch + across * position.x * aSize.x * 0.95;
    // The slope at its foot goes on only so far: at a bank's edge a long shadow followed it up into the sky, a gray rod over a whole evening. Past what a hillside
    // climbs it lies lower, and fades.
    float climbs = dot(away, aLean), most = ${CLIMBS.toFixed(2)};
    vLies = 1.0 - smoothstep(most, most * 2.6, climbs);
    float rise = dot(off, aLean) - max(0.0, climbs - most) * position.y * aSize.y * stretch;
    vec3 w = aAt + vec3(off.x, rise + 0.2 - aWalls * unrisen(aAt.z), off.y);
    vWorld = w; vec4 mv = viewMatrix * vec4(w, 1.0); vDist = -mv.z; gl_Position = dot(aLean, aLean) > 2.6 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * bent(mv); // on a cliff there's no ground for it to lie on
}`,
        fragmentShader: /* glsl */ `
uniform sampler2D uSheet; varying vec2 vUv; varying vec2 vCell; varying vec3 vWorld; varying float vDist, vLies; varying float vSeed; varying vec3 vTint; varying float vKind, vAmong;
${PAINT}
void main() {
    float a = texture2D(uSheet, (vCell + clamp(vUv, 0.01, 0.99)) / vec2(${ACROSS.toFixed(1)}, ${DOWN.toFixed(1)}), 1.5).a;
    a = smoothstep(0.12, 0.7, a) * vLies * (1.0 - vUv.y * 0.5) * (1.0 - smoothstep(150.0, 280.0, vDist)) * (0.46 - 0.24 * uNight) * (1.0 - 0.62 * vAmong) * cloudsOver(vWorld.xz);
    if (a < 0.01) discard;
    gl_FragColor = vec4(inAir(uFill * vec3(0.32, 0.38, 0.55), vWorld, vDist), a);
}`,
    });
}

/** Whether `tree` (`x`, `y`, `beat`, `w` wide and `h` tall) stands between the eye and what's `r` to each side at `x`, `z`, its foot at `y`: over more of it than its feet. */
export function hides(tree, { eye, x, y, z, r }, BEAT) {
    const on = (eye.z + tree.beat * BEAT) / (eye.z - z); // how far from the eye to the thing
    if (tree.h < 2 || on < 0.15 || on > 1.03) return false;
    return Math.abs(tree.x - eye.x - (x - eye.x) * on) < 0.36 * tree.w + r * on && tree.y + tree.h > eye.y + (y + 0.4 * r - eye.y) * on;
}

/** Whether `tree` is drawn over any of `points` (home.js, `outlineOf`) from `eye`, or within `aside` to a side of one and `above` over or under it: world units, out there where they are. */
export function covers(tree, { eye, points, aside = 0, above = 0 }, BEAT) {
    const near = eye.z + tree.beat * BEAT; // how far from the eye it is
    return near > 1 && points.some(([x, y, z]) => {
        const on = near / (eye.z - z);
        const [across, up] = [eye.x + (x - eye.x) * on - tree.x, eye.y + (y - eye.y) * on - tree.y];
        return on < 1 && Math.abs(across) < tree.w / 2 + aside * on && up > -above * on && up < tree.h + above * on;
    });
}

export function growth(scene, U, { bake, lay, course, BEAT, UNIT, pigments, phone, keep, clear, forest = {}, whole = false }) {
    const list = [];
    const color = new THREE.Color();
    const winter = pigments.snow > 0.5;
    const BARE = { round: 'bare', round2: 'bare2', round3: 'bare', orchard: 'bare2', poplar: 'bare', willow: 'bare2', blossom: 'bare', birch: 'bare', copse: 'barecopse', larch: 'pine' };
    const WIDE = { bush: 1.35, reed: 1.2, tuft: 1.5, flora: 1.5, copse: 1.75, firs: 1.65, barecopse: 1.75, willow: 1.12, acacia: 1.25, olive: 1.15 };
    const LEAF = { round2: 'round', round3: 'round', pine2: 'pine', scots: 'pine', copse: 'round', firs: 'pine', barecopse: 'round', acacia: 'round' };
    const flowers = pigments.flower;

    /** Whether a tree there would ever fill a good part of the picture: a willow so near has lost its branches in each other, and by night it's a dark slab with a torn edge. */
    const looms = (x, beat, tall) => {
        for (let far = 5; far <= (beat > course.beats ? 34 : 20); far += 1.5) { // the last picture stays, so there it's looked at longest
            const b = beat + (12 - far) / BEAT; // as the eye is so far from it (kite-watercolor.js, cameraFollow)
            const eye = lay.path(b) * 0.85 + lay.path(b + 3) * 0.15;
            const [slope, half] = [(x - eye) / far - (lay.path(b + 4) - eye) / 54, (0.62 * tall) / far];
            if (slope + half > (phone ? -0.17 : -0.8) && slope - half < (phone ? 0.38 : 0.8)) return true;
        }
        return false;
    };

    function add(kind, x, beat, size, roll, tint = null, among = false, hue = roll, stem = false, lift = null) {
        kind = forest.instead?.[kind] ?? kind;
        if (whole && kind === 'willow' && !winter && looms(x, beat, size * 1.1)) return;
        const y = lift ?? lay.height(x, beat);
        let face = kind;
        if (kind === 'round') face = ['round', 'round2', 'round3'][Math.floor(roll() * 3)];
        else if (kind === 'pine') face = roll() < 0.45 ? 'pine2' : 'pine';
        // In the snow the firs keep the forest; a bare tree stands here and there.
        if (winter && (kind === 'copse' || (BARE[face] && roll() < 0.72))) face = kind === 'copse' ? 'firs' : 'pine';
        else if (winter && BARE[face]) face = BARE[face];
        if (winter && (face === 'pine' || face === 'firs')) kind = 'pine';
        const tints = kind === 'larch' ? [0xd9a445, 0xe0b652, 0xc98f3e] : kind === 'flora' ? flowers : kind === 'tuft' ? [pigments.lit, pigments.lit, pigments.dry] : pigments.leaves[kind] ?? pigments.leaves[LEAF[kind]] ?? pigments.leaves.round;
        color.copy(pigment(tint ?? tints[Math.floor(hue() * tints.length)]));
        const k = 0.92 + roll() * 0.16;
        const tall = size * (0.74 + roll() * 0.52);
        const e = 1.5;
        const lx = (lay.height(x + e, beat) - lay.height(x - e, beat)) / (2 * e);
        const lz = -(lay.height(x, beat + e / BEAT) - lay.height(x, beat - e / BEAT)) / (2 * e);
        list.push({ x, y: y - 0.03 * tall, beat, w: tall * (WIDE[face] ?? 1), h: tall, cell: at(face) + (stem ? 0.5 : among ? 0.25 : 0), r: color.r * k, g: color.g * k, b: color.b * k, lx: lift === null ? lx : 9, lz, risen: lift === null ? null : (lift - lay.water(beat)) * 6 }); // on a ledge it comes up once its wall is there
    }

    // The lowest note near each beat, found once.
    const lows = Array.from({ length: Math.ceil(course.beats) + 1 }, (_, b) => Math.min(course.high, ...inThePicture(course).filter((note) => note.beat + note.length > b - 3.5 && note.beat < b + 3.5).map((note) => note.midi))).map(heightsOf(course));
    const low = (beat) => lows[Math.max(0, Math.min(lows.length - 1, Math.round(beat)))];
    const room = (x, beat, size) => lay.height(x, beat) + size < low(beat) - 3.4; // under the lowest ring near it
    function sow(leg, roll) {
        const m0 = leg.numbers;
        const first = Math.max(leg.start, -16);
        const last = Math.min(leg.stop, course.beats + 150);
        if (last <= first) return;
        const way = (beat) => lay.path(beat);
        // The forests: every place the woods say so has its tree, near ones one by one, those up the slopes a card of many.
        const step = phone ? 8.4 : 6.6;
        for (let s = first * BEAT; s < last * BEAT; s += step) {
            const beat0 = s / BEAT;
            const farOff = Math.max(0, beat0 - course.beats - 40) / 60;
            for (let x0 = -210; x0 <= 210; x0 += step) {
                const x = x0 + (roll() - 0.5) * step * 0.95 + way(beat0);
                const beat = beat0 + ((roll() - 0.5) * step * 0.95) / BEAT;
                const side = Math.abs(x - way(beat));
                const mass = side > 104 || farOff > 0.35;
                if (mass && roll() > 0.46) continue;
                if (side < 16) continue;
                const v = lay.wood(x, beat);
                if (v < 0.24 + roll() * 0.3) continue;
                if (lay.shore(x, beat) < 2.6 || clear(x, beat, 2)) continue;
                const up = lay.height(x, beat) - lay.now(beat).floor;
                const conifer = forest.fir ? roll() < forest.fir : roll() < 0.22 + up * 0.022 + lay.noise(x * 0.03, beat * 0.1 + 9) * 0.5;
                const golden = conifer && !mass && forest.larch && roll() < forest.larch * 2;
                const blooms = !conifer && forest.bloom && roll() < forest.bloom;
                const kind = mass ? (conifer ? 'firs' : 'copse') : golden ? 'larch' : conifer ? (roll() < 0.12 ? 'scots' : 'pine') : blooms ? 'blossom' : roll() < 0.1 ? 'birch' : 'round';
                const size = mass ? 9.5 : conifer ? 7.4 : 5.8;
                if (side < 21 && !room(x, beat, size * 1.1)) continue;
                const petals = pigments.leaves.blossom;
                add(kind, x, beat, size, roll, blooms && mass ? petals[Math.floor(roll() * petals.length)] : null, true);
            }
        }
        // At the meadow's edge, trees with room to have grown as they liked: the first things you see, and never in the way.
        if (leg.high) {
            const near = leg.start < 1 ? -1.5 : first + 3;
            const hand = leg.side;
            for (const [kind, dx, on, size] of [['round', 17, 3.6, 10.5], ['round', 25, 5.4, 8.5], ['birch', -18, 5.2, 9.5], ['birch', -21.5, 6, 8], ['scots', -27, 4, 11], ['round', 34, 6.6, 9]]) {
                const beat = near + on;
                const x = way(beat) + hand * dx;
                if (beat < last - 1 && lay.shore(x, beat) > 1.5 && lay.face(x, beat) < 0.05) add(winter ? 'pine' : forest.bloom && kind === 'round' ? 'blossom' : kind, x, beat, size, roll);
            }
        }
        // And each place's own, standing about in the open: along the water, in twos and threes, or alone with room to grow.
        const length = ((last - first) * BEAT) / 100;
        for (const [kind, dense, near, far, size] of leg.trees) {
            const count = Math.round(dense * length * (phone ? 0.7 : 1) * (kind === 'pine' || kind === 'round' ? 0.5 : 1));
            let from = null;
            for (let i = 0, tries = 0; i < count && tries < count * 8; tries++) {
                let beat = first + roll() * (last - first);
                const side = roll() < 0.5 ? -1 : 1;
                let x = kind === 'reed' ? lay.riverAt(beat) + side * (lay.now(beat).river + 0.6 + roll() * 3.4) : way(beat) + side * (near + roll() ** 1.4 * (far - near));
                if (from && roll() < 0.6 && kind !== 'reed') [x, beat] = [from[0] + (roll() - 0.5) * size * 2.6, from[1] + ((roll() - 0.5) * size * 2.6) / BEAT];
                from = null;
                if (beat < first || beat > last) continue;
                const shore = lay.shore(x, beat);
                if (kind === 'reed' ? shore < -0.4 || shore > 3.4 : shore < 2.2) continue;
                if (clear(x, beat, 1.8) || lay.face(x, beat) > 0.05) continue;
                const away = Math.abs(x - way(beat));
                if (away < (kind === 'bush' || kind === 'reed' ? 6 : 11)) continue;
                if (away < 15 + size * 0.5 && !room(x, beat, size * 1.05)) continue;
                add(kind, x, beat, size, roll);
                from = [x, beat];
                i += 1;
            }
        }
        // The high meadow's own grass and flowers, standing up where you pass close over them.
        if (leg.high && m0.flowers > 0.2 && !winter) {
            const n = Math.round((last - first) * (phone ? 55 : 125));
            // In masses, each of one kind and one color, biggest in its middle, with open grass between them.
            let mass = null;
            for (let i = 0; i < n; i++) {
                if (!mass || mass.left-- <= 0) {
                    const beat = first + roll() * (last - first);
                    mass = { beat, x: way(beat) + (roll() - 0.5) * 2 * (3 + 27 * roll()), left: 8 + Math.floor(roll() * 12), wide: 1.3 + 2.2 * roll(), kind: roll() < 0.72 ? 'flora' : 'tuft' };
                }
                const [u, v] = [roll() + roll() - 1, roll() + roll() - 1];
                const beat = mass.beat + (v * mass.wide * 1.5) / BEAT;
                const x = mass.x + u * mass.wide;
                if (lay.shore(x, beat) < 0.8 || clear(x, beat, 0.5) || lay.face(x, beat) > 0.02 || lay.floorAt(x, beat + 1.1) < lay.floorAt(x, beat) - 0.3) continue;
                const drift = lay.noise(mass.x * 0.09, mass.beat * 0.32);
                const big = (0.5 + 0.75 * (1 - Math.min(1, Math.hypot(u, v)))) * (Math.abs(x - way(beat)) < 4 ? 0.7 : 1);
                add(mass.kind, x, beat, big * (0.85 + 0.3 * roll()), roll, drift > 0.35 ? flowers[1] : drift > 0.1 ? flowers[0] : null);
            }
        }
    }

    function hedge(leg, roll) {
        const n = Math.round(leg.numbers.fields * Math.min(70, leg.stop - leg.start) * (phone ? 9 : 16));
        for (let i = 0, tries = 0; i < n && tries < n * 14; tries++) {
            const beat = leg.start + roll() * (leg.stop - leg.start);
            const x = lay.path(beat) + (roll() * 2 - 1) * 90;
            if (!hedgeAt(x, -beat * BEAT) || lay.shore(x, beat) < 3 || clear(x, beat, 1.2) || lay.wood(x, beat) > 0.3) continue;
            i += 1;
            const tree = roll() < 0.16;
            if (Math.abs(x - lay.path(beat)) < 15) continue;
            add(tree ? 'round' : 'bush', x, beat, tree ? 4.8 : 1.6, roll);
        }
    }

    function build() {
        const sheet = { value: pressTrees(bake, phone ? 224 : 400) };
        const trees = keep(treeMaterial(U, sheet, pigments));
        const shade = keep(shadowMaterial(U, sheet));
        const card = keep(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0));
        const pieces = [];
        const stretch = phone ? 26 : 18;
        list.sort((a, b) => a.beat - b.beat);
        for (let i = 0; i < list.length;) {
            const from = list[i].beat;
            let j = i;
            while (j < list.length && list[j].beat < from + stretch) j += 1;
            const some = list.slice(i, j);
            const geometry = keep(new THREE.InstancedBufferGeometry());
            geometry.setAttribute('position', card.attributes.position);
            geometry.setAttribute('uv', card.attributes.uv);
            geometry.setIndex(card.index);
            const fill = (name, size, pick) => geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(some.flatMap(pick)), size));
            fill('aAt', 3, (t) => [t.x, t.y, -t.beat * BEAT]);
            fill('aSize', 3, (t) => [t.w, t.h, t.cell]);
            fill('aTint', 3, (t) => [t.r, t.g, t.b]);
            fill('aLean', 2, (t) => [t.lx, t.lz]);
            fill('aWalls', 1, (t) => t.risen ?? lay.walls(t.x, t.beat));
            geometry.instanceCount = some.length;
            const mesh = new THREE.Mesh(geometry, trees);
            const shadow = new THREE.Mesh(geometry, shade);
            mesh.renderOrder = -4.5;
            shadow.renderOrder = -2;
            for (const m of [mesh, shadow]) {
                m.frustumCulled = false;
                scene.add(m);
            }
            pieces.push({ mesh, shadow, from, to: list[j - 1].beat, seen: 172, shade: 80 });
            i = j;
        }
        return pieces;
    }
    /** Whether any tree does (`hides`), for what comes down once they're planted. */
    const between = (eye, x, y, z, r) => list.some((tree) => hides(tree, { eye, x, y, z, r }, BEAT));
    /** No tree is there that would stand before something great when it comes: `sights`, `{ eye, x, y, z, r }` each, as `between` has them. Asked before they're built. */
    function open(sights) {
        const [from, to] = [Math.min(...sights.map(({ eye }) => -eye.z / BEAT)), Math.max(...sights.map(({ z }) => -z / BEAT)) + 1]; // most of them are nowhere near
        const kept = list.filter((tree) => tree.beat < from || tree.beat > to || !sights.some((sight) => hides(tree, sight, BEAT)));
        list.splice(0, list.length, ...kept);
    }
    /** Whether any is drawn over the plane where it would lie (`covers`), and none left that is. */
    function over(sight) {
        const [from, to] = [-sight.eye.z / BEAT, -Math.min(...sight.points.map(([, , z]) => z)) / BEAT]; // all the others stand behind one or the other
        return list.some((tree) => tree.beat > from && tree.beat < to && covers(tree, sight, BEAT));
    }
    const uncover = (sight) => void list.splice(0, list.length, ...list.filter((tree) => !covers(tree, sight, BEAT)));
    return { add, sow, hedge, build, between, open, over, uncover, count: () => list.length };
}
