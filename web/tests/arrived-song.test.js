// The song someone arrived at as their song (js/arrived-song.js): once a part of it is kept, what's theirs and what's next.
import { arrivedSong } from '/js/arrived-song.js';
import { leading } from '/js/song-thread.js';
import { assert, test } from './harness.js';

const part = (key, low, high, more = {}) => ({ key, name: key, guide: { notes: [{ pitch: low }, { pitch: high }] }, ...more });
const template = { id: 'silent-night', title: 'Silent Night', parts: [part('soprano', 60, 77), part('alto', 57, 69), part('tenor', 50, 65), part('bass', 41, 57), part('piano', 36, 80, { kind: 'instrument' })] };
const song = (more = {}) => ({ id: 'p1', title: 'Silent Night', template, yourParts: ['alto'], sungAt: 1000, ...more });

test('arrived song: one part kept is one of the song’s parts, and the next is named', () => {
    const mine = arrivedSong('silent-night', [song()]);
    assert(mine.parts.map((p) => p.key).join() === 'soprano,alto,tenor,bass', `its sung parts, no instrument: ${mine.parts.map((p) => p.key)}`);
    assert(mine.sung.join() === 'alto' && mine.next === 'soprano' && mine.project === 'p1' && mine.at === 1000, JSON.stringify(mine));
    assert(mine.title === 'Silent Night' && mine.song === undefined, `named by its title, never its project: ${JSON.stringify(mine)}`);
    assert(new Set(mine.parts.map((p) => p.color)).size === 4, 'a colour each');
});

test('arrived song: the next part is the one that fits their range', () => {
    assert(arrivedSong('silent-night', [song({ yourParts: ['tenor'] })], { low: 40, high: 60 }).next === 'bass', 'a low voice');
});

test('arrived song: every part sung, nothing is next and it stops leading Home', () => {
    const mine = arrivedSong('silent-night', [song({ yourParts: ['bass', 'tenor', 'alto', 'soprano'] })]);
    assert(mine.sung.join() === 'soprano,alto,tenor,bass' && mine.next === null, JSON.stringify(mine));
    assert(leading(mine, 0, 2000) === null, 'it leads');
});

test('arrived song: nothing kept, another song, a first phrase or a choir’s copy is not their song', () => {
    assert(arrivedSong('silent-night', [song({ yourParts: [] })]) === null, 'nothing sung');
    assert(arrivedSong('joy-to-the-world', [song()]) === null && arrivedSong(null, [song()]) === null, 'another song, or none');
    for (const not of [{ taste: { song: 'silent-night' } }, { choir: { requestId: 'r' } }, { course: 'c' }, { beta: {} }, { shared: {} }, { readOnly: true }]) assert(arrivedSong('silent-night', [song(not)]) === null, JSON.stringify(not));
    assert(arrivedSong('silent-night', [song({ template: { ...template, parts: template.parts.slice(0, 1) }, yourParts: ['soprano'] })]) === null, 'a song of one part');
});

test('arrived song: sung in two copies, the one sung last', () => {
    assert(arrivedSong('silent-night', [song(), song({ id: 'p2', sungAt: 2000 })]).project === 'p2', 'the older');
});

test('arrived song, part1 arm b: the song counts before anything is sung, the part they came for next until it is theirs', () => {
    const came = { song: 'silent-night', part: 'tenor' };
    const fresh = arrivedSong('silent-night', [song({ yourParts: [], sungAt: 0, createdAt: 500 })], null, came);
    assert(fresh && fresh.sung.length === 0 && fresh.next === 'tenor' && fresh.at === 500, `nothing sung, the tenor next: ${JSON.stringify(fresh)}`);
    assert(fresh.came.part === 'tenor' && fresh.came.picked === false, 'says the part they came for');
    assert(leading(fresh, 0, 1000) === fresh, 'it leads Home from the first open');
    // Sung something else first: their part is still next.
    assert(arrivedSong('silent-night', [song({ yourParts: ['alto'] })], null, came).next === 'tenor', 'the tenor stays next');
    // Their part sung through: the next part as before.
    const done = arrivedSong('silent-night', [song({ yourParts: ['tenor'] })], { low: 40, high: 60 }, came);
    assert(done.next === 'bass' && done.came.part === 'tenor', JSON.stringify(done));
    // A part the song doesn't have, or no part, keeps the old rule: nothing sung, no song.
    assert(arrivedSong('silent-night', [song({ yourParts: [] })], null, { song: 'silent-night', part: 'baritone' }) === null, 'a part it hasn\'t');
    assert(arrivedSong('silent-night', [song({ yourParts: [] })]) === null, 'outside arm b');
    assert(arrivedSong('silent-night', [song({ yourParts: [], sungAt: 0, createdAt: 1 })], null, { ...came, picked: true }).came.picked === true, 'picked for them');
});
