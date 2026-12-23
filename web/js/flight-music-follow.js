// How a flight's music follows the singer when it's heard again (docs/fly-replay-plan.md, "The music"). They sang it in their own time, a
// little late here, a breath there, and a pianist beside them would go with that: so where each of their notes began is found in the flight's own
// pitch line and their recording, and the accompanist's time is a smooth line through them, free at the breaths. The music is also tuned to them, by at most
// half a semitone. Nothing of theirs is moved or retuned. Pure, and run in the worker (flight-music-worker.js).

import { STEP } from './flight-ears.js';
import { FINE } from './flight-line.js';

const HOP = 0.02; // seconds: how finely a note's start is looked for
const EARLY = 0.7; // seconds before its beat that a note may start, and after
const LATE = 2.2;
const DRIFT = 1.3; // the most that may change from one note to the next
const UNSUNG = 0.45; // what a moment with no pitch costs a note that should be sounding: 1 is a wrong note
const CONSONANT = 4; // what a clear start of sound is worth to a note that begins there
const HALF = 0.5; // beats: the accompanist's time is drawn through points this far apart

const octaves = (semitones) => semitones - 12 * Math.round(semitones / 12);
const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));

/** How strongly a syllable begins at each HOP of a recording, 0 to 1: the rise of its sound in two bands (vowels, then consonants). */
export function onsetsOf({ samples, sampleRate, at = 0 }, frames) {
    const width = Math.round(HOP * sampleRate);
    const first = Math.round(at / HOP);
    const pole = (hz) => 1 - Math.exp((-2 * Math.PI * hz) / sampleRate);
    const poles = [200, 900, 3000].map(pole);
    const low = [0, 0, 0];
    const count = Math.floor(samples.length / width);
    const loud = [new Float32Array(count), new Float32Array(count)];
    for (let n = 0, i = 0; n < count; n++) {
        let vowels = 0;
        let edges = 0;
        for (const end = i + width; i < end; i++) {
            const x = samples[i];
            low[0] += poles[0] * (x - low[0]);
            low[1] += poles[1] * (x - low[1]);
            low[2] += poles[2] * (x - low[2]);
            vowels += (low[1] - low[0]) ** 2;
            edges += (low[2] - low[1]) ** 2;
        }
        loud[0][n] = vowels;
        loud[1][n] = edges;
    }
    const rise = new Float32Array(frames);
    for (const band of loud) {
        const most = band.reduce((a, b) => Math.max(a, b), 0) || 1;
        const db = band.map((power) => 10 * Math.log10(power / most + 1e-4));
        for (let n = 3; n < count - 1; n++) if (n + first >= 0 && n + first < frames) rise[n + first] += Math.max(0, db[n + 1] - Math.min(db[n - 1], db[n - 2], db[n - 3])) / 24;
    }
    // Only the crest of each counts in full.
    return rise.map((v, n) => Math.min(1, v >= (rise[n - 1] ?? 0) && v >= (rise[n + 1] ?? 0) ? v : v * 0.4));
}

/**
 * Where each note was sung: `notes` (`{ beat, length, midi, br }`, as the singer sang them), `line` the flight's (flight-line.js), `recording` theirs. Each
 * comes back with `at`, the second it began, `off`, how far from its pitch it was held (semitones, any octave), and `sure`, 0 to 1. Found all at once, so one odd
 * reading can't pull a note away from its neighbors.
 */
