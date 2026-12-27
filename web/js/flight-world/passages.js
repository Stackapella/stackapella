// What the way goes through, built (docs/fly-worlds-plan.md, "Flying through things"): the great bridge, the arch of rock, the stacks in the sea and
// the avenue, each round the opening passes.js found for it. The gorge and the low stretches are the land's own shape (lay.js). They go into
// their place's own sheet of triangles (build.js), so they cost no draw of their own.

import { LEAN, LEDGES, pourOf, STEPS, surface } from './canyon.js';
import { buildFormation } from './formations.js';
import { sides, under } from './passes.js';
import { pigment } from './paint.js';
import { STEM } from './trees.js';
import { dice } from './worlds.js';

export const AFLOAT = 2; // it bobs on the water
export const ROCK = 5; // build.js paints it in beds and cracks
export const STONE = 6; // and this in courses
/** What `aExtra.w` says of rock: a canyon's wall; the Red Canyon's, in stripes (`aExtra.x` how much turf lies on it); and a rib in it (`aExtra.x` how far from its mouth). */
export const [WALL, STRIPED, RIB] = [0.9, 0.93, 1];
export const SHRUB = -9; // and there, a shrub on one;
export const LEDGE = -20; // or a note's ledge, this less its index (ledges.js)

const mix = (a, b, k) => a + (b - a) * k;
const smooth = (t) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
const tint = (hex, k) => {
    const c = pigment(hex);
    return [c.r * k, c.g * k, c.b * k];
};

let foot = 0; // the level of the water where what's being built stands
/** When each part is painted in, as a height over its foot (build.js washes everything in from its feet up); a bridge has its own order. */
const UP = (x, y) => y - foot;
let laid = UP;
let face = null; // how far each point of a bridge stands before its middle (build.js), so all its depth is painted at one time

/** One smooth-sided patch: `a b c d` its corners as `[x, y, z, nx, ny, nz]`, and `aExtra.x` where that says something of its own; `colors` theirs; `faces` which way it's seen from. */
function patch(s, corners, colors, kind, seed, faces = corners[0].slice(3, 6)) {
    // Wound the way it faces, so its light side is its light side.
    const [p, q, r] = corners;
    const [u, v] = [[q, p], [r, p]].map(([e, o]) => [e[0] - o[0], e[1] - o[1], e[2] - o[2]]);
    const out = (u[1] * v[2] - u[2] * v[1]) * faces[0] + (u[2] * v[0] - u[0] * v[2]) * faces[1] + (u[0] * v[1] - u[1] * v[0]) * faces[2];
    for (const i of out < 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) {
        const [x, y, z, nx, ny, nz] = corners[i];
        s.position.push(x, y, z);
        s.normal.push(nx, ny, nz);
        s.color.push(...colors[i]);
        s.extra.push(face === null ? corners[i][6] ?? x : z - face, seed === RIB ? corners[i][7] ?? 0 : laid(x, y), kind, seed);
    }
}

