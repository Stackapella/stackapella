// The animals, each a skeleton with its own proportions and its own way of going (docs/fly-worlds-plan.md): horses at a canter, sheep and deer that
// graze, look up and run. Sizes are in the animal's own height at the shoulder. A stride's `reach` is how far a planted
// foot travels under the body, so an animal moved `reach / duty` of its size a stride never skates.

import { clamp, ease, joint, mix, Shape, TAU, turned } from './rig.js';

const HORSE = {
    body: [[-0.52, 0.83, 0.04, 0.04], [-0.47, 0.82, 0.14, 0.11], [-0.35, 0.805, 0.2, 0.155], [-0.17, 0.79, 0.165, 0.14], [0.04, 0.755, 0.19, 0.155], [0.2, 0.75, 0.222, 0.15], [0.33, 0.775, 0.18, 0.12], [0.41, 0.8, 0.07, 0.06]],
    neck: { root: [0.26, 0.85], long: 0.48, run: 0.62, up: 1.02, down: -1.02, thick: [[0.19, 0.095], [0.13, 0.068], [0.1, 0.054], [0.078, 0.048]] },
    head: { long: 0.3, run: -0.62, up: -0.75, down: -1.25, thick: [[0.07, 0.05], [0.088, 0.058], [0.062, 0.042], [0.046, 0.036], [0.03, 0.028]] },
    fore: { root: [0.27, 0.62], bones: [0.3, 0.215], pastern: 0.12, wide: 0.085, thick: [0.085, 0.056, 0.038, 0.025, 0.029, 0.023, 0.037] },
    hind: { hip: [-0.34, 0.8], thigh: 0.245, bones: [0.295, 0.265], pastern: 0.115, wide: 0.09, thick: [0.125, 0.07, 0.042, 0.029, 0.031, 0.024, 0.037] },
    ears: 0.085, mane: 1, tail: 'long', duty: 0.31, reach: 0.86, lift: [0.24, 0.17], step: [0, 0.15, 0.36, 0.52],
};
const DEER = {
    ...HORSE,
    body: [[-0.44, 0.88, 0.03, 0.03], [-0.41, 0.86, 0.1, 0.08], [-0.31, 0.84, 0.145, 0.11], [-0.13, 0.81, 0.13, 0.105], [0.06, 0.8, 0.145, 0.11], [0.2, 0.81, 0.155, 0.1], [0.3, 0.83, 0.115, 0.075], [0.35, 0.84, 0.05, 0.04]],
    neck: { root: [0.23, 0.88], long: 0.44, run: 0.88, up: 1.22, down: -1.08, thick: [[0.11, 0.065], [0.08, 0.048], [0.062, 0.04], [0.054, 0.038]] },
    head: { long: 0.22, run: -0.35, up: -0.35, down: -1.15, thick: [[0.05, 0.042], [0.06, 0.046], [0.042, 0.032], [0.028, 0.024], [0.016, 0.016]] },
    fore: { root: [0.22, 0.7], bones: [0.33, 0.255], pastern: 0.11, wide: 0.055, thick: [0.055, 0.034, 0.023, 0.016, 0.018, 0.015, 0.02] },
    hind: { hip: [-0.29, 0.84], thigh: 0.23, bones: [0.32, 0.3], pastern: 0.11, wide: 0.06, thick: [0.095, 0.05, 0.028, 0.018, 0.02, 0.016, 0.02] },
    ears: 0.12, mane: 0, tail: 'scut', duty: 0.24, reach: 0.95, lift: [0.3, 0.24], step: [0, 0.07, 0.46, 0.56], antlers: true,
};
const SHEEP = {
    ...HORSE,
    body: [[-0.62, 0.72, 0.07, 0.07], [-0.55, 0.7, 0.24, 0.22], [-0.36, 0.69, 0.32, 0.3], [-0.1, 0.68, 0.335, 0.32], [0.14, 0.68, 0.33, 0.315], [0.34, 0.7, 0.29, 0.26], [0.46, 0.73, 0.19, 0.16], [0.52, 0.75, 0.07, 0.07]],
    neck: { root: [0.4, 0.8], long: 0.26, run: 0.5, up: 0.78, down: -0.95, thick: [[0.19, 0.15], [0.15, 0.115], [0.115, 0.09], [0.1, 0.08]] },
    head: { long: 0.29, run: -0.5, up: -0.5, down: -1.1, thick: [[0.09, 0.075], [0.105, 0.085], [0.08, 0.06], [0.058, 0.048], [0.034, 0.034]], paint: 1 },
    fore: { root: [0.28, 0.46], bones: [0.2, 0.17], pastern: 0.09, wide: 0.13, thick: [0.075, 0.05, 0.038, 0.032, 0.034, 0.03, 0.04], paint: 1 },
    hind: { hip: [-0.36, 0.62], thigh: 0.17, bones: [0.21, 0.2], pastern: 0.085, wide: 0.14, thick: [0.13, 0.07, 0.044, 0.034, 0.036, 0.03, 0.04], paint: 1 },
    ears: 0.1, mane: 0, tail: 'stub', duty: 0.34, reach: 0.55, lift: [0.13, 0.11], step: [0, 0.14, 0.4, 0.54],
};
// All shoulder: a hump over the forelegs, the head carried low before it, small quarters behind. Coarse, for they come by the score.
const BISON = {
    ...HORSE, coarse: true, cape: true,
    body: [[-0.6, 0.62, 0.04, 0.04], [-0.55, 0.62, 0.16, 0.13], [-0.4, 0.64, 0.215, 0.175], [-0.14, 0.68, 0.25, 0.2], [0.1, 0.75, 0.325, 0.225], [0.27, 0.78, 0.35, 0.225], [0.42, 0.7, 0.28, 0.19], [0.52, 0.64, 0.12, 0.1]],
    neck: { root: [0.4, 0.64], long: 0.2, run: -0.35, up: 0.0, down: -0.95, thick: [[0.24, 0.17], [0.225, 0.165], [0.2, 0.15], [0.16, 0.13]] },
    head: { long: 0.3, run: -1.0, up: -0.75, down: -1.3, thick: [[0.13, 0.12], [0.15, 0.13], [0.125, 0.095], [0.085, 0.07], [0.055, 0.055]], paint: 1 },
    fore: { root: [0.26, 0.44], bones: [0.21, 0.17], pastern: 0.08, wide: 0.12, thick: [0.12, 0.085, 0.055, 0.034, 0.036, 0.03, 0.045], paint: 1 },
    hind: { hip: [-0.4, 0.6], thigh: 0.19, bones: [0.215, 0.2], pastern: 0.08, wide: 0.12, thick: [0.16, 0.09, 0.05, 0.034, 0.036, 0.03, 0.045] },
    ears: 0.05, mane: 0, tail: 'stub', duty: 0.34, reach: 0.74, lift: [0.15, 0.13], step: [0, 0.13, 0.42, 0.56], horns: true,
};
export const BEASTS = { horse: HORSE, deer: DEER, sheep: SHEEP, bison: BISON };
/** How far a beast goes in one stride, in its own heights. */
export const strideOf = (kind) => BEASTS[kind].reach / BEASTS[kind].duty;

