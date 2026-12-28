// A flight's music as sound (docs/fly-replay-plan.md, "The music"): the arrangement (flight-music-score.js) played on the app's own sampled piano and strings,
// in the singer's time and tuning, and set behind their voice. Pure sums over samples, run in a worker (flight-music-worker.js) or, where a browser has none, on
// the page: no OfflineAudioContext, which Safari's workers haven't got and which takes a minute over a long song. Only the room is left for the player to
// add (flight-replay.js): it's the same for every sound.

import { bar, bowed, noise } from './flight-bells.js';
import { beside, linesOf, sitsWith, sungIn, together } from './flight-harmony.js';
import { follow, heardAt, tuningOf } from './flight-music-follow.js';
import { biquad, filter, kinder } from './flight-music-voice.js';
import { kFilters, limit } from './polish.js';

/** How each is played. `level` against the piano; `release` seconds after the key is let go; `attack` seconds, for a bow. */
const PLAYED = {
    piano: { level: 1, release: 0.32, attack: 0 }, // a damper's: longer, and the last chord smears into the next
    strings: { level: 0.55, release: 0.55, attack: 0.22, bow: 4 }, // bowed again every four seconds
};
const HEARD = -15; // LUFS, the flight heard again: where the bells of its end, and an AI choir where one sings, expect the voice to be
const BEHIND = 9; // dB, the music under the voice while they sing
const BETWEEN = 3.5; // and how far it comes up in their breaths
const ALONE = 2.5; // before the song and after it: they come in to nearly what they heard
const DROPS = 4; // dB, the most their first line may be under its opening: where a song's is more, it opens softer (the first line is where somebody new needs something to hold on to)
const HERS = 7; // dB, a real singer's harmony under the voice (flight-harmony.js): heard as a second singer, never as the one flying
const ASIDE = 0.3; // and how far to the right she stands
const AGAIN = 3; // dB, their own voice coming in again in a round (flight-round.js) under the first: near its equal, and the first still leads
const BREATH = 0.12; // seconds of it before its first note: a consonant, and never the count-in
const RESTS = 0.14; // seconds: a gap in their singing longer than this is a breath, and no consonant
const CLEAN = 0.03; // and how quickly, under a part of theirs, she comes in and goes with them
const LIVE = -26; // LUFS, under a flight as it's sung: what plays it sets its volume by this
const PEAK = -3; // dB, for the voice: the room and the music are still to come on top
const RUBATO = 0.72; // a player gives up the notes between the beats when the time is this slow

const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
const linear = (db) => 10 ** (db / 20);

// ---- Loudness, as polish.js measures it, a hundredth of a second at a time

function powersOf(channels, rate) {
    const hop = Math.round(rate / 100);
    const out = new Float64Array(Math.ceil(channels[0].length / hop));
    const piece = new Float32Array(hop);
    for (const channel of channels) {
        const weigh = kFilters(rate).map(({ b, a }) => biquad(b, a));
        for (let n = 0; n < out.length; n++) {
            piece.fill(0);
            piece.set(channel.subarray(n * hop, Math.min(channel.length, (n + 1) * hop)));
            for (const run of weigh) run(piece);
            let sum = 0;
            for (let i = 0; i < hop; i++) sum += piece[i] * piece[i];
            out[n] += sum / hop;
        }
    }
    return out;
}
const lufs = (power) => -0.691 + 10 * Math.log10(power + 1e-12);
/** The loudness of the moments `counts(n)` keeps, the quiet ones among them left out as BS.1770 leaves them. */
function loudnessOf(powers, counts = () => true) {
    const kept = [...powers].filter((power, n) => counts(n) && lufs(power) > -70);
    const mean = (list) => list.reduce((sum, power) => sum + power, 0) / list.length;
    if (!kept.length) return -Infinity;
    const floor = lufs(mean(kept)) - 10;
    return lufs(mean(kept.filter((power) => lufs(power) > floor)));
}

// ---- The instruments' keys

