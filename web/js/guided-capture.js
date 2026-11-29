// Hold the notes (behind `guided_capture`; Hillel, 2026-11-28: "maybe they can either sing amazing grace or do the voice
// capture routine"): the AI choir's 30 seconds as six held notes from the singer's own range, each "ah" then "oo" on one
// pitch, after a tone. The clip is the sung notes, each cut from where the voice starts, and between them the singer's
// own 0.6 s after each note (their breath and their room, never inserted quiet: ai-modal's test, 2026-11-28), so every
// second sits where the server's labels say (ownChoir.requests.create `guided`; the worker cuts its reference from
// whole phrases of 17 to 22 s). Pure, for the tests: the notes, where a voice starts, and the clip.

/** Six notes, the most the worker's 17 to 22 s holds at 3 s each with their gaps. */
export const NOTES = 6;
/** Each note: "ah" for half, then "oo", on one breath. */
export const NOTE_SECONDS = 3.0;
/** Quiet between notes. */
export const GAP_SECONDS = 0.6;
/** The tone before each note (the synth, never the recording). */
export const TONE_SECONDS = 1.2;
/** How long after the tone the voice is listened for: room to start, the note itself, and the breath after it. */
export const LISTEN_SECONDS = 6.0;
/** The clip's outer edges fade this long (only those: the gaps are the recording as it was). */
export const EDGE_SECONDS = 0.01;
/** The middle of the range the notes come from (the server never sees the range: the device chooses). */
export const MIDDLE = 0.8;

/**
 * Six rising whole notes (MIDI) evenly across the middle 80% of `range` ({ low, high }), each 1 to 12 semitones above
 * the last and inside 36 to 84, as the server checks. A narrow range still rises a semitone a note; null without one.
 */
export function guidedNotes(range) {
    if (!range || !Number.isFinite(range.low) || !Number.isFinite(range.high) || range.high <= range.low) return null;
    const margin = ((range.high - range.low) * (1 - MIDDLE)) / 2;
    const from = range.low + margin;
    const span = range.high - range.low - 2 * margin;
    const notes = [];
    for (let i = 0; i < NOTES; i++) {
        let note = Math.round(from + (span * i) / (NOTES - 1));
        if (notes.length) note = Math.min(notes.at(-1) + 12, Math.max(notes.at(-1) + 1, note));
        notes.push(note);
    }
    // Inside the server's 36 to 84, moved as a whole when the range sits past either end.
    const shift = notes[0] < 36 ? 36 - notes[0] : notes.at(-1) > 84 ? 84 - notes.at(-1) : 0;
    const out = notes.map((n) => n + shift);
    return out[0] >= 36 && out.at(-1) <= 84 ? out : null;
}

/**
 * Where a held voice starts in `samples`: the first point of a stretch at least `holdSeconds` long whose 20 ms windows
 * are all over `floor` (RMS), or -1. Quiet breaths and clicks are shorter than a held note.
 */
export function voiceStart(samples, sampleRate, { floor = 0.02, holdSeconds = 0.4 } = {}) {
    const win = Math.max(1, Math.round(sampleRate * 0.02));
    const need = Math.ceil((holdSeconds * sampleRate) / win);
    let run = 0;
    for (let w = 0; w * win + win <= samples.length; w++) {
        let sum = 0;
        for (let i = w * win; i < (w + 1) * win; i++) sum += samples[i] * samples[i];
        if (Math.sqrt(sum / win) >= floor) {
            run += 1;
            if (run >= need) return (w - run + 1) * win;
        } else run = 0;
    }
    return -1;
}

/**
 * A note's piece: NOTE_SECONDS from where the voice starts, then the GAP_SECONDS the singer's recording holds after it
 * (their breath, the room), or null when the voice starts too late for both.
 */
export function notePiece(samples, sampleRate) {
    const start = voiceStart(samples, sampleRate);
    const length = Math.round((NOTE_SECONDS + GAP_SECONDS) * sampleRate);
    if (start < 0 || start + length > samples.length) return null;
    return samples.slice(start, start + length);
}

/**
 * The clip: the pieces in order, each note with its own recorded gap after it, the last ending on its note; only the
 * clip's two outer edges fade (EDGE_SECONDS), as one channel: 6 × 3.0 s + 5 × 0.6 s = 21 s.
 */
export function guidedClip(pieces, sampleRate) {
    const noteLength = Math.round(NOTE_SECONDS * sampleRate);
    const parts = pieces.map((piece, i) => (i === pieces.length - 1 ? piece.subarray(0, noteLength) : piece));
    const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const part of parts) {
        out.set(part, at);
        at += part.length;
    }
    const edge = Math.min(out.length >> 1, Math.round(EDGE_SECONDS * sampleRate));
    for (let i = 0; i < edge; i++) {
        const gain = i / edge;
        out[i] *= gain;
        out[out.length - 1 - i] *= gain;
    }
    return out;
}

/** The request's `guided`, as the server checks it: the notes alone (the timing above is the server's, fixed). */
export const guidedBody = (notes) => ({ version: 1, notes });
