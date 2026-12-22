// The notes to come at the picture's left edge (js/flight-notes.js; docs/kite-game-plan.md, "Reading the height").
import { comesIn, inLine, linesOf, longFor, MOST, reachFor, toCome } from '/js/flight-notes.js';
import { courseFrom, flight } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const song = (notes) => courseFrom({ id: 'x', tempo: 60, timeSignature: '4/4', sections: [], parts: [{ key: 'soprano', melody: true, guide: { notes: notes.map(([beat, length, pitch]) => ({ beat, length, pitch })) }, range: { low: 60, high: 72 } }] });
const REACH = 100;

test('flight notes: the next three to sing, the one sounding still the next until it is caught or over', () => {
    const course = song([[0, 1, 60], [1, 1, 62], [2, 1, 64], [3, 1, 65], [4, 1, 67]]);
    const state = flight(course);
    assert(toCome(state, course, -2).map((n) => n.index).join() === '0,1,2' && MOST === 3, 'before the song, its first three');
    assert(toCome(state, course, 0.9)[0].index === 0 && toCome(state, course, 0.9)[0].wait === 0, 'sounding and not caught');
    assert(toCome(state, course, 1)[0].index === 1, 'its time is over');
    state.rings[1].state = 'through';
    assert(toCome(state, course, 1.2).map((n) => n.index).join() === '2,3,4', 'caught: the one after is next at once');
    assert(toCome(state, course, 9).length === 0, 'nothing after the last');
});

test('flight notes: the next waits well in, comes the rest of the way to its beat, and is the biggest and furthest in', () => {
    assert(comesIn(0) === 1 && comesIn(-1) === 1 && comesIn(1) > comesIn(2) && comesIn(60) > 0, 'nearer its time, further in');
    const course = song([[0, 8, 60], [8, 1, 67], [9, 1, 62], [10, 1, 64]]);
    const state = flight(course);
    state.rings[0].state = 'through';
    let before = 0;
    for (let beat = 1; beat <= 8; beat += 0.25) {
        const [next, after, third] = inLine(toCome(state, course, beat), course, { reach: REACH });
        assert(next.head >= before && next.head >= REACH / 2 && next.head <= REACH, `${beat}: at ${next.head}`);
        assert(next.head > after.head && after.head > third.head && next.size > after.size && after.size > third.size, `${beat}: in the order they're sung`);
        before = next.head;
    }
    assert(before === REACH, 'all the way in on its beat');
});

test('flight notes: a repeated note is another dab behind, a long note a long one', () => {
    const course = song([[0, 0.5, 60], [0.5, 0.5, 60], [1, 0.5, 60], [1.5, 4, 67]]);
    const line = inLine(toCome(flight(course), course, -0.2), course, { reach: REACH, unit: 1 });
    line.slice(1).forEach((dab, i) => assert(dab.head < line[i].head - line[i].long, `${i + 1}: bare picture between them`));
    assert(longFor(0.2) <= 30 && longFor(1.5) > longFor(0.75) + 8 && longFor(3) > 2 * longFor(0.3) && longFor(60) < REACH, 'a quick one nearly round, a long one plainly long, none longer than the way in');
});

test('flight notes: a syllable that slides is one bar at the note it starts on, as long as that note, and gone once it has moved on', () => {
    const plain = song([[0, 1, 67], [2, 1, 64], [3, 1, 72]]);
    const slid = song([[0, 2, 67], [2, 1, 64], [3, 1, 72]]);
    slid.notes[0].slide = [{ beat: 0, length: 1, midi: 67 }, { beat: 1, length: 1, midi: 64 }];
    const at = (course, beat) => inLine(toCome(flight(course), course, beat), course, { reach: REACH });
    for (const beat of [-3, -0.2, 0, 0.9]) assert(JSON.stringify(at(slid, beat)) === JSON.stringify(at(plain, beat)), `${beat}: as a plain note`);
    assert(at(slid, 1.2)[0].index === 1, 'moved on, not caught: what to sing next is the next one');
});

test('flight notes: with reduced motion each has its place and nothing slides', () => {
    const course = song([[0, 4, 60], [4, 1, 67], [5, 1, 62]]);
    const at = (beat) => inLine(toCome(flight(course), course, beat), course, { reach: REACH, still: true }).map((dab) => dab.head).join();
    assert(at(-3) === at(-0.1) && at(0) === at(3.9), 'still until the next is another');
});

test('flight notes: clear of the plane on a phone, and near enough to it on a wide screen', () => {
    for (const [w, h] of [[360, 640], [390, 844], [844, 390], [768, 1024], [1440, 900], [2560, 1080]]) {
        const reach = reachFor(w, h);
        assert(reach >= w * 0.2 && reach < w / 2 - 75, `${w} by ${h}: ${reach}`);
    }
    assert(reachFor(844, 390, 47) < 422 - 47 - 75, 'beside a notch');
});

test('flight notes: a faint line for each note the song has, its home and its two ends marked', () => {
    const sung = (midi, beat) => ({ beat, length: 1, midi });
    const lines = linesOf({ beats: 4, shift: 0, chords: [{ beat: 0, root: 0 }, { beat: 2, root: 7, quality: 'maj' }], notes: [sung(67, 0), sung(62, 1), sung(67, 2), sung(71, 3)], forks: [] });
    assert(lines.map((line) => line.midi).join() === '62,67,71', 'one a note, lowest first');
    assert(lines.map((line) => Number(line.home)).join() === '0,1,0' && lines.map((line) => Number(line.end)).join() === '1,0,1', 'home and ends');
});
