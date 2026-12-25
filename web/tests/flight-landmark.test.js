// The song's own landmark on the way (js/flight-world/landmark.js): it stands on dry ground off to a side, in sight for a good while.
import { hasLandmark, rise } from '/js/flight-world/landmark.js';
import { assert, test } from './harness.js';

/** Flat ground with a hill of `high` at the right from beat 30 to 40. */
const land = (high, wet = () => false) => ({ path: () => 0, now: () => ({ floor: 0 }), height: (x, beat) => (x > 8 && beat > 30 && beat < 40 ? high : 0), shore: (x) => (wet(x) ? 0 : 20), stone: () => false, rises: () => false });
const course = { beats: 84 };
const [BEAT, clear] = [3.5, () => false];

test('landmark: Amazing Grace alone has one, for now', () => {
    assert(hasLandmark({ id: 'amazing-grace' }) && !hasLandmark({ id: 'row-row-row' }) && !hasLandmark(null), 'one song');
});

test('landmark: off to the right where it can be seen, clear of the middle, on a phone and a computer', () => {
    for (const aspect of [390 / 844, 844 / 390, 1.6]) {
        const place = rise({ lay: land(0), course, aspect, BEAT, clear });
        assert(place && place.x > 10 && place.beat > 20 && place.beat < 73, `${aspect}: ${JSON.stringify(place)}`);
    }
});

test('landmark: never behind a hill, in the water or through a house; with nowhere for it, none', () => {
    const place = rise({ lay: land(40), course, aspect: 1.6, BEAT, clear });
    assert(place.x < 0 || place.beat < 40 || place.beat > 60, `the hill isn't before it: ${JSON.stringify(place)}`);
    assert(rise({ lay: land(0, (x) => x > 0), course, aspect: 1.6, BEAT, clear }).x < 0, 'the dry side');
    assert(rise({ lay: land(0), course, aspect: 1.6, BEAT, clear: () => true }) === null, 'nowhere');
    const { x, beat, glade } = rise({ lay: land(0), course, aspect: 1.6, BEAT, clear });
    assert(glade.length >= 14 && glade.every((place) => place[1] < beat && Math.abs(place[0]) < Math.abs(x)), 'open to the way before it');
});
