// Which song leads Home (js/song-thread.js; docs/first-song-plan.md): one with a part left to sing, for as long as it's fresh.
import { leading } from '/js/song-thread.js';
import { assert, test } from './harness.js';

const DAY = 86400000;
const NOW = 100 * DAY;
const song = (next, days) => ({ sung: ['held'], next, at: NOW - days * DAY });

test('song thread: a song with a part left leads Home for two weeks after the last one sung', () => {
    assert(leading(song('tune', 1), 0, NOW)?.next === 'tune', 'the next day');
    assert(leading(song('tune', 13), 0, NOW), 'two weeks, nearly');
    assert(leading(song('tune', 15), 0, NOW) === null, 'after it');
    assert(leading(song(null, 1), 0, NOW) === null, 'all four sung');
    assert(leading(song(null, 1), NOW - DAY, NOW) === null, 'all four sung, whatever was offered before');
});

test('song thread: with nothing sung, for a week after lesson 1 told them of it', () => {
    assert(leading(null, 0, NOW) === null, 'never told');
    const told = leading(null, NOW - DAY, NOW);
    assert(told.next === 'held' && told.sung.length === 0, JSON.stringify(told));
    assert(leading(null, NOW - 8 * DAY, NOW) === null, 'a week later');
});
