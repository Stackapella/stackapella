// Where the land comes round the way (docs/fly-worlds-plan.md, "Flying through things"; Hillel, 2026-12-22: "can we also sometimes fly through
// things, ie under bridges, between mountains, close to the ground"): under a bridge or an arch of rock, between the walls of a gorge or stacks in
// the sea, down an avenue, low over water. Pure, unit-tested over many flights and songs (tests/flight-passes.test.js).
//
// It's built from the melody, never the other way round: the height you fly at is the note you sing. So first comes everything that has to go
// through: the plane, sung well off as well as true; the rings; the eye that follows; and every look from that eye to the plane and its next two
// rings. The opening is made to clear all of it. Nothing solid is ever in reach, so there's nothing to crash into.
//
// The squeeze sits in the breath between two phrases, and the view opens on the first note of the next.

import { eyeReach } from '../flight-camera.js';
import { frameOf, heightsOf, reachOfRing, viewOf } from '../flight-frame.js';
import { widestOf } from '../flight-reach.js';
import { everyNote, inThePicture, pathX, ringBeat } from '../kite-game.js';
import { dice } from './worlds.js';

const OFF = 8; // semitones a voice may be off before it's heard in another octave (kite-game.js)
const PLANE = 0.9; // half the plane
const EYE = 1.6; // room round the camera
/** The song's camera (kite-watercolor.js): how far over the middle of the song's own range, and how wide its lens is on a tall screen and a wide one. Low and wide, so the land goes by. */
export const LENS = { up: 1.1, tall: 60, wide: 48 };
// The eye goes a part of the way with the plane, a moment after it (flight-camera.js, `eyeReach`): that share of the plane's height, give or take, by what was sung in the last few seconds.
const [RIDES, GIVE, AFTER] = [0.24, 0.4, 2];
/** How low and how high the eye may be when the plane is at `beat`; `during(a, b)` the heights sung between two beats. */
const eyesOf = (course, during, beat) => {
    const { middle, reach } = frameOf(course);
    const most = eyeReach(reach);
    const heights = during(beat - AFTER / course.secondsPerBeat, beat + 0.5) ?? [middle];
    const near = (h) => middle + LENS.up + Math.max(-most, Math.min(most, RIDES * (h - middle)));
    return [Math.max(middle + LENS.up - most, near(Math.min(...heights)) - GIVE), Math.min(middle + LENS.up + most, near(Math.max(...heights)) + GIVE)];
};
const BACK = [9.4, 11, 14, 18, 23, 28]; // and behind the plane: a song's own distance, on any screen
const COMING = 8.5; // beats: from when what you'll fly through stands large in the picture
const FORK = 2.6; // a harmony's rings, to the side
const AIR = 1.2; // and past all of that, air
const LEAD = 1.5; // beats: what's overhead leaves the picture well before the plane is under it, so it stands past the note it opens on
const CLEAR = 14; // beats: and this far past the Red Canyon's end
const GATE = 1.8; // beats: a canyon has opened this long before a bridge
const PAST = 4; // and what stands to the sides goes sooner still, so walls and trees run on this much further

/** The kinds, and whether each is one opening at a beat (`gate`) or goes on for a while. `sunset`: it may stand before the sun as it goes down. */
export const KINDS = {
    bridge: { built: true, gate: true, sunset: true }, // under a great stone bridge
    arch: { gate: true, sunset: true }, // an arch the water cut in the rock
    gorge: { long: 11 }, // walls close in, and open
    canyon: { sunset: true }, // a stretch of country between two walls, for a phrase or more (canyon.js)
    stacks: { long: 11, sea: true, sunset: true }, // between rocks standing in the sea
    avenue: { long: 12 }, // tall trees either side
    skim: { long: 10, sunset: true }, // low over the water, or the grass
};


const OPEN = ['skim', 'avenue']; // nothing overhead, and room to look about

/** The nearest the eye ever is to the plane in a song: on a tall phone. */
const nearestOf = (course) => viewOf({ ...frameOf(course), lines: null }, { width: 390, height: 844, lens: LENS.tall }).distance * 0.85; // the lens widens now and then

