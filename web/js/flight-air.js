// The life in Fly the Song's paper airplane (docs/kite-game-plan.md, "The plane"; Hillel, 2026-12-22: "give a bit more 'life' to the plane"): how
// a folded sheet sits on real air. Its shape, paper and size stay as they are, and so does its place: its height is the pitch that's sung, so
// everything here is in its attitude and in the flex of its wings.
//
// Its nose is the pitch's own movement (Hillel, 2026-12-22: "make the angle of the plane better match the changes in the pitch"): up while the voice
// rises, down while it falls, more for a leap than for a step, and level on a held note. It never turns or rolls with the pitch: the sway is the
// wind's. Its wings give under a climb and ease at the top; each tip
// makes small corrections of its own; a caught ring lifts it, a wobble in the voice flutters it, a long note rocks it slowly, and when the voice
// stops it tips from side to side like a leaf. On the grass the wind gets under one wing, then the other. Nothing of it repeats: the air is rolled
// as it goes. Pure, no three.js; with reduced motion the plane only banks and noses, as steadily as before.
//
//   const air = flightAir({ still, roll })                      `roll()` a number from 0 to 1, the flight's own dice
//   air.step({ aim, from, speed, voice, wanted, held, shake, song, near, rest, dt })
//   air.nose, .lean, .swing                                     where its nose, wings and tail want to be, in radians: the plane goes there with `give`
//   air.drift                                                   how far the wind has it to a side, in world units
//   air.shaken                                                  how much of a wobble shows, 0 to 1: a move from note to note isn't one
//   air.left, .right                                            how far each wing's tip is lifted, in the plane's own units
//   air.breeze                                                  the wind at its edge on the grass, -1 to 1, the side it's on
//   air.caught()                                                through a ring

//   movesTo({ ahead, from, heard, soon, part, beat })           what the nose goes by, and nearRing(part, beat) what the wind does: `part` that plane's own (flight-middle.js)

import { noteAt, ringBeat } from './kite-game.js';

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

/** A spring that goes a little past and settles (`damp` under 1), in steps small enough for a slow phone's frame. */
export function give(s, target, omega, damp, dt) {
    const n = Math.max(1, Math.ceil(dt * 120));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
        s.v += ((target - s.x) * omega * omega - 2 * damp * omega * s.v) * h;
        s.x += s.v * h;
    }
    return s.x;
}
const at = () => ({ x: 0, v: 0 });

/** Air that wanders: a new place to lean every so often, never the same wait or the same way twice, and eased to. */
function wander(roll, [soonest, latest], omega) {
    const s = at();
    let [left, to] = [0, 0];
    return (dt) => {
        left -= dt;
        if (left <= 0) {
            left = soonest + (latest - soonest) * roll();
            const size = 0.35 + 0.65 * roll();
            to = to > 0 ? -size : size; // to the other side, so it never piles up on one
        }
        return give(s, to, omega, 0.8, dt);
    };
}

/**
 * The nose. It points from where the plane is to where the voice is, so it goes first, the plane follows it, and it comes level as they arrive
 * (Hillel, 2026-12-22: "it should look realistic, like an actual plane, the plane drops but isn't pointed down so feels off"), and never by much
 * ("dont over do it, make it feel natural as possible on the ups/downs"). `up`, `down`: the most it ever turns, near it only for an octave, half
 * way at about `far` world units: a step barely tips, a third leans. Down is less than what would show its underside. `calm`: a voice that wavers
 * this far is no move. `weight`: the spring it goes there on, quicker into a move than out of it, as paper settles; `gives`: how far that goes past.
 */
export const TILT = { up: 0.6, down: 0.28, far: 4.2, calm: 0.16, weight: [17, 9], gives: 0.86 };

const [EYES, HINT] = [0.16, 0.3]; // seconds a pilot sees a ring coming, and how much of the way there the nose tips before it's sung

/**
 * How far, up, in semitones, a plane at `from` is about to go: to the pitch that's `heard` this very moment, `ahead` of it. Flown again, to the one just coming (`soon`,
 * flight-line.js, SOONER). Live nobody knows that (`soon` undefined), so with the voice on its note it only tips a little toward the next, and the voice does the rest.
 * `part`: whose rings (`{ course, lift }`, flight-middle.js); null, sung freely, none.
 */
