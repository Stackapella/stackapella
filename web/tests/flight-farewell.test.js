// The night's farewell (js/flight-world/wonders/farewell.js).
import { farewellFor, programme, sendOff, SKYFUL } from '/js/flight-world/wonders/farewell.js';
import { assert, test } from './harness.js';

test('flight farewell: fireworks for a song they suit, falling stars for a lullaby, a lament or a prayer', () => {
    for (const id of ['hallelujah-chorus', 'and-the-glory-of-the-lord']) assert(farewellFor({ id, genre: ['classical', 'sacred'] }) === 'fireworks', id);
    for (const id of ['silent-night', 'silent-night-uk', 'danny-boy', 'in-the-bleak-midwinter']) assert(farewellFor({ id, genre: [] }) === 'stars', id);
    assert(farewellFor({ id: 'some-motet', genre: 'Sacred' }) === 'stars', 'church music by its genre');
    assert(['fireworks', 'stars'].includes(farewellFor(undefined)), 'a song unknown never breaks it');
});

test('flight farewell: more notes caught, more fireworks; in order, and dark before the stars are left alone', () => {
    const counts = [0, 0.5, 1].map((share) => programme(share, 6.4).length);
    assert(counts[0] === 5 && counts[1] > counts[0] && counts[2] === 13, `${counts}`);
    for (const share of [0, 0.3, 1, NaN]) {
        const shots = programme(share, 6.4);
        shots.forEach((shot, i) => assert(shot.at >= 0 && shot.at <= 6.4 - 1.1 - 1.7 + 1e-9 && (!i || shot.at > shots[i - 1].at), `${share}: ${i} at ${shot.at}`));
        assert(shots.at(-1).big, 'the last is a great one');
    }
});

test('flight farewell: a firework for every ring caught, across the sky in the order it was sung; none for one missed', () => {
    const rings = Array.from({ length: 28 }, (_, i) => ({ u: i / 27, phrase: Math.floor(i / 7), harmony: i === 5 }));
    const sky = sendOff(rings);
    assert(sky.length === 28 && sky.every(({ ring }, i) => ring === i), 'one each');
    assert(sky.every(({ x, y, size }, i) => Math.abs(x) <= 1 && y >= 0 && y <= 1 && size > 0.6 && (!i || i % 7 === 0 || x > sky[i - 1].x)), 'a line at a time, each from one side to the other');
    // On a tall phone, in half heights: no two within a line and the next touch while they're whole rings.
    sky.forEach((a, i) => sky.slice(i + 1, i + 11).forEach((b, j) => assert(Math.hypot((a.x - b.x) * 0.55, (a.y - b.y) * 0.76) > 0.2, `${i} and ${i + 1 + j} have sky of their own`)));
    assert(new Set([sky[0], sky[8], sky[15], sky[22]].map(({ paints }) => paints.join())).size === 4, 'each phrase its own color');
    assert(sky[5].paints.join() !== sky[4].paints.join(), 'and the harmony its own');
    const page = sendOff(rings, 7, true);
    page.forEach((a, i) => page.slice(i + 1).forEach((b) => assert(Math.hypot((a.x - b.x) * 0.55, (a.y - b.y) * 0.76) > 0.12, 'all at once, every one has a place of its own')));
    assert(sendOff([]).length === 0 && sendOff([], 7, true).length === 0, 'none caught, none');
    const long = sendOff(Array.from({ length: 130 }, (_, i) => ({ u: i / 129 })));
    assert(long.length <= SKYFUL && long.length > SKYFUL / 2, `a long song's go up a few to each: ${long.length}`);
});

test('flight farewell: two voices each have their own sky and color, and the biggest where they met', () => {
    const sky = sendOff(['theirs', 'mine', 'met', 'theirs', 'mine'].map((voice, i) => ({ u: i / 4, voice })));
    const of = (voice) => sky.filter((one) => one.voice === voice);
    assert(Math.min(...of('theirs').map(({ y }) => y)) > Math.max(...of('mine').map(({ y }) => y)), 'one above the other');
    assert(of('met')[0].size > 1.4 * Math.max(...of('theirs').map(({ size }) => size)), 'the biggest');
    assert(new Set(sky.map(({ paints }) => paints.join())).size === 3, 'three colors');
});