/** The song's rings and its forks', each with its `room`, `[middle, radius]`, paint and all, at the widest it may open: a little over its note where it reaches further up than down. */
const ringsIn = (course) => {
    const roomOf = (midi, reach) => {
        const { up, down } = reachOfRing(course, midi, reach);
        return [heightsOf(course)(midi) + (up - down) / 2, (up + down) / 2 + 0.62];
    };
    return [...course.notes.map((note, i) => ({ ...note, x: 0, room: roomOf(note.midi, widestOf(course, i)) })), ...course.forks.map((note) => ({ ...note, x: FORK, room: roomOf(note.midi) }))];
};

/** Everything that passes through the land's cross-section at `beat`, as `[x, y]`, heights over the course's lowest note; with `approach`, the plane seen against it on the way there too. */
export function needs(course, beat, UNIT, BEAT, approach = false, across = false) {
    const y = heightsOf(course);
    const seconds = (s) => s / course.secondsPerBeat;
    const all = ringsIn(course);
    const sung = inThePicture(course); // a slide's notes too: the voice goes there
    const during = (from, to) => {
        const heights = sung.filter((note) => note.beat + note.length > from && note.beat < to).map((note) => y(note.midi));
        if (heights.length) return heights;
        return [y(sung.reduce((a, b) => (Math.abs(b.beat - from) < Math.abs(a.beat - from) ? b : a)).midi)];
    };
    const eyeX = (b) => pathX(b) * 0.85 + pathX(b + 3) * 0.15;
    const eyes = (b) => (across ? eyesOf(course, during, b).slice(1) : eyesOf(course, during, b));
    const backs = across ? [BACK[0], BACK.at(-1)] : BACK; // how far to the sides anything goes is the same however high the eye is, and furthest at either end
    const nearest = nearestOf(course);
    const points = [];
    const round = (x, h, r) => {
        for (let i = 0; i < 8; i++) points.push([x + Math.cos((i * Math.PI) / 4) * r, h + Math.sin((i * Math.PI) / 4) * r]);
    };
    // The plane itself, wherever a voice may hold it, on the tune's way or the harmony's.
    const near = during(beat - 1, beat + 1);
    const forked = course.forks.some((note) => note.beat + note.length > beat - 3 && note.beat < beat + 3);
    for (const x of forked ? [0, FORK] : [0]) for (const h of [Math.max(0, Math.min(...near) - OFF * UNIT), Math.max(...near) + OFF * UNIT]) round(pathX(beat) + x, h, PLANE);
    // The rings hanging in it.
    for (const note of all) if (Math.abs(ringBeat(note) - beat) < 1.2) round(pathX(ringBeat(note)) + note.x, ...note.room);
    // The eye, as it comes through after the plane.
    for (const back of backs) {
        const b = beat + back / BEAT;
        for (const h of eyes(b)) round(eyeX(b) + (forked ? FORK / 2 : 0), h, EYE);
    }
    // And every look through it: to the next two rings, and to the plane once it's beyond.
    const rings = [...all].sort((a, b) => ringBeat(a) - ringBeat(b));
    for (let b = beat - 16; b < beat + 8; b += 0.5) {
        const next = rings.filter((note) => ringBeat(note) > b).slice(0, course.forks.length ? 4 : 2).filter((note) => ringBeat(note) > beat);
        const flown = during(b - 0.5, b + 0.5);
        for (const eyeY of eyes(b)) for (const back of backs) {
            const eye = b - back / BEAT;
            if (eye >= beat) continue;
            const look = (x, h, at, r) => {
                const k = (beat - eye) / (at - eye);
                round(eyeX(b) + (x - eyeX(b)) * k, eyeY + (h - eyeY) * k, r * k);
            };
            for (const note of next) {
                const [h, r] = note.room;
                look(pathX(ringBeat(note)) + note.x, h, ringBeat(note), r);
            }
            if (b > beat) for (const h of [Math.min(...flown), Math.max(...flown)]) look(pathX(b), h, b, PLANE + 0.8);
        }
    }
    // And the plane before it gets there, as the eye sees it against what's coming: it flies toward the opening, never at the stone round it.
    for (let b = beat - COMING; approach && b <= beat; b += 0.5) for (const eyeY of eyes(b)) for (const back of [nearest, nearest * 1.4]) {
        const eye = b - back / BEAT;
        const k = (beat - eye) / (b - eye);
        const h = eyeY + (Math.max(...during(b - 0.25, b + 0.25)) - eyeY) * k;
        for (const side of [-1, 0, 1]) points.push([eyeX(b) + (pathX(b) - eyeX(b) + side * 0.95) * k, h + (0.45 - 0.35 * Math.abs(side)) * k]);
    }
    return points;
}

