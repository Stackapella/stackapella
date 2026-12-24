// How long to sing a note, said at the staff in Fly the Song (Hillel, 2026-12-23: "when the note slides in it kind of hangs around the edge at the tip of the
// staff longer so they see it's hanging there and you sing along while you still see the note ... and disappears that you're cue. You should stop singing").
// A note comes to the tip of its line on its beat, stays there for as long as it's sung, and goes when it's over. So length is time at the tip, never width,
// and there's one thing to know: while it's there, sing. The ring round the plane says how well (flight-held.js); this says how long, by the same song.
//
// While it's held in tune it fills with the ring's own gold, from the tip back, and is full just as it goes: so its end is seen coming, on a short note too, and
// it's something earned, never something running out. Off the note, what's filled is only paler.
//
// By the song alone, never by what's caught, so it can't flicker. Pure: no page, no picture, no clock.
//
//   hangsAt(course, beat)   the notes there now, the one at the tip (or on its way) first: [{ index, note, in, held, left, spent, press, again, brief }]
//     in      0 at the edge, WAITS where the next one waits its turn, 1 at the tip: there on its beat, never after it
//     held, left   seconds since its beat, and till it goes; `spent` 0 to 1 of its time, how far it's filled
//     press   1 to 0: a touch in its place as each new syllable of it begins ("Twin-kle" is one bar). It never leaves the tip for one: that would say stop
//     brief   0 to 1, 1 for a quick note: it only comes and goes, and nothing about it changes while it's there

import { nowNext } from './flight-next.js';

/** The one switch: `false`, and a note leaves as it's caught, its width saying how long it is, as before 2026-12-24. */
export const HANGS = true;

export const WAITS = 0.5; // of the way in, where the next one waits
const EDGE = 0.12; // and the one after
const LANDS = 0.42; // seconds to come in from there, at most
const SHARE = 0.55; // and at most this much of the time since the note before began, so a quick run is still one at a time
const SAME = 0.12; // seconds before its time is up that a note goes when it's sung again at once: two notes, with the gap a voice makes
const BRIEF = [0.55, 0.7]; // seconds: shorter is a quick one, longer isn't
const PRESS = 0.24; // seconds

export const eased = (x) => {
    const k = Math.min(1, Math.max(0, x));
    return k * k * (3 - 2 * k);
};

/** 1 as a syllable after the first begins, to 0 soon after. */
function pressAt(note, beat, pace) {
    const now = (note.sung ?? []).slice(1).filter((one) => one.beat <= beat).at(-1);
    return now ? 1 - eased(((beat - now.beat) * pace) / PRESS) : 0;
}

export function hangsAt(course, beat) {
    const { notes, secondsPerBeat: pace } = course;
    return nowNext(course).at(beat).map(({ index }) => {
        const note = notes[index];
        const [before, after] = [notes[index - 1], notes[index + 1]];
        const long = note.length * pace;
        const again = !!after && after.midi === (note.slide?.at(-1) ?? note).midi && after.beat - note.beat - note.length < 0.05;
        const held = (beat - note.beat) * pace;
        const left = long - (again ? Math.min(SAME, long * 0.3) : 0) - held;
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
