// A flight as it was sung (docs/fly-replay-plan.md): the pitch the rules (kite-game.js) heard at each of their steps, kept, sent with a share
// and flown again. No sound here and nothing of the app's, so a shared flight's page loads little: the sound is flight-replay.js's.

import { STEP } from './flight-ears.js';
import { step } from './kite-game.js';

export const FINE = 20; // the line's own steps to a semitone: 5 cents, finer than the rules can tell
/**
 * The plane is behind a voice live: a reading takes a moment of sound, and the height is eased twice (GLIDE_SECONDS, the scene's
 * spring). Watched again, what comes next is known, so the rules run this far ahead of the sound and ear and eye agree. Measured by
 * tests/flows/kite_watch.py.
 */
export const LEAD = 0.13;
export const RUN_UP = 1.6; // seconds before the first beat: the plane leaves the grass

/** What the rules hear in a flight, as it's sung: `hear(at, midi)` for each step gives the pitch to feed them; `line` is what's kept. */
export function flightLine() {
    const line = { from: null, heard: [] }; // `from`: the first step's time in the song, seconds; then one a STEP, 0 for no clear pitch
    let next = null;
    return {
        line,
        hear(at, midi) {
            line.from ??= at;
            // A clock that jumped (flight-ears.js, pacer): nothing was heard in the gap.
            if (next !== null && at > next + STEP / 2) line.heard.push(...new Array(Math.round((at - next) / STEP)).fill(0));
            next = at + STEP;
            const kept = midi === null ? 0 : Math.round(midi * FINE);
            line.heard.push(kept);
            return kept ? kept / FINE : null;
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

/**
 * The flight of `line` again: `until(seconds)` runs `state` over `course` up to there in the song, each step as it was. `rules(at, midi)` is
 * a step by other rules than the rings' (flight-together.js).
 */
export function fly(state, course, line, rules = (at, midi) => step(state, course, { beat: at / course.secondsPerBeat, midi, dt: STEP })) {
    let i = 0;
    let at = line.from;
    return {
        until(seconds) {
            while (i < line.heard.length && at <= seconds) {
                rules(at, line.heard[i] ? line.heard[i] / FINE : null);
                i += 1;
                at += STEP;
            }
            // A line that stops short of the song's end (a take cut a moment early): silence to it.
            for (; i >= line.heard.length && !state.done && at <= seconds; at += STEP) rules(at, null);
        },
    };
}