/** An old stone bridge from hill to hill, its road all but level, on a row of arches with the great one round the way. */
function bridge(w, pass) {
    const { lay, BEAT } = w;
    const z = -pass.beat * BEAT;
    const roll = dice(pass.seed);
    const deep = 2.2; // half its depth
    const pier = 2.4;
    const span = 7.6 + roll() * 1.6; // the small arches'
    const long = pass.bank + 14;
    const top = (dx) => pass.deck - 0.9 * (dx / pass.bank) ** 2;
    const s = w.shapes;
    // One wash, rising from the water and closing in from both banks, so its piers come up, its arches close, and it meets over the great one: what's
    // painted always stands on something. Even in height and in width: anything curved here tears along the edges of the patches it's built of.
    const high = Math.max(1, pass.deck - foot);
    face = z;
    laid = (x, y) => (13 * (y - foot)) / high + 9 * (1 - Math.abs(x - pass.x) / long);
    const stone = tint([0xefe0c2, 0xe9dcc6, 0xecd8b8][Math.floor(roll() * 3)], 1);
    const inner = stone.map((v) => v * 0.86);
    const ground = (dx) => Math.min(lay.height(pass.x + dx, pass.beat), lay.height(pass.x + dx, pass.beat + 0.6), lay.height(pass.x + dx, pass.beat - 0.6)) - 1.2;
    const wall = (at, colors = [stone, stone, stone, stone]) => {
        for (const f of [1, -1]) patch(s, at.map(([dx, y, out = 0]) => [pass.x + dx, y, z + f * (deep + out), 0, 0, f]), colors, STONE, 0.3);
    };
    const strip = (a, b, low) => {
        if (Math.max(top(a) - ground(a), top(b) - ground(b)) < 1.4) return; // it has run into the hill
        wall([[a, low(a)], [b, low(b)], [b, top(b)], [a, top(a)]]);
        // Its road, its parapet, and the band of stone under it.
        patch(s, [[a, top(a), -deep], [b, top(b), -deep], [b, top(b), deep], [a, top(a), deep]].map(([dx, y, o]) => [pass.x + dx, y, z + o, 0, 1, 0]), [stone, stone, stone, stone], STONE, 0.8);
        wall([[a, top(a) - 0.15, 0.16], [b, top(b) - 0.15, 0.16], [b, top(b) + 0.8, 0.16], [a, top(a) + 0.8, 0.16]]);
        wall([[a, top(a) - 0.5, 0.3], [b, top(b) - 0.5, 0.3], [b, top(b) - 0.12, 0.3], [a, top(a) - 0.12, 0.3]], [inner, inner, inner, inner]);
    };
    /** One arch: its underside, its cheeks down to the ground, the wall over it and the ring of cut stones that's part of that wall. */
    const arched = (middle, half, spring, rise, n) => {
        const at = (k, out = 0) => {
            const t = Math.PI * (k / n);
            return [middle - Math.cos(t) * (half + out), spring + Math.sin(t) * (rise + out), Math.cos(t), -Math.sin(t)];
        };
        if (spring < Math.max(ground(middle - half), ground(middle + half)) + 1.5) {
            strip(middle - half, middle, ground);
            strip(middle, middle + half, ground); // too low for one: solid to the bank
            return;
        }
        for (let k = 0; k < n; k++) {
            const [a, b] = [at(k), at(k + 1)];
            strip(a[0], b[0], (dx) => (dx === a[0] ? a[1] : b[1]));
            patch(s, [[a, -deep], [b, -deep], [b, deep], [a, deep]].map(([p, o]) => [pass.x + p[0], p[1], z + o, p[2], p[3], 0]), [inner, inner, inner, inner], STONE, 0.6);
            const c = stone.map((v) => v * (0.88 + 0.1 * ((k * 0.618) % 1)));
            wall([[...a.slice(0, 2), 0.07], [...b.slice(0, 2), 0.07], [...at(k + 1, 0.8).slice(0, 2), 0.07], [...at(k, 0.8).slice(0, 2), 0.07]], [c, c, c, c]);
        }
        for (const e of [-1, 1]) {
            const dx = middle + e * half;
            patch(s, [[ground(dx), deep], [ground(dx), -deep], [spring, -deep], [spring, deep]].map(([y, o]) => [pass.x + dx, y, z + o, -e, 0, 0]), [inner, inner, inner, inner], STONE, 0.5);
        }
    };
    /** What a pier stands on: a broad course of stone, level however the bank falls away under it, and what has grown up round it. */
    const footing = (p, q) => {
        const [a, b] = p > 0 ? [Math.max(pass.half, p - 0.5), q + 0.5] : [p - 0.5, Math.min(-pass.half, q + 0.5)]; // never into the way
        const out = deep + 0.55;
        const heights = [a, (a + b) / 2, b].flatMap((dx) => [-out, 0, out].map((o) => lay.height(pass.x + dx, pass.beat - o / BEAT)));
        const [low, high] = [Math.min(...heights) - 1, Math.max(...heights) + 0.45];
        if (high > top((p + q) / 2) - 2) return; // the hill has it already
        const c = [inner, inner, stone, stone];
        for (const f of [1, -1]) patch(s, [[a, low], [b, low], [b, high], [a, high]].map(([dx, y]) => [pass.x + dx, y, z + f * out, 0, 0, f]), c, STONE, 0.3);
        for (const [dx, f] of [[a, -1], [b, 1]]) patch(s, [[low, out], [low, -out], [high, -out], [high, out]].map(([y, o]) => [pass.x + dx, y, z + o, f, 0, 0]), c, STONE, 0.5);
        patch(s, [[a, -out], [b, -out], [b, out], [a, out]].map(([dx, o]) => [pass.x + dx, high, z + o, 0, 1, 0]), [stone, stone, stone, stone], STONE, 0.8);
        // Bushes and long grass against it, on the side you come from, and only where that's land.
        for (let i = 0; i < 6; i++) {
            const dx = a + (b - a) * (i / 5) + (roll() - 0.5) * 0.6;
            const beat = pass.beat - (out + 0.5 + roll() * 0.8) / BEAT;
            const size = (i % 2 ? 0.8 : 1.3) + roll() * 0.7;
            if (Math.abs(dx) - size * 0.6 < pass.half || lay.shore(pass.x + dx, beat) < 0.5) continue;
            w.grow.add(i % 2 ? 'tuft' : 'bush', pass.x + dx, beat, size, roll);
        }
    };
    arched(0, pass.half, pass.spring, pass.rise, 18);
    for (const side of [-1, 1]) {
        // They step down toward the bank: a wide one beside the great one, then narrower, so there's still an arch where the hill comes up.
        for (let a = pass.half, wide = span * 1.24; a < long; a += pier + wide, wide = span * 0.86) {
            const [p, q] = [side * a, side * (a + pier)].sort((m, n) => m - n);
            strip(p, q, ground);
            footing(p, q);
            const middle = a + pier + wide / 2;
            arched(side * middle, wide / 2, top(middle) - 1.6 - wide / 2, wide / 2, 8);
        }
    }
    face = null;
    laid = UP;
}

