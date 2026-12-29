// Whether a choir's take has the tune in it, found as the AI choir's renderer finds it (voices/scripts/make_meta.py: sung_key, best_offset, align_phrases;
// ref_prep.py: phrase_fit): in whatever key it was sung, in the singer's own tuning, each line where it was sung and at their own pace. So another key, a late
// start or a slow line is never a miss; other notes, speech or a hum of something else is. TUNE_RULES are the renderer's own numbers
// (tool/choir_rules_check.py fails when they differ). Pure: nothing here changes the take.

/** The renderer's own numbers, by the names they have there. Never changed here alone. */
export const TUNE_RULES = Object.freeze({
    MIN_MATCH: 0.6, // of the notes' time, sung on them
    KNOWN_OFFSET_WINDOW: 0.5, // seconds either side of the song's start
    KEY_PREFERENCE: 0.97, // the written key or an octave from it, unless another is clearly nearer
    ANCHOR_MATCH: 0.3,
    PACE_MATCH: 0.6,
    TUNE_STEP: 0.5, // semitones a line may drift from the one before
    DRIFT_MOST: 1.5,
    TUNE_MOST: 0.5,
    STEADY_FRAMES: 11,
    FREE_SHIFT: 1, // seconds a line may come early or late
    CLIP_MIN_SECONDS: 12,
    CLIP_MAX_SECONDS: 24,
});
const FRAME = 0.02; // seconds, the renderer's
const NEAR = 0.75; // semitones from its note, and still on it
const STEP = 0.02; // seconds, between the places tried
// Where the renderer looks, then further: the tune found only there is sent with its key and its start put right (`moved`).
const REACHES = [
    { keys: 12, early: TUNE_RULES.KNOWN_OFFSET_WINDOW, late: TUNE_RULES.KNOWN_OFFSET_WINDOW },
    { keys: 30, early: 1, late: 8 },
];

const BREATH = 0.25; // seconds, taken from the note before

const clamp = (x, low, high) => Math.min(high, Math.max(low, x));
function median(list) {
    const sorted = Float64Array.from(list).sort();
    const half = sorted.length >> 1;
    return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
}
const range = (from, to, step) => Array.from({ length: Math.floor((to - from) / step + 1e-6) + 1 }, (_, i) => from + i * step);
/** The same, nearest `middle` first: of two that fit alike, the nearer is meant. */
const nearest = (list, middle) => [...list].sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle));
const PACES = range(0.6, 1.6, 0.02);
const SCALES = range(0.88, 1.12, 0.02);
const SHIFTS = range(-TUNE_RULES.FREE_SHIFT, TUNE_RULES.FREE_SHIFT, STEP);

/** The notes as whole phrases, `[[{ start, end, midi }]]`, in the take's own seconds: apart at a rest, or at a breath with a note before it long enough to take it from. */
export function phrasesOf(notes, { beatSeconds, startSeconds, shift = 0, stopBeat = null }) {
    const sung = notes.filter((note) => stopBeat === null || note.beat < stopBeat).map((note) => ({ start: note.beat * beatSeconds - startSeconds, end: (note.beat + note.length) * beatSeconds - startSeconds, midi: note.pitch + shift, breath: !!note.br }));
    const phrases = [];
    for (const [i, note] of sung.entries()) {
        const before = sung[i - 1];
        const long = before ? before.end - before.start : 0;
        if (before && note.breath && note.start - before.end < 0.05 && long > 0.6) before.end = note.start - Math.min(BREATH, long * 0.3);
        if (!before || note.start - before.end > 0.05) phrases.push([]);
        phrases.at(-1).push(note);
    }
    return phrases;
}

