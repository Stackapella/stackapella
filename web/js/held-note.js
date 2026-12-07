// Your first song's first part, made from the note lesson 1 heard (docs/first-song-plan.md, day 1, step 4): the couple of
// seconds they held, tuned to the song's key and repeated to fill the part, so everyone who finds a note leaves with a part
// and there's no second try to lose them. Only the steadiest stretch of the note is used, and each repeat is joined where the
// waves line up, so it sounds like one voice going on. When the note can't make one (too short a steady stretch, too far from
// the key, or no clean join), it makes nothing, and their part is the one they sing all the way through. Pure: samples in,
// samples out, the same each time; nothing is sent or kept here. Tested in tests/held-note.test.js.

import { hzToMidi } from './dsp.js';
import { FRAME_RATE, trackTake } from './pitchtrack.js';

const STEADY_SECONDS = 1.2; // the least steady singing a part is made from
const STEADY_SEMITONES = 0.6; // and how far it may wander, from its 5th to its 95th percentile once the slow drift is out
export const FURTHEST = 2; // semitones it's moved at most: further, and it stops sounding like them
const DRIFT_SECONDS = 0.18; // either side: the slow wander taken out of the pitch; what's quicker is the voice's own, and stays
const LEVEL_SECONDS = 0.08; // either side: the slow rise and fall taken out of the level, most of the way
const LEVEL_EVEN = 0.85;
const EDGE_SECONDS = 0.1; // the note's start and end left out: the attack, and the letting go
const JOIN_SECONDS = 0.07; // each repeat crossfades into the last
const JOIN_AT_LEAST = 0.85; // how alike the two must be there (1 is the same wave)
const STRETCH_SECONDS = 0.7; // a repeat's shortest stretch
const APART_SECONDS = 0.12; // and how far from the last two it starts, so no loop is heard
const IN_SECONDS = 0.14;
const OUT_SECONDS = 0.3;
const PEAK = 0.5;

/** A cubic read between samples. */
function at(x, position) {
    const i = Math.floor(position);
    const f = position - i;
    const [a, b, c, d] = [x[i - 1] ?? 0, x[i] ?? 0, x[i + 1] ?? 0, x[i + 2] ?? 0];
    return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
}

/** A steady stream of numbers in [0, 1), the same every time. */
function numbers(seed) {
    let s = seed >>> 0;
    return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}

/** The note's pitch in each frame (MIDI), null where it isn't heard or is a slip, with its middle. Null when little of it is sung. */
function pitchOf(samples, sampleRate) {
    const heard = Array.from(trackTake(samples, sampleRate).hz, (hz) => (hz > 0 ? hzToMidi(hz) : null));
    const sorted = heard.filter((m) => m !== null).sort((a, b) => a - b);
    if (sorted.length < STEADY_SECONDS * FRAME_RATE) return null;
    const middle = sorted[sorted.length >> 1];
    return { middle, frames: heard.map((m) => (m !== null && Math.abs(m - middle) < 1.5 ? m : null)) };
}

/** Each frame's slow pitch: the average around it, which its drift follows and its vibrato doesn't. */
function slowPitch({ frames, middle }) {
    const reach = Math.round(DRIFT_SECONDS * FRAME_RATE);
    return frames.map((_, i) => {
        const near = frames.slice(Math.max(0, i - reach), i + reach + 1).filter((m) => m !== null);
        return near.length ? near.reduce((sum, m) => sum + m, 0) / near.length : middle;
    });
}

/** The longest run of frames that are sung, [from, to), or null when it's short or still wavers once its drift is out. */
function steadyRun(frames, slow) {
    let best = [0, 0];
    let from = 0;
    for (let i = 0; i <= frames.length; i++) {
        if (i < frames.length && frames[i] !== null) continue;
        if (i - from > best[1] - best[0]) best = [from, i];
        from = i + 1;
    }
    if (best[1] - best[0] < STEADY_SECONDS * FRAME_RATE) return null;
    const off = frames.slice(...best).map((m, i) => m - slow[best[0] + i]).sort((a, b) => a - b);
    return off[Math.floor(off.length * 0.95)] - off[Math.floor(off.length * 0.05)] <= STEADY_SEMITONES ? best : null;
}

