// A real singer's harmony behind a flight heard again (docs/fly-replay-plan.md, "Her harmony"; Hillel, 2026-12-23: "have them as a lead and her as the background
// harmonizing"). She recorded the part on the song's own beats; the one who flew it took their own time. So she goes with them as the piano does, by the same smooth time
// (flight-music-follow.js), and is tuned to them by a hair. Her recording is read straight through, sample for sample, and only where she has drifted a few hundredths of a second
// from where she should be is a small piece left out or sung again, where her sound matches itself. Someone too far off for that isn't offered her. Pure; run in the worker.
//
//   harmonyFor(template, sung, shift, voices)   whose recording it is, and which part: `{ partKey, recording }`, or null
//   harmonyKeys(template, sung, voices)         the keys there's one in
//   sitsWith(heard, time, tuning)               whether she can go with this flight: `{ ok, why }`
//   beside(voice, { time, tuning, … })          her recording in the singer's time and tuning

import { tuneOf } from './kite-game.js';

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