const corridors = new WeakMap();

/**
 * The room the whole song needs, beat by beat: `low(beat)`, how low the lowest of it comes (a ring's rim, the eye behind, any look to the next rings),
 * and `sides(beat)`, how far to the left and right it reaches. The land comes up under it and round it, and nothing of the land comes into it.
 */
export function corridor(course, UNIT, BEAT) {
    if (corridors.has(course)) return corridors.get(course);
    const y = heightsOf(course);
    const seconds = (s) => s / course.secondsPerBeat;
    const rings = ringsIn(course).map((note) => [ringBeat(note), pathX(ringBeat(note)) + note.x, ...note.room]).sort((a, b) => a[0] - b[0]);
    const sung = inThePicture(course);
    const from = -6;
    const n = (Math.ceil(course.beats) + 1 - from) * 2 + 1;
    const [low, left, right] = [new Float32Array(n).fill(Infinity), new Float32Array(n).fill(Infinity), new Float32Array(n).fill(-Infinity)];
    const mark = (beat, x, h, r) => {
        const i = Math.round((beat - from) * 2);
        if (i < 0 || i >= n) return;
        const off = x - pathX(beat);
        low[i] = Math.min(low[i], h - r);
        left[i] = Math.min(left[i], off - r);
        right[i] = Math.max(right[i], off + r);
    };
    const during = (a, b) => {
        let [min, max] = [Infinity, -Infinity];
        for (const note of sung) if (note.beat + note.length > a && note.beat < b) [min, max] = [Math.min(min, y(note.midi)), Math.max(max, y(note.midi))];
        return min > max ? null : [min, max];
    };
    let held = during(0, 4) ?? [0, 0];
    for (let b = 0; b <= course.beats + 1; b += 0.5) {
        held = during(b - 0.5, b + 0.5) ?? held;
        const eyeX = pathX(b) * 0.85 + pathX(b + 3) * 0.15;
        const looks = [[b, pathX(b), held[0], PLANE], ...rings.filter(([at]) => at > b).slice(0, 2)];
        for (const eyeY of eyesOf(course, during, b)) for (const back of [9.4, 14, 28]) {
            const eye = b - back / BEAT;
            for (const [at, x, h, r] of looks) for (let c = Math.ceil(eye * 2) / 2; c <= at; c += 0.5) {
                const k = (c - eye) / (at - eye);
                mark(c, eyeX + (x - eyeX) * k, eyeY + (h - eyeY) * k, 0.9 + (r - 0.9) * k);
            }
        }
    }
    for (const [at, x, h, r] of rings) for (const c of [Math.floor(at * 2) / 2, Math.ceil(at * 2) / 2]) mark(c, x, h, r);
    for (let i = 1; i < n; i++) if (low[i] === Infinity) [low[i], left[i], right[i]] = [low[i - 1], left[i - 1], right[i - 1]];
    for (let i = n - 2; i >= 0; i--) if (low[i] === Infinity) [low[i], left[i], right[i]] = [low[i + 1], left[i + 1], right[i + 1]];
    const read = (table) => (beat) => {
        const f = Math.min(n - 1.001, Math.max(0, (beat - from) * 2));
        const i = Math.floor(f);
        return table[i] + (table[i + 1] - table[i]) * (f - i);
    };
    const [l, r] = [read(left), read(right)];
    const made = { low: read(low), sides: (beat) => ({ left: pathX(beat) + l(beat), right: pathX(beat) + r(beat) }) };
    corridors.set(course, made);
    return made;
}

