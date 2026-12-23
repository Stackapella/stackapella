// What a voice writes on the streamer behind Fly the Song's plane (Hillel, 2026-12-22: "singing should bring the tail to life. we add vibrations also
// for vibrato", and "the ribbon can be like the audio visualizer of the sounds", "we don't have to over do it"). Each moment of it starts at the
// plane as it's heard and runs down to the end. Two things are written:
//
// Its flow: while there's a voice, slow, wide waves. A word begins a new swing, a held note flows evenly, and a breath leaves a calm stretch. A fuller
// voice makes a fuller wave, but only against the singer's own usual level, over a floor and under a ceiling: singing louder all through gains nothing
// (voice care), and a quiet singer or a weak mic has the same tail.
//
// And its vibrato (Hillel, 2026-12-22: "what about having the animation of the
// planes tail matched to the vibrato pattern in the voice"). It is the singer's own wave, reading by reading: the pitch's swing around its own
// moving center, let through only while there's a real vibrato (js/vibrato.js has the voice teacher's numbers), so a straight tone, a slide, a
// breath, a wobble or a tracker's jitter leaves the tail smooth. Nothing here is judged, scored or said: the rules never read it.
//
//   const wave = flightWave()
//   wave.hear(midi, y)        once a step of the rules (flight-ears.js, STEP): what's heard, null for no clear pitch, and the plane's own height
//   wave.on                   0 to 1: how much of a vibrato there is now
//   wave.swing                semitones over or under its center now, already faded by `on`
//   wave.bob                  semitones: how much of the plane's height is that swing, for the picture to leave out
//   wave.at(seconds)          the swing that many seconds ago, between the readings: what's written along the tail
//   wave.flow(seconds)        -1 to 1: the slow wave that many seconds ago
//   wave.full                 0 to 1: how much of a voice there is, eased
//   wave.level                set before `hear`, where it's known: how loud, in dB; null where it isn't, and it flows as for an ordinary voice
//   wave.late                 seconds the rules run ahead of the sound (flight-line.js, LEAD, in a flight watched again; 0 live), so the tail waves as it's heard
//
// js/vibrato.js measures a note once it's over; this can't look ahead, so it knows a wave about half a second after it settles. Pure.

import { STEP } from './flight-ears.js';

export const VIBRATO = { rate: [4.5, 7.5], width: [15, 120] }; // js/vibrato.js's own (its test says so): that one brings the synth with it
const [LEAST, MOST] = [24, 34]; // readings it judges by: two waves at 5 a second to begin with, three once it has them
const RATES = Array.from({ length: 25 }, (_, i) => 2.6 + i * 0.3); // waves a second it's tried against, slower and faster than a vibrato's, to know those too
const [SLOWEST, FASTEST] = [VIBRATO.rate[0] - 0.2, VIBRATO.rate[1] + 0.2]; // a short stretch of a wave is a little unsure of its rate
const [SURE, UNSURE] = [0.8, 0.6]; // how much of the pitch's movement must be that one even wave, to begin and to go on
const HOLDS = 0.1; // seconds it must go on being sure before anything is seen
const [COMES, GOES] = [0.22, 0.12]; // seconds to bloom in, and to ease out
const [SWAYS, DOUBT] = [[2.9, 4], 0.9]; // a slower wave than a vibrato's is a wobble, and for this many seconds after one, a quick turn of it is too
const LEAP = 1.5; // semitones from its center: another note, and a new start
const GAP = 6; // readings lost in a wave's quickest part (a tenth of a second) are filled in; more is a breath
const KEPT = 128; // readings kept for the tail: two seconds
const OCTAVE = 12;

const [FLOWS, WORD] = [1.45, 1.1]; // the slow wave, in waves a second (a vibrato is over 4), and how much quicker for a moment as a word begins
const PULSE = 0.22; // seconds that moment fades over
const APART = 0.22; // and the least there is between two: quick words are one movement
const [FLOOR, SPREAD] = [0.62, 18]; // how full the quietest voice's wave is, and the dB from there to the fullest, its usual level in the middle
const [WAKES, RESTS] = [0.07, 0.17]; // seconds to come alive, and to calm
const SPOKEN = 0.13; // a consonant's length: shorter than this, no gap is a breath

