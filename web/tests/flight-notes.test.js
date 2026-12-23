// The notes to come at the picture's right edge (js/flight-notes.js; docs/kite-game-plan.md, "Reading the height").
import { asideFor } from '/js/flight-frame.js';
import { comesIn, flightNotes, goldFor, inLine, longFor, reachFor, startOf, toCome } from '/js/flight-notes.js';
import { homesOf, LINES, staffOf } from '/js/flight-staff.js';
import { courseFrom, flight } from '/js/kite-game.js';
import { assert, test } from './harness.js';

const song = (notes) => courseFrom({ id: 'x', tempo: 60, timeSignature: '4/4', sections: [], parts: [{ key: 'soprano', melody: true, guide: { notes: notes.map(([beat, length, pitch]) => ({ beat, length, pitch, lyric: 'la' })) }, range: { low: 60, high: 72 } }] });
const REACH = 100;

test('flight notes: the same notes as the rings, the one sounding the first until it is caught or over', () => {
    const course = song([[0, 1, 60], [1, 1, 62], [2, 1, 69], [3, 1, 62], [4, 1, 60]]);
    const state = flight(course);
    const at = (beat) => toCome(state, course, beat).map((n) => n.index).join();
    assert(at(-2) === '0', 'before the song, its first');
    assert(at(0.9) === '0,1,2' && toCome(state, course, 0.9)[0].wait === 0, 'sounding and not caught');
    assert(at(1) === '1,2,3', 'its time is over');
    state.rings[1].state = 'through';
    assert(at(1.2) === '2,3', 'caught: it goes, and none comes in its place till the next note');
    assert(toCome(state, course, 9).length === 0, 'nothing after the last');
});

test('flight notes: the next waits well in, comes the rest of the way to its beat, and is the biggest and furthest in', () => {
    assert(comesIn(0) === 1 && comesIn(-1) === 1 && comesIn(1) > comesIn(2) && comesIn(60) > 0, 'nearer its time, further in');
    const course = song([[0, 8, 60], [8, 1, 67], [9, 1, 62], [10, 1, 69]]);
    const state = flight(course);
    state.rings[0].state = 'through';
    let before = 0;
    for (let beat = 1; beat <= 8; beat += 0.25) {
        const line = inLine(toCome(state, course, beat), course, { reach: REACH });
        const [next] = line;
        assert(next.head >= before && next.head >= REACH / 2 && next.head <= REACH, `${beat}: at ${next.head}`);
        assert(line.length === (beat < 8 ? 2 : 3) && line.slice(1).every((dab, i) => dab.head < line[i].head && dab.size < line[i].size), `${beat}: in the order they're sung`);
        before = next.head;
    }
    assert(before === REACH, 'all the way in on its beat');
});

test('flight notes: syllables on one note are one bar, as long as they are together; the note beside it is wholly behind it, a long note a long one', () => {
    const level = (notes) => inLine([{ index: 0, wait: 0, rank: 0 }], song(notes), { reach: REACH, unit: 1 })[0].long;
    assert(level([[0, 1, 60], [1, 1, 60], [2, 1, 67]]) === level([[0, 2, 60], [2, 1, 67]]), 'Twin-kle: one bar of two beats');
    const course = song([[0, 0.5, 60], [0.5, 0.5, 61], [1, 0.5, 60], [1.5, 4, 67]]);
    const line = inLine([0, 1, 2].map((index) => ({ index, wait: index / 2, rank: index })), course, { reach: REACH, unit: 1 });
    line.slice(1).forEach((dab, i) => assert(dab.head < line[i].head - line[i].long, `${i + 1}: bare picture between them`));
    assert(longFor(0.2) <= 30 && longFor(1.5) > longFor(0.75) + 8 && longFor(3) > 2 * longFor(0.3) && longFor(60) < REACH, 'a quick one nearly round, a long one plainly long, none longer than the way in');
});

