// A flight shared (js/flight-share.js): what's sent flies the same flight again, and the mix has the song's first beat where it says.
import { flightLine, fly, ringLetters, RUN_UP } from '/js/flight-line.js';
import { flightData, flightMix, flownFrom, lineTrack } from '/js/flight-share.js';
import { STEP } from '/js/flight-ears.js';
import { courseFlown, courseFrom, flight, RULES, step } from '/js/kite-game.js';
import { trackContour } from '/js/share.js';
import { assert, close, test } from './harness.js';

const notes = (pitches) => pitches.map((pitch, i) => ({ beat: i * 2, length: 2, pitch, lyric: 'la' }));
const song = {
    id: 'two-lines', tempo: 90, timeSignature: '4/4', chords: [{ beat: 0, root: 0, quality: 'maj' }], sections: [{ phrases: [[0, 12]] }],
    parts: [
        { key: 'soprano', name: 'Soprano', melody: true, range: { low: 60, high: 72 }, guide: { notes: notes([67, 69, 71, 72, 71, 67]) } },
        { key: 'alto', name: 'Alto', range: { low: 55, high: 67 }, guide: { notes: notes([60, 62, 64, 65, 64, 60]) } },
    ],
};

/** Sung in two notes of the tune, then the harmony, and nothing at the end. */
function sung(course) {
    const state = flight(course, { octave: -12 });
    const ear = flightLine();
    for (let at = -RUN_UP; !state.done; at += STEP) {
        const beat = at / course.secondsPerBeat;
        const line = beat < 4 ? course.notes : course.forks;
        const note = beat < 9 ? line.find((n) => beat >= n.beat && beat < n.beat + n.length * 0.9) : null;
        step(state, course, { beat, midi: ear.hear(at, note ? note.midi + 12 : null), dt: STEP });
        state.events.length = 0;
    }
    return { course, octave: -12, line: ear.line, country: 4_000_000_000, part: 'soprano', rings: ringLetters(state.rings), forks: ringLetters(state.forks) };
}

test('flight share: what a flight is sent as flies it again, forks and all', () => {
    const first = sung(courseFrom(song, { shift: 2, harmony: true }));
    assert(first.rings.includes('c') && first.rings.includes('m') && first.forks.includes('c'), `some of each: ${first.rings} ${first.forks}`);
    const data = JSON.parse(JSON.stringify(flightData(first)));
    assert(data.land === 4_000_000_000 && data.shift === 2 && data.octave === -12 && data.part === 'soprano' && data.fork === 'alto', JSON.stringify(data));
    const back = flownFrom(data);
    // The part it forked to is named, so another singer's range never picks another.
    const course = courseFrom(song, { shift: data.shift, harmony: data.fork, range: { low: 40, high: 50 }, line: data.part });
    const state = flight(course, { octave: back.octave });
    fly(state, course, back.line).until(Infinity);
    assert(ringLetters(state.rings) === data.rings && ringLetters(state.forks) === data.forks, `${ringLetters(state.rings)} ${ringLetters(state.forks)} for ${data.rings} ${data.forks}`);
});

test('flight share: it goes with the version of the rules it was flown by, and one from before keeps its own when it is shared again', () => {
    const now = JSON.parse(JSON.stringify(flightData(sung(courseFrom(song, {})))));
    assert(now.v === RULES && flownFrom(now).rules === RULES, `new: ${now.v}`);
    const { v, ...older } = { ...now, v: 1 };
    for (const [kept, says] of [[{ ...older, v }, 1], [older, null], [{ ...older, v: RULES + 5 }, RULES + 5]]) {
        const back = flownFrom(kept);
        const course = courseFlown(song, { octave: back.octave, line: back.part, rules: back.rules }, back.rings);
        const again = flightData({ ...back, course, country: back.country, part: back.part });
        assert(back.rules === says && again.v === (says > RULES ? RULES : 1), `${says}: ${again.v}`);
    }
});

test('flight share: a flight with no forks names no second part', () => {
    const data = flightData(sung({ ...courseFrom(song, {}), forks: [] }));
    assert(data.fork === null && data.forks === null, JSON.stringify([data.fork, data.forks]));
});

