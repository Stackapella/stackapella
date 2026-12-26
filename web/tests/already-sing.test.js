// "I already sing" (js/already-sing.js): the pass rule, the items, where a pass places the course, and when it's offered.
import { checkItems, offered, passed, placedProgress, skippedUnit } from '/js/already-sing.js';
import { emptyProgress, nextLesson } from '/js/course.js';
import { assert, test } from './harness.js';

const units = [{ id: 'u1', lessons: [{ id: '1-a' }, { id: '1-b' }] }, { id: 'u2', lessons: [{ id: '2-a' }] }, { id: 'u3', lessons: [{ id: '3-a' }, { id: '3-b' }] }, { id: 'u4', lessons: [{ id: '4-a' }] }];

test('I already sing: 2 of 3 notes within 50 cents and 3 of the pattern 4 pass, nothing less', () => {
    const back = (offs) => ({ notes: offs.map((c) => ({ centsOff: c })) });
    assert(passed([{ centsOff: 10 }, { centsOff: -40 }, { centsOff: 300 }], back([5, 20, -45, 200])), 'just enough');
    assert(!passed([{ centsOff: 10 }, { centsOff: 60 }, { centsOff: null }], back([5, 20, 30, 40])), 'one note matched');
    assert(!passed([{ centsOff: 10 }, { centsOff: 20 }, { centsOff: 30 }], back([5, 60, null, 40])), 'two of the pattern');
    assert(!passed([{ centsOff: 10 }, { centsOff: 20 }], undefined), 'no pattern heard');
});

test('I already sing: its items are the first 3 Match a note and 1 pattern, never practice', () => {
    const items = [{ event: 'match', practice: true }, ...[1, 2, 3, 4].map((i) => ({ event: 'match', practice: false, i })), { event: 'back', practice: true }, { event: 'back', practice: false, i: 9 }, { event: 'hold', practice: false }];
    const got = checkItems(items);
    assert(got.length === 4 && got.slice(0, 3).every((s) => s.event === 'match' && !s.practice) && got[3].event === 'back' && got[3].i === 9, JSON.stringify(got));
});

test('I already sing: a pass places the course at unit 3, units 1 and 2 skipped and open, next is unit 3 first', () => {
    const progress = placedProgress(emptyProgress(), units, { unit: 3, at: 5 });
    assert(progress.placed.unit === 3 && progress.placed.at === 5 && progress.placed.from === 'ias', JSON.stringify(progress.placed));
    assert(progress.testedOut.includes('u2') && progress.testedOut.includes('u3') && !progress.testedOut.includes('u4'), progress.testedOut.join());
    assert(skippedUnit(progress, 0) && skippedUnit(progress, 1) && !skippedUnit(progress, 2), 'skipped');
    assert(nextLesson(units, progress)?.lesson.id === '3-a', nextLesson(units, progress)?.lesson.id);
    assert(nextLesson(units, emptyProgress())?.lesson.id === '1-a', 'unplaced: lesson 1');
});

test('I already sing: offered once a device, before any lesson, never in an app browser', () => {
    const fresh = emptyProgress();
    assert(offered(fresh, { done: null }), 'a new device');
    assert(!offered(fresh, { done: '1' }), 'taken here');
    assert(!offered(fresh, { done: null, inApp: 'instagram' }), 'an app browser');
    assert(!offered({ ...fresh, lessons: { '1-a': { stars: 1 } } }, { done: null }), 'a lesson finished');
    assert(!offered({ ...fresh, placed: { unit: 3 } }, { done: null }), 'placed already');
});

test('I already sing: its address is Home, with Home\'s own first words and files, and a lesson\'s is still a lesson', async () => {
    const { firstWordsFor } = await import('/js/i18n.js');
    for (const path of ['/', '/learn/already', '/learn/already/']) assert(firstWordsFor(path) === 'home', path);
    for (const path of ['/learn/match-a-note', '/learn/already-there', '/cooldown']) assert(firstWordsFor(path) === 'lesson', path);
    const opens = (await (await fetch('/js/preload.js')).text()).match(/const opens = \/(.+?)\/\.test\(location\.pathname\) \? 'home'/)[1];
    assert(new RegExp(opens).test('/learn/already') && new RegExp(opens).test('/') && !new RegExp(opens).test('/learn/match-a-note'), opens);
});
