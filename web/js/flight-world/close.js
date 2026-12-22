// What goes by at your elbow (docs/fly-worlds-plan.md, "Down in it, and fast"; Hillel, 2026-12-22: "fly closer to the ground so you feel more a part
// of the environment and feel the speed more"). Reeds at the water's edge, tall grass, rocks, lily pads, a fence ticking past post by post, and now
// and then a tree whose leaves nearly brush you. Low things may stand under the way itself, always well under the lowest ring near them; tall ones
// stand just outside everything you look at (passes.js, `corridor`).

import { everyNote } from '../kite-game.js';
import { AFLOAT } from './passages.js';
import { corridor } from './passes.js';
import { DROP, RIPPLE, SMOKE } from './life/spray.js';
import { dice } from './worlds.js';

const RING = 1.9; // from a ring's middle to well under its rim
const KEEP = 7; // beats either side of a brink that stay open

// Where long grass stands by a bridge: how far past it (units), how far out from the way, and over what width: by the water, then up on the bank.
const BY_A_BRIDGE = [[-13.5, 3.4, 2.8], [-10.5, 3.4, 2.8], ...[4.4, 6.2, 8, 9.8, 11.6, 13.4].map((off) => [off, 3.2, 5]), ...[7, 10, 13, 16, 19, 22].map((off) => [off, 7, 6])];

