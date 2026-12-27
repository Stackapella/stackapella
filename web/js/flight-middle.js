// The plane says it (Hillel, 2026-12-24: "if you're on pitch you fly through the center of the ring but if you're sharp or flat you go too high or low", and "give some room so if we're close to
// pitch it shows in the middle"): how high the plane is drawn against the ring of the note to sing, for how far off the voice is. Close to the note it's right in the middle; from there it leaves it on
// one smooth way to the rim, which is where the ring stops counting; past that it's plainly over or under it, and soon just as high as it's sung. For the picture alone: nothing here is judged or
// scored. The rules have the one number of it, how near is the middle (kite-game.js, STEADY), and a ring sung there is richer. No clock.
//
//   const middle = flightMiddle({ heightOf })         `heightOf(midi)`: the picture's own heights, world units
//   middle.at({ sung, midi, note, reach, radius, dt })       once a frame, the height to draw it at

import { midiAt, noteAt, STEADY } from './kite-game.js';

export const ROOM = STEADY; // semitones either side of the note that are the middle: the rules' own number, so a voice they call right on it is seen there
export const KEEPS = 0.45; // and once in it, as far as this: a voice on the edge isn't in and out of it
const [LITTLE, OUT] = [0.7, 0.6]; // semitones that are a little off, and how much of the way to the rim that is, in any ring: a new singer's wide one says it as plainly as the closest. From there it comes to the rim gently
const PAST = 1; // semitones past the rim till it's as high as it's sung
const EASES = 0.2; // seconds for the room to open and close,
const GLIDES = 0.05; // for the plane to settle where its voice is in the ring, so a voice that wavers isn't a plane that shakes,
const GOES_ON = 0.1; // and for the last note's height to be let go as the next one's comes

const clamp = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => ((k) => k * k * (3 - 2 * k))(clamp(x));

/** How the way from the room to the rim is bent. */
const bend = (reach, room) => (reach > LITTLE ? Math.max(1, Math.log(1 - OUT) / Math.log(1 - (LITTLE - room) / (reach - room))) : 1);

/** How far from the ring's middle, world units, for `off` semitones: `radius` at its `reach`, and `plain` (as high as it's sung) from PAST on. */
export function fromMiddle(off, { reach, radius, plain, unit, room = ROOM }) {
    const far = Math.abs(off);
    if (far <= room) return 0;
    if (far <= reach) return radius * (1 - (1 - (far - room) / (reach - room)) ** bend(reach, room));
    const k = smooth((far - reach) / PAST);
    return (radius + (far - reach) * unit) * (1 - k) + Math.max(plain, radius) * k;
}

/** The note a flight is on at `beat`, and its ring: in its own part (`{ course, lift }`, `lift` semitones it's drawn from where it was sung), whichever part leads the picture. Null when that isn't known, or it's over. */
export function ringAt(state, part, beat) {
    const i = part ? noteAt(part.course, beat) : -1;
    if (i < 0) return null;
    const { course, lift } = part;
    const fork = state.lane > 0.5 ? course.forks.findIndex(({ pair }) => pair === i) : -1;
    const [note, index, rings] = fork < 0 ? [course.notes[i], i, state.rings] : [course.forks[fork], fork, state.forks];
    return { note, index, fork: fork >= 0, midi: midiAt(note, Math.max(note.beat, Math.min(note.beat + note.length, beat))) + lift, reach: rings[index].reach };
}

export function flightMiddle({ heightOf, unit }) {
    let room = ROOM;
    let voice = null;
    let last = null; // the note it was last measured from
    let was = null; // the height given a frame ago
    let rest = 0; // what's left of the step from the last note's ring to this one's
    return {
        /** `sung`: the voice's height without its vibrato, and `midi` the note's, semitones; `reach` { up, down } and `radius` its ring's. */
        at({ sung, midi, note, reach, radius, dt }) {
            const out = Math.max(0, sung - midi - reach.up, midi - reach.down - sung); // in the ring it glides, and outside it's as quick as it's sung
            voice = voice === null ? sung : voice + (sung - voice) * (1 - Math.exp(-dt / Math.max(1e-6, GLIDES * (1 - smooth(out / 0.3)))));
            const off = voice - midi;
            const side = off < 0 ? -1 : 1;
            const home = heightOf(midi);
            room += ((Math.abs(off) <= room ? KEEPS : ROOM) - room) * (1 - Math.exp(-dt / EASES));
            const to = home + side * fromMiddle(off, { reach: side < 0 ? reach.down : reach.up, radius, plain: Math.abs(heightOf(voice) - home), unit, room });
            if (note !== last) [last, rest] = [note, was === null ? 0 : was - to];
            rest *= Math.exp(-dt / GOES_ON);
            was = to + rest;
            return was;
        },
    };
}
