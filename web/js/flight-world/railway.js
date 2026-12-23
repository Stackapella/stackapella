// The railway beside the way, built (docs/fly-worlds-plan.md): low arches, a bed with its sleepers and rails between two walls, and the stone front
// of the tunnel it goes into. Where it runs is rails.js's; everything here is set down along that one line, so it all bends together.

import { pigment } from './paint.js';
import { HALF, OVER } from './rails.js';

const PLAIN = 0; // build.js's own
const LENGTH = 2.6; // of one piece of it, along the line
const BACK = 9; // how far its hill's turf is laid back from the tunnel's front

export function layRailway(w, line, { pigments }) {
    const { lay, grow, BEAT } = w;
    const { long, deck, level, at, side } = line;
    const s = w.shapes;
    const top = deck + 0.4;
    const beatOf = (z) => -z / BEAT;
    const P = (u, v, y) => { const [x, z] = at(u, v); return [x, y, z]; };
    const land = (u, v) => { const [x, z] = at(u, v); return lay.height(x, beatOf(z)); };
    const stand = (u, y = 0) => { const [x, z, dx, dz] = at(u); return s.at(x, y, z, Math.atan2(-dz, dx)); };
    const plain = () => s.at(0, 0, 0);
    /** A strip of one shape along the line: `profile` its cut, `[v, y]` point by point; `hue(i)` each piece's color. */
    const sweep = (profile, from, to, hue, gap = 0) => {
        plain();
        const n = Math.max(1, Math.round((to - from) / LENGTH));
        for (let i = 0; i < n; i++) {
            const [a, b] = [from + ((to - from) * i) / n, from + ((to - from) * (i + 1)) / n - gap];
            s.dress(hue(i), PLAIN, 0.4);
            for (let k = 1; k < profile.length; k++) {
                const [[v0, y0], [v1, y1]] = [profile[k - 1], profile[k]];
                s.face([P(a, v0, y0), P(a, v1, y1), P(b, v1, y1), P(b, v0, y0)]);
            }
        }
    };

    // Its arches, wherever there's water or low ground under it; through a cutting it lies on the ground. The stone of its face is pale and what's under an
    // arch is dark, so each reads as an arch from the side; a pier in the water has a cutwater, and is wet and dark at its foot.
    const [stone, shade, under, wet] = [0xe6d7b9, 0xb9a48c, 0x695b66, 0x5d5a60];
    const spans = Math.round(long / 4.4);
    const [span, pier] = [long / spans, 0.9];
    const r = (span - pier) / 2;
    const spring = deck - 0.45 - r * 0.8;
    const yours = -side; // the hand of it that you see
    const waterAt = (u) => lay.water(beatOf(at(u)[1]));
    const airy = Array.from({ length: spans }, (_, i) => Math.min(land((i + 0.5) * span, HALF), land((i + 0.5) * span, -HALF)) < deck - 1);
    const afloat = (u) => { const [x, z] = at(u, yours * HALF); return lay.shore(x, beatOf(z)) < 0.6 && level - waterAt(u) < 0.4; };
    const image = w.imageOf(level, line.from, line.to); // what of it lies in the water
    for (let i = 0; i <= spans; i++) {
        if (!airy[i] && !airy[i - 1]) continue;
        const [u, half, water] = [i * span, pier / 2, waterAt(i * span)];
        const foot = Math.min(water, land(u, HALF), land(u, -HALF)) - 0.8;
        const line2 = water + 0.34 + 0.1 * Math.sin(i * 2.3); // how high it's wet
        stand(u);
        for (const [y0, y1, face, end] of [[foot, Math.max(foot + 0.1, line2), wet, wet], [Math.max(foot + 0.1, line2), deck, stone, under]]) {
            for (const f of [1, -1]) s.dress(face, PLAIN, 0.3).face([[-half, y0, f * HALF], [half, y0, f * HALF], [half, y1, f * HALF], [-half, y1, f * HALF]]);
            for (const f of [1, -1]) s.dress(end, PLAIN, 0.3).face([[f * half, y0, -HALF], [f * half, y0, HALF], [f * half, y1, HALF], [f * half, y1, -HALF]]);
        }
        if (!afloat(u)) continue;
        const [base, tip, top2] = [yours * HALF, yours * (HALF + 0.62), Math.max(line2 + 0.2, spring + 0.1)];
        for (const [y0, y1, a, b] of [[foot, line2, wet, wet], [line2, top2, 0xd8c7a8, shade]]) {
            s.dress(a, PLAIN, 0.3).face([[-half, y0, base], [0, y0, tip], [0, y1, tip], [-half, y1, base]]);
            s.dress(b, PLAIN, 0.3).face([[half, y0, base], [0, y0, tip], [0, y1, tip], [half, y1, base]]);
        }
        s.dress(0xf0e4ca, PLAIN, 0.3).face([[-half, top2, base], [0, top2, tip], [0, top2 + 0.5, base]]).face([[half, top2, base], [0, top2, tip], [0, top2 + 0.5, base]]);
        // Upside down below it.
        const low = 2 * (level - water);
        const [x, z, dx, dz] = at(u);
        const wide = half + 0.3;
        image.at(x, 0, z, Math.atan2(-dz, dx)).dress(0x9a8e8c, PLAIN, 0.5).face([[-wide, water + low, tip], [wide, water + low, tip], [wide, deck + low, base], [-wide, deck + low, base]], 1, 1);
    }
    plain();
    image.at(0, 0, 0);
    airy.forEach((on, i) => {
        if (!on) return;
        const middle = (i + 0.5) * span;
        const [low, water] = [2 * (level - waterAt(middle)), waterAt(middle)];
        const floats = afloat(middle);
        for (let k = 0; k < 6; k++) {
            const arch = (radius) => [k, k + 1].map((j) => { const t = Math.PI * (1 - j / 6); return [middle + Math.cos(t) * radius, spring + Math.sin(t) * radius * 0.8]; });
            const [[u0, y0], [u1, y1]] = arch(r);
            for (const f of [1, -1]) s.dress(stone, PLAIN, 0.3).face([P(u0, f * HALF, y0), P(u1, f * HALF, y1), P(u1, f * HALF, deck), P(u0, f * HALF, deck)]);
            s.dress(under, PLAIN, 0.3).face([P(u0, -HALF, y0), P(u1, -HALF, y1), P(u1, HALF, y1), P(u0, HALF, y0)]);
            // Its ring of cut stones, on the side you see.
            const [[a0, b0], [a1, b1]] = arch(r + 0.3);
            const out2 = yours * (HALF + 0.05);
            s.dress(k % 2 ? 0xf8edd4 : 0xe2d0ae, PLAIN, 0.3).face([P(u0, out2, y0), P(u1, out2, y1), P(a1, out2, Math.min(deck, b1)), P(a0, out2, Math.min(deck, b0))]);
            if (floats) image.dress(0xa89a92, PLAIN, 0.3).face([P(u0, yours * HALF, y0 + low), P(u1, yours * HALF, y1 + low), P(u1, yours * HALF, top + 0.5 + low), P(u0, yours * HALF, top + 0.5 + low)]);
        }
        // And the shade it all lies in, under the arches and a little way out.
        if (!floats) return;
        const [a, b, edge] = [middle - span / 2, middle + span / 2, yours * (HALF + 1.7)];
        image.dress(0x3f4654, PLAIN, 0.9).face([P(a, -yours * HALF, water + low), P(a, edge, water + low), P(b, edge, water + low), P(b, -yours * HALF, water + low)], 1, 1);
    });
    // Over them the bed, a low wall each side in short lengths with a coping, the sleepers and the two rails; all of it runs on into the hills.
    const [first, last] = [-5, long + 0.3];
    const out = HALF + 0.15;
    sweep([[-out, deck - 0.3], [-out, top], [out, top], [out, deck - 0.3]], first, last, () => 0xead9ba);
    for (const f of [1, -1]) {
        const [a, b] = [f * (HALF + 0.11), f * (HALF - 0.15)];
        sweep([[a, top], [a, top + 0.42], [b, top + 0.42], [b, top]], first, long, (i) => [0xd6c4a4, 0xcdb998, 0xdccbae][(i * 5 + (f > 0 ? 1 : 0)) % 3], 0.05);
        sweep([[f * (HALF + 0.18), top + 0.42], [f * (HALF + 0.18), top + 0.52], [f * (HALF - 0.22), top + 0.52], [f * (HALF - 0.22), top + 0.42]], first, long, () => 0xeadcc0);
        const rail = f * 0.98;
        sweep([[rail + side * 0.06, top + 0.32], [rail - side * 0.06, top + 0.32], [rail - side * 0.06, top + 0.2]], first, last, () => 0x5f6478);
    }
    sweep([[-1.45, top + 0.12], [1.45, top + 0.12]], first, last, () => 0xa3978c);
    for (let u = first, i = 0; u < last; u += 0.85, i++) {
        stand(u, top + 0.12).dress(i % 2 ? 0x7a5c4c : 0x8a6a57, PLAIN, 0.4);
        for (const [a, b] of [[[-0.15, 0], [-0.15, 0.08]], [[-0.15, 0.08], [0.15, 0.08]]]) s.face([[a[0], a[1], -1.25], [b[0], b[1], -1.25], [b[0], b[1], 1.25], [a[0], a[1], 1.25]]);
    }

    // The front of its tunnel: blocks of stone round a ring of cut ones, its sides stepping down with the bank, and the dark inside.
    const crown = (v) => top + (Math.abs(v) < 3.4 ? OVER + 0.6 * (1 - Math.abs(v) / 3.4) : OVER - (Math.abs(v) - 3.4) * 1.35);
    const [inner, outer] = [2.05, 2.75];
    const arc = (radius, v) => (Math.abs(v) >= radius ? top - 1.6 : top + 2.1 + Math.sqrt(radius * radius - v * v));
    const edge = [-7, -5.8, -4.6, -3.4, -2.75, -1.9, -0.95, 0, 0.95, 1.9, 2.75, 3.4, 4.6, 5.8, 7];
    stand(long);
    const across = (list, u) => list.map(([v, y]) => [u, y, v]);
    for (let i = 1; i < edge.length; i++) {
        const [a, b] = [edge[i - 1], edge[i]];
        const [low, high] = [[a, b].map((v) => (Math.min(Math.abs(a), Math.abs(b)) >= outer ? top - 1.6 : arc(outer - 0.02, v))), [crown(a), crown(b)]];
        const rows = Math.max(1, Math.round((Math.max(...high) - Math.min(...low)) / 1.3));
        for (let k = 0; k < rows; k++) {
            const y = (j, t) => low[j] + (high[j] - low[j]) * t;
            const [t0, t1] = [k / rows, (k + 1) / rows];
            s.dress([0xc6b28e, 0xb8a481, 0xd2bf9c, 0xbfab88][(i * 3 + k * 5) % 4], PLAIN, 0.3).face(across([[a, y(0, t0)], [b, y(1, t0)], [b, y(1, t1)], [a, y(0, t1)]], 0));
        }
        // Its coping.
        s.dress(0xeadcc0, PLAIN, 0.4).face(across([[a, high[0] - 0.05], [b, high[1] - 0.05], [b, high[1] + 0.26], [a, high[0] + 0.26]], -0.22));
        s.face([[-0.22, high[0] + 0.26, a], [-0.22, high[1] + 0.26, b], [0.8, high[1] + 0.26, b], [0.8, high[0] + 0.26, a]]);
        s.dress(0xb8a58a, PLAIN, 0.4).face([[-0.22, high[0] - 0.05, a], [-0.22, high[1] - 0.05, b], [0, high[1] - 0.05, b], [0, high[0] - 0.05, a]]);
    }
    const around = (radius, n = 12) => Array.from({ length: n + 3 }, (_, i) => { const a = ((i - 1) / n) * Math.PI; return i === 0 ? [radius, top - 1.6] : i === n + 2 ? [-radius, top - 1.6] : [Math.cos(a) * radius, top + 2.1 + Math.sin(a) * radius]; });
    const [hole, ring] = [around(inner), around(outer)];
    for (let i = 1; i < hole.length - 1; i++) s.dress(0x37323f, PLAIN, 0.3).face(across([hole[0], hole[i], hole[i + 1]], 0.35));
    for (let i = 0; i < hole.length - 1; i++) {
        const [p, q, q2, p2] = [hole[i], hole[i + 1], ring[i + 1], ring[i]];
        s.dress(i % 2 ? 0xf6ead0 : 0xddcaa6, PLAIN, 0.3).face(across([p, p2, q2, q], -0.14));
        s.dress(0xb8a58a, PLAIN, 0.3).face([[-0.14, p2[1], p2[0]], [0, p2[1], p2[0]], [0, q2[1], q2[0]], [-0.14, q2[1], q2[0]]]);
        s.dress(0x6b5f62, PLAIN, 0.3).face([[-0.14, p[1], p[0]], [-0.14, q[1], q[0]], [0.35, q[1], q[0]], [0.35, p[1], p[0]]]);
    }
    // And its hill comes down to it: turf from the front's own edge back to where the slope is the land's.
    const rows = 6;
    const wide = edge.filter((_, i) => i % 2 === 0);
    const turf = (i, v) => {
        const [t, reach] = [i / rows, v * (1 + (0.35 * i) / rows)];
        const u = 0.5 + t * BACK;
        const ground = land(long + u, reach);
        const lie = crown(v) + 0.1 + 0.25 * t * lay.noise(u * 0.7, v * 0.5);
        return P(long + u, reach, i === rows ? ground - 0.7 : Math.max(lie + (ground - lie) * t * t, ground * t + lie * (1 - t)));
    };
    s.dress(pigments.lit, PLAIN, 0.6);
    plain();
    const [sun, shady] = [s.paint.clone().multiplyScalar(0.8), pigment(pigments.shade).multiplyScalar(0.95)];
    for (let i = 0; i < rows; i++) for (let j = 1; j < wide.length; j++) {
        s.paint = sun.clone().lerp(shady, Math.min(1, Math.max(0, 0.6 + 0.8 * lay.noise(i * 0.6 + 20, j * 0.7))));
        s.face([turf(i, wide[j - 1]), turf(i, wide[j]), turf(i + 1, wide[j]), turf(i + 1, wide[j - 1])]);
    }

    // Grass and bushes over the front, and its hills wooded: bare, each was one flat shape behind the train.
    for (let i = 0; i < 13; i++) {
        const [v, back] = [i - 6, 1 + 2.6 * Math.abs(Math.sin(i * 2.4))];
        const [x, z] = at(long + back, v);
        grow.add(i % 4 === 1 ? 'bush' : 'tuft', x, beatOf(z), 0.8 + 0.4 * Math.abs(Math.sin(i * 1.9)), w.roll, null, false, w.roll, false, crown(v) - 0.1);
    }
    for (const [hill, many] of [[line.hills.find((h) => h.beat > line.to), 30], [line.hills[0], 16]]) for (let i = 0; i < many; i++) {
        const [a, d] = [i * 2.4, Math.sqrt((i + 0.5) / many) * hill.r * 0.72];
        const [x, beat] = [hill.x + Math.cos(a) * d, hill.beat + (Math.sin(a) * d) / BEAT];
        if (line.cap(x, -beat * BEAT) < Infinity || w.clear(x, beat, 0.5) || lay.shore(x, beat) < 2) continue;
        const tall = i % 3 !== 1;
        grow.add(tall ? (w.winter ? 'pine' : 'round') : 'bush', x, beat, tall ? 4.4 + 1.3 * Math.sin(i * 1.7) : 1.6 + 0.5 * Math.sin(i * 2.3), w.roll);
    }
    return { side, long };
}
