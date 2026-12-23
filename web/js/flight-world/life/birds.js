// Birds with a real wing in them (docs/fly-worlds-plan.md): shoulder, wrist and hand each a moment behind the last, spread on the way down
// and folded on the way up, the body answering. White geese with dark-tipped wings, gulls, and a heron that rows the air.

import { clamp, ease, mix, Shape, TAU } from './rig.js';

const GOOSE = {
    body: [[-0.56, 0.05, 0.012, 0.09], [-0.42, 0.03, 0.055, 0.1], [-0.2, 0, 0.125, 0.125], [0.05, -0.02, 0.155, 0.145], [0.24, 0, 0.12, 0.115], [0.36, 0.03, 0.06, 0.06]],
    neck: 0.46, thick: 0.045, head: 0.055, bill: 0.1, span: 1.02, chord: 0.33, sweep: 0.12, tip: 1, up: 0.62, legs: 0,
};
const GULL = { ...GOOSE, body: [[-0.5, 0.03, 0.012, 0.1], [-0.36, 0.02, 0.045, 0.085], [-0.12, 0, 0.1, 0.1], [0.1, 0, 0.11, 0.105], [0.26, 0.02, 0.08, 0.08], [0.34, 0.03, 0.05, 0.05]], neck: 0.12, thick: 0.06, head: 0.06, bill: 0.09, span: 1.2, chord: 0.24, sweep: 0.2, up: 0.5 };
const HERON = { ...GOOSE, neck: 0.3, thick: 0.035, head: 0.045, bill: 0.2, span: 1.25, chord: 0.42, sweep: 0.05, tip: 0.8, up: 0.55, legs: 0.62 };
export const BIRDS = { goose: GOOSE, gull: GULL, heron: HERON };

