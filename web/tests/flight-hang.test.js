// A note comes to the tip of its line on its beat, stays there as long as it's sung, and goes when it's over (js/flight-hang.js).
import { hangsAt } from '/js/flight-hang.js';
import { flightNotes } from '/js/flight-notes.js';
import { staffOf } from '/js/flight-staff.js';
import { courseFrom, flight } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const song = (notes, tempo = 60) => courseFrom({ id: 'x', tempo, timeSignature: '4/4', sections: [], parts: [{ key: 'soprano', melody: true, guide: { notes: notes.map(([beat, length, pitch, lyric]) => ({ beat, length, pitch, ...(lyric ? { lyric } : {}) })) } }] });
const first = (course, beat) => hangsAt(course, beat)[0];

test('flight, a note that hangs: at the tip from its beat to its end, and nothing there in a rest', () => {
    const course = song([[0, 1, 60], [1, 3, 64], [5, 2, 67]]);
    for (const [index, note] of course.notes.entries()) {
        for (const beat of [note.beat, note.beat + note.length / 2, note.beat + note.length - 0.01]) assert(first(course, beat).index === index && first(course, beat).in === 1, `${index} at ${beat}`);
        assert(first(course, note.beat - 0.05).index !== index || first(course, note.beat - 0.05).in < 1, `${index}: not there before its beat`);
    }
    assert(hangsAt(course, 4.2).every((one) => one.index !== 1), 'its going is the cue to stop');
    assert(hangsAt(course, 4.2).every((one) => one.in < 1), 'so the tip is empty in the rest');
    assert(hangsAt(course, 7.01).length === 0, 'none after the last');
    const run = song([[0, 0.5, 60, 'a'], [0.5, 0.5, 62, 'b'], [1, 0.5, 64, 'c'], [1.5, 1, 65, 'd']], 130);
    for (const note of run.notes) assert(first(run, note.beat + 1e-6).in > 0.9999, `all the way in on its beat, in a quick run too: ${first(run, note.beat + 1e-6).in}`);
});

test('flight, a note that hangs: the next waits its turn, comes in for its beat, and never jumps', () => {
    for (const course of [song([[0, 2, 60], [2, 1, 67], [3, 4, 60], [8, 2, 64]], 90), song([[0, 0.5, 60], [0.5, 0.5, 62], [1, 0.5, 64], [1.5, 0.5, 65], [2, 2, 67]], 120)]) {
        const pace = course.secondsPerBeat;
        let before = new Map();
        for (let beat = -3.001; beat < 11; beat += 1 / 60 / pace) {
            const now = new Map(hangsAt(course, beat).map((one) => [one.index, one.in]));
            assert([...now.values()].filter((at) => at === 1).length <= 1, `${beat}: one at the tip`);
            for (const [index, at] of now) if (before.has(index)) assert(at >= before.get(index) - 1e-9 && at - before.get(index) < 0.13, `${beat}: ${index} from ${before.get(index)} to ${at}`);
            before = now;
        }
    }
});

test('flight, a note that hangs: the same pitch again is two notes, and a syllable sung on is one', () => {
    const two = song([[0, 2, 60], [2, 2, 60]]);
    const gap = Array.from({ length: 40 }, (_, i) => 1.6 + i * 0.01).filter((beat) => !hangsAt(two, beat).some((one) => one.in === 1));
    assert(two.notes.length === 1 || (gap.length >= 8 && gap.length <= 14), `a gap between them: ${gap.length}`);
    const one = song([[0, 1, 60, 'Twin-'], [1, 1, 60, 'kle']]);
    assert(one.notes.length === 1 && first(one, 0.99).in === 1 && first(one, 1.01).in === 1, 'never off the tip for a syllable');
    assert(first(one, 0.9).press === 0 && first(one, 1.01).press > 0.9 && first(one, 1.5).press === 0, 'only touched as it begins');
});

test('flight, a note that hangs: how much is sung goes evenly from none to all, just as it goes; a quick one only comes and goes', () => {
    const course = song([[0, 4, 60, 'one'], [4, 1, 64, 'two'], [5, 0.5, 67, 'three']]);
    assert(Math.abs(first(course, 2).spent - 0.5) < 1e-9 && first(course, 3.99).spent > 0.99, 'a long one');
    assert(Math.abs(first(course, 4.5).spent - 0.5) < 1e-9 && first(course, 4.99).spent > 0.98, 'a short one, the same');
    assert(first(course, 5.1).brief === 1 && first(course, 1).brief === 0, 'quick, and not');
});

test('flight, a note that hangs, as drawn: still there once it is caught, gold and full by its end, then gone; the staff empty in a rest', () => {
    const course = song([[0, 2, 60, 'one'], [4, 2, 64, 'two']]);
    const staff = staffOf(course);
    const notes = flightNotes({ uTrue: { value: 0 }, uClef: { value: 0 } }, course, { keep: (one) => one, hang: true });
    const state = flight(course);
    const { aLook, aHold } = notes.mesh.geometry.attributes;
    const bars = () => Array.from({ length: notes.mesh.geometry.drawRange.count / 6 }, (_, i) => i * 4).filter((i) => aLook.getX(i) === 0).map((i) => ({ gold: aHold.getX(i), full: aHold.getY(i), strength: aLook.getY(i) }));
    const to = (from, till) => {
        for (let beat = from; beat < till; beat += 1 / 60) {
            if (beat >= 0.3) state.rings[0].state = 'through';
            const on = beat >= 0.3 && beat < 2 ? 1 : 0;
            notes.update({ state, beat, width: 390, height: 844, heightOf: (midi) => 800 - (midi - 50) * 20, levelOf: (step) => 500 - step * 20, staff, hold: on ? { note: course.notes[0], on } : { note: null, on: 0 }, dt: 1 / 60 });
        }
        return bars();
    };
    to(-2, 0.2);
    const held = to(0.2, 1).find((bar) => bar.gold > 0.9);
    assert(held && Math.abs(held.full - 0.5) < 0.03, `half sung, half gold: ${JSON.stringify(held)}`);
    assert(to(1, 1.97).some((bar) => bar.gold > 0.95 && bar.full > 0.95), 'full as it goes');
    const rest = to(1.97, 2.6);
    assert(rest.length === 1 && rest[0].gold === 0 && rest[0].full === 0, `gone, and only the next one waits: ${JSON.stringify(rest)}`);
});
