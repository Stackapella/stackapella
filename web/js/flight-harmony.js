// A real singer's harmony behind a flight heard again (docs/fly-replay-plan.md, "Her harmony"; Hillel, 2026-12-23: "have them as a lead and her as the background
// harmonizing"). She recorded the part on the song's own beats; the one who flew it took their own time. So she goes with them as the piano does, by the same smooth time
// (flight-music-follow.js), and is tuned to them by a hair. Her recording is read straight through, sample for sample, and only where she has drifted a few hundredths of a second
// from where she should be is a small piece left out or sung again, where her sound matches itself. Someone too far off for that isn't offered her. Pure; run in the worker.
//
//   harmonyFor(template, sung, shift, voices)   whose recording it is, and which part: `{ partKey, recording }`, or null
//   underFor(template, sung, shift, voices)    whose goes under a harmony they sang over themselves
//   harmonyKeys(template, sung, voices)         the keys there's one in
//   sitsWith(heard, time, tuning)               whether she can go with this flight: `{ ok, why }`
//   sungIn(levels, at)                         when a recording is sung in, breath to breath
//   linesOf(levels, at, phrases)               where each line really begins and ends in a recording
//   together(theirs, hers, phrases)            what of hers is sung at each second, for the two to begin and end each line as one
//   beside(voice, { time, tuning, … })          her recording in the singer's time and tuning

import { laterThan, tuneOf } from './kite-game.js';

export const STEPS = 0.6; // semitones, the most she's ever retuned: a hair flat or sharp with them, never to another key (a key is the next recording's work)
const PIECE = 0.03; // seconds: how long one place in her recording turns into another
const LOOK = 0.012; // seconds either side that a place alike is looked for: a period and more of her lowest note
const SLACK = 0.018; // seconds she may be from where she should be, before anything is done: nobody hears it in a harmony

/** The parts that may go behind the one they sing, the best first: the alto behind the tune, then any other harmony; the tune behind any harmony. */
function behindPart(template, sung) {
    const tune = tuneOf(template).key;
    return (sung ?? tune) === tune ? ['alto', ...template.parts.map(({ key }) => key)].filter((key, i, all) => key !== tune && all.indexOf(key) === i) : [tune];
}

/** The keys a real singer can go with that part in, for a flight's key to be chosen near one (flight-guide.js, nearestKey). */
export function harmonyKeys(template, sung, voices) {
    const parts = behindPart(template, sung);
    return voices.filter((voice) => parts.includes(voice.partKey)).map(({ transpose }) => transpose);
}

/** Whose recording goes behind them: the first of those parts that was sung in their key. */
export function harmonyFor(template, sung, shift, voices) {
    for (const partKey of behindPart(template, sung)) {
        // In their very key, an octave away or not: the tuning is the only thing ever moved.
        const recording = voices.find((voice) => voice.partKey === partKey && (shift - voice.transpose) % 12 === 0)?.recording;
        if (recording) return { partKey, recording };
    }
    return null;
}

/**
 * Whose recording goes under them where they sang a harmony over themselves: of that very part, so the two of them are a chord even where neither of theirs is quite on its note. `sung`: their
 * parts' keys as they were sung, null for one sung freely; the last of them somebody real sang in their key. None under the tune: the piano has it, and it's theirs to be off. A round's next voice
 * is its tune again, so where nobody sang that part her recording of the tune does, `after` beats later (`of`: the part it's a recording of).
 */
export function underFor(template, sung, shift, voices) {
    const tune = tuneOf(template);
    const by = (key) => voices.find((voice) => voice.partKey === key && (shift - voice.transpose) % 12 === 0)?.recording;
    for (const partKey of [...sung].reverse()) {
        if (!partKey || partKey === tune.key) continue;
        const recording = by(partKey);
        if (recording) return { partKey, recording, of: partKey, after: 0 };
        const later = laterThan(tune, template.parts.find(({ key }) => key === partKey));
        if (later && by(tune.key)) return { partKey, recording: by(tune.key), of: tune.key, after: later.after };
    }
    return null;
}

const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0;

/**
 * Whether she makes it sound better: most of the notes found and near enough in tune, sung close to one steady time, and that time not far from the song's.
 * `heard` is heardAt's, `time` and `tuning` flight-music-follow.js's, as the music was made with.
 */
export function sitsWith(heard, time, tuning) {
    const sure = heard.filter((note) => note.sure);
    if (sure.length < Math.max(4, heard.length * 0.7)) return { ok: false, why: 'unsung' };
    const inTune = sure.filter((note) => Math.abs(note.off - tuning(note.beat)) < 0.6).length / heard.length;
    if (inTune < 0.75) return { ok: false, why: 'pitch' };
    if (Math.abs(median(sure.map((note) => note.off))) > STEPS + 0.15) return { ok: false, why: 'tuning' };
    if (median(sure.map((note) => Math.abs(note.at - time(note.beat)))) > 0.09) return { ok: false, why: 'time' };
    const tempos = sure.map((note) => time.tempo(note.beat)).sort((a, b) => a - b);
    if (tempos[Math.floor(tempos.length * 0.1)] < 0.78 || tempos[Math.floor(tempos.length * 0.9)] > 1.28) return { ok: false, why: 'tempo' };
    return { ok: true, why: null };
}