/** Where a hoof is at `ph` of its own step: down and going back under the body, then up, folded and reaching forward. */
function hoof(ph, spec, hind, reach) {
    const p = ph - Math.floor(ph);
    const { duty, lift } = spec;
    if (p < duty) {
        const t = p / duty;
        return { f: reach * (0.5 - t), y: 0, fold: -0.25 + 0.55 * t, down: Math.sin(t * Math.PI) };
    }
    const t = (p - duty) / (1 - duty);
    // Off the ground it trails, folds, swings through and opens out to land.
    const e = t - Math.sin(t * TAU) * 0.085;
    const s = mix(e, ease(e), 0.55);
    const up = hind ? Math.sin(Math.PI * t ** 0.8) ** 1.25 : Math.sin(Math.PI * t ** 0.92) ** 1.15;
    return { f: reach * (-0.5 + s), y: lift[hind ? 1 : 0] * up, fold: 0.3 + 1.75 * Math.sin(Math.PI * Math.min(1, t * 1.12) ** 0.75) * (1 - t * 0.55) - 0.55 * t, down: 0 };
}

/**
 * One moment of an animal. `gait` 1 is the run, 0 standing; `head` where its head is: 0 as it runs, 1 up and looking, -1 down
 * in the grass; `stir` small life while it stands.
 */