/** A row of numbers with no lone bump or notch in it: each the middle of those round it, three times over. */
export function evened(row) {
    let now = row;
    for (let pass = 0; pass < 3; pass += 1) now = now.map((x, i) => (now[Math.max(0, i - 1)] + 2 * x + now[Math.min(now.length - 1, i + 1)]) / 4);
    return now;
}

/** What has worn off a leg and lies banked against its foot, all round it: on level ground or in water it's cut off straight without, and stands on nothing. `leg` its rings from the lowest up. */
function apron(w, pass, e, leg, rock, grass) {
    const { lay, BEAT } = w;
    const { noise } = lay;
    // Its outline where it comes out of the ground, however far down its rings go: corner to corner, and on between them.
    const corners = leg[0].map((_, k) => {
        const next = leg.findIndex((ring) => ring[k][1] > lay.height(ring[k][0], -ring[k][2] / BEAT));
        return leg[Math.max(0, next)][k];
    });
    const [mx, mz] = [0, 2].map((i) => corners.reduce((sum, c) => sum + c[i], 0) / corners.length);
    const rows = [];
    for (let k = 0; k < corners.length; k++) for (let i = 0; i < 5; i++) {
        const [a, b] = [corners[k], corners[(k + 1) % corners.length]];
        const [x, z] = [mix(a[0], b[0], i / 5), mix(a[2], b[2], i / 5)];
        const far = Math.hypot(x - mx, z - mz) || 1;
        const [ox, oz] = [(x - mx) / far, (z - mz) / far];
        const own = noise(x * 0.55 + e, z * 0.55);
        const inward = Math.max(0, -e * ox); // hardly any of it lies toward the way
        const spread = (1.5 + 1.5 * own) * (1 - 0.75 * inward);
        const high = (1.3 + 1.7 * noise(x * 0.31, z * 0.37 + 5)) * (1 - 0.85 * inward);
        rows.push([[-0.5, high], [spread * 0.4, high * 0.5], [spread, 0.12], [spread * 1.5, -0.7]].map(([out, up], n) => {
            const [px, pz] = [x + ox * out, z + oz * out];
            const flat = [0.35, 0.6, 0.85, 1][n];
            const level = Math.max(lay.height(px, -pz / BEAT), lay.water(-pz / BEAT) - 0.35);
            return [px, level + up, pz, ox * (1 - flat), flat, oz * (1 - flat)];
        }));
    }
    const color = (p, n) => {
        const green = lay.shore(p[0], -p[2] / BEAT) > 0.3 ? [0, 0.25, 0.8, 1][n] : 0;
        return rock.map((v, i) => mix(v * (0.82 + 0.1 * n), grass[i], green));
    };
    for (let r = 0; r < rows.length; r++) for (let n = 0; n < 3; n++) {
        const [a, b] = [rows[r], rows[(r + 1) % rows.length]];
        const four = [a[n], b[n], b[n + 1], a[n + 1]];
        patch(w.shapes, four, four.map((p, i) => color(p, i < 2 ? n : n + 1)), ROCK, 0.4);
    }
}