/**
 * Her recording (`{ samples, sampleRate, at }`, `at` where in the song it starts) in the singer's time: `time(beat)` the second of theirs a beat is at, `tuning(beat)` semitones,
 * `secondsPerBeat` hers, `to` the last beat. Answers the same shape, `cuts` how many places were joined. `sungAt(beat)`: the second of the recording a beat is sung at, when that isn't
 * the song's own (their own voice again, in a round), and then `from` and `to` are all of it that's wanted.
 */
export function beside({ samples, sampleRate, at = 0 }, { time, tuning, secondsPerBeat, from, to, sungAt = null }) {
    const begins = sungAt ? from : Math.max(from, at / secondsPerBeat);
    const ends = sungAt ? to : Math.min(to, (at + samples.length / sampleRate) / secondsPerBeat);
    sungAt ??= (beat) => beat * secondsPerBeat;
    // Where in the song they are at each hundredth of a second of theirs, from the beats' own times.
    const start = time(begins);
    const length = Math.max(0, Math.ceil((time(ends) - start) * sampleRate));
    const out = new Float32Array(length);
    const GRID = 0.05;
    const beats = Array.from({ length: Math.ceil((ends - begins) / GRID) + 2 }, (_, i) => begins + i * GRID);
    const seconds = beats.map(time);
    for (let i = 1; i < seconds.length; i++) seconds[i] = Math.max(seconds[i], seconds[i - 1] + 1e-4); // never back
    let k = 0;
    const beatAt = (second) => {
        while (k < beats.length - 2 && seconds[k + 1] < second) k++;
        return beats[k] + (GRID * (second - seconds[k])) / (seconds[k + 1] - seconds[k]);
    };
    const hop = Math.round(0.01 * sampleRate);
    const piece = Math.round(PIECE * sampleRate);
    const look = Math.round(LOOK * sampleRate);
    const slack = SLACK * sampleRate;
    const read = (place) => { // between two samples, smoothly
        const n = Math.floor(place);
        const f = place - n;
        const [a, b, c, d] = [samples[n - 1] ?? 0, samples[n] ?? 0, samples[n + 1] ?? 0, samples[n + 2] ?? 0];
        return f ? b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))) : b;
    };
    const quiet = (place) => { // how loud she is around there: a place in a breath may be moved to at once
        let sum = 0;
        for (let i = Math.max(0, place - look); i < Math.min(samples.length, place + look); i += 8) sum += samples[i] * samples[i];
        return Math.sqrt((sum * 8) / (2 * look));
    };
    const loud = Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / Math.max(1, samples.length));
    let place = (sungAt(begins) - at) * sampleRate; // where her recording is being read
    let going = null; // the place she's leaving, while two sound: { place, left }
    let cuts = 0;
    for (let n = 0; n < length; n += hop) {
        const beat = beatAt(start + n / sampleRate);
        const due = (sungAt(beat) - at) * sampleRate;
        const pace = 2 ** (Math.max(-STEPS, Math.min(STEPS, tuning(beat))) / 12);
        const off = place - due;
        const still = quiet(Math.round(place)) < loud * 0.05;
        if (!going && Math.abs(off) > (still ? slack / 4 : slack)) {
            // The nearest place to where she should be that looks like where she is: the wave goes on as if nothing happened.
            const middle = Math.round(due);
            let best = middle;
            if (!still) {
                let most = -Infinity;
                for (let j = -look; j <= look; j += 1) {
                    let [xy, yy] = [0, 1e-9];
                    for (let i = 0; i < piece; i += 4) {
                        const y = samples[middle + j + i] ?? 0;
                        xy += (samples[Math.round(place) + i] ?? 0) * y;
                        yy += y * y;
                    }
                    const alike = xy / Math.sqrt(yy);
                    if (alike > most) [most, best] = [alike, middle + j];
                }
            }
            going = { place, left: piece };
            place = best + (place - Math.round(place));
            cuts++;
        }
        for (let i = n; i < Math.min(length, n + hop); i++) {
            let v = read(place);
            if (going) {
                const x = going.left / piece; // 1 to 0; alike, so their levels add up to one
                const was = (1 - Math.cos(Math.PI * x)) / 2;
                v = v * (1 - was) + read(going.place) * was;
                going.place += pace;
                if (--going.left <= 0) going = null;
            }
            place += pace;
            out[i] = v;
        }
    }
    return { samples: out, sampleRate, at: start, cuts };
}

// ---- The two of them on one part (underFor). Two good singers of one line are 40 ms apart where it begins and 60 where it ends (measured on real takes, 2026-12-27), and a new one much more:
// heard as two people, and hers the one that goes on. So she begins and ends each line with them, and is still where they breathe.

