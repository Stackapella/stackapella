// A line's own light (js/flight-world/line-lights.js): it gathers ring by ring, opens with the line's last one, and is gone as the next begins.
import * as THREE from 'three';
import { gatheredAt, lineLights } from '/js/flight-world/line-lights.js';
import { northernUniforms } from '/js/flight-world/northern.js';
import { courseFrom, flight } from '/js/kite-game.js';
import { assert, test } from './harness.js';

// Three lines of three notes, a beat a second: at 0, 1 and 2 (2 long), and a line every 5.
const song = () => {
    const notes = [0, 5, 10].flatMap((at) => [[at, 1, 60], [at + 1, 1, 62], [at + 2, 2, 64]]).map(([beat, length, pitch]) => ({ beat, length, pitch, lyric: 'la' }));
    return courseFrom({ id: 'x', key: 'C', tempo: 60, timeSignature: '4/4', sections: [{ phrases: [[0, 5], [5, 10], [10, 15]] }], parts: [{ key: 'soprano', melody: true, range: { low: 60, high: 72 }, guide: { notes } }] });
};

/** The song's lights as they'd be drawn, with the rings in `missed` never caught: how much there is at each moment. */
function lit(course, { missed = [], still = false, north = false, past = 0, from = 0 } = {}) {
    const U = { uNoise: { value: null }, uNight: { value: 1 }, uHeld: { value: 0 }, uStars: { value: 1 } };
    northernUniforms(U);
    let painted = 0;
    const bake = { sheet: () => ({ texture: {} }), brush: () => Object.assign(() => painted++, { dispose() {} }) };
    const show = lineLights(new THREE.Scene(), U, { course, bake, keep: (x) => x, still, phone: true, aspect: 0.5, seed: 1, north });
    const state = flight(course);
    const [camera, plane] = [{ position: new THREE.Vector3() }, new THREE.Vector3(0, 0, -10)];
    const seen = [];
    course.notes.forEach((note, i) => { if (note.beat < from) state.rings[i].state = 'through'; });
    for (let beat = from; beat < course.beats + past; beat += 1 / 60) {
        const over = beat >= course.beats;
        course.notes.forEach((note, i) => { if (beat >= note.beat + 0.2 && state.rings[i].state === 'ahead') state.rings[i].state = missed.includes(i) ? 'missed' : 'through'; });
        show({ state: over ? null : state, beat, dt: 1 / 60, camera, plane, night: 1 });
        seen.push({ beat, much: U.uVeil.value.x ? U.uNorth.value.x : 0, tall: U.uNorth.value.z, painted });
    }
    return seen;
}
const most = (seen, from, to) => Math.max(...seen.filter(({ beat }) => beat >= from && beat < to).map(({ much }) => much));

test('line lights: a line\'s last ring lets its light go, whatever was missed before it', () => {
    const course = song();
    assert(course.phrases.length === 3, `three lines: ${course.phrases.length}`);
    const { rings } = flight(course);
    rings[0].state = 'through';
    rings[1].state = 'missed';
    assert(!gatheredAt(course, rings, 2).let, 'not before it');
    rings[2].state = 'through';
    assert(gatheredAt(course, rings, 3).let, 'let go');
    assert(gatheredAt(course, rings, 5).line === 1 && !gatheredAt(course, rings, 5).let, 'and the next line begins its own');
});

test('line lights: they open with a line\'s last ring, are gone soon after the next begins, and each line\'s is grander', () => {
    const seen = lit(song(), { past: 6 });
    assert(most(seen, 0, 2.1) === 0 && most(seen, 2.3, 4) > 0.4, 'with the last ring, never before it');
    assert(most(seen, 5.35, 7.1) === 0 && most(seen, 10.35, 12.1) === 0, 'gone before the next line\'s first ring is over');
    assert(most(seen, 2, 5) < most(seen, 7, 10) && most(seen, 7, 10) < most(seen, 12, 15), 'line by line');
    assert(most(seen, song().beats + 4, 99) === 0, 'and the song\'s last one melts by itself once it is over');
    const jumps = seen.slice(1).map(({ much }, i) => Math.abs(much - seen[i].much));
    assert(Math.max(...jumps) < 0.12, `never a flash: ${Math.max(...jumps)}`);
});

test('line lights: a line sung with a ring missed has a smaller one, one with its last ring missed has none, and nothing says so', () => {
    const [all, less, none] = [lit(song()), lit(song(), { missed: [0] }), lit(song(), { missed: [2] })];
    assert(most(less, 2, 5) > 0 && most(less, 2, 5) < most(all, 2, 5), 'smaller');
    assert(most(none, 0, 7) === 0 && most(none, 7, 10) > 0, 'none, and the next line has its own');
});

test('line lights: a flight come to in the middle (a shared one whose picture was late) begins with none of the lines before', () => {
    const seen = lit(song(), { from: 9.2 });
    assert(most(seen, 9, 12.1) === 0 && most(seen, 12.3, 15) > 0.4, 'only its own');
});

test('line lights: its brush has been used on every sheet before the song (a phone stalls on a first use in the middle of one)', () => {
    assert(lit(song())[0].painted >= 3, 'all of them');
});

test('line lights: with reduced motion they only come and go, and on a flight with the northern lights the last line leaves the sky to them', () => {
    const still = lit(song(), { still: true, past: 1 });
    assert(most(still, 2.6, 4) > 0.4 && most(still, song().beats + 0.05, 99) === 0, 'there, and gone from the one still picture at the end');
    const north = lit(song(), { north: true });
    assert(most(north, 2, 5) > 0 && most(north, 12, 15) === 0, 'theirs');
});