export function beast(spec, ph, { gait = 1, head = 0, chew = 0, look = 0 }) {
    const shape = new Shape();
    const { body, neck, fore, hind, step } = spec;
    const swing = (k, o) => Math.cos(TAU * (ph * k - o));
    // The body rocks over its feet: forehand up as the hinds land, down as it rolls over the fores, highest with all four off the ground.
    const pitch = gait * (0.105 * swing(1, 0.04) + 0.015 * swing(2, 0.1));
    const rise = gait * (0.04 * swing(1, 0.9) + 0.012 * swing(2, 0.85) + 0.005);
    const gather = gait * swing(1, 0.96); // 1 folded up in the air, -1 stretched
    const centre = [-0.04, 0.74];
    const place = (p) => { const [f, y] = turned(p, pitch, centre); return [f, y + rise]; };
    const spine = body.map(([f, y, up, across]) => {
        const back = clamp((-f - 0.05) / 0.4);
        const front = clamp((f - 0.02) / 0.35);
        const breath = gait ? 0 : 0.012 * Math.sin(ph * TAU * 2);
        const [pf, py] = place([f + gather * (0.045 * back - 0.02 * front), y - gather * 0.045 * back ** 1.5]);
        return [pf, py, up * (1 + breath), across * (1 + breath), 0, spec.cape ? ease((f - 0.0) / 0.22) * 0.9 : 0];
    });
    const sides = spec.coarse ? [7, 5, 3] : [10, 8, 6];
    shape.tube(spine, sides[0]);

    // The neck and head carry the balance: reaching forward as the forehand lands, drawn up and back as it rises.
    const [rf, ry] = place(neck.root);
    const nod = gait * (0.13 * swing(1, 0.02) + 0.02 * swing(2, 0.2));
    const aim = head >= 0 ? mix(neck.run + nod, neck.up, head) : mix(neck.run + nod, neck.down, -head);
    const long = neck.long * (1 - gait * 0.05 * swing(1, 0.05)) * (head < 0 && spec !== SHEEP ? 1 - head * 0.2 : 1); // it stretches down to graze
    const curve = head < 0 ? 0.25 * head : 0.16;
    const necks = neck.thick.map(([up, across], i) => {
        const t = i / (neck.thick.length - 1);
        const a = aim + pitch * 0.4 + curve * (0.5 - t);
        const bow = Math.sin(t * Math.PI) * (head < 0 ? 0.035 : -0.018);
        return [rf + Math.cos(a) * long * t - Math.sin(a) * bow, ry + Math.sin(a) * long * t + Math.cos(a) * bow, up, across, look * 0.1 * t * t, spec === SHEEP ? 0.0 : spec.cape ? 1 : 0.02 * i];
    });
    const crown = shape.paint.length; // from here on it's the neck, the head and the ears
    shape.tube(necks, sides[1]);
    const [pf, py] = necks.at(-1);
    const hs = spec.head;
    const drop = (head >= 0 ? mix(hs.run - nod * 0.7, hs.up, head) : mix(hs.run - nod * 0.7, hs.down, -head)) + chew * 0.05 * Math.sin(ph * TAU * 4);
    const dir = [Math.cos(drop), Math.sin(drop)];
    const paint = hs.paint ?? 0;
    shape.tube(hs.thick.map(([up, across], i) => {
        const t = [-0.12, 0.2, 0.55, 0.86, 1.02][i];
        return [pf + dir[0] * hs.long * t, py + dir[1] * hs.long * t - 0.01, up, across, look * (0.1 + 0.16 * Math.max(0, t)), paint || (i > 2 ? 0.55 : 0.05)];
    }), sides[1]);
    // Its eye, dark and set well back; and the dark of the nostril.
    if (!spec.coarse) for (const s of [-1, 1]) for (const [t, up, size, wide] of [[0.24, 0.022, 0.017, 1], [0.93, 0.004, 0.009, 1.02]]) {
        const k = t < 0.5 ? 1 : 3;
        const c = [pf + dir[0] * hs.long * t - dir[1] * up, py + dir[1] * hs.long * t + dir[0] * up - 0.01];
        const out = s * hs.thick[k][1] * wide + look * (0.1 + 0.16 * t);
        shape.sheet([[[c[0] - size, c[1] - size * 0.7, out, 1], [c[0] + size, c[1] - size * 0.7, out, 1]], [[c[0] - size, c[1] + size, out * 0.98, 1], [c[0] + size, c[1] + size, out * 0.98, 1]]]);
    }
    const prick = gait * -0.5 + head * 0.1;
    for (const s of [-1, 1]) {
        const w = hs.thick[0][1];
        const base = [pf - dir[1] * 0.045 + dir[0] * 0.01, py + dir[0] * 0.045 + dir[1] * 0.01];
        const out = spec.antlers || spec === SHEEP ? 0.75 : 0.25;
        const tip = [base[0] + (prick - 0.1) * spec.ears, base[1] + spec.ears * (spec === SHEEP ? 0.2 : 0.95)];
        shape.sheet([[[base[0] + 0.02, base[1], s * w * 0.5 + look * 0.1, paint || 0.2], [base[0] - 0.025, base[1], s * w * 0.95 + look * 0.1, paint || 0.2]], [[tip[0], tip[1], s * (w * 0.7 + out * spec.ears) + look * 0.1, paint || 0.5], [tip[0] - 0.008, tip[1], s * (w * 0.7 + out * spec.ears) + look * 0.1, paint || 0.5]]]);
        // A bison's horns: out, and turned up.
        if (spec.horns) shape.sheet([[[base[0], base[1], s * w * 0.7, 1.5], [base[0] + 0.05, base[1], s * w * 0.7, 1.5]], [[base[0], base[1] + 0.02, s * (w + 0.06), 1.5], [base[0] + 0.035, base[1] + 0.02, s * (w + 0.06), 1.5]], [[base[0] + 0.01, base[1] + 0.12, s * (w + 0.075), 1.7], [base[0] + 0.015, base[1] + 0.12, s * (w + 0.075), 1.7]]]);
        // A stag's antlers: a beam that sweeps back and up, with tines.
        if (spec.antlers) for (const [from, to, thin] of [[[0, 0, 0], [-0.1, 0.16, 0.1], 0.012], [[-0.1, 0.16, 0.1], [-0.03, 0.33, 0.17], 0.01], [[-0.03, 0.05, 0.03], [0.09, 0.13, 0.07], 0.008], [[-0.1, 0.16, 0.1], [0.05, 0.22, 0.15], 0.008], [[-0.07, 0.24, 0.135], [-0.17, 0.32, 0.13], 0.008]]) {
            const put = ([a, b, c], k) => [[base[0] + a - k, base[1] + b, s * (w * 0.4 + c) + look * 0.1, 1.55], [base[0] + a + k, base[1] + b, s * (w * 0.4 + c) + look * 0.1, 1.55]];
            shape.sheet([put(from, thin), put(to, thin * 0.5)]);
        }
    }

    shape.crown = { from: crown, to: shape.paint.length, root: [rf, ry], at: [pf, py], dir }; // for whoever turns its head, or gives it a crown (wonders/rare-guests-land.js)

    // The legs: each hoof reaches for its place on the ground, the joints find themselves.
    const stand = [[-0.13, 0], [-0.05, 0], [-0.015, 0], [0.045, 0]]; // one hind leg set back, the way they rest
    const legs = [[hind, true, -1, step[0]], [hind, true, 1, step[1]], [fore, false, -1, step[2]], [fore, false, 1, step[3]]];
    legs.forEach(([leg, isHind, side, land], i) => {
        const root0 = isHind ? leg.hip : leg.root;
        const root = place([root0[0] + (isHind ? gather * 0.03 : 0), root0[1]]);
        const h = hoof(ph - land, spec, isHind, spec.reach);
        const under = isHind ? root0[0] + 0.02 : root0[0] - 0.01;
        const f = under + (gait ? h.f + (isHind ? 0.05 : 0.02) : stand[i][0]);
        const y = gait ? h.y : 0;
        const fold = gait ? h.fold : -0.12;
        const sink = gait ? h.down * 0.032 : 0.006; // the fetlock gives under the weight
        // From toe to fetlock: up and back when it bears, folded behind when it swings.
        const p = leg.pastern;
        const lean = Math.PI / 2 + 0.52 - fold * 1.15 + sink * 4;
        const fetlock = [f + Math.cos(lean) * p, y + 0.012 + Math.sin(lean) * p - sink];
        const wide = side * leg.wide * (gait ? 0.72 + 0.28 * Math.min(1, h.y * 4) : 1);
        const dark = leg.paint ?? 0;
        const tones = dark ? [0.1, 1, 1, 1, 1, 1, 1] : [0, 0.05, 0.45, 0.8, 0.85, 0.9, 1];
        let chain;
        if (isHind) {
            // The thigh swings with the hoof, then stifle, hock, fetlock.
            const a = -Math.PI / 2 + 0.42 + clamp((fetlock[0] - root[0]) * 0.75, -0.5, 0.62) + y * 1.1;
            const stifle = [root[0] + Math.cos(a) * leg.thigh, root[1] + Math.sin(a) * leg.thigh];
            const { knee, end } = joint(stifle, fetlock, leg.bones[0], leg.bones[1], -1);
            chain = [[root[0], root[1] - 0.03], stifle, knee, end];
        } else {
            const { knee, end } = joint(root, fetlock, leg.bones[0], leg.bones[1], 1);
            chain = [[root[0] - 0.02, root[1] + 0.09], root, knee, end];
        }
        const [a, b, c, d] = chain;
        const toe = [d[0] + (f - fetlock[0]), d[1] + (y + 0.012 - fetlock[1])];
        const [t0, t1, t2, t3, t4, t5, t6] = leg.thick;
        const at = (u, v, t) => [mix(u[0], v[0], t), mix(u[1], v[1], t)];
        const inner = wide * 0.86;
        shape.tube([
            [...a, t0, t0 * 0.6, inner * 0.8, tones[0]],
            [...b, (t0 + t1) * 0.52, t0 * 0.55, inner, tones[0]],
            [...at(b, c, 0.55), t1 * 0.95, t1 * 0.8, wide, tones[1]],
            [...c, t2 * 1.08, t2, wide, tones[2]],
            [...at(c, d, 0.5), t3, t3, wide, tones[3]],
            [...d, t4, t4, wide, tones[4]],
            [...at(d, toe, 0.62), t5, t5, wide, tones[5]],
            [...toe, t6, t6 * 0.9, wide, tones[6]],
        ], sides[2]);
    });

    // Mane and tail follow, a moment late.
    if (spec.mane) {
        const crest = necks.map(([f, y, up], i) => [f - Math.sin(aim) * up * 0.9, y + Math.cos(aim) * up * 0.9, i]);
        const locks = [];
        for (let i = 0; i <= 6; i++) {
            const t = (i / 6) * (crest.length - 1);
            const k = Math.min(crest.length - 2, Math.floor(t));
            const [f, y] = [mix(crest[k][0], crest[k + 1][0], t - k), mix(crest[k][1], crest[k + 1][1], t - k)];
            const fly = gait * (0.11 + 0.045 * Math.sin(TAU * (ph * 1 - 0.3 - i * 0.07)));
            const hang = 0.13 - 0.02 * Math.abs(i - 3);
            locks.push([[f, y, 0.012, 1], [f - fly * 0.55 - 0.03, y + mix(-hang * 0.55, 0.035, gait), 0.045 + 0.01 * gait, 1], [f - fly * 1.25 - 0.035, y + mix(-hang * 1.25, 0.05 + 0.03 * Math.sin(TAU * (ph - i * 0.11)), gait), 0.055, 1]]);
        }
        shape.sheet(locks);
        shape.sheet([[[pf + 0.0, py + 0.07, 0.01, 1], [pf - 0.02, py + 0.09, -0.02, 1]], [[pf + dir[0] * 0.13, py + dir[1] * 0.13 + 0.065, 0.012, 1], [pf + dir[0] * 0.11, py + dir[1] * 0.11 + 0.08, -0.012, 1]]]);
    }
    const [tf, ty] = [spine[0][0], spine[0][1] + 0.02];
    if (spec.tail === 'long') {
        const rows = [];
        for (let i = 0; i <= 7; i++) {
            const t = i / 7;
            const wave = gait * 0.09 * t * Math.sin(TAU * (ph - 0.1 - t * 0.75));
            const f = tf - mix(0.05 + 0.02 * t, 0.62 * t, gait) + (gait ? 0 : 0.02 * Math.sin(ph * TAU) * t);
            const y = ty + mix(0.02 - 0.6 * t, 0.08 * Math.sin(t * 2.4) - 0.24 * t * t, gait) + wave;
            const w = 0.022 + 0.075 * Math.sin(Math.min(1, t * 1.05) * Math.PI * 0.86);
            const hang = (1 - gait) * w * 0.5 * (1 - 0.35 * t); // hanging, it's as thick seen from the side as from behind
            rows.push([[f + hang * 0.5, y + w * 0.5 * gait, -w * 0.7, 1], [f - 0.01 - hang, y + w * 0.6 * gait, 0, 1], [f + hang * 0.5, y - w * 0.8 * gait, w * 0.7, 1]]);
        }
        shape.sheet(rows);
    } else {
        const up = spec.tail === 'scut' ? mix(-0.5, 0.9, gait) : -0.9;
        const l = spec.tail === 'scut' ? 0.13 : 0.15;
        shape.tube([[tf + 0.03, ty, 0.03, 0.03, 0, spec.tail === 'scut' ? 1.6 : 0], [tf - Math.cos(up) * l * 0.5, ty + Math.sin(up) * l * 0.6, 0.032, 0.034, 0, spec.tail === 'scut' ? 2 : 0], [tf - Math.cos(up) * l, ty + Math.sin(up) * l, 0.01, 0.01, 0, spec.tail === 'scut' ? 2 : 0]], 5);
    }
    return shape;
}

export const RUN = 0;
export const GRAZE = 1;
export const LOOK = 2;
/** For a herd that is only ever seen running. */
export const beastClips = (kind) => [(ph) => beast(BEASTS[kind], ph, { gait: 1 })];
/** An animal's clips, in the order above. */
export const clipsOf = (kind) => {
    const spec = BEASTS[kind];
    return [
        (ph) => beast(spec, ph, { gait: 1 }),
        (ph) => beast(spec, ph, { gait: 0, head: -0.97 + 0.03 * Math.sin(ph * TAU), chew: 1, look: 0.35 * Math.sin(ph * TAU) }),
        (ph) => beast(spec, ph, { gait: 0, head: 1, look: 0.7 * Math.sin(ph * TAU) }),
    ];
};
