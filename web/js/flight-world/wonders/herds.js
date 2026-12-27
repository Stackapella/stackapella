// The bison and the dolphins (docs/fly-worlds-plan.md), on the animators' own table (life/rig.js): a skeleton each, baked once, a herd to a
// draw. Bison go at a rolling lope, heads low, a dark cape over the hump; dolphins leap in arcs that keep the beat.

import { beastClips } from '../life/beasts.js';
import { bake, clamp, mix, Shape } from '../life/rig.js';

export const bisonOf = (U, keep, stands = false, way = null) => bake(U, beastClips('bison'), { keep, comes: true, stands, way });

const BODY = [[-0.44, 0.0, 0.014, 0.016], [-0.36, 0.0, 0.032, 0.026], [-0.22, 0.004, 0.066, 0.056], [-0.02, 0.008, 0.096, 0.088], [0.16, 0.006, 0.094, 0.088], [0.29, 0.002, 0.07, 0.068], [0.36, -0.004, 0.045, 0.046], [0.42, -0.02, 0.02, 0.022], [0.49, -0.026, 0.009, 0.012]];

function dolphin(ph) {
    const shape = new Shape();
    // Bent back as it leaves the water, over as it goes in.
    const bend = mix(-0.7, 1.35, clamp(ph * 1.1));
    const at = (f, up = 0) => { const a = f * bend; const x = Math.abs(bend) < 0.01 ? f : Math.sin(a) / bend; const y = Math.abs(bend) < 0.01 ? 0 : (Math.cos(a) - 1) / bend; return [x + Math.sin(a) * up, y + Math.cos(a) * up]; };
    shape.tube(BODY.map(([f, y, up, across]) => [...at(f, y), up, across, 0, 0, f > -0.25 && f < 0.44 ? 1.85 : 0.2]), 8);
    const fin = (f, up, side, paint) => [...at(f, up), side, paint];
    shape.sheet([[fin(0.06, 0.09, 0, 0.2), fin(-0.07, 0.085, 0, 0.2)], [fin(-0.03, 0.17, 0, 0.5), fin(-0.1, 0.12, 0, 0.5)], [fin(-0.1, 0.2, 0, 0.8), fin(-0.115, 0.185, 0, 0.8)]]);
    for (const s of [-1, 1]) {
        shape.sheet([[fin(0.2, -0.05, s * 0.07, 0.4), fin(0.1, -0.055, s * 0.07, 0.4)], [fin(0.09, -0.11, s * 0.17, 0.8), fin(0.05, -0.105, s * 0.17, 0.8)]]);
        const wag = 0.09 * Math.sin(ph * 12);
        shape.sheet([[fin(-0.41, 0.0, 0, 0.4), fin(-0.45, 0.0, 0, 0.4)], [fin(-0.45, wag, s * 0.08, 0.7), fin(-0.5, wag, s * 0.06, 0.7)], [fin(-0.52, wag * 1.4, s * 0.15, 0.9), fin(-0.54, wag * 1.4, s * 0.14, 0.9)]]);
    }
    return shape;
}
export const dolphinOf = (U, keep) => bake(U, [dolphin], { keep });
