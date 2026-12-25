// A canyon: a stretch of country, not a gate (docs/fly-worlds-plan.md, "Flying through things"; Hillel, 2026-12-22: "we can have the plane fly through
// canyons"). For a phrase or more the rock closes in on both sides and winds with the way, the river on its floor: a wall comes close on one hand while
// the other stands back, and then they change over. Its rim is near the song's highest notes, so on low ones you're deep between the walls and on high
// ones you look out over them. `surface` is one wall as a shape, pure: lay.js lays the land behind it, passages.js paints it, falls.js pours a fall down it.

import { frameOf, heightsOf, radiusOf, reachOfRing, unitOf } from '../flight-frame.js';
import { widestOf } from '../flight-reach.js';
import { pathX, ringBeat } from '../kite-game.js';
import { formationAt, FORMATIONS, LOWS } from './formations.js';
import { closed, sides } from './passes.js';

const smooth = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const WAVE = 8.4; // beats from one wall's coming close to its coming close again
const BACK = 1.5; // how far the other stands back meanwhile

/** 1 where a wall comes closest, 0 where it stands back. */
const nears = (pass, beat, hand) => 1 - Math.max(0, hand * Math.sin(((beat - pass.from) / WAVE + pass.lie) * Math.PI * 2)) ** 0.8;
/** How far a wall stands back from the room you need at `beat`, `hand` -1 or 1: winding, and wide open at either end. */
export const back = (pass, beat, hand) => 0.5 + (pass.red ? 1.1 : 0) + BACK * (1 - nears(pass, beat, hand)) + 12 * (1 - closed(pass, beat));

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

// The Red Canyon (docs/fly-other-worlds-plan.md): its rock stands across the way in one great formation, and a low one (formations.js). You go through the tall one: an arch, a window, a bridge, or two towers with a
// boulder caught between them. It stands where a long note is, its opening far larger than the ring that hangs in it, and high and low enough for all the notes sung near it. The low one you go over: it stands where the
// tune is high, or goes up, its top under the ring of a note held long enough to carry you across.
const FROM = 84; // world units off: farther than that, the haze has all of it
const NEAR = 6; // beats before it and after, whose notes its opening has room for
const OVER = 2.4; // world units kept clear over the highest of them
const LONG = 1.1; // seconds: a note shorter than this has none, but for a line's first
const BEHIND = 0.35; // world units its middle is past its ring
const APART = 7.5; // beats from one to the other: the farther is out of the haze only once you're at the nearer, so the two are never one tangle
const TALL = Object.keys(FORMATIONS);
const LOW = Object.keys(LOWS);

const SKIM = 0.9; // world units over a low one's top the lowest voice's plane goes
const UNDER = 0.6; // and its top is this far under the lowest edge of every ring by it, so a plane in its ring never meets it
const PAST = 0.9; // beats its middle is past its ring: the ring hangs over its near edge
const [BEFORE, AFTER] = [0.95, 1.3]; // beats of it, before its middle and after
const STANDS = 2.8; // world units: with less than that over the river it's a stone, not a formation
const MOST = 7.2; // and no higher than this
const SILL = 6.5; // over the river, a window's own, and what the lowest ring by it needs

/** Is `asked`, or what's dealt, one of these, for `?canyon=` and a flight's own (books/6.js). */
const oneOf = (kinds, asked, dealt, lie) => (kinds.includes(asked) ? asked : kinds.includes(dealt) ? dealt : kinds[Math.floor(lie * 7.7 * kinds.length) % kinds.length]);

/**
 * What stands in a canyon: `[{ index, beat, z, x, y, kind, at, lie, fine, comes, over }]` by beat, at most one tall and one low. `at`, where its rock is (formations.js); `fine` for a large picture; `comes` how far off
 * the first of it is out of the haze; `over`, for a low one, the height a plane is carried at. `rock`: which ones this flight was dealt, and which has its place first; `asked`, to look at one.
 */
export function ribsOf({ pass, course, noise, water, large = false, rock = null, asked = null, BEAT }) {
    if (course.free || course.forks.length) return []; // not yet with a harmony's way beside
    const lie = (pass.lie * 37) % 1;
    const tall = oneOf(TALL, asked, rock?.tall, lie);
    const low = oneOf(LOW, asked, rock?.low, (lie * 3.1) % 1);
    const first = LOW.includes(asked) || (!TALL.includes(asked) && rock?.first === 'low') ? 'low' : 'tall';
    const given = { pass, course, noise, water, large, BEAT };
    const [talls, lows] = [tallsIn(given, tall), lowsIn(given)];
    // Both where there's room for both, each as good a place as can be; else the one that comes first.
    let pair = null;
    for (const a of talls) for (const b of lows) {
        const worth = a.worth + b.worth;
        if (Math.abs(a.beat - b.beat) >= APART && (!pair || worth > pair.worth)) pair = { a, b, worth };
    }
    const alone = first === 'low' ? !lows.length : talls.length > 0;
    const found = [(pair ? pair.a : alone ? talls[0] : null), (pair ? pair.b : alone ? null : lows[0])];
    const built = [found[0] && tallAt(given, tall, found[0]), found[1] && lowAt(given, low, found[1])].filter(Boolean).sort((a, b) => a.beat - b.beat);
    if (built[1]) built[1].comes = Math.min(FROM, built[0].z - built[1].z + 14);
    return built;
}

