// Whether a flight can be the recording an AI choir's voice is made from (js/flight-voice.js): the renderer's rules (voices/scripts/ref_prep.py),
// each a little stricter, against Twinkle's own notes sung by a made-up singer.
import { phrasesOf } from '/js/choir-take-tune.js';
import { voiceFrom } from '/js/flight-voice.js';
import { assert, close, test } from './harness.js';

const RATE = 16000;
const LINES = [[60, 60, 67, 67, 69, 69, 67], [65, 65, 64, 64, 62, 62, 60], [67, 67, 65, 65, 64, 64, 62], [67, 67, 65, 65, 64, 64, 62], [60, 60, 67, 67, 69, 69, 67], [65, 65, 64, 64, 62, 62, 60]];
const notes = LINES.flatMap((line, i) => line.map((pitch, j) => ({ beat: i * 8 + j, length: j === 6 ? 2 : 1, pitch, br: j === 0 })));
const beatSeconds = 0.75;

/** A take of it and its pitch: `off` semitones from each note (by its line and place), `gain` its level, `room` the noise in it, `until` where it stops (s), `late` s behind. */
function sing({ off = () => 0, gain = 0.2, room = 0.0003, until = 40, late = 0, startSeconds = -1 } = {}) {
    const samples = new Float32Array(Math.round((until - startSeconds) * RATE));
    let seed = 1;
    for (let i = 0; i < samples.length; i++) samples[i] = room * ((seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1);
    const hz = new Float32Array(Math.floor((samples.length / RATE) * 100));
    phrasesOf(notes, { beatSeconds, startSeconds }).forEach((phrase, line) => phrase.forEach((note, place) => {
        const pitch = 440 * 2 ** ((note.midi + off(line, place) - 69) / 12);
        for (let i = Math.round((note.start + late) * 100); i < (note.end + late) * 100 && i < hz.length; i++) hz[i] = pitch;
        for (let i = Math.round((note.start + late) * RATE); i < (note.end + late) * RATE && i < samples.length; i++) samples[i] += gain * Math.sin((2 * Math.PI * pitch * i) / RATE);
    }));
    return { samples, sampleRate: RATE, startSeconds, track: { rate: 100, hz } };
}
const check = (take, more = {}) => voiceFrom({ ...sing(take), beatSeconds, notes, stopBeat: 40, ...more });

test('flight voice: a line is a phrase, its breath taken from the note before, and only what the clip holds counts', () => {
    const phrases = phrasesOf(notes, { beatSeconds, startSeconds: -1, stopBeat: 40 });
    assert(phrases.length === 5 && phrases.every((phrase) => phrase.length === 7), String(phrases.map((phrase) => phrase.length)));
    close(phrases[0][0].start, 1, 1e-6, 'the first note, in the take');
    close(phrases[0].at(-1).end, 1 + 6 - 0.25, 1e-6, 'and its breath');
});

test('flight voice: sung well, a little late, off by its own tuning or an octave down, it would do', () => {
    for (const [what, take] of Object.entries({ well: {}, late: { late: 0.25 }, sharp: { off: () => 0.4 }, 'one bad line at the end': { off: (line) => (line === 4 ? 2 : 0) } })) {
        const { ok, best } = check(take);
        assert(ok && best.seconds >= 17.3 && best.seconds <= 21.7, `${what}: ${JSON.stringify(best)}`);
    }
    const low = check({ off: () => -12 });
    assert(low.ok && low.octave === -12, JSON.stringify(low));
    assert(check({ off: () => -3 }, { shift: -3 }).ok, 'in the flight\'s own key');
});

test('flight voice: a mic that is fully silent between the lines is a quiet room, as the renderer has it', () => {
    const { ok, best } = check({ room: 0 });
    assert(ok && best.quiet > 60, JSON.stringify(best));
});

test('flight voice: what the game forgives and the renderer would not is never offered', () => {
    const third = (line, place) => (place % 5 < 2 ? 1.6 : 0); // through the rings, on its notes 60% of the time: the renderer's line, and under ours
    for (const [what, take] of Object.entries({ 'off its notes': { off: third }, quiet: { gain: 0.02, room: 0 }, 'too loud': { gain: 1.2 }, 'a noisy room': { room: 0.02 }, 'stopped early': { until: 13 } })) {
        const { ok, best } = check(take);
        assert(!ok, `${what} would do: ${JSON.stringify(best)}`);
    }
});