export function movesTo({ ahead, from, heard, soon, part, beat }) {
    if ((soon ?? null) !== null) {
        const ring = part?.course.notes[noteAt(part.course, beat)];
        const passed = !ring || beat < ring.beat || beat > ringBeat(ring); // level through each ring, then the next move
        return passed && Math.abs(ahead) < 0.8 && Math.abs(soon - from) > 0.8 ? soon - from : ahead; // each move flown to its end first; less is a vibrato's own turn
    }
    if (!part || soon !== undefined || heard === null || Math.abs(ahead) >= 0.6) return ahead;
    const { course, lift } = part;
    const i = course.notes.findIndex((note) => note.beat > beat);
    if (i < 1 || (course.notes[i].beat - beat) * course.secondsPerBeat >= EYES || Math.abs(from - course.notes[i - 1].midi - lift) >= 1) return ahead;
    return clamp((course.notes[i].midi + lift - from) * HINT, -2, 2);
}

/** How close a plane is to a ring of its own part, 0 to 1: the wind lets it be there. */
export const nearRing = (part, beat) => (part ? Math.max(0, 1 - (Math.min(...part.course.notes.map((note) => Math.abs(ringBeat(note) - beat))) * part.course.secondsPerBeat) / 0.5) : 0);

/** The wind: how far it rolls the plane, and moves it to a side, at the most. The pitch never does either. */
export const WIND = { roll: 0.06, drift: 0.1 };
/** A sway that never repeats: slow waves whose lengths share no beat, as far one way as the other, about 0; `t` the song's seconds, so a flight watched again sways as it did. */
const swayAt = (t, own) => (Math.sin(t * 0.83 + own) + 0.7 * Math.sin(t * 1.31 + own * 2.3) + 0.45 * Math.sin(t * 2.17 + own * 4.1)) / 2.15;

/** While it waits, with nothing sung, its wings go slowly from side to side: about 3.5 degrees each way, `every` some 2.6 seconds, `soon` after the voice. */
export const ROCK = { most: 0.062, every: 2.6, soon: 0.35 };

const LIFT = 1.6; // a caught ring's, on the nose: about 4 degrees, gone in half a second. Less when rings come quickly, so it never nods
const FLEX = 0.1; // the most a climb bends the wings, on a half span of 0.55
const MOST = 0.15; // and all of it together
const DROOP = -0.07; // they hang less than they lift: folded paper is stiff that way