/** What a key is played from, `[{ lo, hi, root, tune, onset, rate, samples }]`, made even: the samples were played by hand, some 10 dB apart. Kept in 16 bits, half the memory. */
function evened(keys) {
    return keys.map((key) => {
        // The whole of its first second, from where it's struck: with the quiet left out, one that dies away sooner counted as loud as one that rings on.
        const from = Math.round((key.onset ?? 0) * key.rate);
        const powers = powersOf([key.samples.slice(from, from + key.rate)], key.rate);
        const level = linear((-29 - lufs(powers.reduce((sum, power) => sum + power, 0) / powers.length)) * 0.9);
        let top = 1e-6;
        for (let i = 0; i < key.samples.length; i++) top = Math.max(top, Math.abs(key.samples[i]));
        const samples = new Int16Array(key.samples.length);
        for (let i = 0; i < samples.length; i++) samples[i] = (key.samples[i] / top) * 32767;
        return { ...key, samples, level: (level * top) / 32767 };
    });
}
/** The ending's own bells and strings (flight-bells.js), for a flight whose piano couldn't come: made here, a key as it's asked for. */
function ownKey(inst, pitch) {
    const random = noise(7 + pitch);
    const rate = inst === 'strings' ? 22050 : 44100;
    return { lo: pitch, hi: pitch, root: pitch, tune: 0, onset: 0, rate, samples: inst === 'strings' ? bowed(rate, pitch, 4.8, random) : bar(rate, pitch, random) };
}

/**
 * Something that can play: `keys({ inst, keys })` gives it an instrument's keys (kept for the visit: a few dozen, 16 bits each), `make(job)` plays a flight's music. A job:
 * `notes` (arrange's), `secondsPerBeat`, `from` and `to` in beats, `rate` to play at, `own` for the game's own bells and strings, `sung` (`[{ beat, length, midi, br }]`, the line as
 * the singer sings it), `perBar`, `pickup`; and for a flight heard again `recording` (`{ samples, sampleRate, at }`), `line` (flight-line.js) and `follows`. Answers
 * `{ music: { samples: [left, right], sampleRate, at, sounds }, voice, cents }`: `at` where in the song it starts, in seconds, `sounds` what's played (soundsOf; `chords` in the job are arrange's), `voice` the recording treated, or null, both at the levels
 * they're heard at, and `cents` how far it's tuned to the singer at the end, for the bells to go with.
 */
