// The grand chord moment (Hillel's choice, 2026-12-17: the coordinator's spec, "I IV(add9) I V I"): lesson 1's end plays
// their held note for eight seconds as the fifth (sol) of a short cadence, I, IV(add9), I, V, I, sung around it by three
// "oo" guides, in place of one held chord. Below C3 their note is do instead, under the hymn's "Amen" (I IV I iv I). Their
// two seconds of note are stretched to eight by playing them forward and back (ping-pong), every turn on a chord change.
// Pure: notes and gains in, samples out, so the tests can check every voice; played on the audio clock by the chord
// moment (components/chord-moment.js). Off until Hillel has heard it (?grandChord=1 previews it in a tab).

import { session } from './storage.js';
import { renderPart } from './synth.js';

export const GRAND_CHORD = false;
const PREVIEW = 'stackapella.grandChord';

/** Whether this tab's chord moment is the grand one. */
export function grandChordOn() {
    if (GRAND_CHORD) return true;
    if (typeof location === 'undefined') return false;
    const asked = new URLSearchParams(location.search).get('grandChord');
    if (asked !== null) session.set(PREVIEW, asked === '1' ? '1' : '');
    return session.get(PREVIEW) === '1';
}

export const SECONDS = 8; // 75 bpm: you alone a beat, then I, IV, I, V, I
export const CHANGES = [0.8, 2.0, 3.2, 4.0, 6.0]; // when each chord starts (seconds); the last ends at SECONDS
const GLIDE = 0.06; // a guide moves to its next note over 60 ms, legato
const GUIDE_LEVEL = 0.32; // each upper guide, as today's chord moment
const BASS_LEVEL = 0.26;
const VOICE_RMS = 0.16; // their note, about 9 dB over the guides together
const GUIDES_IN = 0.3; // after their beat alone, the guides fade in over this
const TURN_FADE = 0.03; // a ping-pong turn: 30 ms equal-power, at a zero crossing
const LOOP_FADE = 0.25; // the fallback's forward loop
const PEAK = 0.95;

// Semitones from their note, chord by chord (I, IV(add9), I, V, I), low to high. The band is chosen once, from the rounded
// note: one guide always below them, so every I has do under their sol (never a 6/4 that doesn't land).
const SOL = {
    high: [['bass', [-19, -14, -19, -12, -19]], ['tenor', [-7, -10, -7, -8, -7]], ['alto', [-3, -7, -3, -5, -3]]],
    middle: [['bass', [-7, -14, -7, -12, -7]], ['x', [9, 14, 9, 7, 9]], ['y', [17, 17, 17, 16, 17]]],
    low: [['bass', [-7, -7, -7, -8, -7]], ['x', [9, 10, 9, 7, 9]], ['y', [17, 14, 17, 19, 17]]],
};
// Just tuning by degree (semitones; read from the offset, their sol at 0): do, mi, fa, la, ti, re. Only I, IV and V, and
// sol never moves, so it never drifts.
const JUST = { 5: -0.02, 9: -0.16, 10: -0.04, 2: -0.18, 4: -0.14, 7: 0.02, 0: 0 };
// Below C3, the "Amen" pedal (their note is do, I IV I iv I), its low band: both lines above them, already just.
const AMEN = [['b', [7.02, 8.84, 7.02, 8.14, 7.02]], ['a', [15.86, 16.98, 15.86, 16.98, 15.86]]];

/** The band for a note: chosen once, from the rounded note. */
export function bandOf(note) {
    const s = Math.round(note);
    return s >= 59 ? 'high' : s >= 54 ? 'middle' : s >= 48 ? 'low' : 'amen';
}

/**
 * The guides for their note: `[{ name, bass, offsets: [5 semitones, tuned], plain: [5 semitones, as the table] }]`, low
 * to high, and which degree their note is (`sol`, or `do` in the Amen).
 */
export function grandVoicing(note) {
    const band = bandOf(note);
    if (band === 'amen') return { band, singer: 'do', guides: AMEN.map(([name, offsets]) => ({ name, bass: false, offsets, plain: offsets.map(Math.round) })) };
    return {
        band,
        singer: 'sol',
        guides: SOL[band].map(([name, plain]) => ({ name, bass: name === 'bass', plain, offsets: plain.map((o) => o + JUST[((o % 12) + 12) % 12]) })),
    };
}

/** Each chord's pitches, low to high, theirs marked: `[[{ pitch, yours }]]` (the tests' note-by-note checks, the lanes). */
export function grandChords(note) {
    const { guides } = grandVoicing(note);
    return CHANGES.map((_, k) => [{ pitch: note, yours: true }, ...guides.map((g) => ({ pitch: note + g.offsets[k], yours: false, name: g.name }))].sort((a, b) => a.pitch - b.pitch));
}