/** An arch the water left standing: thick in its legs, ragged, and only ever ragged outward. */
function arch(w, pass) {
    const { lay, BEAT } = w;
    const z = -pass.beat * BEAT;
    const { noise } = lay;
    const rock = w.rockColor;
    const grass = w.grassColor;
    // Each foot goes down into the ground under the whole of it, however the slope falls away.
    const [ga, gb] = [-1, 1].map((e) => {
        let low = lay.water(pass.beat);
        for (const out of [0, 4, 8, 12, 16, 20, 24]) for (const on of [-2.4, 0, 2.4]) low = Math.min(low, lay.height(pass.x + e * (pass.half + out), pass.beat + on));
        return low - 2.5;
    });
    const around = 40;
    const lie = pass.seed % 97;
    const heavier = lie % 2 ? 1 : -1; // one leg the broader
    // Its outer side swells and draws in slowly, in beds, all of them within a hand of each other: one lump alone between two hollows, and the arch was a head with a nose.
    const PROFILE = [[0, 0.62], [0.42, 1.0], [0.92, 0.72], [1, 0], [0.92, -0.72], [0.42, -1.0], [0, -0.62]];
    const roughAt = (u) => 1 - 0.85 * smooth((Math.abs(u - 0.5) * 2 - 0.45) / 0.35); // ragged over the way; toward its feet it only broadens
    const knobs = PROFILE.map(([out], k) => evened(Array.from({ length: around + 1 }, (_, i) => (out > 0.1 ? 1 + 0.42 * roughAt(i / around) * noise((i / around) * 17 + k * 3.1, lie) : 1))));
    const swells = evened(Array.from({ length: around + 1 }, (_, i) => 1 + 0.5 * roughAt(i / around) * noise((i / around) * 8 + lie, 2.2)));
    const ring = [];
    for (let i = 0; i <= around; i++) {
        const u = i / around;
        // Up one side, over, and down the other.
        const [p, q] = [0.3, 0.7];
        let x; let y; let nx; let ny;
        if (u < p) [x, y, nx, ny] = [-pass.half, mix(ga, pass.spring, u / p), -1, 0];
        else if (u > q) [x, y, nx, ny] = [pass.half, mix(pass.spring, gb, (u - q) / (1 - q)), 1, 0];
        else {
            const t = Math.PI * ((u - p) / (q - p));
            [x, y, nx, ny] = [-Math.cos(t) * pass.half, pass.spring + Math.sin(t) * pass.rise, -Math.cos(t), Math.sin(t)];
        }
        const leg = Math.abs(u - 0.5) * 2;
        const side = Math.sign(u - 0.5) === heavier ? 1.5 : 1;
        const thick = (3.4 + 6.4 * leg ** 1.5 * side) * swells[i];
        const deep = (3 + 3 * leg ** 1.8) * (1 + 0.4 * roughAt(u) * noise(u * 7 + lie, 8.8));
        ring.push(PROFILE.map(([out, over], k) => {
            const knob = knobs[k][i];
            const way = [nx * (out - 0.45) * 1.6, ny * (out - 0.45) * 1.6 + 0.02, over];
            const l = Math.hypot(...way);
            return [pass.x + x + nx * out * thick * knob, y + ny * out * thick * knob, z + over * deep * knob, ...way.map((v) => v / l)];
        }));
    }
    const color = (c) => {
        const band = 0.9 + 0.16 * noise(c[1] * 0.34 + lie, c[0] * 0.02);
        const green = c[4] > 0.62 && c[1] > pass.spring ? 1 : 0; // turf along its back
        return rock.map((v, i) => mix(v * band, grass[i], green * 0.85));
    };
    for (let i = 0; i < around; i++) for (let k = 0; k < 7; k++) {
        const four = [ring[i][k], ring[i + 1][k], ring[i + 1][(k + 1) % 7], ring[i][(k + 1) % 7]];
        patch(w.shapes, four, four.map(color), ROCK, 0.4);
    }
    if (w.whole) for (const e of [-1, 1]) apron(w, pass, e, e < 0 ? ring.slice(0, 13) : ring.slice(-13).reverse(), rock, grass);
    if (w.sea) return;
    // What has come down off it lies about each foot, on the side you come from, with bushes and long grass between.
    const roll = dice(pass.seed ^ 0x51f);
    for (const e of [-1, 1]) for (let i = 0; i < 7; i++) {
        const size = 0.7 + roll() * 1.1;
        const dx = pass.half + 0.4 + size * 1.15 + i * 1.5 + roll(); // never into the way
        const beat = pass.beat - (5.2 + roll() * 2.2 - i * 0.25) / BEAT;
        const x = pass.x + e * dx;
        const wet = lay.shore(x, beat) < 0.4;
        if (wet && (!w.whole || i % 2)) continue; // only its stones lie in the water
        if (i % 2) { w.grow.add(roll() < 0.6 ? 'bush' : 'tuft', x + e * 0.8, beat, 1 + size * 0.8, roll); continue; }
        const [y, turn] = [(wet ? Math.max(lay.height(x, beat), lay.water(beat) - 0.3) : lay.height(x, beat)) - size * 0.35, roll() * 6.3];
        const block = [[1.1, 0, 0.1], [0.9 + 0.2 * roll(), 0.6, 0.35], [0.4 + 0.25 * roll(), 1.1, 0.85], [0, 1.22, 1]]; // how far out, how high, and how much it faces the sky
        const at = (a, k) => { const [r, h, up] = block[k]; const t = turn + (a / 7) * Math.PI * 2; const flat = Math.sqrt(1 - up * up); return [x + Math.sin(t) * r * size, y + h * size, -beat * BEAT + Math.cos(t) * r * size, Math.sin(t) * flat, up, Math.cos(t) * flat]; };
        for (let a = 0; a < 7; a++) for (let k = 0; k < 3; k++) patch(w.shapes, [at(a, k), at(a + 1, k), at(a + 1, k + 1), at(a, k + 1)], [rock, rock, rock, rock], ROCK, 0.4);
    }
}

