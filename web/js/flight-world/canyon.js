// A canyon: a stretch of country, not a gate (docs/fly-worlds-plan.md, "Flying through things"; Hillel, 2026-12-22: "we can have the plane fly through
// canyons"). For a phrase or more the rock closes in on both sides and winds with the way, the river on its floor: a wall comes close on one hand while
// the other stands back, and then they change over. Its rim is near the song's highest notes, so on low ones you're deep between the walls and on high
// ones you look out over them. `surface` is one wall as a shape, pure: lay.js lays the land behind it, passages.js paints it, falls.js pours a fall down it.

import { frameOf } from '../flight-frame.js';
import { ringBeat } from '../kite-game.js';
import { closed, sides } from './passes.js';

const smooth = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const WAVE = 8.4; // beats from one wall's coming close to its coming close again
const BACK = 1.5; // how far the other stands back meanwhile

/** 1 where a wall comes closest, 0 where it stands back. */
const nears = (pass, beat, hand) => 1 - Math.max(0, hand * Math.sin(((beat - pass.from) / WAVE + pass.lie) * Math.PI * 2)) ** 0.8;
/** How far a wall stands back from the room you need at `beat`, `hand` -1 or 1: winding, and wide open at either end. */
export const back = (pass, beat, hand) => 0.5 + BACK * (1 - nears(pass, beat, hand)) + 12 * (1 - closed(pass, beat));

const room = {};
/** Where a wall's foot stands. */
export const footOf = (pass, beat, hand) => { const { left, right } = sides(pass, beat, room); return (hand > 0 ? right : left) + hand * back(pass, beat, hand); };

/** The floor between the walls: its middle, and half its width. */
export const floorOf = (pass, beat) => { const [a, b] = [footOf(pass, beat, -1), footOf(pass, beat, 1)]; return { middle: (a + b) / 2, half: (b - a) / 2 }; };

/**
 * How high its rim is. At its mouth and at its end that's a little under the song's highest note, so there you come out over it; between, each wall stands
 * tallest where it comes closest, a great prow on one hand and then the other, in broken steps.
 */
export const rimOf = (course, noise, pass, beat, hand) => {
    const { middle, reach } = frameOf(course);
    const deep = smooth((beat - pass.from) / 4.5) * (1 - smooth((beat - pass.to + 6) / 5.5));
    const steps = Math.round(noise(beat * 0.3, hand * 9 + pass.lie * 40) * 2.4) / 1.6; // it breaks off in blocks
    return middle + reach * 0.86 - 0.5 + deep * (14 + 4 * smooth(nears(pass, beat, hand) * 1.1 - 0.1) + 0.6 * steps) + 0.6 * steps;
};

// The wall's own profile, from its foot: how far up, and how far out it leans by then. Two ledges, where trees find a hold.
const PROFILE = [[0, 0], [0.1, 0.12], [0.3, 0.3], [0.33, 0.95], [0.5, 1.05], [0.66, 1.2], [0.69, 1.75], [0.86, 1.85], [1, 2.0]];
export const LEDGES = [0.33, 0.69];
export const LEAN = 2; // how far out the rim is from the foot

const leanAt = (h) => { let i = 0; while (i < PROFILE.length - 2 && h > PROFILE[i + 1][0]) i++; const [[a, x], [b, y]] = [PROFILE[i], PROFILE[i + 1]]; return x + (y - x) * ((h - a) / (b - a)); };

/** One wall: `(beat, h)` to `[x, y, z]`, `h` 0 at its foot and 1 at its rim. Ribs and folds only ever stand further back. */
export function surface({ pass, hand, course, noise, floor, BEAT }) {
    return (beat, h) => {
        const k = closed(pass, beat);
        const [low, high] = [floor(beat) - 1.4, rimOf(course, noise, pass, beat, hand)];
        const rib = 0.4 * (1 + noise(beat * 1.35, hand * 7 + pass.lie * 50 + h * 0.7)) + 0.22 * (1 + noise(beat * 3.1, hand * 3 + h * 2.4));
        return [footOf(pass, beat, hand) + hand * (rib + leanAt(h) * (0.85 + 0.3 * noise(beat * 0.6, 30 + hand))), low + (high - low) * h * smooth(k * 1.15), -beat * BEAT];
    };
}

/** Where a side stream comes down: in the bend where one wall, having stood back, comes round to face you. */
export function pourOf(pass) {
    let best = null;
    for (const hand of [-1, 1]) for (let beat = pass.from + 4; beat < pass.to - 1.5; beat += 0.25) {
        const comes = back(pass, beat, hand) - back(pass, beat + 1, hand);
        const worth = comes - Math.abs(beat - (pass.from * 0.45 + pass.to * 0.55)) * 0.15;
        if (comes > 0.3 && (!best || worth > best.worth)) best = { hand, beat, worth };
    }
    return best;
}

/**
 * How far off the lens its bend begins: past the next two rings, always (index.js, paint.js's `bent`). `(beat, at, eyeZ)`; it looks a little ahead and is
 * evened out, so it never jumps as a ring goes by.
 */
export function bendsFrom({ course, BEAT }) {
    const rings = course.notes.map(ringBeat).sort((a, b) => a - b);
    const second = (beat) => rings.filter((at) => at > beat)[1] ?? beat + 4;
    const n = Math.ceil(course.beats) * 2 + 2;
    const need = Array.from({ length: n }, (_, i) => second(i / 2) - i / 2);
    const most = need.map((_, i) => Math.max(...need.slice(Math.max(0, i - 3), i + 4)));
    const even = most.map((_, i) => { const near = most.slice(Math.max(0, i - 2), i + 3); return near.reduce((a, b) => a + b, 0) / near.length; });
    return (beat, at, eyeZ) => {
        const f = Math.min(n - 1.001, Math.max(0, beat * 2));
        const i = Math.floor(f);
        const ahead = even[i] + (even[i + 1] - even[i]) * (f - i);
        return eyeZ + (at + ahead) * BEAT + 1.5;
    };
}

/** Its profile's own heights, for whoever builds it. */
export const STEPS = PROFILE.map(([h]) => h);
