// A humpback (docs/fly-worlds-plan.md): a long body that bends as one, white under, with great pale arms and a broad tail. Unit length nose to
// tail. Two clips, played once through and not round: the breach, and rolling at the surface to breathe.

import { clamp, ease, mix, Shape } from './rig.js';

const BODY = [[-0.5, 0.012, 0.014], [-0.42, 0.024, 0.02], [-0.32, 0.045, 0.036], [-0.18, 0.082, 0.072], [-0.02, 0.112, 0.102], [0.14, 0.122, 0.112], [0.27, 0.108, 0.1], [0.38, 0.078, 0.082], [0.46, 0.046, 0.058], [0.5, 0.016, 0.026]];

export function whale({ bend, arms, tail }) {
    const shape = new Shape();
    // The body laid along an arc of its own length.
    const at = (f) => {
        const a = f * bend;
        const x = Math.abs(bend) < 0.01 ? f : Math.sin(a) / bend;
        const y = Math.abs(bend) < 0.01 ? 0 : (Math.cos(a) - 1) / bend;
        return [x, y, -a];
    };
    shape.tube(BODY.map(([f, up, across]) => {
        const [x, y] = at(f);
        return [x, y - 0.012, up, across, 0, 0, f > -0.25 ? 1.95 : 0.3];
    }), 12);
    const put = (f, up, side, paint) => { const [x, y, a] = at(f); return [x - Math.sin(a) * up, y + Math.cos(a) * up, side, paint]; };
    // The low fin on its back.
    shape.sheet([[put(-0.12, 0.085, -0.006, 0), put(-0.21, 0.06, -0.006, 0)], [put(-0.185, 0.128, 0, 0.2), put(-0.215, 0.095, 0, 0.2)]]);
    for (const s of [-1, 1]) {
        // Arms a third of its length, knuckled and pale.
        const rows = [];
        for (let i = 0; i <= 4; i++) {
            const k = i / 4;
            const wide = 0.05 * (1 - 0.72 * k ** 2);
            const out = 0.08 + 0.29 * k * Math.cos(arms * 0.6);
            const up = -0.045 + 0.29 * k * Math.sin(arms) * 0.8;
            const f = 0.2 - 0.13 * k + 0.02 * Math.sin(k * 9);
            rows.push([put(f + wide, up, s * out, 1.1 + 0.8 * k), put(f, up - 0.008, s * out, 1.5), put(f - wide, up - 0.004, s * out, 1.1 + 0.8 * k)]);
        }
        shape.sheet(rows);
        // Half its tail.
        const [tx, ty, ta] = at(-0.485);
        const fan = [[0, 0.03, -0.03], [0.07, 0.02, -0.055], [0.14, -0.02, -0.07], [0.2, -0.075, -0.085]];
        shape.sheet(fan.map(([out, lead, trail]) => [lead, (lead + trail) / 2, trail].map((d, c) => {
            const t = ta + tail;
            return [tx + Math.cos(t) * d, ty + Math.sin(t) * d - out * out * 0.35, s * out, c === 1 ? 0.15 : 0.45];
        })));
    }
    return shape;
}

export const whaleClips = () => [
    (u) => whale({ bend: mix(-0.35, 1.15, ease((u - 0.1) / 0.75)), arms: 0.15 + 1.05 * ease((u - 0.12) / 0.4) - 0.7 * ease((u - 0.62) / 0.3), tail: 0.5 * Math.sin(clamp(u) * 5) }),
    (u) => whale({ bend: 0.9 + 0.5 * Math.sin(u * Math.PI), arms: -0.3, tail: -0.35 * Math.cos(u * Math.PI * 2) }),
];
