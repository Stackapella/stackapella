// The next part of your song (js/next-part.js): which part is offered after the ones you've sung.
import { nextPart, partsCountKind } from '/js/next-part.js';
import { assert, test } from './harness.js';

// A four-part song, as the catalogue gives it: MIDI ranges (C4 = 60).
const SATB = [
    { key: 'soprano', range: { low: 60, high: 74 } },
    { key: 'alto', range: { low: 55, high: 67 } },
    { key: 'tenor', range: { low: 48, high: 62 } },
    { key: 'bass', range: { low: 41, high: 55 } },
];
const ALTO_VOICE = { low: 53, high: 69 };
const BASS_VOICE = { low: 40, high: 57 };

test('next part: the unsung part that fits your range, at the song key', () => {
    assert(nextPart({ parts: SATB, sung: ['soprano'], range: ALTO_VOICE }).key === 'alto', 'an alto voice, after the tune: the alto');
    const low = nextPart({ parts: SATB, sung: ['soprano'], range: BASS_VOICE });
    assert(low.key === 'bass' && low.fits, `a bass voice: the bass, in range (${low.key}, ${low.fits})`);
});

test('next part: the key as it stands counts, an octave off comes next, then the closest', () => {
    // Moved up a fourth, the bass no longer fits a bass voice at this key; the tenor does an octave down, so it's offered (not "in your range").
    const moved = nextPart({ parts: SATB, sung: ['soprano'], range: BASS_VOICE, transpose: 5 });
    assert(moved.key === 'tenor' && !moved.fits, `${moved.key}, ${moved.fits}`);
    // A high voice with the soprano and alto sung: the tenor fits an octave up, so it's offered before the bass.
    const high = nextPart({ parts: SATB, sung: ['soprano', 'alto'], range: { low: 60, high: 76 } });
    assert(high.key === 'tenor' && !high.fits, `${high.key}, ${high.fits}`);
    // A narrow middle voice nothing fits, even an octave off: the closest (the tenor, 7 out).
    const close = nextPart({ parts: SATB, sung: ['soprano'], range: { low: 50, high: 57 } });
    assert(close.key === 'tenor' && !close.fits, `${close.key}, ${close.fits}`);
});

test('next part: none before a first part or after the last, and the song order without a range', () => {
    assert(nextPart({ parts: SATB, sung: [], range: ALTO_VOICE }) === null, 'nothing sung yet: the song itself suggests a part');
    assert(nextPart({ parts: SATB, sung: ['soprano', 'alto', 'tenor', 'bass'], range: ALTO_VOICE }) === null, 'every part sung');
    assert(nextPart({ parts: SATB, sung: ['alto'], range: null }).key === 'soprano', 'no range: the first part not sung');
    assert(nextPart({ parts: SATB, sung: ['alto'], range: { low: 60, high: 63 } }).key === 'soprano', 'a range too narrow to judge');
});

test('next part: parts_n counts a song reaching 2 to 8 parts sung', () => {
    assert(partsCountKind(1) === null && partsCountKind(2) === 'parts_n:2' && partsCountKind(8) === 'parts_n:8' && partsCountKind(9) === null);
});