/** Rocks standing in the sea either side, taller than you fly. */
function stacks(w, pass) {
    const { lay, BEAT } = w;
    const roll = dice(pass.seed);
    const { noise } = lay;
    const n = 8;
    for (let i = 0; i < n; i++) {
        const side = i % 2 ? 1 : -1;
        const beat = pass.from + 0.8 + ((i + roll() * 0.5) / n) * (pass.to - pass.from + 0.8);
        const r = 2.6 + roll() * 2.8;
        const room = sides(pass, beat);
        const x = side > 0 ? room.right + 0.8 + r * 1.34 + roll() * 1.6 : room.left - 0.8 - r * 1.34 - roll() * 1.6;
        const water = lay.water(beat) - 1.2;
        const high = pass.top - water + (i > 3 ? 1 + roll() * 5 : -4 + roll() * 5);
        const z = -beat * BEAT;
        w.taken(x, beat, r + 3);
        const [around, up] = [12, 7];
        const lie = roll() * 90;
        const at = (a, k) => {
            const h = k / up;
            const t = (a / around) * Math.PI * 2;
            const wide = r * (1.12 - 0.42 * h + 0.16 * Math.sin(h * 9 + lie)) * (k === up ? 0.62 : 1) * (1 + 0.2 * noise((a % around) * 1.3 + lie, h * 4));
            return [x + Math.sin(t) * wide, water + high * (h + (k === up ? 0.02 * noise(a % around, lie) : 0)), z + Math.cos(t) * wide, Math.sin(t) * 0.97, 0.24, Math.cos(t) * 0.97];
        };
        const color = (c) => w.rockColor.map((v) => v * (0.88 + 0.2 * noise(c[1] * 0.4 + lie, 3)));
        for (let a = 0; a < around; a++) for (let k = 0; k < up; k++) {
            const four = [at(a, k), at(a + 1, k), at(a + 1, k + 1), at(a, k + 1)];
            patch(w.shapes, four, four.map(color), ROCK, 0.4);
        }
        // Turf on its head, where the birds sit.
        const crown = [x, water + high * 1.03, z, 0, 1, 0];
        for (let a = 0; a < around; a += 2) {
            const [p, q, o] = [at(a, up), at(a + 1, up), at(a + 2, up)].map((c) => [c[0], c[1], c[2], 0, 1, 0]);
            patch(w.shapes, [crown, p, q, o], [w.grassColor, w.grassColor, w.grassColor, w.grassColor], ROCK, 0.7);
        }
    }
}