/** Where it stands between its walls, `beat` where its middle is. */
function stood({ pass, noise, water, large, BEAT }, kind, beat, lie, more) {
    const x = pathX(beat);
    const [left, right] = [x - footOf(pass, beat, -1), footOf(pass, beat, 1) - x];
    const pour = pourOf(pass);
    const flip = pour && Math.abs(pour.beat - beat) < 2 ? pour.hand < 0 : left > right; // it springs from the nearer wall, and never where the stream comes down
    return { z: -beat * BEAT, x, kind, lie, fine: large, comes: FROM, at: formationAt(kind, { x, left, right, floor: water(beat), narrow: !large, flip, noise, lie, ...more }) };
}

/** The notes a tall one could stand at, the best first. */
function tallsIn(given, asked) {
    const { pass, course, noise, water, BEAT } = given;
    const yOf = heightsOf(course);
    const rims = (beat) => Math.min(...[-1, 1].flatMap((hand) => [-0.5, 0.6].map((on) => rimOf(course, noise, pass, beat + on, hand))));
    const worth = ({ beat, seconds }) => seconds - Math.abs(beat - (pass.from + pass.to) / 2) * 0.1;
    const all = course.notes.map((note, index) => ({ index, beat: ringBeat(note), y: yOf(note.midi), seconds: note.length * course.secondsPerBeat, starts: course.phrases.some(([a]) => Math.abs(a - note.beat) < 0.01) }))
        .filter(({ beat, seconds, starts }) => beat > pass.from + 4 && beat < pass.to - 4 && (seconds >= LONG || starts))
        .map((one) => { const near = course.notes.filter((note) => Math.abs(ringBeat(note) - one.beat) < NEAR).map((note) => yOf(note.midi)); return { ...one, lowest: Math.min(...near), high: Math.max(...near) + OVER }; })
        .filter(({ beat, high }) => rims(beat) > high + 7) // toward its ends the canyon is low, and it would stand there alone
        .map((one) => ({ ...one, worth: worth(one) }))
        .sort((a, b) => b.worth - a.worth);
    const sills = asked === 'window' ? all.filter(({ beat, lowest }) => lowest > water(beat) + SILL) : []; // under every ring near it
    return sills.length ? sills : all;
}

function tallAt(given, asked, { index, beat, y, high, lowest }) {
    const { pass, water, BEAT } = given;
    const sill = lowest > water(beat) + SILL;
    const lie = (pass.lie * 37 + index * 0.618) % 1;
    return { index, y, over: null, ...stood(given, asked === 'window' && !sill ? 'bridge' : asked, beat + BEHIND / BEAT, lie, { high, low: lowest }), beat };
}

/** The notes a low one could stand by, the best first, and how high its top may come there. */
function lowsIn(given) {
    const { pass, course, water, BEAT } = given;
    const yOf = heightsOf(course);
    const { middle } = frameOf(course);
    const unit = unitOf(course);
    const notes = course.notes.map((note, index) => {
        const reach = widestOf(course, index);
        return { index, from: note.beat, to: note.beat + note.length, ring: ringBeat(note), y: yOf(note.midi), foot: yOf(note.midi) - Math.max(reach.down * unit, radiusOf(reachOfRing(course, note.midi, reach), course.tolerance * unit)) };
    });
    const all = [];
    for (const [i, one] of notes.entries()) {
        const beat = one.ring + PAST;
        if (beat < pass.from + 3 || beat > pass.to - 3) continue;
        let top = Infinity;
        for (const { from, to, foot } of notes) if (from < beat + AFTER && to > beat - BEFORE + 0.05) top = Math.min(top, foot - UNDER); // no note of the song's own runs into it
        // From where you see it coming, it's under the line to every ring that's shown: this note's, and the next.
        const eye = middle + 0.6;
        const next = notes[i + 1];
        if (next) for (let off = 12; off < 13 + (one.ring - (notes[i - 1]?.ring ?? one.ring - 3)) * BEAT; off += 2) top = Math.min(top, eye + (next.foot - 0.3 - eye) * (off / (off + (next.ring - beat) * BEAT + 2)) - 0.25);
        top = Math.min(top, middle - 0.5, water(beat) + MOST); // the country beyond is seen over it
        const stands = top - water(beat);
        if (stands < STANDS) continue;
        const rise = one.y - (notes[i - 1]?.y ?? one.y);
        const worth = Math.min(stands, 6) + 0.7 * Math.min(4, Math.max(0, rise)) - 1.2 * Math.max(0, one.foot - top - 1.2) - 0.08 * Math.abs(beat - (pass.from + pass.to) / 2);
        all.push({ index: one.index, y: one.y, beat, top, worth });
    }
    return all.sort((a, b) => b.worth - a.worth);
}