export function flightAir({ still = false, roll = Math.random } = {}) {
    const [load, leaf, long, waits] = [at(), at(), at(), at()];
    const nose = at();
    const lift = at(); // apart from the nose, which would hurry it back to the pitch
    let since = 9; // seconds since it last moved
    const tips = [at(), at()];
    const airs = [wander(roll, [0.35, 1.3], 7), wander(roll, [0.4, 1.5], 7)];
    const slow = wander(roll, [1.5, 2.8], 1.9); // the bob of a long glide
    const own = roll() * 40; // this flight's own wind
    const lull = at(); // how much of it is let through: none to begin with
    const gust = { wait: 0.6, side: 0, age: 9, long: 1, size: 1 };
    let sinceCaught = 9; // seconds since the last ring
    let time = 0;
    let quiet = 0;
    let unsung = 9; // seconds with no voice, whether there should be one or not
    const now = { nose: 0, lean: 0, swing: 0, drift: 0, shaken: 0, left: 0, right: 0, breeze: 0 };
    return Object.assign(now, {
        /**
         * `aim` the height that's sung, as soon as it's heard, and `from` the plane's own; `speed` how fast it goes up;
         * `voice` whether there's one and `wanted` whether there should be; `held` steady on a note; `shake` how much the voice wobbles, 0 to 1;
         * `song` the time in the song, in seconds, and `near` how close a ring is, 0 to 1; `rest` on the grass, 1, to in the air, 0.
         */
        step({ aim = 0, from = aim, speed = 0, voice = false, wanted = false, held = false, shake = 0, song = 0, near = 0, rest = 0, dt }) {
            if (still || !dt) return now;
            time += dt;
            sinceCaught += dt;
            quiet = voice || !wanted ? 0 : quiet + dt;
            unsung = voice ? 0 : unsung + dt;
            const flying = 1 - rest;

            // Into each move: the nose alone, up or down.
            const gap = aim - from;
            const far = Math.sign(gap) * (Math.hypot(gap, TILT.calm) - TILT.calm);
            const slope = (far > 0 ? TILT.up : TILT.down) * Math.tanh(far / TILT.far);
            const into = Math.abs(slope) > Math.abs(nose.x) || slope * nose.x < 0;
            const tilt = give(nose, slope, TILT.weight[into ? 0 : 1], TILT.gives, dt);
            since = Math.max(Math.abs(tilt), Math.abs(slope)) > 0.05 ? 0 : since + dt;
            now.shaken = clamp(shake, 0, 1) * clamp((since - 0.3) / 0.3, 0, 1); // the rules' wobble looks back a moment, over the move too

            // The wind's own sway, gone quiet in a big move and as it enters a ring: up and down is what's to be read.
            give(lull, (1 - 0.75 * near) * clamp(1.2 - Math.abs(tilt) / 0.2, 0.15, 1) * flying, 4, 1, dt);
            const sway = swayAt(song, own) * lull.x;

            // The wings: bent up by the pull of a climb, let down as it tops out; each tip with air of its own.
            give(load, clamp(speed / 16, -0.7, 1) * FLEX, 15, 0.38, dt);
            give(leaf, quiet > 0.25 ? 1 : 0, quiet ? 2.4 : 10, 1, dt);
            give(long, held ? 1 : 0, 1.6, 1, dt);
            give(waits, unsung > ROCK.soon ? 1 : 0, unsung ? 2.2 : 6, 1, dt);
            const air = airs.map((one) => one(dt) * (0.017 + 0.006 * long.x) * flying);
            const flutter = [Math.sin(time * 23), Math.sin(time * 19.3 + 1)].map((s) => s * 0.03 * now.shaken * flying);

            // The wind at a wing's edge while it waits: now one, now the other, a lift and a quick tremble, and quiet again.
            gust.age += dt;
            gust.wait -= dt;
            if (gust.wait <= 0) Object.assign(gust, { wait: 1.3 + 2.4 * roll(), side: roll() < 0.35 ? gust.side : 1 - gust.side, age: 0, long: 0.7 + 0.6 * roll(), size: 0.6 + 0.4 * roll() });
            const blown = gust.age < gust.long ? Math.sin((Math.PI * gust.age) / gust.long) ** 2 * gust.size * rest : 0;
            const edge = blown * (0.085 + 0.022 * Math.sin(time * 31));

            tips.forEach((tip, i) => give(tip, load.x + air[i] + flutter[i] + (gust.side === i ? edge : edge * 0.15), 26, 0.6, dt));
            [now.left, now.right] = tips.map((tip) => clamp(tip.x, DROOP, MOST));

            const rock = Math.sin(time * 2.7 + 0.5 * Math.sin(time * 1.1)) * leaf.x;
            const waiting = Math.sin((2 * Math.PI * time) / ROCK.every + 0.6 * Math.sin(time * 0.7)) * ROCK.most * waits.x * (1 - Math.min(1, leaf.x)) * flying;
            now.nose = tilt + give(lift, 0, 9, 0.7, dt) + slow(dt) * (0.012 + 0.03 * long.x) * flying - 0.16 * leaf.x;
            now.lean = sway * WIND.roll + (now.left - now.right) * -0.25 * flying + rock * 0.24 + waiting;
            now.drift = -swayAt(song - 0.5, own) * lull.x * WIND.drift; // it slides the way it has leaned, a moment after
            now.swing = Math.cos(time * 2.7) * 0.1 * leaf.x;
            now.breeze = (gust.side ? 1 : -1) * blown;
            return now;
        },
        /** Through a ring: the air of it lifts both wings, and lets them down. */
        caught() {
            if (still) return;
            tips.forEach((tip) => (tip.v += 1.5));
            lift.v += LIFT * clamp((sinceCaught - 0.3) / 0.4, 0, 1);
            sinceCaught = 0;
        },
    });
}