/** Tall trees either side, with the light coming between them: no two of a height, and each on its own trunk. */
function avenue(w, pass) {
    const { lay, BEAT } = w;
    const roll = dice(pass.seed);
    const bark = tint([0x8d7a68, 0x9a8a78, 0x857062][Math.floor(roll() * 3)], 1);
    const dark = bark.map((v) => v * 0.7);
    let short = roll() < 0.5;
    for (let beat = pass.from + 0.6; beat < pass.to + 0.3; beat += 3) for (const side of [-1, 1]) {
        const at = beat + (side > 0 ? 1.1 : 0) + (roll() - 0.5) * 0.8;
        const room = sides(pass, at);
        const path = lay.path(at);
        short = !short;
        const most = Math.min(16, Math.max(10, pass.top - lay.height(path, at) - 1));
        const tall = most * (short ? 0.7 + roll() * 0.14 : 0.92 + roll() * 0.26);
        const out = tall * w.spread + roll() * 1.4;
        const x = side > 0 ? room.right + out : room.left - out;
        w.taken(x, at, 2.4);
        w.tree(x, at, tall, roll);
        if (w.winter) continue;
        const y = lay.height(x, at);
        const z = -at * BEAT;
        const [low, high] = [tall * 0.021 + 0.08, tall * 0.014];
        for (let k = 0; k < 5; k++) {
            const [a, b] = [k, k + 1].map((n) => (n / 5) * Math.PI * 2);
            const post = [[a, low, y - 0.6], [b, low, y - 0.6], [b, high, y + tall * (STEM + 0.12)], [a, high, y + tall * (STEM + 0.12)]];
            patch(w.shapes, post.map(([t, r, h]) => [x + Math.sin(t) * r, h, z + Math.cos(t) * r, Math.sin(t), 0, Math.cos(t)]), [dark, dark, bark, bark], 0, 0.5);
        }
    }
}

/** The Red Canyon's formation (canyon.js, `ribsOf`; formations.js), standing between its walls. */
function formation(w, pass, { beat, z, lie, fine, at }) {
    const { lay, BEAT, course } = w;
    const { noise } = lay;
    const floor = lay.water(beat);
    const walls = [-1, 1].map((hand) => { const wall = surface({ pass, hand, course, noise, floor: (b) => lay.water(b) + 0.6, BEAT }); return Array.from({ length: 41 }, (_, i) => wall(beat, i / 40)); });
    const wallsAt = (y) => walls.map((points) => { const i = points.findIndex((p) => p[1] > y); return i < 1 ? points.at(i)[0] : points[i][0]; });
    buildFormation({ at, z, floor, noise, lie, wallsAt, fine, patch, shrub, roll: dice(Math.floor(lie * 1e6) + 7), ground: (x) => lay.height(x, beat - 1), sheet: w.ribs, codes: [ROCK, RIB] });
}

/** Its triangles from corner `from` on, the farthest first: once it's thin it has no depth (build.js, `arch`), and then what's laid last is what's seen. */
function farthestFirst(s, from) {
    const z = s.position.slice(from * 3);
    const order = Array.from({ length: z.length / 9 }, (_, i) => i).sort((a, b) => z[a * 9 + 2] + z[a * 9 + 5] + z[a * 9 + 8] - z[b * 9 + 2] - z[b * 9 + 5] - z[b * 9 + 8]);
    for (const [name, size] of [['position', 9], ['normal', 9], ['color', 9], ['extra', 12]]) {
        const was = s[name].slice(from * (size / 3));
        order.forEach((o, i) => { for (let k = 0; k < size; k++) s[name][from * (size / 3) + i * size + k] = was[o * size + k]; });
    }
}

/** A note's ledge along one wall (`at`, canyon.js's `surface`), as long as the note: a worn shelf of the rock that comes out of it and goes back in. `aColor.y`, 0 at the wall to 1 at its edge. */
function ledge(w, { index, beat, to, y }, hand, at) {
    const { BEAT, lay: { noise } } = w;
    if ([beat, (beat + to) / 2, to].some((b) => at(b, 1)[1] < y + 1.2)) return; // no wall that high here
    const parts = Math.max(5, Math.ceil((to - beat) / 0.25));
    const heightAt = (b) => { let [a, c] = [0, 1]; for (let i = 0; i < 9; i++) { const h = (a + c) / 2; if (at(b, h)[1] < y) a = h; else c = h; } return a; };
    const cut = Array.from({ length: parts + 1 }, (_, i) => {
        const b = beat + ((to - beat) * i) / parts;
        const out = (0.72 + 0.34 * noise(b * 1.1, index) + 0.18 * noise(b * 3.7, index + 5)) * smooth((Math.min(b - beat, to - b) + 0.04) / 0.3);
        const thick = 0.24 + 0.12 * noise(b * 1.9, index + 9);
        const [wx] = at(b, heightAt(b));
        const corner = (dx, dy, n, near) => [wx - hand * dx, y + dy, -b * BEAT, ...n, LEDGE - index, near];
        const [top, edge, under] = [[-hand * 0.35, 0.94, 0], [-hand * 0.95, 0.3, 0], [-hand * 0.75, -0.66, 0]];
        return [[corner(-0.6, 0.5, top, 0), corner(out * 0.8, 0.16, top, 0.8)], [corner(out * 0.8, 0.16, edge, 0.8), corner(out, -thick * 0.4, edge, 1)], [corner(out, -thick * 0.4, under, 1), corner(-0.4, -0.5 - 0.5 * out, under, 0)]];
    });
    for (let i = 0; i < parts; i++) cut[i].forEach(([a, b], k) => {
        const four = [a, cut[i + 1][k][0], cut[i + 1][k][1], b];
        patch(w.ribs, four, four.map((p) => [0, p[7], k / 2]), ROCK, RIB);
    });
}