/** The steady stretch of `clip` tuned to `note` (MIDI) at an even level, or null when it can't be. */
export function tunedNote({ samples, sampleRate }, note) {
    const pitch = pitchOf(samples, sampleRate);
    if (!pitch || Math.abs(note - pitch.middle) > FURTHEST) return null;
    const slow = slowPitch(pitch);
    const run = steadyRun(pitch.frames, slow);
    if (!run) return null;
    const first = Math.round((run[0] / FRAME_RATE + EDGE_SECONDS) * sampleRate);
    const last = Math.min(samples.length - 3, Math.round((run[1] / FRAME_RATE - EDGE_SECONDS) * sampleRate));
    const out = [];
    for (let p = Math.max(1, first); p < last; ) {
        out.push(at(samples, p));
        p += 2 ** ((note - slow[Math.min(slow.length - 1, Math.floor((p / sampleRate) * FRAME_RATE))]) / 12);
    }
    if (out.length < (STRETCH_SECONDS + 0.2) * sampleRate) return null;
    const squares = new Float64Array(out.length + 1);
    out.forEach((v, i) => (squares[i + 1] = squares[i] + v * v));
    const whole = Math.sqrt(squares[out.length] / out.length);
    if (!(whole > 0)) return null;
    const reach = Math.round(LEVEL_SECONDS * sampleRate);
    return Float32Array.from(out, (v, i) => {
        const [a, b] = [Math.max(0, i - reach), Math.min(out.length, i + reach)];
        return v * (whole / Math.max(Math.sqrt((squares[b] - squares[a]) / (b - a)), whole * 0.3)) ** LEVEL_EVEN;
    });
}

/** `voice` (tunedNote) gone on with for `length` samples, or null when its ends can't be joined cleanly. */
export function goOn(voice, length, sampleRate, note, random = numbers(7)) {
    const out = new Float32Array(length);
    const period = sampleRate / (440 * 2 ** ((note - 69) / 12));
    const join = Math.round(JOIN_SECONDS * sampleRate);
    const end = voice.length - Math.round(period * 2);
    const room = end - Math.round(STRETCH_SECONDS * sampleRate);
    out.set(voice.subarray(0, Math.min(end, length)));
    let from = end - join; // where the next repeat crossfades in
    const used = [];
    const alike = (start, step) => {
        let [both, a, b] = [0, 0, 0];
        for (let i = 0; i < join && from + i < length; i += step) {
            const [u, v] = [out[from + i], voice[start + i]];
            both += u * v;
            a += u * u;
            b += v * v;
        }
        return both / Math.sqrt(a * b + 1e-12);
    };
    while (from + join < length) {
        // Everywhere in the note that lines up with how it ends now, the best first; one of the best, not near the last two.
        const hop = Math.max(1, Math.floor(period / 24));
        const places = [];
        for (let start = 0; start < room; start += hop) places.push([alike(start, 6), start]);
        places.sort((a, b) => b[0] - a[0]);
        const apart = places.filter(([score, start]) => score > places[0][0] - 0.03 && used.every((u) => Math.abs(u - start) > APART_SECONDS * sampleRate));
        const choices = apart.length ? apart : places;
        const near = choices[Math.floor(random() * Math.min(4, choices.length))][1];
        let [score, start] = [-2, near];
        for (let s = Math.max(0, near - hop); s <= Math.min(room, near + hop); s++) {
            const now = alike(s, 1);
            if (now > score) [score, start] = [now, s];
        }
        if (score < JOIN_AT_LEAST) return null;
        used.push(start);
        if (used.length > 2) used.shift();
        for (let i = 0; start + i < end && from + i < length; i++) {
            const g = i < join ? 0.5 - 0.5 * Math.cos((Math.PI * i) / join) : 1;
            out[from + i] = out[from + i] * (1 - g) + voice[start + i] * g;
        }
        from += end - start - join;
    }
    return out;
}

/**
 * A whole part made from the held note: `clip` ({ samples, sampleRate }) on `note`, a whole MIDI note, through `spans`
 * ([{ start, seconds }], each a breath of it) in `seconds` of silence otherwise. Returns `{ samples, sampleRate }` with its
 * first sample on the part's beat 0, or null when the note can't make one.
 */
export function heldPart(clip, note, spans, seconds) {
    if (!clip?.samples?.length) return null;
    const { sampleRate } = clip;
    const voice = tunedNote(clip, note);
    if (!voice) return null;
    const random = numbers(7);
    const out = new Float32Array(Math.round(seconds * sampleRate));
    for (const span of spans) {
        const length = Math.round(span.seconds * sampleRate);
        const sung = goOn(voice, length, sampleRate, note, random);
        if (!sung) return null;
        const first = Math.round(span.start * sampleRate);
        for (let i = 0; i < length && first + i < out.length; i++) {
            const edge = Math.min(1, i / (IN_SECONDS * sampleRate), (length - i) / (OUT_SECONDS * sampleRate));
            out[first + i] = sung[i] * (0.5 - 0.5 * Math.cos(Math.PI * edge)) * (0.9 + 0.1 * Math.sin((Math.PI * i) / length));
        }
    }
    let peak = 0;
    for (const v of out) peak = Math.max(peak, Math.abs(v));
    if (!(peak > 0)) return null;
    return { samples: out.map((v) => (v * PEAK) / peak), sampleRate };
}