test("flight notes: a waiting note is whole, not cut by the picture's edge; a long one after it too, as far as the first leaves room", () => {
    const course = song([[0, 1, 60], [1, 2, 67], [3, 1, 60]]);
    for (const still of [false, true]) {
        const [first, next] = inLine([0, 1, 2].map((index) => ({ index, wait: 2 + index, rank: index })), course, { reach: REACH, still });
        assert(first.head > first.long, `${still ? 'still' : 'moving'}: the first at ${first.head}, ${first.long} long`);
        assert(next.head > next.long || first.head - next.head <= 20.01, `${still ? 'still' : 'moving'}: the next at ${next.head}, ${next.long} long`);
    }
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
        const start = startOf({ width: w, height: h });
        const plane = w / 2 - asideFor({ width: w, ring: Math.min(w, h) * 0.08, start }); // the lens moves the picture over for it on a phone
        assert(reachFor(w, h) >= w * 0.2 && start - plane > 75, `${w} by ${h}: ${start} and ${plane}`);
    }
    assert(startOf({ width: 844, height: 390, right: 47 }) > 422 + 75, 'beside a notch');
});

test('flight notes: home is one gold line from the edge, the same on a line of the staff, in a space and past the five, and no other line is drawn there', () => {
    const [width, height] = [390, 844];
    const reach = reachFor(width, height);
    const levelOf = (step) => 600 - step * 40;
    const tunes = [
        ['G', [67, 62, 74], '-1 5,2 1,6 5'], // home on a line
        ['F', [65, 60, 72], '-2 5,1 1,5 5'], // in a space
        ['C', [60, 67, 69], '-2 1,2 5'], // under the five: Twinkle's low C
    ];
    const lengths = new Set();
    for (const [key, pitches, places] of tunes) {
        const course = song(pitches.map((pitch, i) => [i, 1, pitch]));
        course.key = key;
        const staff = staffOf(course);
        const homes = homesOf(course, staff);
        assert(homes.map(({ step, degree }) => `${step} ${degree}`).join() === places, `${key}: ${JSON.stringify(homes)}`);
        const U = { uTrue: { value: 0 }, uClef: { value: 0 } };
        const drawn = flightNotes(U, course, { keep: (thing) => thing, still: true });
        const state = flight(course);
        const { position, aSpot, aLook } = drawn.mesh.geometry.attributes;
        /** What's drawn of a kind: where each runs from and to, px, its height on the screen, and how it looks. */
        const all = (kind) => Array.from({ length: drawn.mesh.geometry.drawRange.count / 6 }, (_, i) => i * 4).filter((at) => aLook.getX(at) === kind && position.getX(at) > position.getX(at + 1)).map((at) => ({
            from: ((1 - position.getX(at)) / 2) * width + 6, to: ((1 - position.getX(at + 1)) / 2) * width - 6, // px from the right edge
            y: ((1 - (position.getY(at) + position.getY(at + 2)) / 2) / 2) * height, half: aSpot.getW(at), strength: aLook.getY(at),
        }));
        const at = (beat) => drawn.update({ state, beat, width, height, heightOf: (midi) => levelOf(staff.stepOf(midi)), levelOf, staff, dt: 0.016 });
        at(-2);
        const gold = all(6);
        assert(gold.length === homes.length, `${key}: one to each place`);
        homes.forEach(({ step, degree }, i) => {
            const one = gold[i];
            assert(Math.abs(one.y - levelOf(step)) < 0.01 && one.from < 0.01, `${key}: at ${step}, from the very edge: ${JSON.stringify(one)}`);
            assert(one.to > reach && one.to < width / 2 - 60, `${key}: a little past the bars, and clear of the plane: ${one.to}`);
            assert(![...all(3), ...all(4)].some(({ y }) => Math.abs(y - one.y) < 1), `${key}: no dark line with it`);
            const home = gold[homes.findIndex((it) => it.degree === 1)];
            assert(degree !== 5 || (one.half < home.half && one.strength < home.strength), `${key}: a 5 is the quieter`);
            lengths.add(one.to.toFixed(2));
        });
        assert(all(3).length === LINES.filter((step) => !homes.some((one) => one.step === step)).length, `${key}: the staff's other lines as they were`);
        const before = JSON.stringify(gold);
        for (const beat of [0, 0.7, 2.5]) {
            at(beat);
            assert(JSON.stringify(all(6)) === before, `${key} ${beat}: it holds still`);
        }
        drawn.rest();
        assert(U.uTrue.value === 0 && !drawn.mesh.visible, 'put away');
    }
    assert(lengths.size === 1, `one length everywhere: ${[...lengths]}`);
    assert(goldFor([], { reach }).length === 0, 'a tune that never goes there has none');
});