/** The least opening round them: its middle, its half width, where its sides end and its curve begins, and how high that rises. */
export function opening(points, least = 7) {
    const xs = points.map(([x]) => x);
    const x = (Math.min(...xs) + Math.max(...xs)) / 2;
    const half = Math.max(least, (Math.max(...xs) - Math.min(...xs)) / 2 + AIR);
    const rise = half * 0.92;
    const spring = Math.max(...points.map(([px, py]) => py + AIR - rise * Math.sqrt(Math.max(0, 1 - ((px - x) / half) ** 2))));
    return { x, half, spring, rise, crown: spring + rise };
}

/** How high the opening is, `dx` from its middle; nothing outside it. */
export const under = (gate, dx) => (Math.abs(dx) >= gate.half ? -Infinity : gate.spring + gate.rise * Math.sqrt(1 - (dx / gate.half) ** 2));

/**
 * This flight's own: `[{ kind, beat, from, to, ... }]`, `beat` where it opens. `through` the kinds it may meet, likeliest first; `red`: its canyon is the Red one, which has its place before the others do; `lips` the
 * brinks and walls (lay.js) and `avoid` the beats of a world's own wonders and a flight's moments (wonders/moments.js, `{ from, to, stage }`), which it keeps clear of; `herds` where a herd runs along the way, `{ from, to }`: never into the Red Canyon, with rock across it; `lowest(a, b)` the lowest ring of a stretch.
 */