/** A low shrub: a rough dome of leaves, broken at its edge by the brush (build.js knows it by where a rib's distance from its mouth would be). */
function shrub(s, [x, y, z], size, roll, noise) {
    const seed = roll() * 90;
    const leafy = [0.3 + 0.1 * roll(), 0.42 + 0.08 * roll(), 0.2];
    const at = (i, k) => {
        const [a, h] = [(i / 9) * Math.PI, (k / 3) * Math.PI * 0.5];
        const wide = size * (1 + 0.45 * noise(a * 2.1 + seed, h * 2));
        const n = [Math.cos(a) * Math.cos(h), Math.sin(h), Math.sin(a) * Math.cos(h)];
        return [x + n[0] * wide * 1.35, y + Math.max(0, n[1]) * wide, z + n[2] * wide * 0.7, ...n, SHRUB];
    };
    for (let i = 0; i < 9; i++) for (let k = 0; k < 3; k++) patch(s, [at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)], Array(4).fill(leafy), ROCK, RIB);
}

/** A canyon's two walls, in beds and ledges, turf on its rim and trees where they can hold. */
function canyon(w, pass) {
    const { lay, BEAT, course } = w;
    const roll = dice(pass.seed);
    const { noise } = lay;
    const floor = (beat) => lay.water(beat) + 0.6;
    const frost = tint(0xe6dfdc, 1); // pale, for the shade is blue enough
    const dust = tint(0xcbb9ae, 1);
    const red = pass.red || !w.winter && w.rockColor[0] - w.rockColor[2] > 0.3; // red rock: a bush here and there; anywhere else it's a wooded ravine
    const rock = w.rockColor.map((v, i) => (w.winter ? mix(v, frost[i], 0.62) : red ? mix(v, dust[i], 0.5) : v)); // red rock is dusty this near, or a sunset would set it on fire behind the rings
    const pour = pourOf(pass);
    const STEP = 0.4;
    if (pass.ribs?.length) w.ribs.each = [...pass.ribs].reverse().map((one) => { // the farthest first: a nearer one, thin as it goes, is laid over it
        const from = w.ribs.position.length / 3;
        formation(w, pass, one);
        farthestFirst(w.ribs, from);
        return { ...one, from, to: w.ribs.position.length / 3 };
    });
    for (const hand of [-1, 1]) {
        const at = surface({ pass, hand, course, noise, floor, BEAT });
        for (const one of pass.ledges ?? []) ledge(w, one, hand, at);
        /** A corner with the way it faces, from its neighbors. */
        const point = (beat, h) => {
            const p = at(beat, h);
            const [a, b, c, d] = [at(beat - 0.3, h), at(beat + 0.3, h), at(beat, Math.max(0, h - 0.05)), at(beat, Math.min(1, h + 0.05))];
            const [u, v] = [[0, 1, 2].map((i) => b[i] - a[i]), [0, 1, 2].map((i) => d[i] - c[i])];
            let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
            const l = Math.hypot(...n) || 1;
            const turn = n[0] * hand > 0 ? -1 : 1;
            return [...p, ...n.map((x) => (x * turn) / l)];
        };
        const color = (c) => {
            const band = 0.84 + 0.24 * noise(c[1] * 0.5 + pass.lie * 30, c[2] * 0.012) + 0.1 * noise(c[1] * 1.7, 4);
            // Turf where it leans back; in winter snow there, and hanging down it where the wind has packed it.
            const lies = w.winter ? Math.max(smooth((c[4] - 0.22) / 0.2), 0.85 * smooth((noise(c[2] * 0.16, c[1] * 0.045 + pass.lie * 20) - 0.12) / 0.22)) : 0.8 * smooth((c[4] - 0.5) / 0.25);
            return pass.red ? (c[6] = lies, w.grassColor) : rock.map((v, i) => mix(v * band, w.grassColor[i], lies));
        };
        for (let beat = pass.from + 0.2; beat < pass.to + 1.9; beat += STEP) {
            const [near, far] = [beat, beat + STEP].map((b) => STEPS.map((h) => point(b, h)));
            for (let k = 0; k < STEPS.length - 1; k++) {
                const four = [near[k], far[k], far[k + 1], near[k + 1]];
                patch(w.shapes, four, four.map(color), ROCK, pass.red ? STRIPED : WALL); // its shade is left whole, so one wall is lit and the other isn't (build.js)
            }
            // Turf over its edge, running back into the land.
            const rim = [near.at(-1), far.at(-1)].map((p) => [p[0], p[1], p[2], -hand * 0.3, 0.95, 0]);
            const inland = rim.map((p) => [p[0] + hand * 9, Math.min(p[1] - 0.3, lay.height(p[0] + hand * 9, -p[2] / BEAT) - 0.4), p[2], 0, 1, 0]); // down to the land itself
            // It faces as it lies: where the rim comes down in a step that's toward you, not the sky.
            const [u, v] = [[0, 1, 2].map((i) => rim[1][i] - rim[0][i]), [0, 1, 2].map((i) => inland[0][i] - rim[0][i])];
            const across = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
            const l = Math.hypot(...across) * (across[1] < 0 ? -1 : 1);
            const steep = smooth(Math.abs(rim[1][1] - rim[0][1]) / (STEP * BEAT * 0.4) - 0.25); // where it breaks off in a step there's only rock
            for (const p of [...rim, ...inland]) for (let i = 0; i < 3; i++) p[3 + i] = mix(across[i] / l, near.at(-1)[3 + i], steep); // a step has the light its wall has
            const turf = (w.winter ? [1, 1, 1] : w.grassColor).map((v, i) => mix(v, rock[i], steep));
            if (pass.red) for (const p of [...rim, ...inland]) p[6] = 1 - steep;
            patch(w.shapes, [rim[0], rim[1], inland[1], inland[0]], pass.red ? Array(4).fill(w.grassColor) : [turf, turf, turf, turf], ROCK, pass.red ? STRIPED : WALL);
        }
        for (let beat = pass.from - 1; beat < pass.to + 3; beat += 1) for (const out of [1, 5, 9]) w.taken(at(beat, 0)[0] + hand * out, beat, 2.6);
        // Small trees on the ledges, and bigger ones along the rim, in twos and threes.
        for (let beat = pass.from + 2.4 + roll(); beat < pass.to; beat += (red || w.sea ? 1.3 : 0.6) + roll() * (red || w.sea ? 2.6 : 1.3)) {
            if (pour && pour.hand === hand && Math.abs(beat - pour.beat - 0.5) < 1.3) continue;
            const high = roll() < 0.5;
            const h = high ? 1 : LEDGES[Math.floor(roll() * 2)];
            if (w.whole && w.sea && !high) continue; // the rock over a sea cliff's ledge leaves only a strip of green to be seen
            if (high && Math.abs(at(beat + 0.4, 1)[1] - at(beat - 0.4, 1)[1]) > 3) continue; // nothing grows on a step
            for (let i = 0; i < 1 + Math.floor(roll() * 3); i++) {
                const b = beat + i * 0.32;
                const [x, y] = at(b, h);
                const size = high ? 3.4 + roll() * 2.6 : 1.5 + roll() * 1.1;
                w.grow.add(w.sea ? 'bush' : roll() < (red ? 0.15 : w.winter ? 0.95 : 0.6) ? 'pine' : 'bush', x + hand * (high ? 1.6 + roll() * 2 : -Math.min(0.5, size * 0.2)), b, w.sea ? size * 0.5 : size, roll, null, false, roll, false, y - 0.25);
            }
        }
    }
}

const footed = (build) => (w, pass) => {
    foot = w.lay.water(pass.beat);
    build(w, pass);
};
export const PASSAGES = { bridge: footed(bridge), arch: footed(arch), stacks: footed(stacks), avenue, canyon: footed(canyon) };
