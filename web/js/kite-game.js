// Evening Kite (docs/kite-game-plan.md, a prototype behind staff): a paper kite flown by the singer's pitch through a
// song's melody. The rules, pure and unit-tested (tests/kite-game.test.js); the view (views/kite.js) feeds them the audio
// clock's beat and the mic's latest reading, and the scene (kite-scene.js) draws what they say.
//
// - Height is pitch: the kite's height is a MIDI number, eased toward what's sung. Loudness changes nothing (voice care).
// - Silence lets it drift down slowly, so a breath costs a little height and nothing else.
// - A ring hangs at each melody note, at its pitch and on its beat. A note's ring is flown through when the kite is near
//   enough to the note, while singing, for a moment inside the note's own time; once the note is over it's missed.
// - Held steady on the note, the tail glows and steadiness counts. Rings in a row are the combo.

import { octaveFit } from './dsp.js';
import { lengthBeats } from './templates.js';

export const TOLERANCE = 0.8; // semitones either side of a note that are inside its ring
export const STEADY = 0.35; // semitones either side of the note that count as held steady
export const GLOW_SECONDS = 0.5; // held steady this long, the tail glows
export const DRIFT = 2.5; // semitones a second the kite sinks in silence
export const GLIDE_SECONDS = 0.08; // the kite's easing toward the sung pitch: quick enough for eighth notes
export const GRACE_BEATS = 0.25; // a note can still be caught this long after it ends (a late singer)
export const STALE_SECONDS = 0.15; // a reading older than this is silence
export const RELOCK_SECONDS = 1.5; // this long far from the tune, the octave is found again
const RELOCK_SEMITONES = 8;
const MARGIN = 3; // semitones of sky kept under the lowest note and over the highest

/**
 * The flight for a song: its melody's notes (moved into the singer's range when it's known, the app's range check's
 * `{ low, high }`), the sky's span, the song's length and tempo, and its phrases for the words.
 */
export function courseFrom(template, { range = null } = {}) {
    const melody = template.parts.find((part) => part.melody) ?? template.parts[0];
    const fit = range ? octaveFit(range, melody.range) : null;
    const shift = fit ? fit.octave + fit.transpose : 0;
    const notes = melody.guide.notes
        .filter((note) => Number.isFinite(note.pitch))
        .map((note) => ({ beat: note.beat, length: note.length, midi: note.pitch + shift, lyric: note.lyric ?? null }));
    const pitches = notes.map((note) => note.midi);
    const phrases = (template.sections ?? []).flatMap((section) => section.phrases ?? []);
    return {
        notes,
        shift,
        transpose: fit ? fit.transpose : 0,
        low: Math.min(...pitches) - MARGIN,
        high: Math.max(...pitches) + MARGIN,
        beats: lengthBeats(template),
        secondsPerBeat: 60 / (template.tempo || 80),
        beatsPerBar: Number.parseInt(String(template.timeSignature ?? '4/4').split('/')[0], 10) || 4,
        phrases: phrases.length ? phrases : [[0, lengthBeats(template)]],
    };
}

/** Where a ring hangs, in beats: inside its note, so the kite meets it while the note is sung. */
export const ringBeat = (note) => note.beat + Math.min(0.5, note.length / 2);

/** A new flight, the kite at the first note's height. */
export function flight(course) {
    return {
        y: course.notes[0]?.midi ?? (course.low + course.high) / 2,
        heard: null, // the sung pitch, moved to the tune's octave; null in silence
        octave: null, // the octaves between the singer and the tune, found on their first note
        candidate: null, // the last reading, while the octave is still to be found
        farFor: 0,
        steadyFor: 0,
        steadySeconds: 0,
        glow: false,
        rings: course.notes.map(() => ({ state: 'ahead', near: 0 })),
        combo: 0,
        best: 0,
        score: 0,
        trail: [],
        done: false,
    };
}

/** The index of the note sung at `beat`, else of the next to come; -1 after the last. */
export function noteAt(course, beat) {
    return course.notes.findIndex((note) => beat < note.beat + note.length);
}

/**
 * One step of the flight: `beat` on the audio clock, `midi` the latest reading (fractional, null when unvoiced),
 * `dt` seconds since the last step. Changes and returns `state`.
 */
