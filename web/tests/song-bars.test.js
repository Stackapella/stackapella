// Your first song's four bars (js/components/song-bars.js): which is yours, which is next, in the mark's order.
import { barStates, FIRST_SONG, nextSongPart, partBars } from '/js/components/song-bars.js';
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

test('song bars: any other song\'s parts in their own order, names and colours, with the one to sing next', () => {
    const parts = [['s', 'Soprano 1'], ['a', 'Alto'], ['b', 'Bass']].map(([key, name], i) => ({ key, name, color: ['#f47b31', '#ffea6b', '#123456'][i] }));
    const bars = partBars(parts, ['a'], 'b');
    assert(bars.map((b) => `${b.name} ${b.state}`).join(', ') === 'Soprano 1 later, Alto you, Bass next', JSON.stringify(bars));
    assert(bars.every((b, i) => b.style['--bar'] === parts[i].color) && bars[1].style['--bar-ink'] !== bars[2].style['--bar-ink'], 'its own colour, and words that read on it');
    assert(partBars(parts, ['s', 'a', 'b'], null).every((b) => b.state === 'you'), 'all yours');
});