function lowAt(given, kind, { index, y, beat, top }) {
    const { pass } = given;
    return { index, y, beat, over: top + SKIM, ...stood(given, kind, beat, (pass.lie * 53 + index * 0.618) % 1, { top, high: top, low: top }) };
}

/** The height a plane is carried at over a canyon's low rock, at `beat`: up its near side as its note begins, and down after it. -Infinity where there's none. */
export function carriedOver(ribs, beat, water) {
    let high = -Infinity;
    for (const { beat: at, over } of ribs) {
        if (over === null || beat < at - BEFORE - 0.45 || beat > at + AFTER + 0.8) continue;
        const on = smooth((beat - at + BEFORE + 0.45) / 0.45) * (1 - smooth((beat - at - AFTER) / 0.8));
        if (on > 0) high = Math.max(high, water + (over - water) * on);
    }
    return high;
}

/**
 * How much of a rib's paint is left at `at`, 0 none to 1 whole, for an eye at `eye` and what has to be seen past it: `[x, y, z, r]` each, the plane first, then
 * the rings to come. The shader's own rule (build.js, `leftOf`), here for the tests: where it lies between the eye and one of them, it's thinned away; and once you're through
 * `rib` all of it goes together, however near or far its parts are: slice by slice, the last of it was a thin red rim that hung in the sky.
 */
export function leftOf(at, eye, seen, rib) {
    const nearer = (z) => (eye[2] - at[2]) / Math.max(0.01, eye[2] - z); // 1 as far off as what's at `z`, 0 at the eye
    let left = 1 - smooth((1 - (eye[2] - rib.z + FAR_SIDE) / Math.max(0.01, eye[2] - seen[0][2]) - goesAt(rib)) / GOING);
    for (const [i, [x, y, z, r]] of seen.entries()) {
        if (!(r > 0)) continue;
        const k = nearer(z);
        const tall = i === 0 && rib.over !== null ? FLAT : 1;
        const off = Math.hypot(at[0] - eye[0] - (x - eye[0]) * k, (at[1] - eye[1] - (y - eye[1]) * k) * tall) / Math.max(0.04, k);
        left *= 1 - (1 - smooth((off - r) / Math.min(1.4, r))) * smooth((1 - k) / 0.07);
    }
    return left;
}

/** How much wider than tall the plane is. Over a low rock only as much is opened: a round place under it was a hole in the stone it's carried over, with the river in it. */
export const FLAT = 2.2;
/** How far behind the middle of a formation its far side is. */
export const FAR_SIDE = 3.6;
/** How far past its far side you are when it begins to go, as a share of the way from the plane to the eye, and how much more of that it takes. A low one is under you, nearly out of the picture by then. */
export const goesAt = ({ over }) => (over === null ? 0.12 : 0.25);
export const GOING = 0.22;

/** How far off one that `comes` out of the haze is all there. */
export const wholeFrom = (comes) => comes - (comes < 60 ? 9 : 24);

/**
 * How near a rib is to going thin anywhere, from the eye `[x, y, z]`, with the plane at `plane` along the way: 0, it's whole; 1, some of it is thin or may be; null, there's nothing of it to see. It comes to 1 before `leftOf` takes the first of
 * it away, or while it still comes out of the haze.
 */
export function thinOf({ z, comes, at, over }, eye, plane, seen) {
    const far = eye[2] - z;
    const haze = 26 * (1 - smooth(-eye[2] / 24)); // paint.js, notYet
    if (far + haze > comes + 5) return null;
    const before = Math.max(0.01, eye[2] - plane);
    const past = 1 - (far + FAR_SIDE) / before; // how far you're past its far side
    if (past > goesAt({ over }) + GOING + 0.03) return null; // gone by
    let thin = Math.max(smooth((Math.hypot(far, 18) + haze - wholeFrom(comes) + 9) / 5), smooth((past - goesAt({ over }) + 0.17) / 0.15));
    for (const [sx, sy, sz, sr] of seen) {
        const k = far / Math.max(0.01, eye[2] - sz);
        if (!(sr > 0) || k > 1.02) continue;
        const [mx, my, reach] = [eye[0] + (sx - eye[0]) * k, eye[1] + (sy - eye[1]) * k, (sr + Math.min(1.4, sr)) * k];
        let over = at.solid(mx, my); // how far into its rock what's to be seen reaches: its edge is rough, so all round
        for (let a = 0; a < 16; a++) over = Math.max(over, at.solid(mx + Math.cos(a * 0.3927) * reach * (a % 2 ? 1 : 0.55), my + Math.sin(a * 0.3927) * reach * (a % 2 ? 1 : 0.55)));
        thin = Math.max(thin, smooth((over + 0.9) / 0.7) * smooth(sr / 0.9)); // a ring that has only begun to come has hardly begun to be in the way
    }
    return thin;
}