export function step(state, course, { beat, midi, dt }) {
    if (state.done) return state;
    const at = noteAt(course, beat);
    const index = at === -1 ? course.notes.length - 1 : at;
    const expected = course.notes[index].midi;
    state.heard = null;
    if (midi !== null && midi !== undefined) {
        // The tune's octave, from the first note sung (a low voice flies the same tune an octave down), once two readings
        // in a row agree: a note's first reading can be an octave out. Until then each reading takes the nearest octave.
        const nearest = Math.round((expected - midi) / 12) * 12;
        if (state.octave === null && state.candidate !== null && Math.abs(midi - state.candidate) < 1) state.octave = nearest;
        state.candidate = midi;
        let heard = midi + (state.octave ?? nearest);
        state.farFor = Math.abs(heard - expected) > RELOCK_SEMITONES ? state.farFor + dt : 0;
        if (state.farFor >= RELOCK_SECONDS) {
            state.octave = Math.round((expected - midi) / 12) * 12;
            heard = midi + state.octave;
            state.farFor = 0;
        }
        state.heard = heard;
        state.y += (heard - state.y) * (1 - Math.exp(-dt / GLIDE_SECONDS));
    } else if (beat >= 0) {
        // Silence sinks it, from the first beat: through the count-in it waits at the first note.
        state.y = Math.max(course.low, state.y - DRIFT * dt);
    }
    if (beat < 0) return state; // the count-in: the kite answers, nothing is judged yet

    const secondsPerBeat = course.secondsPerBeat;
    course.notes.forEach((note, i) => {
        const ring = state.rings[i];
        if (ring.state !== 'ahead') return;
        const end = note.beat + note.length + GRACE_BEATS;
        if (beat >= note.beat && beat < end && state.heard !== null && Math.abs(state.y - note.midi) <= TOLERANCE) {
            ring.near += dt;
            // A moment in the ring: shorter for a quick note, never more than 0.15 s.
            if (ring.near >= Math.min(0.15, 0.35 * note.length * secondsPerBeat)) {
                ring.state = 'through';
                state.combo += 1;
                state.best = Math.max(state.best, state.combo);
                state.score += 100 + 10 * Math.min(state.combo, 10);
            }
        } else if (beat >= end) {
            ring.state = 'missed';
            state.combo = 0;
        }
    });

    const now = at === -1 ? null : course.notes[index];
    const steady = now && beat >= now.beat && state.heard !== null && Math.abs(state.heard - now.midi) <= STEADY;
    state.steadyFor = steady ? state.steadyFor + dt : 0;
    state.glow = state.steadyFor >= GLOW_SECONDS;
    if (state.glow) {
        state.steadySeconds += dt;
        state.score += 25 * dt;
    }
    if (!state.trail.length || beat - state.trail[state.trail.length - 1].beat >= 0.05) state.trail.push({ beat, y: state.y });
    if (beat >= course.beats + 1) state.done = true;
    return state;
}

/** The flight's result: rings flown through of all, the score, the best run and seconds held steady. */
export function result(state) {
    return {
        through: state.rings.filter((ring) => ring.state === 'through').length,
        rings: state.rings.length,
        score: Math.round(state.score),
        best: state.best,
        steadySeconds: Math.round(state.steadySeconds),
    };
}

/** The phrase's words at `beat`, as `[{ text, now }]` (syllables joined as the score writes them), or [] between phrases. */
export function wordsAt(course, beat) {
    const phrase = course.phrases.find(([from, to]) => beat >= from - 1 && beat < to) ?? (beat < 0 ? course.phrases[0] : null);
    if (!phrase) return [];
    const [from, to] = phrase;
    const index = noteAt(course, beat);
    const words = [];
    course.notes.forEach((note, i) => {
        if (note.beat < from || note.beat >= to || !note.lyric) return;
        const joined = words.length && words[words.length - 1].open;
        const text = note.lyric.replace(/-$/, '');
        if (joined) {
            const last = words[words.length - 1];
            last.text += text;
            last.now ||= i === index;
            last.open = note.lyric.endsWith('-');
        } else {
            words.push({ text, now: i === index, open: note.lyric.endsWith('-') });
        }
    });
    return words.map(({ text, now }) => ({ text, now }));
}

/** The latest reading's pitch, or null when it's unvoiced or too old to trust (`at` and `now` on the audio clock). */
export function freshMidi(reading, now) {
    if (!reading || reading.midi === null || reading.midi === undefined) return null;
    return now - reading.at <= STALE_SECONDS ? reading.midi : null;
}
