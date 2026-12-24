// A real singer's harmony behind a flight heard again (js/flight-harmony.js, docs/fly-replay-plan.md "Her harmony"): whose it is, who it's offered to, and that she goes with
// them, in time and in tune, sounding as she was recorded. All made-up voices.
import { beside, harmonyFor, sitsWith, STEPS } from '/js/flight-harmony.js';
import { follow, heardAt, tuningOf } from '/js/flight-music-follow.js';
import { behind, voicesToJoin } from '/js/flight-music.js';
import { player } from '/js/flight-music-play.js';
import { assert, close, test } from './harness.js';

const RATE = 24000;
const SPB = 0.6;
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
// Eight bars of a tune and its harmony, a breath every other bar.
const TUNE = Array.from({ length: 32 }, (_, i) => ({ beat: i, length: i % 8 === 7 ? 0.6 : 1, midi: [67, 72, 71, 69, 67, 69, 71, 72][i % 8], br: i % 8 === 0 }));
const HERS = TUNE.map((note, i) => ({ ...note, midi: [64, 67, 67, 65, 64, 65, 67, 67][i % 8] }));
const END = 32;

/** A voice: `notes` sung at `time(beat)`, `off(note, i)` semitones from their pitch, with its overtones. */
function voice(notes, time, off = () => 0) {
    const samples = new Float32Array(Math.ceil((time(END) + 1) * RATE));
    let turn = 0;
    notes.forEach((note, i) => {
        const [from, to] = [time(note.beat), time(note.beat + note.length) - 0.04];
        const step = hz(note.midi + off(note, i)) / RATE;
        for (let k = Math.round(from * RATE); k < to * RATE; k++) {
            turn += step;
            const t = k / RATE;
            const loud = Math.max(0, Math.min(1, (t - from) / 0.03, (to - t) / 0.05));
            samples[k] = 0.12 * loud * (Math.sin(2 * Math.PI * turn) + 0.5 * Math.sin(4 * Math.PI * turn) + 0.25 * Math.sin(6 * Math.PI * turn));
        }
    });
    return { samples, sampleRate: RATE, at: 0 };
}
/** A flight of it: the recording, and its pitch line (flight-line.js: 20 steps a semitone, 60 a second). */
function flight(time, off = () => 0) {
    const heard = Array(Math.ceil((time(END) + 2.6) * 60)).fill(0);
    TUNE.forEach((note, i) => {
        for (let n = Math.round((time(note.beat) + 0.02 + 1.6) * 60); n < (time(note.beat + note.length) - 0.05 + 1.6) * 60; n++) heard[n] = Math.round((note.midi + off(note, i)) * 20);
    });
    return { recording: voice(TUNE, time, off), line: { from: -1.6, heard } };
}
const straight = (beat) => beat * SPB;
const late = (beat) => beat * SPB + 0.12 + 0.1 * Math.sin(beat / 6); // behind, and further behind, and nearer
const about = ({ recording, line }) => ({ notes: [], secondsPerBeat: SPB, from: -2, to: END + 2, rate: 32000, sung: TUNE, perBar: 4, pickup: 0, recording, line, follows: true });
function sung(flown) {
    const heard = heardAt({ ...flown, notes: TUNE, secondsPerBeat: SPB });
    return { heard, time: follow(heard, { secondsPerBeat: SPB, from: -3, to: END + 3 }), tuning: tuningOf(heard, { secondsPerBeat: SPB }) };
}
/** The pitch there, found near `near`, and how alike one period is to the next: 1 for a steady clean note. */
function pitchAt({ samples, at }, second, near) {
    const from = Math.round((second - at) * RATE);
    let [best, period] = [0, 1];
    for (let p = Math.floor(RATE / hz(near + 1.5)); p <= RATE / hz(near - 1.5); p++) {
        let [xy, xx, yy] = [0, 1e-9, 1e-9];
        for (let i = 0; i < 1200; i++) [xy, xx, yy] = [xy + samples[from + i] * samples[from + i + p], xx + samples[from + i] ** 2, yy + samples[from + i + p] ** 2];
        const alike = xy / Math.sqrt(xx * yy);
        if (alike > best) [best, period] = [alike, p];
    }
    return { midi: 69 + 12 * Math.log2(RATE / period / 440), clean: best };
}

test('harmony: the alto behind the tune, the tune behind any other part, only in the very key and only from someone real', () => {
    const template = { parts: [{ key: 'soprano', melody: true }, { key: 'alto' }, { key: 'tenor' }] };
    const [tune, alto, higher, tenor] = [{ id: 't' }, { id: 'a' }, { id: 'a3' }, { id: 'n' }];
    const voices = [{ partKey: 'soprano', transpose: 0, recording: tune }, { partKey: 'alto', transpose: 0, recording: alto }, { partKey: 'alto', transpose: 3, recording: higher }, { partKey: 'tenor', transpose: 1, recording: tenor }];
    assert(harmonyFor(template, null, 0, voices).recording === alto && harmonyFor(template, 'soprano', 3, voices).recording === higher, 'the alto, in the key flown');
    assert(harmonyFor(template, 'soprano', -9, voices).recording === higher && harmonyFor(template, 'soprano', 12, voices).recording === alto, 'an octave away is the same key');
    assert(harmonyFor(template, 'alto', 0, voices).recording === tune && harmonyFor(template, 'tenor', 0, voices).recording === tune, 'the tune for who flew a harmony');
    assert(harmonyFor(template, 'soprano', 1, voices).recording === tenor, 'another part where there is no alto');
    assert(harmonyFor(template, 'soprano', 2, voices) === null && harmonyFor(template, 'alto', 3, voices) === null && harmonyFor(template, null, 0, []) === null, 'none in that key: nothing is offered, and nobody is moved to it');
});