/** The pitch every 20 ms in semitones (MIDI), NaN unvoiced: a wobble at its centre, and the singer's own tuning taken out. */
function sungPitch({ hz, rate }) {
    const every = rate * FRAME;
    const raw = Float64Array.from({ length: Math.floor(hz.length / every) }, (_, i) => (hz[Math.round(i * every)] > 0 ? 69 + 12 * Math.log2(hz[Math.round(i * every)] / 440) : NaN));
    const half = TUNE_RULES.STEADY_FRAMES >> 1;
    const steady = raw.map((midi, i) => (Number.isNaN(midi) ? NaN : median(raw.slice(Math.max(0, i - half), i + half + 1).filter((x) => !Number.isNaN(x)))));
    let [x, y] = [0, 0];
    for (const midi of steady) if (!Number.isNaN(midi)) [x, y] = [x + Math.cos(2 * Math.PI * midi), y + Math.sin(2 * Math.PI * midi)];
    const tuning = Math.atan2(y, x) / (2 * Math.PI);
    return steady.map((midi) => midi - tuning);
}

/** The key it was sung in, in semitones from the notes: from which pitches were sung and how long, whatever the timing. */
function keySung(sung, notes, most) {
    const share = (pairs) => {
        const bins = new Float64Array(200);
        let all = 0;
        for (const [midi, much] of pairs) [bins[clamp(Math.round(midi) + 36, 0, 199)], all] = [bins[clamp(Math.round(midi) + 36, 0, 199)] + much, all + much];
        return bins.map((much) => much / (all || 1));
    };
    const heard = share(Array.from(sung.filter((midi) => !Number.isNaN(midi)), (midi) => [midi, 1]));
    const written = share(notes.map((note) => [note.midi, note.end - note.start]));
    let best = { score: -1, key: 0 };
    for (let key = -most; key <= most; key++) {
        const overlap = heard.reduce((sum, much, i) => sum + Math.min(much, written[i - key] ?? 0), 0);
        const score = key % 12 ? overlap * TUNE_RULES.KEY_PREFERENCE : overlap;
        if (score > best.score) best = { score, key };
    }
    return best.key;
}

const frames = (sung, from, to) => sung.subarray(clamp(Math.ceil(from / FRAME - 1e-6), 0, sung.length), clamp(Math.ceil(to / FRAME - 1e-6), 0, sung.length));

/** Each line's notes moved and stretched to where they were sung, looked for near where the line before ended up. */
function placed(sung, lines, key, start) {
    const { ANCHOR_MATCH, PACE_MATCH, TUNE_STEP, DRIFT_MOST } = TUNE_RULES;
    let before = null; // the line before: { written, end }, where it ended on the page and in the take
    let [tuning, pace] = [0, null];
    return lines.map((line) => {
        const first = line[0].start + start;
        const expected = before ? before.end + (first - before.written) * (pace ?? 1) : first;
        const at = (seconds, shift, scale) => expected + shift + (seconds + start - first) * scale;
        const tried = (shift, scale) => {
            const off = [];
            let all = 0;
            for (const note of line) {
                const heard = frames(sung, at(note.start, shift, scale), at(note.end, shift, scale));
                all += heard.length;
                for (const midi of heard) if (!Number.isNaN(midi)) off.push(midi - note.midi - key);
            }
            const near = off.filter((x) => Math.abs(x - tuning) < 1.5);
            const own = clamp(clamp(near.length ? median(near) : tuning, tuning - TUNE_STEP, tuning + TUNE_STEP), -DRIFT_MOST, DRIFT_MOST);
            return { score: all ? off.filter((x) => Math.abs(x - own) < NEAR).length / all : -1, shift, scale, tuning: own };
        };
        let best = { score: -1, shift: 0, scale: 1, tuning };
        let usual = best; // the best near the written pace, where no pace of their own is clear
        for (const scale of nearest(pace === null ? PACES : SCALES.map((x) => clamp(x * pace, PACES[0], PACES.at(-1))), pace ?? 1)) {
            for (const shift of SHIFTS) {
                const one = tried(shift, scale);
                if (one.score > best.score) best = one;
                if (Math.abs(scale - 1) < 0.121 && one.score > usual.score) usual = one;
            }
        }
        if (pace === null && best.score < PACE_MATCH) best = usual;
        if (best.score < ANCHOR_MATCH) best = { ...best, shift: 0, scale: 1, tuning }; // not sung anywhere near: left where it was expected
        const shift = before ? Math.max(best.shift, before.end + 2 * FRAME - expected) : best.shift;
        const moved = line.map((note) => ({ ...note, start: at(note.start, shift, best.scale), end: at(note.end, shift, best.scale) }));
        before = { written: line.at(-1).end + start, end: moved.at(-1).end };
        tuning = best.tuning;
        if (best.score >= PACE_MATCH || (pace !== null && best.score >= ANCHOR_MATCH)) pace = best.scale;
        return { notes: moved, tuning };
    });
}