export function passesFor({ course, through, canyon = false, red = false, seed, lips, climb, avoid = [], herds = [], BEAT, UNIT, lowest }) {
    if (!through.length && !canyon) return [];
    const roll = dice(seed ^ 0x5bd1);
    const seconds = course.beats * course.secondsPerBeat;
    const most = Math.max(1, Math.min(4, Math.round(seconds / 26 + (roll() - 0.5) * 0.8)));
    const apart = Math.max(11, 14 / course.secondsPerBeat);
    /** Room for it: not in the first picture, nor in the last, nor on a brink; and while the land climbs back from one, only what can stand that deep. */
    const open = (from, to, gate) => from >= 12 && to <= course.beats - 7
        && lips.every((lip) => (lip.up ? to < lip.beat - 6 || from > lip.beat + 12 : to < lip.beat - 6 || from > lip.beat + 5 + climb * (gate ? 0.5 : 0.3)));
    // A wonder's note is only better left alone; a moment has its time to itself, but for low water under one in the sky, and a small one goes well with either.
    const points = avoid.filter((one) => typeof one === 'number');
    const met = (from, to, kind) => avoid.some((one) => from < one.to + 2 && to > one.from - 2 && !(kind === 'skim' && one.stage === 'sky') && !(OPEN.includes(kind) && one.tier === 'often'));
    // Each breath between two phrases, or any note held long enough to be one.
    const starts = course.phrases.map(([a]) => a);
    const sung = everyNote(course.notes);
    const spots = sung.slice(1).map((note, i) => {
        const [last, first] = [ringBeat(sung[i]), ringBeat(note)];
        const begins = starts.some((a) => Math.abs(a - note.beat) < 1.01);
        const beat = first + LEAD;
        const wonder = Math.min(99, ...points.map((b) => Math.abs(b - beat)));
        return { beat, share: beat / course.beats, gap: first - last, begins, worth: roll() + (begins ? 0.4 : 0) + (wonder < 6 ? -0.7 : 0) };
    }).filter(({ gap, begins }) => gap >= (begins ? 0.95 : 1.9)).sort((a, b) => b.worth - a.worth);

    // What it is comes first, and then where, so the likeliest isn't always whatever fits the first gap.
    const made = [];
    for (const kind of through) {
        if (made.length >= most) break;
        if (canyon && (kind === 'gorge' || kind === 'stacks')) continue; // the canyon is theirs too, and longer
        const { long: runs = 0, gate: single = false, sunset = false } = KINDS[kind];
        const [before, after] = single ? [1.2, 1.2] : [runs - PAST, PAST];
        const spot = spots.find(({ beat, share }) => (sunset || share < 0.6 || share > 0.8) && open(beat - before, beat + after, single) && !met(beat - before, beat + after, kind)
            && made.every((pass) => Math.abs(pass.beat - beat) >= apart && (pass.from > beat + after + 3 || pass.to < beat - before - 3)));
        if (!spot) continue;
        const { beat } = spot;
        const { gate, long = 0 } = KINDS[kind];
        const pass = { kind, beat, from: beat - (gate ? 1.2 : long - PAST), to: beat + (gate ? 1.2 : PAST), seed: Math.floor(roll() * 1e6) };
        if (gate) Object.assign(pass, opening(needs(course, beat, UNIT, BEAT, true), kind === 'arch' ? 7.4 : 6.8));
        if (kind === 'bridge') Object.assign(pass, { deck: pass.crown + 1.6, bank: pass.half + 21 }); // its road, and where the hills either side come up to it
        else {
            if (kind !== 'gorge' && kind !== 'stacks') pass.level = lowest(pass.from - 9, pass.to + 11) - 4.4; // the land comes up under you
        }
        if (!gate && kind !== 'skim') sided(pass);
        made.push(pass);
    }
    if (canyon) {
        // Round the others if there's room; if not, without the last of them. The Red Canyon opens on open country: nothing built or arched is near either end of it.
        const others = red ? made.splice(0) : [];
        let pass = canyonFor();
        made.push(...others.filter((one) => !pass || one.from > pass.to + CLEAR || one.to < pass.from - CLEAR));
        while (!pass && made.length > 1) { made.pop(); pass = canyonFor(); }
        if (pass) made.push(sided(pass));
    }
    return made.sort((a, b) => a.beat - b.beat);

    /** Its sides, beat by beat: as near the way as everything that goes through allows. */
    function sided(pass) {
        pass.sides = [];
        for (let b = pass.from - 3; b <= pass.to + 4; b += 1) {
            const points = needs(course, b, UNIT, BEAT, false, true);
            const xs = points.map(([x]) => x);
            const [least, air] = pass.kind === 'canyon' ? [3.2, 0.8] : [4, AIR]; // a canyon's are as near as can be: both have to be in a phone's picture
            pass.sides.push({ beat: b, left: Math.min(...xs, pathX(b) - least) - air, right: Math.max(...xs, pathX(b) + least) + air, top: Math.max(...points.map(([, h]) => h)) });
        }
        pass.top = Math.max(...pass.sides.map((side) => side.top));
        return pass;
    }

    /** The longest stretch free for it, from a phrase to about two, that opens as the tune is high, so you climb out of it, or onto a bridge or an arch at its end. */
    function canyonFor() {
        const own = dice(seed ^ 0x2c9b);
        const [least, long] = [Math.max(9, 8.5 / course.secondsPerBeat), Math.max(12, 17 / course.secondsPerBeat)];
        const midis = sung.map((note) => note.midi);
        const high = Math.max(...midis) - (Math.max(...midis) - Math.min(...midis)) * 0.25;
        let best = null;
        const ends = [...sung.filter((note) => note.midi >= high).map((note) => ringBeat(note) + 1), ...made.filter(({ half }) => half).map((gate) => gate.from - GATE)];
        for (const to of ends) {
            if (to > course.beats - 9) continue;
            for (let from = to - long; from <= to - least; from += 0.5) {
                if (from < 7.5) continue;
                if (made.some((pass) => (pass.half ? to > pass.from - GATE + 0.01 && from < pass.to + 3 : to > pass.from - 7 && from < pass.to + 6))) continue;
                if (lips.some((lip) => lip.up && to > lip.beat - 8 && from < lip.beat + 13) || points.some((b) => b > from - 3 && b < to + 3) || met(from, to) || (red && herds.some((herd) => from < herd.to && to > herd.from))) continue;
                const worth = (to - from) / long + own() * 0.5;
                if (!best || worth > best.worth) best = { from, to, worth };
            }
        }
        return best && { kind: 'canyon', ...(red ? { red: true } : {}), beat: best.to, from: best.from, to: best.to, lie: own(), seed: Math.floor(own() * 1e6) };
    }
}

