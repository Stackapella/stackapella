// Your first song's four bars (js/components/song-bars.js): which is yours, which is next, in the mark's order.
import { barStates, FIRST_SONG, nextSongPart } from '/js/components/song-bars.js';
import { assert, test } from './harness.js';

test('song bars: one part a day, the held note first, and nothing after the fourth', () => {
    assert(nextSongPart([]) === 'held' && nextSongPart(['held']) === 'tune', 'the held note, then the tune');
    assert(nextSongPart(['held', 'tune']) === 'low' && nextSongPart(['held', 'tune', 'low']) === 'high', 'the low part, then the high one');
    assert(nextSongPart(['high', 'low', 'tune', 'held']) === null, 'all four: none');
});

test('song bars: the mark\'s order, high to low, yours filled and only the next one named', () => {
    assert(FIRST_SONG.map((p) => p.key).join(' ') === 'high tune held low', 'high to low');
    const states = (sung) => barStates(sung).map((b) => `${b.bar}${b.state}`).join(' ');
    assert(states(['held']) === '1later 2next 3you 4later', states(['held']));
    assert(states(['held', 'tune', 'low']) === '1next 2you 3you 4you', 'one left');
    assert(barStates(['held', 'tune', 'low', 'high']).every((b) => b.state === 'you'), 'the whole mark');
});
