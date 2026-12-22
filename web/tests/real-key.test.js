// A part with a real voice keeps the song's own key only when the singer's range covers all of it (js/real-key.js):
// easy to sing comes before a real voice (Hillel, 2026-12-22).
import { covers } from '/js/real-key.js';
import { assert, test } from './harness.js';

test('real key: only a range covering the whole part keeps the song\'s key', () => {
    const part = { range: { low: 59, high: 71 } };
    assert(covers({ low: 59, high: 71 }, part) && covers({ low: 55, high: 76 }, part), 'exactly, or with room to spare');
    assert(!covers({ low: 57, high: 70 }, part), 'its top note a semitone too high: the key moves');
    assert(!covers({ low: 60, high: 73 }, part), 'its lowest a semitone too low: the key moves');
    assert(!covers(null, part) && !covers({ low: 59, high: 71 }, {}), 'nothing known: no');
});
