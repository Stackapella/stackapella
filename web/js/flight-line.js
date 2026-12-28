// A flight as it was sung (docs/fly-replay-plan.md): the pitch the rules (kite-game.js) heard at each of their steps, kept, sent with a share
// and flown again. No sound here and nothing of the app's, so a shared flight's page loads little: the sound is flight-replay.js's.

import { NEAR_SLIP, octaveHold, STEP } from './flight-ears.js';
import { BY_KEY } from './flight-key.js';
import { everyNote, flight, step } from './kite-game.js';

export const FINE = 20; // the line's own steps to a semitone: 5 cents, finer than the rules can tell
/**
 * The plane is behind a voice live: a reading takes a moment of sound, and the height is eased twice (GLIDE_SECONDS, the scene's
 * spring). Watched again, what comes next is known, so the rules run this far ahead of the sound and ear and eye agree. Measured by
 * tests/flows/kite_watch.py.
 */
export const LEAD = 0.145;
/** And its nose this far ahead of that, in steps: known, a move can begin as a real one does, nose first. Live, nothing is known before it's sung. */
export const SOONER = 8;
const CONSONANT = 5; // and this many more over a gap in the voice, so a move goes on through a consonant and never begins long before its note
export const RUN_UP = 1.6; // seconds before the first beat: the plane leaves the grass

const AROUND = 0.25; // seconds before a leap's note and after it that a singer may make it in

/** Whether the line itself leaps about so far (semitones) at `at` seconds: Happy Birthday's octave is sung, not misread. */
function leapsOf(course) {
    const notes = everyNote(course.notes.flatMap((ring) => ring.sung ?? [ring]));
    const list = notes.slice(1).map(({ beat, length, midi }, i) => ({ by: midi - notes[i].midi, from: beat * course.secondsPerBeat - AROUND, to: (beat + length) * course.secondsPerBeat + AROUND })).filter(({ by }) => Math.abs(by) > 12 - NEAR_SLIP);
    return (at, slip) => list.some(({ by, from, to }) => at >= from && at <= to && Math.abs(by - slip) < NEAR_SLIP);
}

/** What the rules hear in a flight of `course`, as it's sung: `hear(at, midi)` for each step gives the pitch to feed them; `line` is what's kept. */
export function flightLine(course = null) {
    const line = { from: null, heard: [] }; // `from`: the first step's time in the song, seconds; then one a STEP, 0 for no clear pitch
    let next = null;
    const leaps = course ? leapsOf(course) : undefined;
    let octave = octaveHold(leaps); // a reading's slip of an octave never reaches them
    return {
        line,
        hear(at, midi) {
            line.from ??= at;
            // A clock that jumped (flight-ears.js, pacer): nothing was heard in the gap.
            if (next !== null && at > next + STEP / 2) line.heard.push(...new Array(Math.round((at - next) / STEP)).fill(0));
            next = at + STEP;
            const held = octave.hear(midi, at);
            const kept = held === null ? 0 : Math.round(held * FINE);
            line.heard.push(kept);
            return kept ? kept / FINE : null;
        },
        /** Back to `seconds` in the song (js/flight-pause.js): what was heard from there on is as if it hadn't been. Gives the last step before it. */
        back(seconds) {
            line.heard.length = Math.min(line.heard.length, Math.max(0, Math.ceil((seconds - line.from) / STEP - 1e-6)));
            next = line.from + line.heard.length * STEP;
            octave = octaveHold(leaps);
            return next - STEP;
        },
    };
}

/** The line as a share carries it (contract/api.md, `flight.line`): two bytes a step, the little end first, in base64. */
export function packLine({ from, heard }) {
    const bytes = new Uint8Array(heard.length * 2);
    const view = new DataView(bytes.buffer);
    heard.forEach((reading, i) => view.setUint16(i * 2, reading, true));
    let text = '';
    for (const byte of bytes) text += String.fromCharCode(byte);
    return { from, line: btoa(text) };
}