const dot = (row, list, from) => {
    let sum = 0;
    for (let i = 0; i < row.length; i++) sum += row[i] * list[from + i];
    return sum;
};
/** `row` clear of what's in `others`, and of length one. */
function clear(row, others) {
    for (const other of others) {
        const share = dot(row, other, 0);
        for (let i = 0; i < row.length; i++) row[i] -= share * other[i];
    }
    const long = Math.sqrt(dot(row, row, 0));
    for (let i = 0; i < row.length; i++) row[i] /= long;
    return row;
}

/** For each length and rate, what turns a run of readings into the wave in it, clear of any level and any steady slide. Made once, before the first flight. */
const fits = new Map();
function makeFits() {
    for (let n = LEAST; n <= MOST; n++) {
        const middle = (n - 1) / 2;
        const row = (at) => {
            const made = new Float64Array(n);
            for (let i = 0; i < n; i++) made[i] = at(i - middle);
            return made;
        };
        const flat = clear(row(() => 1), []);
        const slide = clear(row((i) => i), [flat]);
        const waves = RATES.map((rate) => {
            const turn = 2 * Math.PI * rate * STEP;
            const one = clear(row((i) => Math.cos(turn * i)), [flat, slide]);
            return { rate, one, two: clear(row((i) => Math.sin(turn * i)), [flat, slide, one]) };
        });
        fits.set(n, { flat, slide, waves });
    }
}

/** The one even wave that says most of `list`'s last `n` readings: `{ rate, width, share }`, `width` in cents either side, `share` of the movement it is. */
function waveIn(list, n) {
    const { flat, slide, waves } = fits.get(n);
    const from = list.length - n;
    let whole = 0;
    const middle = list[list.length - 1];
    const run = list.map((v) => v - middle);
    for (let i = from; i < run.length; i++) whole += run[i] * run[i];
    whole -= dot(flat, run, from) ** 2 + dot(slide, run, from) ** 2;
    let best = { rate: 0, power: 0 };
    for (const { rate, one, two } of waves) {
        const power = dot(one, run, from) ** 2 + dot(two, run, from) ** 2;
        if (power > best.power) best = { rate, power };
    }
    return { rate: best.rate, width: 100 * Math.sqrt((2 * best.power) / n), share: whole > 1e-6 ? best.power / whole : 0 };
}

