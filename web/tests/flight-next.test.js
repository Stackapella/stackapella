// The note to sing now, the next, and at most one after (js/flight-next.js; docs/kite-game-plan.md, "Now, next and one after").
import { byRank, nowNext, READY, shownFrom } from '/js/flight-next.js';
import { courseFrom, flight } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const song = (notes, tempo = 60) => courseFrom({ id: 'x', tempo, timeSignature: '4/4', sections: [], parts: [{ key: 'soprano', melody: true, guide: { notes: notes.map(([beat, length, pitch]) => ({ beat, length, pitch })) }, range: { low: 60, high: 72 } }] });
const at = (course, beat) => nowNext(course).at(beat).map(({ index }) => index).join();

test('flight, now and next: the one to sing and the next, and one more only for a quick leap, never a fourth', () => {
    const slow = song([[0, 2, 60], [2, 2, 67], [4, 2, 60], [6, 2, 67]]);
    assert(at(slow, 0) === '0,1' && at(slow, 1.9) === '0,1' && at(slow, 2) === '1,2', 'slow, leaps and all: seconds to see the next in');
    const steps = song([[0, 1, 60], [1, 1, 62], [2, 1, 62], [3, 1, 64]]);
    assert(at(steps, 0) === '0,1' && at(steps, 1) === '1,2', 'quick, but no leap: its ring would only lie over the next one');
    const leaps = song([[0, 1, 60], [1, 1, 67], [2, 1, 60], [3, 1, 67], [4, 1, 60]]);
    assert(at(leaps, 0) === '0,1,2' && at(leaps, 1) === '1,2,3', 'quick leaps: one more');
    assert(at(steps, -2) === '0' && at(leaps, -2) === '0,1', 'before the song: the first alone, or with the leap straight after it');
    assert(at(leaps, 4) === '4' && at(leaps, 5) === '', 'the last, then none');
});

test('flight, now and next: a note comes once, as another begins, and goes once, whatever is caught', () => {
    const course = song([[0, 0.5, 60], [0.5, 0.5, 67], [1, 3, 60], [4, 0.25, 62], [4.25, 0.25, 72], [6, 1, 60], [7, 1, 65]], 90);
    const onsets = new Set([-Infinity, ...course.notes.map((note) => note.beat)]);
    assert(shownFrom(course).every((beat) => onsets.has(beat)), 'always as a note begins');
    const come = new Set();
    let before = new Set();
    for (let beat = -4; beat < 9; beat += 0.01) {
        const now = new Set(nowNext(course).at(beat).map(({ index }) => index));
        assert(now.size <= 3, `${beat}: ${now.size}`);
        for (const index of now) {
            assert(before.has(index) || !come.has(index), `${beat}: ${index} came twice`);
            come.add(index);
        }
        before = now;
    }
    assert(come.size === course.notes.length, 'every one is seen');
});

test('flight, now and next: with nothing left to sing before it the next is at full strength at once, in the count-in and in a breath', () => {
    const course = song([[0, 1, 60], [6, 1, 62], [7, 1, 64]]);
    const state = flight(course);
    const ranks = (beat) => nowNext(course).toSing(state, beat).map(({ index, rank }) => `${index}:${rank}`).join(' ');
    assert(ranks(-course.countIn) === '0:0', 'the first, from the count-in on');
    assert(ranks(1) === '1:0' && ranks(5.9) === '1:0', 'the one after a long breath, from its start');
});

test('flight, now and next: nothing looks like the one to sing till it is caught, then the next grows into it as its time comes', () => {
    const course = song([[0, 4, 60], [4, 1, 67], [5, 1, 62]]);
    const state = flight(course);
    const ranks = (beat) => nowNext(course).toSing(state, beat).map(({ rank }) => rank);
    assert(ranks(3.95).slice(0, 2).join() === '0,1', 'held and not caught: the next keeps its place to the end');
    state.rings[0].state = 'through';
    assert(ranks(1)[0] === 1, 'caught, with time to spare: still the next');
    assert(Math.abs(ranks(4 - READY / 2)[0] - 0.5) < 1e-6 && ranks(3.999)[0] < 0.01 && ranks(4)[0] === 0, 'then the one to sing, on its beat');
    assert(byRank([10, 6, 4], 0.5) === 8 && byRank([10, 6, 4], 2) === 4, 'a look between two');
});
