// Your first song's part lessons (js/song-part.js): which part a lesson is, its exercises over the singer's own takes, and what
// sounds when at its end.
import { roundsOf } from '/js/components/song-part-end.js';
import { overOwnTakes, partOfLesson } from '/js/song-part.js';
import { assert, test } from './harness.js';

const take = (part) => ({ part, samples: new Float32Array(8), sampleRate: 8000 });
const line = (step) => ({ notes: [{ beat: 0, length: 4, step }] });

test('song part: which part a lesson is', () => {
    assert(partOfLesson('first-song-held') === 'held' && partOfLesson('first-song-high') === 'high', 'its parts');
    assert(!partOfLesson('first-song-drums') && !partOfLesson('1-comfortable') && !partOfLesson(null), 'no other lesson');
});

test('song part: their own takes in place of the practice voice, each time through the line', () => {
    const exercise = { notes: [], with: [line(0), line(4)] };
    const none = overOwnTakes(exercise, 'low', []);
    assert(none.exercise === exercise && !none.under.length, 'none of theirs: as written');
    const one = overOwnTakes(exercise, 'low', [take('tune')]);
    assert(one.exercise.with.length === 1 && one.exercise.with[0] === exercise.with[0] && one.under.length === 1, 'the tune theirs, the held note the practice voice');
    const both = overOwnTakes(exercise, 'low', [take('held'), take('tune'), take('low')]);
    assert(!both.exercise.with.length && both.under.length === 2 && both.under.every((u) => u.loopBeats === 13), 'both theirs, again at the turn; never the part being sung');
    assert(exercise.with.length === 2, 'the lesson itself is left alone');
});

test('song part: the held note is sung under the tune, and a step with no other part is as it was', () => {
    assert(overOwnTakes({ with: [line(0)] }, 'held', [take('held'), take('tune')]).under.length === 1, 'the tune');
    const find = { notes: [] };
    assert(overOwnTakes(find, 'tune', [take('held')]).exercise === find, 'finding the notes');
    assert(overOwnTakes(undefined, 'tune', []).under.length === 0, 'a step with nothing to sing');
});

test('song part: all four come in one at a time, fewer all at once', () => {
    assert(roundsOf(['held', 'tune']).length === 1, 'two together');
    assert(roundsOf(['held', 'tune', 'low', 'high']).map((r) => r.length).join() === '1,2,3,4', 'four, one at a time');
});