export function flightWave() {
    if (!fits.size) makeFits();
    const swings = new Float32Array(KEPT); // the latest at `head`
    const flows = new Float32Array(KEPT);
    let phase = 0;
    let pulse = 0;
    let quiet = 9; // seconds since there was a voice
    let word = 9; // and since a word began
    let usual = null; // the singer's own level
    let level = null; // now, smoothed
    let tone = null; // the note it's on
    let head = 0;
    let recent = []; // this note's readings, in one octave
    const heights = []; // the plane's, over the last wave
    let sure = false;
    let rate = 5.5;
    let width = 0;
    let doubt = 0;
    let held = 0;
    let lost = 0;
    let before = 0;

    /** What was written `seconds` ago, between the readings. */
    const read = (list, seconds) => {
        const back = Math.max(0, Math.min(KEPT - 2, (seconds + wave.late) / STEP));
        const i = Math.floor(back);
        const [a, b] = [list[(head - i + KEPT) % KEPT], list[(head - i - 1 + KEPT) % KEPT]];
        return a + (b - a) * (back - i);
    };

    const wave = {
        on: 0,
        swing: 0,
        bob: 0,
        late: 0,
        full: 0,
        level: null,
        hear(midi, y = null) {
            const voiced = midi !== null && midi !== undefined;
            let begins = voiced && quiet > 0.04;
            if (voiced) {
                if (tone === null || quiet > SPOKEN) tone = midi;
                if (Math.abs(midi - tone) > 0.8) begins = true;
                tone += (midi - tone) * (begins ? 1 : STEP / 0.15);
                if (wave.level !== null) {
                    level = level === null ? wave.level : level + (wave.level - level) * (STEP / 0.08);
                    usual = usual === null ? level : usual + (level - usual) * (STEP / 2);
                }
            }
            quiet = voiced ? 0 : quiet + STEP;
            word += STEP;
            if (begins && word > APART) [word, pulse] = [0, 1];
            const loud = usual === null ? 0.5 : Math.max(0, Math.min(1, 0.5 + (level - usual) / SPREAD));
            const to = quiet < SPOKEN ? FLOOR + (1 - FLOOR) * loud : 0;
            wave.full += (to - wave.full) * (1 - Math.exp(-STEP / (to > wave.full ? WAKES : RESTS)));
            phase += 2 * Math.PI * STEP * (FLOWS + WORD * pulse);
            pulse *= Math.exp(-STEP / PULSE);

            let now = null;
            if (midi !== null && midi !== undefined) {
                const last = recent.length ? recent.reduce((sum, v) => sum + v, 0) / recent.length : midi;
                now = midi - OCTAVE * Math.round((midi - last) / OCTAVE); // a tracker's octave slip isn't a wave
                if (Math.abs(now - last) > LEAP) recent = [];
                else for (let i = 1, from = recent.at(-1); i <= lost && from !== undefined; i++) recent.push(from + ((now - from) * i) / (lost + 1));
                recent.push(now);
                if (recent.length > MOST) recent.splice(0, recent.length - MOST);
                lost = 0;
            } else if ((lost += 1) > GAP) recent = [];

            // In so short a gap it's too soon to tell: as it was.
            if (now !== null && recent.length >= LEAST) {
                const found = waveIn(recent, recent.length);
                const wide = found.width >= VIBRATO.width[0] * (sure ? 0.7 : 0.9) && found.width <= VIBRATO.width[1] * 1.15;
                if (recent.length === MOST && found.share > SURE && found.width >= VIBRATO.width[0] && found.rate >= SWAYS[0] && found.rate <= SWAYS[1]) doubt = DOUBT;
                sure = doubt <= 0 && wide && found.rate >= SLOWEST && found.rate <= FASTEST && found.share >= (sure ? UNSURE : SURE);
                if (sure) {
                    rate += (found.rate - rate) * 0.2;
                    width = found.width;
                }
            } else if (now !== null || lost > GAP) sure = false;
            doubt -= STEP;
            held = sure ? held + STEP : 0;
            wave.on = Math.max(0, Math.min(1, wave.on + (held > HOLDS ? STEP / COMES : -STEP / GOES)));

            // Its center is the mean of the last whole wave: that has no part of the wave in it, and is no later than the voice.
            const long = Math.round(1 / (rate * STEP));
            let swing = now === null ? before * 0.85 : 0;
            if (wave.on > 0 && now !== null) {
                const some = Math.min(recent.length, long);
                let sum = 0;
                for (let i = recent.length - some; i < recent.length; i++) sum += recent[i];
                const most = (1.7 * width) / 100;
                swing = Math.max(-most, Math.min(most, now - sum / some));
            }
            before = swing;
            const through = wave.on * wave.on * (3 - 2 * wave.on);
            wave.swing = swing * through;
            wave.bob = 0;
            if (y !== null) {
                heights.push(y);
                if (heights.length > long) heights.splice(0, heights.length - long);
                wave.bob = (y - heights.reduce((sum, v) => sum + v, 0) / heights.length) * through;
            }
            head = (head + 1) % KEPT;
            swings[head] = wave.swing;
            flows[head] = wave.full * Math.sin(phase);
        },
        at: (seconds) => read(swings, seconds),
        flow: (seconds) => read(flows, seconds),
        reset() {
            swings.fill(0);
            flows.fill(0);
            [phase, pulse, quiet, word, usual, level, tone] = [0, 0, 9, 9, null, null, null];
            wave.full = 0;
            wave.level = null;
            recent = [];
            sure = false;
            heights.length = 0;
            doubt = held = wave.on = wave.swing = wave.bob = 0;
        },
    };
    return wave;
}