export function player() {
    const sets = new Map();
    const made = new Map(); // the game's own, by instrument and key

    function keyFor(inst, pitch, own) {
        if (own) {
            const name = `${inst} ${pitch}`;
            if (!made.has(name)) made.set(name, evened([ownKey(inst, pitch)])[0]);
            return made.get(name);
        }
        return sets.get(inst)?.find((key) => pitch >= key.lo && pitch <= key.hi) ?? null;
    }

    /** The notes played, in stereo. */
    function played({ notes, own, rate }, { time, from, to, tuning, tempo }) {
        const frames = Math.ceil((to - from) * rate);
        const left = new Float32Array(frames);
        const right = new Float32Array(frames);
        const random = noise(11); // a hair early or late, a hair softer or louder: the same hands every time
        for (const note of notes) {
            const [when, touch] = [random(), random()];
            if (note.inst === 'piano' && !note.role && Math.abs(note.beat - Math.round(note.beat)) > 0.01 && tempo(note.beat) < RUBATO) continue;
            const how = PLAYED[note.inst];
            const key = keyFor(note.inst, note.pitch, own);
            if (!key) continue;
            const { samples } = key;
            const stepAt = (beat) => (2 ** ((note.pitch + tuning(beat) - key.root) / 12 + (key.tune ?? 0) / 1200) * key.rate) / rate;
            const step = stepAt(note.beat);
            const starts = time(note.beat) + (how.bow ? -0.05 : when * 0.006);
            const held = Math.max(0.08, time(note.beat + note.length) - time(note.beat));
            const release = Math.round((!how.bow && held < 0.3 ? 0.18 : how.release) * rate);
            const at = Math.round((starts - (how.bow ? 0 : key.onset) - from) * rate);
            const hold = Math.round(held * rate);
            const pan = note.pan ?? clamp((note.pitch - 60) / 45, -0.35, 0.35);
            const gain = how.level * key.level * (note.velocity / 64) ** 1.6 * (1 + 0.06 * touch) * 1.19;
            const [toLeft, toRight] = [gain * Math.cos(((pan + 1) * Math.PI) / 4), gain * Math.sin(((pan + 1) * Math.PI) / 4)];
            const bows = how.bow ? Math.max(1, Math.ceil(held / how.bow)) : 1;
            const turn = Math.round(0.6 * rate); // one bow going as the next comes
            const attack = Math.round(how.attack * rate);
            const has = Math.floor((samples.length - 3) / (how.bow ? step * 1.03 : step)); // room for the most it may bend
            for (let bow = 0; bow < bows; bow++) {
                const begin = Math.round((bow * hold) / bows);
                const last = bow === bows - 1;
                const wanted = last ? hold + release - begin : Math.round(hold / bows) + turn;
                const length = Math.min(wanted, has);
                // A string held while the singer drifts goes with them, or it would beat against the piano's newest notes; a piano's string can't.
                const glide = how.bow ? stepAt(note.beat + (note.length * (bow + 1)) / bows) / step : 1;
                const begins = how.bow ? stepAt(note.beat + (note.length * bow) / bows) / step : 1;
                const bend = (glide - begins) / (2 * Math.max(1, hold / bows));
                const fade = !last || length < wanted ? Math.min(turn, length) : 0; // another bow, or the sample's own end: let go, never cut off
                for (let i = Math.max(0, -(at + begin)); i < length; i++) {
                    const o = at + begin + i;
                    if (o >= frames) break;
                    const place = i * step * (begins + bend * i);
                    const k = Math.floor(place);
                    const f = place - k;
                    const a = k ? samples[k - 1] : 0;
                    const b = samples[k];
                    const c = samples[k + 1];
                    const d = samples[k + 2];
                    let v = b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
                    if (i < attack) v *= Math.sin((Math.PI * i) / (2 * attack)) ** 1.5;
                    if (fade && i > length - fade) v *= Math.cos((Math.PI * (i - length + fade)) / (2 * fade));
                    const over = begin + i - hold;
                    if (last && over > 0) v *= Math.max(0, 1 - over / release) ** 1.6;
                    left[o] += v * toLeft;
                    right[o] += v * toRight;
                }
            }
        }
        // Out of the way of the words, and nothing lower than a small speaker can use.
        for (const side of [left, right]) for (const run of [filter('highpass', 45, { rate }), filter('peak', 2200, { gain: -2.5, q: 0.6, rate }), filter('peak', 300, { gain: -1.5, q: 0.8, rate })]) run(side);
        const last = Math.min(frames, Math.round(0.8 * rate)); // whatever still rings goes, and isn't cut off
        for (const side of [left, right]) for (let i = 0; i < last; i++) side[frames - 1 - i] *= Math.sin((Math.PI * i) / (2 * last));
        return [left, right];
    }

    /** How far it's up before the song, in dB: ALONE, or less where it would drop more than DROPS as they come in. `powers` its own, `start` where they begin, by hundredths. */
    function opensAt(powers, start, { sung, time }) {
        const at = (note) => note && Math.round(time(note.beat) * 100) - start;
        const [comes, goes] = [at(sung[0]), at(sung.find((note, i) => i && note.br)) ?? Infinity];
        const under = [300, goes - comes].map((long) => loudnessOf(powers, (n) => n >= comes && n < comes + Math.min(long, 1000))); // its first moments, and all of it
        const drops = loudnessOf(powers, (n) => n < comes) - Math.min(...under);
        return Number.isFinite(drops) ? Math.min(ALONE, DROPS - drops) : ALONE;
    }

    /** The music's level through the song: down as they come in (it's known when they will), up again while they breathe. `singing(n)` by hundredths, `opens` how far up it begins, in dB. */
    function ride(samples, rate, gain, singing, opens) {
        const hop = Math.round(rate / 100);
        const count = Math.ceil(samples[0].length / hop);
        const on = Array.from({ length: count }, (_, n) => singing(n) || singing(n + 15));
        const [first, last] = [on.indexOf(true), on.lastIndexOf(true)];
        let now = linear(opens);
        for (let n = 0; n < count; n++) {
            const want = on[n] ? 1 : linear(n < first ? opens : n > last ? ALONE : BETWEEN);
            const next = now + (want - now) * (want < now ? 0.056 : 0.0143);
            for (const side of samples) {
                const end = Math.min(side.length, (n + 1) * hop);
                for (let i = n * hop, g = now * gain, step = ((next - now) * gain) / hop; i < end; i++, g += step) side[i] *= g;
            }
            now = next;
        }
    }

    /** The time and the tuning they sang it in, for whoever plays or sings with them; the song's own while it's still to be sung. */
    function timeOf({ secondsPerBeat, sung, recording = null, line = null, follows = false, perBar, pickup, from, to }) {
        const heard = recording && line ? heardAt({ line, recording, notes: sung, secondsPerBeat }) : null;
        const tuning = heard ? tuningOf(heard, { secondsPerBeat }) : () => 0;
        if (!heard || !follows) return { heard, tuning, time: (beat) => beat * secondsPerBeat, tempo: () => 1 };
        const time = follow(heard, { secondsPerBeat, from: from - 1, to: to + 1, perBar, pickup });
        return { heard, tuning, time, tempo: time.tempo };
    }

    /**
     * A real singer's harmony for a flight heard again: `job` as `make` takes it, `her` her recording (`{ samples, sampleRate, at }`). Answers it in stereo, in their time and at the level it's
     * heard at, or `{ her: null, why }` when it wouldn't sound better for it.
     */
    function sing(job) {
        const { heard, time, tuning } = timeOf(job);
        const sits = sitsWith(heard, time, tuning);
        if (!sits.ok) return { her: null, why: sits.why };
        const { her, secondsPerBeat, from, to } = job;
        const placed = beside(her, { time, tuning, secondsPerBeat, from, to });
        const powers = powersOf([placed.samples], placed.sampleRate);
        const gain = linear(HEARD - HERS - loudnessOf(powers));
        if (!Number.isFinite(gain)) return { her: null, why: 'silent' };
        for (const run of [filter('highpass', 90, { rate: placed.sampleRate }), filter('peak', 3200, { gain: -2, q: 0.7, rate: placed.sampleRate })]) run(placed.samples); // a step back: less edge on her words than on theirs
        const sides = [Math.cos(((ASIDE + 1) * Math.PI) / 4), Math.sin(((ASIDE + 1) * Math.PI) / 4)].map((side) => placed.samples.map((v) => v * gain * side));
        limit(sides, placed.sampleRate, PEAK);
        return { her: { samples: sides, sampleRate: placed.sampleRate, at: placed.at, sounds: soundsOf(her.notes ?? [], [], time) }, why: null };
    }

    /**
     * Their own voice again, for a round: `job` as `make` takes it, `again` the voice as it's heard (`{ samples, sampleRate, at }`, make's own `voice`), `round` flight-round.js's. It comes in
     * `after` beats behind itself, each beat of it sung where the first voice is by then, and stops with the first. Answers as `sing` does.
     */
    function twice(job) {
        const { heard, time, tuning } = timeOf(job);
        const { ok, why } = sitsWith(heard, time, tuning);
        if (!ok && !['tuning', 'time'].includes(why)) return { her: null, why }; // how far they are from the song is nothing here: it's themself they sing with
        const { again, round: { after, ends }, secondsPerBeat, sung } = job;
        const { samples, sampleRate, at } = beside(again, {
            time, tuning: (beat) => tuning(beat) - tuning(beat - after), sungAt: (beat) => time(beat - after), secondsPerBeat, from: sung[0].beat + after - BREATH / secondsPerBeat, to: ends,
        });
        for (const [seconds, place] of [[0.05, (i) => i], [0.1, (i) => samples.length - 1 - i]]) {
            const most = Math.min(samples.length, Math.round(seconds * sampleRate));
            for (let i = 0; i < most; i++) samples[place(i)] *= Math.sin((Math.PI * i) / (2 * most)) ** 2;
        }
        const sides = [Math.cos(((ASIDE + 1) * Math.PI) / 4), Math.sin(((ASIDE + 1) * Math.PI) / 4)].map((side) => samples.map((v) => v * linear(-AGAIN) * Math.SQRT2 * side));
        limit(sides, sampleRate, PEAK);
        const second = sung.filter(({ beat }) => beat + after < ends).map(({ beat, length, midi }) => ({ pitch: midi, beat: beat + after, length }));
        return { her: { samples: sides, sampleRate, at, sounds: soundsOf(second, [], time) }, why: null };
    }

    /**
     * A real singer under the very part they sang over themselves: `under` her recording, `own` theirs (`{ samples, sampleRate, at }`), both sung to the song's beats, `phrases` that part's lines in
     * seconds (as together has them). She begins and ends each line with them (flight-harmony.js, together), is `by` dB under them in every one, and is still where they are. Answers her as loud as she is beside
     * their recording as it was made; `{ her: null, why }` where there's nothing of theirs to be under.
     */
    function under({ under: her, own, phrases, by }) {
        const theirs = powersOf([own.samples], own.sampleRate);
        const sung = sungIn(Array.from(theirs, lufs), own.at);
        const lines = linesOf(sung, phrases);
        if (!lines.some(({ sang }) => sang)) return { her: null, why: 'unsung' };
        const sungAt = together(lines, linesOf(sungIn(Array.from(powersOf([her.samples], her.sampleRate), lufs), her.at), phrases), phrases);
        const [from, to] = [phrases[0][0] - 1, phrases.at(-1)[1] + 1];
        const { samples, sampleRate, at } = beside(her, { time: (second) => second, tuning: () => 0, sungAt, secondsPerBeat: 1, from, to });
        const powers = powersOf([samples], sampleRate);
        // Lines sung on without a breath are one, with one level. Between them, and where nothing of theirs is heard, she isn't either.
        const heard = [];
        lines.forEach((line, i) => {
            if (!line.sang) return;
            const last = heard.at(-1);
            if (last?.open && line.from === null) Object.assign(last, { to: line.to ?? phrases[i][1], open: line.to === null });
            else heard.push({ from: line.from ?? phrases[i][0], to: line.to ?? phrases[i][1], open: line.to === null });
        });
        const breaths = sung.slice(1).map(([next], i) => [sung[i][1], next]).filter(([ends, next]) => next - ends > RESTS); // in the middle of a line as well
        const loudIn = (all, begins, line) => loudnessOf(all, (n) => begins + n / 100 >= line.from && begins + n / 100 < line.to);
        const whole = loudnessOf(theirs) - loudnessOf(powers) - by;
        const shape = new Float32Array(samples.length);
        for (const line of heard) {
            const gain = linear(Math.min(whole + 3, loudIn(theirs, own.at, line) - loudIn(powers, at, line) - by));
            if (!Number.isFinite(gain)) continue;
            const [begins, ends] = [(line.from - at) * sampleRate, (line.to - at) * sampleRate];
            const fade = CLEAN * sampleRate;
            for (let i = Math.max(0, Math.floor(begins - fade)); i < Math.min(samples.length, ends + fade); i++) {
                shape[i] = Math.max(shape[i], gain * Math.sin((Math.PI / 2) * clamp(Math.min(i - begins + fade, ends + fade - i) / fade, 0, 1)) ** 2);
            }
        }
        for (const [ends, next] of breaths) {
            const [goes, comes] = [(ends - at) * sampleRate, (next - at) * sampleRate];
            const fade = CLEAN * sampleRate;
            for (let i = Math.max(0, Math.floor(goes)); i < Math.min(samples.length, comes); i++) shape[i] *= Math.cos((Math.PI / 2) * clamp(Math.min(i - goes, comes - i) / fade, 0, 1)) ** 2;
        }
        for (let i = 0; i < samples.length; i++) samples[i] *= shape[i];
        return { her: { samples: [samples], sampleRate, at }, why: null };
    }

    /** What's played, note by note, in the song's own seconds as `time` has them: `{ notes: [{ pitch, from, to }], chords: [{ from, tones }] }`. */
    const soundsOf = (notes, chords, time) => ({
        notes: notes.map(({ pitch, beat, length }) => ({ pitch, from: time(beat), to: time(beat + length) })), chords: chords.map(({ beat, tones }) => ({ from: time(beat), tones })),
    });

    function make(job) {
        if (job.under) return under(job);
        if (job.her) return sing(job);
        if (job.round) return twice(job);
        const { notes, secondsPerBeat, sung, recording = null, rate } = job;
        const { heard, time, tempo, tuning } = timeOf(job);
        const sits = !!heard && !!time.tempo && sitsWith(heard, time, tuning).ok;
        const voice = recording ? kinder(recording.samples, recording.sampleRate) : null;
        if (!notes.length && !voice) return { music: null, voice: null, cents: 0 };
        const from = time(job.from) - 0.1;
        const samples = notes.length ? played(job, { time, tempo, tuning, from, to: time(job.to) }) : null;
        const cents = Math.round(100 * tuning(sung.at(-1)?.beat ?? 0));
        const powers = samples && powersOf(samples, rate);
        const start = Math.round(from * 100);
        const sounds = soundsOf(notes, job.chords ?? [], time);

        if (!voice) {
            // As it's sung: by the notes, for there's no voice yet.
            const on = new Set();
            for (const note of sung) for (let n = Math.round(note.beat * secondsPerBeat * 100); n < (note.beat + note.length) * secondsPerBeat * 100; n++) on.add(n - start);
            ride(samples, rate, linear(LIVE - loudnessOf(powers, (n) => on.has(n))), (n) => on.has(n), opensAt(powers, start, { sung, time }));
            return { music: { samples, sampleRate: rate, at: from, sounds }, voice: null, cents };
        }

        const said = powersOf([voice], recording.sampleRate);
        const soft = said.map((power, n) => (power + (said[n - 1] ?? 0) + (said[n - 2] ?? 0) + (said[n + 1] ?? 0) + (said[n + 2] ?? 0)) / 5);
        const gate = Math.max(-60, lufs([...soft].sort((a, b) => a - b)[Math.floor(soft.length * 0.8)]) - 22);
        const shift = start - Math.round((recording.at ?? 0) * 100);
        const singing = (n) => n + shift >= 0 && n + shift < soft.length && lufs(soft[n + shift]) > gate;
        const loud = loudnessOf(said, (n) => lufs(soft[n]) > gate) + 3; // one voice, from both sides
        const sang = Number.isFinite(loud);
        const whole = HEARD - (samples ? 0.6 : 0) - (sang ? loud : -23); // the music adds a little to the voice
        if (samples) ride(samples, rate, linear(sang ? loud + whole - BEHIND - loudnessOf(powers, singing) : HEARD - BEHIND - loudnessOf(powers)), singing, opensAt(powers, start, { sung, time }));
        for (let i = 0, gain = linear(whole); i < voice.length; i++) voice[i] *= gain;
        if (voice.some((v) => Math.abs(v) > linear(PEAK))) limit([voice], recording.sampleRate, PEAK);
        return { music: samples && { samples, sampleRate: rate, at: from, sounds }, voice, cents, sits };
    }

    return {
        /** An instrument's keys, for the visit. */
        keys({ inst, keys }) {
            sets.set(inst, [...(sets.get(inst) ?? []), ...evened(keys)]);
        },
        make,
    };
}
