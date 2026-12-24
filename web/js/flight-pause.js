// A flight stopped while it's sung, and gone on with (Hillel, 2026-12-23: "make clicking to pause/unpause always work even in the game"). Nobody can come in
// in the middle of a word, so it goes on from the start of the line that was being sung, its count before it, and that line's rings are there again. Pure:
// where that is, and the way back there. The take is one all the same (js/patch.js, joinOn), and so is the line of what was sung (js/flight-line.js, back).
//
//   lineAt(course, beat)       where a flight stopped at `beat` goes on: `{ beat, sings }`, the beat its count leads to and its first note's; null for the song's start
//   inSeconds(course, line)    the same as the recording takes it (stores/session.js, startRecording): `{ seconds, early, sings }`
//   wayBack(from, to, still)   the way back from a beat to another: `{ seconds, at(seconds) }`, at once with less motion asked for

import { startOf } from './kite-game.js';

const EARLY = [0.6, 0.5]; // recorded from this long before the line, in beats and at most in seconds: a breath and a first consonant are in it, the count's last click never
const [LEAST, MOST, A_BEAT] = [0.8, 1.9, 0.07]; // seconds the way back takes: longer from further on

export function lineAt(course, beat) {
    if (course.only) return null; // a line for practice is one line: all of it again
    // The note being sung, or in a rest the next to come; past the last, still the last line.
    const note = course.notes.find((one) => beat < one.beat + one.length) ?? course.notes.at(-1);
    const phrase = course.phrases.findLast(([from]) => from <= note.beat + 0.01);
    const sings = phrase && course.notes.find((one) => one.beat >= phrase[0] - 0.01)?.beat;
    if (!phrase || sings <= course.notes[0].beat) return null;
    return { beat: Math.max(startOf(course), Math.floor(sings + 1e-6)), sings }; // a line that begins between two beats is counted to the beat before it
}

export function inSeconds(course, { beat, sings }) {
    const { secondsPerBeat: spb } = course;
    return { seconds: beat * spb, early: Math.min(EARLY[0] * spb, EARLY[1]), sings: sings * spb };
}

export function wayBack(from, to, still = false) {
    const seconds = still ? 0 : Math.min(MOST, LEAST + A_BEAT * Math.abs(from - to));
    return {
        seconds,
        at(since) {
            const k = seconds ? Math.min(1, Math.max(0, since / seconds)) : 1;
            return from + (to - from) * k * k * (3 - 2 * k);
        },
    };
}