const SILENT = -70; // dB: nothing under this is anybody
const HUSH = 0.08; // seconds: a gap shorter than this is a consonant
const NEARLY = 0.5; // and how far from where it's written a line's edge is looked for
const APART = 0.4; // the most she's moved
const SETTLES = 0.4; // seconds, at the least, to go over from how she came in to how she goes on
const LETS = 0.4; // and how much longer or shorter her last note may be made: it's held, so a piece more or less isn't heard

/** When there's singing in a recording whose loudness is `levels` (dB, by hundredths of a second, the first at `at`): `[[from, to]]`, in seconds. By its loudness alone: a word's first consonant and its last are part of it. */
export function sungIn(levels, at) {
    const sorted = [...levels].sort((a, b) => a - b);
    const [floor, top] = [0.1, 0.9].map((share) => sorted[Math.floor(sorted.length * share)]);
    const gate = Math.max(SILENT, top - 22, Math.min(floor + 8, top - 12)); // over the room, however noisy it is
    const runs = [];
    levels.forEach((level, n) => {
        if (level <= gate) return;
        const last = runs.at(-1);
        if (last && n - last[1] < HUSH * 100) last[1] = n + 1;
        else runs.push([n, n + 1]);
    });
    return runs.filter(([a, b]) => b - a >= 10).map((run) => run.map((n) => at + n / 100)); // a click is no singing
}

/** Where each of `phrases` (`[[from, to]]`, seconds as they're written) is really sung, by `sung` (sungIn): `[{ from, to, sang }]`; an edge is null where the line goes on into the next without a breath. */
export function linesOf(sung, phrases) {
    const gaps = [[-Infinity, sung[0]?.[0] ?? Infinity], ...sung.map(([, end], i) => [end, sung[i + 1]?.[0] ?? Infinity])];
    /** The longest gap that's about where one line ends and the next begins. */
    const between = (ends, begins) => gaps.reduce((best, gap) => {
        const long = Math.min(gap[1], begins + NEARLY) - Math.max(gap[0], ends - NEARLY);
        return long >= HUSH - 1e-6 && long > (best?.long ?? 0) ? { gap, long } : best;
    }, null)?.gap;
    const edges = phrases.map(([from], i) => between(phrases[i - 1]?.[1] ?? from - 2 * NEARLY, from));
    const last = phrases.at(-1)?.[1];
    edges.push(between(last, last + 2 * NEARLY));
    return phrases.map(([from, to], i) => {
        const loud = sung.reduce((sum, [a, b]) => sum + Math.max(0, Math.min(b, to) - Math.max(a, from)), 0);
        const [starts, ends] = [edges[i]?.[1], edges[i + 1]?.[0]].map((edge) => (Number.isFinite(edge) ? edge : null));
        return { from: starts, to: ends, sang: loud > 0.3 * (to - from) };
    });
}

/**
 * `(second) => second of hers`, by both their lines (linesOf) and `phrases` as they're written, with where the first note of each ends and the last begins: `[[from, to, over, last]]`. She begins and
 * ends each line exactly with them. Inside it she's only as late or early as they are for that part of the song: how one of them came in, or let go, says nothing of the notes in between.
 */
export function together(theirs, hers, phrases) {
    const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
    const held = (v, most) => Math.max(-most, Math.min(most, v));
    const both = theirs.map((line, i) => (line.sang && hers[i].sang ? { line, her: hers[i], by: line.from !== null && hers[i].from !== null ? held(hers[i].from - line.from, APART) : null } : null));
    const known = both.flatMap((one, i) => (one && one.by !== null ? [{ i, by: one.by, late: one.line.from - phrases[i][0] }] : []));
    if (!known.length) return (second) => second;
    const edges = [];
    const add = (at, by) => (edges.length && at <= edges.at(-1).at ? null : edges.push({ at, by }));
    both.forEach((one, i) => {
        if (!one) return;
        const near = [...known].sort((a, b) => Math.abs(a.i - i) - Math.abs(b.i - i)).slice(0, 3);
        const [by, late] = [middle(near.map((other) => other.by)), middle(near.map((other) => other.late))];
        const [from, to, over, last] = phrases[i];
        if (one.by !== null) add(one.line.from, one.by);
        add(Math.max(over + late, (one.line.from ?? from + late) + SETTLES), by);
        if (one.line.to === null || one.her.to === null) return;
        const goes = Math.min(last + late, one.line.to - SETTLES);
        add(goes, by);
        const long = one.line.to - Math.max(goes, edges.at(-1).at);
        if (long > 0) add(one.line.to, by + held(one.her.to - one.line.to - by, LETS * long));
    });
    return (second) => {
        const next = edges.findIndex(({ at }) => at > second);
        if (next < 0) return second + edges.at(-1).by;
        if (!next) return second + edges[0].by;
        const [a, b] = [edges[next - 1], edges[next]];
        return second + a.by + ((b.by - a.by) * (second - a.at)) / (b.at - a.at);
    };
}