/** Plants and sets down what's close in one place of the journey. `w` is build.js's own hand: its shapes, the land, the trees. */
export function alongside(w, { sparse = false, pigments }) {
    const { leg, lay, course, clear, grow, shapes, BEAT, UNIT } = w;
    const roll = dice(leg.seed ^ 0x3c1f);
    const from = Math.max(leg.start, 7.5);
    const to = Math.min(leg.stop, course.beats + 3);
    if (to - from < 2) return;
    const notes = everyNote([...course.notes, ...course.forks]);
    const lowest = (beat) => Math.min(...notes.filter((note) => note.beat + note.length > beat - 2.5 && note.beat < beat + 2.5).map((note) => note.midi), course.high) - course.low;
    const cap = (beat) => lowest(beat) * UNIT - RING;
    const sea = lay.now((from + to) / 2).sea > 0.5;
    const free = (x, beat, r) => lay.face(x, beat) < 0.03 && !clear(x, beat, r) && !lay.stone(x, beat, r) && !lay.lips.some((lip) => Math.abs(lip.beat - beat) < (lip.up ? KEEP : 2));
    /** A plant, no taller than there's room for. */
    const plant = (kind, x, beat, size, tint = null) => {
        const aside = Math.abs(x - lay.path(beat));
        const tall = Math.min(size, (cap(beat) + (aside > 3.2 ? Math.min(2.2, (aside - 3.2) * 1.2 + 0.6) : 0) - lay.height(x, beat)) / 1.26);
        if (tall > size * 0.45) grow.add(kind, x, beat, tall, roll, tint);
    };
    /** What stands in water: its reflection below it toward you, in a few broken strokes, and a pale line where the water meets it. */
    const winter = pigments.snow > 0.5;
    const reflected = (x, z, half, tall, level, hex) => {
        if (winter) return; // snow lies on anything flat, and would lie on these strokes
        shapes.at(0, 0, 0).dress(0xeef0e6, 0, 0.5);
        const flat = (cx, cz, w, d, up) => shapes.face([[cx - w, up, cz + d], [cx + w, up, cz + d], [cx + w * 0.8, up, cz - d], [cx - w * 0.8, up, cz - d]]);
        // The pale line goes round it, uneven, broad on your side and lost in a place or two.
        const n = half > 0.4 ? 10 : 6;
        const own = x * 3.7 + z * 1.3;
        const at = (i, out) => { const t = ((i % n) / n) * Math.PI * 2; const r = half * (out ? 1.22 + 0.42 * lay.noise((i % n) * 1.7, own) + 0.16 * Math.max(0, -Math.sin(t)) : 0.95); return [x + Math.cos(t) * r * 1.12, level + 0.03, z - Math.sin(t) * r]; };
        for (let i = 0; i < n; i++) if (lay.noise(i * 0.9 + 50, own) > -0.3) shapes.face([at(i, 1), at(i + 1, 1), at(i + 1, 0), at(i, 0)]);
        shapes.dress(hex, 0, 0.2);
        const long = tall * 1.5;
        for (let i = 0; i < 4; i++) {
            const k = (i + 0.4 + roll() * 0.3) / 4;
            flat(x + (roll() - 0.5) * half * 0.7, z + half * 1.2 + long * k, half * (1.15 - 0.65 * k), long * (0.1 - 0.05 * k), level + 0.045);
        }
    };
    const dark = (hex, k) => ((((hex >> 16) & 255) * k) << 16) | ((((hex >> 8) & 255) * k) << 8) | Math.round((hex & 255) * k * 1.12);
    const rock = (x, beat, r, y, wet = false) => {
        if (y + r > cap(beat)) return;
        const side = [0.8 + roll() * 0.4, 0.7 + roll() * 0.5];
        const [turn, seed] = [roll() * 6.3, roll()];
        const foot = wet ? 0.34 : 0; // wet and dark as far as the water reaches up it
        if (wet) reflected(x, -beat * BEAT, r, r, y, dark(pigments.rock, 0.5));
        const at = (h) => r * (1.05 - (1.05 - side[0]) * (h / 0.55));
        if (wet) shapes.at(x, y - r * 0.3, -beat * BEAT, turn).dress(dark(pigments.rock, 0.55), 0, seed).turned([[r * 1.05, 0], [at(0.3 + foot * 0.5), r * (0.3 + foot * 0.5)]], 12, null, 0.16);
        const from2 = wet ? 0.3 + foot * 0.5 : 0;
        shapes.at(x, y - r * 0.3, -beat * BEAT, turn).dress(pigments.rock, 0, seed).turned([[at(from2), r * from2], [r * side[0], r * 0.55], [r * 0.5 * side[1], r * 1.05], [0, r * 1.2]], 12, null, 0.16);
    };

    // The low things come in drifts, one kind to each, thickest in its middle and biggest nearest you: reeds along the water, flowers and long grass on the
    // banks, a few stones; in still water, lily pads.
    const gap = sparse ? 1.5 : 1.05;
    for (let start = from; start < to; start += gap * (0.6 + roll() * 0.8)) {
        const side = roll() < 0.5 ? -1 : 1;
        const middle = 2.4 + 5.5 * roll();
        const at = lay.path(start) + side * middle;
        const shore = lay.shore(at, start);
        const what = roll();
        const drift = (many, wide, long, put) => { for (let i = 0; i < many; i++) { const [u, v] = [roll() + roll() - 1, roll() + roll() - 1]; const beat = start + (v * long) / BEAT; const x = at + lay.path(beat) - lay.path(start) + u * wide; if (free(x, beat, 0.6)) put(x, beat, 1 - 0.55 * Math.max(Math.abs(u), Math.abs(v))); } };
        if (sea) {
            if (what < 0.22) drift(3, 1.8, 2.5, (x, beat, k) => rock(x, beat, 0.4 + 0.8 * k * roll(), lay.water(beat), true));
        } else if (shore < -1.6) {
            if (what < 0.16) drift(3, 1.6, 2, (x, beat, k) => lay.shore(x, beat) < -0.6 && rock(x, beat, 0.3 + 0.7 * k * roll(), lay.water(beat), true));
            else if (what < 0.42 && !winter) drift(sparse ? 7 : 11, 2, 3, (x, beat, k) => {
                if (lay.shore(x, beat) > -0.5) return;
                const r = 0.24 + 0.36 * k * roll();
                shapes.at(x, lay.water(beat) + 0.09, -beat * BEAT, roll() * 6).dress([0x86ac62, 0x6b9a63, 0xa0b870][Math.floor(roll() * 3)], AFLOAT, roll()).pad(r, r, (r * 97) % 1 < 0.3 ? [0xfbf1ee, 0xf4b8c6][Math.floor(r * 31) % 2] : null);
            });
        } else if (shore < 1.6) drift(sparse ? 4 : 6, 1.5, 3.4, (x, beat, k) => { const d = lay.shore(x, beat); if (d > -1 && d < 1.2) plant('reed', x, beat, 1 + 1.5 * k * roll()); });
        else {
            const flowery = leg.numbers.flowers > 0.15 && !winter;
            const tint = pigments.flower[Math.floor(roll() * 3)];
            if (what < 0.5) drift(sparse ? 6 : 9, 1.7, 3.2, (x, beat, k) => plant(flowery && roll() < 0.75 ? 'flora' : 'tuft', x, beat, 0.9 + 1.1 * k, flowery ? tint : null));
            else if (what < 0.86) drift(3, 1.6, 2, (x, beat, k) => plant('bush', x, beat, 1 + 1.3 * k));
            else drift(2, 1.2, 1.4, (x, beat, k) => rock(x, beat, 0.35 + 0.6 * k * roll(), lay.height(x, beat)));
        }
    }

    // A fence along the bank, or in the water a mooring line or a boardwalk: one straight run of posts, evenly spaced, so they tick by.
    const fenced = !w.wild && (leg.numbers.fields > 0.3 || leg.numbers.rows > 0.3 || leg.numbers.flowers > 0.5);
    const moored = !w.wild && !sea && leg.numbers.river > 4;
    const runs = [fenced && 'fence', moored && 'moor'].filter(Boolean);
    for (let start = from + 1 + roll() * 3; runs.length && start < to - 4; start += 9 + roll() * 7) {
        const kind = runs[Math.floor(roll() * runs.length)];
        const [side, count, pitch] = [roll() < 0.5 ? -1 : 1, 7 + Math.floor(roll() * 5), kind === 'fence' ? 2.4 : 2.7];
        const walk = kind === 'moor' && roll() < 0.6 && !winter; // under snow its planks are only bars
        const [x0, x1] = [start, start + (count * pitch) / BEAT].map((beat) => lay.path(beat) + side * (3.1 + roll() * 0.7));
        const paint = kind === 'fence' ? 0xe9dcc4 : 0xb09a8a;
        let last = null;
        for (let i = 0; i <= count; i++) {
            const beat = start + (i * pitch) / BEAT;
            const x = x0 + ((x1 - x0) * i) / count;
            const wet = kind === 'moor';
            const ground = wet ? lay.water(beat) : lay.height(x, beat);
            const top = ground + (wet ? (walk ? 0.75 : 1.15) : 1.05);
            if (beat > to || !free(x, beat, 0.4) || (wet ? lay.shore(x, beat) > -0.6 : lay.shore(x, beat) < 0.5) || top > cap(beat) + 0.4) { last = null; continue; }
            const z = -beat * BEAT;
            const thick = wet ? 0.24 : 0.2;
            const rows = walk ? [0, side * 1.1] : [0];
            for (const dx of rows) {
                if (wet) {
                    reflected(x + dx, z, thick, top - ground, ground, dark(paint, 0.5));
                    shapes.at(0, 0, 0).dress(dark(paint, 0.5), 0, 0.4).box(thick, 0.62, thick, { x: x + dx, y: ground - 0.4, z, top: false });
                    shapes.dress(paint, 0, 0.4).box(thick, top - ground - 0.22, thick, { x: x + dx, y: ground + 0.22, z });
                } else shapes.at(0, 0, 0).dress(paint, 0, 0.4).box(thick, 1.55, thick, { x, y: ground - 0.5, z });
            }
            const now = { x, z, top, ground };
            if (last && walk) {
                // Planks, a gap of light between each.
                shapes.at(0, 0, 0).dress(0xd8c3a4, 0, 0.3);
                for (let k = 0; k < 4; k++) {
                    const [a, b] = [(k + 0.06) / 4, (k + 0.94) / 4].map((t) => [last.x + (x - last.x) * t, last.top + (top - last.top) * t, last.z + (z - last.z) * t]);
                    const [l, r] = side > 0 ? [-0.15, 1.25] : [-1.25, 0.15];
                    shapes.face([[a[0] + l, a[1], a[2]], [a[0] + r, a[1], a[2]], [b[0] + r, b[1], b[2]], [b[0] + l, b[1], b[2]]]).face([[a[0] + l, a[1] - 0.1, a[2]], [a[0] + r, a[1] - 0.1, a[2]], [a[0] + r, a[1], a[2]], [a[0] + l, a[1], a[2]]]);
                }
            } else if (last) {
                // Rails, or a rope that hangs between.
                const sag = wet ? 0.4 : 0;
                for (const up of wet ? [last.top - last.ground - 0.12] : [0.42, 0.86]) for (let k = 0; k < (wet ? 4 : 1); k++) {
                    const parts = wet ? 4 : 1;
                    const [a, b] = [k / parts, (k + 1) / parts].map((t) => [last.x + (x - last.x) * t, last.ground + (ground - last.ground) * t + up - sag * 4 * t * (1 - t), last.z + (z - last.z) * t]);
                    const h = wet ? 0.07 : 0.13;
                    const [c, d] = [[b[0], b[1] + h, b[2]], [a[0], a[1] + h, a[2]]];
                    shapes.at(0, 0, 0).dress(paint, 0, 0.4).face([a, b, c, d]).face([d, c, b, a]).face([[d[0] + 0.1, d[1], d[2]], [c[0] + 0.1, c[1], c[2]], c, d]);
                }
            }
            last = now;
        }
    }

    // Now and then a tree close by, first one side and then the other.
    const kinds = leg.trees.map(([kind]) => kind).filter((kind) => !['reed', 'bush'].includes(kind));
    if (kinds.length && !sea) {
        let side = roll() < 0.5 ? -1 : 1;
        for (let beat = from + 1 + roll() * 3; beat < to; beat += 3.2 + roll() * 4.5) {
            side = -side;
            const size = 4.6 + roll() * 2.6;
            const { left, right } = corridor(course, UNIT, BEAT).sides(beat);
            const x = side > 0 ? right + 0.8 + size * 0.45 : left - 0.8 - size * 0.45;
            if (lay.shore(x, beat) < 0.9 || !free(x, beat, 1)) continue;
            grow.add(kinds[Math.floor(roll() * kinds.length)], x, beat, size, roll);
        }
    }

    // On a wide bank nothing stands on, a stand of long grass here and there, tall against the light: its own dice, so all the rest stays where it was.
    if (sea || winter) return;
    const own = dice(leg.seed ^ 0x6e21);
    // A bridge keeps the whole of its bank free; grass may stand there, only not against its piers.
    const room = (x, beat) => {
        if (lay.shore(x, beat) < 1.4 || lay.face(x, beat) > 0.03) return false;
        const pass = lay.passes.find((one) => one.kind === 'bridge' && beat > one.from - 3 && beat < one.to + 3);
        if (!pass) return !clear(x, beat, 1.1) && !lay.stone(x, beat, 1.4);
        const off = Math.abs(pass.beat - beat) * BEAT;
        return off < 5 ? off > 3.6 || Math.abs(x - pass.x) < pass.half - 1 : !clear(x, beat, 1.1);
    };
    /** A stand of long grass, tallest in its middle, and at the foot of some a few flowers of one color. */
    const stand = (x, start, side, brink) => {
        const [many, tall] = [3 + Math.floor(own() * 4), (brink ? 1.1 : 1.5) + own() * 0.9];
        for (let i = 0; i < many; i++) {
            const a = i * 2.4;
            const out = 0.55 * Math.sqrt(i);
            const [X, beat, size] = [x + Math.cos(a) * out * 1.5, start + (Math.sin(a) * out) / BEAT, tall * (1.1 - 0.12 * i)];
            // This far to the side no ring has them before it, so under the lowest notes too there's something standing.
            const aside = Math.abs(X - lay.path(beat));
            if (aside > 5.2) grow.add('tuft', X, beat, Math.min(size, Math.max(1.25 + 0.4 * (aside - 5.2), (cap(beat) + 2.2 - lay.height(X, beat)) / 1.26)), own);
            else plant('tuft', X, beat, size);
        }
        // At the foot of some, a few flowers of one color, in the light side of it.
        if (own() < 0.45) {
            const tint = pigments.flower[Math.floor(own() * pigments.flower.length)];
            for (let i = 0; i < 4; i++) plant('flora', x - side * (0.9 + own() * 1.3), start - (0.2 + own() * 1.6) / BEAT, 0.8 + own() * 0.5, tint);
        }
    };
    for (let next = from + own(); next < to; next += 1 + own() * 0.9) for (const side of [-1, 1]) {
        const start = next + own() * 0.9;
        const brink = lay.lips.some((lip) => Math.abs(lip.beat - start) < (lip.up ? KEEP : 2)); // there, further out and lower, to keep the view over it
        let x = null;
        for (let tries = 0; tries < 4; tries++) {
            const there = lay.path(start) + side * ((brink ? 5.8 : 3.6) + own() * 6.5);
            if (x === null && room(there, start)) x = there;
        }
        if (x === null || own() < 0.2) continue;
        stand(x, start, side, brink);
    }
    // And always some on the bank by a bridge, before it and on the slope you see through it, where the land fills the picture.
    for (const pass of lay.passes) if (pass.kind === 'bridge' && pass.beat >= from && pass.beat < to) for (const side of [-1, 1]) for (const [off, out, wide] of BY_A_BRIDGE) {
        const start = pass.beat + off / BEAT;
        const x = lay.path(start) + side * (out + own() * wide);
        if (room(x, start)) stand(x, start, side, false);
    }
}

