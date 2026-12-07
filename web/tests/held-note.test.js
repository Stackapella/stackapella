// Your first song's first part, made from lesson 1's held note (js/held-note.js): in tune with the key, at an even level, with
// its breath and its silences where they should be, the same each time; and nothing at all from a note that can't make one.
import { FURTHEST, heldPart, tunedNote } from '/js/held-note.js';
import { hzToMidi } from '/js/dsp.js';
import { trackTake } from '/js/pitchtrack.js';
import { sing } from './fixtures.js';
import { assert, test } from './harness.js';

const RATE = 48000;
// The held part of a 12 beat line at 80: two breaths, from beat 1 and beat 7.
const BEAT = 60 / 80;
const SPANS = [{ start: BEAT, seconds: 6 * BEAT - 0.3 }, { start: 7 * BEAT, seconds: 5 * BEAT }];
const SECONDS = 12 * BEAT;
/** Two seconds of a held note on `pitch`, `cents` off it. */
const held = (pitch, cents, more = {}) => ({ samples: sing(RATE, { notes: [{ beat: 0, length: 2, pitch }], bpm: 60, vibrato: { hz: 5.2, cents: 14 }, cents, noise: 0.002, ...more }).slice(0, 2 * RATE), sampleRate: RATE });
const level = (samples, from, to) => Math.sqrt(samples.slice(Math.round(from * RATE), Math.round(to * RATE)).reduce((sum, v) => sum + v * v, 0) / Math.round((to - from) * RATE));
/** Cents from `note` in the middle of each breath: the middle reading and the 95th percentile, and how much of it is heard. */
function tuning(samples, note) {
    const { hz, rate } = trackTake(samples, RATE);
    const inside = SPANS.flatMap(({ start, seconds }) => Array.from(hz.slice(Math.round((start + 0.3) * rate), Math.round((start + seconds - 0.4) * rate))));
    const off = inside.filter((h) => h > 0).map((h) => Math.abs(hzToMidi(h) - note) * 100).sort((a, b) => a - b);
    return { middle: off[off.length >> 1], most: off[Math.floor(off.length * 0.95)], heard: off.length / inside.length };
}

test('held note: a flat, unsteady note makes a part in the key, filling each breath and silent between', () => {
    for (const [pitch, cents] of [[48, -40], [57, -35], [67, 30], [72, -20]]) {
        const part = heldPart(held(pitch, cents), pitch, SPANS, SECONDS);
        assert(part && part.sampleRate === RATE && part.samples.length === Math.round(SECONDS * RATE), `${pitch}: no part, or not the line's length`);
        const { middle, most, heard } = tuning(part.samples, pitch);
        assert(middle < 15 && most < 35 && heard > 0.95, `${pitch}: ${middle.toFixed(0)} cents, ${most.toFixed(0)} at most, ${heard.toFixed(2)} heard`);
        assert(level(part.samples, 0, BEAT - 0.01) === 0, `${pitch}: not silent before beat 1`);
        assert(level(part.samples, SPANS[0].start + SPANS[0].seconds + 0.02, SPANS[1].start - 0.02) === 0, `${pitch}: no breath`);
        const loud = part.samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
        assert(Math.abs(loud - 0.5) < 0.01, `${pitch}: peak ${loud}`);
    }
});

test('held note: the level stays even through every join', () => {
    const part = heldPart(held(60, -30), 60, SPANS, SECONDS);
    const levels = [];
    for (let t = SPANS[0].start + 0.4; t < SPANS[0].start + SPANS[0].seconds - 0.5; t += 0.05) levels.push(20 * Math.log10(level(part.samples, t, t + 0.05)));
    const spread = Math.max(...levels) - Math.min(...levels);
    assert(spread < 4, `${spread.toFixed(1)} dB between its loudest and quietest`);
});

test('held note: the same note makes the same part', () => {
    const [a, b] = [0, 1].map(() => heldPart(held(57, -25), 57, SPANS, SECONDS).samples);
    assert(a.every((v, i) => v === b[i]), 'two parts differ');
});

test('held note: nothing from a note that can\'t make a part', () => {
    const none = (clip, note, what) => assert(heldPart(clip, note, SPANS, SECONDS) === null, what);
    none(null, 60, 'no clip');
    none({ samples: new Float32Array(2 * RATE), sampleRate: RATE }, 60, 'silence');
    let s = 5;
    none({ samples: new Float32Array(2 * RATE).map(() => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296 - 0.5) * 0.3), sampleRate: RATE }, 60, 'noise');
    none(held(60, 0), 60 + FURTHEST + 1, 'too far from the key');
    const short = held(60, 0);
    none({ ...short, samples: short.samples.map((v, i) => (i < 0.8 * RATE ? v : 0)) }, 60, 'under a second of it');
    // A voice that never settles: a wide, quick wobble.
    none(held(60, 0, { vibrato: { hz: 6, cents: 90 } }), 60, 'a note that never settles');
    assert(tunedNote(held(60, -30), 60)?.length > 0.9 * RATE, 'a good one');
});