export function unpackLine({ from, line }) {
    const view = new DataView(Uint8Array.from(atob(line), (c) => c.charCodeAt(0)).buffer);
    return { from, heard: Array.from({ length: view.byteLength / 2 }, (_, i) => view.getUint16(i * 2, true)) };
}

/** What became of each ring, a letter each: caught, missed (or never reached), or passed by for the other line at a fork. */
export const ringLetters = (rings) => rings.map((ring) => ({ through: 'c', other: 'o' })[ring.state] ?? 'm').join('');

/** `line` heard again by `state`, a flight just begun, with nothing drawn or sounded: where the rules stood at its end. `rules` as in `fly`. */
export function heardAgain(state, line, rules) {
    line.heard.forEach((reading, i) => rules(line.from + i * STEP, reading ? reading / FINE : null));
    state.events.length = 0;
    return state;
}

/** Where the song came to this singer's key (flight-key.js), `[{ from, to, by, since }]`: none in a flight by older rules. */
export function movesIn(course, line, octave = 0) {
    if (course.rules < BY_KEY || course.only) return [];
    const state = flight({ ...course, free: false, moves: null }, { octave });
    heardAgain(state, line, (at, midi) => step(state, course, { beat: at / course.secondsPerBeat, midi, dt: STEP }));
    return state.moves;
}

const MOMENT = 0.043; // seconds of sound a loudness is measured over, as the mic's is (flight-ears.js)

/** How loud a recording is (`{ samples, sampleRate, at }`, `at` where in the song it starts), in dB, at a time in the song: null outside it. */
export function loudnessOf({ samples, sampleRate, at }) {
    const size = Math.round(MOMENT * sampleRate);
    return (seconds) => {
        const end = Math.round((seconds - at) * sampleRate);
        if (end < size || end > samples.length) return null;
        let sum = 0;
        for (let i = end - size; i < end; i++) sum += samples[i] * samples[i];
        return 10 * Math.log10(sum / size + 1e-12);
    };
}

/**
 * The flight of `line` again: `until(seconds)` runs `state` over `course` up to there in the song, each step as it was. `rules(at, midi)` is
 * a step by other rules than the rings' (flight-together.js). `hears(recording)`: the singer's own, for how full the tail's wave is (flight-wave.js). It
 * isn't kept with a flight, and one with the chords in it (`mixed`) can't say: the tail flows as for an ordinary voice.
 */
export function fly(state, course, line, rules = (at, midi) => step(state, course, { beat: at / course.secondsPerBeat, midi, dt: STEP })) {
    let i = 0;
    let at = line.from;
    let loud = null;
    // The middle of three readings, as the rules take it: one that's an octave out never moves the nose. Past a consonant, it's the note after it.
    let coming = { midi: null, at: 0 };
    const soonAt = (i) => {
        for (let at = i + SOONER; at < i + SOONER + CONSONANT; at++) {
            const [a, b, c] = [line.heard[at - 1], line.heard[at], line.heard[at + 1]];
            if (!a || !b || !c) continue;
            coming = { midi: Math.max(Math.min(a, b), Math.min(Math.max(a, b), c)) / FINE + state.octave, at: i };
            return coming.midi;
        }
        return i - coming.at <= SOONER ? coming.midi : null; // kept to till it's sung
    };
    if (state.wave) state.wave.late = LEAD; // the height is eased and needs that; a vibrato in the tail isn't, and would leave the plane before it's heard
    return {
        hears(recording) {
            loud = recording && !recording.mixed ? loudnessOf(recording) : null;
        },
        until(seconds) {
            while (i < line.heard.length && at <= seconds) {
                state.soon = soonAt(i);
                if (state.wave) state.wave.level = loud?.(at) ?? null;
                rules(at, line.heard[i] ? line.heard[i] / FINE : null);
                i += 1;
                at += STEP;
            }
            // A line that stops short of the song's end (a take cut a moment early): silence to it.
            if (i >= line.heard.length) state.soon = null;
            for (; i >= line.heard.length && !state.done && at <= seconds; at += STEP) rules(at, null);
        },
    };
}