/** The plane lifts off, once: the air it leaves behind runs out in a ring over the grass (listen.js, `uPuff`), and lets a few seeds go. */
export function liftOff(air, U, { roll }) {
    let at = null;
    const from = [0, 0];
    return ({ plane, left, dt }) => {
        if (at === null) {
            if (left < 0.02 || left > 0.6) return;
            at = 0;
            [from[0], from[1]] = [plane.x, plane.z];
            for (let i = 0; i < 16; i++) {
                const a = roll() * Math.PI * 2;
                const out = 0.8 + roll() * 2.2;
                air.throw(SMOKE, [plane.x + Math.sin(a) * out, plane.y - 0.9 + roll() * 0.4, plane.z + Math.cos(a) * out], [Math.sin(a) * 1.6, 0.7 + roll() * 1.1, Math.cos(a) * 1.2], 3.4 + roll() * 2, 0.07, 0.13, 0.22 + roll() * 0.25);
            }
        }
        at += dt;
        U.uPuff.value.set(from[0], from[1], 14 * (1 - Math.exp(-at * 1.1)) + 1.5 * at, at < 4 ? Math.min(1, at * 6) * Math.exp(-at * 0.9) : 0);
    };
}

/** The air a plane moves, on the water when it's nearly on it: rings spreading behind, and drops flung up the lower and faster it goes. */
export function stir(air, { lay, roll }) {
    let [rings, drops] = [0, 0];
    return ({ beat, plane, dt, boost = 0 }) => {
        const x = plane.x;
        const level = lay.water(beat);
        const near = Math.max(0, 1 - (plane.y - level) / 6.5);
        if (near <= 0 || lay.shore(x, beat) > -0.4) return;
        rings += dt * (1.5 + 4 * near);
        drops += dt * Math.max(0, near - 0.25) * (26 + 30 * boost);
        for (; rings > 1; rings -= 1) air.throw(RIPPLE, [x + (roll() - 0.5) * 0.6, level + 0.05, plane.z + 0.4], [0, 0, 0], 1.6, 0.4, 2.2 + 2.4 * near, 0);
        for (; drops > 1; drops -= 1) {
            const side = roll() < 0.5 ? -1 : 1;
            air.throw(DROP, [x + side * (0.3 + 0.5 * roll()), level + 0.05, plane.z + 0.5 * roll()], [side * (0.5 + 1.4 * roll()), 1 + 1.8 * roll() * near, 0.6 - 1.6 * roll()], 0.55 + 0.3 * roll(), 0.1 + 0.1 * roll(), 0.04, 6.5);
        }
    };
}

/** Mist off each fall, rising past its lip as you come up to it. */
export function misting(air, { lay, roll, BEAT }) {
    const falls = lay.lips.filter((lip) => !lip.up);
    let due = 0;
    return ({ beat, dt }) => {
        const lip = falls.find((one) => one.beat > beat - 1 && one.beat < beat + 12);
        if (!lip) return;
        for (due += dt * 9; due > 1; due -= 1) {
            const foot = lip.beat + 0.9 + roll() * 0.8;
            const x = lay.riverAt(foot) + (roll() * 2 - 1) * Math.min(9, lay.now(foot).river * 0.9);
            air.throw(SMOKE, [x, lay.water(foot) + 0.2, -foot * BEAT], [(roll() - 0.5) * 0.8, 1.1 + 0.9 * roll(), 0], 1.9 + roll(), 0.7, 2.2 + 1.2 * roll(), 0.15);
        }
    };
}