/** The last chord's lanes, high to low as a score reads (the chord moment shows where it lands). */
export const grandLanes = (note) => [...grandChords(note)[CHANGES.length - 1]].reverse();

/** A guide as one legato note: from the first chord to the end, gliding to each next note over 60 ms, a straight tone. */
export function guideNote(note, offsets) {
    const bend = [[0, 0]];
    for (let k = 1; k < offsets.length; k++) {
        const at = CHANGES[k] - CHANGES[0];
        bend.push([at - GLIDE / 2, (offsets[k - 1] - offsets[0]) * 100], [at + GLIDE / 2, (offsets[k] - offsets[0]) * 100]);
    }
    return { beat: CHANGES[0], length: SECONDS - CHANGES[0], pitch: note + offsets[0], bend, vibrato: { cents: 0 } };
}

/** The gain at `t` seconds: guides fade in after their beat, swell through V and into the last I; all fade from 7 to 8 s. */
export function gainAt(t, guide) {
    const ramp = (from, to, a, b) => (t <= from ? a : t >= to ? b : a + ((b - a) * (t - from)) / (to - from));
    const out = t >= SECONDS - 1 ? Math.max(0, SECONDS - t) : 1;
    if (!guide) return ramp(6.0, 6.6, 1, 1.2) * out * Math.min(1, t / 0.12);
    const into = t < CHANGES[0] ? 0 : Math.min(1, (t - CHANGES[0]) / GUIDES_IN);
    const swell = t < 6.0 ? ramp(4.0, 6.0, 1, 1.15) : ramp(6.0, 6.6, 1.15, 1.4);
    return into * swell * out;
}

/** The last zero crossing (a rising or falling one) at or before `end`, within `within` samples; else `end`. */
function crossingBefore(samples, end, within) {
    for (let i = end - 1; i > Math.max(1, end - within); i--) if ((samples[i - 1] <= 0) !== (samples[i] <= 0)) return i;
    return end;
}

/**
 * Their note stretched to `seconds`: forward, back, forward, back, each turn at a zero crossing with a 30 ms
 * equal-power crossfade, so pitch and level match at every turn; a clip too short for that loops forward with 0.25 s
 * crossfades instead.
 */
export function stretch(samples, sampleRate, seconds = SECONDS) {
    const total = Math.round(seconds * sampleRate);
    const out = new Float32Array(total);
    const pass = Math.round((seconds / 4) * sampleRate);
    const pingPong = samples.length >= pass * 0.9;
    const length = pingPong ? crossingBefore(samples, Math.min(samples.length, pass), Math.round(0.02 * sampleRate)) : samples.length;
    const fade = Math.round((pingPong ? TURN_FADE : LOOP_FADE) * sampleRate);
    const at = (k, i) => (pingPong && k % 2 === 1 ? samples[length - 1 - i] : samples[i]);
    let start = 0;
    for (let k = 0; start < total; k++) {
        for (let i = 0; i < length && start + i < total; i++) {
            // Equal power across each join: this pass fades in over `fade` as the last one fades out.
            const fadeIn = k === 0 || i >= fade ? 1 : Math.sin(((i + 0.5) / fade) * (Math.PI / 2));
            const fadeOut = i < length - fade ? 1 : Math.cos(((i - (length - fade) + 0.5) / fade) * (Math.PI / 2));
            out[start + i] += at(k, i) * fadeIn * (start + length >= total ? 1 : fadeOut);
        }
        start += length - fade;
    }
    return out;
}

/**
 * The grand chord: `clip` ({ samples, sampleRate }, their held note) stretched to eight seconds at a steady level, the
 * guides around `note` (MIDI, may be fractional) at theirs, all with the moment's gains. `{ samples, sampleRate }`.
 */
export function grandMix(clip, note) {
    const { sampleRate } = clip;
    let sum = 0;
    for (const v of clip.samples) sum += v * v;
    const gain = VOICE_RMS / Math.max(1e-4, Math.sqrt(sum / clip.samples.length));
    const out = stretch(clip.samples, sampleRate);
    for (let i = 0; i < out.length; i++) out[i] *= gain * gainAt(i / sampleRate, false);
    for (const guide of grandVoicing(note).guides) {
        const sung = renderPart([guideNote(note, guide.offsets)], { bpm: 60, sampleRate });
        const level = guide.bass ? BASS_LEVEL : GUIDE_LEVEL;
        for (let i = 0; i < out.length && i < sung.length; i++) out[i] += sung[i] * level * gainAt(i / sampleRate, true);
    }
    let peak = 0;
    for (const v of out) peak = Math.max(peak, Math.abs(v));
    if (peak > PEAK) for (let i = 0; i < out.length; i++) out[i] *= PEAK / peak;
    return { samples: out, sampleRate };
}
