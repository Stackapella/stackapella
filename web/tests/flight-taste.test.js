// The first line of a song, heard in Fly the Song's list (js/flight-taste.js).
import { firstLine, playLine } from '/js/flight-taste.js';
import { hush } from '/js/audio.js';
import { assert, test } from './harness.js';

const song = (phrases, notes, tempo = 60) => ({ id: 'a', tempo, sections: [{ phrases }], parts: [{ key: 'tune', melody: true, guide: { notes: notes.map(([beat, length, pitch = 60]) => ({ beat, length, pitch })) } }] });

test('flight taste: the first line is from the first note to the end of its last, long enough to know and never long', () => {
    const line = (at) => { const { from, to } = firstLine(at); return `${from}-${to}`; };
    assert(line(song([[0, 8], [8, 16]], [[2, 2], [4, 3], [8, 4]])) === '2-7', 'from its first note to its breath');
    assert(line(song([[0, 2], [2, 6]], [[0, 1], [1, 1], [2, 3]])) === '0-5', 'one that is over at once goes on into the next');
    assert(line(song([[0, 40]], [[0, 20], [20, 20]])) === '0-12', 'a long one ends');
    assert(line({ ...song([], [[1, 2], [3, 1]]), sections: undefined }) === '1-4', 'a song with no lines: all of it');
    assert(line(song([[0, 8]], [[0, 1, null], [1, 7]], 120)) === '0.5-4', 'a rest is no note, and by its own tempo');
});

test('flight taste: it plays once, on the sound\'s own clock, and stops when told or when something else is about to sound', async () => {
    const calls = [];
    const param = { setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {} };
    const source = { connect: (to) => to, start: (...at) => calls.push(['start', ...at]), stop: (at) => calls.push(['stop', at]) };
    const ctx = { currentTime: 10, sampleRate: 100, destination: {}, createBuffer: () => ({ copyToChannel() {} }), createBufferSource: () => source, createGain: () => ({ gain: param, connect: (to) => to }) };
    let ended = 0;
    const tune = { samples: new Float32Array(1000), offsetSeconds: -1 };
    const stop = playLine(ctx, tune, { from: 2, to: 5 }, () => (ended += 1));
    const [[, starts, into], [, over]] = calls;
    assert(starts > 10 && Math.abs(into - 2.94) < 1e-9 && Math.abs(over - starts - 3.31) < 1e-9, JSON.stringify(calls));
    stop();
    stop();
    source.onended();
    assert(ended === 1 && calls.length === 3, 'over once');
    playLine(ctx, tune, { from: 2, to: 5 }, () => (ended += 1));
    hush();
    hush();
    assert(ended === 2, 'the mic opening ends it');
});
