// The night's farewell (js/flight-world/wonders/farewell.js).
import { farewellFor, programme } from '/js/flight-world/wonders/farewell.js';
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
