// How long to sing a note in Fly the Song, said in two places by one time (Hillel, 2026-12-24, of the note used up at the staff and the ring painted round: "what about combining 1 and 2").
// The word says it before: the line after it is as long as its note lasts, and is used up as it's sung, so what's left to see is what's left to sing (flight-words.js). The ring round the plane
// says it while it's sung, where the eyes are: it's painted round, and closes as the note's last bit goes (flight-held.js).
//
// By the song alone, never by what's caught, so it can't flicker. Pure: no page, no picture, no clock.
//
//   timeOf(course, index, beat)   the one time all of it goes by: { long, held, left, again }, seconds
//   paintedAt(time)               how much of the ring round the plane is painted
//   dabbed(dab, near, dt)         the first touch of that gold, from the moment a voice is inside a ring to come and before it's caught: { long, much }
//   hangsAt(course, beat)         written notes (flight-written.js): a note stays at the staff's start for as long as it's sung, filling with gold:
//                                 [{ index, note, in, held, left, spent, press, again, brief }]
//     in      0 at the edge, WAITS where the next one waits its turn, 1 at the staff's start: there on its beat, never after it
//     held, left   seconds since its beat, and till it goes; `spent` 0 to 1 of its time, how far it's filled
//     press   1 to 0: a touch in its place as each new syllable of it begins ("Twin-kle" is two heads). It never leaves for one: that would say stop
//     brief   0 to 1, 1 for a quick note: it only comes and goes, and nothing about it changes while it's there

import { nowNext } from './flight-next.js';

export const WAITS = 0.5; // of the way in, where the next one waits
const EDGE = 0.12; // and the one after
const LANDS = 0.42; // seconds to come in from there, at most
const SHARE = 0.55; // and at most this much of the time since the note before began, so a quick run is still one at a time
const SAME = 0.12; // seconds before its time is up that a note goes when it's sung again at once: two notes, with the gap a voice makes
const BRIEF = [0.55, 0.7]; // seconds: shorter is a quick one, longer isn't
const PRESS = 0.24; // seconds

const eased = (x) => {
    const k = Math.min(1, Math.max(0, x));
    return k * k * (3 - 2 * k);
};

/** 1 as a syllable after the first begins, to 0 soon after. */
function pressAt(note, beat, pace) {
    const now = (note.sung ?? []).slice(1).filter((one) => one.beat <= beat).at(-1);
    return now ? 1 - eased(((beat - now.beat) * pace) / PRESS) : 0;
}

/**
 * How much of the ring round the plane is painted, 0 to 1. The brush goes round once in this many seconds at the quickest, so it never spins: a shorter note's ring begins with some of it painted, and
 * what's bare is still what's left to sing, at the one pace. Shorter than a note that can be held (flight-hold.js, QUICK), its ring is gold all at once, and goes.
 */
const ROUND = 1.1;
export const paintedAt = ({ held, left }) => Math.min(1, Math.max(0, 1 - left / Math.max(ROUND, held + left)));

const [TOUCH, WETS, DRIES, LOST] = [0.08, 0.04, 0.15, 0.045]; // seconds the first touch takes to be laid, to come out, to dry, and with no more of `near` till the voice has left
export const noDab = () => ({ near: 0, idle: Infinity, long: 0, much: 0 });
/** `near`: the seconds a voice has been inside the ring (kite-game.js, `judge`), rising while it is. The dab's `long` is laid once, `much` is how wet: left before the catch it only dries, where it is. */
export function dabbed(dab, near, dt) {
    dab.idle = near > dab.near ? 0 : dab.idle + dt;
    dab.near = near;
    if (dab.idle < LOST) {
        if (!dab.much) dab.long = 0;
        dab.long = Math.min(1, dab.long + dt / TOUCH);
        dab.much = Math.min(1, dab.much + dt / WETS);
    } else dab.much = Math.max(0, dab.much - dt / DRIES);
    return dab;
}

/** The one time everything about note `index` goes by: `{ long, held, left, again }`, seconds. Sung again at once, it's over a moment sooner. */
export function timeOf({ notes, secondsPerBeat: pace }, index, beat) {
    const [note, after] = [notes[index], notes[index + 1]];
    const long = note.length * pace;
    const again = !!after && after.midi === (note.slide?.at(-1) ?? note).midi && after.beat - note.beat - note.length < 0.05;
    const held = (beat - note.beat) * pace;
    return { long, held, left: long - (again ? Math.min(SAME, long * 0.3) : 0) - held, again };
}

export function hangsAt(course, beat) {
    const { notes, secondsPerBeat: pace } = course;
    return nowNext(course).at(beat).map(({ index }) => {
        const note = notes[index];
        const before = notes[index - 1];
        const { long, held, left, again } = timeOf(course, index, beat);
        const lands = Math.min(LANDS, before ? (note.beat - before.beat) * pace * SHARE : LANDS);
        const nearer = before ? eased(((beat - before.beat) * pace) / Math.min(LANDS, (note.beat - before.beat) * pace * 0.9)) : 1;
        const comes = eased(1 + held / lands);
        return {
            index, note, held, left,
            in: EDGE + (WAITS - EDGE) * nearer + (1 - WAITS) * comes,
            spent: Math.min(1, Math.max(0, held / (held + left))),
            press: pressAt(note, beat, pace), again,
            brief: 1 - eased((long - BRIEF[0]) / (BRIEF[1] - BRIEF[0])),
        };
    }).filter(({ left }) => left > 0);
}