test('flight share: its line is the share\'s pitch line, at its place in the mix', () => {
    const line = { from: -0.5, heard: [...Array(30).fill(0), ...Array(60).fill(69 * 20)] };
    const bytes = [...atob(trackContour(lineTrack(line), { offsetSeconds: 2 + line.from, mixSeconds: 4 }))].map((c) => c.charCodeAt(0));
    assert(bytes[39] === 0 && bytes[41] === 1 + (69 - 24) * 3 && bytes[58] === bytes[41] && bytes[61] === 0, bytes.slice(36, 64).join());
});

test('flight share: the mix starts with the run-up, and says where the song\'s first beat is', async () => {
    if (typeof OfflineAudioContext === 'undefined') return; // Node: the browser suite has it
    const sampleRate = 48000;
    const samples = new Float32Array(sampleRate);
    for (let i = sampleRate / 2; i < samples.length; i++) samples[i] = 0.3 * Math.sin((2 * Math.PI * 440 * i) / sampleRate);
    const mix = await flightMix({ voices: [{ samples, sampleRate, at: 0.25 }], part: { id: 'x', name: 'Soprano', color: '#E4A94B' }, line: { from: -RUN_UP, heard: [0] }, sampleRate: 96000 });
    const from = mix.channels[0].findIndex((x) => Math.abs(x) > 0.02) / mix.sampleRate;
    close(from, mix.beatZeroSeconds + 0.75, 0.005, 'the voice, three quarters of a second into the song');
    assert(mix.sampleRate === 48000 && mix.channels.length === 1 && mix.beatZeroSeconds >= RUN_UP, 'at the account\'s rate, in mono');
    assert(mix.channels[0].every((x) => Math.abs(x) <= 0.98), 'never over full scale');
    assert(mix.tracks[0].color === '#e4a94b' && !('partId' in mix.tracks[0]) && mix.tracks[0].peaks.length > 10, JSON.stringify(mix.tracks[0]).slice(0, 80));
});

test('flight share: with their AI choir behind them the mix says so, is marked, and never clips', async () => {
    if (typeof OfflineAudioContext === 'undefined') return;
    const sampleRate = 48000;
    const voice = (hz) => Float32Array.from({ length: 2 * sampleRate }, (_, i) => 0.2 * Math.sin((2 * Math.PI * hz * i) / sampleRate));
    const choir = [220, 277, 330].map((hz) => ({ samples: voice(hz), sampleRate, at: 0, choir: true }));
    const asked = { part: { id: 'x', name: 'Soprano', color: '#E4A94B' }, line: { from: -RUN_UP, heard: [0] }, sampleRate };
    const alone = await flightMix({ voices: [{ samples: voice(440), sampleRate, at: 0 }], ...asked });
    const mix = await flightMix({ voices: [{ samples: voice(440), sampleRate, at: 0 }, ...choir], choirParts: ['a', 'b', 'c'], ...asked });
    assert(!alone.ai && !alone.choirParts.length && mix.ai && mix.choirParts.length === 3, 'said only when it sings');
    const peak = mix.channels[0].reduce((most, x) => Math.max(most, Math.abs(x)), 0);
    assert(peak < 0.98 && peak > alone.channels[0].reduce((most, x) => Math.max(most, Math.abs(x)), 0), `peak ${peak}`);
    // The one who flew stays in front of each of them.
    const level = (hz) => {
        const from = 3 * sampleRate;
        let [re, im] = [0, 0];
        for (let i = 0; i < sampleRate / 2; i++) {
            re += mix.channels[0][from + i] * Math.cos((2 * Math.PI * hz * i) / sampleRate);
            im += mix.channels[0][from + i] * Math.sin((2 * Math.PI * hz * i) / sampleRate);
        }
        return Math.hypot(re, im);
    };
    for (const hz of [220, 277, 330]) assert(level(440) > 1.2 * level(hz), `${level(440)} over ${level(hz)} at ${hz}`);
});
