// Is this part for me? (js/public/part-player.js partFit; docs/next-features-2026-11-29.md, feature 2): a part judged
// against the singer's range, saved by the range test or heard in the notes just sung.
import { partFit } from '/js/public/part-player.js';
import { assert, test } from './harness.js';

const soprano = { low: 62, high: 74 };
const parts = [
    { key: 'alto', name: 'Alto', low: 59, high: 69, url: '/songs/x/alto' },
    { key: 'tenor', name: 'Tenor', low: 50, high: 62, url: '/songs/x/tenor' },
    { key: 'bass', name: 'Bass', low: 43, high: 55, url: '/songs/x/bass' },
];
const sungAt = (offset) => Array.from({ length: 100 }, (_, i) => offset + Math.sin(i) * 0.4); // the part's notes, sung `offset` away

test('part fit: sung where written, it sits well; too little sung, no answer', () => {
    assert(partFit({ offsets: sungAt(0), part: soprano, parts })?.verdict === 'well', 'in tune');
    assert(partFit({ offsets: sungAt(0.6), part: soprano, parts })?.verdict === 'well', 'a little sharp is still where written');
    assert(partFit({ offsets: sungAt(0).slice(0, 10), part: soprano, parts }) === null, 'ten readings are too few');
});

test('part fit: an octave down sits high, and the tenor is the better part', () => {
    const fit = partFit({ offsets: sungAt(-12), part: soprano, parts });
    assert(fit.verdict === 'high' && fit.other?.key === 'tenor', JSON.stringify(fit));
});

test('part fit: a saved range wins over the notes sung, and a part far below it sits low', () => {
    assert(partFit({ offsets: sungAt(-12), part: soprano, parts, saved: { low: 60, high: 77 } }).verdict === 'well', 'the saved range');
    assert(partFit({ offsets: sungAt(12), part: parts[1], parts })?.verdict === 'low', 'an octave up sits low');
    const low = partFit({ offsets: [], part: parts[2], parts: [soprano, ...parts.slice(0, 2)], saved: { low: 60, high: 77 } });
    assert(low.verdict === 'low' && low.other?.low >= 59, JSON.stringify(low));
});

test('part fit: a part only a little out still sits well, and nothing clearly better is named', () => {
    assert(partFit({ offsets: [], part: { low: 60, high: 76 }, parts, saved: { low: 61, high: 75 } }).verdict === 'well', 'two semitones of slack');
    const none = partFit({ offsets: [], part: { low: 56, high: 80 }, parts: [], saved: { low: 55, high: 70 } });
    assert(none.verdict === 'high' && none.other === null, JSON.stringify(none));
});