export function heardAt({ line, recording, notes, secondsPerBeat }) {
    const list = notes.map((note, i) => ({ beat: note.beat, end: note.beat + note.length, midi: note.midi, br: !!note.br, again: !!i && !note.br && notes[i - 1].midi === note.midi }));
    if (!list.length) return [];
    const frames = Math.ceil((list.at(-1).end * secondsPerBeat + LATE + 2) / HOP);
    const pitch = Float32Array.from({ length: frames }, (_, f) => (line.heard[Math.round((f * HOP - line.from) / STEP)] || NaN) / FINE);
    const rise = onsetsOf(recording, frames);
    const before = Math.round(EARLY / HOP);
    const width = before + Math.round(LATE / HOP) + 1;
    const reach = Math.round(DRIFT / HOP);
    const due = list.map((note) => Math.round((note.beat * secondsPerBeat) / HOP));
    const long = list.map((note) => Math.round(((note.end - note.beat) * secondsPerBeat) / HOP));
    const sungBefore = new Float32Array(frames + 1); // the singing left out before the first note
    for (let f = 0; f < frames; f++) sungBefore[f + 1] = sungBefore[f] + (Number.isNaN(pitch[f]) ? 0 : 0.8);
    let bias = 0; // how far off they usually are, for one who sings the tune's shape a little flat

    function search() {
        const back = [];
        let was = null;
        let wrong = null; // for the note before: how wrong its pitch is, summed from the first moment it could start
        const wrongOf = (i) => {
            const from = due[i] - before;
            const sum = new Float32Array(width + reach + long[i] * 2 + 20);
            for (let k = 0; k < sum.length - 1; k++) {
                const off = Math.abs(octaves((pitch[from + k] ?? NaN) - list[i].midi - bias));
                sum[k + 1] = sum[k] + (Number.isNaN(off) ? UNSUNG : Math.min(1, (off / 1.6) ** 1.5));
            }
            return sum;
        };
        list.forEach((note, i) => {
            const cost = new Float32Array(width).fill(Infinity);
            const from = new Int32Array(width);
            const start = (k) => due[i] - before + k;
            if (!i) {
                for (let k = 0; k < width; k++) if (start(k) >= 0) cost[k] = 0.004 * Math.abs(k - before) + (sungBefore[start(k)] ?? 0) - CONSONANT * (rise[start(k)] ?? 0);
            } else {
                const apart = Math.max(1, due[i] - due[i - 1]);
                const stretch = 7 * Math.sqrt(apart * HOP); // a long note may be longer more easily than a short one twice as long
                const most = Math.max(long[i - 1] + 15, Math.round(long[i - 1] * 1.5));
                const stretched = Float32Array.from({ length: apart + reach + 1 }, (_, d) => (d > 2 ? stretch * Math.log(d / apart) ** 2 : Infinity));
                for (let k = 0; k < width; k++) {
                    if (start(k) < 0) continue;
                    for (let j = Math.max(0, k - reach + 1); j < Math.min(width, k + reach); j++) {
                        const d = apart + k - j;
                        if (d <= 2 || was[j] === Infinity) continue;
                        const c = was[j] + wrong[Math.min(wrong.length - 1, j + Math.min(d, most))] - wrong[j] + stretched[d];
                        if (c < cost[k]) {
                            cost[k] = c;
                            from[k] = j;
                        }
                    }
                    cost[k] -= CONSONANT * (rise[start(k)] ?? 0);
                }
            }
            back.push(from);
            was = cost;
            wrong = wrongOf(i);
        });
        let best = 0;
        let least = Infinity;
        was.forEach((c, k) => {
            const whole = c + wrong[k + long.at(-1)] - wrong[k];
            if (whole < least) [best, least] = [k, whole];
        });
        for (let i = list.length - 1; i >= 0; i--) {
            list[i].at = (due[i] - before + best) * HOP;
            best = back[i][best];
        }
        list.forEach((note, i) => {
            const until = Math.min(list[i + 1]?.at ?? Infinity, note.at + long[i] * HOP * 1.3);
            const heard = [];
            for (let f = Math.round((note.at + 0.06) / HOP); f < (until - 0.04) / HOP; f++) if (!Number.isNaN(pitch[f] ?? NaN)) heard.push(octaves(pitch[f] - note.midi - bias) + bias);
            note.off = heard.length ? median(heard) : null;
            const steady = heard.filter((off) => Math.abs(off - note.off) < 0.8).length * HOP;
            note.sure = heard.length * HOP > 0.1 && Math.abs(note.off - bias) < 1.6 ? Math.min(1, steady / 0.3) : 0;
        });
    }
    search();
    const offs = list.filter((note) => note.sure).map((note) => note.off);
    if (offs.length > 5 && Math.abs(median(offs)) > 0.15) {
        bias = clamp(median(offs), -2.5, 2.5);
        search();
    }
    return list;
}

/**
 * The accompanist's time: a function from a beat of the song to a second of the recording, `tempo(beat)` how fast it goes there (1 as written, 0.8 slower).
 * `sung` is heardAt's; `from` and `to` the beats it's asked for. Smooth, as a player is, but loose at a breath; a note far from the rest pulls it less each round. Before the first note
 * they're sure of and after the last it goes as written.
 */