/** How much of these lines' time was sung on their notes, each in its own tuning. */
function fitOf(sung, lines, key) {
    let [hit, all] = [0, 0];
    for (const { notes, tuning } of lines) {
        const off = notes.flatMap((note) => Array.from(frames(sung, note.start, note.end), (midi) => midi - note.midi - key));
        const near = off.filter((x) => Math.abs(x - tuning) < 1.5);
        const own = clamp(near.length ? clamp(median(near), tuning - TUNE_RULES.TUNE_MOST, tuning + TUNE_RULES.TUNE_MOST) : tuning, -TUNE_RULES.DRIFT_MOST, TUNE_RULES.DRIFT_MOST);
        hit += off.filter((x) => Math.abs(x - own) < NEAR).length;
        all += off.length;
    }
    return all ? hit / all : 0;
}

/**
 * The tune in a take: `{ found, fit, lines, moved }`. `track` is its pitch (pitchtrack.js), `seconds` its length; `notes` are the tune's, `transpose` the
 * semitones it was played from them, `startSeconds` where the take's first frame is in the song. `fit` is the best stretch the voice could be made from, `lines`
 * the notes where they were sung. `moved` is null, or `{ key, late }`: the tune is there, but in a key or so late that the renderer wouldn't look for it; sent
 * moved by these it's found. Pure.
 */
export function takeTune(track, { notes, beatSeconds, startSeconds = 0, transpose = 0, seconds }) {
    const sung = sungPitch(track);
    const lines = phrasesOf(notes, { beatSeconds, startSeconds, shift: transpose });
    const missing = { found: false, fit: 0, lines, moved: null };
    if (!lines.length) return { ...missing, found: true }; // no notes to look for
    if (!sung.some((midi) => !Number.isNaN(midi))) return missing;
    let first = null;
    for (const reach of REACHES) {
        const key = keySung(sung, lines.flat(), reach.keys);
        let start = { score: -1, late: 0 };
        for (const late of nearest(range(-reach.early, reach.late, STEP), 0)) {
            const score = lines.flat().reduce((sum, note) => sum + frames(sung, note.start + late, note.end + late).reduce((n, midi) => n + (Math.abs(midi - note.midi - key) < NEAR), 0), 0);
            if (score > start.score) start = { score, late };
        }
        const where = placed(sung, lines, key, start.late);
        // Any stretch of whole lines, as long as the renderer takes, may be the voice.
        let fit = 0;
        for (let i = 0; i < where.length; i++) {
            for (let j = i; j < where.length; j++) {
                const [from, to] = [where[i].notes[0].start - 0.2, where[j].notes.at(-1).end + 0.15];
                if (to - from >= TUNE_RULES.CLIP_MIN_SECONDS && to - from <= TUNE_RULES.CLIP_MAX_SECONDS && to <= seconds) fit = Math.max(fit, fitOf(sung, where.slice(i, j + 1), key));
            }
        }
        const tune = { found: fit >= TUNE_RULES.MIN_MATCH, fit, lines: where.map((line) => line.notes), moved: null };
        if (tune.found && first) tune.moved = { key: key < -12 ? key + 12 : key > 12 ? key - 12 : 0, late: Math.abs(start.late) > 1 ? start.late : 0 };
        if (tune.found) return tune;
        first ??= tune;
    }
    return first;
}
