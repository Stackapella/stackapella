// A flight stopped while it's sung, and gone on with (Hillel, 2026-12-23: "make clicking to pause/unpause always work even in the game"). Nobody can come in
// in the middle of a word, so it goes on from the start of the line that was being sung, its count before it. Pure:
// where that is, and the way back there. The take is one all the same (js/patch.js, joinOn), and so is the line of what was sung (js/flight-line.js, back).
//
// A ring that was caught stays caught: with some of the line's already, it goes on from the word the next one is in (or the one it was stopped in the middle of, so the take has it whole),
// and what was heard up to the last of them stands.
//
//   lineAt(course, beat, { state, waited })   where a flight stopped at `beat` goes on: `{ beat, sings, hears }`, the beat its count leads to, its first note's, and the one the
//                              rules listen from; null for the song's start. `state`: the rules', for the rings caught; `waited`: the beat the song stood still at for them (flight-waits.js)
//   listensFrom(ear, line, secondsPerBeat)   the steps' time there, and up to when it was all heard already
//   inSeconds(course, line)    the same as the recording takes it (stores/session.js, startRecording): `{ seconds, early, sings }`
//   wayBack(from, to, still)   the way back from a beat to another: `{ seconds, at(seconds) }`, at once with less motion asked for

import { STEP } from './flight-ears.js';
import { startOf } from './kite-game.js';

const SURE = 0.05; // seconds after a ring was caught that what was heard is kept to, so it's caught again when it's heard again
const EARLY = [0.6, 0.5]; // recorded from this long before the line, in beats and at most in seconds: a breath and a first consonant are in it, the count's last click never
const [LEAST, MOST, A_BEAT] = [0.8, 1.9, 0.07]; // seconds the way back takes: longer from further on

const syllables = (note) => (note.sung ?? [note]).map(({ lyric }) => lyric).filter(Boolean);
/** Whether a word begins on a note: it has a syllable, and the last one before it wasn't left open ("glo-"). */
const beginsWord = (notes, i) => syllables(notes[i]).length > 0 && !/-$/.test(notes.slice(0, i).flatMap(syllables).at(-1) ?? '');
/** The beat each note's ring was caught at, or its harmony's in its place; null for the others. */
const caughtAt = ({ notes, forks = [] }, state) => notes.map((_, i) => [state?.rings?.[i], state?.forks?.[forks.findIndex(({ pair }) => pair === i)]].find((ring) => ring?.state === 'through')?.at ?? null);

export function lineAt(course, beat, { state = null, waited = null } = {}) {
    if (course.only) return null; // a line for practice is one line: all of it again
    // The note being sung, or in a rest the next to come; past the last, still the last line.
    const note = course.notes.find((one) => beat < one.beat + one.length) ?? course.notes.at(-1);
    const phrase = course.phrases.findLast(([from]) => from <= note.beat + 0.01);
    if (!phrase) return null;
    const { notes } = course;
    const caught = caughtAt(course, state);
    const first = notes.findIndex((one) => one.beat >= phrase[0] - 0.01);
    const last = caught.findLastIndex((at) => at !== null);
    const stood = waited === null ? -1 : notes.findIndex((one) => one.beat >= waited - 0.01);
    // Stopped while that one was still to be held; or it was waited for again, to be sung whole, and nobody came.
    const cut = last >= first && (waited === null ? beat < notes[last].beat + notes[last].length - 0.05 : stood >= first && stood <= last);
    let from = cut ? (waited === null ? last : stood) : Math.max(first, last + 1, stood);
    if (from > first && from < notes.length && notes.some((one) => syllables(one).length)) while (from > first && !beginsWord(notes, from)) from -= 1;
    if (from <= 0 && last < 0) return null;
    const sings = notes[from]?.beat ?? notes.at(-1).beat + notes.at(-1).length; // every ring caught already: only the end is to come
    const hears = last < 0 ? sings : Math.max(sings, caught[last] + SURE / course.secondsPerBeat);
    return { beat: Math.max(startOf(course), Math.floor(sings + 1e-6)), sings, hears }; // a line that begins between two beats is counted to the beat before it
}

/**
 * Going on from `line` (lineAt) with the line kept in `ear` (flight-line.js): `{ at, to }`, seconds. The steps go on after `at`, the last one before its first note, so the song can wait
 * there; the rules have heard all up to `to` already, and a step up to there isn't for them.
 */
export function listensFrom(ear, { sings, hears }, spb) {
    const to = ear.back(hears * spb);
    return { at: to - Math.max(0, Math.ceil((to - sings * spb) / STEP - 1e-6)) * STEP, to };
}

export function inSeconds(course, { beat, sings }) {
    const { secondsPerBeat: spb } = course;
    return { seconds: beat * spb, early: Math.min(EARLY[0] * spb, EARLY[1], Math.max(0, beat * spb)), sings: sings * spb };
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