export function follow(sung, { secondsPerBeat, from, to, perBar = 4, pickup = 0 }) {
    const sure = sung.filter((note) => note.sure);
    if (sure.length < 2) return Object.assign((beat) => beat * secondsPerBeat, { tempo: () => 1 });
    let time = null;
    for (let round = 0; round < 4; round++) time = fitted(time);
    return time;

    function fitted(last) {
        const n = Math.round((to - from) / HALF) + 1;
        const beatAt = (i) => from + i * HALF;
        // Least squares on how late they are at each point: a matrix of five bands, solved in one pass down and one up.
        const band = [new Float64Array(n), new Float64Array(n), new Float64Array(n)];
        const right = new Float64Array(n);
        const add = (i, j, v) => (band[j - i][i] += v);
        const breaths = sung.filter((note) => note.br).map((note) => note.beat);
        for (let i = 1; i < n - 1; i++) {
            const stiff = breaths.some((beat) => Math.abs(beat - beatAt(i)) <= 1.01) ? 0.7 : 6;
            add(i - 1, i - 1, stiff), add(i - 1, i, -2 * stiff), add(i - 1, i + 1, stiff), add(i, i, 4 * stiff), add(i, i + 1, -2 * stiff), add(i + 1, i + 1, stiff);
        }
        for (let i = 0; i < n - 1; i++) add(i, i, 0.002), add(i + 1, i + 1, 0.002), add(i, i + 1, -0.002);
        for (let i = 0; i < n; i++) add(i, i, 1e-6);
        for (const note of sure) {
            const main = note.br || Math.abs(((((note.beat - pickup + 0.01) % perBar) + perBar) % perBar) - 0.01) < 0.01; // a first beat, or a phrase's first note
            const far = last ? 1 + ((note.at - last(note.beat)) / 0.13) ** 2 : 1;
            const weight = (note.sure * (main ? 1 : 0.6) * Math.min(1, ((note.end - note.beat) * secondsPerBeat) / 0.5) * (note.again ? 0.5 : 1)) / far;
            const x = (note.beat - from) / HALF;
            const i = clamp(Math.floor(x), 0, n - 2);
            const u = x - i;
            const late = note.at - note.beat * secondsPerBeat;
            add(i, i, weight * (1 - u) ** 2), add(i + 1, i + 1, weight * u * u), add(i, i + 1, weight * u * (1 - u));
            right[i] += weight * (1 - u) * late;
            right[i + 1] += weight * u * late;
        }
        const down = band.map((values) => values.slice()); // the factor L D L': D in [0], L's two bands below in [1] and [2]
        for (let i = 0; i < n; i++) {
            for (let k = 1; k <= 2 && i - k >= 0; k++) down[0][i] -= down[k][i - k] ** 2 * down[0][i - k];
            for (let k = 1; k <= 2 && i + k < n; k++) {
                if (k === 1 && i) down[1][i] -= down[1][i - 1] * down[2][i - 1] * down[0][i - 1];
                down[k][i] /= down[0][i];
            }
        }
        const late = right.slice();
        for (let i = 0; i < n; i++) for (let k = 1; k <= 2 && i - k >= 0; k++) late[i] -= down[k][i - k] * late[i - k];
        for (let i = n - 1; i >= 0; i--) {
            late[i] /= down[0][i];
            for (let k = 1; k <= 2 && i + k < n; k++) late[i] -= down[k][i] * late[i + k];
        }
        const between = (beat) => {
            const x = clamp((beat - from) / HALF, 0, n - 1);
            const i = Math.min(n - 2, Math.floor(x));
            return beat * secondsPerBeat + late[i] + (x - i) * (late[i + 1] - late[i]);
        };
        const [first, end] = [sure[0].beat, sure.at(-1).beat];
        const at = (beat) => (beat < first ? between(first) + (beat - first) * secondsPerBeat : beat > end ? between(end) + (beat - end) * secondsPerBeat : between(beat));
        return Object.assign(at, { tempo: (beat) => secondsPerBeat / Math.max(0.05, 2 * (at(beat + 0.25) - at(beat - 0.25))) });
    }
}

/** How sharp or flat they settle, in semitones, at a beat: the music goes there with them, slowly, and never past `most`. */
export function tuningOf(sung, { secondsPerBeat, most = 0.5 }) {
    const near = sung.filter((note) => note.sure && Math.abs(note.off) < 0.95);
    if (near.length < 4) return () => 0;
    const usual = median(near.map((note) => note.off));
    const kept = near.filter((note) => Math.abs(note.off - usual) <= 0.45);
    return (beat) => {
        let weight = 6;
        let sum = 6 * usual;
        for (const note of kept) {
            const w = note.sure * (note.end - note.beat) * Math.exp(-((((note.beat - beat) * secondsPerBeat) / 7) ** 2));
            weight += w;
            sum += w * note.off;
        }
        return clamp(sum / weight, -most, most);
    };
}