test('harmony: she goes with their time and their tuning, note for note, and sounds as she was recorded', () => {
    const flown = flight(late, () => -0.3);
    const { time, tuning } = sung(flown);
    const her = voice(HERS, straight);
    const made = beside(her, { time, tuning, secondsPerBeat: SPB, from: -2, to: END + 2 });
    let least = 1;
    for (const note of HERS) {
        const middle = pitchAt(made, late(note.beat + 0.4), note.midi - 0.3);
        close(middle.midi, note.midi - 0.3, 0.12, `beat ${note.beat} is at their pitch`);
        least = Math.min(least, middle.clean);
        // She has begun a moment after they have, and not a moment before.
        const loud = (second) => Math.sqrt(made.samples.subarray(Math.round((second - made.at) * RATE), Math.round((second - made.at + 0.02) * RATE)).reduce((sum, x) => sum + x * x, 0) / (0.02 * RATE));
        if (note.br && note.beat) assert(loud(late(note.beat) - 0.1) < 0.005 && loud(late(note.beat) + 0.09) > 0.03, `beat ${note.beat} begins when theirs does`);
    }
    assert(least > 0.97, `clean all through: ${least}`);
    const step = (samples) => samples.reduce((most, x, i) => Math.max(most, i ? Math.abs(x - samples[i - 1]) : 0), 0);
    assert(step(made.samples) <= step(her.samples) * 1.1, `no click: ${step(made.samples)} for ${step(her.samples)}`);
});

test('harmony: beside someone on the beat and in tune nothing of hers is touched but where she stands', () => {
    const her = voice(HERS, straight);
    const time = Object.assign(straight, { tempo: () => 1 });
    const made = beside(her, { time, tuning: () => 0, secondsPerBeat: SPB, from: 0, to: END });
    assert(made.cuts === 0 && made.samples.every((x, i) => Math.abs(x - her.samples[i]) < 1e-6), `${made.cuts} joins`);
    const far = beside(her, { time, tuning: () => 3, secondsPerBeat: SPB, from: 0, to: END });
    close(pitchAt(far, 0.4, 64 + STEPS).midi, 64 + STEPS, 0.1, 'and never moved to another key');
});

test('harmony: not offered to a flight she would make sound worse', () => {
    const ask = (flown) => {
        const { heard, time, tuning } = sung(flown);
        return sitsWith(heard, time, tuning);
    };
    assert(ask(flight(straight)).ok && ask(flight(late, () => -0.4)).ok, 'on the beat, and behind it a little flat');
    assert(ask(flight(late, (note, i) => (i % 10 === 4 ? 2 : 0.1))).ok, 'a wrong note here and there');
    assert(!ask(flight(late, (note, i) => (i % 5 < 2 ? 2 : 0))).ok, 'two in five wrong');
    assert(!ask(flight(straight, () => -0.95)).ok, 'nearly a half step flat all through');
    assert(!ask({ recording: { samples: new Float32Array(RATE * 20), sampleRate: RATE, at: 0 }, line: { from: -1.6, heard: Array(1300).fill(0) } }).ok, 'nothing sung');
});

test('harmony: behind them, softer, a little to the side; and the music says whether she can be asked for', () => {
    const flown = flight(late);
    const hands = player();
    const { her, why } = hands.make({ ...about(flown), her: voice(HERS, straight) });
    assert(her && why === null && her.samples.length === 2, String(why));
    const { voice: lead, sits } = hands.make(about(flown));
    assert(sits === true, 'she can');
    const power = (samples) => 10 * Math.log10(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
    const [left, right] = her.samples.map(power);
    const behind = power(lead) + 3 - 10 * Math.log10(10 ** (left / 10) + 10 ** (right / 10));
    assert(behind > 5 && behind < 9, `under them by ${behind} dB`);
    assert(right - left > 1 && right - left < 5, `to the side by ${right - left} dB`);
    const lost = flight(late, (note, i) => (i % 5 < 2 ? 2 : 0));
    assert(hands.make(about(lost)).sits === false && hands.make({ ...about(lost), her: voice(HERS, straight) }).her === null, 'not with one too far off');
});
test('harmony: with her behind them the piano is on the chords her part was written on, and as it was without her', async () => {
    const [plain, written, her] = [{ of: 'plain' }, { of: 'written' }, { of: 'her' }];
    const flown = { heard: Promise.resolve({ music: plain, singer: 'them' }), joined: Promise.resolve({ music: written, singer: 'them' }), hers: { voice: Promise.resolve(her) } };
    assert((await behind(flown)).map(({ of }) => of).join() === 'plain', 'alone');
    assert((await behind({ ...flown, harmony: true })).map(({ of }) => of).join() === 'written,her', 'with her');
    assert((await behind({ ...flown, harmony: true, joined: undefined })).map(({ of }) => of).join() === 'plain,her', 'the same chords already');
    assert((await voicesToJoin(null, { ...flown, harmony: true })).length === 3, 'and she stays in a flight that is shared');
});