const smooth = (x) => {
    const t = Math.min(1, Math.max(0, x));
    return t * t * (3 - 2 * t);
};

/** How far a low stretch's land has come up at `beat`, 0 to 1. */
export const raised = (pass, beat) => smooth((beat - pass.from + 9) / 9) * (1 - smooth((beat - pass.to) / 11));

/** Whether something to be put at `x`, `beat` would stand in one, or before it: `path` the way there. */
export const beside = (passes, x, beat, path, r = 0) => passes.some((pass) => pass.kind !== 'skim' && beat > pass.from - 1.4 - r / 3.5 && beat < pass.to + 1.4 + r / 3.5 && Math.abs(x - path) < (pass.kind === 'bridge' ? 46 : pass.kind === 'gorge' ? 62 : 26) + r);

// Seconds before you're under a bridge or an arch when it's whole, and when there's nothing of it yet: near, past a canyon's bend; anywhere else it comes out of
// the haze from far away.
const [NEAR, FAR] = [[6.4, 9.2], [10, 16]];
/**
 * How far off the lens a bridge or an arch is whole, and how far off there's nothing of it yet (build.js washes it in between the two). There's none in the game's first
 * picture. For a film (`afar`) it stands there from the first, small and pale in the haze, as real things do; past a canyon's bend it still comes only as that straightens.
 */
export function washedIn({ passes, secondsPerBeat, BEAT, afar = false }) {
    const [near, none] = NEAR.map((s) => 15 + (Math.min(14, Math.max(7, s / secondsPerBeat)) + (s > 7 ? 2 : 0)) * BEAT);
    if (passes.some((pass) => pass.kind === 'canyon')) return [near, none];
    if (afar) return [1e5, 2e5];
    const first = Math.min(...passes.filter((pass) => pass.half).map((pass) => pass.beat)) * BEAT + 24; // the first of them, as you wait in the grass (`notYet`, paint.js)
    const [a, b] = FAR.map((s) => 15 + Math.min(24, s / secondsPerBeat) * BEAT);
    const begun = Math.max(none, Math.min(b, first));
    return [Math.max(near, Math.min(a, begun * 0.66)), begun];
}

/** How far a long one has closed in at `beat`, 0 to 1: slowly in, and out at once. */
export const closed = (pass, beat) => smooth((beat - pass.from) / 3.4) * (1 - smooth((beat - pass.to + 0.2) / 2.2));

/**
 * The way through for whatever flies or runs along with you: `x`, `y` brought inside the opening as it comes to one, `r` its own reach. It draws in over
 * a few beats before and lets go after, so a flock goes under the arch with you and never through its stone.
 */
export function within(passes, x, y, beat, r = 1.2) {
    for (const pass of passes) {
        if (pass.kind === 'skim' || beat < pass.from - 5 || beat > pass.to + 5) continue;
        const k = smooth((beat - pass.from + 5) / 4) * (1 - smooth((beat - pass.to - 1) / 4));
        const { left, right } = pass.half ? { left: pass.x - pass.half, right: pass.x + pass.half } : sides(pass, beat);
        const inside = Math.min(right - r, Math.max(left + r, x));
        x += (inside - x) * k;
        if (pass.half) y += (Math.min(y, under(pass, inside - pass.x) - r) - y) * k;
    }
    return [x, y];
}

/** Its sides at `beat`: `{ left, right }`, where the way's own room ends. */
export function sides(pass, beat, into = {}) {
    const f = Math.min(pass.sides.length - 1.001, Math.max(0, beat - pass.sides[0].beat));
    const [a, b] = [pass.sides[Math.floor(f)], pass.sides[Math.floor(f) + 1]];
    const k = f - Math.floor(f);
    into.left = a.left + (b.left - a.left) * k;
    into.right = a.right + (b.right - a.right) * k;
    return into;
}
