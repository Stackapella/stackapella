// Your first song's line (docs/first-song-plan.md): the first line of Amazing Grace, in four parts inside one octave, as its own
// small song file (templates/free/amazing-grace-line.json: never listed, so it's read here, not from the library). Its notes in
// the singer's key, its words, the held part's breaths, and the parts mixed. Pure, but for loadLine.

import { renderPart } from './synth.js';
import { validateTemplate } from './templates.js';

const FILE = '/templates/amazing-grace-line.json';
/** The file's parts by what the screens call them (a song file can only say soprano, alto, tenor and bass). */
const CALLED = { tenor: 'held', soprano: 'tune', bass: 'low', alto: 'high' };
const TUNE_LEVEL = 0.34; // the tune, a little forward
const GUIDE_LEVEL = 0.24; // each other practice voice
const MINE_LEVEL = 0.8; // their own part, over them all (a kept part peaks at half)
const BREATH_SECONDS = 0.3; // let go this long before the held part's next breath comes in, at least
const TAIL_SECONDS = 0.6;
const PEAK = 0.95;

let loading = null;

/** The line's song, read once; asked again after a failure (offline, say). */
export function loadLine() {
    loading ??= fetch(FILE)
        .then((response) => {
            if (!response.ok) throw new Error(`The first song's line could not load (${response.status})`);
            return response.json();
        })
        .then(validateTemplate)
        .catch((error) => {
            loading = null;
            throw error;
        });
    return loading;
}

const beatSeconds = (line) => 60 / line.tempo;
const partCalled = (line, called) => line.parts.find((p) => CALLED[p.key] === called);
/** The pitch the held part is written on: the singer's note, moved to wherever theirs is. */
const written = (line) => partCalled(line, 'held').guide.notes[0].pitch;

/** The line's seconds, to the end of its last note. */
export const lineSeconds = (line) => Math.max(...line.parts.flatMap((p) => p.guide.notes.map((n) => n.beat + n.length))) * beatSeconds(line);

/** Each part around `home` (MIDI; theirs as they sing it may fall between two notes): `[{ part, notes }]`. */
export function lineParts(line, home) {
    const by = home - written(line);
    return line.parts.map((p) => ({ part: CALLED[p.key], notes: p.guide.notes.map((n) => ({ beat: n.beat, length: n.length, pitch: n.pitch + by })) }));
}

/** The held part's breaths in seconds, `[{ start, seconds }]`, each let go in time for the next. */
export function heldSpans(line) {
    const notes = partCalled(line, 'held').guide.notes;
    const beat = beatSeconds(line);
    return notes.map((n, i) => {
        const next = notes[i + 1] ? (notes[i + 1].beat - n.beat) * beat - BREATH_SECONDS : Infinity;
        return { start: n.beat * beat, seconds: Math.min(n.length * beat, next) };
    });
}

/** The tune's words, `[{ text, seconds }]`, each syllable at its start. */
export function lineWords(line) {
    return partCalled(line, 'tune').guide.notes.filter((n) => n.lyric).map((n) => ({ text: n.lyric, seconds: n.beat * beatSeconds(line) }));
}

/**
 * The line as one sound: the practice voices around `home`, with `mine` (the singer's own takes by part, each
 * `{ samples, sampleRate }` from beat 0) in their places. `without`: parts left out altogether (the one being sung now).
 */
export function lineMix(line, home, sampleRate, { mine = {}, without = [] } = {}) {
    const out = new Float32Array(Math.round((lineSeconds(line) + TAIL_SECONDS) * sampleRate));
    const add = (samples, level, rate = sampleRate) => {
        const step = rate / sampleRate;
        for (let i = 0; i < out.length && i * step < samples.length - 1; i++) {
            const p = i * step;
            const k = Math.floor(p);
            out[i] += (samples[k] + (samples[k + 1] - samples[k]) * (p - k)) * level;
        }
    };
    for (const { part, notes } of lineParts(line, home)) {
        if (without.includes(part)) continue;
        if (mine[part]) add(mine[part].samples, MINE_LEVEL, mine[part].sampleRate);
        else add(renderPart(notes, { bpm: line.tempo, sampleRate, human: 'guide', seed: 1 }), part === 'tune' ? TUNE_LEVEL : GUIDE_LEVEL);
    }
    let peak = 0;
    for (const v of out) peak = Math.max(peak, Math.abs(v));
    if (peak > PEAK) for (let i = 0; i < out.length; i++) out[i] *= PEAK / peak;
    return { samples: out, sampleRate };
}