/** One moment: `beat` how much it is beating its wings (0 gliding), `fold` wings laid along its back, `swim` its neck up. */
export function bird(spec, ph, { beat = 1, fold = 0, swim = 0 }) {
    const shape = new Shape();
    // Down in the first half and a little more, up quicker with the hand trailing.
    const t = ph < 0.56 ? (ph / 0.56) * 0.5 : 0.5 + ((ph - 0.56) / 0.44) * 0.5;
    const arm = (late) => Math.cos(TAU * (t - late));
    const rising = Math.max(0, -Math.sin(TAU * (t - 0.04))) ** 0.8 * beat; // on the way up
    const bob = -arm(0.02) * 0.035 * beat;
    const lift = (f) => bob + f * 0.05 * beat * Math.sin(TAU * t);
    shape.tube(spec.body.map(([f, y, up, across], i) => [f, y + lift(f), up, across, 0, i ? 0 : 0.2]), 8);
    // The neck: stretched out ahead in the air, carried in a curve on the water.
    const [nf, ny] = [spec.body.at(-1)[0] - 0.05, spec.body.at(-1)[1] + 0.01];
    const necks = [];
    let [f, y] = [nf, ny + lift(nf)];
    for (let i = 0; i <= 5; i++) {
        const k = i / 5;
        necks.push([f, y, spec.thick * (1.35 - 0.4 * k), spec.thick * (1.35 - 0.4 * k), 0, 0.02]);
        const a = mix(0.1 + 0.08 * k, spec.curl ? spec.curl(k) : mix(1.95, 1.05, k), swim) - bob * 1.4;
        f += (Math.cos(a) * spec.neck) / 5;
        y += (Math.sin(a) * spec.neck) / 5;
    }
    if (spec.curl) necks.push([f, y, spec.thick * 0.95, spec.thick * 0.95, 0, 0.02]); // so long a neck ends in its head
    shape.tube(necks, 6);
    const nose = mix(-0.02, -0.12, swim);
    shape.tube([[f - 0.05, y, 0.03, 0.03], [f, y + 0.012, spec.head, spec.head * 0.88], [f + 0.06, y + 0.006 + nose * 0.06, spec.head * 0.72, spec.head * 0.6, 0, 0.1], [f + 0.075, y + nose * 0.08, 0.028, 0.026, 0, 1.35], [f + 0.075 + spec.bill, y - 0.012 + nose * (0.08 + spec.bill), 0.008, 0.012, 0, 1.35]], 6);
    // Its tail, a fan with a round edge.
    const fan = [-1, -0.62, 0, 0.62, 1];
    shape.sheet([
        fan.map((u) => [-0.4, 0.06 + lift(-0.42), u * 0.05, 0.1]),
        fan.map((u) => [-0.55 + 0.02 * u * u, 0.056 + lift(-0.5), u * 0.115 * (1 - 0.5 * fold), 0.16]),
        fan.map((u) => [-0.7 + 0.13 * u * u, 0.05 + lift(-0.6), u * 0.13 * (1 - 0.5 * fold), 0.25]),
    ]);
    shape.sheet([[[-0.36, -0.05, -0.02, 1.2], [-0.36, -0.05, 0.02, 1.2]], [[-0.36 - spec.legs - 0.04, -0.02 - 0.03 * spec.legs, -0.025, 1.2], [-0.36 - spec.legs - 0.04, -0.02 - 0.03 * spec.legs, 0.025, 1.2]]]);
    // Each wing: five stations from the shoulder to the tip.
    for (const side of [-1, 1]) {
        const rows = [];
        let at = [0.17, 0.085 + lift(0.1), side * 0.075];
        const n = 6;
        for (let i = 0; i <= n; i++) {
            const k = i / n;
            const hand = ease((k - 0.42) / 0.4);
            // How far each part is raised: the hand always behind the arm.
            const raise = mix(0.12 - 0.13 * k, spec.up * arm(0) * (1 - hand) + spec.up * 1.15 * arm(0.13) * hand + 0.1, beat) - rising * hand * 0.85;
            const chord = spec.chord * (1 - 0.18 * k - 0.62 * k ** 4) * (1 - 0.3 * rising * hand);
            // Its trailing edge lags: air pressing on the feathers.
            const twist = beat * 0.1 * Math.sin(TAU * (t - 0.08 * k)) * (0.3 + k);
            const back = [at[0] - chord, at[1] - twist - 0.02, at[2] + side * 0.02];
            const row = [[at[0], at[1], at[2], k > 0.62 ? spec.tip * clamp((k - 0.62) * 4) : 0.0], [mix(at[0], back[0], 0.45), mix(at[1], back[1], 0.35) + 0.028 * (1 - k), at[2], k > 0.62 ? spec.tip * clamp((k - 0.62) * 4) : 0.05], [...back, k > 0.5 ? spec.tip * clamp((k - 0.5) * 3) : 0.22]];
            if (fold > 0) {
                // Laid along its back, tips crossed over the tail.
                const g = [mix(0.16, -0.6, k), 0.1 - 0.02 * k + 0.05 * Math.sin(k * Math.PI), side * (0.1 + 0.035 * Math.sin(k * Math.PI) - 0.09 * k * k)];
                const low = [g[0] - 0.03, g[1] - 0.15 * (1 - k * 0.75), side * (0.145 - 0.1 * k)];
                row.forEach((p, c) => { for (let e = 0; e < 3; e++) p[e] = mix(p[e], mix(g[e], low[e], c / 2), fold); });
            }
            rows.push(row);
            const seg = (spec.span / n) * (1 - 0.34 * rising * hand);
            const sweep = spec.sweep * (k < 0.4 ? -0.9 : 1.6) + rising * hand * 1.1;
            at = [at[0] - seg * Math.sin(sweep) * 0.8, at[1] + seg * Math.sin(raise), at[2] + side * seg * Math.cos(raise) * Math.cos(sweep * 0.8)];
        }
        shape.sheet(rows);
    }
    return shape;
}
export const FLAP = 0;
export const GLIDE = 1;
export const SWIM = 2;
export const birdClips = (kind) => {
    const spec = BIRDS[kind];
    return [(ph) => bird(spec, ph, {}), (ph) => bird(spec, ph, { beat: 0.06 }), (ph) => bird(spec, ph, { beat: 0, fold: 1, swim: 0.92 + 0.08 * Math.sin(ph * TAU) })];
};