test("flight notes: the key's signs stand beside the button at the top left, never under it, and off the picture's top the same letter is lower down", () => {
    const course = song([[0, 2, 67], [2, 2, 71]]);
    course.key = 'G';
    const staff = staffOf(course);
    const U = { uTrue: { value: 0 }, uClef: { value: 0 } };
    const drawn = flightNotes(U, course, { keep: (thing) => thing, still: true });
    const { position, aLook } = drawn.mesh.geometry.attributes;
    const signs = (top, back) => {
        const levelOf = (step) => top + (8 - step) * 40;
        drawn.update({ state: flight(course), beat: 1, width: 390, height: 844, back, heightOf: (midi) => levelOf(staff.stepOf(midi)), levelOf, staff, dt: 0.016 });
        return Array.from({ length: drawn.mesh.geometry.drawRange.count / 6 }, (_, i) => i * 4).filter((i) => aLook.getX(i) === 5).map((i) => ({ from: ((Math.min(position.getX(i), position.getX(i + 1)) + 1) / 2) * 390, y: (1 - (position.getY(i) + position.getY(i + 2)) / 2) * 422 }));
    };
    const back = { right: 60, bottom: 56 };
    const [clef, sharp] = signs(40, back);
    const free = signs(40, null)[1];
    assert(sharp.from > 58 && free.from < 50 && Math.abs(sharp.y - free.y) < 0.01, `beside it, at its own height: ${JSON.stringify([sharp, free])}`);
    assert(clef.from < 10, 'the clef in its place');
    assert(signs(120, back)[1].from === signs(120, null)[1].from, 'lower down, where it always is');
    assert(signs(-30, null)[1].y > 200, 'off the top: the same letter, an octave lower');
});

test('flight notes: the staff is at the right: the note to sing the nearest the plane, and the clef on its own short piece at the left, all song long', () => {
    const course = song([[0, 2, 60], [2, 1, 67], [3, 1, 64]]);
    const staff = staffOf(course);
    const levelOf = (step) => 600 - step * 40;
    const [width, height, right] = [844, 390, 44];
    const U = { uTrue: { value: 0 }, uClef: { value: 0 } };
    const drawn = flightNotes(U, course, { keep: (thing) => thing, still: true });
    const { position, aLook } = drawn.mesh.geometry.attributes;
    const at = (beat) => {
        drawn.update({ state: flight(course), beat, width, height, right, heightOf: (midi) => levelOf(staff.stepOf(midi)), levelOf, staff, dt: 0.016 });
        return Array.from({ length: drawn.mesh.geometry.drawRange.count / 6 }, (_, i) => i * 4).map((i) => ({ kind: aLook.getX(i), strength: aLook.getY(i), from: ((Math.min(position.getX(i), position.getX(i + 1)) + 1) / 2) * width + 6, y: ((1 - (position.getY(i) + position.getY(i + 2)) / 2) / 2) * height }));
    };
    const begins = width - right - reachFor(width, height, right);
    assert(at(-1).some(({ kind }) => kind === 5), 'a clef while the count goes');
    const early = at(1.5);
    const bars = early.filter(({ kind }) => kind === 0);
    const [first] = [...bars].sort((a, b) => a.from - b.from);
    assert(bars.length > 1 && Math.abs(first.y - levelOf(staff.stepOf(60))) < 1, `the one to sing is the furthest in: ${JSON.stringify(bars)}`);
    assert(bars.every(({ from }) => from >= begins - 1), 'none past where the staff begins');
    const clef = (beat) => at(beat).find(({ kind }) => kind === 5);
    const held = flight(course);
    held.rings.forEach((ring) => (ring.state = 'through'));
    drawn.update({ state: held, beat: 3.9, width, height, right, heightOf: (midi) => levelOf(staff.stepOf(midi)), levelOf, staff, dt: 1 });
    assert(drawn.laid > 0.9, 'and while the last note is held, though it is caught');
    for (const beat of [0.5, 3, 3.9]) {
        assert(clef(beat) && clef(beat).strength < clef(-1).strength && clef(beat).from === clef(-1).from, `${beat}: still there, quieter, in its place`);
        assert(at(beat).filter(({ kind }) => kind === 5).every(({ from }) => from < 100), `${beat}: nothing of it at the right`);
    }
    assert(startOf({ width, height, right }) < begins && startOf({ width, height, right }) > begins - 30, 'the ribbon keeps a little before it');
    assert(U.uTrue.value > right / width && U.uTrue.value < 0.5, 'the paper keeps the lines at the right');
});
